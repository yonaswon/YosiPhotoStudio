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

export default function BatchForm() {
  const router = useRouter();
  const [products, setProducts] = useState([]);
  const [category, setCategory] = useState("");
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
      const field = document.querySelector("#add-batch select.input");
      if (field) {
        field.scrollIntoView({ behavior: "smooth", block: "center" });
        field.focus();
      }
    };
    window.addEventListener("yosi:new", handler);
    return () => window.removeEventListener("yosi:new", handler);
  }, []);

  const groups = useMemo(() => groupProducts(products), [products]);
  const visibleGroups = category ? groups.filter(([name]) => name === category) : groups;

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
    <form onSubmit={submit} className="card" id="add-batch">
      <h2 className="card-title">Add batch</h2>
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
            {groups.map(([name, items]) => (
              <option key={name} value={name}>{name} ({items.length})</option>
            ))}
          </select>
        </div>
        <div className="field span-2">
          <label>Item</label>
          <select className="input" value={form.product_code} onChange={(event) => update("product_code", event.target.value)} required>
            <option value="">Select a product</option>
            {visibleGroups.map(([group, items]) => (
              <optgroup key={group} label={group}>
                {items.map((product) => (
                  <option key={product.code} value={product.code}>{clean(product.name)} ({product.code})</option>
                ))}
              </optgroup>
            ))}
          </select>
        </div>
        <div className="field">
          <label>Batch</label>
          <input className="input" value={form.batch} onChange={(event) => update("batch", event.target.value)} />
        </div>
        <div className="field">
          <label>Expiry date</label>
          <input className="input" type="date" value={form.expiry} onChange={(event) => update("expiry", event.target.value)} />
        </div>
        <div className="field">
          <label>Cost price</label>
          <input className="input" type="number" step="0.01" value={form.cost_price} onChange={(event) => update("cost_price", event.target.value)} />
        </div>
        <div className="field">
          <label>Selling price</label>
          <input className="input" type="number" step="0.01" value={form.selling_price} onChange={(event) => update("selling_price", event.target.value)} />
        </div>
        <div className="field">
          <label>Quantity</label>
          <input className="input" type="number" step="0.01" value={form.quantity} onChange={(event) => update("quantity", event.target.value)} />
        </div>
      </div>
      <div className="form-actions">
        <button className="btn primary" disabled={busy} type="submit">{busy ? "Saving..." : "Save batch"}</button>
        {status ? <span className={`inline-note ${status.startsWith("Server accepted") ? "ok" : "err"}`}>{status}</span> : null}
      </div>
    </form>
  );
}
