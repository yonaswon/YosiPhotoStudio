"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

import DocumentTabs from "./DocumentTabs";
import Sidebar from "./Sidebar";
import StatusStrip from "./StatusStrip";
import TitleBar from "./TitleBar";
import { TabsProvider } from "./TabsProvider";

const COLLAPSE_KEY = "yosi.sidebarRail.v1";

/** Client frame of the Admin Yosi Studio Controller web app. */
export default function AppShell({ user, company, children }) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    try {
      setCollapsed(localStorage.getItem(COLLAPSE_KEY) === "1");
    } catch {
      /* ignore */
    }
  }, []);

  // close the mobile drawer whenever the route changes
  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  // lock body scroll while the mobile drawer is open
  useEffect(() => {
    if (!mobileOpen) return undefined;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [mobileOpen]);

  function toggleSidebar() {
    if (typeof window !== "undefined" && window.matchMedia("(max-width: 900px)").matches) {
      setMobileOpen((value) => !value);
      return;
    }
    setCollapsed((value) => {
      const next = !value;
      try {
        localStorage.setItem(COLLAPSE_KEY, next ? "1" : "0");
      } catch {
        /* ignore */
      }
      return next;
    });
  }

  return (
    <TabsProvider>
      <div className={`app-shell ${collapsed ? "rail" : ""}`}>
        <TitleBar user={user} onMenu={toggleSidebar} />
        <DocumentTabs />
        <div className="app-body">
          <Sidebar
            company={company}
            collapsed={collapsed}
            mobileOpen={mobileOpen}
            onNavigate={() => setMobileOpen(false)}
            onCloseMobile={() => setMobileOpen(false)}
          />
          {mobileOpen ? <button type="button" className="app-sidebar-backdrop" aria-label="Close navigation" onClick={() => setMobileOpen(false)} /> : null}
          <main className="app-main" id="main-content">
            {children}
          </main>
        </div>
        <StatusStrip />
      </div>
    </TabsProvider>
  );
}
