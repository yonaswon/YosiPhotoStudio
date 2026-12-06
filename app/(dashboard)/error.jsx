"use client";

export default function DashboardError({ error, reset }) {
  return (
    <div className="card empty" style={{ minHeight: 180 }}>
      <strong style={{ display: "block", marginBottom: 8, color: "var(--red)" }}>
        Could not load this page
      </strong>
      <span>{error?.message || "The shop server did not respond. Check the backend and the network."}</span>
      <div style={{ marginTop: 16 }}>
        <button type="button" className="btn primary" onClick={() => reset()}>
          Try again
        </button>
      </div>
    </div>
  );
}
