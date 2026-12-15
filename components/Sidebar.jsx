"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import ChromeIcon from "./ChromeIcon";
import StudioIcon from "./StudioIcon";
import { isActive, navGroups } from "../lib/nav";

const GROUP_KEY = "yosi.sideGroups.v1";

/** Desktop controller sidebar: Main / Reports / Settings (+ More). */
export default function Sidebar({ company, collapsed = false, mobileOpen = false, onNavigate, onCloseMobile }) {
  const pathname = usePathname();
  const [closed, setClosed] = useState({});
  const [pendingTransfers, setPendingTransfers] = useState(0);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(GROUP_KEY) || "{}");
      if (saved && typeof saved === "object") setClosed(saved);
    } catch {
      /* ignore */
    }
  }, []);

  function toggleGroup(key) {
    setClosed((current) => {
      const next = { ...current, [key]: !current[key] };
      try {
        localStorage.setItem(GROUP_KEY, JSON.stringify(next));
      } catch {
        /* ignore */
      }
      return next;
    });
  }

  useEffect(() => {
    let stopped = false;
    async function loadPending() {
      try {
        const response = await fetch("/api/data/transfers/summary", { cache: "no-store" });
        const data = await response.json();
        if (!stopped && response.ok) setPendingTransfers(Number(data.pending_count || 0));
      } catch {
        /* ignore */
      }
    }
    loadPending();
    const timer = setInterval(loadPending, 30000);
    function onLive(event) {
      const type = String(event.detail?.type || "");
      if (type.startsWith("transfer.")) loadPending();
    }
    window.addEventListener("yosi:live", onLive);
    return () => {
      stopped = true;
      clearInterval(timer);
      window.removeEventListener("yosi:live", onLive);
    };
  }, []);

  return (
    <>
      <aside
        className={`app-sidebar ${collapsed ? "rail" : ""} ${mobileOpen ? "mobile-open" : ""}`}
        aria-label="Main navigation"
      >
        <div className="app-sidebar-head">
          <span className="app-sidebar-company" title={company || "Yosi Photo Studio"}>{company || "Yosi Photo Studio"}</span>
          <button type="button" className="app-sidebar-close" onClick={onCloseMobile} aria-label="Close navigation">
            <ChromeIcon name="close" size={17} />
          </button>
        </div>

        <nav className="app-side-nav">
          {navGroups.map((group) => {
            const isClosed = Boolean(closed[group.key]);
            return (
              <section key={group.key} className={`app-side-group ${isClosed ? "closed" : ""}`}>
                <button
                  type="button"
                  className="app-side-group-head"
                  onClick={() => toggleGroup(group.key)}
                  aria-expanded={!isClosed}
                  title={collapsed ? group.label : undefined}
                >
                  <span className="app-side-group-icon">
                    <ChromeIcon name={group.headerIcon} size={15} />
                  </span>
                  <span className="app-side-group-label">{group.label}</span>
                  <span className="app-side-group-chevron">
                    <ChromeIcon name={isClosed ? "chevronDown" : "chevronUp"} size={12} />
                  </span>
                </button>
                {!isClosed ? (
                  <div className="app-side-items">
                    {group.items.map((item) => {
                      const active = isActive(pathname, item.href);
                      const badge = item.href === "/transfers" && pendingTransfers > 0 ? pendingTransfers : null;
                      return (
                        <Link
                          key={item.href}
                          href={item.href}
                          className={`app-side-item ${active ? "active" : ""}`}
                          aria-current={active ? "page" : undefined}
                          title={collapsed ? item.label : undefined}
                          onClick={onNavigate}
                        >
                          <span className="app-side-icon">
                            <StudioIcon name={item.icon} size={30} />
                          </span>
                          <span className="app-side-caption">{item.label}</span>
                          {badge ? <span className="app-side-badge" title={`${badge} transfer(s) awaiting review`}>{badge}</span> : null}
                        </Link>
                      );
                    })}
                  </div>
                ) : null}
              </section>
            );
          })}
        </nav>

        <div className="app-sidebar-foot">
          <span className="app-sidebar-foot-text">Yosi Studio Controller</span>
        </div>
      </aside>
    </>
  );
}
