import { promises as fs } from "fs";
import path from "path";
import { NextResponse } from "next/server";
import { requireFriendlink } from "@/lib/auth/friendlink";
import { getSupabaseAdmin, isSupabaseConfigured } from "@/lib/supabase/admin";

const UPLOAD_DIR = path.join(process.cwd(), "public", "uploads");
const STORAGE_BUCKET = "uploads";
const MAX_BYTES = 5 * 1024 * 1024;
const TYPES = new Map([
  ["image/jpeg", "jpg"],
  ["image/png", "png"],
  ["image/webp", "webp"],
]);

export async function POST(request: Request) {
  if (!(await requireFriendlink())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const form = await request.formData();
  const file = form.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Falta la foto." }, { status: 400 });
  }

  const extension = TYPES.get(file.type);
  if (!extension) {
    return NextResponse.json({ error: "La foto debe ser JPG, PNG o WebP." }, { status: 400 });
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json({ error: "La foto puede pesar hasta 5 MB." }, { status: 400 });
  }

  const name = `friendlink-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${extension}`;
  const buffer = Buffer.from(await file.arrayBuffer());

  try {
    const url = await storePhoto(name, buffer, file.type);
    return NextResponse.json({ url });
  } catch (error) {
    const message = error instanceof Error ? error.message : "No se pudo guardar la foto.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

async function storePhoto(name: string, buffer: Buffer, contentType: string) {
  if (isSupabaseConfigured()) {
    try {
      const supabase = getSupabaseAdmin();
      const { error } = await supabase.storage.from(STORAGE_BUCKET).upload(name, buffer, {
        contentType,
        upsert: false,
      });
      if (error) throw error;
      const { data } = supabase.storage.from(STORAGE_BUCKET).getPublicUrl(name);
      if (data.publicUrl) return data.publicUrl;
    } catch (error) {
      console.warn("La foto de FriendLink se guardó en local.", error);
    }
  }

  await fs.mkdir(UPLOAD_DIR, { recursive: true });
  await fs.writeFile(path.join(UPLOAD_DIR, name), buffer);
  return `/uploads/${name}`;
}
