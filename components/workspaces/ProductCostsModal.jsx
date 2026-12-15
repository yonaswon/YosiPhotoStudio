"use client";

import { useState } from "react";

import Modal from "../Modal";
import { clean, money } from "../../lib/format";
import { toast } from "../../lib/toast";

const COST_TYPES = [
  { value: "preferential", label: "Preferential — cashier selects it", short: "Preferential", tone: "amber" },
  { value: "automatic", label: "Automatic — always added", short: "Automatic", tone: "blue" },
  { value: "staged", label: "Staged — saved as draft until recorded", short: "Staged", tone: "grey" },
];

function blankForm() {
  return { name: "", amount: "", cost_type: "preferential" };
}

function typeInfo(value) {
  const key = String(value || "").toLowerCase();
  const found = COST_TYPES.find((item) => item.value === key);
  if (found) return found;
  const label = key ? key.charAt(0).toUpperCase() + key.slice(1) : "Preferential";
  return { value: key || "preferential", label, short: label, tone: "grey" };
}

export default function ProductCostsModal({ product, onClose, onChanged }) {
  const [form, setForm] = useState(blankForm);
  const [editingId, setEditingId] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [busyId, setBusyId] = useState(null);

  const costs = Array.isArray(product?.costs) ? product.costs : [];
  const title = `Product Costs — ${clean(product?.name) || clean(product?.code) || ""}`;
  const typeIsKnown = COST_TYPES.some((item) => item.value === form.cost_type);

  function update(key, value) {
    setForm((current) => ({ ...current, [key]: value }));
    setError("");
  }

  function cancelEdit() {
    setEditingId(null);
    setForm(blankForm());
    setError("");
  }

  function startEdit(cost) {
    setEditingId(cost.id);
    setForm({
      name: cost.name || "",
      amount: cost.amount ?? "",
      cost_type: String(cost.cost_type || "preferential").toLowerCase(),
    });
    setError("");
  }

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    setError("");

    const name = form.name.trim();
    if (!name) {
      setError("Cost name is required.");
      return;
    }
    const amount = form.amount === "" ? NaN : Number(form.amount);
    if (!Number.isFinite(amount) || amount < 0) {
      setError("Enter a valid cost amount (0 or more).");
      return;
    }
    const editing = editingId != null;
    setBusy(true);
    try {
      const url = editing
        ? `/api/data/product-costs/${encodeURIComponent(editingId)}`
        : `/api/data/products/${encodeURIComponent(product.code)}/costs`;
      const response = await fetch(url, {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, amount, cost_type: form.cost_type || "preferential" }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        setError((data && (data.detail || data.error)) || "Request failed");
        return;
      }
      toast(editing ? "Cost updated." : "Cost saved — waiting for the studio.", "ok");
      setEditingId(null);
      setForm(blankForm());
      await onChanged?.();
    } catch {
      setError("Request failed");
    } finally {
      setBusy(false);
    }
  }

  async function toggle(cost) {
    if (busy || busyId != null) return;
    setError("");
    setBusyId(cost.id);
    try {
      const response = await fetch(`/api/data/product-costs/${encodeURIComponent(cost.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_active: !cost.is_active }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        setError((data && (data.detail || data.error)) || "Request failed");
        return;
      }
      toast("Cost updated.", "ok");
      await onChanged?.();
    } catch {
      setError("Request failed");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <Modal open size="lg" title={title} onClose={onClose} busy={busy}>
      <div className="ws-grid-wrap">
        <table className="ws-grid wsp-cost-table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Type</th>
              <th className="num">Amount</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {costs.length ? (
              costs.map((cost) => {
                const info = typeInfo(cost.cost_type);
                const active = Boolean(cost.is_active);
                return (
                  <tr key={cost.id} className={editingId === cost.id ? "selected" : ""}>
                    <td className="wrap">{clean(cost.name) || "-"}</td>
                    <td>
                      <span className={`badgex ${info.tone}`}>{info.short}</span>
                    </td>
                    <td className="num">{money(cost.amount)}</td>
                    <td>
                      <span className={`badgex ${active ? "green" : "grey"}`}>{active ? "Active" : "Off"}</span>
                    </td>
                    <td>
                      <div className="wsp-cost-actions">
                        <button
                          type="button"
                          className="btnx sm ghost"
                          onClick={() => startEdit(cost)}
                          disabled={busy || busyId != null}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className="btnx sm ghost"
                          onClick={() => toggle(cost)}
                          disabled={busy || busyId != null}
                        >
                          {busyId === cost.id ? "Saving…" : active ? "Disable" : "Enable"}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            ) : (
              <tr>
                <td colSpan={5}>
                  <div className="wsh-empty-note">No costs yet.</div>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <form className="wsp-cost-form" onSubmit={submit} noValidate>
        <div className="wsp-cost-head">
          <h3 className="ws-group-title">{editingId != null ? "Edit cost" : "Add cost"}</h3>
        </div>

        {error ? (
          <div className="ws-banner err" role="alert">
            {error}
          </div>
        ) : null}

        <div className="formx-grid">
          <div className="formx-field">
            <label className="formx-label" htmlFor="pc-name">
              Name
            </label>
            <input
              id="pc-name"
              className="inputx"
              value={form.name}
              onChange={(event) => update("name", event.target.value)}
              placeholder="e.g. Print, Frame"
              autoComplete="off"
            />
          </div>

          <div className="formx-field">
            <label className="formx-label" htmlFor="pc-amount">
              Amount
            </label>
            <input
              id="pc-amount"
              className="inputx"
              type="number"
              step="0.01"
              min="0"
              inputMode="decimal"
              value={form.amount}
              onChange={(event) => update("amount", event.target.value)}
              placeholder="0.00"
              style={{ textAlign: "right" }}
            />
          </div>

          <div className="formx-field span2">
            <label className="formx-label" htmlFor="pc-type">
              Type
            </label>
            <select
              id="pc-type"
              className="inputx"
              value={form.cost_type}
              onChange={(event) => update("cost_type", event.target.value)}
            >
              {COST_TYPES.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
              {!typeIsKnown && form.cost_type ? (
                <option value={form.cost_type}>{typeInfo(form.cost_type).label}</option>
              ) : null}
            </select>
          </div>
        </div>

        <div className="formx-actions">
          <button type="submit" className="btnx primary" disabled={busy}>
            {busy ? "Saving…" : editingId != null ? "Save cost" : "Add cost"}
          </button>
          {editingId != null ? (
            <button type="button" className="btnx" onClick={cancelEdit} disabled={busy}>
              Cancel edit
            </button>
          ) : null}
        </div>
      </form>
    </Modal>
  );
}
