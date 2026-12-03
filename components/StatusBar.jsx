"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

function timeOnly(value) {
  if (!value) return "--:--";
  const date = new Date(value);
  return date.toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export default function StatusBar() {
  const [station, setStation] = useState(null);
  const [busy, setBusy] = useState(false);
  const [live, setLive] = useState(false);
  const [lastEvent, setLastEvent] = useState("");
  const reloadRef = useRef(null);

  async function load() {
    try {
      const response = await fetch("/api/data/stations", { cache: "no-store" });
      const data = await response.json();
      const list = data.stations || (Array.isArray(data) ? data : []);
      setStation(list[0] || null);
    } catch {
      setStation(null);
    }
  }

  useEffect(() => {
    load();
    const timer = setInterval(load, 15000);
    function onLive(event) {
      const payload = event.detail || {};
      if (payload.type === "socket.status") {
        setLive(Boolean(payload.data?.online));
        return;
      }
      setLive(true);
      setLastEvent(`${payload.type || "event"} ${new Date().toLocaleTimeString()}`);
      if (String(payload.type || "").startsWith("station.")) {
        if (payload.data) setStation((current) => ({ ...(current || {}), ...payload.data }));
      }
      clearTimeout(reloadRef.current);
      reloadRef.current = setTimeout(load, 600);
    }
    window.addEventListener("yosi:live", onLive);
    return () => {
      clearInterval(timer);
      clearTimeout(reloadRef.current);
      window.removeEventListener("yosi:live", onLive);
    };
  }, []);

  async function syncNow() {
    if (!station) return;
    setBusy(true);
    try {
      await fetch(`/api/data/stations/${station.station_id}/sync-now`, { method: "POST" });
      setTimeout(load, 3000);
    } finally {
      setBusy(false);
    }
  }

  const online = Boolean(station?.online);
  const pending = (station?.pending || 0) + (station?.changes_queued || 0);
  const queued = station?.changes_queued || 0;
  const fetched = station?.changes_delivered || 0;
  const applied = station?.changes_applied || 0;
  const failed = station?.changes_failed || 0;

  return (
    <div className="statusbar">
      <span className={`dot ${live ? "on" : "off"}`} title="Backend WebSocket" />
      <span>{live ? "Live" : "Polling"}</span>
      <span className="status-sep">·</span>
      <span className={`dot ${online ? "on" : "off"}`} />
      <span>
        Studio {online ? "online" : "offline"} · last seen {timeOnly(station?.last_seen)} · last sync {timeOnly(station?.last_sync_at)}
      </span>
      <span className="spacer" />
      <Link href="/stations" className="muted" title="Open the change queue">
        Queued {queued} · Fetched {fetched} · Applied {applied}{failed ? ` · Failed ${failed}` : ""}
      </Link>
      {pending ? <span className="badge amber">{pending} pending</span> : null}
      {lastEvent ? <span className="muted">{lastEvent}</span> : null}
      <button type="button" className="link" onClick={syncNow} disabled={busy || !station}>
        {busy ? "Requesting…" : "Sync now"}
      </button>
    </div>
  );
}
