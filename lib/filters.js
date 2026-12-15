/** Date criteria options and helpers shared by Sales, Stock and Sales Report. */

export const DATE_CRITERIA_BASE = [
  "Daily",
  "Weekly",
  "Monthly",
  "Annualy",
  "At the date of",
  "Date Range",
  "Show All",
];

// Sales Report in the desktop app has no "Annually" entry.
export const DATE_CRITERIA_REPORT = [
  "Daily",
  "Weekly",
  "Monthly",
  "At the date of",
  "Date Range",
  "Show all",
];

export function isoDate(date) {
  const d = date instanceof Date ? date : new Date(date);
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function parseIso(value) {
  if (!value) return null;
  const [y, m, d] = String(value).split("-").map(Number);
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d);
}

export function todayIso() {
  return isoDate(new Date());
}

/**
 * Resolve a desktop Date Criteria selection to an inclusive {from, to} range.
 * `from` / `to` are the values typed into the ribbon date fields (YYYY-MM-DD).
 */
export function resolveDateRange(criteria, from, to) {
  const now = new Date();
  const today = isoDate(now);
  switch (criteria) {
    case "Daily":
      return { from: today, to: today };
    case "Weekly": {
      const start = new Date(now);
      start.setDate(now.getDate() - ((now.getDay() + 6) % 7));
      return { from: isoDate(start), to: today };
    }
    case "Monthly": {
      const start = new Date(now.getFullYear(), now.getMonth(), 1);
      return { from: isoDate(start), to: today };
    }
    case "Annually":
    case "Annualy": {
      const start = new Date(now.getFullYear(), 0, 1);
      return { from: isoDate(start), to: today };
    }
    case "At the date of":
      return { from: from || today, to: from || today };
    case "Date Range":
      return { from: from || today, to: to || from || today };
    case "Show All":
    case "Show all":
    default:
      return { from: "", to: "" };
  }
}

/** Which date fields are visible/editable for a criteria (mirrors desktop). */
export function dateFieldMode(criteria) {
  switch (criteria) {
    case "At the date of":
      return { firstLabel: "At the date of", firstEnabled: true, showFirst: true, showSecond: false };
    case "Date Range":
      return { firstLabel: "From", firstEnabled: true, showFirst: true, showSecond: true, secondEnabled: true };
    case "Daily":
      return { firstLabel: "At the date of", firstEnabled: false, showFirst: true, showSecond: false };
    case "Weekly":
    case "Monthly":
    case "Annually":
    case "Annualy":
      return { firstLabel: "From", firstEnabled: false, showFirst: true, showSecond: true, secondEnabled: false, secondLabel: "To" };
    case "Show All":
    case "Show all":
      return { firstLabel: "From", firstEnabled: false, showFirst: false, showSecond: false };
    default:
      return { firstLabel: "From", firstEnabled: true, showFirst: true, showSecond: false };
  }
}

export function criteriaDefaults(criteria) {
  const { from, to } = resolveDateRange(criteria, "", "");
  return { from, to };
}

export const SALES_PAYMENT_OPTIONS = ["All", "Cash", "Bank", "Cash + Bank", "Recorded", "Unpaid"];
export const SALES_VIEW_OPTIONS = ["Sales", "All collectables"];
export const PRODUCT_TYPE_OPTIONS = ["All", "Service", "Non Service"];
export const PRODUCT_COST_OPTIONS = ["All costs", "Automatic", "Preferential", "Has costs", "No costs"];
export const STOCK_TYPE_OPTIONS = ["Full Stock", "Item Stock"];

/** Append query params, skipping empty values. */
export function buildQuery(params) {
  const query = new URLSearchParams();
  Object.entries(params || {}).forEach(([key, value]) => {
    if (value === undefined || value === null || value === "" || value === false) return;
    query.set(key, String(value));
  });
  const text = query.toString();
  return text ? `?${text}` : "";
}

export const CASH_KIND_LABELS = {
  sale_cash: "Sale (cash)",
  delivery_cash: "Delivery (cash)",
  admin_cash: "Cash from admin",
  cost: "Product cost",
  lunch: "Lunch cost",
  bonus: "Cameraman bonus",
  transfer_out: "Transfer to admin",
  transfer_reversal: "Rejected transfer returned",
};

export function cashKindLabel(kind) {
  return CASH_KIND_LABELS[kind] || kind || "";
}

export function formatNumber(value, digits = 2) {
  const n = Number(value || 0);
  return n.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}
