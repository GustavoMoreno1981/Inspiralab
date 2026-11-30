"use client";

import { useAdminLanguage } from "@/lib/i18n/AdminLanguageContext";

type Props = {
  className?: string;
  caption?: string;
};

export function AdminLanguageSwitcher({ className = "", caption }: Props) {
  const { locale, setLocale, t } = useAdminLanguage();

  return (
    <div className={`flex flex-wrap items-center gap-2 ${className}`}>
      {caption ? (
        <span className="text-[11px] font-semibold tracking-wide text-[color:var(--muted)] uppercase">
          {caption}
        </span>
      ) : null}
    <div
      className="flex items-center gap-1 rounded-sm border border-[color:var(--line)] bg-white p-1 font-[family-name:var(--font-display)] text-xs font-semibold"
      aria-label={caption || t.siteEditor.panelLanguage}
    >
      <button
        type="button"
        onClick={() => setLocale("en")}
        className={`px-2.5 py-1 transition-colors ${
          locale === "en"
            ? "bg-[color:var(--accent)] text-white"
            : "text-[color:var(--ink)] hover:text-[color:var(--accent)]"
        }`}
        aria-pressed={locale === "en"}
      >
        EN
      </button>
      <button
        type="button"
        onClick={() => setLocale("es")}
        className={`px-2.5 py-1 transition-colors ${
          locale === "es"
            ? "bg-[color:var(--accent)] text-white"
            : "text-[color:var(--ink)] hover:text-[color:var(--accent)]"
        }`}
        aria-pressed={locale === "es"}
      >
        ES
      </button>
    </div>
    </div>
  );
}
