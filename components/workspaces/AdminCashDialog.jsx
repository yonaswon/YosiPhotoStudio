"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import Modal from "../Modal";
import { toast } from "../../lib/toast";

/** Small dialog: admin adds cash (admin_cash) for costs; queued to the studio automatically. */
export default function AdminCashDialog({ open, onClose, onDone }) {
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [amountError, setAmountError] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const busyRef = useRef(busy);
  busyRef.current = busy;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // Stable handler so Modal's key/overflow effect never re-runs on keystrokes.
  const handleClose = useCallback(() => {
    if (busyRef.current) return;
    onCloseRef.current?.();
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    setAmount("");
    setNote("");
    setAmountError("");
    setError("");
    setBusy(false);
    const timer = setTimeout(() => {
      const input = document.getElementById("ct-add-amount");
      if (input) {
        try {
          input.focus({ preventScroll: true });
        } catch {
          /* ignore */
        }
      }
    }, 80);
    return () => clearTimeout(timer);
  }, [open]);

  async function submit(event) {
    event?.preventDefault();
    if (busyRef.current) return;
    const value = Number(amount);
    if (!amount.trim() || !Number.isFinite(value) || value <= 0) {
      setAmountError("Enter an amount greater than zero.");
      return;
    }
    setAmountError("");
    setError("");
    setBusy(true);
    try {
      const res = await fetch("/api/data/cash", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount: value, note: note.trim().slice(0, 400) }),
        cache: "no-store",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.detail || data.error || "Request failed");
        return;
      }
      toast("Cash added and queued to the studio.", "ok");
      onDone?.(data);
    } catch {
      setError("Could not reach the server.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open={open}
      size="sm"
      title="Add cash for costs"
      onClose={handleClose}
      busy={busy}
      footer={
        <>
          <span className="grow" />
          <button type="button" className="btnx" onClick={handleClose} disabled={busy}>
            Cancel
          </button>
          <button type="submit" form="ct-add-cash-form" className="btnx primary" disabled={busy}>
            {busy ? "Recording…" : "Record cash"}
          </button>
        </>
      }
    >
      <form id="ct-add-cash-form" className="ct-add-form" onSubmit={submit} noValidate>
        <div>
          <h3 className="ct-add-head">Cash from the admin for costs</h3>
          <p className="ct-add-caption">This increases cash on hand and is sent to the studio automatically.</p>
        </div>

        {error ? (
          <div className="ws-banner err" style={{ marginBottom: 0 }} role="alert">
            {error}
          </div>
        ) : null}

        <div className="formx-field">
          <label className="formx-label" htmlFor="ct-add-amount">
            Amount
          </label>
          <div className="ct-amount-row">
            <input
              id="ct-add-amount"
              data-autofocus
              className="inputx num"
              type="number"
              min="0.01"
              step="0.01"
              inputMode="decimal"
              placeholder="0.00"
              value={amount}
              onChange={(event) => {
                setAmount(event.target.value);
                if (amountError) setAmountError("");
              }}
              disabled={busy}
              aria-invalid={amountError ? "true" : undefined}
              aria-describedby={amountError ? "ct-add-amount-err" : undefined}
            />
            <span className="ct-unit">ETB</span>
          </div>
          {amountError ? (
            <div className="ct-inline-err" id="ct-add-amount-err" role="alert">
              {amountError}
            </div>
          ) : null}
        </div>

        <div className="formx-field">
          <label className="formx-label" htmlFor="ct-add-note">
            Note
          </label>
          <input
            id="ct-add-note"
            className="inputx"
            type="text"
            maxLength={400}
            placeholder="Optional note (e.g. for product costs)"
            value={note}
            onChange={(event) => setNote(event.target.value)}
            disabled={busy}
          />
        </div>
      </form>
    </Modal>
  );
}
