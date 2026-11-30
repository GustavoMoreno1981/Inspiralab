import { NextResponse } from "next/server";
import { requireModule } from "@/lib/auth/server";
import { getSurveyReport } from "@/lib/surveys/store";

type RouteContext = { params: Promise<{ workshopId: string }> };

export async function GET(_request: Request, context: RouteContext) {
  const session = await requireModule("talleres");
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { workshopId } = await context.params;
  const id = decodeURIComponent(workshopId || "").trim();
  if (!id || id.length > 120) {
    return NextResponse.json({ error: "Taller no válido" }, { status: 400 });
  }

  try {
    const report = await getSurveyReport(id);
    return NextResponse.json({ report });
  } catch (error) {
    const message = error instanceof Error ? error.message : "No se pudieron cargar los resultados";
    const status = message === "Este taller no tiene encuesta" ? 404 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
