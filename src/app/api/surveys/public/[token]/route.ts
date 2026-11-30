import { NextResponse } from "next/server";
import { getPublicSurvey, submitSurvey } from "@/lib/surveys/store";
import type { SurveyAnswerInput, SurveyParticipant } from "@/lib/surveys/types";

type RouteContext = { params: Promise<{ token: string }> };

function readToken(token: string) {
  const value = decodeURIComponent(token || "").trim();
  if (!/^[A-Za-z0-9_-]{8,80}$/.test(value)) return "";
  return value;
}

export async function GET(_request: Request, context: RouteContext) {
  const token = readToken((await context.params).token);
  if (!token) return NextResponse.json({ error: "Encuesta no encontrada" }, { status: 404 });

  try {
    const survey = await getPublicSurvey(token);
    if (!survey) return NextResponse.json({ error: "Encuesta no encontrada" }, { status: 404 });
    return NextResponse.json({ survey });
  } catch (error) {
    const message = error instanceof Error ? error.message : "No se pudo abrir la encuesta";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request, context: RouteContext) {
  const token = readToken((await context.params).token);
  if (!token) return NextResponse.json({ error: "Encuesta no encontrada" }, { status: 404 });

  const body = (await request.json().catch(() => null)) as {
    participant?: SurveyParticipant;
    answers?: SurveyAnswerInput[];
  } | null;
  if (!body || !body.participant || !Array.isArray(body.answers)) {
    return NextResponse.json({ error: "Respuestas no válidas" }, { status: 400 });
  }

  try {
    await submitSurvey(token, body.participant, body.answers);
    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "No se pudieron guardar las respuestas";
    const status = message === "Esta encuesta no está disponible" ? 404 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
