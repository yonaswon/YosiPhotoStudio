import { NextResponse } from "next/server";
import { cookies } from "next/headers";

import { API_URL, TOKEN_COOKIE } from "../../../../../lib/config";

export async function POST(request) {
  const store = await cookies();
  const token = store.get(TOKEN_COOKIE)?.value;
  if (!token) {
    return NextResponse.json({ detail: "Not signed in." }, { status: 401 });
  }
  let body;
  try {
    body = await request.formData();
  } catch {
    return NextResponse.json({ detail: "Invalid receipt upload." }, { status: 400 });
  }
  let response;
  try {
    response = await fetch(`${API_URL}/api/transfers/receipts/analyze`, {
      method: "POST",
      headers: { Authorization: `Token ${token}` },
      body,
      cache: "no-store",
    });
  } catch {
    return NextResponse.json({ detail: `Cannot reach the server at ${API_URL}.` }, { status: 502 });
  }
  const text = await response.text();
  let data = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { detail: "The server returned an unexpected response." };
  }
  return NextResponse.json(data, { status: response.status });
}
