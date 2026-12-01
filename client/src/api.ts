export interface Category {
  category_name: string;
  category_name_english: string | null;
}

export interface Product {
  product_id: string;
  category_name: string | null;
  product_name_length: number | null;
  product_description_length: number | null;
  product_photos_qty: number | null;
  product_weight_g: number | null;
  product_length_cm: number | null;
  product_height_cm: number | null;
  product_width_cm: number | null;
}

export type ProductFields = Omit<Product, "product_id">;

export interface AnalyticsFilters {
  from: string;
  to: string;
  category: string;
}

export interface Summary {
  orderCount: number;
  customerCount: number;
  revenue: number;
  averageReviewScore: number | null;
}

export interface TopProduct {
  product_id: string;
  category: string;
  items_sold: number;
  order_count: number;
  revenue: number;
}

export interface MonthlyRevenue {
  month: string;
  revenue: number;
}

export interface StateSales {
  state: string;
  order_count: number;
  revenue: number;
}

export interface TopSeller {
  seller_id: string;
  items_sold: number;
  order_count: number;
  revenue: number;
}

export interface CategoryReview {
  category_name: string;
  category: string;
  average_score: number;
  review_count: number;
}

export async function apiRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    headers: {
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...init?.headers
    }
  });

  if (!response.ok) {
    const payload: unknown = await response.json().catch(() => null);
    const message = typeof payload === "object" && payload !== null && "error" in payload
      ? String(payload.error)
      : `Request failed (${response.status}).`;
    throw new Error(message);
  }

  if (response.status === 204) {
    return undefined as T;
  }
  return response.json() as Promise<T>;
}

export function filtersQuery(filters: AnalyticsFilters): string {
  const query = new URLSearchParams();
  if (filters.from) query.set("from", filters.from);
  if (filters.to) query.set("to", filters.to);
  if (filters.category) query.set("category", filters.category);
  return query.toString();
}

export function displayCategory(category: Category): string {
  return category.category_name_english || category.category_name;
}
