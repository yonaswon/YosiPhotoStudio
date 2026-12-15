"use client";

import "../../app/ws-transfers.css";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

import { Ribbon, RibbonButton, RibbonSep } from "../Ribbon";
import AdminCashDialog from "./AdminCashDialog";
import TransferDetailDialog from "./TransferDetailDialog";
import TransfersDialog from "./TransfersDialog";
import { cashKindLabel } from "../../lib/filters";
import { clean, money, timeOnly } from "../../lib/format";

const MAX_FALLBACK_PAGES = 10;
const FALLBACK_PAGE_SIZE = 100;

const round2 = (value) => Math.round((Number(value || 0) + Number.EPSILON) * 100) / 100;

function parseId(value) {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : null;
}

/** Local calendar day key (YYYY-MM-DD) for an ISO datetime or date-only string. */
function dayKey(value) {
  if (!value) return "";
  const text = String(value);
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;
  const date = new Date(text);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** "2026-12-15" -> "15/12/2026" */
function formatDayLabel(value) {
  const key = dayKey(value);
  if (!key) return value ? String(value) : "-";
  const [y, m, d] = key.split("-");
  return `${d}/${m}/${y}`;
}

/** ISO datetime -> "15/12/2026 10:18" in local time. */
function formatStamp(value) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  const pad = (n) => String(n).padStart(2, "0");
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function normalizeSummary(raw) {
  const days = (Array.isArray(raw?.days) ? raw.days : [])
    .map((day) => {
      const date = dayKey(day.date);
      const cashIn = Number(day.cash_in || 0);
      const productCosts = Number(day.product_costs ?? day.costs ?? 0);
      const lunch = Number(day.lunch || 0);
      const bonus = Number(day.bonus || 0);
      const transfers = Number(day.transfers || 0);
      const net = day.net === undefined || day.net === null ? cashIn - productCosts - lunch - bonus : Number(day.net);
      return { date, cash_in: cashIn, product_costs: productCosts, lunch, bonus, transfers, net };
    })
    .filter((day) => day.date)
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  return {
    cash_on_hand: Number(raw?.cash_on_hand ?? raw?.available ?? 0),
    last_transfer: raw?.last_transfer || null,
    pending_count: raw?.pending_count === undefined || raw?.pending_count === null ? null : Number(raw.pending_count),
    days,
  };
}

async function readJson(response) {
  return response.json().catch(() => ({}));
}

/**
 * Fallback for deploys where GET /cash/summary is not available yet:
 * combine /transfers/summary (cash on hand) with the paginated /cash ledger.
 */
async function buildFallbackSummary() {
  let summaryRes;
  try {
    summaryRes = await fetch("/api/data/transfers/summary", { cache: "no-store" });
  } catch {
    throw new Error("Could not reach the server.");
  }
  const summary = await readJson(summaryRes);
  if (!summaryRes.ok) {
    throw new Error(summary.detail || summary.error || "Request failed");
  }

  const allEntries = [];
  let page = 1;
  let pages = 1;
  let guard = 0;
  while (page <= pages && page <= MAX_FALLBACK_PAGES && allEntries.length < MAX_FALLBACK_PAGES * FALLBACK_PAGE_SIZE && guard < MAX_FALLBACK_PAGES + 1) {
    guard += 1;
    let res;
    try {
      res = await fetch(`/api/data/cash?page_size=${FALLBACK_PAGE_SIZE}&page=${page}`, { cache: "no-store" });
    } catch {
      throw new Error("Could not reach the server.");
    }
    const data = await readJson(res);
    if (!res.ok) {
      throw new Error(data.detail || data.error || "Request failed");
    }
    const rows = Array.isArray(data.results) ? data.results : Array.isArray(data) ? data : [];
    allEntries.push(...rows);
    pages = Math.max(1, Number(data.pages || 1));
    page += 1;
    if (!rows.length) break;
  }

  const buckets = new Map();
  for (const entry of allEntries.slice(0, MAX_FALLBACK_PAGES * FALLBACK_PAGE_SIZE)) {
    const date = dayKey(entry.date);
    if (!date) continue;
    let bucket = buckets.get(date);
    if (!bucket) {
      bucket = { date, cash_in: 0, product_costs: 0, lunch: 0, bonus: 0, transfers: 0, net: 0 };
      buckets.set(date, bucket);
    }
    const amount = Number(entry.amount || 0);
    const kind = String(entry.kind || "");
    if (amount > 0 && kind !== "transfer_reversal") bucket.cash_in += amount;
    if (kind === "cost") bucket.product_costs -= amount;
    else if (kind === "lunch") bucket.lunch -= amount;
    else if (kind === "bonus") bucket.bonus -= amount;
    else if (kind === "transfer_out" || kind === "transfer_reversal") bucket.transfers -= amount;
  }

  const days = [...buckets.values()]
    .map((bucket) => ({
      date: bucket.date,
      cash_in: round2(bucket.cash_in),
      product_costs: round2(bucket.product_costs),
      lunch: round2(bucket.lunch),
      bonus: round2(bucket.bonus),
      transfers: round2(bucket.transfers),
      net: round2(bucket.cash_in - bucket.product_costs - bucket.lunch - bucket.bonus),
    }))
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));

  return normalizeSummary({
    cash_on_hand: summary.available ?? summary.cash_on_hand ?? 0,
    last_transfer: summary.last_transfer || null,
    pending_count: summary.pending_count ?? null,
    days,
  });
}

async function fetchCashSummary() {
  let primary;
  try {
    primary = await fetch("/api/data/cash/summary", { cache: "no-store" });
  } catch {
    throw new Error("Could not reach the server.");
  }
  if (primary.ok) {
    const raw = await readJson(primary);
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      throw new Error("Unexpected response from the cash summary.");
    }
    return normalizeSummary(raw);
  }
  if (primary.status === 404 || primary.status === 405) {
    return buildFallbackSummary();
  }
  const data = await readJson(primary);
  throw new Error(data.detail || data.error || "Request failed");
}

/**
 * Cash & Transfers workspace: cash on hand + cash-per-day grid + entries for the
 * selected day, with the transfers approval list and transfer detail dialogs.
 */
export default function CashTransfersWorkspace() {
  const router = useRouter();
  const pathname = usePathname() || "/transfers";
  const searchParams = useSearchParams();

  const urlTransfer = parseId(searchParams?.get("transfer"));
  const [detailId, setDetailId] = useState(urlTransfer);
  const [transfersOpen, setTransfersOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);

  const [summary, setSummary] = useState(null);
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [summaryError, setSummaryError] = useState("");
  const [selectedDate, setSelectedDate] = useState("");
  const [entries, setEntries] = useState([]);
  const [entriesLoading, setEntriesLoading] = useState(false);
  const [entriesError, setEntriesError] = useState("");

  const selectedDateRef = useRef("");
  const loadedEntriesDateRef = useRef("");
  const summarySeqRef = useRef(0);
  const entriesSeqRef = useRef(0);
  const liveTimerRef = useRef(null);
  const dialogInitRef = useRef(false);

  // Keep the open transfer detail in sync with ?transfer=<id> (deep links, back/forward).
  useEffect(() => {
    setDetailId((current) => (current === urlTransfer ? current : urlTransfer));
  }, [urlTransfer]);

  // Nice-to-have deep link: /transfers?dialog=transfers opens the list dialog on mount.
  useEffect(() => {
    if (dialogInitRef.current) return;
    dialogInitRef.current = true;
    if (searchParams?.get("dialog") === "transfers") {
      setTransfersOpen(true);
      const keep = parseId(searchParams.get("transfer"));
      router.replace(keep ? `${pathname}?transfer=${keep}` : pathname, { scroll: false });
    }
  }, [searchParams, router, pathname]);

  const openDetail = useCallback(
    (id) => {
      const next = parseId(id);
      if (!next) return;
      setDetailId(next);
      router.replace(`${pathname}?transfer=${next}`, { scroll: false });
    },
    [pathname, router],
  );

  const closeDetail = useCallback(() => {
    setDetailId(null);
    router.replace(pathname, { scroll: false });
  }, [pathname, router]);

  const loadEntries = useCallback(async (date) => {
    const seq = ++entriesSeqRef.current;
    if (!date) {
      loadedEntriesDateRef.current = "";
      setEntries([]);
      setEntriesError("");
      setEntriesLoading(false);
      return;
    }
    setEntriesLoading(true);
    setEntriesError("");
    if (loadedEntriesDateRef.current !== date) setEntries([]);
    try {
      const params = new URLSearchParams({ from: date, to: date, page_size: "100" });
      const res = await fetch(`/api/data/cash?${params.toString()}`, { cache: "no-store" });
      const data = await readJson(res);
      if (seq !== entriesSeqRef.current) return;
      if (!res.ok) {
        setEntriesError(data.detail || data.error || "Request failed");
        setEntries([]);
        loadedEntriesDateRef.current = "";
        return;
      }
      loadedEntriesDateRef.current = date;
      setEntries(Array.isArray(data.results) ? data.results : Array.isArray(data) ? data : []);
    } catch {
      if (seq !== entriesSeqRef.current) return;
      setEntriesError("Could not reach the server.");
      setEntries([]);
      loadedEntriesDateRef.current = "";
    } finally {
      if (seq === entriesSeqRef.current) setEntriesLoading(false);
    }
  }, []);

  const loadSummary = useCallback(async () => {
    const seq = ++summarySeqRef.current;
    setSummaryLoading(true);
    setSummaryError("");
    try {
      const data = await fetchCashSummary();
      if (seq !== summarySeqRef.current) return;
      setSummary(data);
      const days = data.days || [];
      const current = selectedDateRef.current;
      const nextDate = current && days.some((day) => day.date === current) ? current : (days[0]?.date || "");
      selectedDateRef.current = nextDate;
      setSelectedDate(nextDate);
      await loadEntries(nextDate);
    } catch (err) {
      if (seq !== summarySeqRef.current) return;
      setSummaryError(err?.message || "Request failed");
    } finally {
      if (seq === summarySeqRef.current) setSummaryLoading(false);
    }
  }, [loadEntries]);

  // Initial load.
  useEffect(() => {
    loadSummary();
  }, [loadSummary]);

  // Real-time refresh: cash.*, transfer.* and change.* events (debounced 500ms).
  useEffect(() => {
    function onLive(event) {
      const type = String(event.detail?.type || "");
      if (!/^(cash|transfer|change)\./.test(type)) return;
      clearTimeout(liveTimerRef.current);
      liveTimerRef.current = setTimeout(() => {
        loadSummary();
      }, 500);
    }
    window.addEventListener("yosi:live", onLive);
    return () => {
      window.removeEventListener("yosi:live", onLive);
      clearTimeout(liveTimerRef.current);
    };
  }, [loadSummary]);

  const handleChanged = useCallback(() => {
    loadSummary();
  }, [loadSummary]);

  const handleCashAdded = useCallback(() => {
    setAddOpen(false);
    loadSummary();
  }, [loadSummary]);

  function selectDay(date) {
    if (!date || date === selectedDateRef.current) return;
    selectedDateRef.current = date;
    setSelectedDate(date);
    loadEntries(date);
  }

  const days = summary?.days || [];
  const dayCount = days.length;
  const last = summary?.last_transfer || null;
  const cashOnHand = Number(summary?.cash_on_hand || 0);
  const pendingCount = Number(summary?.pending_count || 0);
  const lastId = parseId(last?.id);

  return (
    <div className="ws">
      <Ribbon className="ct-ribbon">
        <RibbonButton
          icon="refreshSales"
          label="Refresh"
          onClick={() => loadSummary()}
          busy={summaryLoading}
          title="Reload cash on hand, daily totals and entries"
        />
        <RibbonButton
          chrome="card"
          label="Transfers…"
          onClick={() => setTransfersOpen(true)}
          active={transfersOpen || Boolean(detailId)}
          title="Open the cash transfers list to review, approve or reject transfers"
        />
        <RibbonSep />
        <RibbonButton
          chrome="plus"
          label="Add cash for costs"
          onClick={() => setAddOpen(true)}
          primary
          title="Record cash received from the admin for costs"
        />
        <RibbonButton
          chrome="lock"
          label="New transfer (studio only)"
          disabled
          title="Studio PC creates transfers; the admin approves them here."
        />
      </Ribbon>

      <div className="ws-body">
        {/* ------------------------------------------------ header: cash on hand */}
        <div className="ws-card ct-head">
          {summaryError ? (
            <div className="ws-banner err" role="alert" style={{ marginBottom: summary ? 8 : 0 }}>
              <span className="value-neg">{summaryError}</span>
            </div>
          ) : null}

          {!summary && summaryLoading ? <div className="ct-head-loading">Loading cash from the server...</div> : null}

          {summary ? (
            <>
              <div className="ct-cash-line">
                Cash on hand: <span className={cashOnHand < 0 ? "value-neg" : ""}>{money(cashOnHand)} ETB</span>
              </div>
              <div className="ct-head-sub">
                {last ? (
                  <>
                    {`Last transfer ${formatStamp(last.created_at || last.to_date)} - ${money(last.amount)} ETB (${last.status || "unknown"})`}
                    {lastId ? (
                      <>
                        {" · "}
                        <button type="button" className="linkx" onClick={() => openDetail(lastId)}>
                          See details
                        </button>
                      </>
                    ) : null}
                  </>
                ) : (
                  "No transfer yet."
                )}
              </div>
            </>
          ) : null}

          {!summary && !summaryLoading && !summaryError ? (
            <div className="ct-head-sub">No cash data is available yet.</div>
          ) : null}

          {!summary && !summaryLoading && summaryError ? (
            <div className="ws-row" style={{ marginTop: 8 }}>
              <button type="button" className="btnx sm" onClick={() => loadSummary()}>
                Try again
              </button>
            </div>
          ) : null}
        </div>

        <div className="ws-stack">
          {/* ------------------------------------------------ days grid */}
          <section>
            <div className="ct-grid-title">
              <span>Cash by day</span>
              <span className="ct-grid-hint">Select a day to see its cash entries</span>
            </div>
            <div className="ws-grid-wrap">
              <table className="ws-grid ct-days">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th className="num">Cash in</th>
                    <th className="num">Product costs</th>
                    <th className="num">Lunch</th>
                    <th className="num">Bonus</th>
                    <th className="num">Transfers</th>
                    <th className="num">Net</th>
                  </tr>
                </thead>
                <tbody>
                  {summaryLoading && !days.length ? (
                    <tr>
                      <td colSpan={7}>
                        <div className="ws-empty">Loading cash from the server...</div>
                      </td>
                    </tr>
                  ) : null}
                  {!summaryLoading && !days.length ? (
                    <tr>
                      <td colSpan={7}>
                        <div className="ws-empty">
                          {summaryError && !summary ? (
                            <span className="value-neg">{summaryError}</span>
                          ) : (
                            "No cash entries yet."
                          )}
                        </div>
                      </td>
                    </tr>
                  ) : null}
                  {days.map((day) => {
                    const isSelected = day.date === selectedDate;
                    return (
                      <tr
                        key={day.date}
                        className={`clickable ${isSelected ? "selected" : ""}`}
                        aria-selected={isSelected}
                        tabIndex={0}
                        onClick={() => selectDay(day.date)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" || event.key === " ") {
                            event.preventDefault();
                            selectDay(day.date);
                          }
                        }}
                      >
                        <td className="code">{formatDayLabel(day.date)}</td>
                        <td className="num">{money(day.cash_in)}</td>
                        <td className="num">{money(day.product_costs)}</td>
                        <td className="num">{money(day.lunch)}</td>
                        <td className="num">{money(day.bonus)}</td>
                        <td className="num">{money(day.transfers)}</td>
                        <td className={`num ${Number(day.net) < 0 ? "value-neg" : ""}`}>{money(day.net)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* ------------------------------------------------ entries for selected day */}
          <section>
            <div className="ct-grid-title">
              <span>
                Cash entries{selectedDate ? ` - ${formatDayLabel(selectedDate)}` : ""}
              </span>
              {entriesLoading ? <span className="ct-grid-hint">Loading entries…</span> : null}
            </div>
            <div className="ws-grid-wrap">
              <table className="ws-grid ct-entries">
                <thead>
                  <tr>
                    <th>Time</th>
                    <th>Type</th>
                    <th className="num">Amount</th>
                    <th>Sale</th>
                    <th className="ct-note">Note</th>
                  </tr>
                </thead>
                <tbody>
                  {entriesLoading && !entries.length ? (
                    <tr>
                      <td colSpan={5}>
                        <div className="ws-empty">Loading entries…</div>
                      </td>
                    </tr>
                  ) : null}
                  {!entriesLoading && entriesError ? (
                    <tr>
                      <td colSpan={5}>
                        <div className="ws-empty">
                          <span className="value-neg">{entriesError}</span>
                        </div>
                      </td>
                    </tr>
                  ) : null}
                  {!entriesLoading && !entriesError && !entries.length ? (
                    <tr>
                      <td colSpan={5}>
                        <div className="ws-empty">No entries for this day.</div>
                      </td>
                    </tr>
                  ) : null}
                  {entries.map((entry, index) => {
                    const voucher = clean(entry.voucher_code);
                    const amount = Number(entry.amount || 0);
                    return (
                      <tr key={entry.public_id || `${entry.date}-${entry.kind}-${index}`}>
                        <td className="muted">{timeOnly(entry.date)}</td>
                        <td>{cashKindLabel(entry.kind)}</td>
                        <td className={`num ${amount < 0 ? "value-neg" : "value-pos"}`}>{money(entry.amount)}</td>
                        <td className="code">
                          {voucher ? (
                            <Link className="linkx" href={`/sales?q=${encodeURIComponent(voucher)}`}>
                              {voucher}
                            </Link>
                          ) : (
                            <span className="muted">-</span>
                          )}
                        </td>
                        <td className="ct-note muted">{clean(entry.note) || "-"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </div>

        <div className="ws-foot">
          <div className="ws-foot-left">
            <span>
              {dayCount} day(s) · {entries.length} entries
            </span>
            {pendingCount > 0 ? (
              <button
                type="button"
                className="badgex amber"
                style={{ cursor: "pointer", fontFamily: "inherit" }}
                onClick={() => setTransfersOpen(true)}
                title="Open pending transfers"
              >
                {pendingCount} transfer(s) awaiting review
              </button>
            ) : null}
          </div>
          <div className="ws-foot-right">
            <button type="button" className="btnx sm" onClick={() => loadSummary()} disabled={summaryLoading}>
              Refresh
            </button>
          </div>
        </div>
      </div>

      <TransfersDialog
        open={transfersOpen && !detailId}
        admin
        onClose={() => setTransfersOpen(false)}
        onSeeDetails={openDetail}
        onChanged={handleChanged}
      />
      <TransferDetailDialog
        open={Boolean(detailId)}
        transferId={detailId}
        onClose={closeDetail}
        onChanged={handleChanged}
        onOpenTransfer={openDetail}
      />
      <AdminCashDialog open={addOpen} onClose={() => setAddOpen(false)} onDone={handleCashAdded} />
    </div>
  );
}
