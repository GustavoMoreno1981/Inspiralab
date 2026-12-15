import { cookies } from "next/headers";
import { FRIENDLINK_COOKIE, readFriendlinkToken } from "@/lib/auth/session";

export { friendlinkPasswordMatches } from "@/lib/friendlink/store";

export async function requireFriendlink() {
  const jar = await cookies();
  const token = jar.get(FRIENDLINK_COOKIE)?.value;
  if (!token) return false;
  return readFriendlinkToken(token);
}
