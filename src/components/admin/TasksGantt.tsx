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

function monthBands(min: number, max: number, span: number, locale: string) {
  const bands: { key: string; label: string; width: number }[] = [];
  const start = new Date(min);
  let year = start.getUTCFullYear();
  let month = start.getUTCMonth();
  let cursor = min;
  while (cursor < max) {
    const next = Date.UTC(year, month + 1, 1);
    const end = Math.min(next, max);
    bands.push({
      key: `${year}-${month}`,
      label: new Date(cursor).toLocaleDateString(locale, {
        month: "short",
        year: "numeric",
        timeZone: "UTC",
      }),
      width: ((end - cursor) / span) * 100,
    });
    cursor = end;
    month += 1;
    if (month > 11) {
      month = 0;
      year += 1;
    }
  }
  return bands;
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
    return { min, max, span };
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
  const bands = monthBands(timeline.min, timeline.max, timeline.span, dateLocale);
  const chartMin = Math.max(1040, 260 + bands.length * 150);

  function rangeLabel(start: number, end: number) {
    return `${formatDayLabel(start, dateLocale)} – ${formatDayLabel(end, dateLocale)}`;
  }

  function exportPdf() {
    if (!timeline) return;
    const legend = (Object.keys(colors) as TaskStatus[])
      .map(
        (status) =>
          `<span class="legend"><i style="background:${colors[status].bg}"></i>${escapeHtml(colors[status].label)}</span>`,
      )
      .join("");

    const monthHtml = bands
      .map(
        (band) =>
          `<div class="month" style="width:${band.width}%">${escapeHtml(band.label)}</div>`,
      )
      .join("");
    const todayHtml = showToday
      ? `<div class="today" style="left:${todayLeft}%"><span>${escapeHtml(t.tasks.ganttToday)}</span></div>`
      : "";
    const todayLine = showToday ? `<div class="today" style="left:${todayLeft}%"></div>` : "";
    const scale = `<div class="scale"><div></div><div class="months">${monthHtml}${todayHtml}</div></div>`;

    const body = rows
      .map((row) => {
        const photo = row.photo
          ? `<img src="${escapeHtml(row.photo)}" alt="" />`
          : `<div class="avatar">${escapeHtml(row.name.slice(0, 1).toUpperCase())}</div>`;
        const count =
          row.activities.length === 1
            ? t.tasks.ganttOne
            : formatAdmin(t.tasks.ganttMany, { count: row.activities.length });
        const bars = row.activities
          .map((activity) => {
            const start = parseDay(activity.date);
            const endRaw = parseDay(activity.finishedDate);
            const status = colors[activity.status];
            const progress = getActivityProgress(activity);
            const from = formatFullDay(activity.date, dateLocale, t.tasks.ganttNoStart);
            const to = formatFullDay(activity.finishedDate, dateLocale, t.tasks.ganttNoEnd);
            let mark = `<div class="missing">${escapeHtml(t.tasks.ganttNoStart)}</div>`;
            if (start != null) {
              const end = Math.max(endRaw ?? start, start);
              const left = ((start - timeline.min) / timeline.span) * 100;
              const width = Math.max(((end - start + DAY) / timeline.span) * 100, 0.6);
              const labelOnRight = left + width < 68;
              const whenStyle = labelOnRight
                ? `left:${left + width}%;margin-left:6px;`
                : `left:${left}%;transform:translateX(calc(-100% - 6px));`;
              mark = `<div class="bar" style="left:${left}%;width:${width}%;background:${status.bg}33;border-color:${status.bg};"><div style="width:${progress}%;background:${status.bg};"></div></div>
                <div class="when" style="${whenStyle}color:${status.bg};">${escapeHtml(rangeLabel(start, end))}</div>
                ${todayLine}`;
            }
            return `<div class="gantt-row">
              <div class="side">
                <b>${escapeHtml(activity.title)}</b>
                <small style="color:${status.bg}">${escapeHtml(status.label)} · ${progress}%</small>
                <small>${escapeHtml(from)} → ${escapeHtml(to)}</small>
              </div>
              <div class="track">${monthHtml.replaceAll('class="month"', 'class="lane"')}${mark}</div>
            </div>`;
          })
          .join("");
        return `<section class="person-block">
          <div class="person">${photo}<div><strong>${escapeHtml(row.name)}</strong><div class="count">${escapeHtml(count)}</div></div></div>
          ${scale}
          ${bars}
        </section>`;
      })
      .join("");

    const html = `<!DOCTYPE html>
<html lang="${locale}">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(t.tasks.ganttTitle)}</title>
  <style>
    body { font-family: system-ui, sans-serif; color: #111; padding: 20px; margin: 0; }
    h1 { font-size: 20px; margin: 0 0 4px; }
    .muted { color: #555; font-size: 12px; margin: 0 0 8px; }
    .legend { display: inline-flex; align-items: center; gap: 6px; margin: 0 12px 8px 0; font-size: 12px; }
    .legend i { width: 10px; height: 10px; display: inline-block; }
    .person-block { margin: 16px 0 22px; page-break-inside: avoid; }
    .person { display: flex; align-items: center; gap: 10px; margin-bottom: 6px; }
    .person img, .avatar { width: 40px; height: 40px; object-fit: cover; }
    .avatar { display: flex; align-items: center; justify-content: center; background: #f3f3f3; font-weight: 700; }
    .count { color: #666; font-size: 12px; }
    .scale, .gantt-row { display: grid; grid-template-columns: 230px 1fr; }
    .months, .track { position: relative; display: flex; min-height: 28px; background: #fafafa; }
    .month, .lane { box-sizing: border-box; border-left: 1px solid #ddd; font-size: 11px; font-weight: 700; padding: 6px 4px; overflow: hidden; white-space: nowrap; }
    .lane { padding: 0; font-size: 0; }
    .track { height: 42px; }
    .today { position: absolute; top: 0; bottom: 0; width: 2px; background: #111; z-index: 2; }
    .today span { position: absolute; top: 0; left: 3px; font-size: 9px; font-weight: 700; background: #fff; }
    .bar { position: absolute; top: 12px; height: 16px; border: 1px solid; z-index: 1; }
    .bar > div { height: 100%; }
    .when { position: absolute; top: 11px; font-size: 11px; font-weight: 700; white-space: nowrap; background: #fff; padding: 0 4px; z-index: 3; }
    .side { padding: 6px 10px 6px 0; }
    .side b { display: block; font-size: 12px; }
    .side small { display: block; color: #555; font-size: 11px; }
    .missing { font-size: 11px; color: #777; padding: 12px; }
    .gantt-row { border-top: 1px solid #eee; }
    @media print { body { padding: 0; } @page { margin: 10mm; size: landscape; } }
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
        <div style={{ minWidth: chartMin }}>
          <div className="grid grid-cols-[240px_minmax(0,1fr)] border-b border-[color:var(--line)] bg-[color:var(--mist)]/70">
            <div className="px-4 py-3 text-[11px] font-bold uppercase tracking-wide text-[color:var(--muted)]">
              {t.tasks.ganttMember}
            </div>
            <div className="relative flex min-h-10">
              {bands.map((band) => (
                <div
                  key={band.key}
                  className="truncate border-l border-[color:var(--line)] px-2 py-2 text-[11px] font-bold text-[color:var(--ink)]"
                  style={{ width: `${band.width}%` }}
                >
                  {band.label}
                </div>
              ))}
              {showToday ? (
                <span
                  className="absolute top-1 z-10 bg-white px-1 text-[10px] font-bold text-[color:var(--ink)]"
                  style={{ left: `${todayLeft}%` }}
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
                  <img src={row.photo} alt="" className="h-10 w-10 object-cover" />
                ) : (
                  <div className="flex h-10 w-10 items-center justify-center bg-white text-sm font-bold text-[color:var(--ink)]">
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
                    : Math.max(((end - start + DAY) / timeline.span) * 100, 0.4);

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
                    <div className="relative h-14">
                      <div className="pointer-events-none absolute inset-0 flex" aria-hidden>
                        {bands.map((band) => (
                          <div
                            key={band.key}
                            className="h-full border-l border-[color:var(--line)]"
                            style={{ width: `${band.width}%` }}
                          />
                        ))}
                      </div>
                      {showToday ? (
                        <span
                          className="pointer-events-none absolute inset-y-0 z-10 w-0.5 bg-[color:var(--ink)]"
                          style={{ left: `${todayLeft}%` }}
                          aria-hidden
                        />
                      ) : null}
                      {start == null || end == null ? (
                        <p className="relative flex h-full items-center px-3 text-xs text-[color:var(--muted)]">
                          {t.tasks.ganttNoStart}
                        </p>
                      ) : (
                        <>
                          <div
                            className="absolute top-4 z-[1] h-5 overflow-hidden border"
                            style={{
                              left: `${left}%`,
                              width: `${width}%`,
                              backgroundColor: `${status.bg}33`,
                              borderColor: status.bg,
                            }}
                            title={rangeLabel(start, end)}
                          >
                            <div className="h-full" style={{ width: `${progress}%`, backgroundColor: status.bg }} />
                          </div>
                          <span
                            className="absolute top-4 z-[2] whitespace-nowrap bg-white/95 px-1 text-[11px] font-bold leading-5"
                            style={
                              left + width < 68
                                ? { left: `calc(${left + width}% + 6px)`, color: status.bg }
                                : {
                                    left: `${left}%`,
                                    transform: "translateX(calc(-100% - 6px))",
                                    color: status.bg,
                                  }
                            }
                          >
                            {rangeLabel(start, end)}
                          </span>
                        </>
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
