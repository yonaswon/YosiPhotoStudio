"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import {
  Ribbon,
  RibbonButton,
  RibbonDate,
  RibbonDropdown,
  RibbonInput,
  RibbonSelect,
  RibbonSep,
  RibbonSpacer,
} from "../Ribbon";
import { clean, money, qty, shortDate } from "../../lib/format";
import {
  buildQuery,
  criteriaDefaults,
  dateFieldMode,
  DATE_CRITERIA_REPORT,
  resolveDateRange,
} from "../../lib/filters";
import { toast } from "../../lib/toast";
import "../../app/ws-sales-report.css";

const RANGE_ERROR =
  "Please enter a valid date range. An end date should not be less than the starting date.";
const PRODUCT_FALLBACK_MESSAGE =
  "Product-level report needs the updated server. General Sales and exports still work.";
const EMPTY_MESSAGE = "No records matched. Change the filters and press Show.";

/* ---------------------------------------------------------------- helpers */

function isEmpty(value) {
  return value === null || value === undefined || value === "";
}

function toNumber(value, fallback = 0) {
  if (isEmpty(value)) return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function countOf(value, fallback) {
  if (isEmpty(value)) return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function sumBy(rows, key) {
  return rows.reduce((total, row) => total + toNumber(row?.[key], 0), 0);
}

/** Format a resolved ISO range like the report line: "15 Dec 2026" or "01 Dec 2026 - 15 Dec 2026". */
function rangeText(from, to) {
  if (!from && !to) return "All dates";
  if (from && to && from !== to) return `${shortDate(from)} - ${shortDate(to)}`;
  return shortDate(from || to);
}

async function readJson(response) {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

function detailFrom(data) {
  if (!data) return "";
  if (typeof data === "string") return data;
  if (typeof data.detail === "string") return data.detail;
  if (typeof data.error === "string") return data.error;
  if (typeof data.message === "string") return data.message;
  return "";
}

async function readErrorDetail(response) {
  const data = await readJson(response);
  return detailFrom(data);
}

function filenameFromDisposition(header) {
  if (!header) return "";
  const encoded = /filename\*\s*=\s*(?:UTF-8''|utf-8'')([^;]+)/i.exec(header);
  if (encoded && encoded[1]) {
    try {
      return decodeURIComponent(encoded[1].trim().replace(/^"|"$/g, ""));
    } catch {
      /* fall through to the plain filename */
    }
  }
  const match = /filename\s*=\s*"([^"]+)"/i.exec(header) || /filename\s*=\s*([^;]+)/i.exec(header);
  if (!match || !match[1]) return "";
  return match[1].trim().replace(/^"|"$/g, "");
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename || "sales-report";
  anchor.rel = "noopener";
  anchor.style.display = "none";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function normalizeReport(data) {
  const general = data?.general || {};
  const product = data?.product || {};
  const generalRows = Array.isArray(general.results) ? general.results : [];
  const productRows = Array.isArray(product.results) ? product.results : [];
  return {
    fallback: false,
    general: {
      results: generalRows,
      count: countOf(general.count, generalRows.length),
      totals: {
        amount: toNumber(general.totals?.amount, sumBy(generalRows, "amount")),
        quantity: toNumber(general.totals?.quantity, sumBy(generalRows, "quantity")),
      },
    },
    product: {
      results: productRows,
      count: countOf(product.count, productRows.length),
      totals: {
        quantity: toNumber(product.totals?.quantity, sumBy(productRows, "quantity")),
        amount: toNumber(product.totals?.amount, sumBy(productRows, "amount")),
      },
    },
  };
}

/**
 * Older servers have no /reports/sales endpoint. Build the general ledger rows
 * from the existing /sales list so the screen (and general exports) still work.
 */
async function fetchFallbackReport(filters) {
  const query = buildQuery({
    from: filters.from,
    to: filters.to,
    q: filters.invoice,
    page_size: 100,
  });
  const response = await fetch(`/api/data/sales${query}`, { cache: "no-store" });
  const data = await readJson(response);
  if (!response.ok) {
    throw new Error(detailFrom(data) || `Could not load sales (HTTP ${response.status}).`);
  }
  const rawRows = Array.isArray(data?.results) ? data.results : [];
  let rows = rawRows.map((row) => ({
    voucher: row?.code ?? "",
    voucher_public_id: row?.public_id ?? "",
    customer: row?.consignee ?? "",
    date: row?.issued_at ?? "",
    amount: row?.grand_total ?? 0,
    is_credit: Boolean(row?.has_credit),
    unit: "",
    quantity: "",
    unit_price: "",
    tin_no: "",
    address: "",
    remark: row?.remark ?? "",
    product: "",
    category: "",
  }));

  const customerNeedle = String(filters.customer || "").trim().toLowerCase();
  if (customerNeedle) {
    rows = rows.filter((row) => String(row.customer || "").toLowerCase().includes(customerNeedle));
  }
  const remarkNeedle = String(filters.remark || "").trim().toLowerCase();
  if (remarkNeedle) {
    rows = rows.filter((row) => String(row.remark || "").toLowerCase().includes(remarkNeedle));
  }

  const amount = rows.reduce((total, row) => total + toNumber(row.amount, 0), 0);
  return {
    fallback: true,
    general: {
      results: rows,
      count: rows.length,
      totals: { amount, quantity: 0 },
    },
    product: {
      results: [],
      count: 0,
      totals: { quantity: 0, amount: 0 },
    },
  };
}

async function fetchReportData(filters) {
  const query = buildQuery({
    from: filters.from,
    to: filters.to,
    customer: filters.customer,
    category: filters.category,
    product: filters.product,
    invoice: filters.invoice,
    remark: filters.remark,
  });
  const response = await fetch(`/api/data/reports/sales${query}`, { cache: "no-store" });
  const data = await readJson(response);
  if (response.ok && data && data.general) {
    return normalizeReport(data);
  }

  const detail = detailFrom(data);
  const lowerDetail = detail.toLowerCase();
  const noGeneral = !(data && data.general);
  const authFailure = response.status === 401 || response.status === 403;
  const shouldFallback =
    !authFailure &&
    (response.status === 404 ||
      response.status === 405 ||
      (response.status === 400 && lowerDetail.includes("unknown")) ||
      noGeneral);

  if (shouldFallback) {
    return fetchFallbackReport(filters);
  }
  throw new Error(detail || `Could not load the sales report (HTTP ${response.status}).`);
}

/* ---------------------------------------------------------------- cells */

function QuantityCell({ value }) {
  if (isEmpty(value)) {
    return (
      <td className="num">
        <span className="muted">-</span>
      </td>
    );
  }
  return <td className="num">{qty(value)}</td>;
}

function UnitPriceCell({ value }) {
  if (isEmpty(value)) {
    return (
      <td className="num">
        <span className="muted">-</span>
      </td>
    );
  }
  return <td className="num">{money(value)}</td>;
}

function TextCell({ value }) {
  const text = clean(value);
  return <td>{text || <span className="muted">-</span>}</td>;
}

function CreditCell({ checked }) {
  return (
    <td>
      <span
        className={`checkbox-cell${checked ? " checked" : ""}`}
        role="img"
        aria-label={checked ? "Credit sale" : "Not a credit sale"}
        title={checked ? "Credit" : "Not credit"}
      />
    </td>
  );
}

function VoucherCell({ row }) {
  const label = clean(row.voucher);
  if (row.voucher_public_id) {
    return (
      <td className="code">
        <Link
          className="linkx"
          href={`/sales?invoice=${encodeURIComponent(String(row.voucher_public_id))}`}
        >
          {label || "View"}
        </Link>
      </td>
    );
  }
  return <td className="code">{label || <span className="muted">-</span>}</td>;
}

/* ---------------------------------------------------------------- screen */

export default function SalesReportWorkspace() {
  const [tab, setTab] = useState("general");

  const [criteria, setCriteria] = useState("Daily");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [customer, setCustomer] = useState("");
  const [category, setCategory] = useState("");
  const [product, setProduct] = useState("");
  const [invoice, setInvoice] = useState("");
  const [remark, setRemark] = useState("");

  const [products, setProducts] = useState([]);

  const [applied, setApplied] = useState(null);
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [formError, setFormError] = useState("");
  const [exporting, setExporting] = useState("");

  const requestRef = useRef(0);

  const runReport = useCallback(async (snapshot) => {
    requestRef.current += 1;
    const requestId = requestRef.current;
    setLoading(true);
    setError("");
    setFormError("");
    setApplied(snapshot);
    try {
      const result = await fetchReportData(snapshot);
      if (requestRef.current !== requestId) return;
      setReport(result);
    } catch (err) {
      if (requestRef.current !== requestId) return;
      setReport(null);
      const message = err instanceof Error ? err.message : "";
      setError(
        message && !/failed to fetch|networkerror|load failed/i.test(message)
          ? message
          : "Could not reach the server. Check the connection and try again.",
      );
    } finally {
      if (requestRef.current === requestId) setLoading(false);
    }
  }, []);

  // Category / Product dropdown sources.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const response = await fetch("/api/data/products?all=1", { cache: "no-store" });
        if (!response.ok) return;
        const data = await readJson(response);
        const list = Array.isArray(data?.results) ? data.results : [];
        if (!cancelled) setProducts(list);
      } catch {
        /* keep the "All" options when products cannot be loaded */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Initial report: Daily (today) so the screen is never empty on open.
  useEffect(() => {
    const defaults = criteriaDefaults("Daily");
    setFrom(defaults.from || "");
    setTo(defaults.to || "");
    runReport({
      criteria: "Daily",
      from: defaults.from || "",
      to: defaults.to || "",
      customer: "",
      category: "",
      product: "",
      invoice: "",
      remark: "",
    });
  }, [runReport]);

  const categoryOptions = useMemo(() => {
    const unique = new Set();
    for (const item of products) {
      const value = String(item?.category ?? "").trim();
      if (value) unique.add(value);
    }
    const sorted = [...unique].sort((a, b) => clean(a).localeCompare(clean(b)));
    return [
      { value: "", label: "All categories" },
      ...sorted.map((value) => ({ value, label: clean(value) || value })),
    ];
  }, [products]);

  const productOptions = useMemo(
    () => [
      { value: "", label: "All products" },
      ...products
        .filter((item) => item && !isEmpty(item.code))
        .map((item) => {
          const code = String(item.code);
          return { value: code, label: `${clean(item.name) || code} (${code})` };
        }),
    ],
    [products],
  );

  function snapshotFromRibbon() {
    const resolved = resolveDateRange(criteria, from, to);
    const resolvedFrom = resolved.from || "";
    const resolvedTo = resolved.to || "";
    if (criteria === "Date Range" && resolvedFrom && resolvedTo && resolvedTo < resolvedFrom) {
      return { error: RANGE_ERROR };
    }
    return {
      snapshot: {
        criteria,
        from: resolvedFrom,
        to: resolvedTo,
        customer: customer.trim(),
        category,
        product,
        invoice: invoice.trim(),
        remark: remark.trim(),
      },
    };
  }

  function handleCriteriaChange(next) {
    setCriteria(next);
    const defaults = criteriaDefaults(next);
    setFrom(defaults.from || "");
    setTo(defaults.to || "");
    setFormError("");
  }

  function showReport() {
    const result = snapshotFromRibbon();
    if (result.error) {
      setFormError(result.error);
      return;
    }
    runReport(result.snapshot);
  }

  function refreshReport() {
    if (!applied) return;
    runReport(applied);
  }

  function retryReport() {
    if (applied) {
      runReport(applied);
      return;
    }
    showReport();
  }

  function clearReport() {
    requestRef.current += 1;
    const defaults = criteriaDefaults("Daily");
    setCriteria("Daily");
    setFrom(defaults.from || "");
    setTo(defaults.to || "");
    setCustomer("");
    setCategory("");
    setProduct("");
    setInvoice("");
    setRemark("");
    setReport(null);
    setApplied(null);
    setLoading(false);
    setError("");
    setFormError("");
  }

  async function exportReport(fmt) {
    if (exporting) return;
    let filters = applied;
    if (!filters) {
      const result = snapshotFromRibbon();
      if (result.error) {
        setFormError(result.error);
        return;
      }
      filters = result.snapshot;
    }

    const ext = fmt === "xlsx" ? "xlsx" : fmt === "pdf" ? "pdf" : "csv";
    const exportTab = tab;
    const fromPart = filters.from || "all";
    const toPart = filters.to || "all";
    setExporting(fmt);

    try {
      const exportQuery = buildQuery({
        fmt,
        tab: exportTab,
        from: filters.from,
        to: filters.to,
        customer: filters.customer,
        category: filters.category,
        product: filters.product,
        invoice: filters.invoice,
        remark: filters.remark,
      });
      const response = await fetch(`/api/data/exports/sales-report${exportQuery}`, {
        cache: "no-store",
      });
      if (response.ok) {
        const blob = await response.blob();
        const filename =
          filenameFromDisposition(response.headers.get("content-disposition")) ||
          `sales-report-${exportTab}-${fromPart}-to-${toPart}.${ext}`;
        downloadBlob(blob, filename);
        toast("Report downloaded.", "ok");
        return;
      }

      if ((response.status === 404 || response.status === 405) && exportTab === "general") {
        const fallbackQuery = buildQuery({
          fmt,
          from: filters.from,
          to: filters.to,
          q: filters.invoice,
        });
        const fallbackResponse = await fetch(`/api/data/exports/sales${fallbackQuery}`, {
          cache: "no-store",
        });
        if (fallbackResponse.ok) {
          const blob = await fallbackResponse.blob();
          const filename =
            filenameFromDisposition(fallbackResponse.headers.get("content-disposition")) ||
            `sales-${fromPart}-to-${toPart}.${ext}`;
          downloadBlob(blob, filename);
          toast("Report downloaded.", "ok");
          return;
        }
        const fallbackDetail = await readErrorDetail(fallbackResponse);
        toast(fallbackDetail || `Export failed (HTTP ${fallbackResponse.status}).`, "bad");
        return;
      }

      const detail = await readErrorDetail(response);
      toast(detail || `Export failed (HTTP ${response.status}).`, "bad");
    } catch {
      toast("Could not reach the server to export the report.", "bad");
    } finally {
      setExporting("");
    }
  }

  const mode = dateFieldMode(criteria);
  const isProductTab = tab === "product";
  const active = isProductTab ? report?.product : report?.general;
  const rows = active?.results || [];
  const count = active?.count ?? rows.length;
  const totalQuantity = toNumber(active?.totals?.quantity, 0);
  const totalAmount = toNumber(active?.totals?.amount, 0);
  const fallbackProduct = Boolean(report?.fallback) && isProductTab;

  let emptyMessage = "";
  if (loading) emptyMessage = "Loading report…";
  else if (error) emptyMessage = "The report could not be loaded.";
  else if (!report) emptyMessage = "Press Show to load the report.";
  else if (fallbackProduct) emptyMessage = PRODUCT_FALLBACK_MESSAGE;
  else if (!rows.length) emptyMessage = EMPTY_MESSAGE;

  const showMeta = Boolean(report) && !loading && !error && !fallbackProduct;
  const appliedFrom = applied?.from || "";
  const appliedTo = applied?.to || "";
  const exportBusy = Boolean(exporting);
  const columnCount = isProductTab ? 10 : 11;

  const exportItems = [
    { label: "Excel", icon: "srExcel", onClick: () => exportReport("xlsx"), disabled: exportBusy },
    { label: "PDF", icon: "srPdf", onClick: () => exportReport("pdf"), disabled: exportBusy },
    { label: "CSV", icon: "srCsv", onClick: () => exportReport("csv"), disabled: exportBusy },
  ];

  return (
    <div className="ws ws-sales-report">
      <Ribbon>
        <RibbonButton
          icon="showSales"
          label="Show"
          onClick={showReport}
          busy={loading}
          title="Show the report for the current filters"
        />
        <RibbonSep />
        <RibbonSelect
          label="Date Criteria"
          value={criteria}
          onChange={handleCriteriaChange}
          options={DATE_CRITERIA_REPORT}
          width={112}
          title="Date criteria"
        />
        {mode.showFirst ? (
          <RibbonDate
            label={mode.firstLabel}
            value={from}
            onChange={setFrom}
            disabled={!mode.firstEnabled}
            title={mode.firstLabel}
          />
        ) : null}
        {mode.showSecond ? (
          <RibbonDate
            label="To"
            value={to}
            onChange={setTo}
            disabled={!mode.secondEnabled}
            title="To"
          />
        ) : null}
        <RibbonInput
          label="Customer"
          value={customer}
          onChange={setCustomer}
          width={130}
          onEnter={showReport}
        />
        <RibbonInput
          label="Invoice"
          value={invoice}
          onChange={setInvoice}
          width={110}
          onEnter={showReport}
        />
        <RibbonInput
          label="Remark"
          value={remark}
          onChange={setRemark}
          width={130}
          onEnter={showReport}
        />
        <RibbonSelect
          label="Category"
          value={category}
          onChange={setCategory}
          options={categoryOptions}
          width={140}
          title="Category"
        />
        <RibbonSelect
          label="Product"
          value={product}
          onChange={setProduct}
          options={productOptions}
          width={190}
          title="Product"
        />
        <RibbonButton
          icon="clearReport"
          label="Clear"
          onClick={clearReport}
          title="Clear filters and results"
        />
        <RibbonButton
          icon="refreshSales"
          label="Refresh"
          onClick={refreshReport}
          disabled={!applied}
          busy={loading && Boolean(applied)}
          title="Refresh the current report"
        />
        <RibbonSpacer />
        <RibbonDropdown
          label={exportBusy ? "Exporting…" : "Export"}
          icon="srExcel"
          items={exportItems}
          disabled={exportBusy}
          title="Export the current report"
          menuAlign="right"
        />
      </Ribbon>

      <div className="ws-body">
        <div className="ws-head">
          <div>
            <h1 className="ws-title">Sales Report</h1>
            <p className="ws-sub">
              General sales and product-level sales for the selected dates. Set the ribbon filters and
              press Show.
            </p>
          </div>
        </div>

        <div className="ws-tabs" role="tablist" aria-label="Sales report tabs">
          <button
            type="button"
            role="tab"
            id="sr-tab-general"
            aria-selected={!isProductTab}
            aria-controls="sr-panel"
            className={`ws-tab${!isProductTab ? " active" : ""}`}
            onClick={() => setTab("general")}
          >
            General Sales
          </button>
          <button
            type="button"
            role="tab"
            id="sr-tab-product"
            aria-selected={isProductTab}
            aria-controls="sr-panel"
            className={`ws-tab${isProductTab ? " active" : ""}`}
            onClick={() => setTab("product")}
          >
            Product Sales
          </button>
        </div>

        {formError ? (
          <div className="ws-banner err" role="alert">
            {formError}
          </div>
        ) : null}

        {error ? (
          <div className="ws-banner err sr-banner" role="alert">
            <span className="sr-banner-text">{error}</span>
            <button type="button" className="btnx sm ghost" onClick={retryReport} disabled={loading}>
              Retry
            </button>
          </div>
        ) : null}

        {showMeta ? (
          <p className="ws-sub sr-meta">
            Records: {count.toLocaleString("en-US")} · {rangeText(appliedFrom, appliedTo)}
          </p>
        ) : null}

        <div
          className="ws-tab-panel"
          id="sr-panel"
          role="tabpanel"
          aria-labelledby={isProductTab ? "sr-tab-product" : "sr-tab-general"}
        >
          <div className="ws-grid-wrap" aria-busy={loading}>
            {isProductTab ? (
              <table className="ws-grid" aria-label="Product Sales">
                <thead>
                  <tr>
                    <th>Category</th>
                    <th>Product</th>
                    <th>Date</th>
                    <th className="num">Quantity</th>
                    <th>Is Credit</th>
                    <th>Unit</th>
                    <th className="num">Quantity</th>
                    <th className="num">Unit Price</th>
                    <th>Tin No.</th>
                    <th>Address</th>
                  </tr>
                </thead>
                <tbody>
                  {emptyMessage ? (
                    <tr>
                      <td colSpan={columnCount}>
                        <div className="ws-empty">{emptyMessage}</div>
                      </td>
                    </tr>
                  ) : (
                    rows.map((row, index) => (
                      <tr key={`product-${row.product_code || row.product || "row"}-${index}`}>
                        <TextCell value={row.category} />
                        <TextCell value={row.product} />
                        <td className="muted">{shortDate(row.date)}</td>
                        <QuantityCell value={row.quantity} />
                        <CreditCell checked={Boolean(row.is_credit)} />
                        <TextCell value={row.unit} />
                        <QuantityCell value={row.quantity} />
                        <UnitPriceCell value={row.unit_price} />
                        <TextCell value={row.tin_no} />
                        <TextCell value={row.address} />
                      </tr>
                    ))
                  )}
                </tbody>
                {!emptyMessage && rows.length ? (
                  <tfoot>
                    <tr>
                      <td colSpan={3}>Totals · {count.toLocaleString("en-US")} record(s)</td>
                      <td className="num">{qty(totalQuantity)}</td>
                      <td />
                      <td />
                      <td className="num">{qty(totalQuantity)}</td>
                      <td className="num" title="Total amount">
                        {money(totalAmount)}
                      </td>
                      <td colSpan={2} />
                    </tr>
                  </tfoot>
                ) : null}
              </table>
            ) : (
              <table className="ws-grid" aria-label="General Sales">
                <thead>
                  <tr>
                    <th>Voucher</th>
                    <th>Customer</th>
                    <th>Date</th>
                    <th className="num">Amount</th>
                    <th>Is Credit</th>
                    <th>Unit</th>
                    <th className="num">Quantity</th>
                    <th className="num">Unit Price</th>
                    <th>Tin No.</th>
                    <th>Address</th>
                    <th>Remark</th>
                  </tr>
                </thead>
                <tbody>
                  {emptyMessage ? (
                    <tr>
                      <td colSpan={columnCount}>
                        <div className="ws-empty">{emptyMessage}</div>
                      </td>
                    </tr>
                  ) : (
                    rows.map((row, index) => (
                      <tr key={`general-${row.voucher || "row"}-${index}`}>
                        <VoucherCell row={row} />
                        <TextCell value={row.customer} />
                        <td className="muted">{shortDate(row.date)}</td>
                        <td className="num">{money(row.amount)}</td>
                        <CreditCell checked={Boolean(row.is_credit)} />
                        <TextCell value={row.unit} />
                        <QuantityCell value={row.quantity} />
                        <UnitPriceCell value={row.unit_price} />
                        <TextCell value={row.tin_no} />
                        <TextCell value={row.address} />
                        <TextCell value={row.remark} />
                      </tr>
                    ))
                  )}
                </tbody>
                {!emptyMessage && rows.length ? (
                  <tfoot>
                    <tr>
                      <td colSpan={3}>Totals · {count.toLocaleString("en-US")} record(s)</td>
                      <td className="num">{money(totalAmount)}</td>
                      <td />
                      <td />
                      <td className="num">{qty(totalQuantity)}</td>
                      <td colSpan={4} />
                    </tr>
                  </tfoot>
                ) : null}
              </table>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
