"use client";

import { useCallback, useEffect, useState } from "react";

import Drawer from "./Drawer";
import { clean } from "../lib/format";

const empty = {
  username: "",
  first_name: "",
  last_name: "",
  email: "",
  password: "",
  role: "admin",
  is_active: true,
};

export default function UsersAdmin() {
  const [rows, setRows] = useState([]);
  const [drawer, setDrawer] = useState(null);
  const [form, setForm] = useState(empty);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch("/api/data/users", { cache: "no-store" });
      const data = await response.json();
      setRows(data.results || []);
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

  function openNew() {
    setForm(empty);
    setStatus("");
    setDrawer({ mode: "new", title: "New user" });
  }

  function openEdit(row) {
    setForm({
      username: row.username || "",
      first_name: row.first_name || "",
      last_name: row.last_name || "",
      email: row.email || "",
      password: "",
      role: row.role === "employee" ? "employee" : "admin",
      is_active: Boolean(row.is_active),
    });
    setStatus("");
    setDrawer({ mode: "edit", title: `Edit ${row.username}`, row });
  }

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setStatus("");
    const isNew = drawer.mode === "new";
    const body = {
      first_name: form.first_name,
      last_name: form.last_name,
      email: form.email,
      role: form.role,
      is_staff: form.role === "admin",
      is_active: Boolean(form.is_active),
    };
    if (form.password) body.password = form.password;
    if (isNew) {
      body.username = form.username;
      if (!body.password) {
        setBusy(false);
        setStatus("A password is required for a new user.");
        return;
      }
    }
    const response = await fetch(isNew ? "/api/data/users" : `/api/data/users/${drawer.row.id}`, {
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
    setStatus("Saved.");
    await load();
    if (isNew) setDrawer(null);
  }

  return (
    <>
      <div className="toolbar">
        <button className="btn primary" type="button" onClick={openNew}>+ New user</button>
      </div>

      <div className="card" style={{ padding: 0, overflow: "hidden" }}>
        <table>
          <thead>
            <tr>
              <th>Username</th>
              <th>Name</th>
              <th>Email</th>
              <th>Role</th>
              <th>Active</th>
              <th>Last login</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                <td className="code">{clean(row.username)}</td>
                <td>{clean(row.name)}</td>
                <td>{clean(row.email) || "-"}</td>
                <td><span className={`badge ${row.role === "employee" ? "blue" : "green"}`}>{row.role === "employee" ? "Employee" : "Admin"}</span></td>
                <td>{row.is_active ? "yes" : "no"}</td>
                <td className="muted">{row.last_login ? new Date(row.last_login).toLocaleString() : "never"}</td>
                <td className="num"><button className="btn small ghost" onClick={() => openEdit(row)}>Edit</button></td>
              </tr>
            ))}
            {!rows.length && !loading ? (
              <tr><td colSpan={7}><div className="empty">No users yet.</div></td></tr>
            ) : null}
          </tbody>
        </table>
      </div>

      <Drawer open={Boolean(drawer)} title={drawer?.title || ""} subtitle="Backend login and permissions" onClose={() => setDrawer(null)}>
        <form onSubmit={submit}>
          <div className="form-grid">
            <div className="field span-2">
              <label>Username</label>
              <input className="input" value={form.username} disabled={drawer?.mode === "edit"} onChange={(e) => setForm({ ...form, username: e.target.value })} required />
            </div>
            <div className="field">
              <label>First name</label>
              <input className="input" value={form.first_name} onChange={(e) => setForm({ ...form, first_name: e.target.value })} />
            </div>
            <div className="field">
              <label>Last name</label>
              <input className="input" value={form.last_name} onChange={(e) => setForm({ ...form, last_name: e.target.value })} />
            </div>
            <div className="field span-2">
              <label>Email</label>
              <input className="input" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </div>
            <div className="field span-2">
              <label>{drawer?.mode === "new" ? "Password" : "New password (optional)"}</label>
              <input className="input" type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
            </div>
            <div className="field">
              <label>Role</label>
              <select className="input" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
                <option value="admin">Admin — full dashboard</option>
                <option value="employee">Employee — transfers only</option>
              </select>
            </div>
            <label className="field" style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <input type="checkbox" checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} />
              Active
            </label>
          </div>
          <div className="form-actions">
            <button className="btn primary" disabled={busy} type="submit">{busy ? "Saving..." : "Save user"}</button>
            {status ? <span className={`inline-note ${status === "Saved." ? "ok" : "err"}`}>{status}</span> : null}
          </div>
        </form>
      </Drawer>
    </>
  );
}
