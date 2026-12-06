"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import FilterChips from "./FilterChips";
import { clean, money } from "../lib/format";

const empty = {
  supplier: "",
  invoice: "",
  purchase_date: new Date().toISOString().slice(0, 10),
  product_code: "",
  batch: "",
  expiry: "",
  quantity: "",
  cost_price: "",
  selling_price: "",
  shelf_no: "",
  remark: "",
};

function groupProducts(products) {
  const groups = new Map();
  for (const product of products) {
    const key = clean(product.category) || "Uncategorized";
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(product);
  }
  return [...groups.entries()].sort(([a], [b]) => a.localeCompare(b));
}

export default function PurchasesAdmin({ initialCategory = "" }) {
  const [products, setProducts] = useState([]);
  const [rows, setRows] = useState([]);
  const [category, setCategory] = useState(initialCategory);
  const [query, setQuery] = useState("");
  const [form, setForm] = useState(empty);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [visible, setVisible] = useState(20);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [productsData, batchesData] = await Promise.all([
        fetch("/api/data/products?all=1", { cache: "no-store" }).then((response) => response.json()),
        fetch("/api/data/batches?page_size=100", { cache: "no-store" }).then((response) => response.json()),
      ]);
      setProducts(productsData.results || []);
      setRows(batchesData.results || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    const handler = () => {
      const form = document.querySelector("#add-purchase");
      if (form) {
        form.scrollIntoView({ behavior: "smooth", block: "start" });
        form.querySelector("input")?.focus();
      }
    };
    window.addEventListener("yosi:new", handler);
    return () => window.removeEventListener("yosi:new", handler);
  }, []);

  useEffect(() => {
    setCategory(initialCategory || "");
  }, [initialCategory]);

  useEffect(() => {
    setVisible(20);
  }, [query, category]);

  const productByCode = useMemo(
    () => new Map(products.map((product) => [product.code, product])),
    [products],
  );
  const groups = useMemo(() => groupProducts(products), [products]);

  const categoryOptions = useMemo(() => {
    const counts = new Map();
    for (const row of rows) {
      const key = clean(productByCode.get(row.product_code)?.category) || "Uncategorized";
      counts.set(key, (counts.get(key) || 0) + 1);
    }
    if (category && !counts.has(category)) counts.set(category, 0);
    return [
      { value: "", label: "All categories", count: rows.length },
      ...[...counts.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([name, count]) => ({ value: name, label: name, count })),
    ];
  }, [rows, productByCode, category]);

  const filtered = rows.filter((row) => {
    const rowCategory = clean(productByCode.get(row.product_code)?.category) || "Uncategorized";
    if (category && rowCategory !== category) return false;
    if (!query) return true;
    const text = `${row.supplier} ${row.invoice} ${row.product_code} ${row.batch} ${row.shelf_no} ${row.remark}`.toLowerCase();
    return text.includes(query.toLowerCase());
  });

  const visibleRows = filtered.slice(0, visible);

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setStatus("");
    const response = await fetch("/api/data/batches", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        supplier: form.supplier,
        invoice: form.invoice,
        purchase_date: form.purchase_date,
        product_code: form.product_code,
        batch: form.batch,
        expiry: form.expiry || null,
        quantity: Number(form.quantity || 0),
        cost_price: Number(form.cost_price || 0),
        selling_price: Number(form.selling_price || 0),
        shelf_no: form.shelf_no,
        remark: form.remark,
      }),
    });
    const data = await response.json();
    setBusy(false);
    if (!response.ok) {
      setStatus(data.detail || "Could not save.");
      return;
    }
    setStatus(`Server accepted #${data.change_id || "?"} — waiting for the studio.`);
    setForm({ ...empty, supplier: form.supplier });
    await load();
  }

  return (
    <>
      <div className="toolbar">
        <input
          className="input"
          placeholder="Search supplier, invoice, product or batch"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          aria-label="Search purchases"
        />
      </div>

      <FilterChips options={categoryOptions} value={category} onSelect={setCategory} className="category-filter" />

      <div className="split-layout">
        <div className="table-column">
        <div className="card table-card">
          <table className="table-purchases">
            <thead>
              <tr>
                <th>Date</th>
                <th>Supplier</th>
                <th>Invoice</th>
                <th>Product</th>
                <th>Category</th>
                <th>Batch</th>
                <th className="num">Qty</th>
                <th className="num">Cost</th>
                <th className="num">Sell</th>
                <th>Shelf</th>
                <th>Remark</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={11}><div className="empty">Loading purchases...</div></td></tr>
              ) : null}
              {visibleRows.map((row) => {
                const product = productByCode.get(row.product_code);
                return (
                  <tr key={row.id}>
                    <td className="muted">{row.purchase_date || "-"}</td>
                    <td>{clean(row.supplier) || "-"}</td>
                    <td className="code">{clean(row.invoice) || "-"}</td>
                    <td>
                      <div>{clean(product?.name) || clean(row.product_code)}</div>
                      <div className="muted" style={{ fontSize: 12 }}>{clean(row.product_code)}</div>
                    </td>
                    <td><span className="category-pill">{clean(product?.category) || "Uncategorized"}</span></td>
                    <td>{clean(row.batch)}</td>
                    <td className="num">{row.quantity}</td>
                    <td className="num">{money(row.cost_price)}</td>
                    <td className="num">{money(row.selling_price)}</td>
                    <td>{clean(row.shelf_no) || "-"}</td>
                    <td className="muted">{clean(row.remark) || "-"}</td>
                  </tr>
                );
              })}
              {!loading && !filtered.length ? (
                <tr><td colSpan={11}><div className="empty">No purchases matched this category or search.</div></td></tr>
              ) : null}
            </tbody>
          </table>
        </div>

        {!loading && filtered.length ? (
          <div className="list-more">
            <span>Showing {visibleRows.length} of {filtered.length} purchase(s)</span>
            {visibleRows.length < filtered.length ? (
              <button className="btn small ghost" type="button" onClick={() => setVisible((value) => value + 20)}>
                Show more
              </button>
            ) : null}
          </div>
        ) : null}
        </div>

        <form className="card" onSubmit={submit} id="add-purchase">
          <h2 className="card-title">Add purchase / stock receipt</h2>
          <div className="form-grid">
            <div className="field">
              <label>Supplier</label>
              <input className="input" value={form.supplier} onChange={(event) => setForm({ ...form, supplier: event.target.value })} />
            </div>
            <div className="field">
              <label>Invoice</label>
              <input className="input" value={form.invoice} onChange={(event) => setForm({ ...form, invoice: event.target.value })} />
            </div>
            <div className="field">
              <label>Date</label>
              <input className="input" type="date" value={form.purchase_date} onChange={(event) => setForm({ ...form, purchase_date: event.target.value })} />
            </div>
            <div className="field">
              <label>Shelf</label>
              <input className="input" value={form.shelf_no} onChange={(event) => setForm({ ...form, shelf_no: event.target.value })} />
            </div>
            <div className="field span-2">
              <label>Product</label>
              <select className="input" value={form.product_code} onChange={(event) => setForm({ ...form, product_code: event.target.value })} required>
                <option value="">Select a product</option>
                {groups.map(([group, items]) => (
                  <optgroup key={group} label={group}>
                    {items.map((product) => (
                      <option key={product.code} value={product.code}>{product.code} - {clean(product.name)}</option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>
            <div className="field">
              <label>Batch</label>
              <input className="input" value={form.batch} onChange={(event) => setForm({ ...form, batch: event.target.value })} />
            </div>
            <div className="field">
              <label>Expiry</label>
              <input className="input" type="date" value={form.expiry} onChange={(event) => setForm({ ...form, expiry: event.target.value })} />
            </div>
            <div className="field">
              <label>Quantity</label>
              <input className="input" type="number" step="0.01" value={form.quantity} onChange={(event) => setForm({ ...form, quantity: event.target.value })} required />
            </div>
            <div className="field">
              <label>Unit cost</label>
              <input className="input" type="number" step="0.01" value={form.cost_price} onChange={(event) => setForm({ ...form, cost_price: event.target.value })} />
            </div>
            <div className="field">
              <label>Selling price</label>
              <input className="input" type="number" step="0.01" value={form.selling_price} onChange={(event) => setForm({ ...form, selling_price: event.target.value })} />
            </div>
            <div className="field span-2">
              <label>Remark</label>
              <input className="input" value={form.remark} onChange={(event) => setForm({ ...form, remark: event.target.value })} />
            </div>
          </div>
          <div className="form-actions">
            <button className="btn primary" disabled={busy} type="submit">{busy ? "Saving..." : "Save purchase"}</button>
            {status ? <span className={`inline-note ${status.startsWith("Server accepted") ? "ok" : "err"}`}>{status}</span> : null}
          </div>
        </form>
      </div>
    </>
  );
}
