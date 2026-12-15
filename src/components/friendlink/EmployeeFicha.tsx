import type { ReactNode } from "react";
import type { FriendlinkEmployee } from "@/lib/friendlink/types";

export function formatFriendlinkDate(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return value;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

export function PersonPhoto({
  name,
  photo,
  large = false,
}: {
  name: string;
  photo: string;
  large?: boolean;
}) {
  const initial = name.trim().charAt(0).toUpperCase() || "?";
  const size = large ? "h-16 w-16 sm:h-20 sm:w-20" : "h-14 w-14";
  if (photo) {
    return (
      <img src={photo} alt={name} className={`${size} shrink-0 rounded-2xl border border-slate-200 object-cover`} />
    );
  }
  return (
    <span
      aria-hidden="true"
      className={`${size} inline-flex shrink-0 items-center justify-center rounded-2xl bg-[#12141c] text-sm font-bold text-white`}
    >
      {initial}
    </span>
  );
}

export function EmployeeFicha({
  employee,
  actions,
}: {
  employee: FriendlinkEmployee;
  actions?: ReactNode;
}) {
  const fullName = `${employee.firstName} ${employee.lastName}`.trim();
  const facts = [
    { label: "Inicio en la compañía", value: formatFriendlinkDate(employee.startedOn) },
    { label: "Cumpleaños", value: formatFriendlinkDate(employee.birthday) },
    employee.phone ? { label: "Teléfono", value: employee.phone } : null,
    employee.email ? { label: "Correo", value: employee.email } : null,
    employee.nationality ? { label: "Nacionalidad", value: employee.nationality } : null,
  ].filter((fact): fact is { label: string; value: string } => Boolean(fact));

  return (
    <article className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
      <div className="flex items-start gap-4 p-4">
        <PersonPhoto large name={fullName} photo={employee.photo} />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold tracking-[0.08em] text-slate-500 uppercase">
            Ficha técnica
          </p>
          <h3 className="mt-1 font-[family-name:var(--font-display)] text-xl leading-tight font-bold break-words">
            {fullName}
          </h3>
          {actions && <div className="mt-3 flex flex-wrap gap-2">{actions}</div>}
        </div>
      </div>
      <dl className="grid grid-cols-1 gap-px bg-slate-200 sm:grid-cols-2">
        {facts.map((fact, index) => {
          const lastAlone = index === facts.length - 1 && facts.length % 2 === 1;
          return (
            <div
              key={fact.label}
              className={`min-w-0 bg-white px-4 py-3 ${lastAlone ? "sm:col-span-2" : ""}`}
            >
              <dt className="text-sm font-semibold tracking-[0.08em] text-slate-500 uppercase">
                {fact.label}
              </dt>
              <dd className="mt-1 text-base font-semibold break-all">{fact.value}</dd>
            </div>
          );
        })}
      </dl>
    </article>
  );
}
