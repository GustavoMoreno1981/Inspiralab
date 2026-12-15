"use client";

import { useState, type ReactNode } from "react";
import { PersonPhoto } from "@/components/friendlink/EmployeeFicha";
import { EmployeePhotoModal, type EmployeePhotoView } from "@/components/friendlink/EmployeePhotoModal";
import type { BirthdayReport, ReportPerson } from "@/lib/friendlink/reports";

function birthdayDetail(person: BirthdayReport) {
  if (person.timing === "proximo") return "Todavía no llega";
  if (person.timing === "hoy") {
    return person.greeted ? "Cumple hoy y ya lo saludaste" : "Cumple hoy y todavía no lo saludas";
  }
  return person.greeted ? "Ya cumplió y lo saludaste" : "Ya cumplió y no quedó saludo ese día";
}

function EmployeeRow({
  name,
  photo,
  birthdayToday,
  onOpen,
  children,
}: {
  name: string;
  photo: string;
  birthdayToday: boolean;
  onOpen: (photo: EmployeePhotoView) => void;
  children: ReactNode;
}) {
  const className = birthdayToday
    ? "relative flex w-full items-center gap-3 rounded-[1.15rem] bg-[#fffaf3] px-4 py-3 text-left"
    : "flex w-full items-center gap-3 px-4 py-3 text-left";

  if (!photo) {
    return <div className={className}>{children}</div>;
  }

  return (
    <button
      type="button"
      onClick={() => onOpen({ src: photo, name })}
      aria-label={`Ver foto de ${name}`}
      className={className}
    >
      {children}
    </button>
  );
}

function PersonList({
  people,
  empty,
  onOpen,
}: {
  people: ReportPerson[];
  empty: string;
  onOpen: (photo: EmployeePhotoView) => void;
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
            person.birthdayToday ? "fl-birthday-card" : "border-b border-slate-200 last:border-b-0"
          }
        >
          {person.birthdayToday && <span className="fl-birthday-lights" aria-hidden="true" />}
          <EmployeeRow
            name={person.name}
            photo={person.photo}
            birthdayToday={person.birthdayToday}
            onOpen={onOpen}
          >
            <PersonPhoto name={person.name} photo={person.photo} />
            <div className="min-w-0">
              <p className="truncate text-base font-bold">{person.name}</p>
              <p className="truncate text-sm text-slate-600">
                {[person.dependencia, person.detail].filter(Boolean).join(" · ")}
              </p>
            </div>
          </EmployeeRow>
        </li>
      ))}
    </ul>
  );
}

export function FriendlinkReportLists({
  greetedToday,
  missedToday,
  birthdays,
  monthName,
  monthSummary,
}: {
  greetedToday: ReportPerson[];
  missedToday: ReportPerson[];
  birthdays: BirthdayReport[];
  monthName: string;
  monthSummary: string;
}) {
  const [photoView, setPhotoView] = useState<EmployeePhotoView | null>(null);

  return (
    <>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
          <header className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-4">
            <h2 className="font-[family-name:var(--font-display)] text-xl font-bold">Saludaste</h2>
            <span className="rounded-full bg-[#c6f54a] px-2.5 py-1 text-sm font-bold text-slate-950">
              {greetedToday.length}
            </span>
          </header>
          <PersonList people={greetedToday} empty="Hoy no hay saludos registrados." onOpen={setPhotoView} />
        </section>

        <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
          <header className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-4">
            <h2 className="font-[family-name:var(--font-display)] text-xl font-bold">No saludaste</h2>
            <span className="rounded-full bg-slate-100 px-2.5 py-1 text-sm font-bold text-slate-950">
              {missedToday.length}
            </span>
          </header>
          <PersonList people={missedToday} empty="Hoy ya quedaron todos saludados." onOpen={setPhotoView} />
        </section>
      </div>

      <p className="mt-3 text-sm text-slate-600">{monthSummary}</p>

      <section className="mt-4 overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
        <header className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-4">
          <h2 className="font-[family-name:var(--font-display)] text-xl font-bold">
            Cumpleañeros de {monthName}
          </h2>
          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-sm font-bold text-slate-950">
            {birthdays.length}
          </span>
        </header>
        {birthdays.length ? (
          <ul className="max-h-[32rem] overflow-y-auto overscroll-contain">
            {birthdays.map((person) => {
              const birthdayToday = person.timing === "hoy";
              return (
                <li
                  key={person.id}
                  className={
                    birthdayToday ? "fl-birthday-card" : "border-b border-slate-200 last:border-b-0"
                  }
                >
                  {birthdayToday && <span className="fl-birthday-lights" aria-hidden="true" />}
                  <EmployeeRow
                    name={person.name}
                    photo={person.photo}
                    birthdayToday={birthdayToday}
                    onOpen={setPhotoView}
                  >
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
                  </EmployeeRow>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="px-4 py-6 text-base text-slate-600">Este mes no hay cumpleañeros.</p>
        )}
      </section>

      <EmployeePhotoModal photo={photoView} onClose={() => setPhotoView(null)} />
    </>
  );
}
