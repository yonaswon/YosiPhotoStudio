"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

function decorateTable(table) {
  if (!(table instanceof HTMLTableElement)) return;
  const headers = [...table.querySelectorAll("thead th")].map((cell) => cell.textContent.trim());
  if (!headers.length) return;
  table.classList.add("responsive-table");
  table.querySelectorAll("tbody tr").forEach((row) => {
    [...row.children].forEach((cell, index) => {
      if (!(cell instanceof HTMLTableCellElement) || cell.tagName !== "TD") return;
      if (cell.colSpan > 1) {
        cell.setAttribute("data-label", "");
        return;
      }
      if (headers[index] && !cell.hasAttribute("data-label")) {
        cell.setAttribute("data-label", headers[index]);
      }
    });
  });
}

function decorateAll() {
  document.querySelectorAll(".page-wrap table").forEach(decorateTable);
}

export default function ResponsiveTables() {
  const pathname = usePathname();
  const firstLoad = useRef(true);

  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    const media = window.matchMedia("(max-width: 760px)");
    let frame = 0;
    let timer = 0;
    let idle = 0;
    let observer;
    let loadHandler = null;

    function schedule() {
      if (!media.matches) return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(decorateAll);
    }

    function observe() {
      if (!media.matches) return;
      schedule();
      observer = new MutationObserver(schedule);
      observer.observe(document.body, { childList: true, subtree: true });
    }

    function start() {
      if (!media.matches) return;
      // The first page load is still hydrating when the layout effect runs.
      // Wait for the load event + idle so table labels never race hydration.
      const run = () => {
        if ("requestIdleCallback" in window) {
          idle = window.requestIdleCallback(observe, { timeout: 1500 });
        } else {
          timer = window.setTimeout(observe, 700);
        }
      };
      if (document.readyState === "complete") {
        run();
      } else {
        loadHandler = run;
        window.addEventListener("load", loadHandler, { once: true });
      }
    }

    if (firstLoad.current) {
      firstLoad.current = false;
      start();
    } else {
      observe();
    }

    function onMediaChange(event) {
      if (event.matches) observe();
    }
    media.addEventListener?.("change", onMediaChange);

    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
      if (idle && "cancelIdleCallback" in window) window.cancelIdleCallback(idle);
      observer?.disconnect();
      media.removeEventListener?.("change", onMediaChange);
      if (loadHandler) window.removeEventListener("load", loadHandler);
    };
  }, [pathname]);

  return null;
}
