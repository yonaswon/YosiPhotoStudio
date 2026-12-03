"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

export default function BatchForm() {
  const router = useRouter();
  const [products, setProducts] = useState([]);
  const [form, setForm] = useState({ product_code: "", batch: "", expiry: "", cost_price: "", selling_price: "", quantity: "" });
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch("/api/data/products?all=1", { cache: "no-store" })
      .then((response) => response.json())
      .then((data) => setProducts(data.results || []))
      .catch(() => setProducts([]));
  }, []);

  useEffect(() => {
    const handler = () => {
      const field = document.querySelector("select.input");
      if (field) {
        field.scrollIntoView({ behavior: "smooth", block: "center" });
        field.focus();
      }
    };
    window.addEventListener("yosi:new", handler);
    return () => window.removeEventListener("yosi:new", handler);
  }, []);

  function update(key, value) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setStatus("");
    const response = await fetch("/api/data/batches", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        product_code: form.product_code,
        batch: form.batch,
        expiry: form.expiry || null,
        cost_price: Number(form.cost_price || 0),
        selling_price: Number(form.selling_price || 0),
        quantity: Number(form.quantity || 0),
      }),
    });
    const data = await response.json();
    setBusy(false);
    if (!response.ok) {
      setStatus(data.detail || "Could not save.");
      return;
    }
    setStatus(`Server accepted #${data.change_id || "?"} — waiting for the studio.`);
    setForm({ product_code: "", batch: "", expiry: "", cost_price: "", selling_price: "", quantity: "" });
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="card">
      <h2 className="card-title">Add batch</h2>
      <div className="form-grid">
        <div className="field span-2">
          <label>Item</label>
          <select className="input" value={form.product_code} onChange={(e) => update("product_code", e.target.value)} required>
            <option value="">Select a product</option>
            {products.map((product) => (
              <option key={product.code} value={product.code}>{product.name} ({product.code})</option>
            ))}
          </select>
        </div>
        <div className="field">
          <label>Batch</label>
          <input className="input" value={form.batch} onChange={(e) => update("batch", e.target.value)} />
        </div>
        <div className="field">
          <label>Expiry date</label>
          <input className="input" type="date" value={form.expiry} onChange={(e) => update("expiry", e.target.value)} />
        </div>
        <div className="field">
          <label>Cost price</label>
          <input className="input" type="number" step="0.01" value={form.cost_price} onChange={(e) => update("cost_price", e.target.value)} />
        </div>
        <div className="field">
          <label>Selling price</label>
          <input className="input" type="number" step="0.01" value={form.selling_price} onChange={(e) => update("selling_price", e.target.value)} />
        </div>
        <div className="field">
          <label>Quantity</label>
          <input className="input" type="number" step="0.01" value={form.quantity} onChange={(e) => update("quantity", e.target.value)} />
        </div>
      </div>
      <div className="form-actions">
        <button className="btn primary" disabled={busy} type="submit">{busy ? "Saving..." : "Save batch"}</button>
        {status ? <span className={`inline-note ${status.startsWith("Server accepted") ? "ok" : "err"}`}>{status}</span> : null}
      </div>
    </form>
  );
}
