"use client";

import { getActivityProgress, type Activity, type TaskStatus, type TeamMember } from "@/lib/tasks/types";
import { useAdminLanguage } from "@/lib/i18n/AdminLanguageContext";
import { formatAdmin, getTaskStatusColors } from "@/lib/i18n/admin";

function parseDay(value: string): number | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [y, m, d] = value.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
}

function addDays(ms: number, days: number) {
  return ms + days * 86400000;
}

const DAY = 86400000;

function todayUtc() {
  const now = new Date();
  return Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
}

function formatDayLabel(ms: number, locale: string) {
  return new Date(ms).toLocaleDateString(locale, {
    day: "2-digit",
    month: "short",
    timeZone: "UTC",
  });
}

function formatFullDay(value: string, locale: string, fallback: string) {
  const ms = parseDay(value);
  if (ms == null) return fallback;
  return new Date(ms).toLocaleDateString(locale, {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

function buildTicks(min: number, max: number) {
  const spanDays = Math.max(1, Math.round((max - min) / DAY));
  const raw: number[] = [min];
  if (spanDays <= 16) {
    const step = spanDays <= 8 ? 1 : 2;
    for (let t = addDays(min, step); t < max; t = addDays(t, step)) raw.push(t);
  } else if (spanDays <= 140) {
    const start = new Date(min);
    const weekday = start.getUTCDay();
    const toMonday = weekday === 1 ? 0 : weekday === 0 ? 1 : 8 - weekday;
    for (let t = addDays(min, toMonday || 7); t < max; t = addDays(t, 7)) raw.push(t);
  } else {
    const start = new Date(min);
    let year = start.getUTCFullYear();
    let month = start.getUTCMonth() + (start.getUTCDate() > 1 ? 1 : 0);
    let cursor = Date.UTC(year, month, 1);
    while (cursor < max) {
      if (cursor > min) raw.push(cursor);
      month += 1;
      if (month > 11) {
        month = 0;
        year += 1;
      }
      cursor = Date.UTC(year, month, 1);
    }
  }
  raw.push(max);
  const unique = [...new Set(raw)].sort((a, b) => a - b);
  if (unique.length <= 8) return unique;
  const step = Math.ceil((unique.length - 1) / 7);
  const thinned = unique.filter((_, index) => index % step === 0);
  if (thinned[thinned.length - 1] !== unique[unique.length - 1]) {
    thinned.push(unique[unique.length - 1]);
  }
  return thinned;
}

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

type Row = {
  id: string;
  name: string;
  photo?: string;
  activities: Activity[];
};

type Props = {
  members: TeamMember[];
  activities: Activity[];
  onOpenActivity?: (activityId: string) => void;
};

export function TasksGantt({ members, activities, onOpenActivity }: Props) {
  const { t, locale } = useAdminLanguage();
  const dateLocale = locale === "en" ? "en-US" : "es-CO";
  const colors = getTaskStatusColors(t);
  const today = todayUtc();

  const timeline = (() => {
    const starts = activities.map((item) => parseDay(item.date)).filter((value): value is number => value != null);
    const ends = activities
      .map((item) => parseDay(item.finishedDate) ?? parseDay(item.date))
      .filter((value): value is number => value != null);
    if (!starts.length) return null;

    let min = Math.min(...starts);
    let max = Math.max(...ends, ...starts);
    if (max <= min) max = addDays(min, 7);
    min = addDays(min, -1);
    max = addDays(max, 1);
    const span = Math.max(max - min, DAY);
    return { min, max, span, ticks: buildTicks(min, max) };
  })();

  function empty(message: string) {
    return (
      <div className="border border-[color:var(--line)] bg-white p-8 text-center text-sm text-[color:var(--muted)]">
        {message}
      </div>
    );
  }

  if (!members.length) return empty(t.tasks.ganttEmptyMembers);
  if (!activities.length || !timeline) return empty(t.tasks.ganttEmptyDates);

  const rows: Row[] = members
    .map((member) => ({
      id: member.id,
      name: member.name,
      photo: member.photo,
      activities: activities
        .filter((activity) => (activity.assigneeIds || []).includes(member.id))
        .slice()
        .sort((a, b) => (parseDay(a.date) ?? 0) - (parseDay(b.date) ?? 0)),
    }))
    .filter((row) => row.activities.length > 0);

  const unassigned = activities
    .filter((activity) => !(activity.assigneeIds || []).some((id) => members.some((member) => member.id === id)))
    .slice()
    .sort((a, b) => (parseDay(a.date) ?? 0) - (parseDay(b.date) ?? 0));
  if (unassigned.length) {
    rows.push({ id: "unassigned", name: t.tasks.ganttUnassigned, activities: unassigned });
  }

  if (!rows.length) return empty(t.tasks.ganttEmptyAssigned);

  const showToday = today >= timeline.min && today <= timeline.max;
  const todayLeft = ((today - timeline.min) / timeline.span) * 100;

  function exportPdf() {
    if (!timeline) return;
    const legend = (Object.keys(colors) as TaskStatus[])
      .map(
        (status) =>
          `<span style="display:inline-flex;align-items:center;gap:6px;margin:0 12px 6px 0;font-size:12px;"><i style="display:inline-block;width:10px;height:10px;background:${colors[status].bg};"></i>${escapeHtml(colors[status].label)}</span>`,
      )
      .join("");

    const tickLabels = timeline.ticks
      .map((tick, index) => {
        const left = ((tick - timeline.min) / timeline.span) * 100;
        const shift = index === 0 ? "0" : index === timeline.ticks.length - 1 ? "-100%" : "-50%";
        return `<span style="position:absolute;left:${left}%;transform:translateX(${shift});font-size:10px;color:#666;white-space:nowrap;">${escapeHtml(formatDayLabel(tick, dateLocale))}</span>`;
      })
      .join("");

    const todayMark = showToday
      ? `<span style="position:absolute;left:${todayLeft}%;top:0;bottom:0;width:2px;background:#111;"></span>`
      : "";

    const body = rows
      .map((row) => {
        const bars = row.activities
          .map((activity) => {
            const start = parseDay(activity.date);
            const endRaw = parseDay(activity.finishedDate);
            const status = colors[activity.status];
            const progress = getActivityProgress(activity);
            const from = formatFullDay(activity.date, dateLocale, t.tasks.ganttNoStart);
            const to = formatFullDay(activity.finishedDate, dateLocale, t.tasks.ganttNoEnd);
            let bar = `<div style="height:14px;background:#eee;"></div>`;
            if (start != null) {
              const end = Math.max(endRaw ?? start, start);
              const left = ((start - timeline.min) / timeline.span) * 100;
              const width = Math.max(((end - start + DAY) / timeline.span) * 100, 1.5);
              bar = `<div style="position:relative;height:22px;">
                ${todayMark}
                <div style="position:absolute;left:${left}%;width:${width}%;top:4px;height:14px;background:${status.bg}33;border:1px solid ${status.bg};overflow:hidden;">
                  <div style="height:100%;width:${progress}%;background:${status.bg};"></div>
                </div>
              </div>`;
            }
            return `<tr>
              <td style="padding:8px;border:1px solid #ddd;font-size:12px;font-weight:700;">${escapeHtml(activity.title)}</td>
              <td style="padding:8px;border:1px solid #ddd;font-size:11px;white-space:nowrap;">${escapeHtml(from)}</td>
              <td style="padding:8px;border:1px solid #ddd;font-size:11px;white-space:nowrap;">${escapeHtml(to)}</td>
              <td style="padding:8px;border:1px solid #ddd;font-size:11px;"><span style="color:${status.bg};font-weight:700;">${escapeHtml(status.label)}</span></td>
              <td style="padding:8px;border:1px solid #ddd;font-size:11px;">${progress}%</td>
              <td style="padding:8px;border:1px solid #ddd;min-width:220px;">${bar}</td>
            </tr>`;
          })
          .join("");
        return `<h2 style="font-size:14px;margin:18px 0 6px;">${escapeHtml(row.name)}</h2>
          <table style="width:100%;border-collapse:collapse;">
            <thead>
              <tr>
                <th style="text-align:left;padding:8px;border:1px solid #ddd;background:#f5f5f5;font-size:10px;">${escapeHtml(t.common.title)}</th>
                <th style="text-align:left;padding:8px;border:1px solid #ddd;background:#f5f5f5;font-size:10px;">${escapeHtml(t.common.start)}</th>
                <th style="text-align:left;padding:8px;border:1px solid #ddd;background:#f5f5f5;font-size:10px;">${escapeHtml(t.common.end)}</th>
                <th style="text-align:left;padding:8px;border:1px solid #ddd;background:#f5f5f5;font-size:10px;">${escapeHtml(t.common.status)}</th>
                <th style="text-align:left;padding:8px;border:1px solid #ddd;background:#f5f5f5;font-size:10px;">${escapeHtml(t.tasks.ganttLegendProgress)}</th>
                <th style="text-align:left;padding:8px;border:1px solid #ddd;background:#f5f5f5;font-size:10px;">
                  <div style="position:relative;height:16px;">${tickLabels}${showToday ? `<span style="position:absolute;left:${todayLeft}%;top:-2px;font-size:9px;font-weight:700;">${escapeHtml(t.tasks.ganttToday)}</span>` : ""}</div>
                </th>
              </tr>
            </thead>
            <tbody>${bars}</tbody>
          </table>`;
      })
      .join("");

    const html = `<!DOCTYPE html>
<html lang="${locale}">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(t.tasks.ganttTitle)}</title>
  <style>
    body { font-family: system-ui, sans-serif; color: #111; padding: 24px; margin: 0; }
    h1 { font-size: 22px; margin: 0 0 6px; }
    .muted { color: #555; font-size: 12px; margin: 0 0 12px; max-width: 720px; }
    @media print { body { padding: 0; } @page { margin: 12mm; size: landscape; } }
  </style>
</head>
<body>
  <h1>${escapeHtml(t.tasks.ganttTitle)}</h1>
  <p class="muted">${escapeHtml(t.tasks.ganttHow)}</p>
  <p class="muted">${legend}${showToday ? `<span style="font-weight:700;"> · ${escapeHtml(t.tasks.ganttToday)}</span>` : ""}</p>
  ${body}
</body>
</html>`;

    const blob = new Blob([html], { type: "text/html" });
    const url = URL.createObjectURL(blob);
    const win = window.open(url, "_blank");
    if (!win) {
      URL.revokeObjectURL(url);
      window.alert(t.tasks.ganttAllowPopups);
      return;
    }
    win.addEventListener("load", () => {
      try {
        win.focus();
        win.print();
      } catch {
        // El diálogo de impresión queda disponible en la ventana.
      }
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    });
  }

  return (
    <section className="space-y-3">
      <div className="border border-[color:var(--line)] bg-white">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[color:var(--line)] px-4 py-3">
          <div className="min-w-0 max-w-2xl">
            <h3 className="font-[family-name:var(--font-display)] text-lg font-bold">{t.tasks.ganttTitle}</h3>
            <p className="mt-1 text-sm leading-relaxed text-[color:var(--muted)]">{t.tasks.ganttHow}</p>
          </div>
          <button
            type="button"
            onClick={exportPdf}
            className="bg-[color:var(--accent)] px-4 py-2 text-sm font-semibold text-white"
          >
            {t.tasks.ganttExport}
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 text-xs">
          {(Object.keys(colors) as TaskStatus[]).map((status) => (
            <span key={status} className="inline-flex items-center gap-1.5 font-semibold text-[color:var(--ink)]">
              <span className="inline-block h-2.5 w-2.5" style={{ backgroundColor: colors[status].bg }} />
              {colors[status].label}
            </span>
          ))}
          <span className="inline-flex items-center gap-1.5 text-[color:var(--muted)]">
            <span className="inline-block h-2.5 w-6 border border-[color:var(--ink)] bg-[color:var(--ink)]/20">
              <span className="block h-full w-1/2 bg-[color:var(--ink)]" />
            </span>
            {t.tasks.ganttLegendProgress}
          </span>
          {showToday ? (
            <span className="inline-flex items-center gap-1.5 font-semibold text-[color:var(--ink)]">
              <span className="inline-block h-3 w-0.5 bg-[color:var(--ink)]" />
              {t.tasks.ganttToday}
            </span>
          ) : null}
        </div>
      </div>

      <div className="overflow-x-auto border border-[color:var(--line)] bg-white">
        <div className="min-w-[860px]">
          <div className="grid grid-cols-[240px_minmax(0,1fr)] border-b border-[color:var(--line)] bg-[color:var(--mist)]/70">
            <div className="px-4 py-3 text-[11px] font-bold uppercase tracking-wide text-[color:var(--muted)]">
              {t.tasks.ganttMember}
            </div>
            <div className="relative h-10 px-3">
              {timeline.ticks.map((tick, index) => {
                const left = ((tick - timeline.min) / timeline.span) * 100;
                const shift =
                  index === 0 ? "translateX(0)" : index === timeline.ticks.length - 1 ? "translateX(-100%)" : "translateX(-50%)";
                return (
                  <span
                    key={tick}
                    className="absolute top-3 whitespace-nowrap text-[10px] font-semibold text-[color:var(--muted)]"
                    style={{ left: `${left}%`, transform: shift }}
                  >
                    {formatDayLabel(tick, dateLocale)}
                  </span>
                );
              })}
              {showToday ? (
                <span
                  className="absolute top-1 text-[10px] font-bold text-[color:var(--ink)]"
                  style={{ left: `${todayLeft}%`, transform: "translateX(-50%)" }}
                >
                  {t.tasks.ganttToday}
                </span>
              ) : null}
            </div>
          </div>

          {rows.map((row) => (
            <div key={row.id} className="border-b border-[color:var(--line)] last:border-b-0">
              <div className="flex items-center gap-3 border-b border-[color:var(--line)] bg-[color:var(--mist)]/40 px-4 py-2">
                {row.photo ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={row.photo} alt="" className="h-8 w-8 object-cover" />
                ) : (
                  <div className="flex h-8 w-8 items-center justify-center bg-white text-xs font-bold text-[color:var(--ink)]">
                    {row.name.slice(0, 1).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <p className="break-words text-sm font-bold [overflow-wrap:anywhere]">{row.name}</p>
                  <p className="text-xs text-[color:var(--muted)]">
                    {row.activities.length === 1
                      ? t.tasks.ganttOne
                      : formatAdmin(t.tasks.ganttMany, { count: row.activities.length })}
                  </p>
                </div>
              </div>

              {row.activities.map((activity) => {
                const start = parseDay(activity.date);
                const endRaw = parseDay(activity.finishedDate);
                const progress = getActivityProgress(activity);
                const status = colors[activity.status];
                const from = formatFullDay(activity.date, dateLocale, t.tasks.ganttNoStart);
                const to = formatFullDay(activity.finishedDate, dateLocale, t.tasks.ganttNoEnd);
                const end = start == null ? null : Math.max(endRaw ?? start, start);
                const left = start == null || end == null ? 0 : ((start - timeline.min) / timeline.span) * 100;
                const width =
                  start == null || end == null
                    ? 0
                    : Math.max(((end - start + DAY) / timeline.span) * 100, 1.5);

                return (
                  <div
                    key={activity.id}
                    className="grid grid-cols-[240px_minmax(0,1fr)] border-b border-[color:var(--line)] last:border-b-0"
                  >
                    <button
                      type="button"
                      onClick={() => onOpenActivity?.(activity.id)}
                      className="min-w-0 border-r border-[color:var(--line)] px-4 py-3 text-left hover:bg-[color:var(--mist)]/50"
                    >
                      <p className="break-words text-sm font-semibold leading-snug [overflow-wrap:anywhere]">
                        {activity.title}
                      </p>
                      <p className="mt-1 text-[11px] font-semibold" style={{ color: status.bg }}>
                        {status.label}
                      </p>
                      <p className="mt-1 text-[11px] text-[color:var(--muted)]">
                        {formatAdmin(t.tasks.ganttFromTo, { from, to })} · {progress}%
                      </p>
                    </button>
                    <div className="relative min-h-16 px-3">
                      {timeline.ticks.map((tick) => (
                        <span
                          key={tick}
                          className="pointer-events-none absolute inset-y-0 w-px bg-[color:var(--line)]"
                          style={{ left: `calc(0.75rem + ((100% - 1.5rem) * ${(tick - timeline.min) / timeline.span}))` }}
                          aria-hidden
                        />
                      ))}
                      {showToday ? (
                        <span
                          className="pointer-events-none absolute inset-y-0 w-0.5 bg-[color:var(--ink)]"
                          style={{ left: `calc(0.75rem + ((100% - 1.5rem) * ${todayLeft / 100}))` }}
                          aria-hidden
                        />
                      ) : null}
                      {start == null ? (
                        <p className="relative flex h-full items-center text-xs text-[color:var(--muted)]">
                          {t.tasks.ganttNoStart}
                        </p>
                      ) : (
                        <div className="relative flex h-full items-center">
                          <div
                            className="h-3.5 overflow-hidden border"
                            style={{
                              marginLeft: `${left}%`,
                              width: `${width}%`,
                              backgroundColor: `${status.bg}33`,
                              borderColor: status.bg,
                            }}
                            title={`${activity.title} · ${progress}%`}
                          >
                            <div className="h-full" style={{ width: `${progress}%`, backgroundColor: status.bg }} />
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
