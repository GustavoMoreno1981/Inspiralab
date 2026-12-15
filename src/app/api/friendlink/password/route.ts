import { NextResponse } from "next/server";
import { requireFriendlink } from "@/lib/auth/friendlink";
import { changeFriendlinkPassword } from "@/lib/friendlink/store";

export async function PUT(request: Request) {
  if (!(await requireFriendlink())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await request.json().catch(() => null)) as
    | { currentPassword?: string; nextPassword?: string; confirmPassword?: string }
    | null;
  const currentPassword = body?.currentPassword?.trim() || "";
  const nextPassword = body?.nextPassword?.trim() || "";
  const confirmPassword = body?.confirmPassword?.trim() || "";

  if (!currentPassword || !nextPassword || !confirmPassword) {
    return NextResponse.json({ error: "Completa los tres campos de la contraseña." }, { status: 400 });
  }
  if (nextPassword !== confirmPassword) {
    return NextResponse.json({ error: "La confirmación no coincide con la nueva contraseña." }, { status: 400 });
  }

  try {
    await changeFriendlinkPassword(currentPassword, nextPassword);
    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "No se pudo cambiar la contraseña.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
