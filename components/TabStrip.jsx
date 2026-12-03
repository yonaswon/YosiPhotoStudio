"use client";

import { usePathname, useRouter } from "next/navigation";

import { useTabs } from "./TabsProvider";

export default function TabStrip() {
  const { tabs, closeTab } = useTabs();
  const pathname = usePathname();
  const router = useRouter();

  return (
    <div className="doc-tabs">
      {tabs.map((tab) => (
        <div
          key={tab.href}
          className={`doc-tab ${pathname === tab.href ? "active" : ""}`}
          onClick={() => router.push(tab.href)}
          onAuxClick={(event) => {
            if (event.button === 1) closeTab(tab.href);
          }}
        >
          <span className="doc-tab-label">{tab.label}</span>
          {tab.href !== "/" ? (
            <button
              type="button"
              className="doc-tab-close"
              aria-label={`Close ${tab.label}`}
              onClick={(event) => {
                event.stopPropagation();
                closeTab(tab.href);
              }}
            >
              ×
            </button>
          ) : null}
        </div>
      ))}
      <div className="doc-tabs-fill" />
    </div>
  );
}
