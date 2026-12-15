import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { FriendlinkReports } from "@/components/friendlink/FriendlinkReports";
import { requireFriendlink } from "@/lib/auth/friendlink";
import { readFriendlinkDirectory } from "@/lib/friendlink/store";

export const metadata: Metadata = {
  title: "Informes · FriendLink",
};

export default async function FriendlinkReportsPage() {
  if (!(await requireFriendlink())) {
    redirect("/friendlink/login?next=/friendlink/informes");
  }
  const directory = await readFriendlinkDirectory();
  return <FriendlinkReports directory={directory} />;
}
