import { NextResponse } from "next/server";
import { cookies } from "next/headers";

import { API_URL, TOKEN_COOKIE } from "../../../../lib/config";

export const dynamic = "force-dynamic";

export async function POST() {
  const store = await cookies();
  const token = store.get(TOKEN_COOKIE)?.value;
  if (!token) {
    return NextResponse.json({ detail: "Not signed in." }, { status: 401 });
  }
  let response;
  try {
    response = await fetch(`${API_URL}/api/ws-ticket`, {
      method: "POST",
      headers: { Authorization: `Token ${token}`, "Content-Type": "application/json" },
      cache: "no-store",
    });
  } catch {
    return NextResponse.json({ detail: `Cannot reach ${API_URL}.` }, { status: 502 });
  }
  const text = await response.text();
  if (!response.ok) {
    return new NextResponse(text, { status: response.status });
  }
  const data = JSON.parse(text);
  const wsUrl = API_URL.replace(/^http/i, "ws") + "/ws/admin/";
  return NextResponse.json({ ticket: data.ticket, url: wsUrl });
}
