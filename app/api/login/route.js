import { NextResponse } from "next/server";

import { API_URL, ROLE_COOKIE, TOKEN_COOKIE } from "../../../lib/config";

export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  let response;
  try {
    response = await fetch(`${API_URL}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
    });
  } catch {
    return NextResponse.json(
      { error: `Cannot reach the server at ${API_URL}.` },
      { status: 502 },
    );
  }

  const text = await response.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }

  if (!response.ok) {
    return NextResponse.json(
      { error: (data && (data.detail || data.error)) || `Login failed (HTTP ${response.status}).` },
      { status: response.status >= 500 ? 502 : 401 },
    );
  }

  const result = NextResponse.json({ ok: true, user: data && data.user });
  result.cookies.set(TOKEN_COOKIE, data.token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 12,
  });
  result.cookies.set(ROLE_COOKIE, (data?.user?.role || "admin"), {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 12,
  });
  return result;
}
