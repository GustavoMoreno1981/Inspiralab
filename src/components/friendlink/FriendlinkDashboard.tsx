import { FriendlinkDirectory } from "@/components/friendlink/FriendlinkDirectory";
import type { FriendlinkDirectory as Directory } from "@/lib/friendlink/types";

export function FriendlinkDashboard({ directory }: { directory: Directory }) {
  return <FriendlinkDirectory directory={directory} />;
}
