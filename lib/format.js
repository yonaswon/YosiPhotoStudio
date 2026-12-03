import { API_URL } from "./config";

/** PayProof images are absolute; local receipts are relative to the API host. */
export function assetUrl(value) {
  if (!value) return "";
  return /^https?:\/\//i.test(value) ? value : `${API_URL}${value}`;
}

export function money(value) {
  const number = Number(value || 0);
  return number.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function qty(value) {
  const number = Number(value || 0);
  return number.toLocaleString("en-US", { maximumFractionDigits: 3 });
}

export function shortDate(value) {
  if (!value) return "-";
  const date = new Date(value);
  return date.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

export function dateTime(value) {
  if (!value) return "-";
  const date = new Date(value);
  return date.toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function timeOnly(value) {
  if (!value) return "-";
  return new Date(value).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}

export function windowStart(value) {
  if (!value) return "beginning";
  return new Date(value).getFullYear() < 2001 ? "beginning" : dateTime(value);
}

export function relativeTime(value) {
  if (!value) return "never";
  const diff = Date.now() - new Date(value).getTime();
  const minutes = Math.round(diff / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  return `${Math.round(hours / 24)} d ago`;
}

/** Removes control characters and replacement glyphs so odd legacy data never shows raw. */
export function clean(value) {
  if (value === null || value === undefined) return "";
  return String(value)
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/\uFFFD/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function statusLabel(status) {
  return String(status || "unknown").replace(/_/g, " ");
}

export function isoDate(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function rangeLabel(from, to) {
  if (!from) return "Today";
  if (!to || from === to) return shortDate(from);
  return `${shortDate(from)} - ${shortDate(to)}`;
}
