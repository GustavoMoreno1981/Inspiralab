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

export const PHONE_CODES = [
  { code: "+57", country: "Colombia" },
  { code: "+1", country: "Estados Unidos" },
  { code: "+34", country: "España" },
  { code: "+56", country: "Chile" },
] as const;

export type PhoneCode = (typeof PHONE_CODES)[number]["code"];

export type SurveyParticipant = {
  name: string;
  email: string;
  phoneCode: PhoneCode;
  phone: string;
};

export type SurveyResponseAnswer = {
  questionId: string;
  value: string;
};

export type SurveyResponseRecord = {
  id: string;
  name: string;
  email: string;
  phoneCode: string;
  phone: string;
  submittedAt: string;
  answers: SurveyResponseAnswer[];
};

export type SurveyStats = {
  people: number;
  positive: number;
  negative: number;
  positivePercent: number;
  negativePercent: number;
};

export type SurveyReport = {
  stats: SurveyStats;
  responses: SurveyResponseRecord[];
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

export function normalizeParticipant(input: {
  name?: string;
  email?: string;
  phoneCode?: string;
  phone?: string;
}): SurveyParticipant {
  const name = (input.name || "").trim().replace(/\s+/g, " ");
  const email = (input.email || "").trim().toLowerCase();
  const phoneCode = input.phoneCode || "";
  const phone = (input.phone || "").replace(/\D/g, "");
  if (name.length < 2 || name.length > 120) throw new Error("Escribe tu nombre");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 160) {
    throw new Error("Escribe un correo válido");
  }
  if (!PHONE_CODES.some((item) => item.code === phoneCode)) {
    throw new Error("Elige el indicativo del celular");
  }
  if (phone.length < 7 || phone.length > 12) throw new Error("Escribe un número de celular válido");
  return { name, email, phoneCode: phoneCode as PhoneCode, phone };
}

export function answerSentiment(kind: SurveyKind, value: string): "positive" | "negative" | null {
  if (kind === "yes_no") {
    if (value === "yes") return "positive";
    if (value === "no") return "negative";
  }
  if (kind === "true_false") {
    if (value === "true") return "positive";
    if (value === "false") return "negative";
  }
  return null;
}

export function buildSurveyStats(
  questions: SurveyQuestion[],
  responses: SurveyResponseRecord[],
): SurveyStats {
  const kinds = new Map(questions.map((question) => [question.id, question.kind]));
  let positive = 0;
  let negative = 0;
  for (const response of responses) {
    for (const answer of response.answers) {
      const kind = kinds.get(answer.questionId);
      if (!kind) continue;
      const sentiment = answerSentiment(kind, answer.value);
      if (sentiment === "positive") positive += 1;
      if (sentiment === "negative") negative += 1;
    }
  }
  const total = positive + negative;
  return {
    people: responses.length,
    positive,
    negative,
    positivePercent: total ? Math.round((positive / total) * 100) : 0,
    negativePercent: total ? Math.round((negative / total) * 100) : 0,
  };
}

export function formatSurveyAnswer(kind: SurveyKind, value: string) {
  if (kind === "yes_no") return value === "yes" ? "Sí" : value === "no" ? "No" : value;
  if (kind === "true_false") return value === "true" ? "Verdadero" : value === "false" ? "Falso" : value;
  return value;
}

function csvCell(value: string) {
  return `"${value.replaceAll('"', '""')}"`;
}

export function buildSurveyCsv(
  title: string,
  questions: SurveyQuestion[],
  report: SurveyReport,
) {
  const stats = report.stats;
  const header = [
    "Nombre",
    "Correo",
    "Celular",
    "Fecha",
    ...questions.map((question) => question.prompt),
  ];
  const lines = [
    csvCell("Encuesta"),
    csvCell(title),
    "",
    [csvCell("Personas"), csvCell(String(stats.people))].join(","),
    [csvCell("Positivismo"), csvCell(`${stats.positivePercent}%`)].join(","),
    [csvCell("Negativismo"), csvCell(`${stats.negativePercent}%`)].join(","),
    [csvCell("Respuestas positivas"), csvCell(String(stats.positive))].join(","),
    [csvCell("Respuestas negativas"), csvCell(String(stats.negative))].join(","),
    "",
    header.map(csvCell).join(","),
    ...report.responses.map((response) => {
      const byQuestion = new Map(response.answers.map((answer) => [answer.questionId, answer.value]));
      return [
        response.name,
        response.email,
        `${response.phoneCode} ${response.phone}`.trim(),
        response.submittedAt,
        ...questions.map((question) =>
          formatSurveyAnswer(question.kind, byQuestion.get(question.id) || ""),
        ),
      ]
        .map(csvCell)
        .join(",");
    }),
  ];
  return `\uFEFF${lines.join("\n")}`;
}
