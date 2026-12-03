"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";

import Drawer from "./Drawer";
import { clean, money } from "../lib/format";

const emptyProduct = { name: "", category: "", uom: "", price: "", initial_stock: "", is_active: true, is_service: false };

export default function ProductsAdmin() {
  const router = useRouter();
  const [rows, setRows] = useState([]);
  const [stock, setStock] = useState({});
  const [query, setQuery] = useState("");
  const [drawer, setDrawer] = useState(null);
  const [form, setForm] = useState(emptyProduct);
  const [costForm, setCostForm] = useState({ name: "", amount: "", cost_type: "preferential" });
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [productsResponse, stockResponse] = await Promise.all([
        fetch("/api/data/products?all=1", { cache: "no-store" }),
        fetch("/api/data/stock", { cache: "no-store" }),
      ]);
      const products = await productsResponse.json();
      const stockData = await stockResponse.json();
      const seen = new Set();
      setRows((products.results || []).filter((row) => {
        if (seen.has(row.code)) return false;
        seen.add(row.code);
        return true;
      }));
      const map = {};
      for (const item of stockData.results || []) map[item.code] = item.quantity;
      setStock(map);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    const handler = () => openNew();
    window.addEventListener("yosi:new", handler);
    return () => window.removeEventListener("yosi:new", handler);
  }, []);

  function update(key, value) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function openNew() {
    setForm(emptyProduct);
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
    if (isNew) setDrawer(null);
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
    const refreshed = (await (await fetch("/api/data/products?all=1", { cache: "no-store" })).json()).results || [];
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
    const refreshed = (await (await fetch("/api/data/products?all=1", { cache: "no-store" })).json()).results || [];
    const product = refreshed.find((item) => item.code === drawer.product.code);
    setDrawer((current) => ({ ...current, product }));
  }

  const filtered = rows.filter((row) => {
    if (!query) return true;
    const text = `${row.name} ${row.code} ${row.category}`.toLowerCase();
    return text.includes(query.toLowerCase());
  });

  return (
    <>
      <div className="toolbar">
        <input className="input" placeholder="Search product or code" value={query} onChange={(e) => setQuery(e.target.value)} />
        <button className="btn primary" type="button" onClick={openNew}>+ New product</button>
      </div>

      <div className="card" style={{ padding: 0, overflow: "hidden" }}>
        <table>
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
            {filtered.map((row) => (
              <tr key={row.code}>
                <td>
                  <div>{clean(row.name)}</div>
                  <div className="muted" style={{ fontSize: 12 }}>{clean(row.code)}</div>
                </td>
                <td>{clean(row.category) || "-"}</td>
                <td>{clean(row.uom) || "-"}</td>
                <td className="num">{money(row.price)}</td>
                <td className="num">{stock[row.code] ?? 0}</td>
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
            ))}
            {!filtered.length && !loading ? (
              <tr><td colSpan={8}><div className="empty">No products found.</div></td></tr>
            ) : null}
          </tbody>
        </table>
      </div>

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
                    <td><span className={`badge ${cost.cost_type === "automatic" ? "blue" : "grey"}`}>{cost.cost_type === "automatic" ? "Automatic" : "Preferential"}</span></td>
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
                  <input className="input" value={costForm.name} onChange={(e) => setCostForm({ ...costForm, name: e.target.value })} required />
                </div>
                <div className="field">
                  <label>Amount</label>
                  <input className="input" type="number" step="0.01" value={costForm.amount} onChange={(e) => setCostForm({ ...costForm, amount: e.target.value })} required />
                </div>
                <div className="field">
                  <label>Type</label>
                  <select className="input" value={costForm.cost_type} onChange={(e) => setCostForm({ ...costForm, cost_type: e.target.value })}>
                    <option value="preferential">Preferential — cashier selects it</option>
                    <option value="automatic">Automatic — always added</option>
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
                <input className="input" value={form.name} onChange={(e) => update("name", e.target.value)} required />
              </div>
              <div className="field">
                <label>Category</label>
                <input className="input" value={form.category} onChange={(e) => update("category", e.target.value)} />
              </div>
              <div className="field">
                <label>Unit of measurement</label>
                <input className="input" value={form.uom} onChange={(e) => update("uom", e.target.value)} />
              </div>
              <div className="field">
                <label>Price</label>
                <input className="input" type="number" step="0.01" value={form.price} onChange={(e) => update("price", e.target.value)} required />
              </div>
              {drawer?.mode === "new" ? (
                <div className="field">
                  <label>Initial stock</label>
                  <input className="input" type="number" step="0.01" value={form.initial_stock} onChange={(e) => update("initial_stock", e.target.value)} />
                </div>
              ) : null}
              <div className="field">
                <label>Options</label>
                <label style={{ display: "block", fontSize: 13, marginTop: 4 }}>
                  <input type="checkbox" checked={form.is_active} onChange={(e) => update("is_active", e.target.checked)} /> Is active
                </label>
                <label style={{ display: "block", fontSize: 13 }}>
                  <input type="checkbox" checked={form.is_service} onChange={(e) => update("is_service", e.target.checked)} /> Is service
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
