"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";

import ChromeIcon from "./ChromeIcon";
import { timeOnly } from "../lib/format";

function describeWhen(value) {
  if (!value) return "";
  const when = new Date(value);
  if (Number.isNaN(when.getTime())) return "";
  const age = (Date.now() - when.getTime()) / 1000;
  if (age < 60) return "just now";
  if (age < 3600) return `${Math.floor(age / 60)} min ago`;
  if (age < 86400) return `${Math.floor(age / 3600)} h ago`;
  return `${Math.floor(age / 86400)} d ago`;
}

/** Bottom status strip from the desktop controller: server sync + studio PC + Sync now. */
export default function StatusStrip() {
  const [station, setStation] = useState(null);
  const [live, setLive] = useState(false);
  const [busy, setBusy] = useState(false);
  const [lastEvent, setLastEvent] = useState(null);
  const [applied, setApplied] = useState(0);
  const [tick, setTick] = useState(0);
  const [syncMessage, setSyncMessage] = useState("");
  const reloadRef = useRef(null);

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/data/stations", { cache: "no-store" });
      const data = await response.json();
      const list = data?.stations || (Array.isArray(data) ? data : []);
      const preferred = list.find((row) => String(row.station_id).toUpperCase() === "ST01") || list[0] || null;
      setStation(preferred);
    } catch {
      /* keep last known station */
    }
  }, []);

  useEffect(() => {
    load();
    const poll = setInterval(load, 10000);
    const ticker = setInterval(() => setTick((value) => value + 1), 15000);

    function onLive(event) {
      const payload = event.detail || {};
      const type = String(payload.type || "");
      if (type === "socket.status") {
        setLive(Boolean(payload.data?.online));
        return;
      }
      setLive(true);
      if (type === "ready" || type === "pong") return;
      setLastEvent({ type, at: new Date().toISOString() });
      if (type === "change.updated" || type === "sync.completed") {
        const appliedCount = Array.isArray(payload.data?.changes)
          ? payload.data.changes.filter((c) => c.status === "applied").length
          : 0;
        setApplied((count) => count + (appliedCount || 1));
      }
      clearTimeout(reloadRef.current);
      reloadRef.current = setTimeout(load, 500);
    }

    window.addEventListener("yosi:live", onLive);
    return () => {
      clearInterval(poll);
      clearInterval(ticker);
      clearTimeout(reloadRef.current);
      window.removeEventListener("yosi:live", onLive);
    };
  }, [load]);

  async function syncNow() {
    if (!station || busy) return;
    setBusy(true);
    setSyncMessage("Sync requested…");
    try {
      const response = await fetch(`/api/data/stations/${encodeURIComponent(station.station_id)}/sync-now`, { method: "POST" });
      setSyncMessage(response.ok ? "Sync requested" : "Sync request failed");
      setTimeout(load, 2500);
      setTimeout(() => setSyncMessage(""), 6000);
    } catch {
      setSyncMessage("Sync request failed");
    } finally {
      setBusy(false);
    }
  }

  const online = Boolean(station?.online);
  const pending = (Number(station?.pending || 0)) + (Number(station?.changes_queued || 0));
  const synced = station?.last_sync_at ? timeOnly(station.last_sync_at) : null;
  const seen = describeWhen(station?.last_seen);
  void tick; // re-render the "last seen" text periodically

  return (
    <footer className="app-status" aria-label="Connection status">
      <div className="app-status-left">
        <span className={`dot ${live ? "on" : "off"}`} title={live ? "Live updates connected" : "Live updates reconnecting"} />
        <span className="app-status-text">
          Server: <strong>{live ? "Connected" : "Polling"}</strong>
          {synced ? ` · synced ${synced}` : ""}
          {pending ? ` · ${pending} pending` : ""}
          {lastEvent ? <span className="app-status-muted"> · {lastEvent.type.replace(/[._]/g, " ")} {timeOnly(lastEvent.at)}</span> : null}
        </span>
        {syncMessage ? <span className="app-status-muted">{syncMessage}</span> : null}
      </div>
      <div className="app-status-right">
        <span className={`dot ${online ? "on" : "off"}`} />
        {station ? (
          <Link href="/changes" className={`app-status-studio ${online ? "on" : "off"}`} title={`Last seen ${station.last_seen || "never"}\nLast sync ${station.last_sync_at || "never"}`}>
            Studio PC: {online ? "Connected" : "Offline"} ({station.station_id})
            {seen ? ` · last seen ${seen}` : ""}
            {pending ? ` · ${pending} pending` : ""}
          </Link>
        ) : (
          <span className="app-status-studio off">Studio PC: not connected yet</span>
        )}
        {applied > 0 ? <span className="app-status-applied">Manager changes applied: {applied}</span> : null}
        <button type="button" className="app-status-sync" onClick={syncNow} disabled={busy || !station}>
          <ChromeIcon name="sync" size={13} /> {busy ? "Requesting…" : "Sync now"}
        </button>
      </div>
    </footer>
  );
}
