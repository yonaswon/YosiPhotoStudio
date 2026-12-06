"use client";

import { useState } from "react";

/**
 * Image served by the Django host. Shows a small loading state and a readable
 * failure state instead of a broken image icon when the file is missing.
 * Pass an absolute URL (use assetUrl on the server side).
 */
export default function RemoteImage({ src, alt = "", className = "", lazy = true }) {
  const [state, setState] = useState("loading");

  if (!src) {
    return <span className="remote-image-status error">No image</span>;
  }

  return (
    <span className={`remote-image ${className}`.trim()}>
      {state === "loading" ? <span className="remote-image-status">Loading image…</span> : null}
      {state === "error" ? <span className="remote-image-status error">Image unavailable</span> : null}
      <img
        src={src}
        alt={alt}
        loading={lazy ? "lazy" : "eager"}
        onLoad={() => setState("ready")}
        onError={() => setState("error")}
        style={state === "error" ? { display: "none" } : undefined}
      />
    </span>
  );
}
