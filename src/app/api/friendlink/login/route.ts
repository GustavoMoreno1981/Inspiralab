import { NextResponse } from "next/server";
import { friendlinkPasswordMatches } from "@/lib/auth/friendlink";
import { FRIENDLINK_COOKIE, createFriendlinkToken } from "@/lib/auth/session";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { password?: string } | null;
  const password = body?.password?.trim() || "";

  if (!(await friendlinkPasswordMatches(password))) {
    return NextResponse.json({ error: "Invalid credentials" }, { status: 401 });
  }

  const token = await createFriendlinkToken();
  const response = NextResponse.json({ ok: true });
  response.cookies.set(FRIENDLINK_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
  return response;
}
