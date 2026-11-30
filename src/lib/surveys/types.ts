export const SURVEY_KINDS = ["multiple", "true_false", "text", "yes_no"] as const;

export type SurveyKind = (typeof SURVEY_KINDS)[number];

export type SurveyQuestion = {
  id: string;
  kind: SurveyKind;
  prompt: string;
  options: string[];
};

export type WorkshopSurvey = {
  id: string;
  workshopId: string;
  token: string;
  title: string;
  questions: SurveyQuestion[];
  responseCount: number;
  createdAt: string;
  updatedAt: string;
};

export type PublicSurvey = {
  title: string;
  questions: SurveyQuestion[];
};

export type SurveyAnswerInput = {
  questionId: string;
  value: string;
};

const ID_PATTERN = /^[A-Za-z0-9_-]{1,80}$/;

export function isSurveyKind(value: string): value is SurveyKind {
  return (SURVEY_KINDS as readonly string[]).includes(value);
}

export function surveyPublicPath(token: string) {
  return `/encuesta/${token}`;
}

function cleanOptions(kind: SurveyKind, options: unknown): string[] {
  if (kind !== "multiple" || !Array.isArray(options)) return [];
  return options
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, 12);
}

export function normalizeQuestions(input: unknown): SurveyQuestion[] {
  if (!Array.isArray(input)) {
    throw new Error("La encuesta no tiene preguntas válidas");
  }
  if (input.length > 40) {
    throw new Error("La encuesta admite hasta 40 preguntas");
  }

  return input.map((item, index) => {
    const raw = item && typeof item === "object" ? (item as Partial<SurveyQuestion>) : {};
    const kind = typeof raw.kind === "string" && isSurveyKind(raw.kind) ? raw.kind : null;
    const prompt = typeof raw.prompt === "string" ? raw.prompt.trim() : "";
    const id = typeof raw.id === "string" && ID_PATTERN.test(raw.id) ? raw.id : "";
    if (!kind) throw new Error(`La pregunta ${index + 1} no tiene un tipo válido`);
    if (!prompt) throw new Error(`Escribe el texto de la pregunta ${index + 1}`);
    if (!id) throw new Error(`La pregunta ${index + 1} no tiene identificador`);
    const options = cleanOptions(kind, raw.options);
    if (kind === "multiple" && options.length < 2) {
      throw new Error(`La pregunta ${index + 1} necesita al menos dos opciones`);
    }
    return { id, kind, prompt, options };
  });
}

export function normalizeAnswerValue(kind: SurveyKind, value: string, options: string[]) {
  const trimmed = value.trim();
  if (kind === "text") return trimmed.slice(0, 2000);
  if (kind === "true_false") {
    if (trimmed !== "true" && trimmed !== "false") {
      throw new Error("Elige verdadero o falso");
    }
    return trimmed;
  }
  if (kind === "yes_no") {
    if (trimmed !== "yes" && trimmed !== "no") {
      throw new Error("Elige sí o no");
    }
    return trimmed;
  }
  if (!options.includes(trimmed)) {
    throw new Error("Elige una de las opciones");
  }
  return trimmed;
}
