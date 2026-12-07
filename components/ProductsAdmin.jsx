"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";

import Drawer from "./Drawer";
import FilterChips from "./FilterChips";
import { clean, money } from "../lib/format";

const emptyProduct = { name: "", category: "", uom: "", price: "", initial_stock: "", is_active: true, is_service: false };

async function jsonOrEmpty(url) {
  try {
    const response = await fetch(url, { cache: "no-store" });
    if (!response.ok) return { results: [] };
    return await response.json();
  } catch {
    return { results: [] };
  }
}

export default function ProductsAdmin({ initialCategory = "" }) {
  const router = useRouter();
  const [rows, setRows] = useState([]);
  const [stock, setStock] = useState({});
  const [categories, setCategories] = useState([]);
  const [uoms, setUoms] = useState([]);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState(initialCategory);
  const [drawer, setDrawer] = useState(null);
  const [form, setForm] = useState(emptyProduct);
  const [costForm, setCostForm] = useState({ name: "", amount: "", cost_type: "preferential" });
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [visible, setVisible] = useState(24);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [productsData, stockData, categoryData, uomData] = await Promise.all([
        jsonOrEmpty("/api/data/products?all=1"),
        jsonOrEmpty("/api/data/stock"),
        jsonOrEmpty("/api/data/preferences?type=3"),
        jsonOrEmpty("/api/data/preferences?type=2"),
      ]);
      const seen = new Set();
      setRows((productsData.results || []).filter((row) => {
        if (seen.has(row.code)) return false;
        seen.add(row.code);
        return true;
      }));
      const map = {};
      for (const item of stockData.results || []) map[item.code] = item.quantity;
      setStock(map);
      setCategories(categoryData.results || []);
      setUoms(uomData.results || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    setCategory(initialCategory || "");
  }, [initialCategory]);

  useEffect(() => {
    setVisible(24);
  }, [query, category]);

  useEffect(() => {
    const handler = () => openNew();
    window.addEventListener("yosi:new", handler);
    return () => window.removeEventListener("yosi:new", handler);
  }, []);

  function update(key, value) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function openNew() {
    setForm({ ...emptyProduct, category: category === "Uncategorized" ? "" : category });
    setStatus("");
    setDrawer({ mode: "new", title: "New product" });
  }

  function openEdit(product) {
    setForm({
      name: product.name || "",
      category: product.category || "",
      uom: product.uom || "",
      price: product.price ?? "",
      initial_stock: "",
      is_active: product.is_active !== false,
      is_service: Boolean(product.is_service),
      code: product.code,
    });
    setStatus("");
    setDrawer({ mode: "edit", title: `Edit ${product.name}`, product });
  }

  function openCosts(product) {
    setCostForm({ name: "", amount: "", cost_type: "preferential" });
    setStatus("");
    setDrawer({ mode: "costs", title: `Costs - ${product.name}`, product });
  }

  async function saveProduct(event) {
    event.preventDefault();
    setBusy(true);
    setStatus("");
    const isNew = drawer.mode === "new";
    const body = {
      name: form.name,
      category: form.category,
      uom: form.uom,
      price: Number(form.price || 0),
      is_active: Boolean(form.is_active),
      is_service: Boolean(form.is_service),
    };
    if (isNew) body.initial_stock = Number(form.initial_stock || 0);
    const response = await fetch(isNew ? "/api/data/products" : `/api/data/products/${encodeURIComponent(form.code)}`, {
      method: isNew ? "POST" : "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await response.json();
    setBusy(false);
    if (!response.ok) {
      setStatus(data.detail || "Could not save.");
      return;
    }
    setStatus(`Server accepted #${data.change_id || "?"} — waiting for the studio.`);
    await load();
    router.refresh();
    if (isNew) {
      setCategory("");
      setDrawer(null);
    }
  }

  async function saveCost(event) {
    event.preventDefault();
    setBusy(true);
    setStatus("");
    const response = await fetch(`/api/data/products/${encodeURIComponent(drawer.product.code)}/costs`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: costForm.name,
        amount: Number(costForm.amount || 0),
        cost_type: costForm.cost_type,
      }),
    });
    const data = await response.json();
    setBusy(false);
    if (!response.ok) {
      setStatus(data.detail || "Could not save.");
      return;
    }
    setStatus(`Cost accepted #${data.change_id || "?"} — waiting for the studio.`);
    setCostForm({ name: "", amount: "", cost_type: "preferential" });
    await load();
    const refreshed = (await jsonOrEmpty("/api/data/products?all=1")).results || [];
    const product = refreshed.find((item) => item.code === drawer.product.code);
    setDrawer((current) => ({ ...current, product }));
  }

  async function toggleCost(cost) {
    await fetch(`/api/data/product-costs/${cost.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_active: !cost.is_active }),
    });
    await load();
    const refreshed = (await jsonOrEmpty("/api/data/products?all=1")).results || [];
    const product = refreshed.find((item) => item.code === drawer.product.code);
    setDrawer((current) => ({ ...current, product }));
  }

  const categoryOptions = useMemo(() => {
    const counts = new Map();
    for (const row of rows) {
      const key = clean(row.category) || "Uncategorized";
      counts.set(key, (counts.get(key) || 0) + 1);
    }
    if (category && !counts.has(category)) counts.set(category, 0);
    return [
      { value: "", label: "All products", count: rows.length },
      ...[...counts.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([name, count]) => ({ value: name, label: name, count })),
    ];
  }, [rows, category]);

  const filtered = rows.filter((row) => {
    const rowCategory = clean(row.category) || "Uncategorized";
    if (category && rowCategory !== category) return false;
    if (!query) return true;
    const text = `${row.name} ${row.code} ${row.category}`.toLowerCase();
    return text.includes(query.toLowerCase());
  });

  const visibleRows = filtered.slice(0, visible);
  const lowStock = rows.filter((row) => !row.is_service && Number(stock[row.code] ?? 0) <= 0).length;

  return (
    <>
      <div className="toolbar">
        <input
          className="input"
          placeholder="Search product, code or category"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          aria-label="Search products"
        />
        <button className="btn primary" type="button" onClick={openNew}>+ New product</button>
      </div>

      <div className="stat-strip">
        <div><span>Products</span><strong>{rows.length}</strong></div>
        <div><span>Categories</span><strong>{Math.max(0, categoryOptions.length - 1)}</strong></div>
        <div><span>Out of stock</span><strong className={lowStock ? "value-neg" : ""}>{lowStock}</strong></div>
      </div>

      <FilterChips options={categoryOptions} value={category} onSelect={setCategory} className="category-filter" />

      <div className="card table-card">
        <table className="table-products">
          <thead>
            <tr>
              <th>Product</th>
              <th>Category</th>
              <th>UoM</th>
              <th className="num">Price</th>
              <th className="num">Stock</th>
              <th>Costs</th>
              <th>Status</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={8}><div className="empty">Loading products...</div></td></tr>
            ) : null}
            {visibleRows.map((row) => {
              const quantity = Number(stock[row.code] ?? 0);
              return (
                <tr key={row.code}>
                  <td>
                    <div>{clean(row.name)}</div>
                    <div className="muted" style={{ fontSize: 12 }}>{clean(row.code)}</div>
                  </td>
                  <td><span className="category-pill">{clean(row.category) || "Uncategorized"}</span></td>
                  <td>{clean(row.uom) || "-"}</td>
                  <td className="num">{money(row.price)}</td>
                  <td className={`num ${quantity <= 0 ? "value-neg" : quantity <= 5 ? "value-warn" : ""}`}>
                    {row.is_service ? "service" : quantity}
                  </td>
                  <td>
                    {row.costs?.length ? (
                      <div className="pill-row">
                        {row.costs.map((cost) => (
                          <span key={cost.id} className={`badge ${cost.is_active ? "blue" : "grey"}`}>
                            {clean(cost.name)}: {money(cost.amount)}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <span className="muted">No costs</span>
                    )}
                  </td>
                  <td>
                    <span className={`badge ${row.is_active === false ? "grey" : "green"}`}>
                      {row.is_active === false ? "inactive" : "active"}
                    </span>
                    {row.is_service ? <span className="badge blue" style={{ marginLeft: 6 }}>service</span> : null}
                  </td>
                  <td>
                    <div className="row-actions">
                      <button className="btn small ghost" onClick={() => openEdit(row)}>Edit</button>
                      <button className="btn small ghost" onClick={() => openCosts(row)}>Costs</button>
                    </div>
                  </td>
                </tr>
              );
            })}
            {!filtered.length && !loading ? (
              <tr><td colSpan={8}><div className="empty">No products found. Try another category or search.</div></td></tr>
            ) : null}
          </tbody>
        </table>
      </div>

      {filtered.length ? (
        <div className="list-more">
          <span>Showing {visibleRows.length} of {filtered.length} product(s)</span>
          {visibleRows.length < filtered.length ? (
            <button className="btn small ghost" type="button" onClick={() => setVisible((value) => value + 24)}>
              Show more
            </button>
          ) : null}
        </div>
      ) : null}

      <Drawer
        open={Boolean(drawer)}
        title={drawer?.title || ""}
        subtitle={drawer?.mode === "costs" ? "Outside costs for this product" : "Sent to the shop PC when saved"}
        onClose={() => setDrawer(null)}
      >
        {drawer?.mode === "costs" ? (
          <>
            <table>
              <thead>
                <tr><th>Name</th><th>Type</th><th className="num">Amount</th><th>Status</th><th /></tr>
              </thead>
              <tbody>
                {(drawer.product.costs || []).map((cost) => (
                  <tr key={cost.id}>
                    <td>{clean(cost.name)}</td>
                    <td><span className={`badge ${cost.cost_type === "automatic" ? "blue" : "grey"}`}>{cost.cost_type === "automatic" ? "Automatic" : cost.cost_type === "staged" ? "Staged" : "Preferential"}</span></td>
                    <td className="num">{money(cost.amount)}</td>
                    <td><span className={`badge ${cost.is_active ? "green" : "grey"}`}>{cost.is_active ? "active" : "off"}</span></td>
                    <td className="num">
                      <button className="btn small ghost" onClick={() => toggleCost(cost)}>
                        {cost.is_active ? "Disable" : "Enable"}
                      </button>
                    </td>
                  </tr>
                ))}
                {!(drawer.product.costs || []).length ? (
                  <tr><td colSpan={5}><div className="empty">No costs yet.</div></td></tr>
                ) : null}
              </tbody>
            </table>

            <form onSubmit={saveCost} style={{ marginTop: 16 }}>
              <h3 style={{ fontSize: 14, marginBottom: 8 }}>Add cost</h3>
              <div className="form-grid">
                <div className="field">
                  <label>Name</label>
                  <input className="input" value={costForm.name} onChange={(event) => setCostForm({ ...costForm, name: event.target.value })} required />
                </div>
                <div className="field">
                  <label>Amount</label>
                  <input className="input" type="number" step="0.01" value={costForm.amount} onChange={(event) => setCostForm({ ...costForm, amount: event.target.value })} required />
                </div>
                <div className="field">
                  <label>Type</label>
                  <select className="input" value={costForm.cost_type} onChange={(event) => setCostForm({ ...costForm, cost_type: event.target.value })}>
                    <option value="preferential">Preferential — cashier selects it</option>
                    <option value="automatic">Automatic — always added</option>
                    <option value="staged">Staged — saved as draft until recorded</option>
                  </select>
                </div>
              </div>
              <div className="form-actions">
                <button className="btn primary" disabled={busy} type="submit">Add cost</button>
                {status ? <span className={`inline-note ${status.startsWith("Cost accepted") || status.startsWith("Server accepted") ? "ok" : "err"}`}>{status}</span> : null}
              </div>
            </form>
          </>
        ) : (
          <form onSubmit={saveProduct}>
            <div className="form-grid">
              <div className="field span-2">
                <label>Name</label>
                <input className="input" value={form.name} onChange={(event) => update("name", event.target.value)} required />
              </div>
              <div className="field">
                <label>Category</label>
                <input
                  className="input"
                  list="product-category-options"
                  value={form.category}
                  onChange={(event) => update("category", event.target.value)}
                  placeholder="Choose or type a category"
                  autoComplete="off"
                />
                <datalist id="product-category-options">
                  {categories.map((item) => <option key={item.code} value={item.description} />)}
                </datalist>
                <span className="field-hint">Use Categories to rename or retire a category.</span>
              </div>
              <div className="field">
                <label>Unit of measurement</label>
                <input
                  className="input"
                  list="product-uom-options"
                  value={form.uom}
                  onChange={(event) => update("uom", event.target.value)}
                  placeholder="Choose or type a unit"
                  autoComplete="off"
                />
                <datalist id="product-uom-options">
                  {uoms.map((item) => <option key={item.code} value={item.description} />)}
                </datalist>
              </div>
              <div className="field">
                <label>Price</label>
                <input className="input" type="number" step="0.01" value={form.price} onChange={(event) => update("price", event.target.value)} required />
              </div>
              {drawer?.mode === "new" ? (
                <div className="field">
                  <label>Initial stock</label>
                  <input className="input" type="number" step="0.01" value={form.initial_stock} onChange={(event) => update("initial_stock", event.target.value)} />
                </div>
              ) : null}
              <div className="field">
                <label>Options</label>
                <label className="check-line">
                  <input type="checkbox" checked={form.is_active} onChange={(event) => update("is_active", event.target.checked)} /> Is active
                </label>
                <label className="check-line">
                  <input type="checkbox" checked={form.is_service} onChange={(event) => update("is_service", event.target.checked)} /> Is service
                </label>
              </div>
            </div>
            <div className="form-actions">
              <button className="btn primary" disabled={busy} type="submit">{busy ? "Saving..." : "Save product"}</button>
              {status ? <span className={`inline-note ${status.startsWith("Server accepted") ? "ok" : "err"}`}>{status}</span> : null}
            </div>
          </form>
        )}
      </Drawer>
    </>
  );
}
