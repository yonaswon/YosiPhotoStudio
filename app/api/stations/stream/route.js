import { NextResponse } from "next/server";
import { cookies } from "next/headers";

import { API_URL, TOKEN_COOKIE } from "../../../../lib/config";

export const dynamic = "force-dynamic";

export async function GET() {
  const store = await cookies();
  const token = store.get(TOKEN_COOKIE)?.value;
  if (!token) {
    return NextResponse.json({ detail: "Not signed in." }, { status: 401 });
  }
  const upstream = await fetch(`${API_URL}/api/stations/stream`, {
    headers: { Authorization: `Token ${token}`, Accept: "text/event-stream" },
    cache: "no-store",
  });
  if (!upstream.ok || !upstream.body) {
    return NextResponse.json({ detail: "Stream unavailable." }, { status: 502 });
  }
  return new Response(upstream.body, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}

