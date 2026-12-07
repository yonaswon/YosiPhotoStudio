"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import Badge from "./Badge";
import { assetUrl, clean, money, shortDate } from "../lib/format";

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

export default function EmployeeTransfersClient() {
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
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
  const initialized = useRef(false);

  const loadSummary = useCallback(async (fromValue, toValue) => {
    const params = new URLSearchParams();
    if (fromValue) params.set("from", isoValue(fromValue));
    if (toValue) params.set("to", isoValue(toValue));
    try {
      const response = await fetch(`/api/data/transfers/summary?${params.toString()}`, { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Could not load cash.");
      setSummary(data);
      if (!initialized.current) {
        initialized.current = true;
        const initialFrom = localInput(data.from_date);
        let initialTo = localInput(data.to_date);
        if (new Date(initialTo) <= new Date(initialFrom)) {
          initialTo = localInput(new Date(new Date(initialFrom).getTime() + 60000));
        }
        setFrom(initialFrom);
        setTo(initialTo);
      }
    } catch (err) {
      setError(String(err.message || err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSummary();
  }, [loadSummary]);

  useEffect(() => {
    if (!initialized.current) return undefined;
    const timer = setTimeout(() => loadSummary(from, to), 450);
    return () => clearTimeout(timer);
  }, [from, to, loadSummary]);

  const available = Number(summary?.available || 0);
  const entered = Number(amount || 0);
  const amountTooHigh = entered > available + 0.004;
  const duplicate = Boolean(analysis?.duplicate);
  const liveMatches =
    analysis?.amount !== null && analysis?.amount !== undefined && entered > 0
      ? Math.abs(Number(analysis.amount) - entered) <= 0.01
      : null;
  const canSubmit =
    Boolean(uploadId && transactionId.trim()) &&
    entered > 0 &&
    !amountTooHigh &&
    !duplicate &&
    from &&
    to &&
    new Date(to) > new Date(from) &&
    !busy;

  function chooseFile(event) {
    const selected = event.target.files?.[0] || null;
    setFile(selected);
    setPreview(selected ? URL.createObjectURL(selected) : "");
    setUploadId("");
    setAnalysis(null);
    setTransactionId("");
    setError("");
    setMessage("");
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
      if (data.ai_status === "failed") {
        setMessage("AI could not read the receipt. Enter the transaction ID manually and submit; the admin will review it.");
      } else if (data.duplicate) {
        setError("This transaction ID was already used by another transfer.");
      } else if (data.amount_matches === false) {
        setMessage("The AI amount does not match your amount. It will go to the admin for manual review.");
      } else {
        setMessage("Receipt analyzed. The admin will still approve the transfer.");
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
      setAmount("");
      setFile(null);
      setPreview("");
      setUploadId("");
      setAnalysis(null);
      setTransactionId("");
      const fileInput = document.getElementById("employee-receipt");
      if (fileInput) fileInput.value = "";
      await loadSummary(from, to);
    } catch (err) {
      setError(String(err.message || err));
    } finally {
      setBusy(false);
    }
  }

  if (loading && !summary) {
    return <div className="card empty">Loading cash and transfers...</div>;
  }

  const recent = summary?.recent || [];
  const last = summary?.last_transfer;

  return (
    <>
      <div className="grid grid-4" style={{ marginBottom: 18 }}>
        <div className="card">
          <div className="stat-label">Available cash</div>
          <div className="stat-value">{money(available)}</div>
          <div className="stat-hint">Window {shortDate(summary?.from_date)} - {shortDate(summary?.to_date)}</div>
        </div>
        <div className="card">
          <div className="stat-label">Opening</div>
          <div className="stat-value">{money(summary?.opening_balance)}</div>
          <div className="stat-hint">Cash in {money(summary?.cash_in)} · Costs {money(summary?.costs)}</div>
        </div>
        <div className="card">
          <div className="stat-label">Last transfer</div>
          <div className="stat-value">{last ? money(last.amount) : "-"}</div>
          <div className="stat-hint">{last ? `${shortDate(last.to_date)} · ${last.status}` : "No transfer yet"}</div>
        </div>
        <div className="card">
          <div className="stat-label">Pending approval</div>
          <div className="stat-value">{summary?.pending_count || 0}</div>
          <div className="stat-hint">Admin must approve every transfer</div>
        </div>
      </div>

      <div className="split-layout">
        <div className="card">
          <h2 className="card-title">Create transfer</h2>
          <form onSubmit={submit}>
            <div className="form-grid">
              <div className="field">
                <label>From</label>
                <input className="input" type="datetime-local" step="1" value={from} onChange={(e) => setFrom(e.target.value)} required />
              </div>
              <div className="field">
                <label>To</label>
                <input className="input" type="datetime-local" step="1" value={to} onChange={(e) => setTo(e.target.value)} required />
              </div>
              <div className="field">
                <label>Amount to transfer</label>
                <input className="input" type="number" min="0.01" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} required />
                <span className={`field-hint ${amountTooHigh ? "value-neg" : ""}`}>
                  Available {money(available)} {amountTooHigh ? "— amount is too high" : ""}
                </span>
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
                  <dt>Status</dt>
                  <dd>
                    {analysis.ai_status === "failed" ? <span className="badge amber">Manual review</span> : null}
                    {liveMatches === true ? <span className="badge green">Amount matches</span> : null}
                    {liveMatches === false ? <span className="badge amber">Mismatch — admin review</span> : null}
                    {analysis.duplicate ? <span className="badge red">Duplicate ID</span> : null}
                  </dd>
                </dl>
                {analysis.transaction_id ? null : (
                  <div className="readonly-banner" style={{ marginTop: 10 }}>
                    The AI could not read the transaction ID. Type it below before submitting.
                  </div>
                )}
                <div className="field" style={{ marginTop: 12 }}>
                  <label>Transaction ID</label>
                  <input className="input" value={transactionId} onChange={(e) => setTransactionId(e.target.value)} placeholder="Receipt transaction ID" required />
                </div>
              </div>
            ) : null}
          </form>
        </div>

        <div className="card" style={{ padding: 0, overflow: "hidden" }}>
          <div style={{ padding: "18px 22px 0" }}>
            <h2 className="card-title">Transfer history</h2>
          </div>
          {recent.length ? (
            <table>
              <thead>
                <tr>
                  <th>#</th>
                  <th>Window</th>
                  <th className="num">Amount</th>
                  <th>Status</th>
                  <th>Tran ID</th>
                  <th>Receipt</th>
                </tr>
              </thead>
              <tbody>
                {recent.map((row) => (
                  <tr key={row.public_id}>
                    <td className="code">#{row.id}</td>
                    <td className="muted">{shortDate(row.from_date)} - {shortDate(row.to_date)}</td>
                    <td className="num">{money(row.amount)}</td>
                    <td><Badge status={row.status} /></td>
                    <td className="code">{clean(row.receipt_transaction_id) || "-"}</td>
                    <td>
                      {row.receipt ? (
                        <a href={assetUrl(row.receipt)} target="_blank" rel="noreferrer">open</a>
                      ) : (
                        <span className="muted">-</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <div className="empty">No transfers yet.</div>
          )}
          <div style={{ padding: "12px 18px" }} className="muted">
            Every transfer is reviewed and approved by the admin. The admin can correct the date and amount.
          </div>
        </div>
      </div>
    </>
  );
}
