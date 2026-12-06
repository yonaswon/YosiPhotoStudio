"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { isActive, mobilePrimary, navGroups, pageLabel } from "../lib/nav";

function MenuIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4 7h16M4 12h16M4 17h16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function MoreIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="5" cy="12" r="1.6" fill="currentColor" />
      <circle cx="12" cy="12" r="1.6" fill="currentColor" />
      <circle cx="19" cy="12" r="1.6" fill="currentColor" />
    </svg>
  );
}

export default function MobileChrome({ company, initialStation }) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [online, setOnline] = useState(
    initialStation && typeof initialStation.online === "boolean" ? initialStation.online : null,
  );
  const [stationName, setStationName] = useState(initialStation?.name || "Shop PC");
  const title = pageLabel(pathname);
  const moreActive = !mobilePrimary.some((item) => isActive(pathname, item.href));

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) return undefined;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [open]);

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia("(max-width: 760px)").matches) {
      return undefined;
    }
    let mounted = true;
    let retries = 0;
    let retryTimer = 0;
    async function loadStation() {
      try {
        const response = await fetch("/api/data/stations", { cache: "no-store" });
        const data = await response.json();
        const list = data.stations || (Array.isArray(data) ? data : []);
        if (!mounted) return;
        retries = 0;
        setOnline(Boolean(list[0]?.online));
        if (list[0]?.name) setStationName(list[0].name);
      } catch {
        if (mounted && retries < 2) {
          retries += 1;
          retryTimer = window.setTimeout(loadStation, 4000);
        }
      }
    }
    loadStation();
    const timer = setInterval(loadStation, 30000);
    return () => {
      mounted = false;
      clearInterval(timer);
      clearTimeout(retryTimer);
    };
  }, []);

  async function logout() {
    await fetch("/api/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  return (
    <>
      <header className="mobile-topbar">
        <button type="button" className="mobile-menu-button" onClick={() => setOpen(true)} aria-label="Open menu">
          <MenuIcon />
        </button>
        <div className="mobile-brand">
          <div className="brand-mark">YP</div>
          <div className="mobile-brand-copy">
            <span className="brand-name">Yosi Studio</span>
            <span className="brand-sub">{title}</span>
          </div>
        </div>
        <span
          className={`dot ${online === null ? "idle" : online ? "on" : "off"}`}
          title={online === null ? "Checking shop PC" : `${stationName} ${online ? "online" : "offline"}`}
          aria-label={online === null ? "Checking shop PC" : `${stationName} ${online ? "online" : "offline"}`}
        />
      </header>

      <nav className="mobile-tabbar" aria-label="Primary navigation">
        {mobilePrimary.map((item) => {
          const active = isActive(pathname, item.href);
          return (
            <Link key={item.href} href={item.href} className={`mobile-tab ${active ? "active" : ""}`} aria-current={active ? "page" : undefined}>
              <img src={`/studio-icons/${item.icon}`} alt="" />
              <span>{item.label}</span>
            </Link>
          );
        })}
        <button
          type="button"
          className={`mobile-tab ${open || moreActive ? "active" : ""}`}
          onClick={() => setOpen(true)}
          aria-label="Open all sections"
        >
          <MoreIcon />
          <span>More</span>
        </button>
      </nav>

      {open ? (
        <div className="mobile-sheet-layer">
          <button type="button" className="mobile-sheet-backdrop" aria-label="Close menu" onClick={() => setOpen(false)} />
          <aside className="mobile-sheet" role="dialog" aria-modal="true" aria-label="All sections">
            <header className="mobile-sheet-head">
              <div className="brand side-brand">
                <div className="brand-mark">YP</div>
                <div>
                  <div className="brand-name">Yosi Studio</div>
                  <div className="brand-sub">Admin console</div>
                </div>
              </div>
              <button type="button" className="mobile-sheet-close" onClick={() => setOpen(false)} aria-label="Close menu">
                ×
              </button>
            </header>

            <div className="mobile-sheet-body">
              {navGroups.map((group) => (
                <section key={group.label} className="mobile-nav-group">
                  <div className="mobile-nav-label">{group.label}</div>
                  <div className="mobile-nav-items">
                    {group.items.map((item) => {
                      const active = isActive(pathname, item.href);
                      return (
                        <Link
                          key={item.href}
                          href={item.href}
                          className={`mobile-nav-item ${active ? "active" : ""}`}
                          onClick={() => setOpen(false)}
                          aria-current={active ? "page" : undefined}
                        >
                          <img src={`/studio-icons/${item.icon}`} alt="" />
                          <span>{item.label}</span>
                        </Link>
                      );
                    })}
                  </div>
                </section>
              ))}
            </div>

            <footer className="mobile-sheet-footer">
              <div>
                <div className="brand-sub">Signed in to</div>
                <div className="mobile-company">{company || "Yosi Photo Studio"}</div>
              </div>
              <button className="btn ghost" type="button" onClick={logout}>Sign out</button>
            </footer>
          </aside>
        </div>
      ) : null}
    </>
  );
}
