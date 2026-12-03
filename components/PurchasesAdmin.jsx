"use client";

import { useCallback, useEffect, useState } from "react";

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

export default function PurchasesAdmin() {
  const [products, setProducts] = useState([]);
  const [rows, setRows] = useState([]);
  const [form, setForm] = useState(empty);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const [p, b] = await Promise.all([
      fetch("/api/data/products?all=1", { cache: "no-store" }).then((r) => r.json()),
      fetch("/api/data/batches?page_size=100", { cache: "no-store" }).then((r) => r.json()),
    ]);
    setProducts(p.results || []);
    setRows(b.results || []);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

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
    <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) 380px", gap: 18, alignItems: "start" }}>
      <div className="card" style={{ padding: 0, overflow: "hidden" }}>
        <table>
          <thead>
            <tr>
              <th>Date</th>
              <th>Supplier</th>
              <th>Invoice</th>
              <th>Product</th>
              <th>Batch</th>
              <th className="num">Qty</th>
              <th className="num">Cost</th>
              <th className="num">Sell</th>
              <th>Shelf</th>
              <th>Remark</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                <td className="muted">{row.purchase_date || "-"}</td>
                <td>{clean(row.supplier) || "-"}</td>
                <td className="code">{clean(row.invoice) || "-"}</td>
                <td>{clean(row.product_code)}</td>
                <td>{clean(row.batch)}</td>
                <td className="num">{row.quantity}</td>
                <td className="num">{money(row.cost_price)}</td>
                <td className="num">{money(row.selling_price)}</td>
                <td>{clean(row.shelf_no) || "-"}</td>
                <td className="muted">{clean(row.remark) || "-"}</td>
              </tr>
            ))}
            {!rows.length ? (
              <tr><td colSpan={10}><div className="empty">No purchases/stock receipts yet.</div></td></tr>
            ) : null}
          </tbody>
        </table>
      </div>

      <form className="card" onSubmit={submit}>
        <h2 className="card-title">Add purchase / stock receipt</h2>
        <div className="form-grid">
          <div className="field">
            <label>Supplier</label>
            <input className="input" value={form.supplier} onChange={(e) => setForm({ ...form, supplier: e.target.value })} />
          </div>
          <div className="field">
            <label>Invoice</label>
            <input className="input" value={form.invoice} onChange={(e) => setForm({ ...form, invoice: e.target.value })} />
          </div>
          <div className="field">
            <label>Date</label>
            <input className="input" type="date" value={form.purchase_date} onChange={(e) => setForm({ ...form, purchase_date: e.target.value })} />
          </div>
          <div className="field">
            <label>Shelf</label>
            <input className="input" value={form.shelf_no} onChange={(e) => setForm({ ...form, shelf_no: e.target.value })} />
          </div>
          <div className="field span-2">
            <label>Product</label>
            <select className="input" value={form.product_code} onChange={(e) => setForm({ ...form, product_code: e.target.value })} required>
              <option value="">Select a product</option>
              {products.map((product) => (
                <option key={product.code} value={product.code}>{product.code} - {clean(product.name)}</option>
              ))}
            </select>
          </div>
          <div className="field">
            <label>Batch</label>
            <input className="input" value={form.batch} onChange={(e) => setForm({ ...form, batch: e.target.value })} />
          </div>
          <div className="field">
            <label>Expiry</label>
            <input className="input" type="date" value={form.expiry} onChange={(e) => setForm({ ...form, expiry: e.target.value })} />
          </div>
          <div className="field">
            <label>Quantity</label>
            <input className="input" type="number" step="0.01" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} required />
          </div>
          <div className="field">
            <label>Unit cost</label>
            <input className="input" type="number" step="0.01" value={form.cost_price} onChange={(e) => setForm({ ...form, cost_price: e.target.value })} />
          </div>
          <div className="field">
            <label>Selling price</label>
            <input className="input" type="number" step="0.01" value={form.selling_price} onChange={(e) => setForm({ ...form, selling_price: e.target.value })} />
          </div>
          <div className="field span-2">
            <label>Remark</label>
            <input className="input" value={form.remark} onChange={(e) => setForm({ ...form, remark: e.target.value })} />
          </div>
        </div>
        <div className="form-actions">
          <button className="btn primary" disabled={busy} type="submit">{busy ? "Saving..." : "Save purchase"}</button>
          {status ? <span className={`inline-note ${status.startsWith("Server accepted") ? "ok" : "err"}`}>{status}</span> : null}
        </div>
      </form>
    </div>
  );
}
