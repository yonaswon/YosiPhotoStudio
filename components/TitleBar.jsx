"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import ChromeIcon from "./ChromeIcon";
import StudioIcon from "./StudioIcon";
import { eventDetail, eventLabel } from "../lib/events";
import { dateTime, money, relativeTime, shortDate } from "../lib/format";

async function getJson(url) {
  try {
    const response = await fetch(url, { cache: "no-store" });
    const data = await response.json().catch(() => null);
    return { ok: response.ok, status: response.status, data };
  } catch {
    return { ok: false, status: 0, data: null };
  }
}

async function runSearch(term) {
  const direct = await getJson(`/api/data/search?q=${encodeURIComponent(term)}`);
  if (direct.ok && direct.data && (direct.data.invoices || direct.data.products || direct.data.customers)) {
    return direct.data;
  }
  // Fallback for a server that does not have /api/search yet.
  const [salesRes, customersRes, productsRes] = await Promise.all([
    getJson(`/api/data/sales?q=${encodeURIComponent(term)}&page_size=5`),
    getJson(`/api/data/customers?q=${encodeURIComponent(term)}&page_size=5`),
    getJson("/api/data/products?all=1"),
  ]);
  const needle = term.toLowerCase();
  const products = (productsRes.data?.results || [])
    .filter((p) => `${p.code} ${p.name}`.toLowerCase().includes(needle))
    .slice(0, 5)
    .map((p) => ({ code: p.code, name: p.name, price: p.price }));
  return {
    invoices: (salesRes.data?.results || []).slice(0, 5),
    customers: customersRes.data?.results || [],
    products,
  };
}

function SearchDialog({ open, onClose }) {
  const router = useRouter();
  const [term, setTerm] = useState("");
  const [results, setResults] = useState(null);
  const [busy, setBusy] = useState(false);
  const timerRef = useRef(null);
  const inputRef = useRef(null);
  const closeRef = useRef(onClose);

  useEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) return undefined;
    setTerm("");
    setResults(null);
    const timer = setTimeout(() => inputRef.current?.focus(), 30);
    function onKey(event) {
      if (event.key === "Escape") closeRef.current?.();
    }
    document.addEventListener("keydown", onKey);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  useEffect(() => {
    clearTimeout(timerRef.current);
    const q = term.trim();
    if (q.length < 2) {
      setResults(null);
      setBusy(false);
      return undefined;
    }
    setBusy(true);
    timerRef.current = setTimeout(async () => {
      const data = await runSearch(q);
      setResults(data);
      setBusy(false);
    }, 280);
    return () => clearTimeout(timerRef.current);
  }, [term]);

  if (!open) return null;

  function go(href) {
    onClose?.();
    router.push(href);
  }

  const invoices = results?.invoices || [];
  const customers = results?.customers || [];
  const products = results?.products || [];
  const hasAny = invoices.length || customers.length || products.length;

  return (
    <div className="dlg-layer search-layer" role="presentation">
      <div className="dlg-backdrop" aria-hidden="true" onMouseDown={(event) => event.target === event.currentTarget && onClose?.()} />
      <div className="dlg dlg-md search-dlg" role="dialog" aria-modal="true" aria-label="Search">
        <div className="search-input-row">
          <ChromeIcon name="search" size={18} />
          <input
            ref={inputRef}
            className="search-input"
            value={term}
            onChange={(event) => setTerm(event.target.value)}
            placeholder="Search invoice, customer or product…"
            aria-label="Search invoice, customer or product"
          />
          <button type="button" className="dlg-close" onClick={onClose} aria-label="Close search">
            <ChromeIcon name="close" size={16} />
          </button>
        </div>
        <div className="search-results">
          {term.trim().length < 2 ? (
            <div className="search-hint">Type at least 2 characters. Invoices open in the Sales screen.</div>
          ) : busy && !results ? (
            <div className="search-hint">Searching…</div>
          ) : !hasAny ? (
            <div className="search-hint">No invoice, customer or product matched “{term.trim()}”.</div>
          ) : (
            <>
              {invoices.length ? (
                <section className="search-section">
                  <h3>Invoices</h3>
                  {invoices.map((row) => (
                    <button key={row.public_id || row.code} type="button" className="search-row" onClick={() => go(`/sales?invoice=${encodeURIComponent(row.public_id)}`)}>
                      <span className="code">{row.code}</span>
                      <span className="search-row-main">{row.consignee || "Walk-in customer"}</span>
                      <span className="muted">{shortDate(row.issued_at)}</span>
                      <span className="num">{money(row.grand_total)}</span>
                    </button>
                  ))}
                </section>
              ) : null}
              {customers.length ? (
                <section className="search-section">
                  <h3>Customers</h3>
                  {customers.map((row) => (
                    <button key={row.public_id || row.name} type="button" className="search-row" onClick={() => go(`/sales?q=${encodeURIComponent(row.name)}`)}>
                      <span className="search-row-main">{row.name}</span>
                      <span className="muted">{row.phone || ""}</span>
                    </button>
                  ))}
                </section>
              ) : null}
              {products.length ? (
                <section className="search-section">
                  <h3>Products</h3>
                  {products.map((row) => (
                    <button key={row.code} type="button" className="search-row" onClick={() => go(`/products?q=${encodeURIComponent(row.code)}`)}>
                      <span className="code">{row.code}</span>
                      <span className="search-row-main">{row.name}</span>
                      <span className="num">{money(row.price)}</span>
                    </button>
                  ))}
                </section>
              ) : null}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default function TitleBar({ user, onMenu }) {
  const router = useRouter();
  const [live, setLive] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [userOpen, setUserOpen] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const [events, setEvents] = useState([]);
  const [unread, setUnread] = useState(0);
  const [eventsBusy, setEventsBusy] = useState(false);
  const userRef = useRef(null);
  const bellRef = useRef(null);

  // live socket state
  useEffect(() => {
    function onLive(event) {
      const payload = event.detail || {};
      if (payload.type === "socket.status") {
        setLive(Boolean(payload.data?.online));
        return;
      }
      if (payload.type === "ready") {
        setLive(true);
        return;
      }
      setLive(true);
      if (!bellOpen) setUnread((count) => Math.min(99, count + 1));
    }
    window.addEventListener("yosi:live", onLive);
    return () => window.removeEventListener("yosi:live", onLive);
  }, [bellOpen]);

  // Ctrl+K / Cmd+K search
  useEffect(() => {
    function onKey(event) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setSearchOpen(true);
      }
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  // close popovers on outside click
  useEffect(() => {
    function onDown(event) {
      if (userRef.current && !userRef.current.contains(event.target)) setUserOpen(false);
      if (bellRef.current && !bellRef.current.contains(event.target)) setBellOpen(false);
    }
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, []);

  const loadEvents = useCallback(async () => {
    setEventsBusy(true);
    const response = await getJson("/api/data/events?latest=1&limit=20");
    setEventsBusy(false);
    if (response.ok && response.data) {
      const rows = Array.isArray(response.data.events) ? response.data.events : Array.isArray(response.data) ? response.data : [];
      setEvents([...rows].reverse());
      setUnread(0);
    }
  }, []);

  function toggleBell() {
    const next = !bellOpen;
    setBellOpen(next);
    setUserOpen(false);
    if (next) loadEvents();
  }

  async function logout() {
    try {
      await fetch("/api/logout", { method: "POST" });
    } catch {
      /* ignore */
    }
    router.push("/login");
    router.refresh();
  }

  const roleLabel = user?.role === "employee" ? "Employee" : "Admin";

  return (
    <header className="app-titlebar">
      <button type="button" className="app-icon-btn app-menu-btn" onClick={onMenu} aria-label="Toggle navigation" title="Menu">
        <ChromeIcon name="menu" size={20} />
      </button>
      <Link href="/" className="app-brand" aria-label="Admin Yosi Studio Controller — Home">
        <span className="app-brand-mark">
          <StudioIcon name="products" size={20} />
        </span>
        <span className="app-brand-text">
          <span className="app-brand-name">Admin Yosi Studio Controller</span>
          <span className="app-brand-sub">Yosi Photo Studio</span>
        </span>
      </Link>

      <div className="app-titlebar-fill" />

      <button type="button" className="app-search-trigger" onClick={() => setSearchOpen(true)} title="Search (Ctrl+K)">
        <ChromeIcon name="search" size={16} />
        <span className="app-search-text">Search…</span>
        <kbd>Ctrl K</kbd>
      </button>

      <span className={`app-live-pill ${live ? "on" : "off"}`} title={live ? "Live updates connected" : "Live updates reconnecting — polling"} aria-label={live ? "Live" : "Offline"}>
        <span className="dot" />
        <span className="app-live-text">{live ? "Live" : "Polling"}</span>
      </span>

      <div className="app-pop-wrap" ref={bellRef}>
        <button type="button" className="app-icon-btn" onClick={toggleBell} aria-label="Notifications" title="Recent activity">
          <ChromeIcon name="bell" size={19} />
          {unread > 0 ? <span className="app-badge">{unread > 9 ? "9+" : unread}</span> : null}
        </button>
        {bellOpen ? (
          <div className="app-popover bell-popover">
            <div className="app-popover-head">
              <strong>Recent activity</strong>
              <button type="button" className="btnx ghost sm" onClick={loadEvents} disabled={eventsBusy}>
                {eventsBusy ? "Loading…" : "Refresh"}
              </button>
            </div>
            <div className="bell-list">
              {events.length ? (
                events.slice(0, 12).map((event) => (
                  <div key={event.id} className="bell-item">
                    <span className="bell-type">{eventLabel(event.type)}</span>
                    <span className="bell-detail">{eventDetail(event.type, event.data)}</span>
                    <span className="bell-time" title={dateTime(event.at)}>{relativeTime(event.at)}</span>
                  </div>
                ))
              ) : (
                <div className="bell-empty">{eventsBusy ? "Loading activity…" : "No activity yet."}</div>
              )}
            </div>
            <div className="app-popover-foot">
              <Link href="/changes" onClick={() => setBellOpen(false)} className="linkx">Open Latest changes</Link>
            </div>
          </div>
        ) : null}
      </div>

      <div className="app-pop-wrap" ref={userRef}>
        <button type="button" className="app-user-btn" onClick={() => { setUserOpen((value) => !value); setBellOpen(false); }} aria-haspopup="menu" aria-expanded={userOpen}>
          <span className="app-avatar" aria-hidden="true">{(user?.name || user?.username || "A").slice(0, 1).toUpperCase()}</span>
          <span className="app-user-copy">
            <span className="app-user-name">{user?.name || user?.username || "Admin"}</span>
            <span className="app-user-role">{roleLabel}</span>
          </span>
          <ChromeIcon name="chevronDown" size={13} />
        </button>
        {userOpen ? (
          <div className="app-popover user-popover" role="menu">
            <div className="user-pop-head">
              <strong>{user?.name || user?.username}</strong>
              <span>{user?.username} · {roleLabel}</span>
            </div>
            <Link href="/change-password" className="app-menu-row" role="menuitem" onClick={() => setUserOpen(false)}>
              <ChromeIcon name="lock" size={15} /> Change Password
            </Link>
            <Link href="/integrations" className="app-menu-row" role="menuitem" onClick={() => setUserOpen(false)}>
              <ChromeIcon name="gear" size={15} /> Integrations
            </Link>
            <div className="rb-menu-sep" />
            <button type="button" className="app-menu-row" role="menuitem" onClick={logout}>
              <ChromeIcon name="logout" size={15} /> Sign out
            </button>
          </div>
        ) : null}
      </div>

      <SearchDialog open={searchOpen} onClose={() => setSearchOpen(false)} />
    </header>
  );
}
