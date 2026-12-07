import { NextResponse } from "next/server";

import { ROLE_COOKIE, TOKEN_COOKIE } from "./lib/config";

export function middleware(request) {
  const { pathname } = request.nextUrl;
  if (
    pathname.startsWith("/api") ||
    pathname.startsWith("/_next") ||
    pathname.startsWith("/studio-icons") ||
    pathname === "/favicon.ico" ||
    pathname === "/icon.svg"
  ) {
    return NextResponse.next();
  }

  const token = request.cookies.get(TOKEN_COOKIE)?.value;
  const role = request.cookies.get(ROLE_COOKIE)?.value;

  if (!token && pathname !== "/login") {
    return NextResponse.redirect(new URL("/login", request.url));
  }
  if (token && pathname === "/login") {
    return NextResponse.redirect(new URL(role === "employee" ? "/employee/transfers" : "/", request.url));
  }
  if (token && role === "employee" && !pathname.startsWith("/employee")) {
    return NextResponse.redirect(new URL("/employee/transfers", request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
