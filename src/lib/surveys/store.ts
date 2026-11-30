import { randomBytes, randomUUID } from "crypto";
import { promises as fs } from "fs";
import path from "path";
import { getSupabaseAdmin, isSupabaseConfigured } from "@/lib/supabase/admin";
import {
  isSurveyKind,
  normalizeAnswerValue,
  normalizeQuestions,
  type PublicSurvey,
  type SurveyAnswerInput,
  type SurveyQuestion,
  type WorkshopSurvey,
} from "./types";

const DATA_PATH = path.join(process.cwd(), "data", "workshop-surveys.json");

type SurveyRow = {
  id: string;
  workshop_id: string;
  token: string;
  title: string;
  created_at: string;
  updated_at: string;
};

type QuestionRow = {
  id: string;
  survey_id: string;
  position: number;
  kind: string;
  prompt: string;
  options: unknown;
};

type LocalFile = {
  surveys: SurveyRow[];
  questions: QuestionRow[];
  responses: { id: string; survey_id: string; submitted_at: string }[];
  answers: { id: string; response_id: string; question_id: string; value: string }[];
};

function newToken() {
  return randomBytes(18).toString("base64url");
}

function emptyLocal(): LocalFile {
  return { surveys: [], questions: [], responses: [], answers: [] };
}

async function readLocal(): Promise<LocalFile> {
  try {
    const raw = await fs.readFile(DATA_PATH, "utf8");
    const parsed = JSON.parse(raw) as Partial<LocalFile>;
    return {
      surveys: parsed.surveys || [],
      questions: parsed.questions || [],
      responses: parsed.responses || [],
      answers: parsed.answers || [],
    };
  } catch {
    return emptyLocal();
  }
}

async function writeLocal(data: LocalFile) {
  await fs.mkdir(path.dirname(DATA_PATH), { recursive: true });
  await fs.writeFile(DATA_PATH, JSON.stringify(data, null, 2), "utf8");
}

function questionFromRow(row: QuestionRow): SurveyQuestion | null {
  if (!isSurveyKind(row.kind)) return null;
  const options = Array.isArray(row.options)
    ? row.options.filter((item): item is string => typeof item === "string")
    : [];
  return {
    id: row.id,
    kind: row.kind,
    prompt: row.prompt || "",
    options: row.kind === "multiple" ? options : [],
  };
}

function assemble(
  row: SurveyRow,
  questions: QuestionRow[],
  responseCount: number,
): WorkshopSurvey {
  return {
    id: row.id,
    workshopId: row.workshop_id,
    token: row.token,
    title: row.title || "",
    questions: questions
      .filter((item) => item.survey_id === row.id)
      .sort((a, b) => a.position - b.position)
      .map(questionFromRow)
      .filter((item): item is SurveyQuestion => Boolean(item)),
    responseCount,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function toPublic(survey: WorkshopSurvey): PublicSurvey {
  return {
    title: survey.title,
    questions: survey.questions.map((question) => ({
      id: question.id,
      kind: question.kind,
      prompt: question.prompt,
      options: question.options,
    })),
  };
}

async function listFromSupabase(): Promise<WorkshopSurvey[]> {
  const supabase = getSupabaseAdmin();
  const [{ data: surveys, error: surveyError }, { data: questions, error: questionError }, { data: responses, error: responseError }] =
    await Promise.all([
      supabase.from("workshop_surveys").select("*").order("created_at", { ascending: true }),
      supabase.from("workshop_survey_questions").select("*").order("position", { ascending: true }),
      supabase.from("workshop_survey_responses").select("survey_id"),
    ]);
  if (surveyError) throw new Error(surveyError.message);
  if (questionError) throw new Error(questionError.message);
  if (responseError) throw new Error(responseError.message);

  const counts = new Map<string, number>();
  for (const row of responses || []) {
    const id = (row as { survey_id: string }).survey_id;
    counts.set(id, (counts.get(id) || 0) + 1);
  }

  return ((surveys || []) as SurveyRow[]).map((row) =>
    assemble(row, (questions || []) as QuestionRow[], counts.get(row.id) || 0),
  );
}

async function listFromLocal(): Promise<WorkshopSurvey[]> {
  const data = await readLocal();
  const counts = new Map<string, number>();
  for (const row of data.responses) {
    counts.set(row.survey_id, (counts.get(row.survey_id) || 0) + 1);
  }
  return data.surveys.map((row) => assemble(row, data.questions, counts.get(row.id) || 0));
}

export async function listSurveys() {
  if (!isSupabaseConfigured()) return listFromLocal();
  return listFromSupabase();
}

export async function getSurveyByWorkshopId(workshopId: string) {
  const surveys = await listSurveys();
  return surveys.find((item) => item.workshopId === workshopId) || null;
}

export async function getPublicSurvey(token: string) {
  const surveys = await listSurveys();
  const survey = surveys.find((item) => item.token === token);
  if (!survey) return null;
  return toPublic(survey);
}

export async function createSurvey(workshopId: string, title: string) {
  const existing = await getSurveyByWorkshopId(workshopId);
  if (existing) return existing;

  const now = new Date().toISOString();
  const row: SurveyRow = {
    id: `sv-${randomUUID()}`,
    workshop_id: workshopId,
    token: newToken(),
    title: title.trim(),
    created_at: now,
    updated_at: now,
  };

  if (!isSupabaseConfigured()) {
    const data = await readLocal();
    data.surveys.push(row);
    await writeLocal(data);
    return assemble(row, [], 0);
  }

  const supabase = getSupabaseAdmin();
  const { error } = await supabase.from("workshop_surveys").insert(row);
  if (error) {
    if (error.code === "23505") {
      const again = await getSurveyByWorkshopId(workshopId);
      if (again) return again;
    }
    throw new Error(error.message);
  }
  return assemble(row, [], 0);
}

export async function saveSurveyQuestions(
  workshopId: string,
  title: string,
  questionsInput: unknown,
) {
  const survey = await getSurveyByWorkshopId(workshopId);
  if (!survey) throw new Error("Este taller no tiene encuesta");
  const questions = normalizeQuestions(questionsInput);
  const now = new Date().toISOString();
  const nextTitle = title.trim() || survey.title;

  if (!isSupabaseConfigured()) {
    const data = await readLocal();
    const row = data.surveys.find((item) => item.id === survey.id);
    if (!row) throw new Error("Este taller no tiene encuesta");
    row.title = nextTitle;
    row.updated_at = now;
    const kept = new Set(questions.map((item) => item.id));
    const removedIds = data.questions
      .filter((item) => item.survey_id === survey.id && !kept.has(item.id))
      .map((item) => item.id);
    data.questions = data.questions.filter(
      (item) => item.survey_id !== survey.id || kept.has(item.id),
    );
    data.answers = data.answers.filter((item) => !removedIds.includes(item.question_id));
    for (const [position, question] of questions.entries()) {
      const current = data.questions.find((item) => item.id === question.id);
      const next: QuestionRow = {
        id: question.id,
        survey_id: survey.id,
        position,
        kind: question.kind,
        prompt: question.prompt,
        options: question.options,
      };
      if (current) Object.assign(current, next);
      else data.questions.push(next);
    }
    await writeLocal(data);
    return assemble(row, data.questions, survey.responseCount);
  }

  const supabase = getSupabaseAdmin();
  const { error: updateError } = await supabase
    .from("workshop_surveys")
    .update({ title: nextTitle, updated_at: now })
    .eq("id", survey.id);
  if (updateError) throw new Error(updateError.message);

  const rows: QuestionRow[] = questions.map((question, position) => ({
    id: question.id,
    survey_id: survey.id,
    position,
    kind: question.kind,
    prompt: question.prompt,
    options: question.options,
  }));

  if (rows.length) {
    const { error } = await supabase.from("workshop_survey_questions").upsert(rows, {
      onConflict: "id",
    });
    if (error) throw new Error(error.message);
    const { data: existing, error: existingError } = await supabase
      .from("workshop_survey_questions")
      .select("id")
      .eq("survey_id", survey.id);
    if (existingError) throw new Error(existingError.message);
    const kept = new Set(rows.map((item) => item.id));
    const removed = ((existing || []) as { id: string }[])
      .map((item) => item.id)
      .filter((id) => !kept.has(id));
    if (removed.length) {
      const { error: deleteError } = await supabase
        .from("workshop_survey_questions")
        .delete()
        .in("id", removed);
      if (deleteError) throw new Error(deleteError.message);
    }
  } else {
    const { error } = await supabase
      .from("workshop_survey_questions")
      .delete()
      .eq("survey_id", survey.id);
    if (error) throw new Error(error.message);
  }

  return {
    ...survey,
    title: nextTitle,
    questions,
    updatedAt: now,
  };
}

export async function deleteSurvey(workshopId: string) {
  const survey = await getSurveyByWorkshopId(workshopId);
  if (!survey) return;

  if (!isSupabaseConfigured()) {
    const data = await readLocal();
    const questionIds = new Set(
      data.questions.filter((item) => item.survey_id === survey.id).map((item) => item.id),
    );
    const responseIds = new Set(
      data.responses.filter((item) => item.survey_id === survey.id).map((item) => item.id),
    );
    data.surveys = data.surveys.filter((item) => item.id !== survey.id);
    data.questions = data.questions.filter((item) => !questionIds.has(item.id));
    data.responses = data.responses.filter((item) => !responseIds.has(item.id));
    data.answers = data.answers.filter((item) => !responseIds.has(item.response_id));
    await writeLocal(data);
    return;
  }

  const supabase = getSupabaseAdmin();
  const { error } = await supabase.from("workshop_surveys").delete().eq("id", survey.id);
  if (error) throw new Error(error.message);
}

export async function submitSurvey(token: string, answers: SurveyAnswerInput[]) {
  const surveys = await listSurveys();
  const survey = surveys.find((item) => item.token === token);
  if (!survey) throw new Error("Esta encuesta no está disponible");
  if (!survey.questions.length) throw new Error("Esta encuesta todavía no tiene preguntas");

  const byId = new Map(answers.map((item) => [item.questionId, item.value || ""]));
  const normalized = survey.questions.map((question) => {
    const value = normalizeAnswerValue(question.kind, byId.get(question.id) || "", question.options);
    if (question.kind !== "text" && !value) {
      throw new Error("Responde todas las preguntas");
    }
    return { questionId: question.id, value };
  });

  const responseId = `sr-${randomUUID()}`;
  const submittedAt = new Date().toISOString();

  if (!isSupabaseConfigured()) {
    const data = await readLocal();
    data.responses.push({ id: responseId, survey_id: survey.id, submitted_at: submittedAt });
    for (const answer of normalized) {
      data.answers.push({
        id: `sa-${randomUUID()}`,
        response_id: responseId,
        question_id: answer.questionId,
        value: answer.value,
      });
    }
    await writeLocal(data);
    return;
  }

  const supabase = getSupabaseAdmin();
  const { error: responseError } = await supabase.from("workshop_survey_responses").insert({
    id: responseId,
    survey_id: survey.id,
    submitted_at: submittedAt,
  });
  if (responseError) throw new Error(responseError.message);

  const { error: answerError } = await supabase.from("workshop_survey_answers").insert(
    normalized.map((answer) => ({
      id: `sa-${randomUUID()}`,
      response_id: responseId,
      question_id: answer.questionId,
      value: answer.value,
    })),
  );
  if (answerError) {
    await supabase.from("workshop_survey_responses").delete().eq("id", responseId);
    throw new Error(answerError.message);
  }
}
