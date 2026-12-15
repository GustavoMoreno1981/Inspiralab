"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";

export function FriendlinkHeader() {
  const router = useRouter();
  const pathname = usePathname();
  const [leaving, setLeaving] = useState(false);
  const onSettings = pathname.startsWith("/friendlink/configuraciones");

  async function logout() {
    setLeaving(true);
    await fetch("/api/friendlink/logout", { method: "POST" });
    router.push("/friendlink/login");
    router.refresh();
  }

  return (
    <header className="sticky top-0 z-10 border-b border-black bg-black text-white">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5 sm:py-4">
        <Link href="/friendlink" className="min-w-0">
          <p className="truncate text-[10px] font-semibold tracking-[0.16em] text-white uppercase sm:tracking-[0.28em]">
            Techoaerospace
          </p>
          <p className="truncate font-[family-name:var(--font-display)] text-base leading-tight font-bold sm:text-lg">
            FriendLink
          </p>
        </Link>
        <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
          <Link
            href="/friendlink/configuraciones"
            aria-current={onSettings ? "page" : undefined}
            className={`inline-flex min-h-11 items-center px-3 text-xs font-semibold sm:px-4 ${
              onSettings ? "bg-white text-black" : "border border-white text-white hover:bg-white hover:text-black"
            }`}
          >
            Configuraciones
          </Link>
          <button
            type="button"
            onClick={() => void logout()}
            disabled={leaving}
            className="inline-flex min-h-11 items-center border border-white px-3 text-xs font-semibold text-white hover:bg-white hover:text-black disabled:opacity-60 sm:px-4"
          >
            {leaving ? "Saliendo..." : "Salir"}
          </button>
        </div>
      </div>
    </header>
  );
}
