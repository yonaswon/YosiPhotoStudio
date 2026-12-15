"use client";

import { useEffect, useRef, useState } from "react";

import ChromeIcon from "./ChromeIcon";

let nextId = 1;

function liveText(payload) {
  const type = String(payload?.type || "");
  const data = payload?.data || {};
  if (type === "change.created") {
    const ids = Array.isArray(data.changes)
      ? data.changes.map((c) => `#${c.change_id}`).join(", ")
      : data.change_id
        ? `#${data.change_id}`
        : "";
    return `Server accepted ${ids} — ${data.entity || "change"} ${data.item || data.entity_key || ""} is waiting for the studio`;
  }
  if (type === "change.delivered") return `Studio fetched ${data.count || 1} change(s) — applying`;
  if (type === "change.updated") {
    const failed = Array.isArray(data.changes)
      ? data.changes.filter((c) => c.status === "failed" || c.status === "conflict")
      : [];
    if (failed.length) return `Studio failed change: ${failed[0].error || "see Latest changes"}`;
    return "Studio applied the change — saved on the shop PC";
  }
  if (type === "sync.completed") return `Studio upload completed: ${data.records || 0} record(s)`;
  if (type === "station.status") return null;
  if (type === "transfer.created") return `New cash transfer from ${data.submitted_by || "employee"} — ${Number(data.amount || 0).toLocaleString("en-US", { minimumFractionDigits: 2 })} ETB`;
  if (type === "cash.created") return "Admin cash added — sent to the studio";
  if (type === "sale.updated") return "Sale updated";
  return null;
}

/** Renders toast messages from `toast()` and short live sync notifications. */
export default function Toaster() {
  const [items, setItems] = useState([]);
  const timers = useRef(new Map());

  useEffect(() => {
    function push(text, tone = "info", timeout = 4200) {
      if (!text) return;
      const id = nextId++;
      setItems((current) => {
        if (current.some((row) => row.text === text)) return current;
        return [...current.slice(-3), { id, text, tone }];
      });
      const timer = setTimeout(() => {
        setItems((current) => current.filter((row) => row.id !== id));
        timers.current.delete(id);
      }, timeout);
      timers.current.set(id, timer);
    }

    function onToast(event) {
      const detail = event.detail || {};
      push(detail.text, detail.tone || "info", detail.timeout || 4200);
    }

    function onLive(event) {
      const payload = event.detail || {};
      const type = String(payload.type || "");
      if (!type.startsWith("change.") && !type.startsWith("sync.") && type !== "transfer.created") return;
      const text = liveText(payload);
      if (!text) return;
      const bad = type === "change.updated" && /failed/i.test(text);
      push(text, bad ? "bad" : "info", 5000);
    }

    const map = timers.current;
    window.addEventListener("yosi:toast", onToast);
    window.addEventListener("yosi:live", onLive);
    return () => {
      window.removeEventListener("yosi:toast", onToast);
      window.removeEventListener("yosi:live", onLive);
      map.forEach((timer) => clearTimeout(timer));
    };
  }, []);

  if (!items.length) return null;
  return (
    <div className="toast-stack" role="status" aria-live="polite">
      {items.map((item) => (
        <div key={item.id} className={`toastx ${item.tone || "info"}`}>
          <ChromeIcon name={item.tone === "bad" || item.tone === "error" ? "warning" : item.tone === "ok" ? "check" : "info"} size={16} />
          <span>{item.text}</span>
          <button
            type="button"
            className="toastx-close"
            aria-label="Dismiss"
            onClick={() => {
              setItems((current) => current.filter((row) => row.id !== item.id));
              const timer = timers.current.get(item.id);
              if (timer) clearTimeout(timer);
            }}
          >
            <ChromeIcon name="close" size={14} />
          </button>
        </div>
      ))}
    </div>
  );
}
