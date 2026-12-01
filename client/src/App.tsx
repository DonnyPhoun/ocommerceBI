import { useEffect, useState } from "react";
import { apiRequest } from "./api";
import AnalyticsView from "./components/AnalyticsView";
import ProductsView from "./components/ProductsView";

type Page = "analytics" | "products";
type Health = { status: "ok"; database: string };

export default function App() {
  const [page, setPage] = useState<Page>("analytics");
  const [health, setHealth] = useState<Health | null>(null);
  const [healthError, setHealthError] = useState("");

  useEffect(() => {
    let active = true;
    const check = async () => {
      try {
        const result = await apiRequest<Health>("/api/health");
        if (active) {
          setHealth(result);
          setHealthError("");
        }
      } catch (error) {
        if (active) {
          setHealth(null);
          setHealthError(error instanceof Error ? error.message : "API is unavailable.");
        }
      }
    };

    void check();
    const timer = window.setInterval(() => void check(), 30_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="#" onClick={(event) => { event.preventDefault(); setPage("analytics"); }}>
          <span className="brand-mark">O</span>
          <span>olist<span className="brand-light">/insights</span></span>
        </a>
        <nav className="main-nav" aria-label="Main navigation">
          <button className={page === "analytics" ? "nav-link active" : "nav-link"} onClick={() => setPage("analytics")}>
            Overview
          </button>
          <button className={page === "products" ? "nav-link active" : "nav-link"} onClick={() => setPage("products")}>
            Products
          </button>
        </nav>
        <div className="connection">
          <span className={health ? "status-dot connected" : "status-dot"} />
          <span>{health ? `Connected · ${health.database}` : "Database offline"}</span>
        </div>
      </header>

      <main className="page-content">
        {healthError && (
          <div className="alert error-banner" role="alert">
            <strong>Can’t reach the API/database.</strong> {healthError} Check the server and its DATABASE_URL.
          </div>
        )}
        {page === "analytics" ? <AnalyticsView /> : <ProductsView />}
      </main>
      <footer className="site-footer">Olist Commerce Analytics <span>·</span> Local PostgreSQL workspace</footer>
    </div>
  );
}
