"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

import ChromeIcon from "./ChromeIcon";
import { useTabs } from "./TabsProvider";

/** Desktop-style document tabs: Home pinned, every other screen closable. */
export default function DocumentTabs() {
  const { tabs, activeHref, closeTab, closeOthers, closeAll, reopenClosed, canReopen } = useTabs();
  const router = useRouter();
  const stripRef = useRef(null);
  const [menuOpen, setMenuOpen] = useState(false);

  // keep the active tab visible when many tabs are open
  useEffect(() => {
    const strip = stripRef.current;
    if (!strip) return;
    const active = strip.querySelector(".app-tab.active");
    if (active && active.scrollIntoView) {
      active.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
  }, [activeHref, tabs.length]);

  useEffect(() => {
    function onDown(event) {
      if (!event.target.closest?.(".app-tabs-more")) setMenuOpen(false);
    }
    if (!menuOpen) return undefined;
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [menuOpen]);

  return (
    <div className="app-tabs-row">
      <div className="app-tabs" ref={stripRef} role="tablist" aria-label="Open screens">
        {tabs.map((tab) => {
          const active = activeHref === tab.href || (tab.href !== "/" && activeHref.startsWith(`${tab.href}/`));
          const closable = tab.href !== "/";
          return (
            <div
              key={tab.href}
              role="tab"
              aria-selected={active}
              tabIndex={0}
              className={`app-tab ${active ? "active" : ""}`}
              onClick={() => router.push(tab.href)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  router.push(tab.href);
                }
              }}
              onAuxClick={(event) => {
                if (event.button === 1 && closable) closeTab(tab.href);
              }}
              title={tab.label}
            >
              <span className="app-tab-label">{tab.label}</span>
              {closable ? (
                <button
                  type="button"
                  className="app-tab-close"
                  aria-label={`Close ${tab.label}`}
                  onClick={(event) => {
                    event.stopPropagation();
                    closeTab(tab.href);
                  }}
                >
                  <ChromeIcon name="close" size={11} />
                </button>
              ) : null}
            </div>
          );
        })}
      </div>
      <div className="app-tabs-fill" />
      <div className="app-tabs-more-wrap">
        <button
          type="button"
          className="app-tabs-more"
          aria-label="Tab options"
          onClick={() => setMenuOpen((value) => !value)}
        >
          <ChromeIcon name="dots" size={16} />
        </button>
        {menuOpen ? (
          <div className="rb-menu right app-tabs-menu" role="menu">
            <button type="button" className="rb-menu-item" onClick={() => { setMenuOpen(false); closeOthers(activeHref); }}>
              Close other tabs
            </button>
            <button type="button" className="rb-menu-item" onClick={() => { setMenuOpen(false); closeAll(); }}>
              Close all tabs
            </button>
            <button type="button" className="rb-menu-item" disabled={!canReopen} onClick={() => { setMenuOpen(false); reopenClosed(); }}>
              Reopen closed tab
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
