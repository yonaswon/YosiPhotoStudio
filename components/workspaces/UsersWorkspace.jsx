"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import Modal from "../Modal";
import { Ribbon, RibbonButton, RibbonInput, RibbonSpacer } from "../Ribbon";
import { clean, dateTime, shortDate } from "../../lib/format";
import { toast } from "../../lib/toast";
import "../../app/ws-settings.css";

async function readJson(response) {
  try {
    const text = await response.text();
    return text ? JSON.parse(text) : {};
  } catch {
    return {};
  }
}

function errorFrom(data, response) {
  return data?.detail || data?.error || "Request failed";
}

const EMPTY_FORM = {
  username: "",
  first_name: "",
  last_name: "",
  email: "",
  password: "",
  role: "admin",
  is_active: true,
};

export default function UsersWorkspace() {
  const [rows, setRows] = useState([]);
  const [me, setMe] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState(null);
  const [dialog, setDialog] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [usersRes, meRes] = await Promise.all([
        fetch("/api/data/users", { cache: "no-store" }),
        fetch("/api/data/me", { cache: "no-store" }),
      ]);
      const [usersData, meData] = await Promise.all([readJson(usersRes), readJson(meRes)]);
      if (meRes.ok && meData && typeof meData === "object") setMe(meData);
      if (!usersRes.ok) {
        setError(errorFrom(usersData, usersRes));
        setRows([]);
        setSelectedId(null);
        return;
      }
      const list = Array.isArray(usersData?.results)
        ? usersData.results
        : Array.isArray(usersData)
          ? usersData
          : [];
      setRows(list);
      setSelectedId((current) =>
        current !== null && list.some((row) => row.id === current) ? current : null,
      );
    } catch {
      setError("Could not reach the server.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const selectedRow = useMemo(
    () => rows.find((row) => row.id === selectedId) || null,
    [rows, selectedId],
  );

  const isEdit = dialog?.mode === "edit";
  const isSelf = Boolean(isEdit && me?.username && dialog?.row?.username === me.username);
  const dialogTitle = isEdit ? `Edit User — ${clean(dialog?.row?.username || "")}` : "New User";

  function openNew() {
    setForm(EMPTY_FORM);
    setFormError("");
    setDialog({ mode: "new", row: null });
  }

  function openEdit(row) {
    setForm({
      username: row.username || "",
      first_name: row.first_name || "",
      last_name: row.last_name || "",
      email: row.email || "",
      password: "",
      role: row.role === "admin" || row.is_staff ? "admin" : "employee",
      is_active: Boolean(row.is_active),
    });
    setFormError("");
    setDialog({ mode: "edit", row });
    setSelectedId(row.id);
  }

  function closeDialog() {
    if (busy || actionBusy) return;
    setDialog(null);
    setFormError("");
  }

  function editSelected() {
    if (selectedRow) openEdit(selectedRow);
  }

  async function save(event) {
    event?.preventDefault?.();
    if (!dialog || busy || actionBusy) return;
    const username = form.username.trim();
    if (!isEdit && !username) {
      setFormError("Username is required.");
      return;
    }
    if (!isEdit && !form.password) {
      setFormError("Password is required.");
      return;
    }
    setBusy(true);
    setFormError("");
    try {
      const body = isEdit
        ? {
            first_name: form.first_name,
            last_name: form.last_name,
            email: form.email,
            role: form.role,
            is_staff: form.role === "admin",
            is_active: Boolean(form.is_active),
            ...(form.password ? { password: form.password } : {}),
          }
        : {
            username,
            first_name: form.first_name,
            last_name: form.last_name,
            email: form.email,
            password: form.password,
            role: form.role,
            is_staff: form.role === "admin",
            is_active: Boolean(form.is_active),
          };
      const response = await fetch(
        isEdit ? `/api/data/users/${dialog.row.id}` : "/api/data/users",
        {
          method: isEdit ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
          cache: "no-store",
        },
      );
      const data = await readJson(response);
      if (!response.ok) {
        setFormError(errorFrom(data, response));
        return;
      }
      toast(isEdit ? "Saved." : "User created.", "ok");
      setDialog(null);
      await load();
    } catch {
      setFormError("Could not reach the server.");
    } finally {
      setBusy(false);
    }
  }

  async function deactivate() {
    if (!dialog?.row || busy || actionBusy) return;
    const row = dialog.row;
    const confirmed =
      typeof window !== "undefined" &&
      window.confirm(`Deactivate ${row.username}? They will not be able to sign in.`);
    if (!confirmed) return;
    setActionBusy(true);
    setFormError("");
    try {
      const response = await fetch(`/api/data/users/${row.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_active: false }),
        cache: "no-store",
      });
      const data = await readJson(response);
      if (!response.ok) {
        setFormError(errorFrom(data, response));
        return;
      }
      toast("User deactivated.", "ok");
      setDialog(null);
      await load();
    } catch {
      setFormError("Could not reach the server.");
    } finally {
      setActionBusy(false);
    }
  }

  async function activate() {
    if (!dialog?.row || busy || actionBusy) return;
    const row = dialog.row;
    setActionBusy(true);
    setFormError("");
    try {
      const response = await fetch(`/api/data/users/${row.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_active: true }),
        cache: "no-store",
      });
      const data = await readJson(response);
      if (!response.ok) {
        setFormError(errorFrom(data, response));
        return;
      }
      toast("User activated.", "ok");
      setDialog(null);
      await load();
    } catch {
      setFormError("Could not reach the server.");
    } finally {
      setActionBusy(false);
    }
  }

  const needle = query.trim().toLowerCase();
  const filteredRows = useMemo(
    () =>
      rows.filter((row) => {
        if (!needle) return true;
        return (
          clean(row.username).toLowerCase().includes(needle) ||
          clean(row.name).toLowerCase().includes(needle) ||
          clean(row.first_name).toLowerCase().includes(needle) ||
          clean(row.last_name).toLowerCase().includes(needle) ||
          clean(row.email).toLowerCase().includes(needle)
        );
      }),
    [rows, needle],
  );

  const footer = (
    <>
      <button
        type="button"
        className="btnx ghost"
        onClick={closeDialog}
        disabled={busy || actionBusy}
      >
        Cancel
      </button>
      {isEdit && !isSelf && dialog?.row?.is_active ? (
        <button
          type="button"
          className="btnx danger"
          onClick={deactivate}
          disabled={busy || actionBusy}
        >
          {actionBusy ? "Deactivating…" : "Deactivate"}
        </button>
      ) : null}
      {isEdit && !isSelf && dialog && !dialog.row?.is_active ? (
        <button
          type="button"
          className="btnx ghost"
          onClick={activate}
          disabled={busy || actionBusy}
        >
          {actionBusy ? "Activating…" : "Activate"}
        </button>
      ) : null}
      <span className="grow" />
      <button type="submit" form="user-form" className="btnx primary" disabled={busy || actionBusy}>
        {busy ? "Saving…" : "Save"}
      </button>
    </>
  );

  return (
    <div className="ws">
      <Ribbon>
        <RibbonButton chrome="plus" label="New" onClick={openNew} />
        <RibbonButton chrome="edit" label="Edit" onClick={editSelected} disabled={!selectedRow} />
        <RibbonButton chrome="refresh" label="Refresh" onClick={load} busy={loading} />
        <RibbonSpacer />
        <RibbonInput
          label="Search"
          width={170}
          value={query}
          onChange={setQuery}
          placeholder="Username, name or email"
        />
      </Ribbon>

      <div className="ws-body">
        <div className="ws-head">
          <div>
            <h1 className="ws-title">Users</h1>
            <p className="ws-sub">
              Admins see the full console. Employees can only use the transfer portal.
            </p>
          </div>
        </div>

        {error ? (
          <div className="ws-banner err" role="alert">
            {error}
          </div>
        ) : null}

        <div className="ws-grid-wrap">
          <table className="ws-grid">
            <thead>
              <tr>
                <th>Username</th>
                <th>Name</th>
                <th>Email</th>
                <th>Role</th>
                <th>Active</th>
                <th>Last login</th>
                <th>Created</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading && !filteredRows.length ? (
                <tr>
                  <td colSpan={8}>
                    <div className="ws-empty">Loading users…</div>
                  </td>
                </tr>
              ) : null}
              {!loading && !filteredRows.length ? (
                <tr>
                  <td colSpan={8}>
                    <div className="ws-empty">No users yet.</div>
                  </td>
                </tr>
              ) : null}
              {filteredRows.map((row) => {
                const role =
                  row.role === "admin" || row.is_staff
                    ? "admin"
                    : row.role === "employee"
                      ? "employee"
                      : "none";
                return (
                  <tr
                    key={row.id}
                    className={`clickable${selectedId === row.id ? " selected" : ""}`}
                    onClick={() => setSelectedId(row.id)}
                    onDoubleClick={() => openEdit(row)}
                  >
                    <td className="code">{clean(row.username)}</td>
                    <td>{clean(row.name) || <span className="muted">-</span>}</td>
                    <td>{clean(row.email) || <span className="muted">-</span>}</td>
                    <td>
                      {role === "employee" ? (
                        <span className="badgex blue">Employee</span>
                      ) : role === "admin" ? (
                        <span className="badgex green">Admin</span>
                      ) : (
                        <span className="badgex grey" title="This account has no admin or employee role yet. Edit it to assign Employee or Admin.">No access</span>
                      )}
                    </td>
                    <td>{row.is_active ? "Yes" : "No"}</td>
                    <td className="muted nowrap">{row.last_login ? dateTime(row.last_login) : "never"}</td>
                    <td className="muted nowrap">{row.date_joined ? shortDate(row.date_joined) : "-"}</td>
                    <td
                      onClick={(event) => event.stopPropagation()}
                      onDoubleClick={(event) => event.stopPropagation()}
                    >
                      <button type="button" className="btnx sm ghost" onClick={() => openEdit(row)}>
                        Edit
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="ws-foot">
          <span>{filteredRows.length} user(s)</span>
        </div>
      </div>

      <Modal
        open={Boolean(dialog)}
        size="lg"
        title={dialogTitle}
        onClose={closeDialog}
        busy={busy || actionBusy}
        footer={footer}
      >
        <form id="user-form" onSubmit={save} noValidate>
          {formError ? (
            <div className="ws-banner err" role="alert">
              {formError}
            </div>
          ) : null}
          <div className="formx-grid">
            <div className="formx-field span2">
              <label htmlFor="user-username">Username</label>
              <input
                id="user-username"
                className="inputx"
                value={form.username}
                disabled={isEdit}
                autoComplete="off"
                spellCheck={false}
                required={!isEdit}
                onChange={(event) =>
                  setForm((current) => ({ ...current, username: event.target.value }))
                }
              />
            </div>
            <div className="formx-field">
              <label htmlFor="user-first">First name</label>
              <input
                id="user-first"
                className="inputx"
                value={form.first_name}
                onChange={(event) =>
                  setForm((current) => ({ ...current, first_name: event.target.value }))
                }
              />
            </div>
            <div className="formx-field">
              <label htmlFor="user-last">Last name</label>
              <input
                id="user-last"
                className="inputx"
                value={form.last_name}
                onChange={(event) =>
                  setForm((current) => ({ ...current, last_name: event.target.value }))
                }
              />
            </div>
            <div className="formx-field span2">
              <label htmlFor="user-email">Email</label>
              <input
                id="user-email"
                className="inputx"
                type="email"
                value={form.email}
                onChange={(event) =>
                  setForm((current) => ({ ...current, email: event.target.value }))
                }
              />
            </div>
            <div className="formx-field span2">
              <label htmlFor="user-password">
                {isEdit ? "New password (optional)" : "Password"}
              </label>
              <input
                id="user-password"
                className="inputx"
                type="password"
                autoComplete="new-password"
                value={form.password}
                onChange={(event) =>
                  setForm((current) => ({ ...current, password: event.target.value }))
                }
              />
              {isEdit ? (
                <span className="formx-hint">Leave blank to keep the current password.</span>
              ) : null}
            </div>
            <div className="formx-field">
              <label htmlFor="user-role">Role</label>
              <select
                id="user-role"
                className="inputx"
                value={form.role}
                disabled={isSelf}
                onChange={(event) =>
                  setForm((current) => ({ ...current, role: event.target.value }))
                }
              >
                <option value="admin">Admin — full dashboard</option>
                <option value="employee">Employee — transfer portal only</option>
              </select>
            </div>
            <div className="formx-field">
              <span className="formx-label">Access</span>
              <label className="formx-check formx-check-tall">
                <input
                  type="checkbox"
                  checked={Boolean(form.is_active)}
                  disabled={isSelf}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, is_active: event.target.checked }))
                  }
                />
                Active
              </label>
            </div>
            {isSelf ? (
              <p className="formx-hint span2">
                You cannot deactivate or demote your own account.
              </p>
            ) : null}
          </div>
        </form>
      </Modal>
    </div>
  );
}
