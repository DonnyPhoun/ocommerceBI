import express, { type ErrorRequestHandler } from "express";
import { z } from "zod";
import { pool } from "./database.js";

const app = express();
const emptyToUndefined = (value: unknown) => value === "" ? undefined : value;

const dateFilter = z.preprocess(
  emptyToUndefined,
  z.string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Dates must use YYYY-MM-DD format.")
    .refine((value) => {
      const parsed = new Date(`${value}T00:00:00.000Z`);
      return !Number.isNaN(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value;
    }, "Enter a valid calendar date.")
    .optional()
);

const categoryFilter = z.preprocess(
  emptyToUndefined,
  z.string().trim().max(100).optional()
);

const analyticsFilterSchema = z.object({
  from: dateFilter,
  to: dateFilter,
  category: categoryFilter
}).superRefine(({ from, to }, context) => {
  if (from && to && from > to) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["to"],
      message: "The end date must be on or after the start date."
    });
  }
});

const analyticsParams = (query: unknown) => {
  const { from, to, category } = analyticsFilterSchema.parse(query);
  return [from ?? null, to ?? null, category ?? null];
};

const nullableNonnegativeInteger = z.preprocess(
  (value) => value === "" || value === undefined || value === null ? null : Number(value),
  z.number().int().nonnegative().nullable()
);

const productFieldsSchema = z.object({
  category_name: z.preprocess(
    (value) => value === "" || value === undefined ? null : value,
    z.string().trim().max(100).nullable()
  ),
  product_name_length: nullableNonnegativeInteger,
  product_description_length: nullableNonnegativeInteger,
  product_photos_qty: nullableNonnegativeInteger,
  product_weight_g: nullableNonnegativeInteger,
  product_length_cm: nullableNonnegativeInteger,
  product_height_cm: nullableNonnegativeInteger,
  product_width_cm: nullableNonnegativeInteger
});

const createProductSchema = productFieldsSchema.extend({
  product_id: z.string().trim().min(1).max(32)
});

const productListSchema = z.object({
  search: z.preprocess(emptyToUndefined, z.string().trim().max(100).optional()),
  category: categoryFilter,
  limit: z.preprocess(
    (value) => value === undefined ? 100 : Number(value),
    z.number().int().min(1).max(200)
  )
});

app.use(express.json({ limit: "64kb" }));

app.get("/api/health", async (_request, response) => {
  const result = await pool.query<{ database: string }>(
    "SELECT current_database() AS database"
  );
  response.json({ status: "ok", database: result.rows[0]?.database });
});

app.get("/api/categories", async (_request, response) => {
  const result = await pool.query(
    `SELECT category_name, category_name_english
     FROM categories
     ORDER BY COALESCE(category_name_english, category_name)`
  );
  response.json(result.rows);
});

app.get("/api/analytics/summary", async (request, response) => {
  const result = await pool.query<{
    order_count: number;
    customer_count: number;
    revenue: number;
    average_review_score: number | null;
  }>(
    `WITH filtered_items AS MATERIALIZED (
       SELECT oi.order_id, oi.price, o.customer_unique_id
       FROM orderitems oi
       JOIN orders o ON o.order_id = oi.order_id
       JOIN products p ON p.product_id = oi.product_id
       WHERE ($1::date IS NULL OR o.order_purchase_timestamp >= $1::date)
         AND ($2::date IS NULL OR o.order_purchase_timestamp < $2::date + INTERVAL '1 day')
         AND ($3::text IS NULL OR p.category_name = $3)
     ),
     filtered_orders AS (
       SELECT DISTINCT order_id FROM filtered_items
     )
     SELECT
       (SELECT COUNT(*)::int FROM filtered_orders) AS order_count,
       (SELECT COUNT(DISTINCT customer_unique_id)::int FROM filtered_items) AS customer_count,
       COALESCE((SELECT SUM(price)::float8 FROM filtered_items), 0)::float8 AS revenue,
       (SELECT AVG(r.review_score)::float8
        FROM reviews r
        JOIN filtered_orders fo ON fo.order_id = r.order_id) AS average_review_score`,
    analyticsParams(request.query)
  );

  const row = result.rows[0];
  response.json({
    orderCount: row?.order_count ?? 0,
    customerCount: row?.customer_count ?? 0,
    revenue: row?.revenue ?? 0,
    averageReviewScore: row?.average_review_score ?? null
  });
});

app.get("/api/analytics/top-products", async (request, response) => {
  const result = await pool.query(
    `SELECT p.product_id,
            COALESCE(c.category_name_english, p.category_name, 'Uncategorized') AS category,
            COUNT(*)::int AS items_sold,
            COUNT(DISTINCT oi.order_id)::int AS order_count,
            SUM(oi.price)::float8 AS revenue
     FROM orderitems oi
     JOIN orders o ON o.order_id = oi.order_id
     JOIN products p ON p.product_id = oi.product_id
     LEFT JOIN categories c ON c.category_name = p.category_name
     WHERE ($1::date IS NULL OR o.order_purchase_timestamp >= $1::date)
       AND ($2::date IS NULL OR o.order_purchase_timestamp < $2::date + INTERVAL '1 day')
       AND ($3::text IS NULL OR p.category_name = $3)
     GROUP BY p.product_id, c.category_name_english, p.category_name
     ORDER BY revenue DESC, p.product_id
     LIMIT 10`,
    analyticsParams(request.query)
  );
  response.json(result.rows);
});

app.get("/api/analytics/monthly-revenue", async (request, response) => {
  const result = await pool.query(
    `SELECT TO_CHAR(DATE_TRUNC('month', o.order_purchase_timestamp), 'YYYY-MM') AS month,
            SUM(oi.price)::float8 AS revenue
     FROM orderitems oi
     JOIN orders o ON o.order_id = oi.order_id
     JOIN products p ON p.product_id = oi.product_id
     WHERE o.order_purchase_timestamp IS NOT NULL
       AND ($1::date IS NULL OR o.order_purchase_timestamp >= $1::date)
       AND ($2::date IS NULL OR o.order_purchase_timestamp < $2::date + INTERVAL '1 day')
       AND ($3::text IS NULL OR p.category_name = $3)
     GROUP BY DATE_TRUNC('month', o.order_purchase_timestamp)
     ORDER BY DATE_TRUNC('month', o.order_purchase_timestamp)`,
    analyticsParams(request.query)
  );
  response.json(result.rows);
});

app.get("/api/analytics/orders-by-state", async (request, response) => {
  const result = await pool.query(
    `SELECT l.state,
            COUNT(DISTINCT o.order_id)::int AS order_count,
            SUM(oi.price)::float8 AS revenue
     FROM orders o
     JOIN orderitems oi ON oi.order_id = o.order_id
     JOIN products p ON p.product_id = oi.product_id
     JOIN customers cu ON cu.customer_unique_id = o.customer_unique_id
     JOIN locations l ON l.location_id = cu.location_id
     WHERE ($1::date IS NULL OR o.order_purchase_timestamp >= $1::date)
       AND ($2::date IS NULL OR o.order_purchase_timestamp < $2::date + INTERVAL '1 day')
       AND ($3::text IS NULL OR p.category_name = $3)
     GROUP BY l.state
     ORDER BY order_count DESC, l.state
     LIMIT 15`,
    analyticsParams(request.query)
  );
  response.json(result.rows);
});

app.get("/api/analytics/top-sellers", async (request, response) => {
  const result = await pool.query(
    `SELECT s.seller_id,
            COUNT(*)::int AS items_sold,
            COUNT(DISTINCT oi.order_id)::int AS order_count,
            SUM(oi.price)::float8 AS revenue
     FROM orderitems oi
     JOIN orders o ON o.order_id = oi.order_id
     JOIN products p ON p.product_id = oi.product_id
     JOIN sellers s ON s.seller_id = oi.seller_id
     WHERE ($1::date IS NULL OR o.order_purchase_timestamp >= $1::date)
       AND ($2::date IS NULL OR o.order_purchase_timestamp < $2::date + INTERVAL '1 day')
       AND ($3::text IS NULL OR p.category_name = $3)
     GROUP BY s.seller_id
     ORDER BY revenue DESC, s.seller_id
     LIMIT 10`,
    analyticsParams(request.query)
  );
  response.json(result.rows);
});

app.get("/api/analytics/reviews-by-category", async (request, response) => {
  const result = await pool.query(
    `WITH order_categories AS (
       SELECT DISTINCT oi.order_id, p.category_name
       FROM orderitems oi
       JOIN orders o ON o.order_id = oi.order_id
       JOIN products p ON p.product_id = oi.product_id
       WHERE ($1::date IS NULL OR o.order_purchase_timestamp >= $1::date)
         AND ($2::date IS NULL OR o.order_purchase_timestamp < $2::date + INTERVAL '1 day')
         AND ($3::text IS NULL OR p.category_name = $3)
     )
     SELECT oc.category_name,
            COALESCE(c.category_name_english, oc.category_name, 'Uncategorized') AS category,
            ROUND(AVG(r.review_score)::numeric, 2)::float8 AS average_score,
            COUNT(*)::int AS review_count
     FROM order_categories oc
     JOIN reviews r ON r.order_id = oc.order_id
     LEFT JOIN categories c ON c.category_name = oc.category_name
     GROUP BY oc.category_name, c.category_name_english
     ORDER BY average_score DESC, review_count DESC
     LIMIT 15`,
    analyticsParams(request.query)
  );
  response.json(result.rows);
});

app.get("/api/products", async (request, response) => {
  const { search, category, limit } = productListSchema.parse(request.query);
  const result = await pool.query(
    `SELECT p.product_id, p.category_name, p.product_name_length,
            p.product_description_length, p.product_photos_qty, p.product_weight_g,
            p.product_length_cm, p.product_height_cm, p.product_width_cm
     FROM products p
     WHERE ($1::text IS NULL OR p.product_id ILIKE '%' || $1 || '%'
            OR COALESCE(p.category_name, '') ILIKE '%' || $1 || '%')
       AND ($2::text IS NULL OR p.category_name = $2)
     ORDER BY p.product_id
     LIMIT $3`,
    [search ?? null, category ?? null, limit]
  );
  response.json(result.rows);
});

app.post("/api/products", async (request, response) => {
  const product = createProductSchema.parse(request.body);
  const result = await pool.query(
    `INSERT INTO products (
       product_id, category_name, product_name_length, product_description_length,
       product_photos_qty, product_weight_g, product_length_cm, product_height_cm,
       product_width_cm
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     RETURNING product_id, category_name, product_name_length, product_description_length,
               product_photos_qty, product_weight_g, product_length_cm, product_height_cm,
               product_width_cm`,
    [
      product.product_id,
      product.category_name,
      product.product_name_length,
      product.product_description_length,
      product.product_photos_qty,
      product.product_weight_g,
      product.product_length_cm,
      product.product_height_cm,
      product.product_width_cm
    ]
  );
  response.status(201).json(result.rows[0]);
});

app.put("/api/products/:productId", async (request, response) => {
  const productId = z.string().trim().min(1).max(32).parse(request.params.productId);
  const product = productFieldsSchema.parse(request.body);
  const result = await pool.query(
    `UPDATE products
     SET category_name = $2, product_name_length = $3,
         product_description_length = $4, product_photos_qty = $5,
         product_weight_g = $6, product_length_cm = $7,
         product_height_cm = $8, product_width_cm = $9
     WHERE product_id = $1
     RETURNING product_id, category_name, product_name_length, product_description_length,
               product_photos_qty, product_weight_g, product_length_cm, product_height_cm,
               product_width_cm`,
    [
      productId,
      product.category_name,
      product.product_name_length,
      product.product_description_length,
      product.product_photos_qty,
      product.product_weight_g,
      product.product_length_cm,
      product.product_height_cm,
      product.product_width_cm
    ]
  );

  if (!result.rowCount) {
    response.status(404).json({ error: `Product ${productId} was not found.` });
    return;
  }
  response.json(result.rows[0]);
});

app.delete("/api/products/:productId", async (request, response) => {
  const productId = z.string().trim().min(1).max(32).parse(request.params.productId);
  const result = await pool.query(
    "DELETE FROM products WHERE product_id = $1",
    [productId]
  );
  if (!result.rowCount) {
    response.status(404).json({ error: `Product ${productId} was not found.` });
    return;
  }
  response.status(204).end();
});

const errorHandler: ErrorRequestHandler = (error, request, response, _next) => {
  if (error instanceof z.ZodError) {
    response.status(400).json({ error: error.issues[0]?.message ?? "Invalid request." });
    return;
  }

  if (typeof error === "object" && error !== null && "code" in error) {
    const code = error.code;
    if (code === "23505") {
      response.status(409).json({ error: "That product ID already exists." });
      return;
    }
    if (code === "23503") {
      const message = request.method === "DELETE"
        ? "This product is still referenced by an order and cannot be deleted."
        : "The selected category does not exist.";
      response.status(409).json({ error: message });
      return;
    }
    if (code === "23514") {
      response.status(400).json({ error: "The product values do not satisfy a database constraint." });
      return;
    }
  }

  console.error("API request failed:", error);
  response.status(500).json({ error: "The request could not be completed. Check the API logs for details." });
};

app.use(errorHandler);

export { app };
