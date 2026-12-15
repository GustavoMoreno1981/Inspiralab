import { NextResponse } from "next/server";
import { requireFriendlink } from "@/lib/auth/friendlink";
import { createDependencia } from "@/lib/friendlink/store";

export async function POST(request: Request) {
  if (!(await requireFriendlink())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await request.json().catch(() => null)) as { name?: string } | null;
  try {
    const dependencia = await createDependencia(body?.name || "");
    return NextResponse.json({ dependencia });
  } catch (error) {
    const message = error instanceof Error ? error.message : "No se pudo crear la dependencia.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
