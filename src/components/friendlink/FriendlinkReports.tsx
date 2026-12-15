import { FriendlinkReportLists } from "@/components/friendlink/FriendlinkReportLists";
import { FriendlinkShell } from "@/components/friendlink/FriendlinkShell";
import { buildFriendlinkReport } from "@/lib/friendlink/reports";
import type { FriendlinkDirectory } from "@/lib/friendlink/types";

export function FriendlinkReports({ directory }: { directory: FriendlinkDirectory }) {
  const report = buildFriendlinkReport(directory);
  const monthCount =
    report.greetedThisMonth === 1
      ? "1 persona"
      : `${report.greetedThisMonth} personas`;

  return (
    <FriendlinkShell>
      <section>
        <p className="text-sm font-semibold tracking-[0.08em] text-slate-500 uppercase">FriendLink</p>
        <h1 className="mt-1 font-[family-name:var(--font-display)] text-3xl font-bold">Informes</h1>
        <p className="mt-2 max-w-2xl text-base leading-6 text-slate-600">
          Hoy, {report.todayLabel}. Los saludos son los de este día. Los cumpleañeros son los de {report.monthName}.
        </p>
      </section>

      <dl className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm">
          <dt className="text-sm font-semibold text-slate-500">Saludaste hoy</dt>
          <dd className="mt-1 font-[family-name:var(--font-display)] text-3xl font-bold">{report.greetedToday.length}</dd>
        </div>
        <div className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm">
          <dt className="text-sm font-semibold text-slate-500">Sin saludo hoy</dt>
          <dd className="mt-1 font-[family-name:var(--font-display)] text-3xl font-bold">{report.missedToday.length}</dd>
        </div>
        <div className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm">
          <dt className="text-sm font-semibold text-slate-500">Cumpleañeros del mes</dt>
          <dd className="mt-1 font-[family-name:var(--font-display)] text-3xl font-bold">{report.birthdays.length}</dd>
        </div>
      </dl>

      <FriendlinkReportLists
        greetedToday={report.greetedToday}
        missedToday={report.missedToday}
        birthdays={report.birthdays}
        monthName={report.monthName}
        monthSummary={`En ${report.monthName} saludaste al menos una vez a ${monthCount} de ${report.total}.`}
      />
    </FriendlinkShell>
  );
}
