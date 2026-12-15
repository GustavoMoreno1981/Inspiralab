"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";

export function FriendlinkShell({
  children,
  submenu,
}: {
  children: ReactNode;
  submenu?: ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const onSettings = pathname.startsWith("/friendlink/configuraciones");
  const onDirectory = pathname === "/friendlink";
  const onReports = pathname.startsWith("/friendlink/informes");
  const [leaving, setLeaving] = useState(false);
  const todayLabel = new Intl.DateTimeFormat("es-CO", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date());

  async function logout() {
    setLeaving(true);
    await fetch("/api/friendlink/logout", { method: "POST" });
    router.push("/friendlink/login");
    router.refresh();
  }

  return (
    <div className="flex min-h-[100svh] flex-col overflow-x-hidden bg-[#f3f4f8] text-slate-900">
      <header className="sticky top-0 z-20 bg-[#12141c] text-white">
        <div className="mx-auto flex w-full min-w-0 max-w-6xl flex-wrap items-center gap-2 px-4 py-3 sm:gap-3">
          <Link href="/friendlink" className="order-1 min-w-0">
            <span className="block truncate font-[family-name:var(--font-display)] text-base leading-none font-bold sm:text-lg">
              FriendLink
            </span>
            <span className="mt-1 block truncate text-xs text-slate-400">Techoaerospace</span>
          </Link>

          <div className="order-2 ml-auto flex items-center gap-2 md:order-3 md:ml-0">
            <span className="grid h-11 w-11 place-items-center rounded-full bg-[#c6f54a] text-sm font-bold text-slate-950">
              S
            </span>
            <span className="hidden text-sm font-semibold sm:block">Saúl</span>
            <Link
              href="/friendlink/configuraciones"
              aria-label="Configuraciones"
              title="Configuraciones"
              aria-current={onSettings ? "page" : undefined}
              className={`grid h-11 w-11 place-items-center rounded-full ${
                onSettings ? "text-[#c6f54a]" : "text-white"
              }`}
            >
              <SettingsIcon />
            </Link>
            <button
              type="button"
              onClick={() => void logout()}
              disabled={leaving}
              className="inline-flex min-h-11 items-center rounded-full px-3 text-sm font-semibold text-white ring-1 ring-white/30 disabled:opacity-60"
            >
              {leaving ? "Saliendo..." : "Salir"}
            </button>
          </div>

          <nav
            aria-label="FriendLink"
            className="order-3 flex items-center gap-2 md:order-2 md:ml-auto"
          >
            <p className="hidden rounded-full bg-white/10 px-3 py-2 text-sm font-semibold text-slate-200 lg:block">
              {todayLabel}
            </p>
            <Link
              href="/friendlink"
              aria-current={onDirectory ? "page" : undefined}
              className={`inline-flex min-h-11 items-center justify-center rounded-full px-4 text-sm font-semibold ${
                onDirectory ? "bg-white text-slate-950" : "text-white ring-1 ring-white/30"
              }`}
            >
              Directorio
            </Link>
            <Link
              href="/friendlink/informes"
              aria-current={onReports ? "page" : undefined}
              className={`inline-flex min-h-11 items-center justify-center rounded-full px-4 text-sm font-semibold ${
                onReports ? "bg-white text-slate-950" : "text-white ring-1 ring-white/30"
              }`}
            >
              Informes
            </Link>
          </nav>
        </div>
        {submenu ? (
          <nav aria-label="Dependencias" className="border-t border-white/10">
            <div className="mx-auto flex w-full min-w-0 max-w-6xl gap-2 overflow-x-auto px-4 py-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {submenu}
            </div>
          </nav>
        ) : null}
      </header>

      <main className="mx-auto w-full min-w-0 max-w-6xl flex-1 px-4 py-5 sm:py-6">{children}</main>
      <FriendlinkFooter />
    </div>
  );
}

export function FriendlinkFooter() {
  const year = new Date().getFullYear();

  return (
    <footer className="mt-auto bg-[#12141c] text-white">
      <div className="mx-auto flex w-full min-w-0 max-w-6xl flex-col gap-3 px-4 py-6 sm:flex-row sm:items-center sm:justify-between">
        <p className="min-w-0">
          <span className="block font-[family-name:var(--font-display)] text-base leading-none font-bold">
            FriendLink
          </span>
          <span className="mt-1 block text-xs text-slate-400">Techoaerospace</span>
        </p>
        <p className="text-sm text-slate-400">© {year} Techoaerospace</p>
      </div>
    </footer>
  );
}

function SettingsIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" aria-hidden="true">
      <path
        d="M12 15.5a3.5 3.5 0 100-7 3.5 3.5 0 000 7z"
        stroke="currentColor"
        strokeWidth="1.8"
      />
      <path
        d="M19.4 13a7.8 7.8 0 00.1-2l2-1.2-2-3.4-2.3.7a7.6 7.6 0 00-1.7-1L15 3.5h-4l-.5 2.6a7.6 7.6 0 00-1.7 1L6.5 6.4l-2 3.4 2 1.2a7.8 7.8 0 000 2l-2 1.2 2 3.4 2.3-.7a7.6 7.6 0 001.7 1l.5 2.6h4l.5-2.6a7.6 7.6 0 001.7-1l2.3.7 2-3.4-2-1.2z"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
    </svg>
  );
}
