"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";

import { extraTabLabels, tabLabels } from "../lib/nav";

const TabsContext = createContext(null);
const STORAGE_KEY = "yosi.docTabs.v2";
const HOME = { href: "/", label: "Home" };

function labelFor(pathname) {
  const clean = pathname !== "/" ? pathname.replace(/\/+$/, "") : "/";
  if (tabLabels[clean]) return tabLabels[clean];
  if (clean.startsWith("/products/")) return "Product";
  if (clean.startsWith("/sales/")) return "Invoice";
  if (clean.startsWith("/transfers/")) return "Transfer";
  if (extraTabLabels[clean]) return extraTabLabels[clean];
  const last = clean.split("/").filter(Boolean).pop();
  return last ? last.replace(/[-_]/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()) : "Page";
}

function normalize(tabs) {
  const list = Array.isArray(tabs) ? tabs.filter((tab) => tab && typeof tab.href === "string" && tab.href.startsWith("/")) : [];
  const seen = new Set();
  const result = [];
  for (const tab of list) {
    if (seen.has(tab.href)) continue;
    seen.add(tab.href);
    result.push({ href: tab.href, label: tab.label || labelFor(tab.href) });
  }
  if (!seen.has("/")) result.unshift(HOME);
  return result;
}

export function TabsProvider({ children }) {
  const pathname = usePathname();
  const router = useRouter();
  const [tabs, setTabs] = useState([HOME]);
  const [restored, setRestored] = useState(false);
  const lastClosed = useRef(null);
  const tabsRef = useRef(tabs);

  useEffect(() => {
    tabsRef.current = tabs;
  }, [tabs]);

  // restore once
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
      if (Array.isArray(saved) && saved.length) setTabs(normalize(saved));
    } catch {
      /* ignore */
    }
    setRestored(true);
  }, []);

  // persist after restore
  useEffect(() => {
    if (!restored) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(tabs));
    } catch {
      /* ignore */
    }
  }, [tabs, restored]);

  // open or focus the tab for the current route
  useEffect(() => {
    if (!pathname) return;
    const href = pathname !== "/" ? pathname.replace(/\/+$/, "") : "/";
    const label = labelFor(href);
    setTabs((current) => {
      if (current.some((tab) => tab.href === href)) return current;
      return [...current, { href, label }];
    });
  }, [pathname]);

  const closeTab = useCallback(
    (href) => {
      if (href === "/") return;
      const current = tabsRef.current;
      const index = current.findIndex((tab) => tab.href === href);
      if (index < 0) return;
      const next = current.filter((tab) => tab.href !== href);
      lastClosed.current = current[index];
      setTabs(next);
      if (pathname === href) {
        const neighbour = next[Math.min(index, next.length - 1)] || HOME;
        router.push(neighbour.href);
      }
    },
    [pathname, router],
  );

  const closeOthers = useCallback(
    (href) => {
      setTabs((current) => current.filter((tab) => tab.href === "/" || tab.href === href));
      if (pathname !== href && href !== "/") router.push(href);
    },
    [pathname, router],
  );

  const closeAll = useCallback(() => {
    setTabs([HOME]);
    if (pathname !== "/") router.push("/");
  }, [pathname, router]);

  const reopenClosed = useCallback(() => {
    const tab = lastClosed.current;
    if (!tab) return;
    setTabs((current) => (current.some((item) => item.href === tab.href) ? current : [...current, tab]));
    lastClosed.current = null;
    router.push(tab.href);
  }, [router]);

  const value = useMemo(
    () => ({ tabs, activeHref: pathname, closeTab, closeOthers, closeAll, reopenClosed, canReopen: Boolean(lastClosed.current) }),
    [tabs, pathname, closeTab, closeOthers, closeAll, reopenClosed],
  );
  return <TabsContext.Provider value={value}>{children}</TabsContext.Provider>;
}

export function useTabs() {
  const context = useContext(TabsContext);
  return context || { tabs: [HOME], activeHref: "/", closeTab: () => {}, closeOthers: () => {}, closeAll: () => {}, reopenClosed: () => {}, canReopen: false };
}
