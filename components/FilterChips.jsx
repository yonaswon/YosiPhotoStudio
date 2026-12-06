"use client";

import Link from "next/link";

function buildHref(basePath, params, paramKey, value) {
  const query = new URLSearchParams();
  Object.entries(params || {}).forEach(([key, item]) => {
    if (item !== undefined && item !== null && item !== "") query.set(key, String(item));
  });
  if (value) query.set(paramKey, value);
  else query.delete(paramKey);
  query.delete("page");
  const text = query.toString();
  return text ? `${basePath}?${text}` : basePath;
}

export default function FilterChips({
  options = [],
  value = "",
  basePath = "",
  params = {},
  paramKey = "category",
  onSelect,
  className = "",
}) {
  return (
    <div className={`filter-scroll ${className}`.trim()} role="group">
      {options.map((option) => {
        const active = String(option.value ?? "") === String(value ?? "");
        const content = (
          <>
            <span>{option.label}</span>
            {option.count !== undefined && option.count !== null ? <span className="chip-count">{option.count}</span> : null}
          </>
        );
        if (onSelect) {
          return (
            <button
              key={option.value || "all"}
              type="button"
              className={`chip ${active ? "active" : ""}`}
              aria-pressed={active}
              onClick={() => onSelect(option.value)}
            >
              {content}
            </button>
          );
        }
        const href = option.href || buildHref(basePath, params, paramKey, option.value);
        return (
          <Link
            key={option.value || "all"}
            href={href}
            className={`chip ${active ? "active" : ""}`}
            aria-current={active ? "page" : undefined}
          >
            {content}
          </Link>
        );
      })}
    </div>
  );
}
