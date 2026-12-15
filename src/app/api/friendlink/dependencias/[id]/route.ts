import { NextResponse } from "next/server";
import { requireFriendlink } from "@/lib/auth/friendlink";
import { deleteDependencia, renameDependencia } from "@/lib/friendlink/store";

type RouteContext = { params: Promise<{ id: string }> };

async function idFrom(context: RouteContext) {
  const { id } = await context.params;
  const value = decodeURIComponent(id || "").trim();
  if (!value || value.length > 80) return "";
  return value;
}

export async function PATCH(request: Request, context: RouteContext) {
  if (!(await requireFriendlink())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const id = await idFrom(context);
  if (!id) return NextResponse.json({ error: "Dependencia no válida." }, { status: 400 });

  const body = (await request.json().catch(() => null)) as { name?: string } | null;
  try {
    const directory = await renameDependencia(id, body?.name || "");
    return NextResponse.json(directory);
  } catch (error) {
    const message = error instanceof Error ? error.message : "No se pudo renombrar la dependencia.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  if (!(await requireFriendlink())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const id = await idFrom(context);
  if (!id) return NextResponse.json({ error: "Dependencia no válida." }, { status: 400 });

  try {
    const directory = await deleteDependencia(id);
    return NextResponse.json(directory);
  } catch (error) {
    const message = error instanceof Error ? error.message : "No se pudo eliminar la dependencia.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
