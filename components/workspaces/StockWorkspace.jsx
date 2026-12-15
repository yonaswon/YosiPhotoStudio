"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";

import ChromeIcon from "../ChromeIcon";
import {
  Ribbon,
  RibbonButton,
  RibbonDate,
  RibbonDropdown,
  RibbonSelect,
  RibbonSep,
} from "../Ribbon";
import { AddStockDialog, AdjustStockDialog } from "./StockDialogs";
import {
  DATE_CRITERIA_BASE,
  STOCK_TYPE_OPTIONS,
  criteriaDefaults,
  dateFieldMode,
  resolveDateRange,
  todayIso,
} from "../../lib/filters";
import { clean, dateTime, money, qty, shortDate } from "../../lib/format";
import { toast } from "../../lib/toast";
import "../../app/ws-stock.css";

const PAGE_SIZE = 50;

function errorMessage(error, fallback = "Request failed") {
  if (error && typeof error.message === "string" && error.message) return error.message;
  if (typeof error === "string" && error) return error;
  return fallback;
}

async function fetchJson(path) {
  const response = await fetch(`/api/data/${path}`, { cache: "no-store" });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const detail = data && (data.detail || data.error);
    throw new Error(typeof detail === "string" && detail ? detail : "Request failed");
  }
  return data || {};
}

async function fetchAllMovements(productCode) {
  const rows = [];
  for (let page = 1; page <= 5; page += 1) {
    const params = new URLSearchParams({ page_size: "100", page: String(page) });
    if (productCode) params.set("product_code", productCode);
    const data = await fetchJson(`stock/movements?${params.toString()}`);
    const pageRows = Array.isArray(data.results) ? data.results : [];
    rows.push(...pageRows);
    const pages = Number(data.pages) || 1;
    if (!pageRows.length || page >= pages || rows.length >= 500) break;
  }
  const merged = rows.slice(0, 500);
  merged.sort((a, b) => {
    const ta = new Date(a.occurred_at || 0).getTime() || 0;
    const tb = new Date(b.occurred_at || 0).getTime() || 0;
    return tb - ta;
  });
  return merged;
}

function buildCategoryNames(products, preferences) {
  const names = new Set();
  for (const product of products || []) {
    const name = clean(product.category);
    if (name) names.add(name);
  }
  for (const pref of preferences || []) {
    const name = clean(pref?.description ?? pref?.name ?? "");
    if (name) names.add(name);
  }
  return [...names].sort((a, b) => a.localeCompare(b));
}

function categoryForCode(code, productByCode) {
  const info = productByCode.get(code);
  return clean(info?.category) || "Uncategorized";
}

function stockCategory(row, productByCode) {
  return clean(row.category) || clean(productByCode.get(row.code)?.category) || "Uncategorized";
}

function localIsoDate(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function plainMoney(value) {
  const number = Number(value || 0);
  return Number.isFinite(number) ? number.toFixed(2) : "0.00";
}

function csvEscape(value) {
  const text = value === null || value === undefined ? "" : String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function rowsToCsv(rows) {
  return `\ufeff${rows.map((row) => row.map(csvEscape).join(",")).join("\r\n")}`;
}

function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function filenameFromDisposition(header) {
  if (!header) return "";
  const star = header.match(/filename\*\s*=\s*([^']*)''([^;]+)/i);
  if (star) {
    const raw = star[2].trim().replace(/^"|"$/g, "");
    try {
      return decodeURIComponent(raw);
    } catch {
      return raw;
    }
  }
  const plain = header.match(/filename\s*=\s*"([^"]+)"|filename\s*=\s*([^;]+)/i);
  if (plain) return (plain[1] || plain[2] || "").trim();
  return "";
}

export default function StockWorkspace() {
  const searchParams = useSearchParams();
  const initialTab = searchParams.get("tab") === "transactions" ? "transactions" : "stock";
  const initialProduct = searchParams.get("product") || "";

  const [tab, setTab] = useState(initialTab);
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [stockRows, setStockRows] = useState([]);
  const [batches, setBatches] = useState([]);
  const [batchesLoaded, setBatchesLoaded] = useState(false);
  const [movements, setMovements] = useState([]);

  const [product, setProduct] = useState(initialProduct);
  const [category, setCategory] = useState("");
  const [type, setType] = useState("Full Stock");
  const [criteria, setCriteria] = useState("Daily");
  const [from, setFrom] = useState(() => criteriaDefaults("Daily").from);
  const [to, setTo] = useState(() => criteriaDefaults("Daily").to);
  const [selectedCode, setSelectedCode] = useState("");
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [stockLoading, setStockLoading] = useState(false);
  const [batchesLoading, setBatchesLoading] = useState(false);
  const [movementsLoading, setMovementsLoading] = useState(false);
  const [showBusy, setShowBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [exporting, setExporting] = useState("");
  const [error, setError] = useState("");
  const [dialog, setDialog] = useState(null);

  const productRef = useRef(product);
  productRef.current = product;
  const lastSearchRef = useRef(searchParams.toString());

  const loadProducts = useCallback(async () => {
    const [productsResult, prefsResult] = await Promise.allSettled([
      fetchJson("products?all=1"),
      fetchJson("preferences?type=3"),
    ]);
    if (productsResult.status === "rejected") throw productsResult.reason;
    const list = Array.isArray(productsResult.value.results) ? productsResult.value.results : [];
    setProducts(list);
    const prefs =
      prefsResult.status === "fulfilled" && Array.isArray(prefsResult.value.results)
        ? prefsResult.value.results
        : [];
    setCategories(buildCategoryNames(list, prefs));
    return list;
  }, []);

  const loadStock = useCallback(async () => {
    const data = await fetchJson("stock");
    const rows = Array.isArray(data.results) ? data.results : [];
    setStockRows(rows);
    return rows;
  }, []);

  const loadBatches = useCallback(async () => {
    const data = await fetchJson("batches?page_size=100");
    const rows = Array.isArray(data.results) ? data.results : [];
    setBatches(rows);
    setBatchesLoaded(true);
    return rows;
  }, []);

  const loadMovements = useCallback(async (code) => {
    const rows = await fetchAllMovements(code);
    setMovements(rows);
    return rows;
  }, []);

  // Initial boot: products, categories and stock summary.
  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError("");
    Promise.allSettled([loadProducts(), loadStock()]).then((results) => {
      if (!alive) return;
      const failed = results.find((result) => result.status === "rejected");
      if (failed) setError(errorMessage(failed.reason, "Could not load stock."));
      setLoading(false);
    });
    return () => {
      alive = false;
    };
  }, [loadProducts, loadStock]);

  // Keep the tab/product filters aligned when the URL query changes after mount.
  useEffect(() => {
    const key = searchParams.toString();
    if (key === lastSearchRef.current) return;
    lastSearchRef.current = key;
    setTab(searchParams.get("tab") === "transactions" ? "transactions" : "stock");
    const nextProduct = searchParams.get("product");
    if (nextProduct !== null) setProduct(nextProduct);
  }, [searchParams]);

  // Load item batches on demand when the Type filter is switched to Item Stock.
  useEffect(() => {
    if (type !== "Item Stock" || batchesLoaded) return undefined;
    let alive = true;
    setBatchesLoading(true);
    loadBatches()
      .catch((err) => {
        if (alive) setError(errorMessage(err, "Could not load item stock."));
      })
      .finally(() => {
        if (alive) setBatchesLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [type, batchesLoaded, loadBatches]);

  // Load stock transactions whenever the transaction tab is shown (and when the
  // server-side product filter changes while on it).
  useEffect(() => {
    if (tab !== "transactions") return undefined;
    let alive = true;
    setMovementsLoading(true);
    fetchAllMovements(product)
      .then((rows) => {
        if (alive) setMovements(rows);
      })
      .catch((err) => {
        if (alive) setError(errorMessage(err, "Could not load stock movements."));
      })
      .finally(() => {
        if (alive) setMovementsLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [tab, product]);

  // Reset local pagination whenever a filter changes.
  useEffect(() => {
    setPage(1);
  }, [product, category, criteria, from, to, type, tab]);

  // Live updates from the sync websocket: quiet reload, debounced, dialogs untouched.
  useEffect(() => {
    let timer = null;
    function onLive(event) {
      const kind = String(event?.detail?.type || "");
      if (!kind.startsWith("change.") && !kind.startsWith("stock.")) return;
      clearTimeout(timer);
      timer = setTimeout(() => {
        loadProducts().catch(() => {});
        loadStock().catch(() => {});
        loadBatches().catch(() => {});
        loadMovements(productRef.current).catch(() => {});
      }, 600);
    }
    window.addEventListener("yosi:live", onLive);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("yosi:live", onLive);
    };
  }, [loadProducts, loadStock, loadBatches, loadMovements]);

  const productByCode = useMemo(() => {
    const map = new Map();
    for (const item of products) map.set(item.code, item);
    return map;
  }, [products]);

  const selectable = useMemo(() => products.filter((item) => !item.is_service), [products]);

  const productOptions = useMemo(
    () => [
      { value: "", label: "All products" },
      ...selectable.map((item) => ({ value: item.code, label: `${clean(item.name)} (${item.code})` })),
    ],
    [selectable],
  );

  const categoryOptions = useMemo(
    () => [
      { value: "", label: "All categories" },
      ...categories.map((name) => ({ value: name, label: name })),
    ],
    [categories],
  );

  const typeOptions = useMemo(
    () => STOCK_TYPE_OPTIONS.map((value) => ({ value, label: value })),
    [],
  );

  const dateMode = useMemo(() => dateFieldMode(criteria), [criteria]);

  const filteredStock = useMemo(() => {
    return stockRows.filter((row) => {
      // Services do not carry stock (desktop lists physical products only).
      if (productByCode.get(row.code)?.is_service) return false;
      if (product && row.code !== product) return false;
      if (category && stockCategory(row, productByCode) !== category) return false;
      return true;
    });
  }, [stockRows, product, category, productByCode]);

  const stockTotals = useMemo(() => {
    let quantity = 0;
    let value = 0;
    for (const row of filteredStock) {
      const rowQty = Number(row.quantity) || 0;
      const unit = Number(row.unit_price) || 0;
      quantity += rowQty;
      value +=
        row.value !== undefined && row.value !== null && Number.isFinite(Number(row.value))
          ? Number(row.value)
          : rowQty * unit;
    }
    return { quantity, value };
  }, [filteredStock]);

  const filteredBatches = useMemo(() => {
    return batches.filter((row) => {
      if (product && row.product_code !== product) return false;
      if (category && categoryForCode(row.product_code, productByCode) !== category) return false;
      return true;
    });
  }, [batches, product, category, productByCode]);

  const batchTotals = useMemo(() => {
    let quantity = 0;
    let cost = 0;
    let selling = 0;
    for (const row of filteredBatches) {
      const rowQty = Number(row.quantity) || 0;
      quantity += rowQty;
      cost += rowQty * (Number(row.cost_price) || 0);
      selling += rowQty * (Number(row.selling_price) || 0);
    }
    return { quantity, cost, selling };
  }, [filteredBatches]);

  const activeRange = useMemo(
    () => resolveDateRange(criteria, from, to),
    [criteria, from, to],
  );

  const filteredMovements = useMemo(() => {
    const hasRange = Boolean(activeRange.from || activeRange.to);
    const rangeFrom = activeRange.from;
    const rangeTo = activeRange.to;
    return movements
      .filter((row) => {
        if (product && row.product_code !== product) return false;
        if (category && categoryForCode(row.product_code, productByCode) !== category) return false;
        if (hasRange) {
          const day = localIsoDate(row.occurred_at);
          if (!day) return false;
          if (rangeFrom && day < rangeFrom) return false;
          if (rangeTo && day > rangeTo) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const ta = new Date(a.occurred_at || 0).getTime() || 0;
        const tb = new Date(b.occurred_at || 0).getTime() || 0;
        return tb - ta;
      });
  }, [movements, product, category, productByCode, activeRange]);

  const transactionPages = Math.max(1, Math.ceil(filteredMovements.length / PAGE_SIZE));
  const safePage = Math.min(Math.max(1, page), transactionPages);
  const pagedMovements = useMemo(
    () => filteredMovements.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [filteredMovements, safePage],
  );

  async function handleShow() {
    setError("");
    setShowBusy(true);
    setStockLoading(true);
    const tasks = [loadStock()];
    if (type === "Item Stock") {
      setBatchesLoading(true);
      tasks.push(loadBatches());
    }
    if (tab === "transactions") {
      setMovementsLoading(true);
      tasks.push(loadMovements(product));
    }
    try {
      const results = await Promise.allSettled(tasks);
      const failed = results.find((result) => result.status === "rejected");
      if (failed) setError(errorMessage(failed.reason, "Could not load stock."));
      setPage(1);
    } finally {
      setStockLoading(false);
      if (type === "Item Stock") setBatchesLoading(false);
      if (tab === "transactions") setMovementsLoading(false);
      setShowBusy(false);
    }
  }

  async function handleRefresh() {
    setError("");
    setRefreshing(true);
    if (tab === "transactions") setMovementsLoading(true);
    try {
      const results = await Promise.allSettled([
        loadProducts(),
        loadStock(),
        loadBatches(),
        loadMovements(product),
      ]);
      const failed = results.find((result) => result.status === "rejected");
      if (failed) setError(errorMessage(failed.reason, "Could not refresh stock."));
    } finally {
      if (tab === "transactions") setMovementsLoading(false);
      setRefreshing(false);
    }
  }

  async function handleClear() {
    const defaults = criteriaDefaults("Daily");
    setProduct("");
    setCategory("");
    setType("Full Stock");
    setCriteria("Daily");
    setFrom(defaults.from);
    setTo(defaults.to);
    setSelectedCode("");
    setPage(1);
    setError("");
    setClearing(true);
    setStockLoading(true);
    if (tab === "transactions") setMovementsLoading(true);
    try {
      const tasks = [loadProducts(), loadStock(), loadBatches()];
      if (tab === "transactions") tasks.push(loadMovements(""));
      const results = await Promise.allSettled(tasks);
      const failed = results.find((result) => result.status === "rejected");
      if (failed) setError(errorMessage(failed.reason, "Could not reload stock."));
    } finally {
      setStockLoading(false);
      if (tab === "transactions") setMovementsLoading(false);
      setClearing(false);
    }
  }

  async function handleRetry() {
    setError("");
    setRefreshing(true);
    setStockLoading(true);
    if (type === "Item Stock") setBatchesLoading(true);
    if (tab === "transactions") setMovementsLoading(true);
    try {
      const tasks = [loadProducts(), loadStock()];
      if (type === "Item Stock") tasks.push(loadBatches());
      if (tab === "transactions") tasks.push(loadMovements(product));
      const results = await Promise.allSettled(tasks);
      const failed = results.find((result) => result.status === "rejected");
      if (failed) setError(errorMessage(failed.reason, "Could not load stock."));
    } finally {
      setStockLoading(false);
      if (type === "Item Stock") setBatchesLoading(false);
      if (tab === "transactions") setMovementsLoading(false);
      setRefreshing(false);
    }
  }

  function handleCriteriaChange(next) {
    setCriteria(next);
    const nextDates = criteriaDefaults(next);
    setFrom(nextDates.from);
    setTo(nextDates.to);
  }

  const reloadAfterMutation = useCallback(async () => {
    setError("");
    const results = await Promise.allSettled([
      loadStock(),
      loadBatches(),
      loadMovements(productRef.current),
    ]);
    const failed = results.find((result) => result.status === "rejected");
    if (failed) {
      setError(errorMessage(failed.reason, "Stock was saved, but the list could not be refreshed."));
    }
  }, [loadStock, loadBatches, loadMovements]);

  function handleAddSaved(data, code) {
    const changeId = data?.change_id;
    toast(
      changeId ? `Server accepted #${changeId} — waiting for the studio` : "Stock added — sent to the studio",
      "ok",
    );
    setDialog(null);
    setSelectedCode(code);
    reloadAfterMutation();
  }

  function handleAdjustSaved() {
    toast("Stock decreased and queued to the studio.", "ok");
    setDialog(null);
    reloadAfterMutation();
  }

  function buildFallbackCsvRows() {
    if (tab === "transactions") {
      return [
        [
          "Date",
          "Product",
          "Code",
          "Category",
          "Quantity Change",
          "UOM",
          "Unit Price",
          "Type",
          "Reference",
          "Note",
          "By",
        ],
        ...filteredMovements.map((row) => {
          const info = productByCode.get(row.product_code);
          const delta = Number(row.quantity_delta) || 0;
          return [
            row.occurred_at || "",
            clean(info?.name) || "",
            row.product_code || "",
            categoryForCode(row.product_code, productByCode),
            String(delta),
            clean(info?.uom) || "",
            plainMoney(row.unit_price),
            String(row.kind || "").replace(/_/g, " "),
            clean(row.reference) || "",
            clean(row.note) || "",
            clean(row.by_user) || "",
          ];
        }),
      ];
    }
    if (type === "Item Stock") {
      return [
        [
          "Product",
          "Code",
          "Batch",
          "Shelf No.",
          "Expiry",
          "Cost Price",
          "Selling Price",
          "Quantity",
          "Supplier",
          "Invoice",
        ],
        ...filteredBatches.map((row) => {
          const info = productByCode.get(row.product_code);
          return [
            clean(info?.name) || row.product_code || "",
            row.product_code || "",
            clean(row.batch) || "",
            clean(row.shelf_no) || "",
            row.expiry || "",
            plainMoney(row.cost_price),
            plainMoney(row.selling_price),
            String(Number(row.quantity) || 0),
            clean(row.supplier) || "",
            clean(row.invoice) || "",
          ];
        }),
      ];
    }
    return [
      ["Product", "Code", "UOM", "Category", "Quantity", "Unit Price", "Total Price"],
      ...filteredStock.map((row) => {
        const info = productByCode.get(row.code);
        const rowQty = Number(row.quantity) || 0;
        const unit = Number(row.unit_price) || 0;
        const total =
          row.value !== undefined && row.value !== null && Number.isFinite(Number(row.value))
            ? Number(row.value)
            : rowQty * unit;
        return [
          clean(row.name) || clean(info?.name) || row.code || "",
          row.code || "",
          clean(row.uom) || clean(info?.uom) || "",
          stockCategory(row, productByCode),
          String(rowQty),
          plainMoney(unit),
          plainMoney(total),
        ];
      }),
    ];
  }

  async function exportRows(fmt) {
    if (exporting) return;
    setExporting(fmt);
    const tabParam = tab === "transactions" ? "transactions" : "stock";
    const params = new URLSearchParams();
    params.set("fmt", fmt);
    params.set("tab", tabParam);
    if (product) params.set("product_code", product);
    if (category) params.set("category", category);
    if (tab === "transactions") {
      const range = resolveDateRange(criteria, from, to);
      if (range.from) params.set("from", range.from);
      if (range.to) params.set("to", range.to);
    }
    try {
      let response;
      try {
        response = await fetch(`/api/data/exports/stock?${params.toString()}`, { cache: "no-store" });
      } catch {
        throw new Error("Could not reach the server.");
      }
      if (response.ok) {
        const blob = await response.blob();
        const disposition = response.headers.get("Content-Disposition") || "";
        const ext = fmt === "xlsx" ? "xlsx" : fmt;
        const filename =
          filenameFromDisposition(disposition) || `stock-${tabParam}-${todayIso()}.${ext}`;
        triggerDownload(blob, filename);
        return;
      }
      if (response.status === 404 || response.status === 405) {
        const csv = rowsToCsv(buildFallbackCsvRows());
        triggerDownload(
          new Blob([csv], { type: "text/csv;charset=utf-8" }),
          `stock-${tabParam}-${todayIso()}.csv`,
        );
        toast("Server export not available yet — downloaded CSV instead.");
        return;
      }
      const data = await response.json().catch(() => ({}));
      toast(data.detail || data.error || "Request failed", "bad");
    } catch (err) {
      toast(errorMessage(err, "Export failed."), "bad");
    } finally {
      setExporting("");
    }
  }

  const exportItems = [
    { label: "Excel", icon: "stockExcel", onClick: () => exportRows("xlsx"), disabled: Boolean(exporting) },
    { label: "PDF", icon: "stockPdf", onClick: () => exportRows("pdf"), disabled: Boolean(exporting) },
    { label: "CSV", icon: "stockCsv", onClick: () => exportRows("csv"), disabled: Boolean(exporting) },
  ];

  const summaryText =
    tab === "transactions"
      ? `${filteredMovements.length.toLocaleString("en-US")} transaction(s)`
      : type === "Item Stock"
        ? `${filteredBatches.length.toLocaleString("en-US")} batch(es)`
        : `${filteredStock.length.toLocaleString("en-US")} product(s)`;

  return (
    <div className="ws">
      <Ribbon>
        <RibbonButton icon="addStock" label="Add" onClick={() => setDialog("add")} title="Add stock" />
        <RibbonButton
          icon="adjustStock"
          label="Adjustment"
          onClick={() => setDialog("adjust")}
          title="Decrease stock"
        />
        <RibbonButton
          icon="refreshStock"
          label="Refresh"
          onClick={handleRefresh}
          busy={refreshing}
          title="Reload products, stock, batches and movements"
        />
        <RibbonDropdown
          label={exporting ? "Exporting…" : "Export"}
          icon="stockExcel"
          disabled={Boolean(exporting)}
          items={exportItems}
        />
        <RibbonSep />
        <RibbonButton
          icon="showStock"
          label="Show"
          onClick={handleShow}
          busy={showBusy}
          title="Reload and apply the current filters"
        />
        <RibbonSelect
          label="Product"
          value={product}
          onChange={setProduct}
          options={productOptions}
          width={200}
        />
        <RibbonSelect
          label="Category"
          value={category}
          onChange={setCategory}
          options={categoryOptions}
          width={140}
        />
        <RibbonSelect
          label="Type"
          value={type}
          onChange={setType}
          options={typeOptions}
          width={120}
        />
        <RibbonButton
          icon="clearStock"
          label="Clear"
          onClick={handleClear}
          busy={clearing}
          title="Reset filters"
        />
        {tab === "transactions" ? (
          <>
            <RibbonSep />
            <RibbonSelect
              label="Date"
              value={criteria}
              onChange={handleCriteriaChange}
              options={DATE_CRITERIA_BASE}
              width={150}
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
                label="To"
                value={to}
                onChange={setTo}
                disabled={!dateMode.secondEnabled}
              />
            ) : null}
          </>
        ) : null}
      </Ribbon>

      <div className="ws-body">
        <div className="ws-head">
          <div>
            <h1 className="ws-title">Stock</h1>
            <p className="ws-sub">
              {tab === "transactions"
                ? "Stock transactions recorded by the server and the shop PC, newest first."
                : type === "Item Stock"
                  ? "Item batches with shelf, expiry, purchase and selling prices."
                  : "On-hand quantity and value per product. Every change is sent to the shop PC."}
            </p>
          </div>
          <div className="ws-actions">
            <span className="muted">{summaryText}</span>
          </div>
        </div>

        {error ? (
          <div className="ws-banner err" role="alert">
            <span className="stk-banner-text">{error}</span>
            <button type="button" className="btnx sm" onClick={handleRetry} disabled={refreshing}>
              Retry
            </button>
          </div>
        ) : null}

        <div className="ws-tabs" role="tablist" aria-label="Stock views">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "stock"}
            className={`ws-tab ${tab === "stock" ? "active" : ""}`}
            onClick={() => setTab("stock")}
          >
            Products Stock
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "transactions"}
            className={`ws-tab ${tab === "transactions" ? "active" : ""}`}
            onClick={() => setTab("transactions")}
          >
            Stock Transaction
          </button>
        </div>

        {tab === "stock" && type === "Full Stock" ? (
          <div className="ws-tab-panel">
            <div className="ws-grid-wrap">
              <table className="ws-grid">
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>UOM</th>
                    <th>Category</th>
                    <th className="num">Quantity</th>
                    <th className="num">Unit Price</th>
                    <th className="num">Total Price</th>
                  </tr>
                </thead>
                <tbody>
                  {loading || stockLoading ? (
                    <tr>
                      <td colSpan={6}>
                        <div className="ws-empty">Loading stock…</div>
                      </td>
                    </tr>
                  ) : null}
                  {!loading && !stockLoading
                    ? filteredStock.map((row) => {
                        const info = productByCode.get(row.code);
                        const rowQty = Number(row.quantity) || 0;
                        const unit = Number(row.unit_price) || 0;
                        const total =
                          row.value !== undefined &&
                          row.value !== null &&
                          Number.isFinite(Number(row.value))
                            ? Number(row.value)
                            : rowQty * unit;
                        const tone = rowQty <= 0 ? "value-neg" : rowQty <= 5 ? "value-warn" : "";
                        return (
                          <tr
                            key={row.code || row.public_id}
                            className={`clickable ${selectedCode === row.code ? "selected" : ""}`}
                            onClick={() => setSelectedCode(row.code)}
                          >
                            <td>
                              <div>{clean(row.name) || clean(info?.name) || clean(row.code) || "-"}</div>
                              <span className="cell-sub code">{clean(row.code)}</span>
                            </td>
                            <td>{clean(row.uom) || clean(info?.uom) || "-"}</td>
                            <td>{stockCategory(row, productByCode)}</td>
                            <td className={`num stk-qty ${tone}`}>{qty(rowQty)}</td>
                            <td className="num">{money(unit)}</td>
                            <td className="num">{money(total)}</td>
                          </tr>
                        );
                      })
                    : null}
                  {!loading && !stockLoading && !error && !filteredStock.length ? (
                    <tr>
                      <td colSpan={6}>
                        <div className="ws-empty">No stock rows matched this filter.</div>
                      </td>
                    </tr>
                  ) : null}
                </tbody>
                {!loading && !stockLoading && filteredStock.length ? (
                  <tfoot>
                    <tr>
                      <td colSpan={3}>Totals · {filteredStock.length} product(s)</td>
                      <td className="num">{qty(stockTotals.quantity)}</td>
                      <td />
                      <td className="num">{money(stockTotals.value)}</td>
                    </tr>
                  </tfoot>
                ) : null}
              </table>
            </div>
            <div className="ws-foot">
              <div className="ws-foot-left">
                <span>
                  {filteredStock.length.toLocaleString("en-US")} of{" "}
                  {stockRows.length.toLocaleString("en-US")} product(s)
                </span>
              </div>
              <div className="ws-foot-right">
                <span>
                  Total value: <strong>{money(stockTotals.value)}</strong>
                </span>
              </div>
            </div>
          </div>
        ) : null}

        {tab === "stock" && type === "Item Stock" ? (
          <div className="ws-tab-panel">
            <div className="ws-grid-wrap">
              <table className="ws-grid">
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>Batch</th>
                    <th>Shelf No.</th>
                    <th>Expiry</th>
                    <th className="num">Cost Price</th>
                    <th className="num">Selling Price</th>
                    <th className="num">Quantity</th>
                    <th>Supplier</th>
                    <th>Invoice</th>
                  </tr>
                </thead>
                <tbody>
                  {loading || batchesLoading ? (
                    <tr>
                      <td colSpan={9}>
                        <div className="ws-empty">Loading item stock…</div>
                      </td>
                    </tr>
                  ) : null}
                  {!loading && !batchesLoading
                    ? filteredBatches.map((row, index) => {
                        const info = productByCode.get(row.product_code);
                        const rowQty = Number(row.quantity) || 0;
                        const tone = rowQty <= 0 ? "value-neg" : rowQty <= 5 ? "value-warn" : "";
                        return (
                          <tr
                            key={row.public_id || row.id || `${row.product_code}-${row.batch}-${index}`}
                            className={`clickable ${selectedCode === row.product_code ? "selected" : ""}`}
                            onClick={() => setSelectedCode(row.product_code)}
                          >
                            <td>
                              <div>{clean(info?.name) || clean(row.product_code) || "-"}</div>
                              <span className="cell-sub code">{clean(row.product_code)}</span>
                            </td>
                            <td>{clean(row.batch) || "-"}</td>
                            <td>{clean(row.shelf_no) || "-"}</td>
                            <td>{row.expiry ? shortDate(row.expiry) : "-"}</td>
                            <td className="num">{money(row.cost_price)}</td>
                            <td className="num">{money(row.selling_price)}</td>
                            <td className={`num stk-qty ${tone}`}>{qty(rowQty)}</td>
                            <td>{clean(row.supplier) || "-"}</td>
                            <td>{clean(row.invoice) || "-"}</td>
                          </tr>
                        );
                      })
                    : null}
                  {!loading && !batchesLoading && !error && !filteredBatches.length ? (
                    <tr>
                      <td colSpan={9}>
                        <div className="ws-empty">No item batches recorded.</div>
                      </td>
                    </tr>
                  ) : null}
                </tbody>
                {!loading && !batchesLoading && filteredBatches.length ? (
                  <tfoot>
                    <tr>
                      <td colSpan={4}>Totals · {filteredBatches.length} batch(es)</td>
                      <td className="num">{money(batchTotals.cost)}</td>
                      <td className="num">{money(batchTotals.selling)}</td>
                      <td className="num">{qty(batchTotals.quantity)}</td>
                      <td colSpan={2} />
                    </tr>
                  </tfoot>
                ) : null}
              </table>
            </div>
            <div className="ws-foot">
              <div className="ws-foot-left">
                <span>
                  {filteredBatches.length.toLocaleString("en-US")} of{" "}
                  {batches.length.toLocaleString("en-US")} batch(es)
                </span>
              </div>
              <div className="ws-foot-right">
                <span>
                  Cost value: <strong>{money(batchTotals.cost)}</strong> · Selling value:{" "}
                  <strong>{money(batchTotals.selling)}</strong>
                </span>
              </div>
            </div>
          </div>
        ) : null}

        {tab === "transactions" ? (
          <div className="ws-tab-panel">
            <div className="ws-grid-wrap">
              <table className="ws-grid">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Product</th>
                    <th>Category</th>
                    <th className="num">Quantity</th>
                    <th>UOM</th>
                    <th className="num">Unit Price</th>
                    <th>Type</th>
                    <th>Reference</th>
                    <th>Note</th>
                    <th>By</th>
                  </tr>
                </thead>
                <tbody>
                  {movementsLoading ? (
                    <tr>
                      <td colSpan={10}>
                        <div className="ws-empty">Loading stock movements…</div>
                      </td>
                    </tr>
                  ) : null}
                  {!movementsLoading
                    ? pagedMovements.map((row) => {
                        const info = productByCode.get(row.product_code);
                        const delta = Number(row.quantity_delta) || 0;
                        const deltaTone = delta > 0 ? "value-pos" : delta < 0 ? "value-neg" : "";
                        return (
                          <tr key={row.id ?? row.public_id ?? `${row.product_code}-${row.occurred_at}-${delta}`}>
                            <td className="muted nowrap">{dateTime(row.occurred_at)}</td>
                            <td>
                              <div>{clean(info?.name) || clean(row.product_code) || "-"}</div>
                              <span className="cell-sub code">{clean(row.product_code)}</span>
                            </td>
                            <td>{categoryForCode(row.product_code, productByCode)}</td>
                            <td className={`num stk-qty ${deltaTone}`}>
                              {delta > 0 ? `+${qty(delta)}` : qty(delta)}
                            </td>
                            <td>{clean(info?.uom) || "-"}</td>
                            <td className="num">{money(row.unit_price)}</td>
                            <td>{String(row.kind || "").replace(/_/g, " ") || "-"}</td>
                            <td>{clean(row.reference) || "-"}</td>
                            <td className="stk-note" title={clean(row.note) || undefined}>
                              {clean(row.note) || "-"}
                            </td>
                            <td>{clean(row.by_user) || "-"}</td>
                          </tr>
                        );
                      })
                    : null}
                  {!movementsLoading && !error && !pagedMovements.length ? (
                    <tr>
                      <td colSpan={10}>
                        <div className="ws-empty">No stock movements matched.</div>
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
            <div className="ws-foot">
              <div className="ws-foot-left">
                <span>
                  Page {safePage} of {transactionPages} ·{" "}
                  {filteredMovements.length.toLocaleString("en-US")} transaction(s)
                </span>
              </div>
              <div className="ws-foot-right ws-pager">
                <button
                  type="button"
                  className="btnx sm"
                  disabled={safePage <= 1 || movementsLoading}
                  onClick={() => setPage(safePage - 1)}
                >
                  <ChromeIcon name="chevronLeft" size={13} /> Prev
                </button>
                <button
                  type="button"
                  className="btnx sm"
                  disabled={safePage >= transactionPages || movementsLoading}
                  onClick={() => setPage(safePage + 1)}
                >
                  Next <ChromeIcon name="chevronRight" size={13} />
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </div>

      {dialog === "add" ? (
        <AddStockDialog
          open
          products={products}
          defaultCode={selectedCode || product || ""}
          onClose={() => setDialog(null)}
          onSaved={handleAddSaved}
        />
      ) : null}
      {dialog === "adjust" ? (
        <AdjustStockDialog
          open
          products={products}
          stockRows={stockRows}
          defaultCode={selectedCode || product || ""}
          onClose={() => setDialog(null)}
          onSaved={handleAdjustSaved}
        />
      ) : null}
    </div>
  );
}
