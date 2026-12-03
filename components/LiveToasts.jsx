"use client";

import { useEffect, useRef, useState } from "react";

let nextId = 1;

export default function LiveToasts() {
  const [items, setItems] = useState([]);
  const timers = useRef(new Map());

  useEffect(() => {
    function onLive(event) {
      const payload = event.detail || {};
      const type = String(payload.type || "");
      if (!type.startsWith("change.")) return;
      const data = payload.data || {};
      const item = data.item || data.entity || data.station || "";
      const ids = Array.isArray(data.changes)
        ? data.changes.map((change) => `#${change.change_id}`).join(", ")
        : data.change_id ? `#${data.change_id}` : data.id ? `#${data.id}` : "";
      const failed = Array.isArray(data.changes) ? data.changes.filter((change) => change.status === "failed" || change.status === "conflict") : [];
      const text =
        type === "change.created" ? `Server accepted ${ids || ""} — ${data.entity || "change"} ${item} is waiting for the studio`
        : type === "change.delivered" ? `Studio fetched ${data.count || 1} change(s) ${ids} — applying`
        : type === "change.updated" ? (failed.length
            ? `Studio failed ${failed.map((change) => `#${change.change_id}`).join(", ")}: ${failed[0].error || "see Shop PC"}`
            : `Studio applied ${ids || "change"} — saved on the shop PC`)
        : type === "sync.completed" ? `Studio upload completed: ${data.records || 0} record(s)`
        : type === "station.status" ? `Studio ${data.online ? "online" : "offline"}`
        : `${type} ${item}`;
      const id = nextId++;
      setItems((current) => {
        if (current.some((row) => row.text === text)) return current;
        return [...current.slice(-3), { id, text, kind: type }];
      });
      const timer = setTimeout(() => {
        setItems((current) => current.filter((row) => row.id !== id));
        timers.current.delete(id);
      }, 5000);
      timers.current.set(id, timer);
    }
    window.addEventListener("yosi:live", onLive);
    return () => {
      window.removeEventListener("yosi:live", onLive);
      timers.current.forEach((timer) => clearTimeout(timer));
    };
  }, []);

  if (!items.length) return null;
  return (
    <div className="live-toasts">
      {items.map((item) => (
        <div key={item.id} className={`live-toast ${item.kind.includes("failed") ? "bad" : ""}`}>
          {item.text}
        </div>
      ))}
    </div>
  );
}
