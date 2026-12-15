"use client";

import { useEffect, useRef, useState } from "react";

import ChromeIcon from "./ChromeIcon";
import StudioIcon from "./StudioIcon";

/** Ribbon container: groups of commands and inline fields, desktop style. */
export function Ribbon({ children, className = "" }) {
  return (
    <div className={`rb ${className}`} role="toolbar" aria-label="Commands">
      {children}
    </div>
  );
}

/** Vertical separator between ribbon groups. */
export function RibbonSep() {
  return <span className="rb-sep" aria-hidden="true" />;
}

/**
 * Large ribbon button: glyph above caption. Pass `icon` (studio icon name) or `chrome`
 * (inline icon name). With neither it renders as a compact text button (Product Costs).
 */
export function RibbonButton({
  icon,
  chrome,
  label,
  onClick,
  disabled = false,
  title,
  active = false,
  busy = false,
  className = "",
  primary = false,
  children,
}) {
  const iconNode = icon ? (
    <StudioIcon name={icon} className="rb-icon" />
  ) : chrome ? (
    <ChromeIcon name={chrome} size={22} className="rb-ci" />
  ) : null;
  return (
    <button
      type="button"
      className={`rb-btn ${iconNode ? "" : "textonly"} ${active ? "active" : ""} ${primary ? "primary" : ""} ${className}`}
      onClick={onClick}
      disabled={disabled || busy}
      title={title || label}
      aria-pressed={active || undefined}
    >
      {iconNode ? <span className="rb-glyph">{iconNode}</span> : null}
      <span className="rb-label">{busy ? `${label}…` : (children || label)}</span>
    </button>
  );
}

/** Inline ribbon field: caption on the left, control on the right. */
export function RibbonField({ label, children, className = "" }) {
  return (
    <label className={`rb-field ${className}`}>
      {label ? <span className="rb-field-label">{label}</span> : null}
      {children}
    </label>
  );
}

export function RibbonSelect({ label, value, onChange, options = [], width, title, disabled = false, ariaLabel }) {
  return (
    <RibbonField label={label}>
      <span className="rb-control-wrap" style={width ? { width } : undefined}>
        <select
          className="rb-select"
          value={value}
          onChange={(event) => onChange?.(event.target.value)}
          disabled={disabled}
          title={title || label}
          aria-label={ariaLabel || label}
          style={width ? { width } : undefined}
        >
          {options.map((option) => {
            const item = typeof option === "string" ? { value: option, label: option } : option;
            return (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            );
          })}
        </select>
        <ChromeIcon name="chevronDown" size={13} className="rb-select-caret" />
      </span>
    </RibbonField>
  );
}

export function RibbonInput({
  label,
  value,
  onChange,
  onEnter,
  placeholder = "",
  width,
  type = "text",
  title,
  disabled = false,
  ariaLabel,
  min,
  step,
  inputMode,
}) {
  return (
    <RibbonField label={label}>
      <input
        className="rb-input"
        type={type}
        value={value ?? ""}
        onChange={(event) => onChange?.(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && onEnter) {
            event.preventDefault();
            onEnter();
          }
        }}
        placeholder={placeholder}
        title={title || label || placeholder}
        aria-label={ariaLabel || label || placeholder}
        disabled={disabled}
        style={width ? { width } : undefined}
        min={min}
        step={step}
        inputMode={inputMode}
      />
    </RibbonField>
  );
}

export function RibbonDate({ label, value, onChange, disabled = false, width, title, ariaLabel }) {
  return (
    <RibbonField label={label}>
      <input
        className="rb-input rb-date"
        type="date"
        value={value || ""}
        onChange={(event) => onChange?.(event.target.value)}
        disabled={disabled}
        title={title || label}
        aria-label={ariaLabel || label}
        style={width ? { width } : undefined}
      />
    </RibbonField>
  );
}

/** Ribbon button with a dropdown menu (Activities, Export). */
export function RibbonDropdown({ label, icon, chrome, items = [], disabled = false, title, menuAlign = "left" }) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    function onDown(event) {
      if (wrapRef.current && !wrapRef.current.contains(event.target)) setOpen(false);
    }
    function onKey(event) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const iconNode = icon ? <StudioIcon name={icon} className="rb-icon" /> : chrome ? <ChromeIcon name={chrome} size={22} className="rb-ci" /> : null;

  return (
    <span className="rb-menu-wrap" ref={wrapRef}>
      <button
        type="button"
        className={`rb-btn ${iconNode ? "" : "textonly"} ${open ? "active" : ""}`}
        onClick={() => !disabled && setOpen((value) => !value)}
        disabled={disabled}
        title={title || label}
        aria-haspopup="menu"
        aria-expanded={open}
      >
        {iconNode ? <span className="rb-glyph">{iconNode}</span> : null}
        <span className="rb-label">
          {label} <ChromeIcon name="chevronDown" size={11} className="rb-label-caret" />
        </span>
      </button>
      {open ? (
        <div className={`rb-menu ${menuAlign === "right" ? "right" : ""}`} role="menu">
          {items.map((item, index) =>
            item.separator ? (
              <div key={`sep-${index}`} className="rb-menu-sep" />
            ) : (
              <button
                key={item.label || index}
                type="button"
                role="menuitem"
                className="rb-menu-item"
                disabled={item.disabled}
                title={item.title || item.label}
                onClick={() => {
                  setOpen(false);
                  item.onClick?.();
                }}
              >
                {item.icon ? <StudioIcon name={item.icon} className="rb-menu-icon" /> : item.chrome ? <ChromeIcon name={item.chrome} size={15} /> : null}
                <span>{item.label}</span>
              </button>
            ),
          )}
        </div>
      ) : null}
    </span>
  );
}

/** Simple non-interactive text inside the ribbon (e.g. "Holder: ..."). */
export function RibbonText({ children, className = "" }) {
  return <span className={`rb-text ${className}`}>{children}</span>;
}

export function RibbonSpacer() {
  return <span className="rb-spacer" aria-hidden="true" />;
}
