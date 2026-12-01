# Olist Commerce Analytics

A local business-analytics application for the Olist e-commerce PostgreSQL schema. The frontend is React + TypeScript + Vite; the API is Node.js + Express + TypeScript and connects to PostgreSQL using `pg`.

> **Course requirement check:** The Part 2 handout specifies a Python/Psycopg2/Streamlit frontend. This application uses React and Express instead, so get instructor approval before submitting it for the course.

## Features

- Filter analytics by purchase date and product category.
- View total item revenue, order/customer counts, and average reviews.
- Explore monthly revenue, top products, sales by customer state, top sellers, and reviews by category.
- Search and filter the product catalog; create, update, and delete products.
- Keep PostgreSQL credentials in the Express server environment, not in the browser.

The analytics API uses joins and grouped queries. Revenue means the sum of `orderitems.price` and excludes freight; payment/review tables are not joined into revenue totals, avoiding inflated sales from one-to-many joins.

## Requirements

- Node.js 20 or newer and npm.
- PostgreSQL running locally.
- The PostgreSQL command-line tool `psql` available on your `PATH`.
- The provided Olist CSV files in the project-root `archive/` directory.

## Run with your existing database

1. From the project root, install dependencies:

   ```sh
   npm install
   ```

2. Configure the API's database connection:

   macOS/Linux:

   ```sh
   cp server/.env.example server/.env
   ```

   Windows PowerShell:

   ```powershell
   Copy-Item server/.env.example server/.env
   ```

   Edit `server/.env` and set `DATABASE_URL` to a PostgreSQL connection string:

   ```dotenv
   DATABASE_URL=postgresql://DB_USER:DB_PASSWORD@localhost:5432/DB_NAME
   ```

   The `.env.example` uses the portable TCP form `localhost:5432`; replace the example database, role, and password with the ones you created. If your password contains URL-reserved characters, URL-encode them. Do not commit `server/.env`.

3. Start the API and frontend:

   ```sh
   npm run dev
   ```

4. Open the Vite URL printed in the terminal (normally <http://localhost:5173>). The connection indicator in the top navigation shows whether the API can reach PostgreSQL.

The API listens on `127.0.0.1:4000`; Vite proxies `/api` requests to it. No PostgreSQL port or credentials are exposed to the browser.

## Set up a fresh local database

1. Install and start PostgreSQL, and ensure the `psql` command is on your `PATH`. On Windows, the PostgreSQL installer includes `psql`; add PostgreSQL's `bin` directory to `PATH` if the command is not found.
2. Create a login role and an empty database. You can use an existing PostgreSQL role instead. For example, connect to the default `postgres` database as an administrator and run:

   ```sql
   CREATE ROLE olist_app LOGIN PASSWORD 'choose_a_local_password';
   CREATE DATABASE olist_analytics OWNER olist_app;
   ```

   Start the SQL prompt with `psql -h localhost -U postgres -d postgres` (replace `postgres` with your PostgreSQL administrator role if needed). On Windows, use the SQL Shell installed with PostgreSQL or run the command in PowerShell/a terminal.

3. From the project root, create the schema:

   ```sh
   psql -v ON_ERROR_STOP=1 -h localhost -U olist_app -d olist_analytics -f schema.sql
   ```

   **Warning:** `schema.sql` begins by dropping the existing tables. Run it only against a new/empty project database or after backing up data you need.
4. Put the nine Olist CSV files in the project-root `archive/` folder, preserving their original filenames. This project already includes those files. If you have not received them with the project, download the Brazilian E-Commerce Public Dataset by Olist from Kaggle.
5. Load the data by running this command from the project root:

   ```sh
   psql -v ON_ERROR_STOP=1 -h localhost -U olist_app -d olist_analytics -f insertion.sql
   ```

   `insertion.sql` uses `psql`'s client-side `\copy` command to read the local CSVs, stages the raw rows in temporary tables, transforms them into the relational schema, checks table row counts, and commits the import as one transaction. If a load fails, the transaction rolls back; fix the reported issue before retrying.
6. Copy `server/.env.example` to `server/.env`, set its `DATABASE_URL` to the role/database/password you used above, then start the app with `npm run dev`.

The schema and loader commands work in PowerShell as well as macOS/Linux shells, provided `psql` is on `PATH`. Run them from the project root because the loader's CSV paths are relative to that directory. The environment-file copy command differs by shell, as shown above.

The loader refuses to run when any target table already contains rows, so it will not silently duplicate data. It requires the empty schema created by `schema.sql`; to intentionally reload, use a separate empty project database and apply the schema there. Never reset a database containing data you need.

The source provides 73 distinct product categories, fewer than the assignment's minimum of 100 tuples per table. To meet that requirement transparently, the loader adds 27 clearly labeled supplemental demo categories with no products or sales assigned to them. All other rows are loaded from the Olist CSVs, and the loader prints row counts for all nine tables. Include the dataset with the project submission and describe this transformation in the report.

## Database connection details

The Express API opens PostgreSQL connections with the Node.js `pg` package (`Pool`) and reads `DATABASE_URL` from `server/.env` via `dotenv`. The React app does not connect to PostgreSQL directly; it sends HTTP requests to the API, and Vite proxies `/api` requests to the local Express server during development. This keeps database credentials on the server. Use the same `localhost` TCP URL form on macOS and Windows. A Unix-domain socket URL such as one using `host=/tmp` is platform-specific and should not be used in the submitted `.env.example`.

## Data-loading method (for the project report)

The application uses the Brazilian E-Commerce Public Dataset by Olist CSV files. The reproducible loader is `insertion.sql`, executed with `psql` from the project root. It imports the nine CSVs into temporary staging tables with `\copy`, derives `Locations` by grouping geolocation coordinates by ZIP prefix/city/state and averaging valid coordinates, maps order-level customer IDs to `customer_unique_id`, translates product category names when translations are available, and inserts rows in foreign-key order. The loader runs in a transaction and validates the 100-row minimum for every target table before commit. Because the Olist source has only 73 distinct categories, it adds 27 explicitly labeled supplemental demo category rows; these do not have associated products or sales.

## Production build

```sh
npm run typecheck
npm run build
```

The production frontend files are generated in `client/dist`; the compiled API is generated in `server/dist`. The development setup is intended for local use.

## API overview

- `GET /api/health`
- `GET /api/categories`
- `GET /api/analytics/summary`
- `GET /api/analytics/top-products`
- `GET /api/analytics/monthly-revenue`
- `GET /api/analytics/orders-by-state`
- `GET /api/analytics/top-sellers`
- `GET /api/analytics/reviews-by-category`
- `GET /api/products`
- `POST /api/products`
- `PUT /api/products/:productId`
- `DELETE /api/products/:productId`

Analytics routes accept optional `from`, `to`, and `category` query parameters. Product deletion is subject to the database's foreign-key constraints; products referenced by order items cannot be deleted.
