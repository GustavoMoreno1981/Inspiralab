"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useAdminLanguage } from "@/lib/i18n/AdminLanguageContext";

function MenuIcon({ open }: { open: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" aria-hidden="true">
      {open ? (
        <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      ) : (
        <path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      )}
    </svg>
  );
}

export function AdminPageHeader({
  title,
  subtitle,
  actions,
  pinned,
  maxWidth = "max-w-6xl",
  below,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  actions: ReactNode;
  pinned?: ReactNode;
  maxWidth?: string;
  below?: ReactNode;
}) {
  const { t } = useAdminLanguage();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <header className="sticky top-0 z-20 border-b border-[color:var(--line)] bg-white/95 backdrop-blur">
      <div className={`mx-auto flex ${maxWidth} items-center justify-between gap-3 px-4 py-3 md:px-8 md:py-4`}>
        <div className="min-w-0">
          <div className="break-words font-[family-name:var(--font-display)] text-lg font-bold text-[color:var(--accent)] [overflow-wrap:anywhere]">
            {title}
          </div>
          {subtitle ? (
            <div className="break-words text-xs text-[color:var(--muted)] [overflow-wrap:anywhere]">{subtitle}</div>
          ) : null}
        </div>
        <div className="hidden flex-wrap items-center justify-end gap-2 md:flex">{actions}</div>
        <div className="flex shrink-0 items-center gap-2 md:hidden">
          {pinned}
          <button
            type="button"
            onClick={() => setOpen((current) => !current)}
            className="inline-flex items-center justify-center border border-[color:var(--line)] px-2.5 py-2 text-[color:var(--ink)]"
            aria-expanded={open}
            aria-controls="admin-page-menu"
            aria-label={open ? t.common.close : t.common.menu}
          >
            <MenuIcon open={open} />
          </button>
        </div>
      </div>
      {open ? (
        <nav
          id="admin-page-menu"
          className={`mx-auto flex ${maxWidth} flex-col gap-2 border-t border-[color:var(--line)] bg-white px-4 py-3 md:hidden [&>a]:w-full [&>button]:w-full [&>button]:text-left [&>a]:text-left`}
          onClick={(event) => {
            const target = event.target as HTMLElement;
            if (target.closest("a, button")) setOpen(false);
          }}
        >
          {actions}
        </nav>
      ) : null}
      {below}
    </header>
  );
}
