import { NextResponse } from "next/server";
import { requireFriendlink } from "@/lib/auth/friendlink";
import { parseEmployeeCsv } from "@/lib/friendlink/csv";
import { addEmployees, readFriendlinkDirectory } from "@/lib/friendlink/store";
import type { EmployeeInput } from "@/lib/friendlink/types";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: RouteContext) {
  if (!(await requireFriendlink())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const dependenciaId = decodeURIComponent(id || "").trim();
  if (!dependenciaId || dependenciaId.length > 80) {
    return NextResponse.json({ error: "Dependencia no válida." }, { status: 400 });
  }

  const body = (await request.json().catch(() => null)) as
    | { employee?: EmployeeInput; csv?: string }
    | null;
  if (!body) return NextResponse.json({ error: "Datos no válidos." }, { status: 400 });

  try {
    if (typeof body.csv === "string") {
      if (body.csv.length > 400_000) {
        return NextResponse.json({ error: "El archivo es demasiado grande." }, { status: 400 });
      }
      const parsed = parseEmployeeCsv(body.csv);
      if (!parsed.employees.length) {
        return NextResponse.json(
          { error: parsed.errors[0]?.message || "El archivo no tiene empleados válidos.", errors: parsed.errors },
          { status: 400 },
        );
      }
      const added = await addEmployees(dependenciaId, parsed.employees);
      const directory = await readFriendlinkDirectory();
      return NextResponse.json({ added: added.length, errors: parsed.errors, directory });
    }

    if (!body.employee) {
      return NextResponse.json({ error: "Faltan los datos del empleado." }, { status: 400 });
    }
    await addEmployees(dependenciaId, [body.employee]);
    const directory = await readFriendlinkDirectory();
    return NextResponse.json({ directory });
  } catch (error) {
    const message = error instanceof Error ? error.message : "No se pudo agregar el personal.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
