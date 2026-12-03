"use client";

import { useCallback, useEffect, useState } from "react";

import Drawer from "./Drawer";
import { clean, money } from "../lib/format";

const empty = { name: "", phone: "", email: "", address: "", tin: "", notes: "", credit_limit: "" };

export default function CustomersAdmin() {
  const [rows, setRows] = useState([]);
  const [drawer, setDrawer] = useState(null);
  const [form, setForm] = useState(empty);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const response = await fetch("/api/data/customers?page_size=100", { cache: "no-store" });
    const data = await response.json();
    setRows(data.results || []);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    const handler = () => openNew();
    window.addEventListener("yosi:new", handler);
    return () => window.removeEventListener("yosi:new", handler);
  }, []);

  function openNew() {
    setForm(empty);
    setStatus("");
    setDrawer({ mode: "new", title: "New customer" });
  }

  function openEdit(row) {
    setForm({ ...row, credit_limit: row.credit_limit ?? "" });
    setStatus("");
    setDrawer({ mode: "edit", title: `Edit ${row.name}`, row });
  }

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setStatus("");
    const isNew = drawer.mode === "new";
    const response = await fetch(isNew ? "/api/data/customers" : `/api/data/customers/${drawer.row.public_id}`, {
      method: isNew ? "POST" : "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: form.name,
        phone: form.phone,
        email: form.email,
        address: form.address,
        tin: form.tin,
        notes: form.notes,
        credit_limit: Number(form.credit_limit || 0),
      }),
    });
    const data = await response.json();
    setBusy(false);
    if (!response.ok) {
      setStatus(data.detail || "Could not save.");
      return;
    }
    setStatus(`Server accepted #${data.change_id || "?"} — waiting for the studio.`);
    await load();
    if (isNew) setDrawer(null);
  }

  return (
    <>
      <div className="toolbar">
        <button className="btn primary" type="button" onClick={openNew}>+ New customer</button>
      </div>

      <div className="card" style={{ padding: 0, overflow: "hidden" }}>
        <table>
          <thead>
            <tr>
              <th>Name</th>
              <th>Phone</th>
              <th>TIN</th>
              <th className="num">Credit limit</th>
              <th className="num">Invoices</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.public_id}>
                <td>{clean(row.name)}</td>
                <td>{clean(row.phone) || "-"}</td>
                <td className="code">{clean(row.tin) || "-"}</td>
                <td className="num">{money(row.credit_limit)}</td>
                <td className="num">{row.vouchers || 0}</td>
                <td className="num"><button className="btn small ghost" onClick={() => openEdit(row)}>Edit</button></td>
              </tr>
            ))}
            {!rows.length ? (
              <tr><td colSpan={6}><div className="empty">No customers yet.</div></td></tr>
            ) : null}
          </tbody>
        </table>
      </div>

      <Drawer open={Boolean(drawer)} title={drawer?.title || ""} subtitle="Sent to the shop PC when saved" onClose={() => setDrawer(null)}>
        <form onSubmit={submit}>
          <div className="form-grid">
            <div className="field span-2">
              <label>Name</label>
              <input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
            </div>
            <div className="field">
              <label>Phone</label>
              <input className="input" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </div>
            <div className="field">
              <label>Email</label>
              <input className="input" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </div>
            <div className="field">
              <label>TIN</label>
              <input className="input" value={form.tin} onChange={(e) => setForm({ ...form, tin: e.target.value })} />
            </div>
            <div className="field">
              <label>Credit limit</label>
              <input className="input" type="number" step="0.01" value={form.credit_limit} onChange={(e) => setForm({ ...form, credit_limit: e.target.value })} />
            </div>
            <div className="field span-2">
              <label>Address</label>
              <input className="input" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
            </div>
            <div className="field span-2">
              <label>Notes</label>
              <input className="input" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
            </div>
          </div>
          <div className="form-actions">
            <button className="btn primary" disabled={busy} type="submit">{busy ? "Saving..." : "Save customer"}</button>
            {status ? <span className={`inline-note ${status.startsWith("Server accepted") ? "ok" : "err"}`}>{status}</span> : null}
          </div>
        </form>
      </Drawer>
    </>
  );
}
