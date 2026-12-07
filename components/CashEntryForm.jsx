"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import Drawer from "./Drawer";

export default function CashEntryForm() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  function close() {
    if (busy) return;
    setOpen(false);
    setError("");
  }

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/data/cash", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount: Number(amount), note }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.detail || "Could not record the cash.");
      }
      setAmount("");
      setNote("");
      setOpen(false);
      setMessage("Cash added and queued to the studio.");
      router.refresh();
    } catch (err) {
      setError(String(err.message || err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="toolbar" style={{ margin: 0, justifyContent: "flex-end" }}>
        {message ? <span className="inline-note ok">{message}</span> : null}
        <button type="button" className="btn primary" onClick={() => setOpen(true)}>
          Add cash for costs
        </button>
      </div>

      <Drawer
        open={open}
        title="Add cash for costs"
        subtitle="This is cash from the admin. It increases the cash balance and is sent to the studio."
        onClose={close}
      >
        <form onSubmit={submit}>
          <div className="form-grid">
            <div className="field span-2">
              <label>Amount</label>
              <input
                className="input"
                type="number"
                min="0.01"
                step="0.01"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                placeholder="0.00"
                required
                autoFocus
              />
            </div>
            <div className="field span-2">
              <label>Note</label>
              <input
                className="input"
                value={note}
                onChange={(event) => setNote(event.target.value)}
                placeholder="e.g. cash for lab costs"
                maxLength={400}
              />
            </div>
          </div>
          <div className="form-actions">
            <button className="btn primary" type="submit" disabled={busy}>
              {busy ? "Recording..." : "Record cash"}
            </button>
            <button className="btn ghost" type="button" onClick={close} disabled={busy}>
              Cancel
            </button>
            {error ? <span className="inline-note err">{error}</span> : null}
          </div>
        </form>
      </Drawer>
    </>
  );
}
