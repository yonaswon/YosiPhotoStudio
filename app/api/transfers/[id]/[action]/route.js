import { NextResponse } from "next/server";
import { cookies } from "next/headers";

import { API_URL, TOKEN_COOKIE } from "../../../../../lib/config";

export async function POST(request, context) {
  const { id, action } = await context.params;
  const store = await cookies();
  const token = store.get(TOKEN_COOKIE)?.value;
  const body = await request.text();
  const response = await fetch(`${API_URL}/api/transfers/${id}/${action}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Token ${token}`,
    },
    body: body || "{}",
  });
  const data = await response.json();
  return NextResponse.json(data, { status: response.status });
}

