"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { money } from "../lib/format";

function localInput(value) {
  const date = value ? new Date(value) : new Date();
  if (date.getMilliseconds() > 0) {
    date.setSeconds(date.getSeconds() + 1, 0);
  }
  const pad = (number) => String(number).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

function iso(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toISOString();
}

export default function TransferApproval({ data }) {
  const router = useRouter();
  const [from, setFrom] = useState(localInput(data.from_date));
  const [to, setTo] = useState(localInput(data.to_date));
  const [amount, setAmount] = useState(String(data.amount ?? ""));
  const [note, setNote] = useState(data.admin_note || "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const projected = Number(data.available_before || 0) - Number(amount || 0);

  if (data.status === "approved") {
    return <p className="note">This transfer is approved.</p>;
  }
  if (data.status === "rejected") {
    return <p className="note">This transfer was rejected. Cash on hand was not changed.</p>;
  }

  async function act(action) {
    if (action === "reject" && !window.confirm("Reject this transfer? Cash on hand will not change.")) {
      return;
    }
    setBusy(true);
    setError("");
    try {
      const body = { note };
      if (action === "approve") {
        const originalFrom = localInput(data.from_date);
        const originalTo = localInput(data.to_date);
        if (from !== originalFrom) body.from_date = iso(from);
        if (to !== originalTo) body.to_date = iso(to);
        if (Math.abs(Number(amount) - Number(data.amount || 0)) > 0.004) body.amount = Number(amount);
      }
      const response = await fetch(`/api/transfers/${data.id}/${action}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(result.detail || "Could not update the transfer.");
      }
      router.refresh();
    } catch (err) {
      setError(String(err.message || err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <div className="readonly-banner" style={{ marginTop: 0 }}>
        Verify the receipt and correct the window or amount before approving. Cash on hand decreases only when this transfer is approved.
      </div>
      <div className="form-grid" style={{ marginTop: 12 }}>
        <div className="field">
          <label>From</label>
          <input className="input" type="datetime-local" step="1" value={from} onChange={(e) => setFrom(e.target.value)} />
        </div>
        <div className="field">
          <label>To</label>
          <input className="input" type="datetime-local" step="1" value={to} onChange={(e) => setTo(e.target.value)} />
        </div>
        <div className="field">
          <label>Transfer cash (approved amount)</label>
          <input className="input" type="number" min="0.01" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} />
          <span className={`field-hint ${projected < 0 ? "value-neg" : ""}`}>
            Available before transfer {money(data.available_before)} - after transfer {money(projected)}
            {projected < 0 ? " (cash will go negative)" : ""}
          </span>
        </div>
        <div className="field">
          <label>Admin note</label>
          <input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Reason for the correction" />
        </div>
      </div>
      <div className="form-actions">
        <button className="btn primary" type="button" disabled={busy} onClick={() => act("approve")}>
          {busy ? "Saving..." : "Approve transfer"}
        </button>
        <button className="btn danger" type="button" disabled={busy} onClick={() => act("reject")}>
          Reject transfer
        </button>
        {error ? <span className="inline-note err">{error}</span> : null}
      </div>
    </div>
  );
}
