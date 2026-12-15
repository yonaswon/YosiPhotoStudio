"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { Ribbon, RibbonButton } from "../Ribbon";
import { clean, dateTime, money, qty, relativeTime, shortDate } from "../../lib/format";

const LIVE_EVENT = /^(change|station|sync|transfer|sale|proof|cash|payment)\./i;

async function fetchJson(path) {
  const response = await fetch(`/api/data/${path}`, { cache: "no-store" });
  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }
  if (!response.ok) {
    const message = (data && (data.detail || data.error)) || `Request failed (${response.status})`;
    throw new Error(message);
  }
  return data ?? {};
}

function formatToday() {
  const now = new Date();
  const weekday = now.toLocaleDateString("en-GB", { weekday: "long" });
  const day = String(now.getDate()).padStart(2, "0");
  const month = now.toLocaleDateString("en-GB", { month: "long" });
  return `${weekday}, ${day} ${month} ${now.getFullYear()}`;
}

function countText(value) {
  const number = Number(value || 0);
  return Number.isFinite(number) ? number.toLocaleString("en-US") : "0";
}

function normalizeStations(payload) {
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload?.stations)) return payload.stations;
  if (Array.isArray(payload?.results)) return payload.results;
  return [];
}

function transferBadge(transfer) {
  const status = String(transfer?.status || "").toLowerCase();
  const proof = String(transfer?.proof_status || "").toLowerCase();
  if (status === "pending" && proof === "verified") return { label: "Verified", tone: "green" };
  if (status === "pending") return { label: "Pending", tone: "amber" };
  if (status === "manual_review") return { label: "Manual review", tone: "amber" };
  if (["approved", "verified", "completed", "settled"].includes(status)) return { label: "Approved", tone: "green" };
  if (status === "rejected") return { label: "Rejected", tone: "red" };
  const label = status ? status.replace(/_/g, " ") : "unknown";
  return { label: label.charAt(0).toUpperCase() + label.slice(1), tone: "grey" };
}

export default function HomeWorkspace() {
  const router = useRouter();
  const aliveRef = useRef(true);

  const [me, setMe] = useState(null);
  const [meError, setMeError] = useState("");
  const [dateText, setDateText] = useState("");

  const [dashboard, setDashboard] = useState(null);
  const [dashLoading, setDashLoading] = useState(true);
  const [dashError, setDashError] = useState("");

  const [stock, setStock] = useState([]);
  const [categoryMap, setCategoryMap] = useState({});
  const [stockLoading, setStockLoading] = useState(true);
  const [stockError, setStockError] = useState("");

  const [stations, setStations] = useState([]);
  const [stationsLoading, setStationsLoading] = useState(true);
  const [stationsError, setStationsError] = useState("");

  const [refreshing, setRefreshing] = useState(false);

  const loadMe = useCallback(async () => {
    try {
      const data = await fetchJson("me");
      if (!aliveRef.current) return;
      setMe(data);
      setMeError("");
    } catch (err) {
      if (!aliveRef.current) return;
      setMeError(err?.message || "Could not load the signed-in user.");
    }
  }, []);

  const loadDashboard = useCallback(async (quiet = false) => {
    if (!quiet) {
      setDashLoading(true);
      setDashError("");
    }
    try {
      const data = await fetchJson("dashboard");
      if (!aliveRef.current) return;
      setDashboard(data);
      setDashError("");
    } catch (err) {
      if (!aliveRef.current) return;
      if (!quiet) setDashError(err?.message || "Could not load the dashboard.");
    } finally {
      if (aliveRef.current && !quiet) setDashLoading(false);
    }
  }, []);

  const loadStock = useCallback(async (quiet = false) => {
    if (!quiet) {
      setStockLoading(true);
      setStockError("");
    }
    try {
      const [stockResult, productsResult] = await Promise.allSettled([
        fetchJson("stock"),
        fetchJson("products?all=1"),
      ]);
      if (!aliveRef.current) return;
      if (stockResult.status === "rejected") throw stockResult.reason;
      const rows = Array.isArray(stockResult.value?.results) ? stockResult.value.results : [];
      setStock(rows);
      if (productsResult.status === "fulfilled") {
        const map = {};
        for (const item of productsResult.value?.results || []) {
          if (item?.code != null) map[item.code] = clean(item.category);
        }
        setCategoryMap(map);
      }
      setStockError("");
    } catch (err) {
      if (!aliveRef.current) return;
      if (!quiet) setStockError(err?.message || "Could not load stock.");
    } finally {
      if (aliveRef.current && !quiet) setStockLoading(false);
    }
  }, []);

  const loadStations = useCallback(async (quiet = false) => {
    if (!quiet) {
      setStationsLoading(true);
      setStationsError("");
    }
    try {
      const data = await fetchJson("stations");
      if (!aliveRef.current) return;
      setStations(normalizeStations(data));
      setStationsError("");
    } catch (err) {
      if (!aliveRef.current) return;
      if (!quiet) setStationsError(err?.message || "Could not load stations.");
    } finally {
      if (aliveRef.current && !quiet) setStationsLoading(false);
    }
  }, []);

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
    };
  }, []);

  // Date is computed after mount so server HTML and client HTML always match.
  useEffect(() => {
    setDateText(formatToday());
  }, []);

  useEffect(() => {
    loadMe();
    loadDashboard(false);
    loadStock(false);
    loadStations(false);
  }, [loadMe, loadDashboard, loadStock, loadStations]);

  useEffect(() => {
    let debounce = null;
    const poll = setInterval(() => {
      loadStations(true);
    }, 20000);

    function onLive(event) {
      const type = String(event?.detail?.type || "");
      if (!LIVE_EVENT.test(type)) return;
      if (debounce) clearTimeout(debounce);
      debounce = setTimeout(() => {
        debounce = null;
        loadDashboard(true);
        loadStock(true);
        loadStations(true);
      }, 600);
    }

    window.addEventListener("yosi:live", onLive);
    return () => {
      clearInterval(poll);
      if (debounce) clearTimeout(debounce);
      window.removeEventListener("yosi:live", onLive);
    };
  }, [loadDashboard, loadStock, loadStations]);

  const refreshAll = useCallback(async () => {
    setRefreshing(true);
    try {
      await Promise.allSettled([
        loadMe(),
        loadDashboard(false),
        loadStock(false),
        loadStations(false),
      ]);
    } finally {
      if (aliveRef.current) setRefreshing(false);
    }
  }, [loadMe, loadDashboard, loadStock, loadStations]);

  const handleLogout = useCallback(async () => {
    try {
      await fetch("/api/logout", { method: "POST" });
    } catch {
      /* still leave the workspace even if the request failed */
    }
    router.push("/login");
    router.refresh();
  }, [router]);

  const goStock = useCallback(
    (code) => {
      router.push(`/stock?product=${encodeURIComponent(code)}`);
    },
    [router],
  );

  const sortedStock = useMemo(() => {
    return stock
      .map((row) => ({
        ...row,
        _category: clean(row.category) || categoryMap[row.code] || "Uncategorized",
      }))
      .sort(
        (a, b) =>
          a._category.localeCompare(b._category) ||
          clean(a.name).localeCompare(clean(b.name)) ||
          String(a.code).localeCompare(String(b.code)),
      );
  }, [stock, categoryMap]);

  const totals = dashboard?.range_totals || {};
  const counts = dashboard?.counts || {};
  const proofs = dashboard?.proofs || null;
  const pendingTransfers = Array.isArray(dashboard?.pending_transfers) ? dashboard.pending_transfers : [];
  const hasDashboard = Boolean(dashboard);

  const userName = me
    ? clean(me.name) || clean(me.username) || "Unknown user"
    : meError
      ? "Unavailable"
      : "…";

  const statHint = (text) => (hasDashboard ? text : dashLoading ? "Loading…" : "Unavailable");
  const countValue = (value) => (hasDashboard ? countText(value) : "—");
  const proofValue = (value) => (hasDashboard ? countText(value) : "—");
  const failedProofs = Number(proofs?.failed || 0);
  const onlineCount = stations.filter((station) => Boolean(station.online)).length;

  return (
    <div className="ws">
      <Ribbon>
        <RibbonButton
          icon="refreshSales"
          label="Refresh"
          onClick={refreshAll}
          busy={refreshing}
          title="Reload dashboard, stock and stations"
        />
        <RibbonButton chrome="logout" label="Logout" onClick={handleLogout} title="Sign out" />
      </Ribbon>

      <div className="ws-body">
        <div className="ws-head">
          <div>
            <h1 className="ws-title">Home</h1>
            <p className="ws-sub">Today&apos;s sales, stock on hand and the studio connection at a glance.</p>
          </div>
        </div>

        {dashError && !dashboard ? (
          <div className="ws-banner err">
            <span className="ws-grow">{dashError}</span>
            <button type="button" className="btnx sm" onClick={() => loadDashboard(false)} disabled={dashLoading}>
              Retry
            </button>
          </div>
        ) : null}

        {/* 1. Welcome panel */}
        <div className="ws-card wsh-welcome">
          <div className="wsh-welcome-head">
            <div className="wsh-welcome-copy">
              <h2 className="wsh-welcome-title">WELCOME TO YOSI PHOTO STUDIO</h2>
              <p className="wsh-welcome-line">
                Logged-in user: <strong>{userName}</strong>
              </p>
              <p className="wsh-welcome-line">
                Current date: <strong>{dateText || "…"}</strong>
              </p>
              {meError ? <p className="wsh-welcome-note">{meError}</p> : null}
            </div>
            <div className="wsh-welcome-actions">
              <button type="button" className="btnx sm" onClick={refreshAll} disabled={refreshing}>
                {refreshing ? "Refreshing…" : "Refresh"}
              </button>
              <button type="button" className="btnx sm" onClick={handleLogout}>
                Logout
              </button>
            </div>
          </div>
        </div>

        {/* 2. KPI strip */}
        <div className="ws-stats wsh-kpis">
          <div className="ws-stat">
            <div className="ws-stat-label">Sales</div>
            <div className="ws-stat-value">{hasDashboard ? money(totals.sales_total) : "—"}</div>
            <div className="ws-stat-hint">{statHint(`${countText(totals.sales_count)} invoice(s) · today`)}</div>
          </div>
          <div className="ws-stat">
            <div className="ws-stat-label">Collected</div>
            <div className="ws-stat-value">
              {hasDashboard ? money(totals.collected ?? totals.cash_collected) : "—"}
            </div>
            <div className="ws-stat-hint">
              {statHint(
                `Cash ${money(totals.cash_collected)} · Bank ${money(totals.bank_collected)} · Costs ${money(totals.costs)}`,
              )}
            </div>
          </div>
          <div className="ws-stat">
            <div className="ws-stat-label">Outstanding credit</div>
            <div className="ws-stat-value">{hasDashboard ? money(totals.outstanding ?? totals.credit) : "—"}</div>
            <div className="ws-stat-hint">
              {statHint(`All time · ${countText(totals.outstanding_count)} invoice(s)`)}
            </div>
          </div>
          <div className="ws-stat">
            <div className="ws-stat-label">This month</div>
            <div className="ws-stat-value">{hasDashboard ? money(counts.month_sales) : "—"}</div>
            <div className="ws-stat-hint">{statHint(`${countText(counts.vouchers)} invoices in total`)}</div>
          </div>
        </div>

        {/* 3. Main two-column layout */}
        <div className="ws-cols side">
          {/* LEFT: Current Stock Balance */}
          <section className="ws-card">
            <div className="wsh-card-head">
              <h2 className="wsh-card-title">Current Stock Balance</h2>
              <span className="wsh-card-count">{sortedStock.length} item(s)</span>
            </div>
            <div className="ws-grid-wrap wsh-stock-wrap">
              <table className="ws-grid">
                <thead>
                  <tr>
                    <th>Category</th>
                    <th>Product</th>
                    <th className="num">Quantity</th>
                  </tr>
                </thead>
                <tbody>
                  {stockLoading && !stock.length ? (
                    <tr>
                      <td colSpan={3}>
                        <div className="wsh-empty-cell">Loading stock…</div>
                      </td>
                    </tr>
                  ) : null}
                  {!stockLoading && stockError && !stock.length ? (
                    <tr>
                      <td colSpan={3}>
                        <div className="wsh-empty-cell">
                          {stockError}{" "}
                          <button type="button" className="btnx sm" onClick={() => loadStock(false)}>
                            Retry
                          </button>
                        </div>
                      </td>
                    </tr>
                  ) : null}
                  {!stockLoading && !stockError && !sortedStock.length ? (
                    <tr>
                      <td colSpan={3}>
                        <div className="wsh-empty-cell">No stock records yet.</div>
                      </td>
                    </tr>
                  ) : null}
                  {sortedStock.map((row) => (
                    <tr
                      key={row.code}
                      className="clickable"
                      tabIndex={0}
                      title={`Open stock for ${clean(row.name) || row.code}`}
                      onClick={() => goStock(row.code)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") {
                          event.preventDefault();
                          goStock(row.code);
                        }
                      }}
                    >
                      <td>{row._category}</td>
                      <td>{clean(row.name) || clean(row.code)}</td>
                      <td className={`num ${Number(row.quantity) < 0 ? "value-neg" : ""}`}>
                        {qty(row.quantity)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {stockError && stock.length ? (
              <div className="wsh-inline-err">
                <span className="ws-grow">Could not refresh stock: {stockError}</span>
                <button type="button" className="btnx sm" onClick={() => loadStock(false)} disabled={stockLoading}>
                  Retry
                </button>
              </div>
            ) : null}
          </section>

          {/* RIGHT: transfers, studio, record counts */}
          <div className="ws-stack">
            {/* a) Transfers waiting for approval */}
            <section className="ws-card">
              <div className="wsh-card-head">
                <h2 className="wsh-card-title">Transfers waiting for approval</h2>
                <span className="wsh-card-count">{pendingTransfers.length} waiting</span>
              </div>
              {!hasDashboard ? (
                <div className="wsh-empty-note">
                  {dashLoading
                    ? "Loading transfers…"
                    : "Transfers are unavailable right now."}
                </div>
              ) : pendingTransfers.length ? (
                <div className="ws-grid-wrap">
                  <table className="ws-grid wsh-compact">
                    <thead>
                      <tr>
                        <th className="num">Amount</th>
                        <th>Cashier</th>
                        <th>Submitted</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pendingTransfers.map((transfer) => {
                        const badge = transferBadge(transfer);
                        return (
                          <tr
                            key={transfer.id}
                            className="clickable"
                            title={`Review transfer #${transfer.id}`}
                            onClick={() => router.push(`/transfers?transfer=${encodeURIComponent(transfer.id)}`)}
                          >
                            <td className="num code">{money(transfer.amount)}</td>
                            <td>{clean(transfer.submitted_by) || "-"}</td>
                            <td className="muted">{shortDate(transfer.created_at)}</td>
                            <td>
                              <span className={`badgex ${badge.tone}`}>{badge.label}</span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="wsh-empty-note">No transfer is waiting. Everything is settled.</div>
              )}
            </section>

            {/* b) Studio + c) counts */}
            <section className="ws-card">
              <div className="wsh-card-head">
                <h2 className="wsh-card-title">Studio</h2>
                {stations.length ? (
                  <span className="wsh-card-count">
                    {onlineCount}/{stations.length} online
                  </span>
                ) : null}
              </div>

              {stations.length ? (
                <div className="ws-grid-wrap">
                  <table className="ws-grid wsh-compact">
                    <thead>
                      <tr>
                        <th>Station</th>
                        <th>Name</th>
                        <th>Status</th>
                        <th>Last sync</th>
                        <th className="num">Pending</th>
                      </tr>
                    </thead>
                    <tbody>
                      {stations.map((station, index) => {
                        const code = station?.station_id ?? station?.code ?? station?.id ?? `S${index + 1}`;
                        const online = Boolean(station?.online);
                        const lastSync = station?.last_sync_at || station?.last_sync || null;
                        const pending = Number(station?.pending ?? station?.pending_records ?? 0) || 0;
                        return (
                          <tr key={String(code)}>
                            <td className="code">{clean(code)}</td>
                            <td>{clean(station?.name) || "Shop PC"}</td>
                            <td>
                              <span className={`wsh-status ${online ? "on" : "off"}`}>
                                <span className={`dot ${online ? "on" : "off"}`} />
                                {online ? "Online" : "Offline"}
                              </span>
                            </td>
                            <td className="muted" title={lastSync ? dateTime(lastSync) : "Never synced"}>
                              {relativeTime(lastSync)}
                            </td>
                            <td className="num">{pending}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : stationsError ? (
                <div className="wsh-empty-note">
                  Could not load stations: {stationsError}{" "}
                  <button type="button" className="btnx sm" onClick={() => loadStations(false)}>
                    Retry
                  </button>
                </div>
              ) : (
                <div className="wsh-empty-note">
                  {stationsLoading ? "Loading stations…" : "The desktop app has not synced yet."}
                </div>
              )}

              {stationsError && stations.length ? (
                <div className="wsh-inline-err">
                  <span className="ws-grow">Could not refresh stations: {stationsError}</span>
                  <button
                    type="button"
                    className="btnx sm"
                    onClick={() => loadStations(false)}
                    disabled={stationsLoading}
                  >
                    Retry
                  </button>
                </div>
              ) : null}

              <div className="wsh-ministats">
                <div className="wsh-ministat">
                  <span className="ws-stat-label">Verified proofs</span>
                  <span className="wsh-ministat-value">{proofValue(proofs?.verified)}</span>
                </div>
                <div className="wsh-ministat">
                  <span className="ws-stat-label">Unused proofs</span>
                  <span className="wsh-ministat-value">{proofValue(proofs?.unused)}</span>
                </div>
                <div className="wsh-ministat">
                  <span className="ws-stat-label">Needs review</span>
                  <span className={`wsh-ministat-value ${hasDashboard && failedProofs > 0 ? "wsh-warn" : ""}`}>
                    {proofValue(proofs?.failed)}
                  </span>
                </div>
              </div>

              <div className="wsh-counts">
                <div className="wsh-count">
                  <span className="ws-stat-label">Invoices</span>
                  <span className="wsh-count-value">{countValue(counts.vouchers)}</span>
                </div>
                <div className="wsh-count">
                  <span className="ws-stat-label">Customers</span>
                  <span className="wsh-count-value">{countValue(counts.customers)}</span>
                </div>
                <div className="wsh-count">
                  <span className="ws-stat-label">Products</span>
                  <span className="wsh-count-value">{countValue(counts.products)}</span>
                </div>
              </div>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
