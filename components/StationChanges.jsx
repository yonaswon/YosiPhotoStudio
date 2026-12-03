"use client";

import { useCallback, useEffect, useState } from "react";

import { dateTime } from "../lib/format";

const filters = [
  ["", "All"],
  ["queued", "Queued"],
  ["delivered", "Fetched by PC"],
  ["applied", "Applied"],
  ["failed", "Failed"],
  ["conflict", "Conflicts"],
];

const labels = {
  product: "Product",
  article_cost: "Product cost",
  stock: "Stock",
  batch: "Batch",
  purchase: "Purchase",
  customer: "Customer",
  supplier: "Supplier",
  user: "User",
};

export default function StationChanges() {
  const [station, setStation] = useState(null);
  const [changes, setChanges] = useState([]);
  const [counts, setCounts] = useState({});
  const [filter, setFilter] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const stationsResponse = await fetch("/api/data/stations", { cache: "no-store" });
      const stationsData = await stationsResponse.json();
      const list = stationsData.stations || (Array.isArray(stationsData) ? stationsData : []);
      const first = list[0] || null;
      setStation(first);
      if (!first) {
        setChanges([]);
        setCounts({});
        setLoading(false);
        return;
      }
      const suffix = filter ? `?status=${filter}` : "";
      const response = await fetch(`/api/data/stations/${first.station_id}/changes${suffix}`, { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) {
        setError(data.detail || "Could not load changes.");
      } else {
        setError("");
        setChanges(data.changes || []);
        setCounts(data.counts || {});
      }
    } catch {
      setError("Could not reach the server.");
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    load();
    const timer = setInterval(load, 10000);
    function onLive(event) {
      const type = String(event.detail?.type || "");
      if (type.startsWith("change.") || type.startsWith("station.") || type.startsWith("sync.")) {
        load();
      }
    }
    window.addEventListener("yosi:live", onLive);
    return () => {
      clearInterval(timer);
      window.removeEventListener("yosi:live", onLive);
    };
  }, [load]);

  async function retry(change) {
    if (!station) return;
    await fetch(`/api/data/stations/${station.station_id}/changes/${change.id}/retry`, { method: "POST" });
    await load();
  }

  return (
    <>
      <div className="grid grid-4" style={{ marginBottom: 18 }}>
        <div className="card">
          <div className="stat-label">Shop PC</div>
          <div className="stat-value" style={{ fontSize: 22 }}>
            <span className={`dot ${station?.online ? "on" : "off"}`} /> {station?.online ? "Online" : "Offline"}
          </div>
          <div className="stat-hint">{station?.name || station?.station_id || "not connected yet"}</div>
        </div>
        <div className="card">
          <div className="stat-label">Last sync</div>
          <div className="stat-value" style={{ fontSize: 18 }}>{station?.last_sync_at ? dateTime(station.last_sync_at) : "-"}</div>
          <div className="stat-hint">Uploads pending: {station?.pending || 0}</div>
        </div>
        <div className="card">
          <div className="stat-label">Waiting for the PC</div>
          <div className="stat-value">{(counts.queued || 0) + (counts.delivered || 0)}</div>
          <div className="stat-hint">queued: {counts.queued || 0} · fetched: {counts.delivered || 0}</div>
        </div>
        <div className="card">
          <div className="stat-label">Applied / failed</div>
          <div className="stat-value" style={{ fontSize: 22 }}>
            <span className="value-pos">{counts.applied || 0}</span> / <span className="value-neg">{counts.failed || 0}</span>
          </div>
          <div className="stat-hint">App version {station?.app_version || "-"}</div>
        </div>
      </div>

      <div className="chips">
        {filters.map(([value, label]) => (
          <button key={value} className={`chip ${filter === value ? "active" : ""}`} onClick={() => setFilter(value)}>
            {label}
          </button>
        ))}
        <button className="chip" onClick={load}>Refresh now</button>
      </div>

      {error ? <div className="card empty">{error}</div> : null}

      <div className="card" style={{ padding: 0, overflow: "hidden" }}>
        <table>
          <thead>
            <tr>
              <th>When</th>
              <th>By</th>
              <th>Change</th>
              <th>Item</th>
              <th>PC fetched</th>
              <th>PC applied</th>
              <th>Status</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {changes.map((change) => (
              <tr key={change.id}>
                <td className="muted">{dateTime(change.created_at)}</td>
                <td className="muted">{change.created_by || "-"}</td>
                <td>{labels[change.entity] || change.entity}</td>
                <td className="code">{change.entity_key}</td>
                <td className="muted">{change.delivered_at ? dateTime(change.delivered_at) : "-"}</td>
                <td className="muted">{change.applied_at ? dateTime(change.applied_at) : "-"}</td>
                <td>
                  <span className={`badge ${
                    change.status === "applied" ? "green"
                      : change.status === "failed" || change.status === "conflict" ? "red"
                      : change.status === "superseded" ? "grey"
                      : change.status === "delivered" ? "blue" : "amber"
                  }`}>
                    {change.status}
                  </span>
                  {change.error ? <div className="muted" style={{ fontSize: 11 }}>{change.error}</div> : null}
                </td>
                <td className="num">
                  {change.status === "failed" || change.status === "conflict" ? (
                    <button className="btn small ghost" onClick={() => retry(change)}>Retry</button>
                  ) : null}
                </td>
              </tr>
            ))}
            {!changes.length && !loading ? (
              <tr><td colSpan={8}><div className="empty">No changes yet. Edits made on the web appear here.</div></td></tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </>
  );
}
