"use client";

import { useEffect } from "react";

export default function Drawer({ open, title, subtitle, onClose, children }) {
  useEffect(() => {
    function onKey(event) {
      if (event.key === "Escape") onClose();
    }
    if (open) {
      document.addEventListener("keydown", onKey);
      document.body.style.overflow = "hidden";
    }
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="drawer-layer">
      <div className="drawer-backdrop" onClick={onClose} />
      <aside className="drawer" role="dialog" aria-modal="true">
        <header className="drawer-head">
          <div>
            <h2>{title}</h2>
            {subtitle ? <p className="subtitle">{subtitle}</p> : null}
          </div>
          <button className="drawer-close" onClick={onClose} aria-label="Close">x</button>
        </header>
        <div className="drawer-body">{children}</div>
      </aside>
    </div>
  );
}
