import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "FriendLink Techoaerospace",
  description: "Acceso al panel de FriendLink Techoaerospace.",
};

export default function FriendlinkLayout({ children }: { children: React.ReactNode }) {
  return <div className="min-h-full bg-[#f3f4f8] text-slate-900">{children}</div>;
}
