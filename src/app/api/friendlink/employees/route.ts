import { NextResponse } from "next/server";
import { requireFriendlink } from "@/lib/auth/friendlink";
import { deleteAllEmployees } from "@/lib/friendlink/store";

export async function DELETE(request: Request) {
  if (!(await requireFriendlink())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await request.json().catch(() => null)) as { confirm?: string } | null;
  if (body?.confirm?.trim().toLowerCase() !== "eliminar") {
    return NextResponse.json({ error: "Escribe eliminar para confirmar." }, { status: 400 });
  }

  try {
    const directory = await deleteAllEmployees();
    return NextResponse.json(directory);
  } catch (error) {
    const message = error instanceof Error ? error.message : "No se pudieron eliminar los contactos.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
