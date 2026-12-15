import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import {
  AUTH_COOKIE,
  FRIENDLINK_COOKIE,
  canAccessAdminPath,
  readFriendlinkToken,
  readSessionToken,
} from "@/lib/auth/session";

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (pathname === "/friendlink" || pathname.startsWith("/friendlink/")) {
    if (pathname === "/friendlink/login") return NextResponse.next();

    const friendlinkToken = request.cookies.get(FRIENDLINK_COOKIE)?.value;
    const allowed = friendlinkToken ? await readFriendlinkToken(friendlinkToken) : false;
    if (!allowed) {
      const loginUrl = new URL("/friendlink/login", request.url);
      loginUrl.searchParams.set("next", pathname);
      return NextResponse.redirect(loginUrl);
    }
    return NextResponse.next();
  }

  const token = request.cookies.get(AUTH_COOKIE)?.value;
  const session = token ? await readSessionToken(token) : null;

  if (!session) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("next", request.nextUrl.pathname);
    return NextResponse.redirect(loginUrl);
  }

  if (!canAccessAdminPath(session.role, request.nextUrl.pathname)) {
    return NextResponse.redirect(new URL("/admin", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/admin/:path*", "/friendlink", "/friendlink/:path*"],
};
