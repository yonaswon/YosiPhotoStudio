"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { clean, money, shortDate } from "../lib/format";

function localInput(value) {
  const date = value ? new Date(value) : new Date();
  if (date.getMilliseconds() > 0) {
    date.setSeconds(date.getSeconds() + 1, 0);
  }
  const pad = (number) => String(number).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

function isoValue(value) {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toISOString();
}

function startOfToday() {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  return localInput(date);
}

export default function EmployeeTransfersClient() {
  const [from, setFrom] = useState(startOfToday);
  const [to, setTo] = useState(localInput());
  const [amount, setAmount] = useState("");
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState("");
  const [uploadId, setUploadId] = useState("");
  const [analysis, setAnalysis] = useState(null);
  const [transactionId, setTransactionId] = useState("");
  const [busy, setBusy] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [warning, setWarning] = useState("");
  const mounted = useRef(false);

  const loadWindow = useCallback(async () => {
    try {
      // Employees only receive the date window from this endpoint. No cash
      // balances or history are returned.
      const response = await fetch("/api/data/transfers/summary", { cache: "no-store" });
      if (!response.ok) return;
      const data = await response.json();
      if (data.from_date) setFrom(localInput(data.from_date));
      if (data.to_date) setTo(localInput(data.to_date));
    } catch {
      // Keep the local defaults; the server normalizes the window anyway.
    }
  }, []);

  useEffect(() => {
    if (mounted.current) return;
    mounted.current = true;
    loadWindow();
  }, [loadWindow]);

  const entered = Number(amount || 0);
  const canSubmit = Boolean(uploadId && transactionId.trim()) && entered > 0 && !busy;

  function chooseFile(event) {
    const selected = event.target.files?.[0] || null;
    setFile(selected);
    setPreview(selected ? URL.createObjectURL(selected) : "");
    setUploadId("");
    setAnalysis(null);
    setTransactionId("");
    setError("");
    setMessage("");
    setWarning("");
  }

  async function analyze() {
    if (!file) {
      setError("Choose the Buna Bank receipt image first.");
      return;
    }
    setAnalyzing(true);
    setError("");
    setMessage("");
    try {
      const form = new FormData();
      form.append("receipt", file);
      if (amount) form.append("amount", amount);
      const response = await fetch("/api/transfers/receipts/analyze", {
        method: "POST",
        body: form,
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Could not read the receipt.");
      setAnalysis(data);
      setUploadId(data.upload_id || "");
      setTransactionId(data.transaction_id || "");
      setWarning(data.duplicate ? (data.duplicate_info?.message || "This transaction ID was already used. The admin will review it.") : "");
      if (data.ai_status === "failed") {
        setMessage("AI could not read the receipt. Enter the transaction ID manually and submit; the admin will review it.");
      } else {
        setMessage("Receipt analyzed. The admin will verify it.");
      }
    } catch (err) {
      setError(String(err.message || err));
    } finally {
      setAnalyzing(false);
    }
  }

  async function submit(event) {
    event.preventDefault();
    if (!canSubmit) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/data/transfers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          upload_id: uploadId,
          from_date: isoValue(from),
          to_date: isoValue(to),
          amount: Number(amount),
          receipt_transaction_id: transactionId.trim(),
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Could not create the transfer.");
      setMessage(`Transfer #${data.id} sent for admin approval.`);
      if (data.duplicate) {
        setWarning(data.duplicate_info?.message || "Duplicate transaction ID - the admin will review it.");
      }
      setAmount("");
      setFile(null);
      setPreview("");
      setUploadId("");
      setAnalysis(null);
      setTransactionId("");
      const fileInput = document.getElementById("employee-receipt");
      if (fileInput) fileInput.value = "";
      await loadWindow();
    } catch (err) {
      setError(String(err.message || err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card" style={{ maxWidth: 760 }}>
      <h2 className="card-title">Create transfer</h2>
      <form onSubmit={submit}>
        <div className="form-grid">
          <div className="field">
            <label>From</label>
            <input className="input" type="datetime-local" step="1" value={from} onChange={(e) => setFrom(e.target.value)} />
          </div>
          <div className="field">
            <label>To</label>
            <input className="input" type="datetime-local" step="1" value={to} onChange={(e) => setTo(e.target.value)} />
          </div>
          <div className="field">
            <label>Amount to transfer</label>
            <input className="input" type="number" min="0.01" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} required />
          </div>
          <div className="field">
            <label>Buna Bank receipt image</label>
            <input id="employee-receipt" className="input" type="file" accept="image/jpeg,image/png,image/webp" onChange={chooseFile} />
          </div>
        </div>

        {preview ? (
          <div className="photo-card" style={{ marginTop: 12 }}>
            <a href={preview} target="_blank" rel="noreferrer">
              <img src={preview} alt="Receipt preview" style={{ maxHeight: 220, maxWidth: "100%", borderRadius: 10 }} />
            </a>
          </div>
        ) : null}

        <div className="form-actions" style={{ marginTop: 12 }}>
          <button className="btn ghost" type="button" onClick={analyze} disabled={!file || analyzing}>
            {analyzing ? "Reading receipt..." : "Analyze receipt"}
          </button>
          <button className="btn primary" type="submit" disabled={!canSubmit}>
            {busy ? "Submitting..." : "Submit for approval"}
          </button>
        </div>

        {error ? <div className="error" style={{ marginTop: 12 }}>{error}</div> : null}
        {message ? <div className="inline-note ok" style={{ marginTop: 12 }}>{message}</div> : null}
        {warning ? (
          <div className="duplicate-banner" style={{ marginTop: 12 }}>
            <strong>Duplicate transaction ID.</strong> {warning}
          </div>
        ) : null}

        {analysis ? (
          <div className="card" style={{ marginTop: 14, padding: 14, background: "var(--ui-surface-2)" }}>
            <h3 className="card-title" style={{ marginBottom: 8 }}>Receipt reading</h3>
            <dl className="def-list">
              <dt>Transaction ID</dt>
              <dd className="code">{analysis.transaction_id || "-"}</dd>
              <dt>AI amount</dt>
              <dd>{analysis.amount !== null && analysis.amount !== undefined ? money(analysis.amount) : "-"}</dd>
              <dt>Receipt date</dt>
              <dd>{analysis.date ? shortDate(analysis.date) : "-"}</dd>
              <dt>Bank</dt>
              <dd>{clean(analysis.bank) || "Buna Bank"}</dd>
              <dt>Confidence</dt>
              <dd>{analysis.confidence !== null && analysis.confidence !== undefined ? `${Math.round(Number(analysis.confidence) * 100)}%` : "-"}</dd>
            </dl>
            {analysis.transaction_id ? null : (
              <div className="readonly-banner" style={{ marginTop: 10 }}>
                The AI could not read the transaction ID. Type it below before submitting.
              </div>
            )}
            <div className="field" style={{ marginTop: 12 }}>
              <label>Transaction ID</label>
              <input className="input" value={transactionId} onChange={(e) => { setTransactionId(e.target.value); setWarning(""); }} placeholder="Receipt transaction ID" required />
            </div>
            {analysis.duplicate && analysis.duplicate_info?.matches?.length ? (
              <div className="duplicate-banner" style={{ marginTop: 12 }}>
                <strong>Duplicate detected - please see the details.</strong>
                <ul style={{ margin: "8px 0 0", paddingLeft: 18 }}>
                  {analysis.duplicate_info.matches.map((match) => (
                    <li key={match.id}>
                      Transfer #{match.id} - {money(match.amount)} ETB - {match.status}
                      {match.mismatched_fields?.length ? ` - different: ${match.mismatched_fields.join(", ")}` : ""}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        ) : null}
      </form>
    </div>
  );
}
