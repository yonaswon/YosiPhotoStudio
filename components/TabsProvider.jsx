"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { usePathname, useRouter } from "next/navigation";

const TabsContext = createContext(null);
const STORAGE_KEY = "yosi.openTabs";

const labels = {
  "/": "Home",
  "/daily": "Sales Report",
  "/sales": "Sales",
  "/payments": "Payments",
  "/transfers": "Cash & Transfers",
  "/products": "Products",
  "/stock": "Stock",
  "/categories": "Categories",
  "/batches": "Batches",
  "/purchases": "Purchases",
  "/movements": "Stock movements",
  "/cash": "Cash ledger",
  "/customers": "Customers",
  "/suppliers": "Suppliers",
  "/costs": "Costs",
  "/photos": "Photos",
  "/stations": "Shop PC",
  "/settings": "Preferences",
  "/users": "Users",
};

export function TabsProvider({ children }) {
  const pathname = usePathname();
  const router = useRouter();
  const [tabs, setTabs] = useState([{ href: "/", label: "Home" }]);

  // restore the tab strip once
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
      if (Array.isArray(saved) && saved.length) {
        const filtered = saved.filter((tab) => tab && tab.href && labels[tab.href]);
        if (filtered.length) setTabs(filtered);
      }
    } catch {
      /* ignore */
    }
  }, []);

  // keep storage in sync
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(tabs));
    } catch {
      /* ignore */
    }
  }, [tabs]);

  // open (or focus) the tab for the current route
  useEffect(() => {
    const label = labels[pathname];
    if (!label) return;
    setTabs((current) => {
      if (current.some((tab) => tab.href === pathname)) return current;
      return [...current, { href: pathname, label }];
    });
  }, [pathname]);

  const closeTab = useCallback(
    (href) => {
      setTabs((current) => {
        const index = current.findIndex((tab) => tab.href === href);
        if (index < 0 || href === "/") return current;
        const next = current.filter((tab) => tab.href !== href);
        if (href === pathname) {
          const neighbour = next[Math.min(index, next.length - 1)] || { href: "/" };
          router.push(neighbour.href);
        }
        return next;
      });
    },
    [pathname, router],
  );

  const value = useMemo(() => ({ tabs, closeTab }), [tabs, closeTab]);
  return <TabsContext.Provider value={value}>{children}</TabsContext.Provider>;
}

export function useTabs() {
  const context = useContext(TabsContext);
  return context || { tabs: [{ href: "/", label: "Home" }], closeTab: () => {} };
}
