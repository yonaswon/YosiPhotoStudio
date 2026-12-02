import { NextResponse } from "next/server";
import { cookies } from "next/headers";

import { API_URL, TOKEN_COOKIE } from "../../../../lib/config";

export const dynamic = "force-dynamic";

export async function GET(request, context) {
  const { path } = await context.params;
  const store = await cookies();
  const token = store.get(TOKEN_COOKIE)?.value;
  if (!token) {
    return NextResponse.json({ detail: "Not signed in." }, { status: 401 });
  }
  const search = new URL(request.url).search;
  const response = await fetch(`${API_URL}/api/${path.join("/")}${search}`, {
    headers: { Authorization: `Token ${token}` },
    cache: "no-store",
  });
  const body = await response.text();
  return new NextResponse(body, {
    status: response.status,
    headers: { "Content-Type": response.headers.get("content-type") || "application/json" },
  });
}
