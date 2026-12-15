import { NextResponse } from "next/server";
import { requireFriendlink } from "@/lib/auth/friendlink";
import { readFriendlinkDirectory } from "@/lib/friendlink/store";

export async function GET() {
  if (!(await requireFriendlink())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const directory = await readFriendlinkDirectory();
  return NextResponse.json(directory);
}
