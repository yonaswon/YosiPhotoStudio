"use client";

import { useCallback, useEffect, useState } from "react";

import ChromeIcon from "./ChromeIcon";

/** Full-screen image lightbox with zoom controls (receipts, sale photos, PayProof screenshots). */
export default function ImageViewer({ open, src, images, title, onClose }) {
  const list = (images && images.length ? images : src ? [src] : []).filter(Boolean);
  const [index, setIndex] = useState(0);
  const [zoom, setZoom] = useState(1);

  useEffect(() => {
    if (open) {
      setIndex(0);
      setZoom(1);
    }
  }, [open, src]);

  const close = useCallback(() => onClose?.(), [onClose]);

  useEffect(() => {
    if (!open) return undefined;
    function onKey(event) {
      if (event.key === "Escape") close();
      if (event.key === "+" || event.key === "=") setZoom((z) => Math.min(4, +(z + 0.25).toFixed(2)));
      if (event.key === "-") setZoom((z) => Math.max(0.25, +(z - 0.25).toFixed(2)));
      if (event.key === "ArrowRight" && list.length > 1) setIndex((i) => (i + 1) % list.length);
      if (event.key === "ArrowLeft" && list.length > 1) setIndex((i) => (i - 1 + list.length) % list.length);
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, close, list.length]);

  if (!open || !list.length) return null;
  const current = list[Math.min(index, list.length - 1)];

  return (
    <div className="viewer-layer" role="dialog" aria-modal="true" aria-label={title || "Image viewer"}>
      <div className="viewer-bar">
        <div className="viewer-title">
          {title || "Image"}
          {list.length > 1 ? <span className="viewer-count">{index + 1} / {list.length}</span> : null}
        </div>
        <div className="viewer-tools">
          {list.length > 1 ? (
            <>
              <button type="button" className="viewer-btn" onClick={() => setIndex((i) => (i - 1 + list.length) % list.length)} aria-label="Previous image">
                <ChromeIcon name="chevronLeft" size={18} />
              </button>
              <button type="button" className="viewer-btn" onClick={() => setIndex((i) => (i + 1) % list.length)} aria-label="Next image">
                <ChromeIcon name="chevronRight" size={18} />
              </button>
            </>
          ) : null}
          <button type="button" className="viewer-btn" onClick={() => setZoom((z) => Math.max(0.25, +(z - 0.25).toFixed(2)))} aria-label="Zoom out">
            <ChromeIcon name="zoomOut" size={18} />
          </button>
          <span className="viewer-zoom">{Math.round(zoom * 100)}%</span>
          <button type="button" className="viewer-btn" onClick={() => setZoom((z) => Math.min(4, +(z + 0.25).toFixed(2)))} aria-label="Zoom in">
            <ChromeIcon name="zoomIn" size={18} />
          </button>
          <button type="button" className="viewer-btn" onClick={() => setZoom(1)} aria-label="Reset zoom">
            <ChromeIcon name="refresh" size={17} />
          </button>
          <a className="viewer-btn" href={current} target="_blank" rel="noreferrer" aria-label="Open original in a new tab">
            <ChromeIcon name="external" size={17} />
          </a>
          <button type="button" className="viewer-btn close" onClick={close} aria-label="Close viewer">
            <ChromeIcon name="close" size={18} />
          </button>
        </div>
      </div>
      <div
        className="viewer-stage"
        onDoubleClick={() => setZoom((z) => (z === 1 ? 2 : 1))}
        onClick={(event) => {
          if (event.target === event.currentTarget) close();
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          className="viewer-img"
          src={current}
          alt={title || "Preview"}
          style={{ zoom }}
          draggable={false}
        />
      </div>
    </div>
  );
}
