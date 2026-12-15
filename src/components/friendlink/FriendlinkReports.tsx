import { PersonPhoto } from "@/components/friendlink/EmployeeFicha";
import { FriendlinkShell } from "@/components/friendlink/FriendlinkShell";
import { buildFriendlinkReport, type BirthdayReport, type ReportPerson } from "@/lib/friendlink/reports";
import type { FriendlinkDirectory } from "@/lib/friendlink/types";

function birthdayDetail(person: BirthdayReport) {
  if (person.timing === "proximo") return "Todavía no llega";
  if (person.timing === "hoy") {
    return person.greeted ? "Cumple hoy y ya lo saludaste" : "Cumple hoy y todavía no lo saludas";
  }
  return person.greeted ? "Ya cumplió y lo saludaste" : "Ya cumplió y no quedó saludo ese día";
}

function PersonList({
  people,
  empty,
}: {
  people: ReportPerson[];
  empty: string;
}) {
  if (!people.length) {
    return <p className="px-4 py-6 text-base text-slate-600">{empty}</p>;
  }

  return (
    <ul className="max-h-96 overflow-y-auto overscroll-contain">
      {people.map((person) => (
        <li
          key={person.id}
          className={
            person.birthdayToday
              ? "fl-birthday-card"
              : "flex items-center gap-3 border-b border-slate-200 px-4 py-3 last:border-b-0"
          }
        >
          {person.birthdayToday && <span className="fl-birthday-lights" aria-hidden="true" />}
          <div
            className={
              person.birthdayToday
                ? "relative flex items-center gap-3 rounded-[1.15rem] bg-[#fffaf3] px-4 py-3"
                : "contents"
            }
          >
            <PersonPhoto name={person.name} photo={person.photo} />
            <div className="min-w-0">
              <p className="truncate text-base font-bold">{person.name}</p>
              <p className="truncate text-sm text-slate-600">
                {[person.dependencia, person.detail].filter(Boolean).join(" · ")}
              </p>
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}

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

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
          <header className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-4">
            <h2 className="font-[family-name:var(--font-display)] text-xl font-bold">Saludaste</h2>
            <span className="rounded-full bg-[#c6f54a] px-2.5 py-1 text-sm font-bold text-slate-950">
              {report.greetedToday.length}
            </span>
          </header>
          <PersonList people={report.greetedToday} empty="Hoy no hay saludos registrados." />
        </section>

        <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
          <header className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-4">
            <h2 className="font-[family-name:var(--font-display)] text-xl font-bold">No saludaste</h2>
            <span className="rounded-full bg-slate-100 px-2.5 py-1 text-sm font-bold text-slate-950">
              {report.missedToday.length}
            </span>
          </header>
          <PersonList people={report.missedToday} empty="Hoy ya quedaron todos saludados." />
        </section>
      </div>

      <p className="mt-3 text-sm text-slate-600">
        En {report.monthName} saludaste al menos una vez a {monthCount} de {report.total}.
      </p>

      <section className="mt-4 overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
        <header className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-4">
          <h2 className="font-[family-name:var(--font-display)] text-xl font-bold">
            Cumpleañeros de {report.monthName}
          </h2>
          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-sm font-bold text-slate-950">
            {report.birthdays.length}
          </span>
        </header>
        {report.birthdays.length ? (
          <ul className="max-h-[32rem] overflow-y-auto overscroll-contain">
            {report.birthdays.map((person) => {
              const birthdayToday = person.timing === "hoy";
              return (
                <li
                  key={person.id}
                  className={
                    birthdayToday
                      ? "fl-birthday-card"
                      : "flex items-center gap-3 border-b border-slate-200 px-4 py-3 last:border-b-0"
                  }
                >
                  {birthdayToday && <span className="fl-birthday-lights" aria-hidden="true" />}
                  <div className={birthdayToday ? "relative flex items-center gap-3 rounded-[1.15rem] bg-[#fffaf3] px-4 py-3" : "contents"}>
                    <PersonPhoto name={person.name} photo={person.photo} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-base font-bold">{person.name}</p>
                      <p className="truncate text-sm text-slate-600">
                        {[person.dependencia, person.when].filter(Boolean).join(" · ")}
                      </p>
                      <p className="mt-1 text-sm font-semibold text-slate-800">{birthdayDetail(person)}</p>
                    </div>
                    {person.timing !== "proximo" && (
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-1 text-sm font-bold ${
                          person.greeted ? "bg-[#c6f54a] text-slate-950" : "bg-slate-100 text-slate-700"
                        }`}
                      >
                        {person.greeted ? "Saludado" : "Sin saludo"}
                      </span>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="px-4 py-6 text-base text-slate-600">Este mes no hay cumpleañeros.</p>
        )}
      </section>
    </FriendlinkShell>
  );
}
