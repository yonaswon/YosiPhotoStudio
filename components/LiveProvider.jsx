"use client";

import { useEffect } from "react";

/**
 * Holds the manager WebSocket open and republishes every event as a DOM event:
 *   window.addEventListener("yosi:live", event => event.detail)
 * Components can listen without each opening their own socket.
 */
export default function LiveProvider() {
  useEffect(() => {
    let socket = null;
    let stopped = false;
    let retry = 2;
    let ping = null;
    let reconnect = null;

    function dispatch(payload) {
      window.dispatchEvent(new CustomEvent("yosi:live", { detail: payload }));
    }

    async function connect() {
      if (stopped) return;
      try {
        const response = await fetch("/api/live/ticket", { method: "POST", cache: "no-store" });
        if (!response.ok) throw new Error("ticket");
        const data = await response.json();
        const url = `${data.url}?ticket=${encodeURIComponent(data.ticket)}`;
        socket = new WebSocket(url);
        socket.onopen = () => {
          retry = 2;
          dispatch({ type: "socket.status", data: { online: true } });
          ping = setInterval(() => {
            if (socket?.readyState === WebSocket.OPEN) {
              socket.send(JSON.stringify({ type: "ping" }));
            }
          }, 20000);
        };
        socket.onmessage = (event) => {
          try {
            const payload = JSON.parse(event.data);
            if (payload.type !== "pong") dispatch(payload);
          } catch {
            /* ignore malformed frame */
          }
        };
        socket.onclose = () => {
          clearInterval(ping);
          dispatch({ type: "socket.status", data: { online: false } });
          if (!stopped) {
            reconnect = setTimeout(connect, retry * 1000);
            retry = Math.min(30, retry * 2);
          }
        };
      } catch {
        dispatch({ type: "socket.status", data: { online: false } });
        if (!stopped) {
          reconnect = setTimeout(connect, retry * 1000);
          retry = Math.min(30, retry * 2);
        }
      }
    }

    connect();
    return () => {
      stopped = true;
      clearInterval(ping);
      clearTimeout(reconnect);
      if (socket) socket.close();
    };
  }, []);

  return null;
}
