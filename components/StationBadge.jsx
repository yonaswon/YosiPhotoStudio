"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

function ago(value) {
  if (!value) return "never";
  const seconds = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 1000));
  if (seconds < 60) return `${seconds}s ago`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  return `${Math.floor(seconds / 86400)}d ago`;
}

export default function StationBadge() {
  const [station, setStation] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    async function load() {
      try {
        const response = await fetch("/api/data/stations", { cache: "no-store" });
        const data = await response.json();
        if (!alive) return;
        if (!response.ok) {
          setError(data.detail || "offline");
          return;
        }
        setError("");
        const list = data.stations || (Array.isArray(data) ? data : []);
        setStation(list[0] || null);
      } catch {
        if (alive) setError("offline");
      }
    }
    load();
    const timer = setInterval(load, 20000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, []);

  const online = station?.online;
  const pending = (station?.changes_queued || 0) + (station?.changes_delivered || 0);
  const failed = station?.changes_failed || 0;

  return (
    <Link href="/stations" className="station-badge">
      <span className={`dot ${online ? "on" : "off"}`} />
      <span className="station-name">{station?.name || station?.station_id || "Shop PC"}</span>
      <span className="muted">{online ? "online" : error ? "offline" : "offline"}</span>
      <span className="muted">· sync {ago(station?.last_sync_at)}</span>
      {pending > 0 ? <span className="badge amber">{pending} pending</span> : null}
      {failed > 0 ? <span className="badge red">{failed} failed</span> : null}
    </Link>
  );
}
