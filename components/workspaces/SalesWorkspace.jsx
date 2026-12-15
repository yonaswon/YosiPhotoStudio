"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";

import ChromeIcon from "../ChromeIcon";
import ImageViewer from "../ImageViewer";
import Modal from "../Modal";
import {
  Ribbon,
  RibbonButton,
  RibbonDate,
  RibbonDropdown,
  RibbonInput,
  RibbonSelect,
  RibbonSep,
} from "../Ribbon";
import {
  DATE_CRITERIA_BASE,
  SALES_PAYMENT_OPTIONS,
  SALES_VIEW_OPTIONS,
  buildQuery,
  criteriaDefaults,
  dateFieldMode,
  resolveDateRange,
} from "../../lib/filters";
import { assetUrl, clean, dateTime, money, qty, shortDate, statusLabel } from "../../lib/format";
import { toast } from "../../lib/toast";
import "../../app/ws-sales.css";

const PAGE_SIZE = 50;
const COLUMN_COUNT = 16;
const COLLECTABLE_VIEW = "All collectables";
const BANNER_TEXT =
  "Sales creation and payment entry stay on the studio PC. You can mark an order complete here; the remaining balance stays as credit and syncs back to the studio.";
const EMPTY_ROW_TEXT = "No sales matched. Change the filters and press Show.";

/* ------------------------------------------------------------------ helpers */

function toNumber(value, fallback = 0) {
  if (value === undefined || value === null || value === "") return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function round2(value) {
  return Math.round(toNumber(value) * 100) / 100;
}

function emptyFilters() {
  return {
    voucher: "",
    customer: "",
    dateCriteria: "Daily",
    from: "",
    to: "",
    payment: "All",
    view: "Sales",
  };
}

function filtersEqual(a, b) {
  if (!a || !b) return false;
  return (
    a.voucher === b.voucher &&
    a.customer === b.customer &&
    a.dateCriteria === b.dateCriteria &&
    a.from === b.from &&
    a.to === b.to &&
    a.payment === b.payment &&
    a.view === b.view
  );
}

async function readJson(response) {
  try {
    const data = await response.json();
    return data && typeof data === "object" ? data : {};
  } catch {
    return {};
  }
}

function errorText(data) {
  const message = (data && (data.detail || data.error)) || "Request failed";
  return String(message);
}

function friendlyError(err) {
  if (!err || err instanceof TypeError) return "Request failed";
  const message = String(err.message || "").trim();
  return message || "Request failed";
}

function exposesPaymentFields(row) {
  return ["payment_method", "payment_method_in_range", "cash_paid", "bank_paid", "cash_in_range", "bank_in_range"].some(
    (key) => row[key] !== undefined && row[key] !== null,
  );
}

/**
 * Light client-side guard for older servers: the backend already applies the
 * payment filter, this only protects against a deployed API that ignores it.
 */
function guardRows(rows, applied) {
  const payment = String(applied?.payment || "All").toLowerCase();
  if (!payment || payment === "all") return rows;
  const collectable = applied?.view === COLLECTABLE_VIEW;
  if (payment === "unpaid") {
    return rows.filter(
      (row) =>
        toNumber(row.remaining, toNumber(row.grand_total) - toNumber(row.received_amount)) > 0.004,
    );
  }
  if (payment === "recorded") {
    return rows.filter((row) => toNumber(row.received_amount) > 0);
  }
  if (payment !== "cash" && payment !== "bank" && payment !== "cash + bank") return rows;
  return rows.filter((row) => {
    if (!exposesPaymentFields(row)) return true;
    const cashRaw = collectable ? (row.cash_in_range ?? row.cash_paid) : row.cash_paid;
    const bankRaw = collectable ? (row.bank_in_range ?? row.bank_paid) : row.bank_paid;
    const method = String(
      (collectable ? (row.payment_method_in_range ?? row.payment_method) : row.payment_method) || "",
    )
      .trim()
      .toLowerCase();
    if (cashRaw === undefined && bankRaw === undefined) {
      if (!method) return true;
      if (payment === "cash") return method === "cash";
      if (payment === "bank") return method === "bank";
      return method.includes("cash") && method.includes("bank") && method !== "cash" && method !== "bank";
    }
    const cash = toNumber(cashRaw);
    const bank = toNumber(bankRaw);
    if (payment === "cash") return cash > 0 && bank <= 0;
    if (payment === "bank") return bank > 0 && cash <= 0;
    return cash > 0 && bank > 0;
  });
}

function computePageTotals(rows, count, collectable) {
  const sum = (picker) => rows.reduce((total, row) => total + toNumber(picker(row)), 0);
  return {
    count: toNumber(count, rows.length),
    grand_total: round2(sum((row) => row.grand_total)),
    received: round2(sum((row) => row.received_amount)),
    remaining: round2(
      sum((row) => row.remaining ?? toNumber(row.grand_total) - toNumber(row.received_amount)),
    ),
    cash: round2(sum((row) => (collectable ? (row.cash_in_range ?? row.cash_paid) : row.cash_paid))),
    bank: round2(sum((row) => (collectable ? (row.bank_in_range ?? row.bank_paid) : row.bank_paid))),
    collected_in_range: round2(sum((row) => row.collected_in_range)),
  };
}

function normalizeTotals(raw, fallback) {
  if (!raw || typeof raw !== "object") return fallback;
  const pick = (key) => {
    if (raw[key] === undefined || raw[key] === null || raw[key] === "") return fallback[key];
    const parsed = Number(raw[key]);
    return Number.isFinite(parsed) ? parsed : fallback[key];
  };
  return {
    count: pick("count"),
    grand_total: pick("grand_total"),
    received: pick("received"),
    remaining: pick("remaining"),
    cash: pick("cash"),
    bank: pick("bank"),
    collected_in_range: pick("collected_in_range"),
  };
}

function completePrompt(target) {
  const remaining = toNumber(target?.remaining);
  const base = `Mark ${clean(target?.code) || "this order"} complete?`;
  if (remaining > 0.004) {
    return `${base} The remaining ${money(remaining)} ETB stays as credit and the studio will apply the completion on its next sync.`;
  }
  return base;
}

function paymentMethodLabel(payment) {
  const kind = String(payment?.kind || "").trim().toLowerCase();
  if (!kind) return "Cash";
  return kind === "cash" ? "Cash" : "Bank transfer";
}

function proofImageUrls(payment) {
  const raw = [];
  if (payment?.proof_image_url) raw.push(payment.proof_image_url);
  if (payment?.proof_transaction_image_url) raw.push(payment.proof_transaction_image_url);
  if (Array.isArray(payment?.proof_images)) {
    payment.proof_images.forEach((item) => {
      if (!item) return;
      if (typeof item === "string") raw.push(item);
      else if (typeof item === "object") raw.push(item.url || item.image_url || item.src || item.path || "");
    });
  }
  const seen = new Set();
  const list = [];
  raw.forEach((value) => {
    if (!value) return;
    const url = assetUrl(value);
    if (url && !seen.has(url)) {
      seen.add(url);
      list.push(url);
    }
  });
  return list;
}

function statusTone(status) {
  const value = String(status || "").trim().toLowerCase();
  if (["verified", "settled", "approved", "completed", "paid", "confirmed", "ok", "success"].includes(value)) {
    return "green";
  }
  if (["pending", "queued", "processing", "draft", "manual_review", "review"].includes(value)) {
    return "amber";
  }
  if (["failed", "rejected", "declined", "cancelled", "canceled", "error"].includes(value)) {
    return "red";
  }
  return "grey";
}

function costTypeLabel(type) {
  const value = String(type || "").trim().toLowerCase();
  if (!value) return "-";
  if (value === "automatic") return "Automatic";
  if (value === "preferential") return "Preferential";
  if (value === "staged") return "Staged";
  if (value === "bonus") return "Bonus";
  return value.charAt(0).toUpperCase() + value.slice(1);
}

/* ---------------------------------------------------------------- component */

export default function SalesWorkspace() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialInvoiceId = searchParams?.get("invoice") || "";

  // Ribbon draft filters.
  const [dateCriteria, setDateCriteria] = useState("Daily");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [payment, setPayment] = useState("All");
  const [view, setView] = useState("Sales");
  const [voucher, setVoucher] = useState("");
  const [customer, setCustomer] = useState("");

  // Grid state.
  const [applied, setApplied] = useState(null);
  const [rows, setRows] = useState([]);
  const [totals, setTotals] = useState(null);
  const [meta, setMeta] = useState({ count: 0, page: 1, pages: 1, pageSize: PAGE_SIZE });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedId, setSelectedId] = useState(null);

  // Invoice dialog state.
  const [invoiceId, setInvoiceId] = useState(initialInvoiceId || null);
  const [invoice, setInvoice] = useState(null);
  const [invoiceLoading, setInvoiceLoading] = useState(Boolean(initialInvoiceId));
  const [invoiceError, setInvoiceError] = useState("");
  const [invoiceNonce, setInvoiceNonce] = useState(0);

  // Payment history dialog state.
  const [historyRow, setHistoryRow] = useState(null);
  const [historyPayments, setHistoryPayments] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState("");
  const [historyNonce, setHistoryNonce] = useState(0);

  // Complete confirmation dialog state.
  const [confirmTarget, setConfirmTarget] = useState(null);
  const [confirmError, setConfirmError] = useState("");
  const [completing, setCompleting] = useState(false);

  // Image viewer state.
  const [viewer, setViewer] = useState(null);

  // Refs used by async callbacks / live listener.
  const requestSeq = useRef(0);
  const appliedRef = useRef(null);
  const pageRef = useRef(1);
  const startedRef = useRef(false);
  const invoiceSeq = useRef(0);
  const invoiceIdRef = useRef(initialInvoiceId || null);
  const invoiceLoadedIdRef = useRef(null);
  const lastPushedInvoiceRef = useRef(initialInvoiceId);
  const historySeq = useRef(0);
  const historyRowRef = useRef(null);
  const liveTimerRef = useRef(null);

  /* ------------------------------------------------------------ data loading */

  const fetchSales = useCallback(async (nextApplied, requestedPage, options = {}) => {
    const quiet = Boolean(options.quiet);
    const seq = ++requestSeq.current;
    const targetPage = Math.max(1, Math.round(toNumber(requestedPage, 1)));
    appliedRef.current = nextApplied;
    if (!quiet) {
      setApplied(nextApplied);
      setLoading(true);
      setError("");
    }
    try {
      const range = resolveDateRange(nextApplied.dateCriteria, nextApplied.from, nextApplied.to);
      const paymentParam =
        nextApplied.payment && nextApplied.payment !== "All" ? String(nextApplied.payment).toLowerCase() : "";
      const query = buildQuery({
        page: targetPage,
        page_size: PAGE_SIZE,
        q: String(nextApplied.voucher || "").trim(),
        customer: String(nextApplied.customer || "").trim(),
        from: range.from,
        to: range.to,
        view: nextApplied.view === COLLECTABLE_VIEW ? "collectable" : "",
        payment: paymentParam,
      });
      const response = await fetch(`/api/data/sales${query}`, { cache: "no-store" });
      const data = await readJson(response);
      if (seq !== requestSeq.current) return;
      if (!response.ok) throw new Error(errorText(data));

      const collectable = nextApplied.view === COLLECTABLE_VIEW;
      const pageRows = guardRows(Array.isArray(data.results) ? data.results : [], nextApplied);
      const count = toNumber(data.count, pageRows.length);
      const pages = Math.max(1, Math.round(toNumber(data.pages, Math.ceil(count / PAGE_SIZE))));
      const pageNo = Math.max(1, Math.round(toNumber(data.page, targetPage)));
      const computed = computePageTotals(pageRows, count, collectable);
      const nextTotals = normalizeTotals(data.totals, computed);

      setRows(pageRows);
      setTotals(nextTotals);
      setMeta({
        count,
        page: pageNo,
        pages,
        pageSize: toNumber(data.page_size, PAGE_SIZE) || PAGE_SIZE,
      });
      pageRef.current = pageNo;
      setSelectedId((current) =>
        current && pageRows.some((row) => row.public_id === current) ? current : null,
      );
    } catch (err) {
      if (seq !== requestSeq.current) return;
      if (!quiet) {
        setError(friendlyError(err));
        setRows([]);
        setTotals(null);
        setMeta({ count: 0, page: 1, pages: 1, pageSize: PAGE_SIZE });
        pageRef.current = 1;
        setSelectedId(null);
      }
    } finally {
      // A quiet live reload may supersede a visible load; whichever finishes last clears the flag.
      if (seq === requestSeq.current) setLoading(false);
    }
  }, []);

  // Today's dates for the default Daily criteria (client only, avoids SSR date drift).
  useEffect(() => {
    const defaults = criteriaDefaults("Daily");
    setFrom((current) => current || defaults.from);
    setTo((current) => current || defaults.to);
  }, []);

  // Initial load with default filters.
  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    fetchSales({ ...emptyFilters(), ...criteriaDefaults("Daily") }, 1);
  }, [fetchSales]);

  const currentFilters = useCallback(
    () => ({ voucher, customer, dateCriteria, from, to, payment, view }),
    [voucher, customer, dateCriteria, from, to, payment, view],
  );

  const handleShow = useCallback(() => {
    fetchSales(currentFilters(), 1);
  }, [currentFilters, fetchSales]);

  const handleRefresh = useCallback(() => {
    const next = currentFilters();
    const current = appliedRef.current;
    const same = current ? filtersEqual(current, next) : false;
    fetchSales(next, same ? pageRef.current : 1);
  }, [currentFilters, fetchSales]);

  const handleCriteriaChange = useCallback((next) => {
    setDateCriteria(next);
    const defaults = criteriaDefaults(next);
    setFrom(defaults.from);
    setTo(defaults.to);
  }, []);

  const handleClear = useCallback(() => {
    requestSeq.current += 1;
    setVoucher("");
    setCustomer("");
    setPayment("All");
    setView("Sales");
    setDateCriteria("Daily");
    const defaults = criteriaDefaults("Daily");
    setFrom(defaults.from);
    setTo(defaults.to);
    setRows([]);
    setTotals(null);
    setMeta({ count: 0, page: 1, pages: 1, pageSize: PAGE_SIZE });
    setLoading(false);
    setError("");
    setSelectedId(null);
    setApplied(null);
    appliedRef.current = null;
    pageRef.current = 1;
  }, []);

  const gotoPage = useCallback(
    (nextPage) => {
      const current = appliedRef.current;
      if (!current) {
        fetchSales(currentFilters(), 1);
        return;
      }
      const target = Math.min(Math.max(1, nextPage), Math.max(1, meta.pages));
      if (target === pageRef.current) return;
      fetchSales(current, target);
    },
    [currentFilters, fetchSales, meta.pages],
  );

  /* -------------------------------------------------------- selection & viewer */

  const selectedRow = useMemo(
    () => (selectedId ? rows.find((row) => row.public_id === selectedId) || null : null),
    [rows, selectedId],
  );

  const openViewer = useCallback((payload) => {
    if (!payload || !payload.images || !payload.images.length) return;
    setViewer(payload);
  }, []);

  const closeViewer = useCallback(() => setViewer(null), []);

  const handleViewPhoto = useCallback(() => {
    if (!selectedRow || !selectedRow.photo) return;
    openViewer({
      images: [assetUrl(selectedRow.photo)],
      title: `Photo — ${clean(selectedRow.code)}`,
    });
  }, [selectedRow, openViewer]);

  /* ------------------------------------------------------------ invoice dialog */

  const openInvoice = useCallback(
    (id) => {
      const nextId = id ? String(id) : "";
      if (!nextId || invoiceIdRef.current === nextId) return;
      invoiceIdRef.current = nextId;
      lastPushedInvoiceRef.current = nextId;
      setInvoiceId(nextId);
      setInvoice(null);
      setInvoiceError("");
      setInvoiceLoading(true);
      try {
        router.replace(`/sales?invoice=${encodeURIComponent(nextId)}`, { scroll: false });
      } catch {
        /* URL sync is best effort */
      }
    },
    [router],
  );

  const closeInvoice = useCallback(() => {
    invoiceIdRef.current = null;
    lastPushedInvoiceRef.current = "";
    setInvoiceId(null);
    setInvoiceError("");
    setInvoiceLoading(false);
    try {
      router.replace("/sales", { scroll: false });
    } catch {
      /* ignore */
    }
  }, [router]);

  // Follow external URL changes (direct link, back/forward, /sales/[id] redirect).
  useEffect(() => {
    const param = searchParams?.get("invoice") || "";
    if (param === lastPushedInvoiceRef.current) return;
    lastPushedInvoiceRef.current = param;
    const next = param || null;
    invoiceIdRef.current = next;
    setInvoiceId(next);
  }, [searchParams]);

  const reloadInvoice = useCallback(() => setInvoiceNonce((value) => value + 1), []);

  useEffect(() => {
    if (!invoiceId) {
      invoiceSeq.current += 1;
      invoiceLoadedIdRef.current = null;
      setInvoice(null);
      setInvoiceError("");
      setInvoiceLoading(false);
      return undefined;
    }
    let cancelled = false;
    const seq = ++invoiceSeq.current;
    const same = invoiceLoadedIdRef.current === invoiceId;
    if (!same) {
      invoiceLoadedIdRef.current = null;
      setInvoice(null);
      setInvoiceLoading(true);
    }
    setInvoiceError("");
    (async () => {
      try {
        const response = await fetch(`/api/data/sales/${encodeURIComponent(invoiceId)}`, {
          cache: "no-store",
        });
        const data = await readJson(response);
        if (cancelled || seq !== invoiceSeq.current) return;
        if (!response.ok) throw new Error(errorText(data));
        const detail = { ...data, public_id: data.public_id || invoiceId };
        invoiceLoadedIdRef.current = invoiceId;
        setInvoice(detail);
        setInvoiceError("");
      } catch (err) {
        if (cancelled || seq !== invoiceSeq.current) return;
        setInvoiceError(friendlyError(err));
      } finally {
        if (!cancelled && seq === invoiceSeq.current) setInvoiceLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [invoiceId, invoiceNonce]);

  /* ----------------------------------------------------- payment history dialog */

  const openHistory = useCallback(() => {
    if (!selectedRow) return;
    historyRowRef.current = selectedRow;
    setHistoryRow(selectedRow);
  }, [selectedRow]);

  const closeHistory = useCallback(() => {
    historyRowRef.current = null;
    setHistoryRow(null);
  }, []);

  useEffect(() => {
    if (!historyRow) {
      historySeq.current += 1;
      setHistoryPayments([]);
      setHistoryError("");
      setHistoryLoading(false);
      return undefined;
    }
    let cancelled = false;
    const seq = ++historySeq.current;
    const code = String(historyRow.code || "");
    const lowerCode = code.toLowerCase();
    setHistoryLoading(true);
    setHistoryError("");
    setHistoryPayments([]);
    (async () => {
      try {
        const primaryQuery = buildQuery({ voucher_code: code, page_size: 100 });
        const fallbackQuery = buildQuery({ q: code, page_size: 100 });
        const matchesCode = (item) =>
          item.voucher_code === undefined ||
          item.voucher_code === null ||
          String(item.voucher_code).toLowerCase() === lowerCode;
        let response = await fetch(`/api/data/payments${primaryQuery}`, { cache: "no-store" });
        let data = await readJson(response);
        if (!response.ok) {
          // Older servers do not know voucher_code; fall back to the generic search.
          response = await fetch(`/api/data/payments${fallbackQuery}`, { cache: "no-store" });
          data = await readJson(response);
        }
        if (cancelled || seq !== historySeq.current) return;
        if (!response.ok) throw new Error(errorText(data));
        let list = Array.isArray(data.results) ? data.results : [];
        if (list.some((item) => !matchesCode(item))) {
          // The server answered but ignored voucher_code; retry with the generic search.
          const retry = await fetch(`/api/data/payments${fallbackQuery}`, { cache: "no-store" });
          const retryData = await readJson(retry);
          if (cancelled || seq !== historySeq.current) return;
          if (retry.ok) list = Array.isArray(retryData.results) ? retryData.results : [];
        }
        setHistoryPayments(list.filter(matchesCode));
      } catch (err) {
        if (cancelled || seq !== historySeq.current) return;
        setHistoryError(friendlyError(err));
      } finally {
        if (!cancelled && seq === historySeq.current) setHistoryLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [historyRow, historyNonce]);

  /* ------------------------------------------------------------ complete order */

  const openCompleteConfirm = useCallback((row) => {
    if (!row || !row.public_id) return;
    const remaining = Math.max(
      0,
      toNumber(row.remaining, toNumber(row.grand_total) - toNumber(row.received_amount)),
    );
    setConfirmError("");
    setConfirmTarget({
      public_id: String(row.public_id),
      code: String(row.code || ""),
      remaining,
    });
  }, []);

  const closeConfirm = useCallback(() => {
    setConfirmTarget(null);
    setConfirmError("");
  }, []);

  const handleCompleteClick = useCallback(() => {
    if (!selectedRow || selectedRow.is_completed) return;
    openCompleteConfirm(selectedRow);
  }, [selectedRow, openCompleteConfirm]);

  const submitComplete = useCallback(async () => {
    if (!confirmTarget || completing) return;
    const target = confirmTarget;
    setCompleting(true);
    setConfirmError("");
    try {
      const response = await fetch(`/api/data/sales/${encodeURIComponent(target.public_id)}/complete`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
        cache: "no-store",
      });
      const data = await readJson(response);
      if (!response.ok) throw new Error(errorText(data));
      const update = { is_completed: true, has_credit: target.remaining > 0.004 };
      setRows((current) =>
        current.map((row) => (row.public_id === target.public_id ? { ...row, ...update } : row)),
      );
      setInvoice((current) =>
        current && current.public_id === target.public_id ? { ...current, ...update } : current,
      );
      setConfirmTarget(null);
      toast(`Order ${target.code} marked complete. The remaining balance stays as credit.`, "ok");
      const current = appliedRef.current;
      if (current) fetchSales(current, pageRef.current, { quiet: true });
      if (invoiceIdRef.current) setInvoiceNonce((value) => value + 1);
      if (historyRowRef.current) setHistoryNonce((value) => value + 1);
    } catch (err) {
      const message = friendlyError(err);
      setConfirmError(message);
      toast(message, "bad");
    } finally {
      setCompleting(false);
    }
  }, [confirmTarget, completing, fetchSales]);

  /* -------------------------------------------------------------- realtime sync */

  useEffect(() => {
    function onLive(event) {
      const payload = event?.detail || {};
      const type = String(payload.type || "");
      if (!type.startsWith("sale.") && !type.startsWith("payment.")) return;
      if (liveTimerRef.current) clearTimeout(liveTimerRef.current);
      liveTimerRef.current = setTimeout(() => {
        liveTimerRef.current = null;
        const current = appliedRef.current;
        if (current) fetchSales(current, pageRef.current, { quiet: true });
        if (invoiceIdRef.current) setInvoiceNonce((value) => value + 1);
        if (historyRowRef.current) setHistoryNonce((value) => value + 1);
      }, 500);
    }
    window.addEventListener("yosi:live", onLive);
    return () => {
      window.removeEventListener("yosi:live", onLive);
      if (liveTimerRef.current) {
        clearTimeout(liveTimerRef.current);
        liveTimerRef.current = null;
      }
    };
  }, [fetchSales]);

  /* ------------------------------------------------------------------ derived */

  const dateMode = useMemo(() => dateFieldMode(dateCriteria), [dateCriteria]);
  const collectableView = applied?.view === COLLECTABLE_VIEW;

  const invoiceKey = invoiceId ? String(invoiceId).toLowerCase() : "";
  const activeInvoice =
    invoice && invoiceKey && String(invoice.public_id || "").toLowerCase() === invoiceKey
      ? invoice
      : null;
  const inv = activeInvoice;
  const invItems = inv && Array.isArray(inv.items) ? inv.items : [];
  const invPayments = inv && Array.isArray(inv.payments) ? inv.payments : [];
  const invCosts = inv && Array.isArray(inv.costs) ? inv.costs : [];
  const invPostedCostTotal = invCosts
    .filter((cost) => (cost.cost_status || "posted") !== "draft")
    .reduce((sum, cost) => sum + toNumber(cost.amount), 0);
  const invCostTotal =
    inv && inv.cost_total !== undefined && inv.cost_total !== null
      ? toNumber(inv.cost_total, invPostedCostTotal)
      : invPostedCostTotal;
  const invDraftCostTotal =
    inv && inv.draft_cost_total !== undefined && inv.draft_cost_total !== null
      ? toNumber(inv.draft_cost_total, 0)
      : invCosts
          .filter((cost) => cost.cost_status === "draft")
          .reduce((sum, cost) => sum + toNumber(cost.amount), 0);
  const invRemaining = inv
    ? toNumber(inv.remaining, toNumber(inv.grand_total) - toNumber(inv.received_amount))
    : 0;
  const invRemark = inv ? clean(inv.remark) : "";
  const invCustomer =
    inv && inv.customer_detail && typeof inv.customer_detail === "object" ? inv.customer_detail : null;
  const invPhotoUrl = inv && inv.photo ? assetUrl(inv.photo) : "";
  const invRow = invoiceKey
    ? rows.find((row) => String(row.public_id || "").toLowerCase() === invoiceKey) || null
    : null;
  const invoiceTitle =
    (inv && clean(inv.code)) ||
    (invRow && clean(invRow.code)) ||
    (invoiceId ? (invoiceLoading ? "Loading invoice…" : "Invoice") : "Invoice");
  const invoiceSubtitle = inv
    ? `${shortDate(inv.issued_at)} · ${clean(inv.consignee) || clean(inv.customer) || "Walk-in customer"}`
    : undefined;

  const historyTotal = historyPayments.reduce((sum, item) => sum + toNumber(item.amount), 0);

  const completeDisabled = !selectedRow || Boolean(selectedRow.is_completed);
  const completeTitle = !selectedRow
    ? "Select an invoice first."
    : selectedRow.is_completed
      ? "This order is already completed."
      : `Mark ${clean(selectedRow.code)} complete`;
  const viewPhotoDisabled = !selectedRow || !selectedRow.photo;
  const viewPhotoTitle = !selectedRow
    ? "Select an invoice first."
    : !selectedRow.photo
      ? "This invoice has no photo."
      : `View photo for ${clean(selectedRow.code)}`;

  /* -------------------------------------------------------------------- render */

  return (
    <div className="ws ws-sales">
      <Ribbon>
        <RibbonButton
          icon="showSales"
          label="Show"
          onClick={handleShow}
          busy={loading}
          title="Apply the filters and load page 1"
        />
        <RibbonSelect
          label="Date criteria"
          value={dateCriteria}
          onChange={handleCriteriaChange}
          options={DATE_CRITERIA_BASE}
          width={126}
          title="Date criteria"
        />
        {dateMode.showFirst ? (
          <RibbonDate
            label={dateMode.firstLabel}
            value={from}
            onChange={setFrom}
            disabled={!dateMode.firstEnabled}
          />
        ) : null}
        {dateMode.showSecond ? (
          <RibbonDate
            label={dateMode.secondLabel || "To"}
            value={to}
            onChange={setTo}
            disabled={!dateMode.secondEnabled}
          />
        ) : null}
        <RibbonSelect
          label="Payment"
          value={payment}
          onChange={setPayment}
          options={SALES_PAYMENT_OPTIONS}
          width={118}
          title="Payment filter"
        />
        <RibbonSelect
          label="Sales view"
          value={view}
          onChange={setView}
          options={SALES_VIEW_OPTIONS}
          width={134}
          title="Sales view"
        />
        <RibbonSep />
        <RibbonInput
          label="Voucher"
          value={voucher}
          onChange={setVoucher}
          onEnter={handleShow}
          width={120}
          title="Voucher code"
        />
        <RibbonInput
          label="Customer"
          value={customer}
          onChange={setCustomer}
          onEnter={handleShow}
          width={140}
          title="Customer name"
        />
        <RibbonDropdown
          label="Activities"
          chrome="clock"
          disabled={!selectedRow}
          title={selectedRow ? `Activities for ${clean(selectedRow.code)}` : "Select an invoice first."}
          items={[
            {
              label: "Payment history…",
              chrome: "clock",
              onClick: openHistory,
              disabled: !selectedRow,
              title: selectedRow
                ? `Payment history for ${clean(selectedRow.code)}`
                : "Select an invoice first.",
            },
          ]}
        />
        <RibbonButton
          icon="clearSales"
          label="Clear"
          onClick={handleClear}
          title="Clear the filters and the grid"
        />
        <RibbonButton
          icon="refreshSales"
          label="Refresh"
          onClick={handleRefresh}
          busy={loading}
          title="Reload the grid with the current filters"
        />
        <RibbonButton
          icon="viewPhoto"
          label="View Photo"
          onClick={handleViewPhoto}
          disabled={viewPhotoDisabled}
          title={viewPhotoTitle}
        />
        <RibbonButton
          icon="complete"
          label="Complete"
          onClick={handleCompleteClick}
          disabled={completeDisabled}
          title={completeTitle}
        />
        <RibbonButton
          icon="complete"
          label="Collect Payment"
          onClick={() => {}}
          disabled
          title="Payment entry stays on the Studio PC."
        />
      </Ribbon>

      <div className="ws-body">
        <div className="ws-tabs" role="tablist" aria-label="Sales pages">
          <button
            type="button"
            role="tab"
            className="ws-tab"
            disabled
            aria-selected={false}
            title="Sales creation stays on the Studio PC."
          >
            Sales
          </button>
          <button type="button" role="tab" className="ws-tab active" aria-selected={true}>
            Browser
          </button>
        </div>

        <div className="ws-banner" role="note">
          {BANNER_TEXT}
        </div>

        {error ? (
          <div className="ws-banner err" role="alert">
            {error}
          </div>
        ) : null}

        <div className="ws-grid-wrap sales-grid-wrap">
          <table className="ws-grid ws-sales-grid">
            <thead>
              <tr>
                <th>Voucher</th>
                <th>Customer</th>
                <th>Date</th>
                <th>Has Credit</th>
                <th className="num">Grand Total</th>
                <th className="num">Recieved</th>
                <th className="num">Remaining</th>
                <th className="num">Collected in range</th>
                <th>Last payment</th>
                <th className="num">Cash</th>
                <th className="num">Bank</th>
                <th>Payment</th>
                <th>Big order</th>
                <th>Completed</th>
                <th>Remark</th>
                <th>Photo</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr className="sales-empty-row">
                  <td colSpan={COLUMN_COUNT} className="ws-empty">
                    Loading sales…
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr className="sales-empty-row">
                  <td colSpan={COLUMN_COUNT} className="ws-empty">
                    {EMPTY_ROW_TEXT}
                  </td>
                </tr>
              ) : (
                rows.map((row) => {
                  const isSelected = row.public_id === selectedId;
                  const danger = collectableView && Boolean(row.is_out_of_range);
                  const collected = row.collected_in_range;
                  const cash = collectableView
                    ? row.cash_in_range !== undefined && row.cash_in_range !== null
                      ? row.cash_in_range
                      : row.cash_paid
                    : row.cash_paid;
                  const bank = collectableView
                    ? row.bank_in_range !== undefined && row.bank_in_range !== null
                      ? row.bank_in_range
                      : row.bank_paid
                    : row.bank_paid;
                  const method = collectableView
                    ? row.payment_method_in_range !== undefined && row.payment_method_in_range !== null
                      ? row.payment_method_in_range
                      : row.payment_method
                    : row.payment_method;
                  const remainingValue = toNumber(
                    row.remaining,
                    toNumber(row.grand_total) - toNumber(row.received_amount),
                  );
                  const remarkText = clean(row.remark);
                  const photoUrl = row.photo ? assetUrl(row.photo) : "";
                  return (
                    <tr
                      key={row.public_id}
                      className={`clickable${isSelected ? " selected" : ""}${danger ? " row-danger" : ""}`}
                      onClick={() => setSelectedId(row.public_id)}
                      onDoubleClick={() => openInvoice(row.public_id)}
                    >
                      <td>
                        <a
                          className="btnx link code"
                          href={`/sales?invoice=${encodeURIComponent(row.public_id)}`}
                          title={`Open invoice ${clean(row.code)}`}
                          onClick={(event) => {
                            event.preventDefault();
                            event.stopPropagation();
                            openInvoice(row.public_id);
                          }}
                        >
                          {clean(row.code) || "-"}
                        </a>
                      </td>
                      <td>{clean(row.consignee) || clean(row.customer) || "Walk-in customer"}</td>
                      <td className="muted">{shortDate(row.issued_at)}</td>
                      <td>
                        <span
                          className={`checkbox-cell${row.has_credit ? " checked" : ""}`}
                          role="checkbox"
                          aria-checked={Boolean(row.has_credit)}
                          aria-label="Has credit"
                          title={row.has_credit ? "Has credit" : "No credit"}
                        />
                      </td>
                      <td className="num">{money(row.grand_total)}</td>
                      <td className="num">{money(row.received_amount)}</td>
                      <td className={`num${remainingValue > 0.004 ? " value-warn" : ""}`}>
                        {remainingValue > 0.004 ? money(remainingValue) : "-"}
                      </td>
                      <td className="num">
                        {collectableView && toNumber(collected) > 0 ? money(collected) : "-"}
                      </td>
                      <td className="muted">
                        {row.last_payment_at ? dateTime(row.last_payment_at) : "-"}
                      </td>
                      <td className="num">
                        {cash === undefined || cash === null ? "-" : money(cash)}
                      </td>
                      <td className="num">
                        {bank === undefined || bank === null ? "-" : money(bank)}
                      </td>
                      <td>{method ? clean(method) : "-"}</td>
                      <td>{row.is_big_order ? "Yes" : ""}</td>
                      <td>{row.is_completed ? "Yes" : ""}</td>
                      <td className="sales-remark-cell" title={remarkText || undefined}>
                        {remarkText || "-"}
                      </td>
                      <td>
                        {photoUrl ? (
                          <button
                            type="button"
                            className="sales-thumb-btn"
                            title={`View photo for ${clean(row.code)}`}
                            aria-label={`View photo for ${clean(row.code)}`}
                            onClick={(event) => {
                              event.preventDefault();
                              event.stopPropagation();
                              openViewer({
                                images: [photoUrl],
                                title: `Photo — ${clean(row.code)}`,
                              });
                            }}
                            onDoubleClick={(event) => event.stopPropagation()}
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img className="thumb" src={photoUrl} alt="" loading="lazy" />
                          </button>
                        ) : (
                          <span className="muted">-</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
            {!loading && rows.length > 0 ? (
              <tfoot>
                <tr>
                  <td colSpan={4}>Totals (all matching)</td>
                  <td className="num">{money(totals?.grand_total)}</td>
                  <td className="num">{money(totals?.received)}</td>
                  <td className="num">{money(totals?.remaining)}</td>
                  <td className="num">
                    {collectableView ? money(totals?.collected_in_range) : "-"}
                  </td>
                  <td aria-hidden="true" />
                  <td className="num">{money(totals?.cash)}</td>
                  <td className="num">{money(totals?.bank)}</td>
                  <td colSpan={5} aria-hidden="true" />
                </tr>
              </tfoot>
            ) : null}
          </table>
        </div>

        <div className="ws-foot">
          <div className="ws-foot-left">
            {`Showing page ${meta.page} of ${meta.pages} · ${meta.count.toLocaleString("en-US")} invoice(s) · ${meta.pageSize} per page`}
          </div>
          <div className="ws-foot-right ws-pager">
            <button
              type="button"
              className="btnx sm"
              onClick={() => gotoPage(meta.page - 1)}
              disabled={loading || meta.page <= 1}
              title="Previous page"
            >
              Prev
            </button>
            <span className="ws-pager-info">{`Page ${meta.page} of ${meta.pages}`}</span>
            <button
              type="button"
              className="btnx sm"
              onClick={() => gotoPage(meta.page + 1)}
              disabled={loading || meta.page >= meta.pages}
              title="Next page"
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {/* ------------------------------------------------ invoice detail dialog */}
      <Modal
        open={Boolean(invoiceId)}
        title={invoiceTitle}
        subtitle={invoiceSubtitle}
        size="xl"
        onClose={closeInvoice}
        footer={
          invoiceId ? (
            <>
              {invPhotoUrl ? (
                <button
                  type="button"
                  className="btnx"
                  onClick={() =>
                    openViewer({ images: [invPhotoUrl], title: `Photo — ${clean(inv?.code)}` })
                  }
                  title="View invoice photo"
                >
                  <ChromeIcon name="eye" size={15} />
                  View Photo
                </button>
              ) : null}
              {inv && !inv.is_completed ? (
                <button
                  type="button"
                  className="btnx primary"
                  onClick={() => openCompleteConfirm(inv)}
                  title={`Mark ${clean(inv.code)} complete`}
                >
                  <ChromeIcon name="check" size={15} />
                  Complete order
                </button>
              ) : null}
              <span className="grow" />
              <button type="button" className="btnx" onClick={closeInvoice} title="Close invoice">
                Close
              </button>
            </>
          ) : null
        }
      >
        {invoiceId ? (
          <>
            {invoiceError ? (
              <div className="ws-banner err" role="alert">
                <span>{invoiceError}</span>
                <button
                  type="button"
                  className="btnx sm ghost sales-ws-banner-btn"
                  onClick={reloadInvoice}
                  title="Try loading the invoice again"
                >
                  Retry
                </button>
              </div>
            ) : null}

            {!activeInvoice && invoiceLoading ? (
              <div className="ws-empty">Loading invoice…</div>
            ) : null}

            {activeInvoice ? (
              <>
                <div className="ws-stats sales-inv-stats">
                  <div className="ws-stat">
                    <div className="ws-stat-label">Grand Total</div>
                    <div className="ws-stat-value">{money(inv.grand_total)}</div>
                    <div className="ws-stat-hint">ETB</div>
                  </div>
                  <div className="ws-stat">
                    <div className="ws-stat-label">Received</div>
                    <div className="ws-stat-value">{money(inv.received_amount)}</div>
                    <div className="ws-stat-hint">ETB</div>
                  </div>
                  <div className="ws-stat">
                    <div className="ws-stat-label">Remaining</div>
                    <div className={`ws-stat-value${invRemaining > 0.004 ? " value-warn" : ""}`}>
                      {money(invRemaining)}
                    </div>
                    <div className="ws-stat-hint">
                      {invRemaining > 0.004 ? "Stays as credit after completion" : "Fully paid"}
                    </div>
                  </div>
                  <div className="ws-stat">
                    <div className="ws-stat-label">Costs</div>
                    <div className="ws-stat-value">{money(invCostTotal)}</div>
                    <div className="ws-stat-hint">
                      {invDraftCostTotal > 0
                        ? `ETB · + ${money(invDraftCostTotal)} draft (not recorded)`
                        : "Active product costs (ETB)"}
                    </div>
                  </div>
                </div>

                <div className="ws-row sales-inv-badges">
                  {inv.has_credit ? <span className="badgex amber">Credit</span> : null}
                  {inv.is_completed ? (
                    <span className="badgex green">Completed</span>
                  ) : (
                    <span className="badgex grey">Not completed</span>
                  )}
                  {inv.is_big_order ? <span className="badgex blue">Big order</span> : null}
                  {inv.station ? (
                    <span className="badgex grey">Station: {clean(inv.station)}</span>
                  ) : null}
                </div>

                <h3 className="ws-group-title">Products</h3>
                <div className="ws-grid-wrap">
                  <table className="ws-grid">
                    <thead>
                      <tr>
                        <th>Product</th>
                        <th>Code</th>
                        <th className="num">Qty</th>
                        <th className="num">Unit Price</th>
                        <th className="num">Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {invItems.length ? (
                        invItems.map((item, index) => (
                          <tr key={`${item.product_code || "item"}-${index}`}>
                            <td>{clean(item.name) || "-"}</td>
                            <td className="muted code">{clean(item.product_code) || "-"}</td>
                            <td className="num">{qty(item.quantity)}</td>
                            <td className="num">{money(item.unit_price)}</td>
                            <td className="num">{money(item.total)}</td>
                          </tr>
                        ))
                      ) : (
                        <tr className="sales-empty-row">
                          <td colSpan={5} className="ws-empty">
                            No product lines were synced for this invoice.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                <h3 className="ws-group-title">Payments</h3>
                <div className="ws-grid-wrap">
                  <table className="ws-grid">
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Method</th>
                        <th>PayProof #</th>
                        <th>Bank screenshot</th>
                        <th>Status</th>
                        <th className="num">Amount</th>
                      </tr>
                    </thead>
                    <tbody>
                      {invPayments.length ? (
                        invPayments.map((item, index) => {
                          const proofUrls = proofImageUrls(item);
                          const proofNumber =
                            item.proof !== undefined && item.proof !== null && item.proof !== ""
                              ? `#${item.proof}`
                              : "-";
                          return (
                            <tr key={item.public_id || index}>
                              <td className="muted">{dateTime(item.received_at)}</td>
                              <td>{paymentMethodLabel(item)}</td>
                              <td>{proofNumber}</td>
                              <td>
                                {proofUrls.length ? (
                                  <button
                                    type="button"
                                    className="sales-thumb-btn"
                                    title={`View bank screenshot for PayProof ${proofNumber}`}
                                    aria-label={`View bank screenshot for PayProof ${proofNumber}`}
                                    onClick={() =>
                                      openViewer({
                                        images: proofUrls,
                                        title: `PayProof ${proofNumber === "-" ? "" : proofNumber} — ${clean(inv.code)}`,
                                      })
                                    }
                                  >
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img
                                      className="thumb"
                                      src={proofUrls[0]}
                                      alt={`PayProof ${proofNumber} bank screenshot`}
                                      loading="lazy"
                                    />
                                  </button>
                                ) : (
                                  <span className="muted">-</span>
                                )}
                              </td>
                              <td>
                                <span className={`badgex ${statusTone(item.status)}`}>
                                  {statusLabel(item.status)}
                                </span>
                              </td>
                              <td className="num">{money(item.amount)}</td>
                            </tr>
                          );
                        })
                      ) : (
                        <tr className="sales-empty-row">
                          <td colSpan={6} className="ws-empty">
                            No payment lines recorded.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                <h3 className="ws-group-title">Product costs</h3>
                <div className="ws-grid-wrap">
                  <table className="ws-grid">
                    <thead>
                      <tr>
                        <th>Cost</th>
                        <th>Type</th>
                        <th>Status</th>
                        <th className="num">Qty</th>
                        <th className="num">Amount</th>
                      </tr>
                    </thead>
                    <tbody>
                      {invCosts.length ? (
                        invCosts.map((cost, index) => {
                          const isDraft = cost.cost_status === "draft";
                          return (
                            <tr key={`${cost.name || "cost"}-${index}`}>
                              <td>{clean(cost.name) || "-"}</td>
                              <td>{costTypeLabel(cost.cost_type)}</td>
                              <td>
                                <span className={`badgex ${isDraft ? "amber" : "green"}`}>
                                  {isDraft ? "draft" : "posted"}
                                </span>
                              </td>
                              <td className="num">{qty(cost.quantity ?? 1)}</td>
                              <td className="num">{money(cost.amount)}</td>
                            </tr>
                          );
                        })
                      ) : (
                        <tr className="sales-empty-row">
                          <td colSpan={5} className="ws-empty">
                            No product costs recorded on this invoice.
                          </td>
                        </tr>
                      )}
                    </tbody>
                    <tfoot>
                      <tr>
                        <td colSpan={4}>Total active costs</td>
                        <td className="num">{money(invCostTotal)}</td>
                      </tr>
                    </tfoot>
                  </table>
                </div>

                {invCustomer || invRemark || invPhotoUrl ? (
                  <div className="sales-inv-info">
                    {invCustomer ? (
                      <div className="sales-inv-block">
                        <h3 className="ws-group-title">Customer</h3>
                        <dl className="ws-defs">
                          <dt>Name</dt>
                          <dd>
                            {clean(invCustomer.name) || clean(inv.consignee) || "-"}
                          </dd>
                          <dt>Phone</dt>
                          <dd>{clean(invCustomer.phone) || "-"}</dd>
                          <dt>Email</dt>
                          <dd>{clean(invCustomer.email) || "-"}</dd>
                          <dt>Address</dt>
                          <dd>{clean(invCustomer.address) || "-"}</dd>
                          <dt>TIN</dt>
                          <dd>{clean(invCustomer.tin) || "-"}</dd>
                        </dl>
                      </div>
                    ) : null}
                    {invRemark ? (
                      <div className="sales-inv-block">
                        <h3 className="ws-group-title">Remark</h3>
                        <p className="sales-inv-remark">{invRemark}</p>
                      </div>
                    ) : null}
                    {invPhotoUrl ? (
                      <div className="sales-inv-block">
                        <h3 className="ws-group-title">Photo</h3>
                        <button
                          type="button"
                          className="sales-inv-photo-btn"
                          onClick={() =>
                            openViewer({
                              images: [invPhotoUrl],
                              title: `Photo — ${clean(inv.code)}`,
                            })
                          }
                          title="View photo full size"
                          aria-label={`View photo for ${clean(inv.code)}`}
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={invPhotoUrl} alt={`Invoice ${clean(inv.code)} photo`} />
                        </button>
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </>
            ) : null}

            {!activeInvoice && !invoiceLoading && !invoiceError ? (
              <div className="ws-empty">Invoice could not be loaded.</div>
            ) : null}
          </>
        ) : null}
      </Modal>

      {/* ------------------------------------------------- payment history dialog */}
      <Modal
        open={Boolean(historyRow)}
        title={`Payment history — ${historyRow?.code || ""}`}
        subtitle={historyRow ? "Read-only. Payment entry stays on the Studio PC." : undefined}
        size="md"
        onClose={closeHistory}
        footer={
          <>
            <span className="grow" />
            <button
              type="button"
              className="btnx"
              onClick={closeHistory}
              title="Close payment history"
            >
              Close
            </button>
          </>
        }
      >
        {historyLoading ? (
          <div className="ws-empty">Loading payments…</div>
        ) : historyError ? (
          <div className="ws-banner err" role="alert">
            <span>{historyError}</span>
            <button
              type="button"
              className="btnx sm ghost sales-ws-banner-btn"
              onClick={() => setHistoryNonce((value) => value + 1)}
              title="Try loading payments again"
            >
              Retry
            </button>
          </div>
        ) : historyPayments.length === 0 ? (
          <div className="ws-empty">No payments recorded.</div>
        ) : (
          <>
            <div className="ws-grid-wrap">
              <table className="ws-grid">
                <thead>
                  <tr>
                    <th>Received</th>
                    <th>Method</th>
                    <th className="num">Amount</th>
                    <th>Status</th>
                    <th>PayProof #</th>
                    <th>Proof bank / reference</th>
                  </tr>
                </thead>
                <tbody>
                  {historyPayments.map((item, index) => {
                    const bankRef = [clean(item.proof_bank), clean(item.proof_reference)]
                      .filter(Boolean)
                      .join(" · ");
                    const proofNumber =
                      item.proof !== undefined && item.proof !== null && item.proof !== ""
                        ? `#${item.proof}`
                        : "-";
                    return (
                      <tr key={item.public_id || index}>
                        <td className="muted">{dateTime(item.received_at)}</td>
                        <td>{paymentMethodLabel(item)}</td>
                        <td className="num">{money(item.amount)}</td>
                        <td>
                          <span className={`badgex ${statusTone(item.status)}`}>
                            {statusLabel(item.status)}
                          </span>
                        </td>
                        <td>{proofNumber}</td>
                        <td>{bankRef || "-"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="ws-row between ws-mt">
              <span className="muted">{`${historyPayments.length} payment(s)`}</span>
              <span>
                <strong>Total received: </strong>
                <span className="code">{money(historyTotal)}</span> ETB
              </span>
            </div>
          </>
        )}
      </Modal>

      {/* ------------------------------------------------ complete confirm dialog */}
      <Modal
        open={Boolean(confirmTarget)}
        title="Complete order"
        size="sm"
        onClose={closeConfirm}
        busy={completing}
        footer={
          <>
            <span className="grow" />
            <button
              type="button"
              className="btnx"
              onClick={closeConfirm}
              disabled={completing}
              title="Cancel"
            >
              Cancel
            </button>
            <button
              type="button"
              className="btnx primary"
              onClick={submitComplete}
              disabled={completing}
              title="Confirm completion"
            >
              {completing ? "Marking complete…" : "Mark complete"}
            </button>
          </>
        }
      >
        {confirmTarget ? (
          <>
            {confirmError ? (
              <div className="ws-banner err" role="alert">
                {confirmError}
              </div>
            ) : null}
            <p className="sales-confirm-text">{completePrompt(confirmTarget)}</p>
          </>
        ) : null}
      </Modal>

      <ImageViewer
        open={Boolean(viewer)}
        src={viewer?.images?.[0]}
        images={viewer?.images}
        title={viewer?.title}
        onClose={closeViewer}
      />
    </div>
  );
}
