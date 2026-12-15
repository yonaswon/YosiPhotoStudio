"use client";

import { Fragment, useCallback, useEffect, useRef, useState } from "react";

import ChromeIcon from "../ChromeIcon";
import { Ribbon, RibbonButton, RibbonSpacer, RibbonText } from "../Ribbon";
import { eventDetail, eventLabel } from "../../lib/events";
import { clean, dateTime, relativeTime, timeOnly } from "../../lib/format";
import { toast } from "../../lib/toast";
import "../../app/ws-changes.css";

const STATUS_FILTERS = [
  { value: "", label: "All" },
  { value: "queued", label: "Queued" },
  { value: "delivered", label: "Fetched by PC" },
  { value: "applied", label: "Applied" },
  { value: "failed", label: "Failed" },
  { value: "conflict", label: "Conflicts" },
];

const CHANGE_LABELS = {
  product: "Product",
  article_cost: "Product cost",
  stock: "Stock",
  batch: "Batch",
  purchase: "Purchase",
  customer: "Customer",
  supplier: "Supplier",
  user: "User",
};

const OPS_PREFIXES = ["change.", "station.", "sync.", "transfer.", "sale.", "cash.", "proof."];
const POLL_MS = 15000;

function changeLabel(entity) {
  const key = String(entity || "");
  return CHANGE_LABELS[key] || clean(key) || "—";
}

function changeTone(status) {
  switch (String(status || "").toLowerCase()) {
    case "applied":
      return "green";
    case "failed":
    case "conflict":
      return "red";
    case "delivered":
      return "blue";
    case "superseded":
      return "grey";
    case "queued":
      return "amber";
    default:
      return "grey";
  }
}

function prettyStatus(status) {
  return clean(String(status || "").replace(/_/g, " ")) || "—";
}

function prettyJson(value) {
  if (value === undefined) return "{}";
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}

function countFor(counts, changes, value) {
  const keys = counts && typeof counts === "object" ? Object.keys(counts) : [];
  if (keys.length) {
    if (!value) return keys.reduce((sum, key) => sum + (Number(counts[key]) || 0), 0);
    return Number(counts[value] || 0);
  }
  if (!value) return changes.length;
  return changes.filter((change) => String(change.status || "").toLowerCase() === value).length;
}

async function readJson(response) {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

function errorMessage(data, fallback = "Request failed") {
  return (data && (data.detail || data.error)) || fallback;
}

export default function ChangesWorkspace() {
  const [tab, setTab] = useState("events");

  // Manager activity (events log)
  const [events, setEvents] = useState([]);
  const [eventsLoading, setEventsLoading] = useState(true);
  const [eventsError, setEventsError] = useState("");
  const [eventsUpdatedAt, setEventsUpdatedAt] = useState(null);
  const [newEvents, setNewEvents] = useState(0);
  const [expanded, setExpanded] = useState(() => new Set());

  // Studio PCs
  const [stations, setStations] = useState([]);
  const [stationsLoading, setStationsLoading] = useState(true);
  const [stationsError, setStationsError] = useState("");
  const [selectedId, setSelectedId] = useState("");
  const [opsUpdatedAt, setOpsUpdatedAt] = useState(null);

  // Change queue for the selected station
  const [queue, setQueue] = useState({ stationId: null, counts: {}, changes: [] });
  const [queueError, setQueueError] = useState(null);
  const [statusFilter, setStatusFilter] = useState("");

  // Action busy states
  const [refreshing, setRefreshing] = useState(false);
  const [syncBusy, setSyncBusy] = useState(false);
  const [retryingId, setRetryingId] = useState(null);

  const eventsSeq = useRef(0);
  const stationsSeq = useRef(0);
  const queueSeq = useRef(0);
  const refreshingRef = useRef(false);
  const effectiveStationIdRef = useRef(null);
  const eventsTimerRef = useRef(null);
  const opsTimerRef = useRef(null);
  const syncTimerRef = useRef(null);

  // ---- derived state ----
  const selectedStation = stations.find((station) => station.station_id === selectedId) || stations[0] || null;
  const effectiveStationId = selectedStation ? selectedStation.station_id : null;
  const queueMatches = Boolean(effectiveStationId) && queue.stationId === effectiveStationId;
  const activeQueueError =
    queueError && effectiveStationId && queueError.stationId === effectiveStationId ? queueError.message : "";
  const queueLoading = Boolean(effectiveStationId) && !queueMatches && !activeQueueError;
  const counts = queueMatches ? queue.counts || {} : {};
  const changes = queueMatches ? queue.changes || [] : [];
  const statsCountsReady = queueMatches && (Object.keys(counts).length > 0 || !activeQueueError);
  const filteredChanges = statusFilter
    ? changes.filter((change) => String(change.status || "").toLowerCase() === statusFilter)
    : changes;

  const activeOnline = Boolean(selectedStation && selectedStation.online);
  const pendingUploads = Number(selectedStation?.pending || 0);
  const queuedCount = statsCountsReady ? Number(counts.queued || 0) : Number(selectedStation?.changes_queued || 0);
  const deliveredCount = statsCountsReady
    ? Number(counts.delivered || 0)
    : Number(selectedStation?.changes_delivered || 0);
  const appliedCount = statsCountsReady ? Number(counts.applied || 0) : Number(selectedStation?.changes_applied || 0);
  const failedOnlyCount = Number(counts.failed || 0);
  const conflictCount = Number(counts.conflict || 0);
  const failedCount = statsCountsReady
    ? failedOnlyCount + conflictCount
    : Number(selectedStation?.changes_failed || 0);
  const waitingCount = queuedCount + deliveredCount;

  const lastSyncLabel =
    selectedStation && selectedStation.last_sync_at ? relativeTime(selectedStation.last_sync_at) : "never";
  const ribbonSummary = `${activeOnline ? "Online" : "Offline"} · last sync ${lastSyncLabel} · ${events.length} event(s)`;

  useEffect(() => {
    effectiveStationIdRef.current = effectiveStationId;
  }, [effectiveStationId]);

  // ---- loaders ----
  const loadEvents = useCallback(async ({ quiet = false } = {}) => {
    const seq = ++eventsSeq.current;
    if (!quiet) {
      setEventsLoading(true);
      setEventsError("");
    }
    try {
      const response = await fetch("/api/data/events?latest=1&limit=200", { cache: "no-store" });
      const data = await readJson(response);
      if (seq !== eventsSeq.current) return null;
      if (!response.ok) {
        if (!quiet) setEventsError(errorMessage(data));
        return null;
      }
      if (!data || typeof data !== "object") {
        if (!quiet) setEventsError("The server returned an unexpected response.");
        return null;
      }
      const raw = Array.isArray(data.events) ? data.events : [];
      const list = raw
        .slice()
        .sort((a, b) => (Number(b && b.id) || 0) - (Number(a && a.id) || 0));
      setEvents(list);
      setEventsError("");
      setEventsUpdatedAt(new Date().toISOString());
      return list;
    } catch {
      if (seq !== eventsSeq.current) return null;
      if (!quiet) setEventsError("Could not reach the server.");
      return null;
    } finally {
      if (seq === eventsSeq.current) setEventsLoading(false);
    }
  }, []);

  const loadStations = useCallback(async ({ quiet = false } = {}) => {
    const seq = ++stationsSeq.current;
    if (!quiet) {
      setStationsLoading(true);
      setStationsError("");
    }
    try {
      const response = await fetch("/api/data/stations", { cache: "no-store" });
      const data = await readJson(response);
      if (seq !== stationsSeq.current) return null;
      if (!response.ok) {
        if (!quiet) setStationsError(errorMessage(data));
        return null;
      }
      const list = Array.isArray(data) ? data : Array.isArray(data?.stations) ? data.stations : null;
      if (!list) {
        if (!quiet) setStationsError("The server returned an unexpected response.");
        return null;
      }
      setStations(list);
      setStationsError("");
      setOpsUpdatedAt(new Date().toISOString());
      return list;
    } catch {
      if (seq !== stationsSeq.current) return null;
      if (!quiet) setStationsError("Could not reach the server.");
      return null;
    } finally {
      if (seq === stationsSeq.current) setStationsLoading(false);
    }
  }, []);

  const loadQueue = useCallback(async (stationId, { quiet = false } = {}) => {
    if (!stationId) return null;
    const seq = ++queueSeq.current;
    if (!quiet) setQueueError(null);
    try {
      const response = await fetch(`/api/data/stations/${encodeURIComponent(stationId)}/changes`, {
        cache: "no-store",
      });
      const data = await readJson(response);
      if (seq !== queueSeq.current) return null;
      if (!response.ok) {
        if (!quiet) setQueueError({ stationId, message: errorMessage(data) });
        return null;
      }
      if (!data || typeof data !== "object") {
        if (!quiet) {
          setQueueError({ stationId, message: "The server returned an unexpected response." });
        }
        return null;
      }
      const nextCounts = data.counts && typeof data.counts === "object" ? data.counts : {};
      const nextChanges = Array.isArray(data.changes) ? data.changes : [];
      setQueue({ stationId, counts: nextCounts, changes: nextChanges });
      setQueueError(null);
      setOpsUpdatedAt(new Date().toISOString());
      return data;
    } catch {
      if (seq !== queueSeq.current) return null;
      if (!quiet) setQueueError({ stationId, message: "Could not reach the server." });
      return null;
    }
  }, []);

  const refreshAll = useCallback(async () => {
    if (refreshingRef.current) return;
    refreshingRef.current = true;
    setRefreshing(true);
    setNewEvents(0);
    try {
      const [, freshStations] = await Promise.all([
        loadEvents({ quiet: false }),
        loadStations({ quiet: false }),
      ]);
      let stationId = effectiveStationIdRef.current;
      if (freshStations) {
        if (freshStations.length) {
          const stillThere = freshStations.some((station) => station.station_id === stationId);
          if (!stillThere) {
            stationId = freshStations[0].station_id;
            setSelectedId(stationId);
          }
        } else {
          stationId = null;
        }
      }
      if (stationId) await loadQueue(stationId, { quiet: false });
    } finally {
      refreshingRef.current = false;
      setRefreshing(false);
    }
  }, [loadEvents, loadStations, loadQueue]);

  // ---- effects ----
  // Keep the selection valid when stations appear, change or disappear.
  useEffect(() => {
    if (!stations.length) {
      if (selectedId) setSelectedId("");
      return;
    }
    if (!selectedId || !stations.some((station) => station.station_id === selectedId)) {
      setSelectedId(stations[0].station_id);
    }
  }, [stations, selectedId]);

  // Initial load.
  useEffect(() => {
    loadEvents({ quiet: false });
    loadStations({ quiet: false });
  }, [loadEvents, loadStations]);

  // Load the change queue whenever the effective studio PC changes.
  useEffect(() => {
    if (!effectiveStationId) return;
    loadQueue(effectiveStationId, { quiet: false });
  }, [effectiveStationId, loadQueue]);

  // Poll stations + queue every 15s (paused while the tab is hidden).
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (typeof document !== "undefined" && document.hidden) return;
      loadStations({ quiet: true });
      const stationId = effectiveStationIdRef.current;
      if (stationId) loadQueue(stationId, { quiet: true });
    }, POLL_MS);
    return () => window.clearInterval(timer);
  }, [loadStations, loadQueue]);

  // Live updates, catch-up on reconnect and on returning to the tab.
  useEffect(() => {
    function scheduleEventsReload() {
      window.clearTimeout(eventsTimerRef.current);
      eventsTimerRef.current = window.setTimeout(() => {
        eventsTimerRef.current = null;
        loadEvents({ quiet: true });
      }, 500);
    }

    function scheduleOpsReload() {
      window.clearTimeout(opsTimerRef.current);
      opsTimerRef.current = window.setTimeout(() => {
        opsTimerRef.current = null;
        loadStations({ quiet: true });
        const stationId = effectiveStationIdRef.current;
        if (stationId) loadQueue(stationId, { quiet: true });
      }, 600);
    }

    function onLive(event) {
      const payload = event.detail || {};
      const type = String(payload.type || "");
      if (!type) return;
      if (type === "socket.status") {
        // Reconnected / connected: quietly catch up on anything missed.
        if (payload.data?.online) {
          scheduleEventsReload();
          scheduleOpsReload();
        }
        return;
      }
      if (type === "pong" || type === "ready") return;
      setNewEvents((count) => count + 1);
      scheduleEventsReload();
      if (OPS_PREFIXES.some((prefix) => type.startsWith(prefix))) scheduleOpsReload();
    }

    function onVisibility() {
      if (document.hidden) return;
      loadEvents({ quiet: true });
      loadStations({ quiet: true });
      const stationId = effectiveStationIdRef.current;
      if (stationId) loadQueue(stationId, { quiet: true });
    }

    window.addEventListener("yosi:live", onLive);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearTimeout(eventsTimerRef.current);
      window.clearTimeout(opsTimerRef.current);
      window.clearTimeout(syncTimerRef.current);
      window.removeEventListener("yosi:live", onLive);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [loadEvents, loadStations, loadQueue]);

  // ---- actions ----
  function switchTab(next) {
    setTab(next);
    if (next === "events") {
      loadEvents({ quiet: true });
    } else {
      loadStations({ quiet: true });
      const stationId = effectiveStationIdRef.current;
      if (stationId) loadQueue(stationId, { quiet: true });
    }
  }

  function toggleExpanded(id) {
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function syncNow() {
    if (syncBusy) return;
    const station = stations[0] || null;
    if (!station) {
      toast("No studio PC has connected yet.", "warn");
      return;
    }
    setSyncBusy(true);
    let response;
    try {
      response = await fetch(`/api/data/stations/${encodeURIComponent(station.station_id)}/sync-now`, {
        method: "POST",
      });
    } catch {
      setSyncBusy(false);
      toast("Could not reach the server.", "bad");
      return;
    }
    const data = await readJson(response);
    setSyncBusy(false);
    if (!response.ok) {
      toast(errorMessage(data), "bad");
      return;
    }
    toast("Sync requested — the studio will pull changes on its next cycle.", "ok");
    window.clearTimeout(syncTimerRef.current);
    syncTimerRef.current = window.setTimeout(() => {
      syncTimerRef.current = null;
      loadStations({ quiet: true });
      const stationId = effectiveStationIdRef.current;
      if (stationId) loadQueue(stationId, { quiet: true });
    }, 2500);
  }

  async function retryChange(change) {
    if (!effectiveStationId || retryingId != null) return;
    setRetryingId(change.id);
    let response;
    try {
      response = await fetch(
        `/api/data/stations/${encodeURIComponent(effectiveStationId)}/changes/${encodeURIComponent(change.id)}/retry`,
        { method: "POST" },
      );
    } catch {
      setRetryingId(null);
      toast("Could not reach the server.", "bad");
      return;
    }
    const data = await readJson(response);
    if (!response.ok) {
      setRetryingId(null);
      toast(errorMessage(data), "bad");
      return;
    }
    toast("Change re-queued for the studio.", "ok");
    setRetryingId(null);
    // Use the currently selected PC: the manager may have switched stations while the POST was in flight.
    const currentStationId = effectiveStationIdRef.current;
    await Promise.allSettled([
      loadStations({ quiet: true }),
      currentStationId ? loadQueue(currentStationId, { quiet: true }) : Promise.resolve(null),
    ]);
  }

  // ---- render ----
  return (
    <div className="ws ws-changes">
      <Ribbon>
        <RibbonButton
          chrome="sync"
          label="Sync now"
          onClick={syncNow}
          busy={syncBusy}
          primary
          title="Ask the studio PC to pull changes and upload its pending records on its next cycle"
        />
        <RibbonButton
          chrome="refresh"
          label="Refresh"
          onClick={refreshAll}
          busy={refreshing}
          title="Reload manager activity, studio PC status and the change queue"
        />
        <RibbonSpacer />
        <RibbonText className="ws-rb-summary">{ribbonSummary}</RibbonText>
      </Ribbon>

      <div className="ws-body">
        <div className="ws-head">
          <div>
            <h1 className="ws-title">Latest changes</h1>
            <p className="ws-sub">
              Changes sent from the admin console to the studio PC, and what the studio has applied.
            </p>
          </div>
        </div>

        <div className="ws-stats">
          <div className="ws-stat">
            <div className="ws-stat-label">Studio PC</div>
            <div className="ws-stat-value ws-stat-inline">
              <span className={`dot ${activeOnline ? "on" : "off"}`} aria-hidden="true" />
              {activeOnline ? "Online" : "Offline"}
            </div>
            <div className="ws-stat-hint">
              {selectedStation
                ? [selectedStation.station_id, clean(selectedStation.name)].filter(Boolean).join(" · ") ||
                  "Studio PC"
                : "No studio PC has connected yet."}
            </div>
          </div>

          <div className="ws-stat">
            <div className="ws-stat-label">Last sync</div>
            <div
              className="ws-stat-value sm"
              title={selectedStation?.last_sync_at ? dateTime(selectedStation.last_sync_at) : undefined}
            >
              {selectedStation?.last_sync_at ? relativeTime(selectedStation.last_sync_at) : "Never"}
            </div>
            <div className="ws-stat-hint">
              {selectedStation?.last_sync_at ? dateTime(selectedStation.last_sync_at) : "No sync recorded"}
            </div>
            <div className="ws-stat-hint">Uploads pending: {pendingUploads}</div>
          </div>

          <div className="ws-stat">
            <div className="ws-stat-label">Manager changes applied</div>
            <div className="ws-stat-value">{appliedCount}</div>
            <div className="ws-stat-hint">Applied on the studio PC</div>
          </div>

          <div className="ws-stat">
            <div className="ws-stat-label">Waiting for the PC</div>
            <div className="ws-stat-value">{waitingCount}</div>
            <div className="ws-stat-hint">
              Queued: {queuedCount} · Fetched by PC: {deliveredCount}
            </div>
          </div>

          <div className="ws-stat">
            <div className="ws-stat-label">Failed</div>
            <div className={`ws-stat-value${failedCount > 0 ? " value-neg" : ""}`}>{failedCount}</div>
            <div className="ws-stat-hint">
              {statsCountsReady
                ? `Failed: ${failedOnlyCount} · Conflicts: ${conflictCount}`
                : "Failed or conflicting changes"}
            </div>
          </div>
        </div>

        <div className="ws-tabs" role="tablist" aria-label="Latest changes views">
          <button
            type="button"
            role="tab"
            id="ws-tab-events"
            aria-selected={tab === "events"}
            aria-controls="ws-panel-events"
            className={`ws-tab${tab === "events" ? " active" : ""}`}
            onClick={() => switchTab("events")}
          >
            From the manager
          </button>
          <button
            type="button"
            role="tab"
            id="ws-tab-queue"
            aria-selected={tab === "queue"}
            aria-controls="ws-panel-queue"
            className={`ws-tab${tab === "queue" ? " active" : ""}`}
            onClick={() => switchTab("queue")}
          >
            Waiting to sync{waitingCount > 0 ? ` (${waitingCount})` : ""}
          </button>
        </div>

        {tab === "events" ? (
          <div className="ws-tab-panel" role="tabpanel" id="ws-panel-events" aria-labelledby="ws-tab-events">
            {eventsError ? (
              <div className="ws-banner err ws-banner-row" role="alert">
                <span className="ws-banner-text">{eventsError}</span>
                <button
                  type="button"
                  className="btnx sm"
                  onClick={() => loadEvents({ quiet: false })}
                  disabled={eventsLoading}
                >
                  {eventsLoading ? "Retrying…" : "Retry"}
                </button>
              </div>
            ) : null}

            <div className="ws-card flush">
              <div className="ws-card-head">
                <div className="ws-card-head-copy">
                  <h2 className="ws-card-title">Manager activity</h2>
                  <span className="ws-card-note muted">Newest first · latest 200 events</span>
                </div>
                <div className="ws-row">
                  {newEvents > 0 ? (
                    <button
                      type="button"
                      className="badgex blue ws-new-hint"
                      onClick={() => setNewEvents(0)}
                      title="New activity arrived live. Click to dismiss."
                    >
                      {newEvents} new
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className="btnx sm ghost"
                    onClick={() => {
                      setNewEvents(0);
                      loadEvents({ quiet: false });
                    }}
                    disabled={eventsLoading || refreshing}
                    title="Reload manager activity"
                  >
                    <ChromeIcon name="refresh" size={13} /> {eventsLoading ? "Refreshing…" : "Refresh"}
                  </button>
                </div>
              </div>

              <div className="ws-grid-wrap flush">
                <table className="ws-grid">
                  <thead>
                    <tr>
                      <th>Event</th>
                      <th>Type</th>
                      <th>Detail</th>
                      <th>Station</th>
                      <th>At</th>
                      <th>Details</th>
                    </tr>
                  </thead>
                  <tbody>
                    {eventsLoading && events.length === 0 ? (
                      <tr>
                        <td colSpan={6}>
                          <div className="ws-empty">Loading activity…</div>
                        </td>
                      </tr>
                    ) : null}

                    {events.map((event) => {
                      const id = event.id;
                      const isOpen = expanded.has(id);
                      const detailText = clean(eventDetail(event.type, event.data));
                      const at = event.at;
                      return (
                        <Fragment key={id}>
                          <tr
                            className={`clickable${isOpen ? " ws-ev-open" : ""}`}
                            onClick={() => toggleExpanded(id)}
                          >
                            <td className="code">#{id}</td>
                            <td>{eventLabel(event.type)}</td>
                            <td className="wrap ws-ev-detail" title={detailText || undefined}>
                              {detailText || <span className="muted">—</span>}
                            </td>
                            <td>
                              {event.station ? (
                                <span className="code">{clean(event.station)}</span>
                              ) : (
                                <span className="muted">—</span>
                              )}
                            </td>
                            <td>
                              {dateTime(at)}
                              <span className="cell-sub">{relativeTime(at)}</span>
                            </td>
                            <td>
                              <button
                                type="button"
                                className="btnx sm ghost"
                                aria-expanded={isOpen}
                                aria-controls={`ws-ev-json-${id}`}
                                onClick={(clickEvent) => {
                                  clickEvent.stopPropagation();
                                  toggleExpanded(id);
                                }}
                              >
                                {isOpen ? "Hide" : "Details"}
                              </button>
                            </td>
                          </tr>
                          {isOpen ? (
                            <tr className="ws-ev-expand-row">
                              <td colSpan={6}>
                                <div className="ws-ev-json-wrap" id={`ws-ev-json-${id}`}>
                                  <div className="ws-ev-json-head">
                                    <span>
                                      Event #{id} payload · {eventLabel(event.type)}
                                    </span>
                                    <span className="muted">{dateTime(at)}</span>
                                  </div>
                                  <pre className="ws-ev-json">{prettyJson(event.data)}</pre>
                                </div>
                              </td>
                            </tr>
                          ) : null}
                        </Fragment>
                      );
                    })}

                    {!eventsLoading && events.length === 0 && !eventsError ? (
                      <tr>
                        <td colSpan={6}>
                          <div className="ws-empty">
                            No activity yet. Manager changes and studio sync events will appear here.
                          </div>
                        </td>
                      </tr>
                    ) : null}
                  </tbody>
                </table>
              </div>

              <div className="ws-foot ws-card-foot">
                <div className="ws-foot-left">
                  <span>{events.length ? `${events.length} event(s) · newest first` : "No events loaded"}</span>
                </div>
                <div className="ws-foot-right">
                  {eventsUpdatedAt ? <span>Updated {timeOnly(eventsUpdatedAt)}</span> : null}
                  <span>Live updates</span>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="ws-tab-panel" role="tabpanel" id="ws-panel-queue" aria-labelledby="ws-tab-queue">
            {stationsError ? (
              <div className="ws-banner err ws-banner-row" role="alert">
                <span className="ws-banner-text">{stationsError}</span>
                <button
                  type="button"
                  className="btnx sm"
                  onClick={() => loadStations({ quiet: false })}
                  disabled={stationsLoading}
                >
                  {stationsLoading ? "Retrying…" : "Retry"}
                </button>
              </div>
            ) : null}
            {activeQueueError ? (
              <div className="ws-banner err ws-banner-row" role="alert">
                <span className="ws-banner-text">{activeQueueError}</span>
                <button
                  type="button"
                  className="btnx sm"
                  onClick={() => {
                    if (effectiveStationId) loadQueue(effectiveStationId, { quiet: false });
                  }}
                >
                  Retry
                </button>
              </div>
            ) : null}

            <div className="ws-stack">
              <div className="ws-card flush">
                <div className="ws-card-head">
                  <div className="ws-card-head-copy">
                    <h2 className="ws-card-title">{stations.length > 1 ? "Studio PCs" : "Studio PC"}</h2>
                    <span className="ws-card-note muted">
                      {stations.length > 1
                        ? "Click a row to show that PC's change queue."
                        : "Status reported by the studio computer."}
                    </span>
                  </div>
                </div>
                <div className="ws-grid-wrap flush">
                  <table className="ws-grid">
                    <thead>
                      <tr>
                        <th>Station</th>
                        <th>Name</th>
                        <th>Status</th>
                        <th className="num">Pending uploads</th>
                        <th className="num">Applied</th>
                        <th className="num">Failed</th>
                        <th>Last seen</th>
                        <th>Last sync</th>
                        <th>App version</th>
                      </tr>
                    </thead>
                    <tbody>
                      {stationsLoading && stations.length === 0 ? (
                        <tr>
                          <td colSpan={9}>
                            <div className="ws-empty">Loading studio PCs…</div>
                          </td>
                        </tr>
                      ) : null}

                      {stations.map((station) => {
                        const isSelected = station.station_id === effectiveStationId;
                        const stationFailed = Number(station.changes_failed || 0);
                        return (
                          <tr
                            key={station.station_id}
                            className={`clickable${isSelected && stations.length > 1 ? " selected" : ""}`}
                            onClick={() => setSelectedId(station.station_id)}
                            title="Show this PC's change queue"
                          >
                            <td className="code">{station.station_id}</td>
                            <td>{clean(station.name) || <span className="muted">—</span>}</td>
                            <td>
                              <span className="ws-inline">
                                <span className={`dot ${station.online ? "on" : "off"}`} aria-hidden="true" />
                                {station.online ? "Online" : "Offline"}
                              </span>
                            </td>
                            <td className="num">{Number(station.pending || 0)}</td>
                            <td className="num">{Number(station.changes_applied || 0)}</td>
                            <td className={`num${stationFailed > 0 ? " value-neg" : ""}`}>{stationFailed}</td>
                            <td title={station.last_seen ? dateTime(station.last_seen) : "Never seen"}>
                              {relativeTime(station.last_seen)}
                            </td>
                            <td>{dateTime(station.last_sync_at)}</td>
                            <td>{clean(station.app_version) || <span className="muted">—</span>}</td>
                          </tr>
                        );
                      })}

                      {!stationsLoading && stations.length === 0 && !stationsError ? (
                        <tr>
                          <td colSpan={9}>
                            <div className="ws-empty">No studio PC has connected yet.</div>
                          </td>
                        </tr>
                      ) : null}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="ws-card flush">
                <div className="ws-card-head">
                  <div className="ws-card-head-copy">
                    <h2 className="ws-card-title">Change queue</h2>
                    <span className="ws-card-note muted">
                      {selectedStation
                        ? [selectedStation.station_id, clean(selectedStation.name)].filter(Boolean).join(" · ")
                        : "No studio PC"}
                    </span>
                  </div>
                  {stations.length > 1 ? (
                    <label className="ws-inline-field">
                      <span className="ws-inline-label">PC</span>
                      <select
                        className="inputx sm ws-station-select"
                        value={effectiveStationId || ""}
                        onChange={(event) => setSelectedId(event.target.value)}
                        aria-label="Studio PC"
                      >
                        {stations.map((station) => (
                          <option key={station.station_id} value={station.station_id}>
                            {station.station_id}
                            {clean(station.name) ? ` — ${clean(station.name)}` : ""}
                          </option>
                        ))}
                      </select>
                    </label>
                  ) : null}
                </div>

                <div className="ws-q-filters" role="group" aria-label="Filter changes by status">
                  {STATUS_FILTERS.map((filter) => {
                    const active = statusFilter === filter.value;
                    const total = countFor(counts, changes, filter.value);
                    return (
                      <button
                        key={filter.value || "all"}
                        type="button"
                        className={`btnx sm ${active ? "primary" : "ghost"}`}
                        aria-pressed={active}
                        onClick={() => setStatusFilter(filter.value)}
                      >
                        {filter.label} ({total})
                      </button>
                    );
                  })}
                </div>

                <div className="ws-grid-wrap flush">
                  <table className="ws-grid">
                    <thead>
                      <tr>
                        <th>When</th>
                        <th>By</th>
                        <th>Change</th>
                        <th>Item</th>
                        <th>PC fetched</th>
                        <th>PC applied</th>
                        <th>Status</th>
                        <th>Error</th>
                        <th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {queueLoading || (!effectiveStationId && stationsLoading && stations.length === 0) ? (
                        <tr>
                          <td colSpan={9}>
                            <div className="ws-empty">Loading change queue…</div>
                          </td>
                        </tr>
                      ) : null}

                      {!queueLoading &&
                      queueMatches &&
                      !activeQueueError &&
                      changes.length === 0 ? (
                        <tr>
                          <td colSpan={9}>
                            <div className="ws-empty">No changes yet. Edits made on the web appear here.</div>
                          </td>
                        </tr>
                      ) : null}

                      {!queueLoading &&
                      queueMatches &&
                      changes.length > 0 &&
                      filteredChanges.length === 0 ? (
                        <tr>
                          <td colSpan={9}>
                            <div className="ws-empty">
                              No changes match this filter.{" "}
                              <button type="button" className="linkx" onClick={() => setStatusFilter("")}>
                                Show all changes
                              </button>
                            </div>
                          </td>
                        </tr>
                      ) : null}

                      {!effectiveStationId && !stationsLoading && !stationsError ? (
                        <tr>
                          <td colSpan={9}>
                            <div className="ws-empty">No studio PC has connected yet.</div>
                          </td>
                        </tr>
                      ) : null}

                      {!queueLoading &&
                      filteredChanges.map((change) => {
                        const status = String(change.status || "").toLowerCase();
                        const canRetry = status === "failed" || status === "conflict";
                        const errorText = clean(change.error);
                        return (
                          <tr key={change.id}>
                            <td className="muted">{dateTime(change.created_at)}</td>
                            <td>{clean(change.created_by) || <span className="muted">—</span>}</td>
                            <td>{changeLabel(change.entity)}</td>
                            <td className="code">{clean(change.entity_key) || "—"}</td>
                            <td className="muted">{change.delivered_at ? dateTime(change.delivered_at) : "-"}</td>
                            <td className="muted">{change.applied_at ? dateTime(change.applied_at) : "-"}</td>
                            <td>
                              <span className={`badgex ${changeTone(status)}`}>{prettyStatus(status)}</span>
                            </td>
                            <td className="wrap ws-q-err-cell">
                              {errorText ? (
                                <span className="muted ws-q-err" title={errorText}>
                                  {errorText}
                                </span>
                              ) : (
                                <span className="muted">—</span>
                              )}
                            </td>
                            <td>
                              {canRetry ? (
                                <button
                                  type="button"
                                  className="btnx sm ghost"
                                  disabled={retryingId != null}
                                  onClick={() => retryChange(change)}
                                  title="Re-queue this change for the studio PC"
                                >
                                  {retryingId === change.id ? "Retrying…" : "Retry"}
                                </button>
                              ) : null}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="ws-foot ws-card-foot">
                  <div className="ws-foot-left">
                    <span>
                      {queueMatches
                        ? `${filteredChanges.length} shown · ${changes.length} loaded${
                            changes.length >= 200 ? " (server keeps the latest 200)" : ""
                          }`
                        : "No changes loaded"}
                    </span>
                  </div>
                  <div className="ws-foot-right">
                    {opsUpdatedAt ? <span>Updated {timeOnly(opsUpdatedAt)}</span> : null}
                    <span>Auto-refresh every 15s</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
