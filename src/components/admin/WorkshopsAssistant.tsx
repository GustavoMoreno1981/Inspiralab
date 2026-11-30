"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { WorkshopLevel } from "@/lib/content/store";
import type { SurveyKind } from "@/lib/surveys/types";
import { AutoGrowTextarea } from "@/components/admin/AutoGrowTextarea";

type Step =
  | "flower"
  | "title"
  | "text"
  | "duration"
  | "level"
  | "coach"
  | "materials"
  | "study"
  | "steps"
  | "survey"
  | "confirm";

type SurveySubStep = "offer" | "kind" | "prompt" | "options" | "choice";

const SURVEY_KIND_OPTIONS: { value: SurveyKind; label: string }[] = [
  { value: "multiple", label: "Respuesta múltiple" },
  { value: "true_false", label: "Verdadero o falso" },
  { value: "yes_no", label: "Sí o no" },
  { value: "text", label: "Comentario" },
];

type StepsSubStep = "title" | "simbologia" | "choice";
type StudySubStep = "title" | "url" | "choice";

type ChatMessage = {
  id: string;
  role: "assistant" | "user";
  text: string;
};

export type WorkshopAssistantDraft = {
  flowerIndex: number;
  titleEs: string;
  titleEn: string;
  textEs: string;
  textEn: string;
  duration: string;
  level: WorkshopLevel;
  coaches: string[];
  materials: string[];
  studyContent: Array<{ title: string; url: string }>;
  steps: Array<{ title: string; simbologia: string }>;
  surveyQuestions: Array<{ kind: SurveyKind; prompt: string; options: string[] }>;
};

type Props = {
  open: boolean;
  mode?: "create" | "edit";
  initialDraft?: WorkshopAssistantDraft | null;
  editingWorkshopId?: string | null;
  flowerLabels: string[];
  defaultFlowerIndex?: number;
  saving?: boolean;
  onClose: () => void;
  onCreate: (draft: WorkshopAssistantDraft) => Promise<boolean> | boolean;
  onUpdate?: (
    workshopId: string,
    draft: WorkshopAssistantDraft,
  ) => Promise<boolean> | boolean;
};

function msg(role: ChatMessage["role"], text: string): ChatMessage {
  return {
    id: `${role}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    role,
    text,
  };
}

function emptyDraft(flowerIndex = 0): WorkshopAssistantDraft {
  return {
    flowerIndex,
    titleEs: "",
    titleEn: "",
    textEs: "",
    textEn: "",
    duration: "",
    level: 1,
    coaches: [],
    materials: [],
    studyContent: [],
    steps: [],
    surveyQuestions: [],
  };
}

const LEVEL_OPTIONS: { value: WorkshopLevel; label: string }[] = [
  { value: 1, label: "Nivel 1 · Básico" },
  { value: 2, label: "Nivel 2 · Intermedio" },
  { value: 3, label: "Nivel 3 · Avanzado" },
];

const TOTAL_STEPS = 11;

export function WorkshopsAssistant({
  open,
  mode = "create",
  initialDraft = null,
  editingWorkshopId = null,
  flowerLabels,
  defaultFlowerIndex = 0,
  saving = false,
  onClose,
  onCreate,
  onUpdate,
}: Props) {
  const [step, setStep] = useState<Step>("flower");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState<WorkshopAssistantDraft>(() =>
    emptyDraft(defaultFlowerIndex),
  );
  const [textInput, setTextInput] = useState("");
  const [simbologiaInput, setSimbologiaInput] = useState("");
  const [stepsSubStep, setStepsSubStep] = useState<StepsSubStep>("title");
  const [studySubStep, setStudySubStep] = useState<StudySubStep>("title");
  const [pendingStepTitle, setPendingStepTitle] = useState("");
  const [pendingStudyTitle, setPendingStudyTitle] = useState("");
  const [studyUrlInput, setStudyUrlInput] = useState("");
  const [surveySubStep, setSurveySubStep] = useState<SurveySubStep>("offer");
  const [pendingSurveyKind, setPendingSurveyKind] = useState<SurveyKind | null>(null);
  const [pendingSurveyPrompt, setPendingSurveyPrompt] = useState("");
  const [pendingOptions, setPendingOptions] = useState<string[]>([]);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const stepNumber = useMemo(() => {
    const order: Step[] = [
      "flower",
      "title",
      "text",
      "duration",
      "level",
      "coach",
      "materials",
      "study",
      "steps",
      "survey",
      "confirm",
    ];
    return order.indexOf(step) + 1;
  }, [step]);

  useEffect(() => {
    if (!open) return;
    setTextInput("");
    setSimbologiaInput("");
    setStepsSubStep("title");
    setStudySubStep("title");
    setPendingStepTitle("");
    setPendingStudyTitle("");
    setStudyUrlInput("");
    setSurveySubStep("offer");
    setPendingSurveyKind(null);
    setPendingSurveyPrompt("");
    setPendingOptions([]);

    if (mode === "edit" && initialDraft) {
      setDraft(initialDraft);
      setStep("title");
      setMessages([
        msg(
          "assistant",
          `Editando «${initialDraft.titleEs || initialDraft.titleEn || "taller"}». Puedes cambiar cualquier dato paso a paso.`,
        ),
        msg("assistant", "¿Cómo se llama el taller?"),
      ]);
      return;
    }

    setStep("flower");
    setDraft(emptyDraft(defaultFlowerIndex));
    setMessages([
      msg(
        "assistant",
        "Hola. Te guío para crear un taller. ¿En qué flor lo publicamos?",
      ),
    ]);
  }, [open, defaultFlowerIndex, mode, initialDraft]);

  useEffect(() => {
    if (!open || mode !== "edit") return;
    if (step === "title") setTextInput(draft.titleEs);
    else if (step === "text") setTextInput(draft.textEs);
    else if (step === "duration") setTextInput(draft.duration);
  }, [open, mode, step, draft.titleEs, draft.textEs, draft.duration]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, step]);

  function push(role: ChatMessage["role"], text: string) {
    setMessages((prev) => [...prev, msg(role, text)]);
  }

  function chooseFlower(index: number) {
    setDraft((prev) => ({ ...prev, flowerIndex: index }));
    push("user", flowerLabels[index] || `Flor ${index + 1}`);
    setStep("title");
    push("assistant", "¿Cómo se llama el taller?");
    setTextInput("");
  }

  function submitTitle() {
    const title = textInput.trim();
    if (!title) return;
    setDraft((prev) => ({
      ...prev,
      titleEs: title,
      titleEn: title,
    }));
    push("user", title);
    setTextInput("");
    setStep("text");
    push("assistant", "Escribe una descripción corta del taller.");
  }

  function submitText() {
    const text = textInput.trim();
    if (!text) return;
    setDraft((prev) => ({
      ...prev,
      textEs: text,
      textEn: text,
    }));
    push("user", text);
    setTextInput("");
    setStep("duration");
    push("assistant", "¿Cuánto dura? (ej. 2 horas)");
  }

  function submitDuration() {
    const duration = textInput.trim();
    if (!duration) return;
    setDraft((prev) => ({ ...prev, duration }));
    push("user", duration);
    setTextInput("");
    setStep("level");
    push("assistant", "¿Qué nivel tiene el taller?");
  }

  function chooseLevel(level: WorkshopLevel) {
    const label =
      LEVEL_OPTIONS.find((item) => item.value === level)?.label || `Nivel ${level}`;
    setDraft((prev) => ({ ...prev, level }));
    push("user", label);
    setStep("coach");
    push(
      "assistant",
      "Puedes agregar varios coaches. Escribe un nombre, pulsa Agregar y repite. Cuando termines, pulsa Continuar.",
    );
    setTextInput("");
  }

  function addCoach() {
    const value = textInput.trim();
    if (!value) return;
    setDraft((prev) => ({
      ...prev,
      coaches: [...prev.coaches, value],
    }));
    push("user", `Coach: ${value}`);
    setTextInput("");
    push(
      "assistant",
      `Coach guardado (${draft.coaches.length + 1} en total). ¿Agregas otro o pulsas Continuar?`,
    );
  }

  function continueFromCoaches() {
    const pending = textInput.trim();
    if (pending) {
      push("user", `Coach: ${pending}`);
    }
    setTextInput("");
    setDraft((prev) => ({
      ...prev,
      coaches: pending ? [...prev.coaches, pending] : prev.coaches,
    }));
    setStep("materials");
    push(
      "assistant",
      "Agrega materiales uno por uno. Cuando termines, pulsa Continuar.",
    );
    setTextInput("");
  }

  function skipCoaches() {
    setDraft((prev) => ({ ...prev, coaches: [] }));
    push("user", "Sin coaches");
    continueFromCoaches();
  }

  function addMaterial() {
    const value = textInput.trim();
    if (!value) return;
    setDraft((prev) => ({
      ...prev,
      materials: [...prev.materials, value],
    }));
    push("user", `Material: ${value}`);
    setTextInput("");
    push("assistant", "¿Otro material? Escríbelo o pulsa Continuar.");
  }

  function continueFromMaterials() {
    setStep("study");
    setStudySubStep("title");
    setPendingStudyTitle("");
    setStudyUrlInput("");
    push(
      "assistant",
      "Agrega contenido de estudio: primero el título del recurso (ej. Guía PDF, video introductorio). Puedes saltar si no aplica.",
    );
    setTextInput("");
  }

  function submitStudyTitle() {
    const title = textInput.trim();
    if (!title) return;
    setPendingStudyTitle(title);
    push("user", title);
    setTextInput("");
    setStudySubStep("url");
    push("assistant", "¿Cuál es la URL de ese recurso?");
  }

  function submitStudyUrl() {
    const url = studyUrlInput.trim();
    const title = pendingStudyTitle.trim();
    if (!title || !url) return;

    const entry = { title, url };
    const nextCount = draft.studyContent.length + 1;

    setDraft((prev) => ({
      ...prev,
      studyContent: [...prev.studyContent, entry],
    }));
    push("user", url);
    push(
      "assistant",
      `Recurso ${nextCount} guardado. ¿Quieres agregar otro contenido de estudio?`,
    );
    setPendingStudyTitle("");
    setStudyUrlInput("");
    setStudySubStep("choice");
  }

  function addAnotherStudy() {
    setStudySubStep("title");
    setPendingStudyTitle("");
    setTextInput("");
    setStudyUrlInput("");
    push(
      "assistant",
      `Recurso ${draft.studyContent.length + 1}: ¿qué título le ponemos?`,
    );
  }

  function continueFromStudy() {
    let extraStudy = [...draft.studyContent];

    if (studySubStep === "url" && pendingStudyTitle.trim() && studyUrlInput.trim()) {
      extraStudy.push({
        title: pendingStudyTitle.trim(),
        url: studyUrlInput.trim(),
      });
    }

    setDraft((prev) => ({ ...prev, studyContent: extraStudy }));
    setPendingStudyTitle("");
    setTextInput("");
    setStudyUrlInput("");
    setStudySubStep("title");
    setStep("steps");
    setStepsSubStep("title");
    setPendingStepTitle("");
    push(
      "assistant",
      "Vamos con el paso a paso (opcional). Paso 1: ¿qué se hace en este paso?",
    );
    setSimbologiaInput("");
  }

  function submitStepTitle() {
    const title = textInput.trim();
    if (!title) return;
    setPendingStepTitle(title);
    push("user", title);
    setTextInput("");
    setStepsSubStep("simbologia");
    push(
      "assistant",
      "¿Qué simbología acompaña este paso? Escríbela o pulsa Saltar si no aplica.",
    );
  }

  function submitStepSimbologia(skip = false) {
    const simbologia = skip ? "" : simbologiaInput.trim();
    const title = pendingStepTitle.trim();
    if (!title) return;

    const entry = { title, simbologia };
    const nextCount = draft.steps.length + 1;

    setDraft((prev) => ({
      ...prev,
      steps: [...prev.steps, entry],
    }));
    push(
      "user",
      entry.simbologia ? `Simbología: ${entry.simbologia}` : "Sin simbología",
    );
    push(
      "assistant",
      `Paso ${nextCount} guardado. ¿Quieres agregar otro paso?`,
    );
    setPendingStepTitle("");
    setSimbologiaInput("");
    setTextInput("");
    setStepsSubStep("choice");
  }

  function addAnotherStep() {
    setStepsSubStep("title");
    setPendingStepTitle("");
    setTextInput("");
    setSimbologiaInput("");
    push(
      "assistant",
      `Paso ${draft.steps.length + 1}: ¿qué se hace en este paso?`,
    );
  }

  function continueFromSteps() {
    let extraSteps = [...draft.steps];

    if (stepsSubStep === "title" && textInput.trim()) {
      extraSteps.push({ title: textInput.trim(), simbologia: "" });
    } else if (stepsSubStep === "simbologia" && pendingStepTitle.trim()) {
      extraSteps.push({
        title: pendingStepTitle.trim(),
        simbologia: simbologiaInput.trim(),
      });
    }

    setDraft((prev) => ({ ...prev, steps: extraSteps }));
    setPendingStepTitle("");
    setTextInput("");
    setSimbologiaInput("");
    setStepsSubStep("title");
    if (mode === "edit") {
      setStep("confirm");
      push("assistant", "Listo. Revisa el resumen y confirma para guardar los cambios.");
      return;
    }
    setSurveySubStep("offer");
    setPendingSurveyKind(null);
    setPendingSurveyPrompt("");
    setPendingOptions([]);
    setStep("survey");
    push(
      "assistant",
      "¿Quieres crear la encuesta de seguimiento? Al final del taller los participantes la responden con el código QR.",
    );
  }

  function skipSurvey() {
    push("user", "Sin encuesta");
    setStep("confirm");
    push("assistant", "Listo. Revisa el resumen y confirma para crear el taller.");
  }

  function startSurvey() {
    push("user", "Crear encuesta");
    setSurveySubStep("kind");
    push("assistant", "¿Qué tipo de pregunta quieres agregar?");
  }

  function chooseSurveyKind(kind: SurveyKind) {
    const label = SURVEY_KIND_OPTIONS.find((item) => item.value === kind)?.label || kind;
    setPendingSurveyKind(kind);
    setPendingSurveyPrompt("");
    setPendingOptions([]);
    setTextInput("");
    setSurveySubStep("prompt");
    push("user", label);
    push("assistant", "Escribe la pregunta.");
  }

  function rememberSurveyQuestion(prompt: string, options: string[]) {
    if (!pendingSurveyKind) return;
    const entry = { kind: pendingSurveyKind, prompt, options };
    setDraft((prev) => ({
      ...prev,
      surveyQuestions: [...prev.surveyQuestions, entry],
    }));
    setPendingSurveyKind(null);
    setPendingSurveyPrompt("");
    setPendingOptions([]);
    setTextInput("");
    setSurveySubStep("choice");
    push("assistant", "Pregunta guardada. ¿Quieres agregar otra?");
  }

  function submitSurveyPrompt() {
    const prompt = textInput.trim();
    if (!prompt || !pendingSurveyKind) return;
    push("user", prompt);
    setTextInput("");
    if (pendingSurveyKind === "multiple") {
      setPendingSurveyPrompt(prompt);
      setSurveySubStep("options");
      push("assistant", "Escribe las opciones. Hacen falta al menos dos.");
      return;
    }
    rememberSurveyQuestion(prompt, []);
  }

  function addSurveyOption() {
    const option = textInput.trim();
    if (!option || pendingOptions.length >= 12) return;
    const next = [...pendingOptions, option];
    setPendingOptions(next);
    setTextInput("");
    push("user", option);
    push(
      "assistant",
      next.length >= 2
        ? "Opción guardada. Puedes agregar otra o terminar la pregunta."
        : "Opción guardada. Escribe otra opción.",
    );
  }

  function finishSurveyOptions() {
    const typed = textInput.trim();
    const options = typed ? [...pendingOptions, typed] : pendingOptions;
    if (!pendingSurveyPrompt || options.length < 2) return;
    if (typed) push("user", typed);
    rememberSurveyQuestion(pendingSurveyPrompt, options);
  }

  function addAnotherSurveyQuestion() {
    setSurveySubStep("kind");
    setPendingSurveyKind(null);
    setPendingSurveyPrompt("");
    setPendingOptions([]);
    setTextInput("");
    push("assistant", "¿Qué tipo de pregunta quieres agregar?");
  }

  function finishSurvey() {
    setStep("confirm");
    push(
      "assistant",
      draft.surveyQuestions.length
        ? "Listo. Revisa el resumen y confirma para crear el taller con su encuesta."
        : "Listo. Revisa el resumen y confirma para crear el taller.",
    );
  }

  async function confirmSave() {
    if (!draft.titleEs.trim()) return;
    const payload: WorkshopAssistantDraft = {
      ...draft,
      titleEs: draft.titleEs.trim(),
      titleEn: draft.titleEn.trim() || draft.titleEs.trim(),
      textEs: draft.textEs.trim(),
      textEn: draft.textEn.trim() || draft.textEs.trim(),
      duration: draft.duration.trim(),
      coaches: draft.coaches.map((item) => item.trim()).filter(Boolean),
      materials: draft.materials.map((item) => item.trim()).filter(Boolean),
      studyContent: draft.studyContent
        .map((item) => ({
          title: item.title.trim(),
          url: item.url.trim(),
        }))
        .filter((item) => item.title && item.url),
      steps: draft.steps
        .map((stepItem) => ({
          title: stepItem.title.trim(),
          simbologia: stepItem.simbologia.trim(),
        }))
        .filter((stepItem) => stepItem.title),
      surveyQuestions: draft.surveyQuestions
        .map((question) => ({
          kind: question.kind,
          prompt: question.prompt.trim(),
          options:
            question.kind === "multiple"
              ? question.options.map((option) => option.trim()).filter(Boolean)
              : [],
        }))
        .filter(
          (question) =>
            question.prompt && (question.kind !== "multiple" || question.options.length >= 2),
        ),
    };

    const ok =
      mode === "edit" && editingWorkshopId && onUpdate
        ? await onUpdate(editingWorkshopId, payload)
        : await onCreate(payload);
    if (ok) onClose();
  }

  if (!open) return null;

  const progressPct = Math.round((stepNumber / TOTAL_STEPS) * 100);
  const flowerName = flowerLabels[draft.flowerIndex] || `Flor ${draft.flowerIndex + 1}`;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center">
      <div className="flex max-h-[90svh] min-h-0 w-full max-w-lg flex-col overflow-hidden border border-[color:var(--line)] bg-white shadow-xl">
        <div className="flex items-start justify-between gap-3 border-b border-[color:var(--line)] px-4 py-3">
          <div>
            <h2 className="font-[family-name:var(--font-display)] text-lg font-bold text-[color:var(--ink)]">
              {mode === "edit" ? "Editar taller" : "Asistente guiado"}
            </h2>
            <p className="mt-0.5 text-xs text-[color:var(--muted)]">
              Paso {stepNumber} de {TOTAL_STEPS} · Sin IA, solo preguntas
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="border border-[color:var(--line)] px-2 py-1 text-xs font-semibold"
          >
            Cerrar
          </button>
        </div>

        <div className="h-1.5 bg-[color:var(--mist)]">
          <div
            className="h-full bg-[color:var(--accent)] transition-all"
            style={{ width: `${Math.min(100, progressPct)}%` }}
          />
        </div>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 py-4">
          {messages.map((item) => (
            <div
              key={item.id}
              className={`flex ${item.role === "user" ? "justify-end" : "justify-start"}`}
            >
              <div
                className={`max-w-[85%] px-3 py-2 text-sm ${
                  item.role === "user"
                    ? "bg-[color:var(--accent)] text-white"
                    : "border border-[color:var(--line)] bg-[color:var(--mist)] text-[color:var(--ink)]"
                }`}
              >
                {item.text}
              </div>
            </div>
          ))}

          {step === "coach" && draft.coaches.length > 0 ? (
            <div className="border border-[color:var(--line)] bg-white p-3 text-sm">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-[color:var(--muted)]">
                Coaches agregados ({draft.coaches.length})
              </p>
              <ul className="mt-2 space-y-1 text-xs text-[color:var(--ink)]">
                {draft.coaches.map((coachName, index) => (
                  <li key={`${coachName}-${index}`}>
                    {index + 1}. {coachName}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {step === "study" && draft.studyContent.length > 0 ? (
            <div className="border border-[color:var(--line)] bg-white p-3 text-sm">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-[color:var(--muted)]">
                Contenido de estudio ({draft.studyContent.length})
              </p>
              <ul className="mt-2 space-y-2 text-xs text-[color:var(--ink)]">
                {draft.studyContent.map((item, index) => (
                  <li key={`${item.title}-${index}`}>
                    <span className="font-semibold">{item.title}</span>
                    <p className="mt-0.5 break-all text-[color:var(--muted)]">{item.url}</p>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {step === "steps" && draft.steps.length > 0 ? (
            <div className="border border-[color:var(--line)] bg-white p-3 text-sm">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-[color:var(--muted)]">
                Pasos agregados ({draft.steps.length})
              </p>
              <ul className="mt-2 space-y-2 text-xs text-[color:var(--ink)]">
                {draft.steps.map((stepItem, index) => (
                  <li key={`${stepItem.title}-${index}`}>
                    <span className="break-words font-semibold [overflow-wrap:anywhere]">
                      {index + 1}. {stepItem.title}
                    </span>
                    {stepItem.simbologia ? (
                      <p className="mt-0.5 text-[color:var(--muted)]">
                        Simbología: {stepItem.simbologia}
                      </p>
                    ) : null}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {step === "confirm" ? (
            <div className="border border-[color:var(--line)] bg-white p-3 text-sm">
              <p className="text-xs text-[color:var(--muted)]">{flowerName}</p>
              <p className="mt-1 break-words font-semibold text-[color:var(--ink)] [overflow-wrap:anywhere]">{draft.titleEs}</p>
              <p className="mt-2 text-xs text-[color:var(--muted)]">{draft.textEs}</p>
              <p className="mt-2 text-xs text-[color:var(--muted)]">
                {draft.duration || "—"} · Nivel {draft.level}
                {draft.coaches.length
                  ? ` · Coaches: ${draft.coaches.join(", ")}`
                  : ""}
              </p>
              {draft.materials.length ? (
                <p className="mt-2 text-xs text-[color:var(--muted)]">
                  Materiales: {draft.materials.join(", ")}
                </p>
              ) : null}
              {draft.studyContent.length ? (
                <ul className="mt-2 space-y-1 text-xs text-[color:var(--muted)]">
                  {draft.studyContent.map((item, index) => (
                    <li key={`${item.title}-${index}`}>
                      {item.title}: {item.url}
                    </li>
                  ))}
                </ul>
              ) : null}
              {draft.steps.length ? (
                <ul className="mt-2 space-y-1 text-xs text-[color:var(--muted)]">
                  {draft.steps.map((stepItem, index) => (
                    <li key={`${stepItem.title}-${index}`}>
                      {index + 1}. {stepItem.title}
                      {stepItem.simbologia ? ` · ${stepItem.simbologia}` : ""}
                    </li>
                  ))}
                </ul>
              ) : null}
              {mode === "create" ? (
                <>
                  <p className="mt-2 text-xs text-[color:var(--muted)]">
                    {draft.surveyQuestions.length
                      ? `Encuesta: ${draft.surveyQuestions.length} ${
                          draft.surveyQuestions.length === 1 ? "pregunta" : "preguntas"
                        }`
                      : "Sin encuesta"}
                  </p>
                  {draft.surveyQuestions.length ? (
                    <ul className="mt-1 space-y-1 text-xs text-[color:var(--muted)]">
                      {draft.surveyQuestions.map((question, index) => (
                        <li key={`${question.prompt}-${index}`} className="break-words [overflow-wrap:anywhere]">
                          {index + 1}. {question.prompt}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </>
              ) : null}
            </div>
          ) : null}

          <div ref={bottomRef} />
        </div>

        <div className="shrink-0 border-t border-[color:var(--line)] bg-white px-4 py-3">
          {step === "flower" && mode === "create" ? (
            <div className="flex flex-wrap gap-2">
              {flowerLabels.map((label, index) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => chooseFlower(index)}
                  className={`px-3 py-2 text-xs font-semibold ${
                    index === defaultFlowerIndex
                      ? "bg-[color:var(--accent)] text-white"
                      : "border border-[color:var(--line)]"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          ) : null}

          {step === "title" || step === "text" || step === "duration" ? (
            <div className="flex gap-2">
              <AutoGrowTextarea
                value={textInput}
                onChange={setTextInput}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey) {
                    event.preventDefault();
                    if (step === "title") submitTitle();
                    else if (step === "text") submitText();
                    else submitDuration();
                  }
                }}
                placeholder={
                  step === "title"
                    ? "Nombre del taller"
                    : step === "text"
                      ? "Descripción"
                      : "Duración"
                }
                className="flex-1 border border-[color:var(--line)] px-3 py-2 text-sm outline-none focus:border-[color:var(--accent)]"
              />
              <button
                type="button"
                onClick={() => {
                  if (step === "title") submitTitle();
                  else if (step === "text") submitText();
                  else submitDuration();
                }}
                disabled={!textInput.trim()}
                className="bg-[color:var(--accent)] px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
              >
                Siguiente
              </button>
            </div>
          ) : null}

          {step === "level" ? (
            <div className="flex flex-wrap gap-2">
              {LEVEL_OPTIONS.map((item) => (
                <button
                  key={item.value}
                  type="button"
                  onClick={() => chooseLevel(item.value)}
                  className="border border-[color:var(--line)] px-3 py-2 text-xs font-semibold hover:border-[color:var(--accent)]"
                >
                  {item.label}
                </button>
              ))}
            </div>
          ) : null}

          {step === "coach" ? (
            <div className="space-y-2">
              <div className="flex flex-wrap gap-2">
                <input
                  value={textInput}
                  onChange={(event) => setTextInput(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      addCoach();
                    }
                  }}
                  placeholder="Nombre del coach"
                  className="min-w-0 flex-1 border border-[color:var(--line)] px-3 py-2 text-sm outline-none focus:border-[color:var(--accent)]"
                />
                <button
                  type="button"
                  onClick={addCoach}
                  disabled={!textInput.trim()}
                  className="border border-[color:var(--line)] px-3 py-2 text-xs font-semibold disabled:opacity-50"
                >
                  {draft.coaches.length ? "Agregar otro" : "Agregar"}
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                {draft.coaches.length === 0 ? (
                  <button
                    type="button"
                    onClick={skipCoaches}
                    className="border border-[color:var(--line)] px-3 py-2 text-xs font-semibold"
                  >
                    Saltar
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={continueFromCoaches}
                  className="bg-[color:var(--accent)] px-3 py-2 text-xs font-semibold text-white"
                >
                  {draft.coaches.length ? "Continuar" : "Continuar sin coaches"}
                </button>
              </div>
            </div>
          ) : null}

          {step === "materials" ? (
            <div className="space-y-2">
              <div className="flex flex-wrap gap-2">
                <input
                  value={textInput}
                  onChange={(event) => setTextInput(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      addMaterial();
                    }
                  }}
                  placeholder="Ej. Cartulina, marcadores…"
                  className="min-w-0 flex-1 border border-[color:var(--line)] px-3 py-2 text-sm outline-none focus:border-[color:var(--accent)]"
                />
                <button
                  type="button"
                  onClick={addMaterial}
                  disabled={!textInput.trim()}
                  className="border border-[color:var(--line)] px-3 py-2 text-xs font-semibold disabled:opacity-50"
                >
                  Agregar
                </button>
              </div>
              <button
                type="button"
                onClick={continueFromMaterials}
                className="bg-[color:var(--accent)] px-3 py-2 text-xs font-semibold text-white"
              >
                Continuar
              </button>
            </div>
          ) : null}

          {step === "study" ? (
            <div className="space-y-2">
              {studySubStep === "title" ? (
                <div className="flex flex-wrap gap-2">
                  <AutoGrowTextarea
                    value={textInput}
                    onChange={setTextInput}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" && !event.shiftKey) {
                        event.preventDefault();
                        submitStudyTitle();
                      }
                    }}
                    placeholder="Título del recurso"
                    className="min-w-0 flex-1 border border-[color:var(--line)] px-3 py-2 text-sm outline-none focus:border-[color:var(--accent)]"
                  />
                  <button
                    type="button"
                    onClick={submitStudyTitle}
                    disabled={!textInput.trim()}
                    className="bg-[color:var(--accent)] px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
                  >
                    Siguiente
                  </button>
                  <button
                    type="button"
                    onClick={continueFromStudy}
                    className="border border-[color:var(--line)] px-3 py-2 text-xs font-semibold"
                  >
                    {draft.studyContent.length ? "Continuar" : "Saltar"}
                  </button>
                </div>
              ) : null}

              {studySubStep === "url" ? (
                <div className="space-y-2">
                  <p className="text-xs text-[color:var(--muted)]">
                    Recurso:{" "}
                    <span className="font-semibold text-[color:var(--ink)]">
                      {pendingStudyTitle}
                    </span>
                  </p>
                  <input
                    value={studyUrlInput}
                    onChange={(event) => setStudyUrlInput(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        event.preventDefault();
                        submitStudyUrl();
                      }
                    }}
                    placeholder="https://…"
                    className="w-full border border-[color:var(--line)] px-3 py-2 text-sm outline-none focus:border-[color:var(--accent)]"
                  />
                  <button
                    type="button"
                    onClick={submitStudyUrl}
                    disabled={!studyUrlInput.trim()}
                    className="bg-[color:var(--accent)] px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
                  >
                    Guardar recurso
                  </button>
                </div>
              ) : null}

              {studySubStep === "choice" ? (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={addAnotherStudy}
                    className="border border-[color:var(--line)] px-3 py-2 text-xs font-semibold"
                  >
                    Agregar otro recurso
                  </button>
                  <button
                    type="button"
                    onClick={continueFromStudy}
                    className="bg-[color:var(--accent)] px-3 py-2 text-xs font-semibold text-white"
                  >
                    Continuar
                  </button>
                </div>
              ) : null}
            </div>
          ) : null}

          {step === "steps" ? (
            <div className="space-y-2">
              {stepsSubStep === "title" ? (
                <div className="flex flex-wrap gap-2">
                  <AutoGrowTextarea
                    value={textInput}
                    onChange={setTextInput}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" && !event.shiftKey) {
                        event.preventDefault();
                        submitStepTitle();
                      }
                    }}
                    placeholder={`Descripción del paso ${draft.steps.length + 1}`}
                    className="min-w-0 flex-1 border border-[color:var(--line)] px-3 py-2 text-sm outline-none focus:border-[color:var(--accent)]"
                  />
                  <button
                    type="button"
                    onClick={submitStepTitle}
                    disabled={!textInput.trim()}
                    className="bg-[color:var(--accent)] px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
                  >
                    Siguiente
                  </button>
                  <button
                    type="button"
                    onClick={continueFromSteps}
                    className="border border-[color:var(--line)] px-3 py-2 text-xs font-semibold"
                  >
                    {draft.steps.length ? "Terminar pasos" : "Saltar pasos"}
                  </button>
                </div>
              ) : null}

              {stepsSubStep === "simbologia" ? (
                <div className="space-y-2">
                  <p className="text-xs text-[color:var(--muted)]">
                    Paso: <span className="font-semibold text-[color:var(--ink)]">{pendingStepTitle}</span>
                  </p>
                  <textarea
                    value={simbologiaInput}
                    onChange={(event) => setSimbologiaInput(event.target.value)}
                    rows={3}
                    placeholder="Simbología de este paso (solo exportación)"
                    className="w-full border border-[color:var(--line)] px-3 py-2 text-sm outline-none focus:border-[color:var(--accent)]"
                  />
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => submitStepSimbologia(true)}
                      className="border border-[color:var(--line)] px-3 py-2 text-xs font-semibold"
                    >
                      Saltar
                    </button>
                    <button
                      type="button"
                      onClick={() => submitStepSimbologia(false)}
                      className="bg-[color:var(--accent)] px-3 py-2 text-xs font-semibold text-white"
                    >
                      Guardar paso
                    </button>
                  </div>
                </div>
              ) : null}

              {stepsSubStep === "choice" ? (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={addAnotherStep}
                    className="border border-[color:var(--line)] px-3 py-2 text-xs font-semibold"
                  >
                    Agregar otro paso
                  </button>
                  <button
                    type="button"
                    onClick={continueFromSteps}
                    className="bg-[color:var(--accent)] px-3 py-2 text-xs font-semibold text-white"
                  >
                    Terminar pasos
                  </button>
                </div>
              ) : null}
            </div>
          ) : null}

          {step === "survey" ? (
            <div className="space-y-2">
              {surveySubStep === "offer" ? (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={startSurvey}
                    className="bg-[color:var(--accent)] px-3 py-2 text-xs font-semibold text-white"
                  >
                    Crear encuesta
                  </button>
                  <button
                    type="button"
                    onClick={skipSurvey}
                    className="border border-[color:var(--line)] px-3 py-2 text-xs font-semibold"
                  >
                    Saltar encuesta
                  </button>
                </div>
              ) : null}

              {surveySubStep === "kind" ? (
                <div className="flex flex-wrap gap-2">
                  {SURVEY_KIND_OPTIONS.map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => chooseSurveyKind(option.value)}
                      className="border border-[color:var(--line)] px-3 py-2 text-xs font-semibold"
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              ) : null}

              {surveySubStep === "prompt" ? (
                <div className="flex gap-2">
                  <AutoGrowTextarea
                    value={textInput}
                    onChange={setTextInput}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" && !event.shiftKey) {
                        event.preventDefault();
                        submitSurveyPrompt();
                      }
                    }}
                    placeholder="Pregunta de la encuesta"
                    ariaLabel="Pregunta de la encuesta"
                    className="min-w-0 flex-1 border border-[color:var(--line)] px-3 py-2 text-sm outline-none focus:border-[color:var(--accent)]"
                  />
                  <button
                    type="button"
                    onClick={submitSurveyPrompt}
                    disabled={!textInput.trim()}
                    className="bg-[color:var(--accent)] px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
                  >
                    Siguiente
                  </button>
                </div>
              ) : null}

              {surveySubStep === "options" ? (
                <div className="space-y-2">
                  {pendingOptions.length ? (
                    <p className="break-words text-xs text-[color:var(--muted)] [overflow-wrap:anywhere]">
                      Opciones: {pendingOptions.join(" · ")}
                    </p>
                  ) : null}
                  <div className="flex flex-wrap gap-2">
                    <AutoGrowTextarea
                      value={textInput}
                      onChange={setTextInput}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" && !event.shiftKey) {
                          event.preventDefault();
                          addSurveyOption();
                        }
                      }}
                      placeholder={`Opción ${pendingOptions.length + 1}`}
                      ariaLabel="Opción de la encuesta"
                      className="min-w-0 flex-1 border border-[color:var(--line)] px-3 py-2 text-sm outline-none focus:border-[color:var(--accent)]"
                    />
                    <button
                      type="button"
                      onClick={addSurveyOption}
                      disabled={!textInput.trim() || pendingOptions.length >= 12}
                      className="border border-[color:var(--line)] px-3 py-2 text-xs font-semibold disabled:opacity-50"
                    >
                      Agregar opción
                    </button>
                    <button
                      type="button"
                      onClick={finishSurveyOptions}
                      disabled={pendingOptions.length + (textInput.trim() ? 1 : 0) < 2}
                      className="bg-[color:var(--accent)] px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
                    >
                      Terminar pregunta
                    </button>
                  </div>
                </div>
              ) : null}

              {surveySubStep === "choice" ? (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={addAnotherSurveyQuestion}
                    className="border border-[color:var(--line)] px-3 py-2 text-xs font-semibold"
                  >
                    Agregar otra pregunta
                  </button>
                  <button
                    type="button"
                    onClick={finishSurvey}
                    className="bg-[color:var(--accent)] px-3 py-2 text-xs font-semibold text-white"
                  >
                    Terminar encuesta
                  </button>
                </div>
              ) : null}
            </div>
          ) : null}

          {step === "confirm" ? (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={onClose}
                className="border border-[color:var(--line)] px-3 py-2 text-xs font-semibold"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void confirmSave()}
                className="bg-[color:var(--accent)] px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
              >
                {saving
                  ? mode === "edit"
                    ? "Guardando..."
                    : "Creando..."
                  : mode === "edit"
                    ? "Confirmar cambios"
                    : "Confirmar y crear"}
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
