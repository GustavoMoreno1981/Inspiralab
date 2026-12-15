import { bogotaDay, spanishDateLabel, spanishMonthLabel } from "@/lib/friendlink/followup";
import type { FriendlinkDirectory, FriendlinkEmployee, GreetingMark } from "@/lib/friendlink/types";

export type ReportPerson = {
  id: string;
  name: string;
  dependencia: string;
  photo: string;
  detail: string;
  birthdayToday: boolean;
};

export type BirthdayReport = {
  id: string;
  name: string;
  dependencia: string;
  photo: string;
  day: string;
  when: string;
  timing: "hoy" | "pasado" | "proximo";
  greeted: boolean;
};

export type FriendlinkReport = {
  today: string;
  todayLabel: string;
  monthName: string;
  monthLabel: string;
  total: number;
  greetedToday: ReportPerson[];
  missedToday: ReportPerson[];
  greetedThisMonth: number;
  birthdays: BirthdayReport[];
};

function fullName(employee: FriendlinkEmployee) {
  return `${employee.firstName} ${employee.lastName}`.trim();
}

function byName(a: { name: string; id: string }, b: { name: string; id: string }) {
  return a.name.localeCompare(b.name, "es", { sensitivity: "base" }) || a.id.localeCompare(b.id);
}

function markOn(marks: GreetingMark[], day: string) {
  return marks.find((mark) => mark.day === day);
}

export function buildFriendlinkReport(directory: FriendlinkDirectory, today = bogotaDay()): FriendlinkReport {
  const month = today.slice(0, 7);
  const monthNumber = today.slice(5, 7);
  const people = directory.dependencias.flatMap((dependencia) =>
    dependencia.employees.map((employee) => ({ employee, dependencia: dependencia.name })),
  );

  const greetedToday: ReportPerson[] = [];
  const missedToday: ReportPerson[] = [];
  let greetedThisMonth = 0;

  for (const { employee, dependencia } of people) {
    const todayMark = markOn(employee.greetings, today);
    const greetedInMonth = employee.greetings.some((mark) => mark.day.startsWith(month) && mark.count > 0);
    if (greetedInMonth) greetedThisMonth += 1;

    const person = {
      id: employee.id,
      name: fullName(employee),
      dependencia,
      photo: employee.photo,
      birthdayToday: employee.birthday.slice(5, 10) === today.slice(5, 10),
    };

    if ((todayMark?.count || 0) > 0) {
      const count = todayMark!.count;
      greetedToday.push({
        ...person,
        detail: count === 1 ? "1 saludo hoy" : `${count} saludos hoy`,
      });
    } else {
      missedToday.push({
        ...person,
        detail: todayMark ? "Marcado sin saludo" : "Todavía sin saludo",
      });
    }
  }

  const birthdays: BirthdayReport[] = people
    .filter(({ employee }) => employee.birthday.slice(5, 7) === monthNumber)
    .map(({ employee, dependencia }) => {
      const day = `${today.slice(0, 4)}-${employee.birthday.slice(5, 10)}`;
      const timing: BirthdayReport["timing"] =
        day === today ? "hoy" : day < today ? "pasado" : "proximo";
      const mark = markOn(employee.greetings, day);
      return {
        id: employee.id,
        name: fullName(employee),
        dependencia,
        photo: employee.photo,
        day,
        when: spanishDateLabel(day),
        timing,
        greeted: (mark?.count || 0) > 0,
      };
    })
    .sort((a, b) => a.day.localeCompare(b.day) || byName(a, b));

  const monthLabel = spanishMonthLabel(today);
  return {
    today,
    todayLabel: spanishDateLabel(today),
    monthName: monthLabel.split(" ")[0]?.toLowerCase() || monthLabel,
    monthLabel,
    total: people.length,
    greetedToday: greetedToday.sort(byName),
    missedToday: missedToday.sort(byName),
    greetedThisMonth,
    birthdays,
  };
}
