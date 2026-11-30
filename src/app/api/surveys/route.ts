import { NextResponse } from "next/server";
import { requireModule } from "@/lib/auth/server";
import { createSurvey, listSurveys } from "@/lib/surveys/store";

export async function GET() {
  const session = await requireModule("talleres");
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const surveys = await listSurveys();
    return NextResponse.json({ surveys });
  } catch (error) {
    const message = error instanceof Error ? error.message : "No se pudieron cargar las encuestas";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const session = await requireModule("talleres");
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = (await request.json().catch(() => null)) as {
    workshopId?: string;
    title?: string;
  } | null;
  const workshopId = body?.workshopId?.trim() || "";
  if (!workshopId || workshopId.length > 120) {
    return NextResponse.json({ error: "Taller no válido" }, { status: 400 });
  }

  try {
    const survey = await createSurvey(workshopId, body?.title || "");
    return NextResponse.json({ survey });
  } catch (error) {
    const message = error instanceof Error ? error.message : "No se pudo crear la encuesta";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
