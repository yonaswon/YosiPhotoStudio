"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";

import { clean } from "../lib/format";

function groupProducts(products) {
  const groups = new Map();
  for (const product of products) {
    const key = clean(product.category) || "Uncategorized";
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(product);
  }
  return [...groups.entries()].sort(([a], [b]) => a.localeCompare(b));
}

export default function StockAddForm() {
  const router = useRouter();
  const [products, setProducts] = useState([]);
  const [category, setCategory] = useState("");
  const [form, setForm] = useState({ product_code: "", quantity: "", note: "" });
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
      const field = document.querySelector("#add-stock select.input");
      if (field) {
        field.scrollIntoView({ behavior: "smooth", block: "center" });
        field.focus();
      }
    };
    window.addEventListener("yosi:new", handler);
    return () => window.removeEventListener("yosi:new", handler);
  }, []);

  const groups = useMemo(() => groupProducts(products), [products]);
  const categories = useMemo(
    () => groups.map(([name, items]) => ({ name, count: items.length })),
    [groups],
  );
  const visibleGroups = category ? groups.filter(([name]) => name === category) : groups;

  function update(key, value) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setStatus("");
    const response = await fetch("/api/data/stock", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        product_code: form.product_code,
        quantity: Number(form.quantity || 0),
        note: form.note,
      }),
    });
    const data = await response.json();
    setBusy(false);
    if (!response.ok) {
      setStatus(data.detail || "Could not save.");
      return;
    }
    setStatus(`Server accepted #${data.change_id || "?"} — waiting for the studio.`);
    setForm({ product_code: "", quantity: "", note: "" });
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="card" id="add-stock">
      <h2 className="card-title">Add stock</h2>
      <div className="form-grid">
        <div className="field span-2">
          <label>Category</label>
          <select
            className="input"
            value={category}
            onChange={(event) => {
              setCategory(event.target.value);
              setForm((current) => ({ ...current, product_code: "" }));
            }}
          >
            <option value="">All categories</option>
            {categories.map((item) => (
              <option key={item.name} value={item.name}>{item.name} ({item.count})</option>
            ))}
          </select>
        </div>
        <div className="field span-2">
          <label>Product</label>
          <select className="input" value={form.product_code} onChange={(event) => update("product_code", event.target.value)} required>
            <option value="">Select a product</option>
            {visibleGroups.map(([group, items]) => (
              <optgroup key={group} label={group}>
                {items.map((product) => (
                  <option key={product.code} value={product.code}>
                    {clean(product.name)} ({product.code})
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </div>
        <div className="field">
          <label>Quantity</label>
          <input className="input" type="number" step="0.01" value={form.quantity} onChange={(event) => update("quantity", event.target.value)} required />
        </div>
        <div className="field">
          <label>Remark</label>
          <input className="input" value={form.note} onChange={(event) => update("note", event.target.value)} />
        </div>
      </div>
      <div className="form-actions">
        <button className="btn primary" disabled={busy} type="submit">{busy ? "Saving..." : "Save stock"}</button>
        {status ? <span className={`inline-note ${status.startsWith("Server accepted") ? "ok" : "err"}`}>{status}</span> : null}
      </div>
    </form>
  );
}
