import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  apiRequest,
  displayCategory,
  type Category,
  type Product,
  type ProductFields
} from "../api";

type ProductForm = {
  product_id: string;
  category_name: string;
  product_name_length: string;
  product_description_length: string;
  product_photos_qty: string;
  product_weight_g: string;
  product_length_cm: string;
  product_height_cm: string;
  product_width_cm: string;
};

const blankForm: ProductForm = {
  product_id: "",
  category_name: "",
  product_name_length: "",
  product_description_length: "",
  product_photos_qty: "",
  product_weight_g: "",
  product_length_cm: "",
  product_height_cm: "",
  product_width_cm: ""
};

const fieldNames: Array<[keyof ProductFields, string]> = [
  ["product_name_length", "Name length"],
  ["product_description_length", "Description length"],
  ["product_photos_qty", "Photo count"],
  ["product_weight_g", "Weight (g)"],
  ["product_length_cm", "Length (cm)"],
  ["product_height_cm", "Height (cm)"],
  ["product_width_cm", "Width (cm)"]
];

export default function ProductsView() {
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [form, setForm] = useState<ProductForm>(blankForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadProducts = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const query = new URLSearchParams({ limit: "100" });
      if (search.trim()) query.set("search", search.trim());
      if (category) query.set("category", category);
      setProducts(await apiRequest<Product[]>(`/api/products?${query.toString()}`));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load products.");
    } finally {
      setLoading(false);
    }
  }, [category, search]);

  useEffect(() => {
    void loadProducts();
  }, [loadProducts]);

  useEffect(() => {
    apiRequest<Category[]>("/api/categories")
      .then(setCategories)
      .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "Could not load categories."));
  }, []);

  const resetForm = () => {
    setForm(blankForm);
    setEditingId(null);
    setNotice("");
  };

  const startEditing = (product: Product) => {
    setEditingId(product.product_id);
    setForm({
      product_id: product.product_id,
      category_name: product.category_name ?? "",
      product_name_length: product.product_name_length?.toString() ?? "",
      product_description_length: product.product_description_length?.toString() ?? "",
      product_photos_qty: product.product_photos_qty?.toString() ?? "",
      product_weight_g: product.product_weight_g?.toString() ?? "",
      product_length_cm: product.product_length_cm?.toString() ?? "",
      product_height_cm: product.product_height_cm?.toString() ?? "",
      product_width_cm: product.product_width_cm?.toString() ?? ""
    });
    setNotice("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const submitForm = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");

    const fields: ProductFields = {
      category_name: form.category_name || null,
      product_name_length: form.product_name_length === "" ? null : Number(form.product_name_length),
      product_description_length: form.product_description_length === "" ? null : Number(form.product_description_length),
      product_photos_qty: form.product_photos_qty === "" ? null : Number(form.product_photos_qty),
      product_weight_g: form.product_weight_g === "" ? null : Number(form.product_weight_g),
      product_length_cm: form.product_length_cm === "" ? null : Number(form.product_length_cm),
      product_height_cm: form.product_height_cm === "" ? null : Number(form.product_height_cm),
      product_width_cm: form.product_width_cm === "" ? null : Number(form.product_width_cm)
    };

    try {
      if (editingId) {
        await apiRequest<Product>(`/api/products/${encodeURIComponent(editingId)}`, {
          method: "PUT",
          body: JSON.stringify(fields)
        });
        setNotice("Product updated.");
      } else {
        await apiRequest<Product>("/api/products", {
          method: "POST",
          body: JSON.stringify({ ...fields, product_id: form.product_id.trim() })
        });
        setNotice("Product created.");
      }
      resetForm();
      await loadProducts();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save product.");
    } finally {
      setSaving(false);
    }
  };

  const deleteProduct = async (product: Product) => {
    if (!window.confirm(`Delete product ${product.product_id}? Products referenced by orders cannot be deleted.`)) return;
    setError("");
    setNotice("");
    try {
      await apiRequest<void>(`/api/products/${encodeURIComponent(product.product_id)}`, { method: "DELETE" });
      setNotice(`Product ${product.product_id} deleted.`);
      await loadProducts();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not delete product.");
    }
  };

  return (
    <>
      <section className="page-heading">
        <div>
          <p className="eyebrow">CATALOG MANAGEMENT</p>
          <h1>Products</h1>
          <p className="subheading">Create, update, and remove product records in your catalog.</p>
        </div>
        <div className="heading-stamp">{products.length} SHOWN</div>
      </section>

      {error && <div className="alert" role="alert">{error}</div>}
      {notice && <div className="alert success-banner" role="status">{notice}</div>}

      <section className="panel product-form-panel">
        <div className="panel-heading">
          <div>
            <h2>{editingId ? `Edit ${editingId}` : "Add a product"}</h2>
            <p>{editingId ? "Update product details. The product ID cannot be changed." : "Create a product record in the database."}</p>
          </div>
          {editingId && <button className="button text-button" onClick={resetForm}>Cancel edit</button>}
        </div>
        <form className="product-form" onSubmit={(event) => void submitForm(event)}>
          <label className="field">
            <span>Product ID</span>
            <input required maxLength={32} disabled={Boolean(editingId)} value={form.product_id} onChange={(event) => setForm((current) => ({ ...current, product_id: event.target.value }))} placeholder="e.g. product-001" />
          </label>
          <label className="field">
            <span>Category</span>
            <select value={form.category_name} onChange={(event) => setForm((current) => ({ ...current, category_name: event.target.value }))}>
              <option value="">Uncategorized</option>
              {categories.map((item) => <option key={item.category_name} value={item.category_name}>{displayCategory(item)}</option>)}
            </select>
          </label>
          {fieldNames.map(([field, label]) => (
            <label className="field" key={field}>
              <span>{label}</span>
              <input min="0" step="1" type="number" value={form[field]} onChange={(event) => setForm((current) => ({ ...current, [field]: event.target.value }))} />
            </label>
          ))}
          <div className="form-actions">
            <button className="button primary" type="submit" disabled={saving}>{saving ? "Saving…" : editingId ? "Save changes" : "Create product"}</button>
            {editingId && <button className="button secondary" type="button" onClick={resetForm}>Cancel</button>}
          </div>
        </form>
      </section>

      <section className="panel catalog-panel">
        <div className="panel-heading">
          <div><h2>Product catalog</h2><p>Showing up to 100 matching products</p></div>
        </div>
        <div className="catalog-filters">
          <label className="field search-field"><span>Search product or category</span><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search…" /></label>
          <label className="field"><span>Category</span>
            <select value={category} onChange={(event) => setCategory(event.target.value)}>
              <option value="">All categories</option>
              {categories.map((item) => <option key={item.category_name} value={item.category_name}>{displayCategory(item)}</option>)}
            </select>
          </label>
        </div>
        <div className="table-scroll">
          <table>
            <thead><tr><th>Product ID</th><th>Category</th><th>Name chars</th><th>Photos</th><th>Weight (g)</th><th>Dimensions (cm)</th><th>Actions</th></tr></thead>
            <tbody>
              {products.map((product) => (
                <tr key={product.product_id}>
                  <td className="primary-cell">{product.product_id}</td>
                  <td>{categories.find((item) => item.category_name === product.category_name)?.category_name_english || product.category_name || "—"}</td>
                  <td>{product.product_name_length ?? "—"}</td>
                  <td>{product.product_photos_qty ?? "—"}</td>
                  <td>{product.product_weight_g ?? "—"}</td>
                  <td>{[product.product_length_cm, product.product_height_cm, product.product_width_cm].map((value) => value ?? "—").join(" × ")}</td>
                  <td><div className="row-actions">
                    <button className="small-action" onClick={() => startEditing(product)}>Edit</button>
                    <button className="small-action danger-action" onClick={() => void deleteProduct(product)}>Delete</button>
                  </div></td>
                </tr>
              ))}
              {!loading && products.length === 0 && <tr><td className="table-empty" colSpan={7}>No products match your filters.</td></tr>}
              {loading && <tr><td className="table-empty" colSpan={7}>Loading products…</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
