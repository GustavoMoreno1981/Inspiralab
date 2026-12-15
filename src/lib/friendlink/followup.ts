import type { GreetingMark } from "@/lib/friendlink/types";

const MONTHS = [
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "septiembre",
  "octubre",
  "noviembre",
  "diciembre",
];

export function localDay(date = new Date()) {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

export function bogotaDay(date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Bogota",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

function shiftDay(day: string, amount: number) {
  const [year, month, date] = day.split("-").map(Number);
  return localDay(new Date(year, month - 1, date + amount));
}

export function isTrackableDay(day: string, now = new Date()) {
  const today = bogotaDay(now);
  return day === today || day === shiftDay(today, -1) || day === shiftDay(today, 1);
}

export function applyGreeting(marks: GreetingMark[], day: string, kind: "greeted" | "missed") {
  const current = marks.find((item) => item.day === day);
  const count = kind === "missed" ? 0 : Math.min(99, (current?.count || 0) + 1);
  return marks
    .filter((item) => item.day !== day)
    .concat({ day, count })
    .sort((a, b) => a.day.localeCompare(b.day))
    .slice(-400);
}

export function weekBounds(today: string) {
  const [year, month, date] = today.split("-").map(Number);
  const current = new Date(year, month - 1, date);
  const weekday = current.getDay();
  const mondayOffset = weekday === 0 ? -6 : 1 - weekday;
  const days: string[] = [];
  for (let index = 0; index < 7; index += 1) {
    days.push(localDay(new Date(year, month - 1, date + mondayOffset + index)));
  }
  return days;
}

export function weekGreetingCount(marks: GreetingMark[], today: string) {
  const days = new Set(weekBounds(today));
  return marks.reduce((sum, mark) => (days.has(mark.day) ? sum + mark.count : sum), 0);
}

export function spanishDateLabel(day: string) {
  const date = Number(day.slice(8, 10));
  const month = Number(day.slice(5, 7));
  return `${date} de ${MONTHS[month - 1] || ""}`;
}

export function spanishMonthLabel(day: string) {
  const name = MONTHS[Number(day.slice(5, 7)) - 1] || "";
  const titled = name ? `${name.charAt(0).toUpperCase()}${name.slice(1)}` : "";
  return `${titled} ${day.slice(0, 4)}`.trim();
}

export function birthdayStatus(birthday: string, today: string) {
  const month = Number(birthday.slice(5, 7));
  const date = Number(birthday.slice(8, 10));
  const [year, todayMonth, todayDate] = today.split("-").map(Number);
  const current = new Date(year, todayMonth - 1, todayDate);
  let next = new Date(year, month - 1, date);
  if (next < current) next = new Date(year + 1, month - 1, date);
  const diff = Math.round((next.getTime() - current.getTime()) / 86400000);
  const when = `${date} de ${MONTHS[month - 1] || ""}`;
  if (diff === 0) return { diff, short: "Cumple años hoy", detail: `Hoy cumple años, el ${when}.` };
  if (diff === 1) return { diff, short: "Cumple mañana", detail: `Mañana cumple años, el ${when}.` };
  if (diff <= 7) {
    return { diff, short: `Cumple en ${diff} días`, detail: `Cumple en ${diff} días, el ${when}.` };
  }
  if (diff <= 30) {
    return { diff, short: `Cumple el ${when}`, detail: `Cumple el ${when}. Faltan ${diff} días.` };
  }
  return { diff, short: `Cumple el ${when}`, detail: `Cumple el ${when}. Faltan ${diff} días.` };
}
