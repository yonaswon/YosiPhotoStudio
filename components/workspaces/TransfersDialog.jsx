"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import ChromeIcon from "../ChromeIcon";
import ImageViewer from "../ImageViewer";
import Modal from "../Modal";
import { assetUrl, clean, dateTime, money, statusLabel, windowStart } from "../../lib/format";
import { toast } from "../../lib/toast";

const STATUS_FILTERS = [
  { key: "", label: "All" },
  { key: "pending", label: "Pending" },
  { key: "manual_review", label: "Manual review" },
  { key: "approved", label: "Approved" },
  { key: "rejected", label: "Rejected" },
];

const PAGE_SIZE = 20;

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

/** Pending or manual review: awaiting an admin decision. */
export function isOpenTransfer(row) {
  if (!row) return false;
  return row.status !== "approved" && row.status !== "rejected";
}

function duplicateLevel(row) {
  const level = String(row?.duplicate_level || "").toLowerCase();
  if (row?.duplicate_transaction || level === "duplicate") return "duplicate";
  if (level === "check") return "check";
  return "";
}

function matchesQuery(row, needle) {
  if (!needle) return true;
  const tx = String(row.receipt_transaction_id || "").toLowerCase();
  const by = String(row.submitted_by || "").toLowerCase();
  return tx.includes(needle) || by.includes(needle);
}

/**
 * Cash transfers list dialog: filter/paginate, select a row, inspect receipt,
 * jump to the detail dialog (see details / review & approve) or reject quickly.
 */
export default function TransfersDialog({ open, onClose, onSeeDetails, onChanged, admin = true }) {
  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState({ count: 0, page: 1, pages: 1 });
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [selectedId, setSelectedId] = useState(null);
  const [busyAction, setBusyAction] = useState(null);
  const [statusMsg, setStatusMsg] = useState({ tone: "", text: "" });
  const [viewer, setViewer] = useState(null);

  const seqRef = useRef(0);
  const busyRef = useRef(busyAction);
  busyRef.current = busyAction;
  const viewerRef = useRef(viewer);
  viewerRef.current = viewer;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // Stable close handler: guards against Escape closing the list while a nested
  // viewer is open, and keeps Modal's effect from re-running on every render.
  const handleClose = useCallback(() => {
    if (busyRef.current || viewerRef.current) return;
    onCloseRef.current?.();
  }, []);

  const load = useCallback(async (nextPage, nextStatus, { silent = false } = {}) => {
    const seq = ++seqRef.current;
    setLoading(true);
    if (!silent) setError("");
    try {
      const params = new URLSearchParams({ page: String(nextPage), page_size: String(PAGE_SIZE) });
      if (nextStatus) params.set("status", nextStatus);
      const res = await fetch(`/api/data/transfers?${params.toString()}`, { cache: "no-store" });
      const data = await res.json().catch(() => ({}));
      if (seq !== seqRef.current) return;
      if (!res.ok) {
        setError(data.detail || data.error || "Request failed");
        if (!silent) {
          setRows([]);
          setMeta({ count: 0, page: nextPage, pages: 1 });
        }
        return;
      }
      setRows(Array.isArray(data.results) ? data.results : []);
      setMeta({
        count: Number(data.count || 0),
        page: Number(data.page || nextPage),
        pages: Math.max(1, Number(data.pages || 1)),
      });
      setError("");
    } catch {
      if (seq !== seqRef.current) return;
      setError("Could not reach the server.");
    } finally {
      if (seq === seqRef.current) setLoading(false);
    }
  }, []);

  // Reload whenever the dialog opens or the page/status filter changes.
  useEffect(() => {
    if (!open) return;
    load(page, status);
  }, [open, page, status, load]);

  // Clear transient status text when the dialog opens.
  useEffect(() => {
    if (open) setStatusMsg({ tone: "", text: "" });
  }, [open]);

  // Cancel any in-flight response when the dialog hides/unmounts.
  useEffect(() => {
    if (open) return undefined;
    return () => {
      seqRef.current += 1;
    };
  }, [open]);

  const needle = query.trim().toLowerCase();
  const visibleRows = useMemo(() => rows.filter((row) => matchesQuery(row, needle)), [rows, needle]);

  // Keep a row selected: first visible row by default, or the first remaining one.
  useEffect(() => {
    if (!open) return;
    const nextId = visibleRows.some((row) => row.id === selectedId) ? selectedId : (visibleRows[0]?.id ?? null);
    if (nextId !== selectedId) setSelectedId(nextId);
  }, [open, visibleRows, selectedId]);

  // Live refresh (debounced 500ms) while the dialog is visible.
  useEffect(() => {
    if (!open) return undefined;
    let timer = null;
    function onLive(event) {
      const type = String(event.detail?.type || "");
      if (!/^(cash|transfer|change)\./.test(type)) return;
      clearTimeout(timer);
      timer = setTimeout(() => {
        load(page, status, { silent: true });
      }, 500);
    }
    window.addEventListener("yosi:live", onLive);
    return () => {
      window.removeEventListener("yosi:live", onLive);
      clearTimeout(timer);
    };
  }, [open, page, status, load]);

  const selected = visibleRows.find((row) => row.id === selectedId) || null;
  const selectedOpen = isOpenTransfer(selected);
  const awaiting = rows.filter((row) => row.status !== "approved" && row.status !== "rejected").length;

  function changeStatus(next) {
    if (next === status || busyAction) return;
    setStatus(next);
    setPage(1);
    setRows([]);
    setSelectedId(null);
    setError("");
    setStatusMsg({ tone: "", text: "" });
  }

  function changePage(next) {
    const clamped = Math.min(Math.max(1, next), Math.max(1, meta.pages));
    if (clamped === page || busyAction) return;
    setPage(clamped);
    setStatusMsg({ tone: "", text: "" });
  }

  function viewReceipt() {
    if (!selected) return;
    if (!selected.receipt) {
      toast("No receipt for this transfer.", "info");
      return;
    }
    setViewer({ src: assetUrl(selected.receipt), title: `Transfer #${selected.id} receipt` });
  }

  function seeDetails() {
    if (selected) onSeeDetails?.(selected.id);
  }

  function reviewApprove() {
    if (selected && selectedOpen) onSeeDetails?.(selected.id);
  }

  async function rejectSelected() {
    if (!selected || busyAction || !selectedOpen) return;
    const target = selected;
    const confirmed = window.confirm(
      `Reject transfer #${target.id} (${money(target.amount)} ETB)? Cash on hand will not change.`,
    );
    if (!confirmed) return;
    setBusyAction("reject");
    setStatusMsg({ tone: "", text: `Rejecting transfer #${target.id}…` });
    try {
      const res = await fetch(`/api/data/transfers/${target.id}/reject`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ note: "" }),
        cache: "no-store",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg = data.detail || data.error || "Request failed";
        setStatusMsg({ tone: "err", text: msg });
        toast(msg, "bad");
        return;
      }
      const msg = `Transfer #${target.id} rejected. Cash on hand was not changed.`;
      toast(msg, "ok");
      setStatusMsg({ tone: "ok", text: msg });
      onChanged?.();
      await load(page, status, { silent: true });
    } catch {
      const msg = "Could not reach the server.";
      setStatusMsg({ tone: "err", text: msg });
      toast(msg, "bad");
    } finally {
      setBusyAction(null);
    }
  }

  return (
    <>
      <Modal
        open={open}
        size="xxl"
        title="Cash transfers - select a transfer and click See details"
        onClose={handleClose}
        busy={Boolean(busyAction)}
        footer={
          <>
            <span className="grow">
              <span className={`status-line ${statusMsg.tone === "err" ? "err" : statusMsg.tone === "ok" ? "ok" : ""}`}>
                {statusMsg.text}
              </span>
            </span>
            <button type="button" className="btnx" disabled={!selected || Boolean(busyAction)} onClick={viewReceipt}>
              View receipt
            </button>
            <button type="button" className="btnx" disabled={!selected || Boolean(busyAction)} onClick={seeDetails}>
              See details
            </button>
            <button
              type="button"
              className="btnx primary"
              disabled={!selectedOpen || !admin || Boolean(busyAction)}
              onClick={reviewApprove}
              title={selected && !selectedOpen ? "Only pending transfers can be reviewed." : "Open the transfer to review and approve it"}
            >
              Review &amp; approve
            </button>
            <button
              type="button"
              className="btnx danger"
              disabled={!selectedOpen || Boolean(busyAction)}
              onClick={rejectSelected}
              title={selected && !selectedOpen ? "Only pending transfers can be rejected." : "Reject the selected transfer"}
            >
              {busyAction === "reject" ? "Rejecting…" : "Reject"}
            </button>
            <button type="button" className="btnx" disabled={Boolean(busyAction)} onClick={handleClose}>
              Close
            </button>
          </>
        }
      >
        <p className="ct-status-line">
          <strong>{meta.count.toLocaleString("en-US")}</strong> transfer(s), <strong>{awaiting}</strong> awaiting review. After
          transfer is remaining cash after costs; costs are shown in brackets as a minus. Select one and click See details.
        </p>

        <div className="ct-toolbar">
          <div className="ct-chips" role="group" aria-label="Filter transfers by status">
            {STATUS_FILTERS.map((filter) => (
              <button
                key={filter.key || "all"}
                type="button"
                className={`ct-chip ${status === filter.key ? "active" : ""}`}
                aria-pressed={status === filter.key}
                disabled={Boolean(busyAction)}
                onClick={() => changeStatus(filter.key)}
              >
                {filter.label}
              </button>
            ))}
          </div>
          <input
            className="inputx sm ct-search"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search transaction ID or submitted by"
            aria-label="Search loaded transfers by Buna transaction ID or submitter"
          />
          <button
            type="button"
            className="btnx sm"
            onClick={() => load(page, status)}
            disabled={loading || Boolean(busyAction)}
          >
            <ChromeIcon name="refresh" size={13} /> Refresh
          </button>
        </div>

        {error ? (
          <div className="ws-banner err" role="alert">
            {error}
          </div>
        ) : null}

        <div className="ws-grid-wrap ct-transfers-wrap">
          <table className="ws-grid ct-transfers-grid ct-transfers">
            <thead>
              <tr>
                <th>Submitted</th>
                <th>Cash period covered</th>
                <th className="num">Transfer cash</th>
                <th className="num">After transfer</th>
                <th>Approval status</th>
                <th>Submitted by</th>
                <th>Buna transaction ID</th>
                <th className="num">Receipt amount (AI)</th>
                <th>Receipt</th>
              </tr>
            </thead>
            <tbody>
              {loading && !rows.length ? (
                <tr>
                  <td colSpan={9}>
                    <div className="ws-empty">Loading transfers…</div>
                  </td>
                </tr>
              ) : null}

              {!loading && !rows.length ? (
                <tr>
                  <td colSpan={9}>
                    <div className="ws-empty">{error ? "Could not load transfers." : "No transfers matched."}</div>
                  </td>
                </tr>
              ) : null}

              {rows.length > 0 && visibleRows.length === 0 ? (
                <tr>
                  <td colSpan={9}>
                    <div className="ws-empty">No transfers on this page match “{query.trim()}”.</div>
                  </td>
                </tr>
              ) : null}

              {visibleRows.map((row) => {
                const danger = isOpenTransfer(row) && Boolean(duplicateLevel(row));
                const rejected = row.status === "rejected";
                const dup = duplicateLevel(row);
                const isSelected = row.id === selectedId;
                const balance = Number(row.balance_after || 0);
                const receiptAmount =
                  row.receipt_amount === null || row.receipt_amount === undefined || row.receipt_amount === ""
                    ? null
                    : Number(row.receipt_amount);
                const className = [
                  "clickable",
                  isSelected ? "selected" : "",
                  danger ? "row-danger" : "",
                  rejected ? "row-muted" : "",
                ]
                  .filter(Boolean)
                  .join(" ");
                return (
                  <tr
                    key={row.id ?? row.public_id}
                    className={className}
                    aria-selected={isSelected}
                    tabIndex={0}
                    onClick={() => setSelectedId(row.id)}
                    onDoubleClick={() => onSeeDetails?.(row.id)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        event.preventDefault();
                        setSelectedId(row.id);
                        onSeeDetails?.(row.id);
                      } else if (event.key === " ") {
                        event.preventDefault();
                        setSelectedId(row.id);
                      }
                    }}
                  >
                    <td className="muted">{dateTime(row.created_at)}</td>
                    <td className="muted">
                      {windowStart(row.from_date)} - {dateTime(row.to_date)}
                    </td>
                    <td className="num code">{money(row.amount)}</td>
                    <td className="num">
                      <span className={balance < 0 ? "value-neg" : ""}>{money(row.balance_after)}</span>{" "}
                      <span className="muted">(-{money(row.costs)})</span>
                    </td>
                    <td>
                      <span className={`badgex ${statusTone(row.status)}`}>{cap(row.status)}</span>
                    </td>
                    <td>{clean(row.submitted_by) || "-"}</td>
                    <td className="code">
                      {clean(row.receipt_transaction_id) || "-"}
                      {dup ? (
                        <span className={`badgex ${dup === "duplicate" ? "red" : "amber"} ct-cell-sub`}>
                          {dup === "duplicate" ? "Duplicate" : "Check duplicate"}
                        </span>
                      ) : null}
                    </td>
                    <td className="num">{receiptAmount === null ? "-" : money(receiptAmount)}</td>
                    <td>
                      {row.receipt ? (
                        <a
                          className="linkx"
                          href={assetUrl(row.receipt)}
                          target="_blank"
                          rel="noreferrer"
                          onClick={(event) => event.stopPropagation()}
                          onDoubleClick={(event) => event.stopPropagation()}
                        >
                          open
                        </a>
                      ) : (
                        <span className="muted">-</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="ct-pager-row">
          <span>
            Page {meta.page} of {meta.pages} · {meta.count.toLocaleString("en-US")} transfer(s)
            {needle && rows.length !== visibleRows.length ? ` · ${visibleRows.length} shown on this page` : ""}
            {loading && rows.length ? " · refreshing…" : ""}
          </span>
          <div className="ws-pager">
            <button
              type="button"
              className="btnx sm"
              onClick={() => changePage(page - 1)}
              disabled={page <= 1 || loading || Boolean(busyAction)}
            >
              <ChromeIcon name="chevronLeft" size={13} /> Prev
            </button>
            <button
              type="button"
              className="btnx sm"
              onClick={() => changePage(page + 1)}
              disabled={page >= meta.pages || loading || Boolean(busyAction)}
            >
              Next <ChromeIcon name="chevronRight" size={13} />
            </button>
          </div>
        </div>
      </Modal>

      <ImageViewer
        open={Boolean(viewer)}
        src={viewer?.src}
        title={viewer?.title}
        onClose={() => setViewer(null)}
      />
    </>
  );
}
