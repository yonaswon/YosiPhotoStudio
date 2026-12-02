"use client";

import { useEffect, useState } from "react";

function ago(value) {
  if (!value) return "never";
  const diff = Date.now() - new Date(value).getTime();
  const minutes = Math.round(diff / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  return `${Math.round(hours / 24)} d ago`;
}

export default function StudioStatus({ initial }) {
  const [stations, setStations] = useState(initial || []);

  useEffect(() => {
    const source = new EventSource("/api/stations/stream");
    source.onmessage = (event) => {
      try {
        setStations(JSON.parse(event.data));
      } catch {
        /* ignore malformed frames */
      }
    };
    return () => source.close();
  }, []);

  const online = stations.some((station) => station.online);
  const primary = stations[0];
  const pending = stations.reduce((sum, station) => sum + (station.pending || 0), 0);

  return (
    <div className="sync-line" title={primary ? `${primary.station_id} - v${primary.app_version || "?"}` : ""}>
      <span className={`dot ${online ? "" : "off"}`} />
      {online ? "Studio connected" : "Studio offline"}
      <span className="muted" style={{ marginLeft: 6 }}>
        {primary ? ago(primary.last_sync_at) : "no station yet"}
        {pending > 0 ? ` - ${pending} pending` : ""}
      </span>
    </div>
  );
}
