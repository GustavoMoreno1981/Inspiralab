"use client";

import { useEffect, useState } from "react";
import type { SurveyKind, SurveyQuestion, SurveyReport, WorkshopSurvey } from "@/lib/surveys/types";
import { formatSurveyAnswer } from "@/lib/surveys/types";
import { surveyPublicPath } from "@/lib/surveys/types";
import { useAdminLanguage } from "@/lib/i18n/AdminLanguageContext";
import { AutoGrowTextarea } from "@/components/admin/AutoGrowTextarea";

const KINDS: SurveyKind[] = ["multiple", "true_false", "text", "yes_no"];

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function formatSubmittedAt(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("es-CO", { dateStyle: "medium", timeStyle: "short" });
}

function newQuestion(kind: SurveyKind): SurveyQuestion {
  return {
    id: `q-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    kind,
    prompt: "",
    options: kind === "multiple" ? ["", ""] : [],
  };
}

export function surveyUrl(token: string) {
  if (typeof window === "undefined") return surveyPublicPath(token);
  return `${window.location.origin}${surveyPublicPath(token)}`;
}

export function WorkshopSurveyButtons({
  survey,
  workshopTitle,
  busy,
  onEdit,
  onCreate,
  onDelete,
}: {
  survey: WorkshopSurvey | null;
  workshopTitle: string;
  busy: boolean;
  onEdit: () => void;
  onCreate: () => void;
  onDelete: () => void;
}) {
  const { t } = useAdminLanguage();
  const [printing, setPrinting] = useState(false);
  const [resultsOpen, setResultsOpen] = useState(false);

  return (
    <>
      {survey ? (
        <>
          <button
            type="button"
            onClick={onEdit}
            className="border border-[color:var(--line)] px-3 py-1.5 text-xs font-semibold"
          >
            {t.workshops.surveyEdit}
          </button>
          <button
            type="button"
            onClick={() => setPrinting(true)}
            className="border border-[color:var(--ink)] px-3 py-1.5 text-xs font-semibold"
          >
            {t.workshops.surveyPrint}
          </button>
          <button
            type="button"
            onClick={() => setResultsOpen(true)}
            className="bg-[color:var(--ink)] px-3 py-1.5 text-xs font-semibold text-white"
          >
            {t.workshops.surveyResultsButton}
          </button>
          <button
            type="button"
            onClick={onDelete}
            disabled={busy}
            className="border border-[color:var(--accent)] px-3 py-1.5 text-xs font-semibold text-[color:var(--accent)] disabled:opacity-50"
          >
            {t.workshops.surveyDelete}
          </button>
        </>
      ) : (
        <button
          type="button"
          onClick={onCreate}
          disabled={busy}
          className="bg-[color:var(--accent)] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
        >
          {t.workshops.surveyCreate}
        </button>
      )}
      {printing && survey ? (
        <SurveyQrDialog
          title={survey.title || workshopTitle}
          url={surveyUrl(survey.token)}
          onClose={() => setPrinting(false)}
        />
      ) : null}
      {resultsOpen && survey ? (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="survey-results-title"
            className="my-8 w-full max-w-2xl border border-[color:var(--line)] bg-white p-5"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="survey-results-title" className="font-[family-name:var(--font-display)] text-xl font-bold">
                  {t.workshops.surveyResultsButton}
                </h2>
                <p className="mt-1 break-words text-sm text-[color:var(--muted)] [overflow-wrap:anywhere]">
                  {workshopTitle}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setResultsOpen(false)}
                className="border border-[color:var(--line)] px-3 py-1.5 text-xs font-semibold"
              >
                {t.common.close}
              </button>
            </div>
            <SurveyResults survey={survey} />
          </div>
        </div>
      ) : null}
    </>
  );
}

export function WorkshopSurveyEditor({
  survey,
  workshopTitle,
  editing,
  onSaved,
  onClose,
}: {
  survey: WorkshopSurvey;
  workshopTitle: string;
  editing: boolean;
  onSaved: (survey: WorkshopSurvey) => void;
  onClose: () => void;
}) {
  const { t } = useAdminLanguage();
  const kindLabel = useKindLabels();

  return (
    <section id={`survey-${survey.workshopId}`} className="border border-[color:var(--line)] bg-[color:var(--mist)] p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-[family-name:var(--font-display)] text-base font-bold">{t.workshops.surveyTitle}</h3>
          <p className="mt-1 text-sm text-[color:var(--muted)]">{t.workshops.surveyHint}</p>
        </div>
        <p className="text-xs font-semibold text-[color:var(--muted)]">
          {survey.questions.length}{" "}
          {survey.questions.length === 1 ? t.workshops.surveyQuestion : t.workshops.surveyQuestions}
          {" · "}
          {survey.responseCount} {t.workshops.surveyResponses}
        </p>
      </div>

      {editing ? (
        <SurveyQuestionForm
          key={`${survey.id}-${survey.updatedAt}`}
          survey={survey}
          workshopTitle={workshopTitle}
          onSaved={onSaved}
          onClose={onClose}
        />
      ) : (
        <ul className="mt-4 space-y-2">
          {survey.questions.length === 0 ? (
            <li className="text-sm text-[color:var(--muted)]">{t.workshops.surveyEmpty}</li>
          ) : (
            survey.questions.map((question, index) => (
              <li key={question.id} className="break-words text-sm [overflow-wrap:anywhere]">
                <span className="font-semibold">{index + 1}. </span>
                {question.prompt}
                <span className="text-[color:var(--muted)]"> · {kindLabel[question.kind]}</span>
              </li>
            ))
          )}
        </ul>
      )}
      <SurveyResults survey={survey} />
    </section>
  );
}

function SurveyResults({ survey }: { survey: WorkshopSurvey }) {
  const { t } = useAdminLanguage();
  const [report, setReport] = useState<SurveyReport | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    void fetch(`/api/surveys/${encodeURIComponent(survey.workshopId)}/results`, { cache: "no-store" })
      .then(async (res) => {
        const data = (await res.json().catch(() => null)) as { report?: SurveyReport; error?: string } | null;
        if (cancelled) return;
        if (!res.ok || !data?.report) {
          setError(data?.error || t.common.errorSave);
          return;
        }
        setReport(data.report);
      })
      .catch(() => {
        if (!cancelled) setError(t.common.errorSave);
      });
    return () => {
      cancelled = true;
    };
  }, [survey.workshopId, survey.updatedAt, t.common.errorSave]);

  function exportPdf() {
    if (!report) return;
    const stats = report.stats;
    const people = report.responses
      .map((response) => {
        const answers = survey.questions
          .map((question) => {
            const answer = response.answers.find((item) => item.questionId === question.id);
            if (!answer?.value) return "";
            return `<p><strong>${escapeHtml(question.prompt)}:</strong> ${escapeHtml(
              formatSurveyAnswer(question.kind, answer.value),
            )}</p>`;
          })
          .join("");
        const when = formatSubmittedAt(response.submittedAt);
        return `<article>
          <h2>${escapeHtml(response.name)}</h2>
          <p class="meta">${escapeHtml(response.email)}${
            response.phone ? ` · ${escapeHtml(`${response.phoneCode} ${response.phone}`.trim())}` : ""
          }${when ? ` · ${escapeHtml(when)}` : ""}</p>
          ${answers}
        </article>`;
      })
      .join("");

    const html = `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(t.workshops.surveyResultsButton)}</title>
  <style>
    body { font-family: Arial, Helvetica, sans-serif; color: #111; padding: 28px; }
    h1 { font-size: 22px; margin: 0 0 4px; }
    h2 { font-size: 15px; margin: 0 0 4px; }
    .subtitle, .hint, .meta { color: #555; font-size: 12px; }
    .subtitle { margin: 0 0 16px; }
    .hint { margin: 0 0 16px; }
    .stats { display: flex; gap: 12px; margin: 0 0 24px; }
    .stat { flex: 1; border: 1px solid #ccc; padding: 10px 12px; }
    .stat span { display: block; font-size: 10px; letter-spacing: 0.04em; text-transform: uppercase; color: #555; }
    .stat strong { display: block; margin-top: 4px; font-size: 22px; }
    article { border-top: 1px solid #ddd; padding: 14px 0; }
    article p { margin: 0 0 6px; font-size: 13px; }
    @media print {
      body { padding: 0; }
      @page { margin: 14mm; }
    }
  </style>
</head>
<body>
  <h1>${escapeHtml(t.workshops.surveyResultsButton)}</h1>
  <p class="subtitle">${escapeHtml(survey.title)}</p>
  <p class="hint">${escapeHtml(t.workshops.surveySentimentHint)}</p>
  <div class="stats">
    <div class="stat"><span>${escapeHtml(t.workshops.surveyPeople)}</span><strong>${stats.people}</strong></div>
    <div class="stat"><span>${escapeHtml(t.workshops.surveyPositive)}</span><strong>${stats.positivePercent}%</strong></div>
    <div class="stat"><span>${escapeHtml(t.workshops.surveyNegative)}</span><strong>${stats.negativePercent}%</strong></div>
  </div>
  ${people}
</body>
</html>`;

    const blob = new Blob([html], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const win = window.open(url, "_blank");
    if (!win) {
      URL.revokeObjectURL(url);
      window.alert(t.alarms.allowPopups);
      return;
    }
    window.setTimeout(() => {
      try {
        win.focus();
        win.print();
      } catch {
        // El usuario puede imprimir desde la ventana.
      }
    }, 400);
    window.setTimeout(() => URL.revokeObjectURL(url), 120_000);
  }

  const stats = report?.stats;

  return (
    <div className="mt-4 border border-[color:var(--line)] bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h4 className="text-sm font-bold">{t.workshops.surveyResults}</h4>
        <button
          type="button"
          onClick={exportPdf}
          disabled={!report || report.responses.length === 0}
          className="border border-[color:var(--ink)] px-3 py-1.5 text-xs font-semibold disabled:opacity-40"
        >
          {t.workshops.surveyExport}
        </button>
      </div>
      <p className="mt-1 text-xs text-[color:var(--muted)]">{t.workshops.surveySentimentHint}</p>
      {error ? <p className="mt-3 text-sm text-[color:var(--accent)]">{error}</p> : null}
      {stats ? (
        <div className="mt-3 grid gap-2 sm:grid-cols-3">
          <Stat label={t.workshops.surveyPeople} value={String(stats.people)} />
          <Stat label={t.workshops.surveyPositive} value={`${stats.positivePercent}%`} />
          <Stat label={t.workshops.surveyNegative} value={`${stats.negativePercent}%`} />
        </div>
      ) : null}
      {report && report.responses.length === 0 ? (
        <p className="mt-3 text-sm text-[color:var(--muted)]">{t.workshops.surveyNoResponses}</p>
      ) : null}
          {report && report.responses.length > 0 ? (
            <ul className="mt-3 divide-y divide-[color:var(--line)]">
              {report.responses.map((response) => (
                <li key={response.id} className="py-2 text-sm">
                  <p className="break-words font-semibold [overflow-wrap:anywhere]">{response.name}</p>
                  <p className="break-words text-[color:var(--muted)] [overflow-wrap:anywhere]">
                    {response.email}
                    {response.phone ? ` · ${response.phoneCode} ${response.phone}` : ""}
                  </p>
                  <ul className="mt-1 space-y-1">
                    {survey.questions.map((question) => {
                      const answer = response.answers.find((item) => item.questionId === question.id);
                      if (!answer?.value) return null;
                      return (
                        <li key={question.id} className="break-words text-[color:var(--muted)] [overflow-wrap:anywhere]">
                          {question.prompt}: {formatSurveyAnswer(question.kind, answer.value)}
                        </li>
                      );
                    })}
                  </ul>
                </li>
              ))}
            </ul>
          ) : null}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="border border-[color:var(--line)] px-3 py-2">
      <p className="text-xs font-semibold tracking-wide text-[color:var(--muted)] uppercase">{label}</p>
      <p className="mt-1 font-[family-name:var(--font-display)] text-xl font-bold">{value}</p>
    </div>
  );
}

function useKindLabels() {
  const { t } = useAdminLanguage();
  return {
    multiple: t.workshops.surveyKindMultiple,
    true_false: t.workshops.surveyKindTrueFalse,
    text: t.workshops.surveyKindText,
    yes_no: t.workshops.surveyKindYesNo,
  } satisfies Record<SurveyKind, string>;
}

function SurveyQuestionForm({
  survey,
  workshopTitle,
  onSaved,
  onClose,
}: {
  survey: WorkshopSurvey;
  workshopTitle: string;
  onSaved: (survey: WorkshopSurvey) => void;
  onClose: () => void;
}) {
  const { t } = useAdminLanguage();
  const kindLabel = useKindLabels();
  const [title, setTitle] = useState(survey.title || workshopTitle);
  const [questions, setQuestions] = useState<SurveyQuestion[]>(() =>
    survey.questions.map((question) => ({ ...question, options: [...question.options] })),
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  function updateQuestion(id: string, patch: Partial<SurveyQuestion>) {
    setQuestions((prev) => prev.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  }

  async function save() {
    setSaving(true);
    setError("");
    const res = await fetch(`/api/surveys/${encodeURIComponent(survey.workshopId)}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: title.trim() || workshopTitle,
        questions: questions.map((question) => ({
          ...question,
          prompt: question.prompt.trim(),
          options:
            question.kind === "multiple"
              ? question.options.map((option) => option.trim()).filter(Boolean)
              : [],
        })),
      }),
    });
    const data = (await res.json().catch(() => null)) as { survey?: WorkshopSurvey; error?: string } | null;
    setSaving(false);
    if (!res.ok || !data?.survey) {
      setError(data?.error || t.common.errorSave);
      return;
    }
    onSaved(data.survey);
  }

  return (
    <div className="mt-4 space-y-4">
      <label className="block space-y-1.5">
        <span className="text-xs font-semibold tracking-wide text-[color:var(--muted)] uppercase">
          {t.workshops.surveyName}
        </span>
        <AutoGrowTextarea
          value={title}
          onChange={setTitle}
          ariaLabel={t.workshops.surveyName}
          className="border border-[color:var(--line)] bg-white px-3 py-2 text-sm"
        />
      </label>

      {questions.length === 0 ? (
        <p className="text-sm text-[color:var(--muted)]">{t.workshops.surveyEmpty}</p>
      ) : (
        <div className="space-y-3">
          {questions.map((question, index) => (
            <article key={question.id} className="space-y-3 border border-[color:var(--line)] bg-white p-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-[color:var(--accent)]">
                  {index + 1}. {kindLabel[question.kind]}
                </p>
                <button
                  type="button"
                  onClick={() => setQuestions((prev) => prev.filter((item) => item.id !== question.id))}
                  className="text-xs font-semibold text-[color:var(--accent)]"
                >
                  {t.common.delete}
                </button>
              </div>
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-[color:var(--muted)]">{t.workshops.surveyPrompt}</span>
                <AutoGrowTextarea
                  value={question.prompt}
                  onChange={(value) => updateQuestion(question.id, { prompt: value })}
                  ariaLabel={t.workshops.surveyPrompt}
                  className="border border-[color:var(--line)] px-3 py-2 text-sm"
                />
              </label>
              {question.kind === "multiple" ? (
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-[color:var(--muted)]">{t.workshops.surveyOptions}</p>
                  {question.options.map((option, optionIndex) => (
                    <div key={`${question.id}-${optionIndex}`} className="flex gap-2">
                      <AutoGrowTextarea
                        value={option}
                        onChange={(value) => {
                          const options = [...question.options];
                          options[optionIndex] = value;
                          updateQuestion(question.id, { options });
                        }}
                        placeholder={`${t.workshops.surveyOption} ${optionIndex + 1}`}
                        className="border border-[color:var(--line)] px-3 py-2 text-sm"
                      />
                      {question.options.length > 2 ? (
                        <button
                          type="button"
                          onClick={() =>
                            updateQuestion(question.id, {
                              options: question.options.filter((_, current) => current !== optionIndex),
                            })
                          }
                          className="px-2 text-xs font-semibold text-[color:var(--muted)]"
                        >
                          {t.common.delete}
                        </button>
                      ) : null}
                    </div>
                  ))}
                  {question.options.length < 12 ? (
                    <button
                      type="button"
                      onClick={() => updateQuestion(question.id, { options: [...question.options, ""] })}
                      className="text-xs font-semibold text-[color:var(--ink)]"
                    >
                      {t.workshops.surveyAddOption}
                    </button>
                  ) : null}
                </div>
              ) : null}
            </article>
          ))}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {KINDS.map((kind) => (
          <button
            key={kind}
            type="button"
            onClick={() => setQuestions((prev) => [...prev, newQuestion(kind)])}
            className="border border-[color:var(--line)] bg-white px-3 py-2 text-xs font-semibold"
          >
            + {kindLabel[kind]}
          </button>
        ))}
      </div>

      {error ? <p className="text-sm text-[color:var(--accent)]">{error}</p> : null}

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => void save()}
          disabled={saving}
          className="bg-[color:var(--accent)] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
        >
          {saving ? t.common.saving : t.workshops.surveySave}
        </button>
        <button
          type="button"
          onClick={onClose}
          className="border border-[color:var(--line)] bg-white px-4 py-2 text-xs font-semibold"
        >
          {t.workshops.surveyCancel}
        </button>
      </div>
    </div>
  );
}

function SurveyQrDialog({
  title,
  url,
  onClose,
}: {
  title: string;
  url: string;
  onClose: () => void;
}) {
  const { t } = useAdminLanguage();
  const [src, setSrc] = useState("");

  useEffect(() => {
    let cancelled = false;
    void import("qrcode").then((QR) =>
      QR.toDataURL(url, { width: 640, margin: 1, errorCorrectionLevel: "M" }).then((value) => {
        if (!cancelled) setSrc(value);
      }),
    );
    return () => {
      cancelled = true;
    };
  }, [url]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <style>{`
        @media print {
          body * { visibility: hidden !important; }
          .survey-qr-sheet, .survey-qr-sheet * { visibility: visible !important; }
          .survey-qr-sheet {
            position: absolute !important;
            inset: 0 !important;
            width: 100% !important;
            max-width: none !important;
            border: 0 !important;
            box-shadow: none !important;
          }
          .survey-qr-no-print { display: none !important; }
        }
      `}</style>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="survey-qr-title"
        className="survey-qr-sheet w-full max-w-md border border-[color:var(--line)] bg-white p-6 text-center"
      >
        <p className="text-xs font-semibold tracking-[0.14em] text-[color:var(--accent)] uppercase">Inspiralab</p>
        <h2 id="survey-qr-title" className="mt-2 font-[family-name:var(--font-display)] text-2xl font-bold">
          {title || t.workshops.surveyTitle}
        </h2>
        <p className="mt-2 text-sm text-[color:var(--muted)]">{t.workshops.surveyPrintHint}</p>
        {src ? (
          // El QR es un data URL generado al imprimir; next/image no aplica.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={src} alt={t.workshops.surveyPrint} className="mx-auto mt-5 h-64 w-64" />
        ) : (
          <div className="mx-auto mt-5 h-64 w-64 bg-[color:var(--mist)]" />
        )}
        <p className="mt-4 break-all text-xs text-[color:var(--muted)]">{url}</p>
        <div className="survey-qr-no-print mt-5 flex justify-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="bg-[color:var(--accent)] px-4 py-2 text-xs font-semibold text-white"
          >
            {t.workshops.surveyPrint}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="border border-[color:var(--line)] px-4 py-2 text-xs font-semibold"
          >
            {t.common.close}
          </button>
        </div>
      </div>
    </div>
  );
}
