import { NextResponse } from "next/server";
import { requireFriendlink } from "@/lib/auth/friendlink";
import { deleteEmployee, updateEmployeeFollowup } from "@/lib/friendlink/store";

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: RouteContext) {
  if (!(await requireFriendlink())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await context.params;
  const employeeId = decodeURIComponent(id || "").trim();
  if (!employeeId || employeeId.length > 80) {
    return NextResponse.json({ error: "Empleado no válido." }, { status: 400 });
  }

  const body = (await request.json().catch(() => null)) as {
    photo?: string;
    note?: string;
    calamity?: string;
    greeting?: { day?: string; kind?: "greeted" | "missed" };
  } | null;
  if (!body) return NextResponse.json({ error: "No se pudo leer la solicitud." }, { status: 400 });

  try {
    const directory = await updateEmployeeFollowup(employeeId, {
      photo: body.photo,
      note: body.note,
      calamity: body.calamity,
      greeting:
        body.greeting?.day && body.greeting.kind
          ? { day: body.greeting.day, kind: body.greeting.kind }
          : undefined,
    });
    return NextResponse.json(directory);
  } catch (error) {
    const message = error instanceof Error ? error.message : "No se pudo guardar el seguimiento.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  if (!(await requireFriendlink())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await context.params;
  const employeeId = decodeURIComponent(id || "").trim();
  if (!employeeId || employeeId.length > 80) {
    return NextResponse.json({ error: "Empleado no válido." }, { status: 400 });
  }

  try {
    const directory = await deleteEmployee(employeeId);
    return NextResponse.json(directory);
  } catch (error) {
    const message = error instanceof Error ? error.message : "No se pudo quitar el empleado.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
