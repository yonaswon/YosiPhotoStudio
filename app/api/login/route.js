import { NextResponse } from "next/server";

import { API_URL, TOKEN_COOKIE } from "../../../lib/config";

export async function POST(request) {
  const body = await request.json();
  const response = await fetch(`${API_URL}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await response.json();
  if (!response.ok) {
    return NextResponse.json({ error: data.detail || "Login failed" }, { status: 401 });
  }
  const result = NextResponse.json({ ok: true, user: data.user });
  result.cookies.set(TOKEN_COOKIE, data.token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 12,
  });
  return result;
}
