"use client";

import { useEffect, useRef } from "react";

import ChromeIcon from "./ChromeIcon";

/**
 * Desktop-style dialog. Sizes: sm (400), md (560), lg (820), xl (1040), xxl (1160).
 * On phones it becomes a full-screen sheet (CSS).
 */
export default function Modal({
  open,
  title,
  subtitle,
  size = "md",
  onClose,
  children,
  footer,
  className = "",
  bodyClassName = "",
  busy = false,
}) {
  const panelRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    function onKey(event) {
      if (event.key === "Escape" && !busy) {
        event.stopPropagation();
        onClose?.();
      }
    }
    document.addEventListener("keydown", onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const timer = setTimeout(() => {
      const panel = panelRef.current;
      if (!panel) return;
      const isPhone = typeof window !== "undefined" && window.matchMedia("(max-width: 640px)").matches;
      // On phones don't pop the keyboard or auto-focus a destructive/close control.
      let target = null;
      if (!isPhone) {
        target =
          panel.querySelector("[data-autofocus]") ||
          panel.querySelector(
            ".dlg-body input:not([type=hidden]):not([disabled]), .dlg-body select:not([disabled]), .dlg-body textarea:not([disabled])",
          );
      }
      if (!target) target = panel.querySelector(".dlg-close");
      if (target) {
        try {
          target.focus({ preventScroll: true });
        } catch {
          /* ignore */
        }
      }
    }, 30);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
      clearTimeout(timer);
    };
  }, [open, busy, onClose]);

  if (!open) return null;

  return (
    <div className="dlg-layer" role="presentation">
      <div
        className="dlg-backdrop"
        aria-hidden="true"
        onMouseDown={(event) => {
          if (event.target === event.currentTarget && !busy) onClose?.();
        }}
      />
      <div
        ref={panelRef}
        className={`dlg dlg-${size} ${className}`}
        role="dialog"
        aria-modal="true"
        aria-label={typeof title === "string" ? title : undefined}
      >
        <div className="dlg-head">
          <div className="dlg-title-wrap">
            <h2 className="dlg-title">{title}</h2>
            {subtitle ? <p className="dlg-subtitle">{subtitle}</p> : null}
          </div>
          <button type="button" className="dlg-close" onClick={() => !busy && onClose?.()} aria-label="Close" disabled={busy}>
            <ChromeIcon name="close" size={16} />
          </button>
        </div>
        <div className={`dlg-body ${bodyClassName}`}>{children}</div>
        {footer ? <div className="dlg-foot">{footer}</div> : null}
      </div>
    </div>
  );
}
