"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import ImageViewer from "../ImageViewer";
import Modal from "../Modal";
import { cashKindLabel } from "../../lib/filters";
import { assetUrl, clean, dateTime, money, shortDate, statusLabel } from "../../lib/format";
import { toast } from "../../lib/toast";

function cap(value) {
  const text = statusLabel(value);
  if (!text || text === "-") return "-";
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function statusTone(status) {
  const value = String(status || "").toLowerCase();
  if (value === "approved") return "green";
  if (value === "rejected") return "red";
  if (value === "manual_review") return "blue";
  if (value === "pending") return "amber";
  return "grey";
}

function proofTone(status) {
  const value = String(status || "").toLowerCase();
  if (value === "verified" || value === "matched") return "green";
  if (value === "failed" || value === "rejected") return "red";
  if (value === "pending" || value === "manual_review") return "amber";
  return "grey";
}

/** ISO datetime -> local "YYYY-MM-DDTHH:mm:ss" for <input type="datetime-local" step="1">. */
function toLocalInput(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (n) => String(n).padStart(2, "0");
  const year = String(date.getFullYear()).padStart(4, "0");
  return `${year}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

function confidencePercent(value) {
  if (value === null || value === undefined || value === "") return "";
  const n = Number(value);
  if (!Number.isFinite(n)) return "";
  const pct = n <= 1 ? n * 100 : n;
  return `${Math.round(pct)}%`;
}

function hasValue(value) {
  return value !== null && value !== undefined && value !== "";
}

function collectProofImages(proof) {
  const urls = [];
  const push = (value) => {
    if (!value) return;
    const url = typeof value === "string" ? value : (value.image_url || value.url || value.receipt || "");
    if (url && !urls.includes(url)) urls.push(url);
  };
  if (Array.isArray(proof.images)) proof.images.forEach(push);
  push(proof.image_url);
  push(proof.transaction_image_url);
  push(proof.receipt);
  return urls;
}

/**
 * Transfer detail + approval dialog. Edits the period / amount when pending,
 * shows duplicate warnings, receipt preview, PayProof data, history and entries.
 */
export default function TransferDetailDialog({ open, transferId, onClose, onChanged, onOpenTransfer }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [fromInput, setFromInput] = useState("");
  const [toInput, setToInput] = useState("");
  const [amountStr, setAmountStr] = useState("");
  const [note, setNote] = useState("");
  const [initial, setInitial] = useState(null);
  const [busy, setBusy] = useState(null);
  const [statusMsg, setStatusMsg] = useState({ tone: "", text: "" });
  const [imgState, setImgState] = useState("none");
  const [viewer, setViewer] = useState(null);

  const seqRef = useRef(0);
  const dirtyRef = useRef(false);
  const receiptRef = useRef("");
  const busyRef = useRef(busy);
  busyRef.current = busy;
  const viewerRef = useRef(viewer);
  viewerRef.current = viewer;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // Stable close handler for Modal: Escape/backdrop first closes the image viewer,
  // and never closes while an approve/reject request is running.
  const handleClose = useCallback(() => {
    if (busyRef.current || viewerRef.current) return;
    onCloseRef.current?.();
  }, []);

  const loadDetail = useCallback(async (id, { silent = false } = {}) => {
    const seq = ++seqRef.current;
    setLoading(true);
    if (!silent) {
      setError("");
      setStatusMsg({ tone: "", text: "" });
    }
    try {
      const res = await fetch(`/api/data/transfers/${id}`, { cache: "no-store" });
      const detail = await res.json().catch(() => ({}));
      if (seq !== seqRef.current) return;
      if (!res.ok) {
        setError(detail.detail || detail.error || "Request failed");
        if (!silent) {
          setData(null);
          setInitial(null);
          receiptRef.current = "";
          setImgState("none");
        }
        return;
      }
      const nextFrom = toLocalInput(detail.from_date);
      const nextTo = toLocalInput(detail.to_date);
      const nextAmount = hasValue(detail.amount) ? String(Number(detail.amount)) : "";
      const nextNote = detail.admin_note || "";
      const nextReceipt = detail.receipt || "";
      setError("");
      setData(detail);

      // Receipt preview state: only go back to "loading" when the image URL changed,
      // otherwise a silent refresh would leave an already-loaded <img> stuck on "Loading…".
      if (!nextReceipt) {
        receiptRef.current = "";
        setImgState("none");
      } else if (receiptRef.current !== nextReceipt) {
        receiptRef.current = nextReceipt;
        setImgState("loading");
      }

      // A silent live refresh must not clobber unsaved admin edits.
      if (silent && dirtyRef.current) return;
      setFromInput(nextFrom);
      setToInput(nextTo);
      setAmountStr(nextAmount);
      setNote(nextNote);
      setInitial({ fromInput: nextFrom, toInput: nextTo, amountStr: nextAmount, note: nextNote });
      dirtyRef.current = false;
    } catch {
      if (seq !== seqRef.current) return;
      if (!silent) setError("Could not reach the server.");
    } finally {
      if (seq === seqRef.current) setLoading(false);
    }
  }, []);

  // Load (or reset) whenever the dialog opens or the targeted transfer changes.
  useEffect(() => {
    if (!open || !transferId) {
      seqRef.current += 1;
      return;
    }
    setData(null);
    setInitial(null);
    setError("");
    setStatusMsg({ tone: "", text: "" });
    setViewer(null);
    receiptRef.current = "";
    setImgState("none");
    setFromInput("");
    setToInput("");
    setAmountStr("");
    setNote("");
    dirtyRef.current = false;
    loadDetail(transferId);
  }, [open, transferId, loadDetail]);

  // Live refresh (debounced 600ms) while open; skipped while the admin has unsaved edits.
  useEffect(() => {
    if (!open || !transferId) return undefined;
    let timer = null;
    function onLive(event) {
      const type = String(event.detail?.type || "");
      if (!/^(cash|transfer|change)\./.test(type)) return;
      clearTimeout(timer);
      timer = setTimeout(() => {
        loadDetail(transferId, { silent: true });
      }, 600);
    }
    window.addEventListener("yosi:live", onLive);
    return () => {
      window.removeEventListener("yosi:live", onLive);
      clearTimeout(timer);
    };
  }, [open, transferId, loadDetail]);

  function markDirty(next) {
    const base = initial;
    if (!base) return;
    dirtyRef.current =
      next.fromInput !== base.fromInput ||
      next.toInput !== base.toInput ||
      next.amountStr !== base.amountStr ||
      next.note !== base.note;
  }

  const status = data?.status || "";
  const editable = Boolean(data) && status !== "approved" && status !== "rejected";
  const locked = !editable || Boolean(busy);

  const amountNum = Number(amountStr);
  const amountValid = amountStr.trim() !== "" && Number.isFinite(amountNum) && amountNum > 0;
  const amountChanged = Boolean(data) && amountStr.trim() !== "" && amountValid ? Math.abs(amountNum - Number(data.amount || 0)) > 0.004 : false;

  const fromDate = fromInput ? new Date(fromInput) : null;
  const toDate = toInput ? new Date(toInput) : null;
  const fromValid = Boolean(fromDate) && !Number.isNaN(fromDate.getTime());
  const toValid = Boolean(toDate) && !Number.isNaN(toDate.getTime());
  const datesValid = fromValid && toValid && toDate.getTime() > fromDate.getTime();
  const datesChanged = Boolean(initial) && (fromInput !== initial.fromInput || toInput !== initial.toInput);

  const availableBefore = Number(data?.available_before ?? 0);
  const projected = availableBefore - (amountValid ? amountNum : 0);
  const canApprove = editable && amountValid && datesValid && !busy && !loading;

  async function handleApprove() {
    if (!data || busy || !editable) return;
    if (!amountValid) {
      setStatusMsg({ tone: "err", text: "Enter a transfer amount greater than zero." });
      return;
    }
    if (!fromValid || !toValid) {
      setStatusMsg({ tone: "err", text: "Enter a valid cash period start and end." });
      return;
    }
    if (toDate.getTime() <= fromDate.getTime()) {
      setStatusMsg({ tone: "err", text: "The end of the cash period must be after the start." });
      return;
    }
    const confirmed = window.confirm(
      `Approve transfer #${data.id} for ${money(amountNum)} ETB?\n\nCash on hand will decrease by this amount only after approval.`,
    );
    if (!confirmed) return;

    const body = { note: note.slice(0, 600) };
    if (initial && fromInput !== initial.fromInput) body.from_date = fromDate.toISOString();
    if (initial && toInput !== initial.toInput) body.to_date = toDate.toISOString();
    if (initial && Math.abs(amountNum - Number(data.amount || 0)) > 0.004) body.amount = amountNum;

    setBusy("approve");
    setStatusMsg({ tone: "", text: "Approving transfer…" });
    try {
      const res = await fetch(`/api/data/transfers/${data.id}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        cache: "no-store",
      });
      const result = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg = result.detail || result.error || "Request failed";
        setStatusMsg({ tone: "err", text: msg });
        toast(msg, "bad");
        return;
      }
      toast("Approved. Cash on hand updated and studio sync queued.", "ok");
      dirtyRef.current = false;
      onChanged?.();
      onCloseRef.current?.();
    } catch {
      const msg = "Could not reach the server.";
      setStatusMsg({ tone: "err", text: msg });
      toast(msg, "bad");
    } finally {
      setBusy(null);
    }
  }

  async function handleReject() {
    if (!data || busy || !editable) return;
    const confirmed = window.confirm(
      `Reject transfer #${data.id} (${money(data.amount)} ETB)?\n\nCash on hand will not change.`,
    );
    if (!confirmed) return;
    setBusy("reject");
    setStatusMsg({ tone: "", text: "Rejecting transfer…" });
    try {
      const res = await fetch(`/api/data/transfers/${data.id}/reject`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ note: note.slice(0, 600) }),
        cache: "no-store",
      });
      const result = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg = result.detail || result.error || "Request failed";
        setStatusMsg({ tone: "err", text: msg });
        toast(msg, "bad");
        return;
      }
      toast("Rejected. Cash on hand was not changed.", "ok");
      dirtyRef.current = false;
      onChanged?.();
      onCloseRef.current?.();
    } catch {
      const msg = "Could not reach the server.";
      setStatusMsg({ tone: "err", text: msg });
      toast(msg, "bad");
    } finally {
      setBusy(null);
    }
  }

  function openReceiptFull() {
    if (!data?.receipt) return;
    setViewer({ images: [assetUrl(data.receipt)], title: `Transfer #${data.id} receipt` });
  }

  const title = data ? `Transfer #${data.id} - ${cap(data.status)}` : `Transfer #${transferId ?? ""}`;
  const subtitle = data
    ? `Submitted by ${clean(data.submitted_by) || "-"} | ${dateTime(data.created_at)} | Buna transaction ID ${clean(data.receipt_transaction_id) || "-"}`
    : loading
      ? "Loading transfer…"
      : undefined;

  let body = null;
  if (!data && loading) {
    body = <div className="ws-empty">Loading transfer…</div>;
  } else if (!data && error) {
    body = (
      <div className="ws-banner err" role="alert">
        {error}{" "}
        <button type="button" className="linkx" onClick={() => loadDetail(transferId)}>
          Try again
        </button>
      </div>
    );
  } else if (data) {
    const dup = data.duplicate_info || null;
    const dupMatches = dup?.matches?.length ? dup.matches : (data.duplicate_transfers || []);
    const hasDup = Boolean(dup?.duplicate) || dupMatches.length > 0;
    const proof = data.proof_detail || null;
    const proofImages = proof ? collectProofImages(proof) : [];
    const history = Array.isArray(data.history) ? data.history : [];
    const entries = Array.isArray(data.entries) ? data.entries : [];
    const receiptUrl = data.receipt ? assetUrl(data.receipt) : "";
    const conf = confidencePercent(data.receipt_ai_confidence);
    const balanceAfter = Number(data.balance_after || 0);

    function openProofImage(index) {
      const rotated = [...proofImages.slice(index), ...proofImages.slice(0, index)].map(assetUrl);
      setViewer({ images: rotated, title: `PayProof #${proof?.payproof_id ?? ""}` });
    }

    body = (
      <div className="ct-detail-grid">
        {/* ------------------------------------------------ left: form + facts */}
        <div className="ct-detail-left">
          {!editable ? (
            <div className="ws-banner">This transfer is {status} and cannot be changed.</div>
          ) : null}
          {error ? (
            <div className="ws-banner err" role="alert">
              {error}
            </div>
          ) : null}

          <div className="ct-fields">
            <div className="ct-dates">
              <div className="formx-field">
                <label className="formx-label" htmlFor="ct-from">
                  Cash period covered - from
                </label>
                <input
                  id="ct-from"
                  className="inputx"
                  type="datetime-local"
                  step="1"
                  value={fromInput}
                  onChange={(event) => {
                    const value = event.target.value;
                    setFromInput(value);
                    markDirty({ fromInput: value, toInput, amountStr, note });
                  }}
                  disabled={locked}
                />
              </div>
              <div className="formx-field">
                <label className="formx-label" htmlFor="ct-to">
                  Cash period covered - to
                </label>
                <input
                  id="ct-to"
                  className="inputx"
                  type="datetime-local"
                  step="1"
                  value={toInput}
                  onChange={(event) => {
                    const value = event.target.value;
                    setToInput(value);
                    markDirty({ fromInput, toInput: value, amountStr, note });
                  }}
                  disabled={locked}
                />
              </div>
            </div>
            {datesChanged && !datesValid ? (
              <div className="ct-inline-err" role="alert">
                {!fromValid || !toValid
                  ? "Enter a valid cash period start and end."
                  : "The end of the cash period must be after the start."}
              </div>
            ) : null}

            <div className="formx-field">
              <label className="formx-label" htmlFor="ct-amount">
                Transfer cash (approved amount)
              </label>
              <div className="ct-amount-row">
                <input
                  id="ct-amount"
                  className="inputx num"
                  type="number"
                  step="0.01"
                  min="0.01"
                  inputMode="decimal"
                  value={amountStr}
                  onChange={(event) => {
                    const value = event.target.value;
                    setAmountStr(value);
                    markDirty({ fromInput, toInput, amountStr: value, note });
                  }}
                  disabled={locked}
                />
                <span className="ct-unit">ETB</span>
              </div>
              <div className="ct-proj">
                Available before transfer: <strong>{money(availableBefore)} ETB</strong>
                {amountChanged ? (
                  <>
                    {" · "}Projected balance after transfer:{" "}
                    <strong className={projected < 0 ? "value-neg" : ""}>{money(projected)} ETB</strong>
                    {projected < 0 ? <span className="value-neg"> (cash will go negative)</span> : null}
                  </>
                ) : null}
              </div>
            </div>

            <div className="formx-field">
              <label className="formx-label" htmlFor="ct-note">
                Admin note
              </label>
              <textarea
                id="ct-note"
                className="inputx"
                rows={3}
                maxLength={600}
                value={note}
                onChange={(event) => {
                  const value = event.target.value;
                  setNote(value);
                  markDirty({ fromInput, toInput, amountStr, note: value });
                }}
                disabled={locked}
                placeholder="Optional note for the studio and audit trail"
              />
              <div className="formx-hint">{note.length}/600 characters</div>
            </div>
          </div>

          {hasDup ? (
            <div className="ct-dup-box" role="alert">
              <div className="ct-dup-title">DUPLICATE DETECTED - Please see the details.</div>
              {dup?.message ? <p>{dup.message}</p> : null}
              {dupMatches.length ? (
                <ul>
                  {dupMatches.map((other, index) => (
                    <li key={other.id ?? `${other.receipt_transaction_id || "match"}-${index}`}>
                      <a
                        href={`/transfers?transfer=${other.id}`}
                        className="linkx"
                        onClick={(event) => {
                          if (!other.id || !onOpenTransfer) return;
                          event.preventDefault();
                          onOpenTransfer(other.id);
                        }}
                      >
                        Transfer #{other.id}
                      </a>
                      {` - ${money(other.amount)} ETB - ${other.status || "unknown"}`}
                      {other.created_at ? ` - ${dateTime(other.created_at)}` : ""}
                      {other.receipt_transaction_id ? ` - ID ${clean(other.receipt_transaction_id)}` : ""}
                      {Array.isArray(other.matched_fields) && other.matched_fields.length
                        ? ` - matches: ${other.matched_fields.join(", ")}`
                        : ""}
                      {Array.isArray(other.mismatched_fields) && other.mismatched_fields.length
                        ? ` - different: ${other.mismatched_fields.join(", ")}`
                        : ""}
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}

          <div>
            <h3 className="ws-group-title">Buna Bank receipt data</h3>
            <dl className="ws-defs">
              <dt>Transaction ID</dt>
              <dd className="code">{clean(data.receipt_transaction_id) || "-"}</dd>
              <dt>Receipt date</dt>
              <dd>{data.receipt_date ? shortDate(data.receipt_date) : "-"}</dd>
              <dt>AI amount</dt>
              <dd>{hasValue(data.receipt_amount) ? `${money(data.receipt_amount)} ETB` : "-"}</dd>
              <dt>AI status</dt>
              <dd>
                {data.receipt_ai_status || "-"}
                {conf ? ` (${conf} confidence)` : ""}
              </dd>
            </dl>
          </div>

          <div>
            <h3 className="ws-group-title">How this transfer was calculated</h3>
            <dl className="ws-defs">
              <dt>Opening balance</dt>
              <dd>{money(data.opening_balance)} ETB</dd>
              <dt>Cash in</dt>
              <dd>{money(data.cash_in)} ETB</dd>
              <dt>Costs (minus)</dt>
              <dd>-{money(data.costs)} ETB</dd>
              <dt>Transfer cash</dt>
              <dd>{money(data.amount)} ETB</dd>
              <dt>After transfer</dt>
              <dd className={balanceAfter < 0 ? "value-neg" : ""}>
                {money(data.balance_after)} ETB (-{money(data.costs)} costs)
              </dd>
              <dt>Approved by</dt>
              <dd>{clean(data.approved_by) || "-"}</dd>
              <dt>Approved at</dt>
              <dd>{data.approved_at ? dateTime(data.approved_at) : "-"}</dd>
            </dl>
          </div>

          <div>
            <h3 className="ws-group-title">PayProof receipt</h3>
            {proof ? (
              <>
                <dl className="ws-defs">
                  <dt>PayProof ID</dt>
                  <dd>#{proof.payproof_id ?? "-"}</dd>
                  <dt>Status</dt>
                  <dd>
                    <span className={`badgex ${proofTone(proof.status)}`}>{cap(proof.status)}</span>
                  </dd>
                  <dt>Amount</dt>
                  <dd>{hasValue(proof.amount) ? `${money(proof.amount)} ETB` : "-"}</dd>
                  <dt>Bank</dt>
                  <dd>{clean(proof.bank) || "-"}</dd>
                  <dt>Reference</dt>
                  <dd className="code">{clean(proof.reference) || "-"}</dd>
                  <dt>Verified at</dt>
                  <dd>{proof.verified_at ? dateTime(proof.verified_at) : "-"}</dd>
                  {proof.transaction_date ? (
                    <>
                      <dt>Transaction date</dt>
                      <dd>{shortDate(proof.transaction_date)}</dd>
                    </>
                  ) : null}
                  <dt>Message</dt>
                  <dd>{clean(proof.message) || "-"}</dd>
                </dl>
                {proofImages.length ? (
                  <div className="ws-photo-grid ct-proof-grid">
                    {proofImages.map((url, index) => (
                      <button
                        key={`${url}-${index}`}
                        type="button"
                        className="ct-thumb-btn"
                        onClick={() => openProofImage(index)}
                        aria-label={`Open PayProof receipt image ${index + 1}`}
                      >
                        <img
                          src={assetUrl(url)}
                          alt={`PayProof ${proof.payproof_id ?? ""} image ${index + 1}`}
                          loading="lazy"
                        />
                      </button>
                    ))}
                  </div>
                ) : null}
              </>
            ) : (
              <p className="ct-none">No PayProof receipt is attached to this transfer.</p>
            )}
          </div>

          <div>
            <h3 className="ws-group-title">Previous transfers</h3>
            {history.length ? (
              <div className="ws-grid-wrap">
                <table className="ws-grid ct-history-table">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Period</th>
                      <th className="num">Amount</th>
                      <th className="num">After</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {history.map((item) => (
                      <tr key={item.id}>
                        <td className="code">
                          <a
                            href={`/transfers?transfer=${item.id}`}
                            className="linkx"
                            onClick={(event) => {
                              if (!onOpenTransfer) return;
                              event.preventDefault();
                              onOpenTransfer(item.id);
                            }}
                          >
                            #{item.id}
                          </a>
                        </td>
                        <td className="muted">
                          {shortDate(item.from_date)} - {shortDate(item.to_date)}
                        </td>
                        <td className="num">{money(item.amount)}</td>
                        <td className={`num ${Number(item.balance_after || 0) < 0 ? "value-neg" : ""}`}>
                          {money(item.balance_after)}
                        </td>
                        <td>
                          <span className={`badgex ${statusTone(item.status)}`}>{cap(item.status)}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="ct-none">This is the first transfer.</p>
            )}
          </div>

          <div>
            <h3 className="ws-group-title">Cash entries</h3>
            {entries.length ? (
              <div className="ct-entries-list">
                {entries.map((entry, index) => {
                  const amount = Number(entry.amount || 0);
                  const entryNote = clean(entry.note);
                  return (
                    <div className="ct-entry-row" key={`${entry.date}-${entry.kind}-${index}`}>
                      <span className="muted">{dateTime(entry.date)}</span>
                      <span>{cashKindLabel(entry.kind)}</span>
                      <span className={`num ${amount < 0 ? "value-neg" : "value-pos"}`}>{money(entry.amount)}</span>
                      {entryNote ? <span className="ct-entry-note">{entryNote}</span> : null}
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="ct-none">No ledger entries for this transfer.</p>
            )}
          </div>
        </div>

        {/* ------------------------------------------------ right: receipt preview */}
        <div className="ct-detail-right">
          <div className="ct-receipt-box">
            {receiptUrl && imgState !== "error" ? (
              <img
                key={receiptUrl}
                src={receiptUrl}
                alt="Receipt"
                style={{ maxWidth: "100%", maxHeight: "62vh", objectFit: "contain", cursor: "zoom-in" }}
                onLoad={() => setImgState("loaded")}
                onError={() => setImgState("error")}
                onClick={openReceiptFull}
                title="Click to open the full receipt"
              />
            ) : receiptUrl && imgState === "error" ? (
              <div className="ct-receipt-msg">Could not load the receipt image.</div>
            ) : (
              <div className="ct-receipt-msg">No receipt image attached.</div>
            )}
          </div>
          <div className="ct-receipt-actions">
            <button type="button" className="btnx primary" disabled={!receiptUrl} onClick={openReceiptFull}>
              Show full image
            </button>
            {receiptUrl ? (
              <a className="linkx" href={receiptUrl} target="_blank" rel="noreferrer">
                Open original
              </a>
            ) : null}
          </div>
          <div className={`ct-receipt-caption ${receiptUrl && imgState === "error" ? "err" : ""}`} aria-live="polite">
            {!receiptUrl
              ? ""
              : imgState === "loaded"
                ? "Receipt image loaded. Click Show full image to zoom."
                : imgState === "error"
                  ? "Could not load the receipt image."
                  : "Loading receipt image..."}
          </div>
        </div>
      </div>
    );
  }

  return (
    <>
      <Modal
        open={open}
        size="xxl"
        title={title}
        subtitle={subtitle}
        onClose={handleClose}
        busy={Boolean(busy)}
        footer={
          <>
            <span className="grow">
              <span className={`status-line ${statusMsg.tone === "err" ? "err" : statusMsg.tone === "ok" ? "ok" : ""}`}>
                {statusMsg.text}
              </span>
            </span>
            <button
              type="button"
              className="btnx primary"
              disabled={!canApprove}
              onClick={handleApprove}
              title={
                data && !editable
                  ? "Only pending transfers can be approved."
                  : !amountValid
                    ? "Enter an amount greater than zero."
                    : !datesValid
                      ? "The end of the cash period must be after the start."
                      : "Approve this transfer"
              }
            >
              {busy === "approve" ? "Approving…" : "Approve transfer"}
            </button>
            <button
              type="button"
              className="btnx danger"
              disabled={!editable || Boolean(busy)}
              onClick={handleReject}
              title={data && !editable ? "Only pending transfers can be rejected." : "Reject this transfer"}
            >
              {busy === "reject" ? "Rejecting…" : "Reject transfer"}
            </button>
            <button type="button" className="btnx" disabled={Boolean(busy)} onClick={handleClose}>
              Close
            </button>
          </>
        }
      >
        {body}
      </Modal>

      <ImageViewer
        open={Boolean(viewer)}
        images={viewer?.images}
        title={viewer?.title}
        onClose={() => setViewer(null)}
      />
    </>
  );
}
