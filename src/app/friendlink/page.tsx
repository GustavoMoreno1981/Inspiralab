import { redirect } from "next/navigation";
import { FriendlinkDashboard } from "@/components/friendlink/FriendlinkDashboard";
import { requireFriendlink } from "@/lib/auth/friendlink";
import { readFriendlinkDirectory } from "@/lib/friendlink/store";

export default async function FriendlinkPage() {
  if (!(await requireFriendlink())) {
    redirect("/friendlink/login?next=/friendlink");
  }
  const directory = await readFriendlinkDirectory();
  return <FriendlinkDashboard directory={directory} />;
}
