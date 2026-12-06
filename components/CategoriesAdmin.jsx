"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";

import Drawer from "./Drawer";
import { clean } from "../lib/format";

const emptyForm = { description: "", is_active: true };

async function jsonOrEmpty(url) {
  try {
    const response = await fetch(url, { cache: "no-store" });
    if (!response.ok) return { results: [] };
    return await response.json();
  } catch {
    return { results: [] };
  }
}

function CategoryTable({ title, subtitle, rows, type, loading, onAdd, onEdit, onToggle, countFor }) {
  return (
    <div className="card table-card">
      <div className="card-heading">
        <div>
          <h2 className="card-title">{title}</h2>
          <p className="card-note">{subtitle}</p>
        </div>
        <button className="btn small primary" type="button" onClick={onAdd}>
          + Add
        </button>
      </div>
      <table>
        <thead>
          <tr>
            <th>Name</th>
            <th>Code</th>
            <th className="num">Products</th>
            <th>Status</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {loading ? (
            <tr><td colSpan={5}><div className="empty">Loading categories...</div></td></tr>
          ) : null}
          {!loading ? rows.map((row) => (
            <tr key={row.code}>
              <td>
                {type === 3 ? (
                  <Link className="text-link" href={`/products?category=${encodeURIComponent(row.description)}`}>
                    {clean(row.description)}
                  </Link>
                ) : (
                  <span>{clean(row.description)}</span>
                )}
              </td>
              <td className="code muted">{row.code}</td>
              <td className="num">{countFor(type, row.description)}</td>
              <td>
                <span className={`badge ${row.is_active === false ? "grey" : "green"}`}>
                  {row.is_active === false ? "off" : "active"}
                </span>
              </td>
              <td>
                <div className="row-actions">
                  <button className="btn small ghost" type="button" onClick={() => onEdit(row, type)}>Rename</button>
                  <button className="btn small ghost" type="button" onClick={() => onToggle(row)}>
                    {row.is_active === false ? "Enable" : "Disable"}
                  </button>
                </div>
              </td>
            </tr>
          )) : null}
          {!loading && !rows.length ? (
            <tr><td colSpan={5}><div className="empty">Nothing here yet. Add the first one.</div></td></tr>
          ) : null}
        </tbody>
      </table>
    </div>
  );
}

export default function CategoriesAdmin() {
  const [rows, setRows] = useState([]);
  const [products, setProducts] = useState([]);
  const [drawer, setDrawer] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [categoriesData, uomsData, productsData] = await Promise.all([
        jsonOrEmpty("/api/data/preferences?type=3"),
        jsonOrEmpty("/api/data/preferences?type=2"),
        jsonOrEmpty("/api/data/products?all=1"),
      ]);
      setRows([...(categoriesData.results || []), ...(uomsData.results || [])]);
      setProducts(productsData.results || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    const handler = () => openNew(3);
    window.addEventListener("yosi:new", handler);
    return () => window.removeEventListener("yosi:new", handler);
  }, []);

  function openNew(type) {
    setForm(emptyForm);
    setStatus("");
    setDrawer({
      mode: "new",
      type,
      title: type === 3 ? "New product category" : "New unit of measure",
      subtitle: "It will be available in the product form immediately.",
    });
  }

  function openEdit(row, type) {
    setForm({ description: row.description || "", is_active: row.is_active !== false });
    setStatus("");
    setDrawer({
      mode: "edit",
      type,
      row,
      title: type === 3 ? "Rename category" : "Rename unit",
      subtitle: type === 3
        ? "Renaming updates every product with this category and queues the change for the studio."
        : "Renaming updates every product with this unit and queues the change for the studio.",
    });
  }

  async function save(event) {
    event.preventDefault();
    setBusy(true);
    setStatus("");
    const isNew = drawer.mode === "new";
    const body = isNew
      ? { description: form.description, type: drawer.type, is_active: Boolean(form.is_active) }
      : { description: form.description, is_active: Boolean(form.is_active) };
    const response = await fetch(isNew ? "/api/data/preferences" : `/api/data/preferences/${drawer.row.code}`, {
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
    await load();
    setDrawer(null);
  }

  async function toggle(row) {
    const response = await fetch(`/api/data/preferences/${row.code}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_active: row.is_active === false }),
    });
    if (response.ok) await load();
  }

  const categories = useMemo(() => rows.filter((row) => Number(row.type) === 3), [rows]);
  const uoms = useMemo(() => rows.filter((row) => Number(row.type) === 2), [rows]);

  function countFor(type, description) {
    const field = Number(type) === 3 ? "category" : "uom";
    const needle = clean(description).toLowerCase();
    return products.filter((product) => clean(product[field]).toLowerCase() === needle).length;
  }

  return (
    <>
      <div className="toolbar">
        <button className="btn primary" type="button" onClick={() => openNew(3)}>+ New category</button>
        <button className="btn ghost" type="button" onClick={() => openNew(2)}>+ New unit</button>
        <span className="toolbar-note">Renaming here updates the matching products and sends the change to the shop PC.</span>
      </div>

      <div className="grid grid-2 category-grid">
        <CategoryTable
          title="Product categories"
          subtitle="Used by category filters across products, stock, purchases and batches."
          rows={categories}
          type={3}
          loading={loading}
          onAdd={() => openNew(3)}
          onEdit={openEdit}
          onToggle={toggle}
          countFor={countFor}
        />
        <CategoryTable
          title="Units of measure"
          subtitle="The units offered in the product form."
          rows={uoms}
          type={2}
          loading={loading}
          onAdd={() => openNew(2)}
          onEdit={openEdit}
          onToggle={toggle}
          countFor={countFor}
        />
      </div>

      <Drawer
        open={Boolean(drawer)}
        title={drawer?.title || ""}
        subtitle={drawer?.subtitle || ""}
        onClose={() => setDrawer(null)}
      >
        <form onSubmit={save}>
          <div className="form-grid">
            <div className="field span-2">
              <label>Name</label>
              <input
                className="input"
                value={form.description}
                onChange={(event) => setForm({ ...form, description: event.target.value })}
                placeholder={drawer?.type === 3 ? "For example: printing" : "For example: sheet"}
                required
              />
            </div>
            <div className="field span-2">
              <label className="check-line">
                <input
                  type="checkbox"
                  checked={form.is_active}
                  onChange={(event) => setForm({ ...form, is_active: event.target.checked })}
                />
                Active
              </label>
              <span className="field-hint">Inactive entries stay on existing products but are not offered for new ones.</span>
            </div>
          </div>
          <div className="form-actions">
            <button className="btn primary" disabled={busy} type="submit">
              {busy ? "Saving..." : drawer?.mode === "new" ? "Add" : "Save changes"}
            </button>
            {status ? <span className="inline-note err">{status}</span> : null}
          </div>
        </form>
      </Drawer>
    </>
  );
}
