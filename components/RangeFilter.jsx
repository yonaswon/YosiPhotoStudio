"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

import { isoDate } from "../lib/format";

function shift(days) {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() + days);
  return date;
}

const presets = [
  { key: "today", label: "Today", from: () => isoDate(shift(0)) },
  { key: "yesterday", label: "Yesterday", from: () => isoDate(shift(-1)) },
  { key: "week", label: "7 days", from: () => isoDate(shift(-6)) },
  { key: "month", label: "30 days", from: () => isoDate(shift(-29)) },
  { key: "this-month", label: "This month", from: () => `${isoDate(new Date()).slice(0, 8)}01` },
];

export default function RangeFilter({ showAll = false }) {
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();
  const currentFrom = search.get("from") || "";
  const currentTo = search.get("to") || "";
  const [custom, setCustom] = useState({ from: currentFrom, to: currentTo });

  useEffect(() => {
    setCustom({
      from: currentFrom || isoDate(shift(0)),
      to: currentTo || isoDate(shift(0)),
    });
  }, [currentFrom, currentTo]);

  const active = useMemo(() => {
    if (!currentFrom) return showAll ? "all" : "today";
    const match = presets.find((preset) => preset.from() === currentFrom && (!currentTo || currentTo === isoDate(shift(0))));
    return match ? match.key : "custom";
  }, [currentFrom, currentTo, showAll]);

  function apply(from, to) {
    const params = new URLSearchParams(search.toString());
    params.set("from", from);
    params.set("to", to || from);
    params.delete("page");
    router.push(`${pathname}?${params.toString()}`);
  }

  function clear() {
    const params = new URLSearchParams(search.toString());
    params.delete("from");
    params.delete("to");
    router.push(`${pathname}?${params.toString()}`);
  }

  return (
    <div className="range-filter">
      <div className="range-presets">
        {showAll ? (
          <button type="button" className={`chip ${active === "all" ? "active" : ""}`} onClick={clear}>
            All time
          </button>
        ) : null}
        {presets.map((preset) => (
          <button
            key={preset.key}
            type="button"
            className={`chip ${active === preset.key ? "active" : ""}`}
            onClick={() => apply(preset.from(), isoDate(shift(0)))}
          >
            {preset.label}
          </button>
        ))}
        <button type="button" className={`chip ${active === "custom" ? "active" : ""}`} onClick={() => apply(custom.from || isoDate(shift(0)), custom.to || custom.from || isoDate(shift(0)))}>
          Custom
        </button>
      </div>
      <div className="range-dates">
        <input
          className="input small"
          type="date"
          value={custom.from}
          onChange={(event) => setCustom((value) => ({ ...value, from: event.target.value }))}
        />
        <span className="muted">to</span>
        <input
          className="input small"
          type="date"
          value={custom.to}
          onChange={(event) => setCustom((value) => ({ ...value, to: event.target.value }))}
        />
        <button type="button" className="btn small ghost" onClick={() => apply(custom.from, custom.to)}>Apply</button>
        {currentFrom ? (
          <button type="button" className="btn small ghost" onClick={clear}>Reset</button>
        ) : null}
      </div>
    </div>
  );
}
