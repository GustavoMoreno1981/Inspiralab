import { Suspense } from "react";
import { FriendlinkLoginForm } from "@/components/friendlink/FriendlinkLoginForm";

export default function FriendlinkLoginPage() {
  return (
    <Suspense fallback={<div className="bg-[#f3f4f8] p-10 text-base text-slate-600">Cargando...</div>}>
      <FriendlinkLoginForm />
    </Suspense>
  );
}
