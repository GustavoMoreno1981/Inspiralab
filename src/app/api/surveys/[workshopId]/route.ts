import { NextResponse } from "next/server";
import { requireModule } from "@/lib/auth/server";
import { deleteSurvey, saveSurveyQuestions } from "@/lib/surveys/store";

type RouteContext = { params: Promise<{ workshopId: string }> };

async function workshopIdFrom(context: RouteContext) {
  const { workshopId } = await context.params;
  const id = decodeURIComponent(workshopId || "").trim();
  if (!id || id.length > 120) return "";
  return id;
}

export async function PUT(request: Request, context: RouteContext) {
  const session = await requireModule("talleres");
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const workshopId = await workshopIdFrom(context);
  if (!workshopId) return NextResponse.json({ error: "Taller no válido" }, { status: 400 });

  const body = (await request.json().catch(() => null)) as {
    title?: string;
    questions?: unknown;
  } | null;
  if (!body || !Array.isArray(body.questions)) {
    return NextResponse.json({ error: "Datos de encuesta no válidos" }, { status: 400 });
  }

  try {
    const survey = await saveSurveyQuestions(workshopId, body.title || "", body.questions);
    return NextResponse.json({ survey });
  } catch (error) {
    const message = error instanceof Error ? error.message : "No se pudo guardar la encuesta";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  const session = await requireModule("talleres");
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const workshopId = await workshopIdFrom(context);
  if (!workshopId) return NextResponse.json({ error: "Taller no válido" }, { status: 400 });

  try {
    await deleteSurvey(workshopId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "No se pudo eliminar la encuesta";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
