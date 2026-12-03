import { NextResponse } from "next/server";
import { cookies } from "next/headers";

import { API_URL, TOKEN_COOKIE } from "../../../../lib/config";

export const dynamic = "force-dynamic";

async function forward(request, context, method) {
  const { path } = await context.params;
  const store = await cookies();
  const token = store.get(TOKEN_COOKIE)?.value;
  if (!token) {
    return NextResponse.json({ detail: "Not signed in." }, { status: 401 });
  }
  const search = new URL(request.url).search;
  let body;
  if (method !== "GET" && method !== "DELETE") {
    body = await request.text();
  }
  let response;
  try {
    response = await fetch(`${API_URL}/api/${path.join("/")}${search}`, {
      method,
      headers: {
        Authorization: `Token ${token}`,
        "Content-Type": request.headers.get("content-type") || "application/json",
      },
      body,
      cache: "no-store",
    });
  } catch {
    return NextResponse.json(
      { detail: `Cannot reach the server at ${API_URL}.` },
      { status: 502 },
    );
  }
  const text = await response.text();
  return new NextResponse(text, {
    status: response.status,
    headers: { "Content-Type": response.headers.get("content-type") || "application/json" },
  });
}

export async function GET(request, context) {
  return forward(request, context, "GET");
}

export async function POST(request, context) {
  return forward(request, context, "POST");
}

export async function PATCH(request, context) {
  return forward(request, context, "PATCH");
}

export async function PUT(request, context) {
  return forward(request, context, "PUT");
}

export async function DELETE(request, context) {
  return forward(request, context, "DELETE");
}
