"use client";

import { useEffect, useState, type FormEvent } from "react";
import type { PublicSurvey, SurveyQuestion } from "@/lib/surveys/types";
import { PHONE_CODES } from "@/lib/surveys/types";

export function PublicSurveyForm({ token }: { token: string }) {
  const [survey, setSurvey] = useState<PublicSurvey | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "missing" | "done" | "error">("loading");
  const [message, setMessage] = useState("");
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phoneCode, setPhoneCode] = useState("+57");
  const [phone, setPhone] = useState("");
  const [sending, setSending] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void fetch(`/api/surveys/public/${encodeURIComponent(token)}`, { cache: "no-store" })
      .then(async (res) => {
        const data = (await res.json().catch(() => null)) as { survey?: PublicSurvey; error?: string } | null;
        if (cancelled) return;
        if (!res.ok || !data?.survey) {
          setStatus("missing");
          setMessage(data?.error || "Esta encuesta no está disponible.");
          return;
        }
        setSurvey(data.survey);
        setStatus("ready");
      })
      .catch(() => {
        if (!cancelled) {
          setStatus("error");
          setMessage("No se pudo abrir la encuesta.");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!survey) return;
    setSending(true);
    setMessage("");
    const res = await fetch(`/api/surveys/public/${encodeURIComponent(token)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        participant: { name, email, phoneCode, phone },
        answers: survey.questions.map((question) => ({
          questionId: question.id,
          value: answers[question.id] || "",
        })),
      }),
    });
    const data = (await res.json().catch(() => null)) as { error?: string } | null;
    setSending(false);
    if (!res.ok) {
      setMessage(data?.error || "No se pudieron enviar las respuestas.");
      return;
    }
    setStatus("done");
  }

  return (
    <main className="mx-auto flex min-h-full w-full max-w-xl flex-1 flex-col px-5 py-10">
      <p className="text-xs font-semibold tracking-[0.16em] text-[color:var(--accent)] uppercase">Inspiralab</p>
      <h1 className="mt-3 font-[family-name:var(--font-display)] text-3xl font-bold">
        {survey?.title || "Encuesta de seguimiento"}
      </h1>
      <p className="mt-2 text-sm text-[color:var(--muted)]">
        Cuéntanos cómo te fue. Tus respuestas ayudan a mejorar el taller.
      </p>

      {status === "loading" ? <p className="mt-8 text-sm text-[color:var(--muted)]">Cargando preguntas…</p> : null}
      {status === "missing" || status === "error" ? <p className="mt-8 text-sm">{message}</p> : null}
      {status === "done" ? (
        <p className="mt-8 border border-[color:var(--line)] bg-[color:var(--mist)] p-5 text-base">
          Gracias. Tus respuestas quedaron registradas.
        </p>
      ) : null}

      {status === "ready" && survey ? (
        survey.questions.length === 0 ? (
          <p className="mt-8 text-sm">Esta encuesta todavía no tiene preguntas.</p>
        ) : (
          <form onSubmit={(event) => void submit(event)} className="mt-8 space-y-6">
            <fieldset className="space-y-3 border border-[color:var(--line)] bg-white p-4">
              <legend className="px-1 text-base font-semibold">Tus datos</legend>
              <label className="block space-y-1.5">
                <span className="text-sm font-semibold">Nombre</span>
                <input
                  required
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  autoComplete="name"
                  className="w-full border border-[color:var(--line)] px-3 py-3 text-base"
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-sm font-semibold">Correo electrónico</span>
                <input
                  required
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  autoComplete="email"
                  className="w-full border border-[color:var(--line)] px-3 py-3 text-base"
                />
              </label>
              <div className="space-y-1.5">
                <span className="text-sm font-semibold">Celular</span>
                <div className="flex gap-2">
                  <select
                    value={phoneCode}
                    onChange={(event) => setPhoneCode(event.target.value)}
                    aria-label="Indicativo"
                    className="border border-[color:var(--line)] bg-white px-2 py-3 text-base"
                  >
                    {PHONE_CODES.map((item) => (
                      <option key={item.code} value={item.code}>
                        {item.country} {item.code}
                      </option>
                    ))}
                  </select>
                  <input
                    required
                    inputMode="numeric"
                    value={phone}
                    onChange={(event) => setPhone(event.target.value.replace(/[^\d]/g, ""))}
                    autoComplete="tel-national"
                    placeholder="3001234567"
                    className="w-full border border-[color:var(--line)] px-3 py-3 text-base"
                  />
                </div>
              </div>
            </fieldset>
            {survey.questions.map((question, index) => (
              <QuestionField
                key={question.id}
                index={index}
                question={question}
                value={answers[question.id] || ""}
                onChange={(value) => setAnswers((prev) => ({ ...prev, [question.id]: value }))}
              />
            ))}
            {message ? <p className="text-sm text-[color:var(--accent)]">{message}</p> : null}
            <button
              type="submit"
              disabled={sending}
              className="w-full bg-[color:var(--accent)] px-4 py-3 text-sm font-semibold text-white disabled:opacity-50"
            >
              {sending ? "Enviando…" : "Enviar respuestas"}
            </button>
          </form>
        )
      ) : null}
    </main>
  );
}

function QuestionField({
  index,
  question,
  value,
  onChange,
}: {
  index: number;
  question: SurveyQuestion;
  value: string;
  onChange: (value: string) => void;
}) {
  const required = question.kind !== "text";
  return (
    <fieldset className="space-y-3 border border-[color:var(--line)] bg-white p-4">
      <legend className="px-1 text-base font-semibold">
        {index + 1}. {question.prompt}
        {required ? <span className="text-[color:var(--accent)]"> *</span> : null}
      </legend>
      {question.kind === "text" ? (
        <textarea
          value={value}
          onChange={(event) => onChange(event.target.value)}
          rows={4}
          maxLength={2000}
          placeholder="Escribe tu comentario"
          className="w-full border border-[color:var(--line)] px-3 py-2 text-base"
        />
      ) : null}
      {question.kind === "multiple"
        ? question.options.map((option, optionIndex) => (
            <Choice
              key={`${question.id}-${optionIndex}`}
              name={question.id}
              label={option}
              checked={value === option}
              onChange={() => onChange(option)}
            />
          ))
        : null}
      {question.kind === "true_false" ? (
        <>
          <Choice name={question.id} label="Verdadero" checked={value === "true"} onChange={() => onChange("true")} />
          <Choice name={question.id} label="Falso" checked={value === "false"} onChange={() => onChange("false")} />
        </>
      ) : null}
      {question.kind === "yes_no" ? (
        <>
          <Choice name={question.id} label="Sí" checked={value === "yes"} onChange={() => onChange("yes")} />
          <Choice name={question.id} label="No" checked={value === "no"} onChange={() => onChange("no")} />
        </>
      ) : null}
    </fieldset>
  );
}

function Choice({
  name,
  label,
  checked,
  onChange,
}: {
  name: string;
  label: string;
  checked: boolean;
  onChange: () => void;
}) {
  return (
    <label
      className={`flex cursor-pointer items-center gap-3 border px-3 py-3 text-base ${
        checked ? "border-[color:var(--accent)] bg-[#fff1f4]" : "border-[color:var(--line)]"
      }`}
    >
      <input type="radio" name={name} checked={checked} onChange={onChange} className="accent-[color:var(--accent)]" />
      {label}
    </label>
  );
}
