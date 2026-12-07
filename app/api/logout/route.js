import { NextResponse } from "next/server";

import { ROLE_COOKIE, TOKEN_COOKIE } from "../../../lib/config";

export async function POST() {
  const result = NextResponse.json({ ok: true });
  result.cookies.delete(TOKEN_COOKIE);
  result.cookies.delete(ROLE_COOKIE);
  return result;
}
