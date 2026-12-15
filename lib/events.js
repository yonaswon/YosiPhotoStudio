/** Human labels for AdminEvent types (used by the bell, toasts and Latest changes). */
const labels = {
  "sale.updated": "Sale updated",
  "sale.completed": "Sale completed",
  "transfer.created": "Transfer submitted",
  "transfer.updated": "Transfer updated",
  "cash.created": "Admin cash added",
  "proof.updated": "PayProof updated",
  "settings.updated": "Settings updated",
  "change.created": "Change queued for studio",
  "change.delivered": "Studio fetched changes",
  "change.updated": "Studio change status updated",
  "sync.requested": "Sync requested",
  "sync.completed": "Studio sync completed",
  "station.status": "Studio status changed",
  "photo.uploaded": "Photo uploaded",
  "product.updated": "Product updated",
  "user.updated": "User updated",
};

export function eventLabel(type) {
  return labels[type] || String(type || "Event").replace(/[._]/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

export function eventDetail(type, data) {
  const d = data || {};
  if (type === "change.created" || type === "change.updated") {
    const entity = d.entity || d.changes?.[0]?.entity || "";
    const item = d.item || d.entity_key || d.changes?.[0]?.entity_key || "";
    const id = d.change_id || d.changes?.[0]?.change_id || "";
    return [entity, item, id ? `#${id}` : ""].filter(Boolean).join(" ");
  }
  if (type === "transfer.created" || type === "transfer.updated") {
    return [d.id ? `#${d.id}` : "", d.amount ? `${Number(d.amount).toLocaleString("en-US", { minimumFractionDigits: 2 })} ETB` : "", d.status || ""].filter(Boolean).join(" · ");
  }
  if (type === "cash.created") {
    return [d.amount ? `${Number(d.amount).toLocaleString("en-US", { minimumFractionDigits: 2 })} ETB` : "", d.note || ""].filter(Boolean).join(" · ");
  }
  if (type === "station.status" || type === "sync.completed" || type === "sync.requested") {
    return [d.station_id || d.station || "", d.online === true ? "online" : d.online === false ? "offline" : "", d.records ? `${d.records} record(s)` : ""].filter(Boolean).join(" · ");
  }
  if (type === "settings.updated") return d.by ? `by ${d.by}` : "";
  return "";
}
