import { NextResponse } from "next/server";

import { TOKEN_COOKIE } from "../../../lib/config";

export async function POST() {
  const result = NextResponse.json({ ok: true });
  result.cookies.delete(TOKEN_COOKIE);
  return result;
}
