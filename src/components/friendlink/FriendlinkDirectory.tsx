"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { useToast } from "@/components/admin/AdminToast";
import { PersonPhoto } from "@/components/friendlink/EmployeeFicha";
import { FriendlinkShell } from "@/components/friendlink/FriendlinkShell";
import { birthdayStatus, localDay, weekGreetingCount } from "@/lib/friendlink/followup";
import type { FriendlinkDirectory, FriendlinkEmployee, GreetingMark } from "@/lib/friendlink/types";

type Focus = "all" | "pending" | "birthdayToday" | "birthday" | "calamity";

type Panel =
  | { employeeId: string; kind: "birthday" }
  | { employeeId: string; kind: "note" | "calamity"; draft: string };

function fold(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function tidyQuery(value: string) {
  return value
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .replace(/[,;|/]+/g, " ")
    .replace(/\s+/g, " ")
    .replace(/^\s+/, "");
}

const LETTERS = [
  "A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "K", "L", "M", "N", "Ñ",
  "O", "P", "Q", "R", "S", "T", "U", "V", "W", "X", "Y", "Z",
] as const;

function displayName(employee: FriendlinkEmployee) {
  return `${employee.firstName} ${employee.lastName}`.trim();
}

function nameInitial(employee: FriendlinkEmployee) {
  const char = Array.from(employee.firstName.trim())[0] ?? "";
  if (!char) return "";
  const upper = char.toLocaleUpperCase("es");
  if (upper === "Ñ") return "Ñ";
  const base = upper.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  return (LETTERS as readonly string[]).includes(base) ? base : "";
}

function contactLabel(count: number) {
  return count === 1 ? "1 contacto" : `${count} contactos`;
}

function todayGreeting(marks: GreetingMark[], today: string) {
  return marks.find((mark) => mark.day === today) ?? null;
}

function matchesQuery(employee: FriendlinkEmployee, query: string) {
  if (!query) return true;
  const years = [...query.matchAll(/\b(?:19|20)\d{2}\b/g)].map((match) => match[0]);
  if (years.length > 0 && !years.includes(employee.startedOn.slice(0, 4))) return false;
  const words = query
    .split(" ")
    .filter((part) => part.length > 0 && !/^(?:19|20)\d{2}$/.test(part) && part !== "ano" && part !== "ingreso" && part !== "ingresaron" && part !== "desde");
  if (words.length === 0) return true;
  const name = fold(`${employee.firstName} ${employee.lastName}`);
  if (words.every((part) => name.includes(part))) return true;
  const phone = fold(employee.phone).replace(/\s+/g, "");
  const email = fold(employee.email);
  const compact = words.join("");
  return phone.includes(compact) || email.includes(words.join(" "));
}

function inFocus(employee: FriendlinkEmployee, focus: Focus, today: string) {
  if (focus === "pending") return (todayGreeting(employee.greetings, today)?.count || 0) === 0;
  if (focus === "birthdayToday") return birthdayStatus(employee.birthday, today).diff === 0;
  if (focus === "birthday") return birthdayStatus(employee.birthday, today).diff <= 30;
  if (focus === "calamity") return Boolean(employee.calamity.trim());
  return true;
}

async function readError(response: Response) {
  const data = (await response.json().catch(() => null)) as { error?: string } | null;
  return data?.error || "No se pudo guardar el seguimiento.";
}

const BATCH_SIZE = 10;
const GREET_ANIMATION_MS = 1800;
const GREET_MOVE_MS = 2000;

const CONFETTI = [
  { x: "-150px", y: "-78px", r: "220deg", c: "#c6f54a", d: "0s", w: "14px", h: "14px" },
  { x: "146px", y: "-86px", r: "-170deg", c: "#6d4dff", d: "0.04s", w: "10px", h: "18px" },
  { x: "-96px", y: "-128px", r: "120deg", c: "#ffffff", d: "0.02s", w: "12px", h: "12px" },
  { x: "108px", y: "-136px", r: "80deg", c: "#c6f54a", d: "0.08s", w: "8px", h: "16px" },
  { x: "-168px", y: "18px", r: "260deg", c: "#24185c", d: "0.05s", w: "12px", h: "8px" },
  { x: "172px", y: "8px", r: "-240deg", c: "#6d4dff", d: "0.06s", w: "14px", h: "14px" },
  { x: "-36px", y: "-156px", r: "40deg", c: "#c6f54a", d: "0.1s", w: "9px", h: "9px" },
  { x: "42px", y: "-160px", r: "-30deg", c: "#ffffff", d: "0.07s", w: "11px", h: "11px" },
  { x: "-128px", y: "72px", r: "180deg", c: "#6d4dff", d: "0.03s", w: "8px", h: "14px" },
  { x: "124px", y: "78px", r: "-200deg", c: "#c6f54a", d: "0.09s", w: "13px", h: "7px" },
  { x: "0px", y: "-168px", r: "90deg", c: "#24185c", d: "0.12s", w: "10px", h: "10px" },
  { x: "-64px", y: "92px", r: "300deg", c: "#ffffff", d: "0.11s", w: "7px", h: "16px" },
];

function ContactRow({
  employee,
  showDependencia,
  dependenciaName,
  busy,
  celebrate,
  onGreet,
  onOpen,
}: {
  employee: FriendlinkEmployee;
  showDependencia: boolean;
  dependenciaName: string;
  busy: boolean;
  celebrate: boolean;
  onGreet: (kind: "greeted" | "missed") => void;
  onOpen: (kind: "birthday" | "note" | "calamity") => void;
}) {
  const today = localDay();
  const fullName = `${employee.firstName} ${employee.lastName}`.trim();
  const birthday = birthdayStatus(employee.birthday, today);
  const greeting = todayGreeting(employee.greetings, today);
  const weekCount = weekGreetingCount(employee.greetings, today);
  const greetedToday = (greeting?.count || 0) > 0;
  const missedToday = greeting?.count === 0;
  const marked = greetedToday || celebrate;
  const todayText = greetedToday
    ? greeting!.count === 1
      ? "Hoy lo saludaste 1 vez"
      : `Hoy lo saludaste ${greeting!.count} veces`
    : missedToday
      ? "Hoy marcaste que no lo saludaste"
      : "Hoy todavía no lo saludas";
  const weekText = weekCount === 1 ? "1 saludo esta semana" : `${weekCount} saludos esta semana`;
  const context = [showDependencia ? dependenciaName : "", employee.nationality].filter(Boolean).join(" · ");
  const birthdayToday = birthday.diff === 0;

  return (
    <article
      className={
        birthdayToday
          ? "fl-birthday-card relative overflow-hidden"
          : `relative overflow-hidden border-b border-slate-200 px-4 py-4 last:border-b-0 ${
              celebrate ? "fl-greet-flash" : greetedToday ? "border-l-4 border-l-[#c6f54a] bg-[#f3f6ee]" : ""
            }`
      }
    >
      {birthdayToday && <span className="fl-birthday-lights" aria-hidden="true" />}
      {celebrate && (
        <div className="fl-burst" aria-hidden>
          <span className="fl-shine" />
          <span className="fl-ring" />
          <span className="fl-ring-2" />
          <span className="fl-check">✓</span>
          {CONFETTI.map((piece) => (
            <span
              key={`${piece.x}-${piece.y}`}
              className="fl-piece"
              style={
                {
                  "--x": piece.x,
                  "--y": piece.y,
                  "--r": piece.r,
                  "--c": piece.c,
                  "--d": piece.d,
                  "--w": piece.w,
                  "--h": piece.h,
                } as CSSProperties
              }
            />
          ))}
        </div>
      )}
      <div className={birthdayToday ? "relative rounded-[1.15rem] bg-[#fffaf3] px-4 py-4" : "contents"}>
      <div className="flex min-w-0 items-start gap-3">
        <PersonPhoto name={fullName} photo={employee.photo} />
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-center gap-2">
            <h3 className="min-w-0 flex-1 truncate text-base font-bold">{fullName}</h3>
            {marked && (
              <span className="shrink-0 rounded-full bg-[#c6f54a] px-2.5 py-1 text-sm font-bold text-slate-950">
                Saludado
              </span>
            )}
          </div>
          {context && <p className="truncate text-base text-slate-600">{context}</p>}
          <p className="mt-1 text-base font-semibold">{todayText}</p>
          <p className="text-base text-slate-700">
            {weekText}
            <span className="text-slate-400"> · </span>
            <span
              className={
                birthday.diff === 0
                  ? "rounded-full bg-[#c6f54a] px-2 py-0.5 font-semibold text-slate-950"
                  : "font-semibold"
              }
            >
              {birthday.short}
            </span>
          </p>
          {(employee.phone || employee.email) && (
            <p className="mt-1 flex flex-col text-base">
              {employee.phone && (
                <a href={`tel:${employee.phone}`} className="underline underline-offset-2">
                  {employee.phone}
                </a>
              )}
              {employee.email && (
                <a href={`mailto:${employee.email}`} className="underline underline-offset-2 break-all">
                  {employee.email}
                </a>
              )}
            </p>
          )}
          {employee.calamity.trim() && (
            <p className="mt-1 truncate text-base font-semibold text-amber-900">{employee.calamity}</p>
          )}
          {employee.note.trim() && <p className="mt-1 truncate text-base text-slate-600">{employee.note}</p>}
        </div>
      </div>
      <div className="mt-3 flex flex-col gap-2 lg:flex-row">
        <div className="grid flex-1 grid-cols-2 gap-2">
          <button
            type="button"
            disabled={busy}
            aria-pressed={greetedToday}
            onClick={() => onGreet("greeted")}
            className={`min-h-12 rounded-xl px-2 text-base leading-tight font-semibold disabled:opacity-60 ${
              marked ? "bg-[#c6f54a] text-slate-950" : "bg-[#6d4dff] text-white"
            }`}
          >
            {marked ? "Saludado" : "Lo saludé"}
          </button>
          <button
            type="button"
            disabled={busy}
            aria-pressed={missedToday}
            onClick={() => onGreet("missed")}
            className={`min-h-12 rounded-xl px-2 text-base leading-tight font-semibold disabled:opacity-60 ${
              missedToday ? "bg-slate-200 text-slate-900" : "border border-slate-200 bg-white"
            }`}
          >
            No lo saludé
          </button>
        </div>
        <div className="grid flex-1 grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => onOpen("birthday")}
            className="min-h-12 rounded-xl border border-slate-200 bg-white px-2 text-base font-semibold"
          >
            Cumpleaños
          </button>
          <button
            type="button"
            onClick={() => onOpen("calamity")}
            className={`min-h-12 rounded-xl px-2 text-base font-semibold ${
              employee.calamity.trim() ? "bg-amber-100 text-amber-950" : "border border-slate-200 bg-white"
            }`}
          >
            Calamidad
          </button>
          <button
            type="button"
            onClick={() => onOpen("note")}
            className={`min-h-12 rounded-xl px-2 text-base font-semibold ${
              employee.note.trim() ? "bg-slate-100 text-slate-900" : "border border-slate-200 bg-white"
            }`}
          >
            Nota
          </button>
        </div>
      </div>
      </div>
    </article>
  );
}

export function FriendlinkDirectory({ directory }: { directory: FriendlinkDirectory }) {
  const toast = useToast();
  const [current, setCurrent] = useState(directory);
  const [dependenciaId, setDependenciaId] = useState("");
  const [query, setQuery] = useState("");
  const [focus, setFocus] = useState<Focus>("all");
  const [letter, setLetter] = useState("");
  const [busyId, setBusyId] = useState("");
  const [celebrateId, setCelebrateId] = useState("");
  const [greetedTail, setGreetedTail] = useState<string[]>([]);
  const [greetedHold, setGreetedHold] = useState<string[]>([]);
  const greetTimers = useRef(new Map<string, number>());
  const [panel, setPanel] = useState<Panel | null>(null);
  const [shown, setShown] = useState(BATCH_SIZE);
  const today = localDay();
  const readableQuery = query.trim();
  const foldedQuery = fold(readableQuery);
  const searching = foldedQuery.length > 0;
  const dependencias = current.dependencias;

  const pool = useMemo(() => {
    const source =
      dependenciaId === "all" || dependenciaId === ""
        ? dependencias
        : dependencias.filter((item) => item.id === dependenciaId);
    return source.flatMap((dependencia) =>
      dependencia.employees.map((employee) => ({ employee, dependenciaName: dependencia.name })),
    );
  }, [dependenciaId, dependencias]);

  const pendingCount = pool.filter(({ employee }) => inFocus(employee, "pending", today)).length;
  const birthdayTodayCount = pool.filter(({ employee }) => inFocus(employee, "birthdayToday", today)).length;
  const birthdayCount = pool.filter(({ employee }) => inFocus(employee, "birthday", today)).length;
  const calamityCount = pool.filter(({ employee }) => inFocus(employee, "calamity", today)).length;

  const groups = useMemo(() => {
    const source =
      dependenciaId === "all"
        ? dependencias
        : dependencias.filter((item) => item.id === dependenciaId);
    return source
      .map((dependencia) => ({
        ...dependencia,
        employees: dependencia.employees.filter((employee) => {
          if (!matchesQuery(employee, foldedQuery)) return false;
          if (greetedHold.includes(employee.id) && (focus === "all" || focus === "pending")) return true;
          return inFocus(employee, focus, today);
        }),
      }))
      .filter((dependencia) => dependencia.employees.length > 0);
  }, [dependenciaId, dependencias, focus, foldedQuery, greetedHold, today]);

  const visibleCount = groups.reduce((sum, item) => sum + item.employees.length, 0);
  const rows = useMemo(
    () =>
      groups
        .flatMap((dependencia) =>
          dependencia.employees.map((employee) => ({
            employee,
            dependenciaName: dependencia.name,
          })),
        )
        .sort((a, b) => {
          const aTail = greetedTail.indexOf(a.employee.id);
          const bTail = greetedTail.indexOf(b.employee.id);
          const aHeld = greetedHold.includes(a.employee.id);
          const bHeld = greetedHold.includes(b.employee.id);
          const aGreeted =
            !aHeld && ((todayGreeting(a.employee.greetings, today)?.count || 0) > 0 || aTail !== -1);
          const bGreeted =
            !bHeld && ((todayGreeting(b.employee.greetings, today)?.count || 0) > 0 || bTail !== -1);
          if (aGreeted !== bGreeted) return aGreeted ? 1 : -1;
          if (aGreeted && aTail !== bTail) {
            if (aTail === -1) return -1;
            if (bTail === -1) return 1;
            return aTail - bTail;
          }
          const byName = displayName(a.employee).localeCompare(displayName(b.employee), "es", {
            sensitivity: "base",
          });
          return byName || a.employee.id.localeCompare(b.employee.id);
        }),
    [greetedHold, greetedTail, groups, today],
  );
  const activeLetters = useMemo(() => {
    const set = new Set<string>();
    for (const row of rows) {
      const initial = nameInitial(row.employee);
      if (initial) set.add(initial);
    }
    return set;
  }, [rows]);
  if (letter && !activeLetters.has(letter)) setLetter("");
  const indexedRows = letter ? rows.filter((row) => nameInitial(row.employee) === letter) : rows;
  const listKey = `${dependenciaId}|${focus}|${foldedQuery}|${letter}`;
  const [pageKey, setPageKey] = useState(listKey);
  if (pageKey !== listKey) {
    setPageKey(listKey);
    setShown(BATCH_SIZE);
  }
  const pageRows = indexedRows.slice(0, shown);
  const hasMore = shown < indexedRows.length;
  const panelEmployee = panel
    ? dependencias.flatMap((item) => item.employees).find((employee) => employee.id === panel.employeeId)
    : undefined;

  useEffect(() => {
    if (!celebrateId) return;
    const timer = window.setTimeout(() => setCelebrateId(""), GREET_ANIMATION_MS);
    return () => window.clearTimeout(timer);
  }, [celebrateId]);

  useEffect(() => {
    const timers = greetTimers.current;
    return () => {
      for (const timer of timers.values()) window.clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    if (!panel) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setPanel(null);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [panel]);

  async function patch(
    employeeId: string,
    body: {
      note?: string;
      calamity?: string;
      greeting?: { day: string; kind: "greeted" | "missed" };
    },
    success: string,
  ) {
    setBusyId(employeeId);
    try {
      const response = await fetch(`/api/friendlink/employees/${employeeId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!response.ok) {
        toast.error(await readError(response));
        return false;
      }
      setCurrent((await response.json()) as FriendlinkDirectory);
      toast.success(success);
      return true;
    } finally {
      setBusyId("");
    }
  }

  function openPanel(employee: FriendlinkEmployee, kind: "birthday" | "note" | "calamity") {
    if (kind === "birthday") {
      setPanel({ employeeId: employee.id, kind });
      return;
    }
    setPanel({
      employeeId: employee.id,
      kind,
      draft: kind === "note" ? employee.note : employee.calamity,
    });
  }

  async function savePanel() {
    if (!panel || panel.kind === "birthday") return;
    const clearing = !panel.draft.trim();
    const success =
      panel.kind === "note"
        ? clearing
          ? "Se quitó la nota."
          : "La nota quedó guardada."
        : clearing
          ? "Se quitó la calamidad."
          : "La calamidad quedó guardada.";
    const ok = await patch(
      panel.employeeId,
      panel.kind === "note" ? { note: panel.draft } : { calamity: panel.draft },
      success,
    );
    if (ok) setPanel(null);
  }

  const selectedDependencia = dependencias.find((item) => item.id === dependenciaId);
  const picking = dependenciaId === "" && !searching;
  const filters: { id: Focus; label: string }[] = [
    { id: "all", label: `Todos · ${pool.length}` },
    { id: "pending", label: `Sin saludar hoy · ${pendingCount}` },
    { id: "birthdayToday", label: `Cumplen hoy · ${birthdayTodayCount}` },
    { id: "birthday", label: `Cumplen en un mes · ${birthdayCount}` },
    { id: "calamity", label: `Con calamidad · ${calamityCount}` },
  ];

  return (
    <FriendlinkShell>
      {!dependencias.length ? (
        <section className="mt-5 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="font-[family-name:var(--font-display)] text-xl font-bold">Todavía no hay dependencias</h2>
          <p className="mt-2 max-w-lg text-base leading-6 text-slate-600">
            Créalas en Configuraciones y carga el personal de cada una.
          </p>
          <Link
            href="/friendlink/configuraciones"
            className="mt-4 inline-flex min-h-11 items-center rounded-xl bg-[#6d4dff] px-4 text-sm font-semibold text-white"
          >
            Abrir configuraciones
          </Link>
        </section>
      ) : (
        <>
      <section>
        <h2 className="font-[family-name:var(--font-display)] text-2xl font-bold">Dependencias</h2>
        <p className="mt-1 text-base text-slate-600">Elige una para ver sus contactos.</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {dependencias.map((dependencia) => {
            const pending = dependencia.employees.filter((employee) =>
              inFocus(employee, "pending", today),
            ).length;
            const selected = dependencia.id === dependenciaId;
            return (
              <button
                key={dependencia.id}
                type="button"
                aria-pressed={selected}
                onClick={() => {
                  setQuery("");
                  setFocus("all");
                  setLetter("");
                  setDependenciaId(dependencia.id);
                }}
                className={`min-h-24 rounded-3xl border p-5 text-left shadow-sm ${
                  selected
                    ? "border-[#3a2378] bg-gradient-to-br from-[#1a1440] via-[#24185c] to-[#3a2378] text-white"
                    : "border-slate-200 bg-white"
                }`}
              >
                <span className="block font-[family-name:var(--font-display)] text-xl leading-tight font-bold break-words">
                  {dependencia.name}
                </span>
                <span className={`mt-2 block text-base ${selected ? "text-white/80" : "text-slate-600"}`}>
                  {contactLabel(dependencia.employees.length)}
                </span>
                <span className="mt-1 block text-base font-semibold">
                  {pending === 1 ? "1 sin saludar hoy" : `${pending} sin saludar hoy`}
                </span>
              </button>
            );
          })}
        </div>
      </section>
      {!picking && (
      <>
      <div className="mt-6 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <h2 className="font-[family-name:var(--font-display)] text-2xl font-bold break-words">
            {selectedDependencia?.name || "Todas las dependencias"}
          </h2>
        </div>
        <div className="flex flex-wrap gap-2">
          {filters.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={focus === item.id}
              onClick={() => setFocus(item.id)}
              className={`inline-flex min-h-11 items-center rounded-full px-3 text-sm font-semibold ${
                focus === item.id ? "bg-[#12141c] text-white" : "border border-slate-200 bg-white"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <p className="mt-4 text-base font-semibold">
        {letter
          ? indexedRows.length === 1
            ? `1 contacto con ${letter}`
            : `${indexedRows.length} contactos con ${letter}`
          : contactLabel(selectedDependencia?.employees.length ?? visibleCount)}
      </p>
      <label className="mt-3 block">
        <span className="sr-only">Buscar por nombre o año de ingreso</span>
        <input
          type="search"
          value={query}
          onChange={(event) => {
            const next = tidyQuery(event.target.value);
            setQuery(next);
            if (fold(next.trim())) setLetter("");
          }}
          onPaste={(event) => {
            const text = event.clipboardData.getData("text");
            if (!text) return;
            event.preventDefault();
            const next = tidyQuery(text.trim());
            setQuery(next);
            if (fold(next)) setLetter("");
          }}
          placeholder="Buscar por nombre o año de ingreso"
          enterKeyHint="search"
          className="w-full min-w-0 rounded-full border border-slate-200 bg-white px-4 py-3 text-base outline-none focus:ring-2 focus:ring-[#6d4dff]"
        />
      </label>

      {rows.length === 0 ? (
        <p className="mt-4 rounded-3xl border border-slate-200 bg-white px-4 py-6 text-base shadow-sm">
          {searching
            ? `No hay contactos para “${readableQuery}”.`
            : focus !== "all"
              ? "Ningún contacto coincide con este seguimiento."
              : "Esta dependencia todavía no tiene contactos."}
        </p>
      ) : (
        <div className="mt-4 flex items-start gap-2">
          <div className="min-w-0 flex-1">
            {indexedRows.length === 0 ? (
              <p className="rounded-3xl border border-slate-200 bg-white px-4 py-6 text-base shadow-sm">
                No hay contactos que empiecen por {letter}.
              </p>
            ) : (
              <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
                {pageRows.map(({ employee, dependenciaName }) => (
                  <ContactRow
                    key={employee.id}
                    employee={employee}
                    dependenciaName={dependenciaName}
                    showDependencia={dependencias.length > 1 && dependenciaId === "all"}
                    busy={busyId === employee.id}
                    celebrate={celebrateId === employee.id}
                    onGreet={(kind) => {
                      const alreadyGreeted = (todayGreeting(employee.greetings, today)?.count || 0) > 0;
                      if (kind === "greeted") {
                        setCelebrateId(employee.id);
                        if (!alreadyGreeted) {
                          setGreetedHold((current) =>
                            current.includes(employee.id) ? current : [...current, employee.id],
                          );
                        }
                        const previous = greetTimers.current.get(employee.id);
                        if (previous) window.clearTimeout(previous);
                        const timer = window.setTimeout(() => {
                          greetTimers.current.delete(employee.id);
                          setGreetedHold((current) => current.filter((id) => id !== employee.id));
                          setGreetedTail((current) => [
                            ...current.filter((id) => id !== employee.id),
                            employee.id,
                          ]);
                        }, GREET_MOVE_MS);
                        greetTimers.current.set(employee.id, timer);
                      }
                      void patch(
                        employee.id,
                        { greeting: { day: localDay(), kind } },
                        kind === "greeted"
                          ? "Quedó registrado el saludo de hoy."
                          : "Hoy quedó marcado como sin saludo.",
                      ).then((ok) => {
                        if (!ok && kind === "greeted") {
                          const timer = greetTimers.current.get(employee.id);
                          if (timer) window.clearTimeout(timer);
                          greetTimers.current.delete(employee.id);
                          setCelebrateId((currentId) => (currentId === employee.id ? "" : currentId));
                          setGreetedHold((current) => current.filter((id) => id !== employee.id));
                          setGreetedTail((current) => current.filter((id) => id !== employee.id));
                        }
                        if (ok && kind === "missed") {
                          const timer = greetTimers.current.get(employee.id);
                          if (timer) window.clearTimeout(timer);
                          greetTimers.current.delete(employee.id);
                          setGreetedHold((current) => current.filter((id) => id !== employee.id));
                          setGreetedTail((current) => current.filter((id) => id !== employee.id));
                        }
                      });
                    }}
                    onOpen={(kind) => openPanel(employee, kind)}
                  />
                ))}
                {hasMore && (
                  <div className="border-t border-slate-200 p-4">
                    <button
                      type="button"
                      onClick={() => setShown((count) => count + BATCH_SIZE)}
                      className="inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-[#6d4dff] px-4 text-base font-semibold text-white"
                    >
                      Cargar más
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
          <nav
            aria-label="Abecedario"
            className="sticky top-20 z-10 flex max-h-[calc(100svh-5.5rem)] w-8 shrink-0 flex-col items-center overflow-y-auto rounded-2xl border border-slate-200 bg-white py-1 shadow-sm [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            <button
              type="button"
              aria-label="Todas las letras"
              title="Todas las letras"
              aria-pressed={letter === ""}
              onClick={() => setLetter("")}
              className={`grid h-5 w-7 place-items-center rounded-md text-[10px] font-bold ${
                letter === "" ? "bg-[#6d4dff] text-white" : "text-slate-500"
              }`}
            >
              ∗
            </button>
            {LETTERS.map((item) => {
              const enabled = activeLetters.has(item);
              const pressed = letter === item;
              return (
                <button
                  key={item}
                  type="button"
                  aria-label={`Contactos con ${item}`}
                  title={`Contactos con ${item}`}
                  aria-pressed={pressed}
                  disabled={!enabled}
                  onClick={() => setLetter(pressed ? "" : item)}
                  className={`grid h-5 w-7 place-items-center rounded-md text-[11px] font-bold ${
                    pressed
                      ? "bg-[#6d4dff] text-white"
                      : enabled
                        ? "text-[#24185c]"
                        : "text-slate-300"
                  }`}
                >
                  {item}
                </button>
              );
            })}
          </nav>
        </div>
      )}

      {panel && panelEmployee && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center"
          onClick={() => setPanel(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="followup-title"
            className="w-full max-w-md rounded-3xl bg-white p-5 shadow-xl"
            onClick={(event) => event.stopPropagation()}
          >
            <p className="text-[11px] font-semibold tracking-[0.14em] text-neutral-500 uppercase">
              {panelEmployee.firstName} {panelEmployee.lastName}
            </p>
            <h2 id="followup-title" className="mt-1 font-[family-name:var(--font-display)] text-xl font-bold">
              {panel.kind === "birthday" ? "Cumpleaños" : panel.kind === "calamity" ? "Calamidad" : "Nota"}
            </h2>
            {panel.kind === "birthday" ? (
              <p className="mt-3 text-sm leading-6">
                {birthdayStatus(panelEmployee.birthday, today).detail}
              </p>
            ) : (
              <label className="mt-3 block text-sm">
                <span className="mb-2 block">
                  {panel.kind === "calamity"
                    ? "Escribe lo que está pasando. Si lo dejas vacío, se quita."
                    : "Escribe una nota para este contacto. Si la dejas vacía, se quita."}
                </span>
                <textarea
                  value={panel.draft}
                  onChange={(event) =>
                    setPanel({ ...panel, draft: event.target.value.slice(0, 2000) })
                  }
                  rows={5}
                  autoFocus
                  className="w-full resize-y rounded-2xl border border-slate-200 px-3 py-3 text-base outline-none focus:ring-2 focus:ring-[#6d4dff]"
                />
              </label>
            )}
            <div className="mt-4 flex flex-wrap gap-2">
              {panel.kind !== "birthday" && (
                <button
                  type="button"
                  disabled={busyId === panel.employeeId}
                  onClick={() => void savePanel()}
                  className="min-h-11 rounded-xl bg-[#6d4dff] px-4 text-sm font-semibold text-white disabled:opacity-60"
                >
                  {busyId === panel.employeeId ? "Guardando..." : "Guardar"}
                </button>
              )}
              <button
                type="button"
                onClick={() => setPanel(null)}
                className="min-h-11 rounded-xl border border-slate-200 px-4 text-sm font-semibold"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}
      </>
      )}
        </>
      )}
    </FriendlinkShell>
  );
}

