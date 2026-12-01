import { useEffect, useState } from "react";
import {
  apiRequest,
  displayCategory,
  filtersQuery,
  type AnalyticsFilters,
  type Category,
  type CategoryReview,
  type MonthlyRevenue,
  type StateSales,
  type Summary,
  type TopProduct,
  type TopSeller
} from "../api";

interface AnalyticsData {
  summary: Summary;
  products: TopProduct[];
  monthlyRevenue: MonthlyRevenue[];
  stateSales: StateSales[];
  sellers: TopSeller[];
  reviews: CategoryReview[];
}

const emptyData: AnalyticsData = {
  summary: { orderCount: 0, customerCount: 0, revenue: 0, averageReviewScore: null },
  products: [],
  monthlyRevenue: [],
  stateSales: [],
  sellers: [],
  reviews: []
};

const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const decimal = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });

export default function AnalyticsView() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [draft, setDraft] = useState<AnalyticsFilters>({ from: "", to: "", category: "" });
  const [filters, setFilters] = useState<AnalyticsFilters>({ from: "", to: "", category: "" });
  const [data, setData] = useState<AnalyticsData>(emptyData);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    apiRequest<Category[]>("/api/categories", { signal: controller.signal })
      .then(setCategories)
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) {
          setError(cause instanceof Error ? cause.message : "Could not load categories.");
        }
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const query = filtersQuery(filters);
    const suffix = query ? `?${query}` : "";
    setLoading(true);
    setError("");

    Promise.all([
      apiRequest<Summary>(`/api/analytics/summary${suffix}`, { signal: controller.signal }),
      apiRequest<TopProduct[]>(`/api/analytics/top-products${suffix}`, { signal: controller.signal }),
      apiRequest<MonthlyRevenue[]>(`/api/analytics/monthly-revenue${suffix}`, { signal: controller.signal }),
      apiRequest<StateSales[]>(`/api/analytics/orders-by-state${suffix}`, { signal: controller.signal }),
      apiRequest<TopSeller[]>(`/api/analytics/top-sellers${suffix}`, { signal: controller.signal }),
      apiRequest<CategoryReview[]>(`/api/analytics/reviews-by-category${suffix}`, { signal: controller.signal })
    ]).then(([summary, products, monthlyRevenue, stateSales, sellers, reviews]) => {
      setData({ summary, products, monthlyRevenue, stateSales, sellers, reviews });
    }).catch((cause: unknown) => {
      if (!controller.signal.aborted) {
        setError(cause instanceof Error ? cause.message : "Analytics could not be loaded.");
      }
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });

    return () => controller.abort();
  }, [filters]);

  const updateDraft = (field: keyof AnalyticsFilters, value: string) => {
    setDraft((current) => ({ ...current, [field]: value }));
  };

  return (
    <>
      <section className="page-heading">
        <div>
          <p className="eyebrow">BUSINESS INTELLIGENCE</p>
          <h1>Commerce overview</h1>
          <p className="subheading">Explore orders, sales performance, and customer feedback.</p>
        </div>
        <div className="heading-stamp"><span className="stamp-dot" /> LIVE DATA</div>
      </section>

      <section className="filter-panel" aria-label="Analytics filters">
        <div className="filter-title">
          <span className="filter-icon">⌕</span>
          <span>Filter results</span>
        </div>
        <label className="field">
          <span>From</span>
          <input type="date" value={draft.from} onChange={(event) => updateDraft("from", event.target.value)} />
        </label>
        <label className="field">
          <span>To</span>
          <input type="date" value={draft.to} onChange={(event) => updateDraft("to", event.target.value)} />
        </label>
        <label className="field category-filter">
          <span>Category</span>
          <select value={draft.category} onChange={(event) => updateDraft("category", event.target.value)}>
            <option value="">All categories</option>
            {categories.map((category) => (
              <option key={category.category_name} value={category.category_name}>{displayCategory(category)}</option>
            ))}
          </select>
        </label>
        <button className="button primary filter-button" onClick={() => setFilters(draft)}>Apply filters</button>
        <button className="button text-button" onClick={() => {
          const cleared = { from: "", to: "", category: "" };
          setDraft(cleared);
          setFilters(cleared);
        }}>Reset</button>
      </section>

      {error && <div className="alert" role="alert">{error}</div>}

      <section className="metric-grid" aria-label="Key metrics">
        <MetricCard label="Total revenue" value={money.format(data.summary.revenue)} detail="Item sales, excluding freight" icon="$" color="mint" />
        <MetricCard label="Orders" value={compact.format(data.summary.orderCount)} detail="Orders in the selected range" icon="↗" color="blue" />
        <MetricCard label="Customers" value={compact.format(data.summary.customerCount)} detail="Unique customers" icon="◎" color="purple" />
        <MetricCard label="Average review" value={data.summary.averageReviewScore === null ? "—" : `${decimal.format(data.summary.averageReviewScore)} / 5`} detail="Reviews on matching orders" icon="★" color="amber" />
      </section>

      {loading && <div className="loading-line"><span /> Refreshing analytics…</div>}

      <section className="dashboard-grid">
        <Panel title="Revenue by month" subtitle="Sales value from order items" className="span-two">
          {data.monthlyRevenue.length ? (
            <div className="bar-chart">
              {data.monthlyRevenue.map((point) => {
                const max = Math.max(...data.monthlyRevenue.map((item) => item.revenue), 1);
                return (
                  <div className="bar-row" key={point.month}>
                    <span className="bar-label">{point.month}</span>
                    <div className="bar-track"><div className="bar-fill" style={{ width: `${Math.max(2, point.revenue / max * 100)}%` }} /></div>
                    <span className="bar-value">{money.format(point.revenue)}</span>
                  </div>
                );
              })}
            </div>
          ) : <EmptyState loading={loading} />}
        </Panel>

        <Panel title="Sales by state" subtitle="Customer location · top 15">
          {data.stateSales.length ? (
            <div className="rank-list">
              {data.stateSales.map((row, index) => {
                const max = Math.max(...data.stateSales.map((item) => item.order_count), 1);
                return (
                  <div className="rank-row" key={row.state}>
                    <span className="rank-number">{String(index + 1).padStart(2, "0")}</span>
                    <span className="rank-name">{row.state}</span>
                    <div className="rank-track"><div className="rank-fill" style={{ width: `${Math.max(3, row.order_count / max * 100)}%` }} /></div>
                    <span className="rank-value">{compact.format(row.order_count)}</span>
                  </div>
                );
              })}
            </div>
          ) : <EmptyState loading={loading} />}
        </Panel>

        <Panel title="Top products" subtitle="Ranked by item sales revenue">
          {data.products.length ? (
            <div className="table-scroll">
              <table>
                <thead><tr><th>Product</th><th>Items</th><th>Orders</th><th className="numeric">Revenue</th></tr></thead>
                <tbody>{data.products.map((row) => (
                  <tr key={row.product_id}>
                    <td><span className="primary-cell">{row.product_id}</span><span className="secondary-cell">{row.category}</span></td>
                    <td>{compact.format(row.items_sold)}</td>
                    <td>{compact.format(row.order_count)}</td>
                    <td className="numeric">{money.format(row.revenue)}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          ) : <EmptyState loading={loading} />}
        </Panel>

        <Panel title="Top sellers" subtitle="Ranked by item sales revenue">
          {data.sellers.length ? (
            <div className="table-scroll">
              <table>
                <thead><tr><th>Seller</th><th>Items</th><th className="numeric">Revenue</th></tr></thead>
                <tbody>{data.sellers.map((row, index) => (
                  <tr key={row.seller_id}>
                    <td><span className="seller-rank">{String(index + 1).padStart(2, "0")}</span><span className="primary-cell">{row.seller_id}</span></td>
                    <td>{compact.format(row.items_sold)}</td>
                    <td className="numeric">{money.format(row.revenue)}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          ) : <EmptyState loading={loading} />}
        </Panel>

        <Panel title="Reviews by category" subtitle="Average score for reviews on orders containing each category" className="span-two">
          {data.reviews.length ? (
            <div className="review-grid">
              {data.reviews.map((row) => (
                <div className="review-item" key={row.category_name}>
                  <div className="review-top"><span>{row.category}</span><strong>{decimal.format(row.average_score)} <span className="star">★</span></strong></div>
                  <div className="review-track"><div className="review-fill" style={{ width: `${row.average_score / 5 * 100}%` }} /></div>
                  <span className="review-count">{compact.format(row.review_count)} reviews</span>
                </div>
              ))}
            </div>
          ) : <EmptyState loading={loading} />}
        </Panel>
      </section>
    </>
  );
}

function MetricCard({ label, value, detail, icon, color }: { label: string; value: string; detail: string; icon: string; color: string }) {
  return (
    <article className="metric-card">
      <div className={`metric-icon ${color}`}>{icon}</div>
      <span className="metric-label">{label}</span>
      <strong className="metric-value">{value}</strong>
      <span className="metric-detail">{detail}</span>
    </article>
  );
}

function Panel({ title, subtitle, children, className = "" }: { title: string; subtitle: string; children: React.ReactNode; className?: string }) {
  return (
    <article className={`panel ${className}`}>
      <div className="panel-heading"><div><h2>{title}</h2><p>{subtitle}</p></div><span className="panel-menu">•••</span></div>
      {children}
    </article>
  );
}

function EmptyState({ loading }: { loading: boolean }) {
  return <div className="empty-state">{loading ? "Loading results…" : "No results for these filters."}</div>;
}
