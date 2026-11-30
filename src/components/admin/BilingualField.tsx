"use client";

import { useAdminLanguage } from "@/lib/i18n/AdminLanguageContext";

const inputClass =
  "box-border w-full min-w-0 border border-[color:var(--line)] bg-white px-3 py-2 text-sm outline-none focus:border-[color:var(--accent)]";

export function BilingualField({
  label,
  es,
  en,
  onEs,
  onEn,
  multiline = false,
}: {
  label: string;
  es: string;
  en: string;
  onEs: (value: string) => void;
  onEn: (value: string) => void;
  multiline?: boolean;
}) {
  const { t } = useAdminLanguage();

  return (
    <fieldset className="min-w-0 space-y-3 border border-[color:var(--line)] bg-[color:var(--mist)]/40 p-3">
      <legend className="px-1 text-xs font-semibold tracking-wide text-[color:var(--ink)] uppercase">
        {label}
      </legend>
      <div className="grid gap-3 md:grid-cols-2">
        <LanguageInput
          label={t.siteEditor.spanish}
          value={es}
          onChange={onEs}
          multiline={multiline}
        />
        <LanguageInput
          label={t.siteEditor.english}
          value={en}
          onChange={onEn}
          multiline={multiline}
        />
      </div>
    </fieldset>
  );
}

function LanguageInput({
  label,
  value,
  onChange,
  multiline,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  multiline: boolean;
}) {
  return (
    <label className="block min-w-0 space-y-1.5">
      <span className="text-[11px] font-semibold text-[color:var(--accent)]">{label}</span>
      {multiline ? (
        <textarea
          value={value}
          onChange={(event) => onChange(event.target.value)}
          rows={4}
          aria-label={label}
          className={inputClass}
        />
      ) : (
        <input
          value={value}
          onChange={(event) => onChange(event.target.value)}
          aria-label={label}
          className={inputClass}
        />
      )}
    </label>
  );
}
