import { promises as fs } from "fs";
import path from "path";
import { isEmail, isPhone, parseDate } from "@/lib/friendlink/csv";
import { applyGreeting, isTrackableDay } from "@/lib/friendlink/followup";
import { getSupabaseAdmin, isSupabaseConfigured } from "@/lib/supabase/admin";
import type {
  EmployeeInput,
  FriendlinkDependencia,
  FriendlinkDirectory,
  FriendlinkEmployee,
  GreetingMark,
} from "@/lib/friendlink/types";

const DATA_DIR = path.join(process.cwd(), "data");
const FILE_PATH = path.join(DATA_DIR, "friendlink.json");
const DEFAULT_PASSWORD = "friendlink.techoaerospace";

type StoredDependencia = {
  id: string;
  name: string;
  createdAt: string;
  employees: FriendlinkEmployee[];
};

type StoredFile = {
  password: string;
  dependencias: StoredDependencia[];
};

let queue: Promise<unknown> = Promise.resolve();

function enqueue<T>(task: () => Promise<T>) {
  const run = queue.then(task, task);
  queue = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

function blankFile(): StoredFile {
  return { password: "", dependencias: [] };
}

function cleanText(value: unknown, max: number) {
  return String(value || "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

function cleanMultiline(value: unknown, max: number) {
  return String(value || "")
    .replace(/\r\n/g, "\n")
    .trim()
    .slice(0, max);
}

function normalizeGreetings(value: unknown): GreetingMark[] {
  let source = value;
  if (typeof value === "string") {
    try {
      source = JSON.parse(value) as unknown;
    } catch {
      return [];
    }
  }
  if (!Array.isArray(source)) return [];
  const marks = new Map<string, GreetingMark>();
  for (const item of source) {
    if (!item || typeof item !== "object") continue;
    const record = item as Partial<GreetingMark>;
    const day = parseDate(String(record.day || ""));
    const count = Math.max(0, Math.min(99, Math.floor(Number(record.count) || 0)));
    if (!day) continue;
    marks.set(day, { day, count });
  }
  return [...marks.values()].sort((a, b) => a.day.localeCompare(b.day)).slice(-400);
}

function cleanPhoto(value: unknown) {
  const photo = String(value || "").trim().slice(0, 500);
  if (!photo) return "";
  if (photo.startsWith("/uploads/") && !photo.includes("..")) return photo;
  if (/^https:\/\/\S+$/.test(photo)) return photo;
  return "";
}

function normalizeEmployee(value: Partial<FriendlinkEmployee> | null): FriendlinkEmployee | null {
  const firstName = cleanText(value?.firstName, 80);
  const lastName = cleanText(value?.lastName, 80);
  const startedOn = parseDate(String(value?.startedOn || ""));
  const birthday = parseDate(String(value?.birthday || ""));
  const phone = cleanText(value?.phone, 20);
  const email = cleanText(value?.email, 120);
  const nationality = cleanText(value?.nationality, 60);
  const photo = cleanPhoto(value?.photo);
  const note = cleanMultiline(value?.note, 2000);
  const calamity = cleanMultiline(value?.calamity, 2000);
  const greetings = normalizeGreetings(value?.greetings);
  const id = cleanText(value?.id, 80);
  if (!id || !firstName || !lastName || !startedOn || !birthday) return null;
  return {
    id,
    firstName,
    lastName,
    startedOn,
    birthday,
    phone,
    email,
    nationality,
    photo,
    note,
    calamity,
    greetings,
  };
}

function normalizeFile(data: Partial<StoredFile> | null): StoredFile {
  const dependencias = Array.isArray(data?.dependencias) ? data.dependencias : [];
  return {
    password: typeof data?.password === "string" ? data.password : "",
    dependencias: dependencias
      .map((item) => {
        const name = cleanText(item?.name, 80);
        const id = cleanText(item?.id, 80);
        if (!id || !name) return null;
        const employees = Array.isArray(item.employees)
          ? item.employees
              .map((employee) => normalizeEmployee(employee))
              .filter((employee): employee is FriendlinkEmployee => Boolean(employee))
          : [];
        return {
          id,
          name,
          createdAt: typeof item.createdAt === "string" ? item.createdAt : "",
          employees,
        };
      })
      .filter((item): item is StoredDependencia => Boolean(item)),
  };
}

async function readFile(): Promise<StoredFile> {
  try {
    const raw = await fs.readFile(FILE_PATH, "utf8");
    return normalizeFile(JSON.parse(raw) as Partial<StoredFile>);
  } catch {
    return blankFile();
  }
}

async function writeFile(data: StoredFile) {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(FILE_PATH, JSON.stringify(data, null, 2), "utf8");
}

let supabaseReady = false;

async function useSupabase() {
  if (supabaseReady) return true;
  if (!isSupabaseConfigured()) return false;
  try {
    const supabase = getSupabaseAdmin();
    const { error } = await supabase.from("friendlink_settings").select("id").limit(1);
    if (error) return false;
    supabaseReady = true;
    return true;
  } catch {
    return false;
  }
}

async function readSupabase(): Promise<StoredFile> {
  const supabase = getSupabaseAdmin();
  const [settingsResult, dependenciasResult, employeesResult] = await Promise.all([
    supabase.from("friendlink_settings").select("password").eq("id", "main").maybeSingle(),
    supabase.from("friendlink_dependencias").select("id, name, created_at"),
    supabase
      .from("friendlink_employees")
      .select(
        "id, dependencia_id, first_name, last_name, started_on, birthday, phone, email, nationality, photo, note, calamity, greetings",
      ),
  ]);
  if (settingsResult.error) throw settingsResult.error;
  if (dependenciasResult.error) throw dependenciasResult.error;
  if (employeesResult.error) throw employeesResult.error;

  const employees = employeesResult.data || [];
  return normalizeFile({
    password: settingsResult.data?.password || "",
    dependencias: (dependenciasResult.data || []).map((item) => ({
      id: item.id,
      name: item.name,
      createdAt: item.created_at || "",
      employees: employees
        .filter((employee) => employee.dependencia_id === item.id)
        .map((employee) => ({
          id: employee.id,
          firstName: employee.first_name,
          lastName: employee.last_name,
          startedOn: String(employee.started_on || "").slice(0, 10),
          birthday: String(employee.birthday || "").slice(0, 10),
          phone: employee.phone || "",
          email: employee.email || "",
          nationality: employee.nationality || "",
          photo: employee.photo || "",
          note: employee.note || "",
          calamity: employee.calamity || "",
          greetings: employee.greetings || [],
        })),
    })),
  });
}

async function writeSupabase(data: StoredFile) {
  const supabase = getSupabaseAdmin();
  const settings = await supabase.from("friendlink_settings").upsert({
    id: "main",
    password: data.password,
    updated_at: new Date().toISOString(),
  });
  if (settings.error) throw settings.error;

  const removedEmployees = await supabase.from("friendlink_employees").delete().neq("id", "");
  if (removedEmployees.error) throw removedEmployees.error;
  const removedDependencias = await supabase.from("friendlink_dependencias").delete().neq("id", "");
  if (removedDependencias.error) throw removedDependencias.error;

  if (!data.dependencias.length) return;

  const insertedDependencias = await supabase.from("friendlink_dependencias").insert(
    data.dependencias.map((item) => ({
      id: item.id,
      name: item.name,
      created_at: item.createdAt || new Date().toISOString(),
    })),
  );
  if (insertedDependencias.error) throw insertedDependencias.error;

  const employees = data.dependencias.flatMap((item) =>
    item.employees.map((employee) => ({
      id: employee.id,
      dependencia_id: item.id,
      first_name: employee.firstName,
      last_name: employee.lastName,
      started_on: employee.startedOn,
      birthday: employee.birthday,
      phone: employee.phone,
      email: employee.email,
      nationality: employee.nationality,
      photo: employee.photo,
      note: employee.note || "",
      calamity: employee.calamity || "",
      greetings: employee.greetings || [],
    })),
  );
  if (!employees.length) return;
  const insertedEmployees = await supabase.from("friendlink_employees").insert(employees);
  if (insertedEmployees.error) throw insertedEmployees.error;
}

async function load(): Promise<StoredFile> {
  if (!(await useSupabase())) return readFile();
  try {
    const remote = await readSupabase();
    const local = await readFile();
    const remoteEmpty = !remote.password && remote.dependencias.length === 0;
    const localHasData = Boolean(local.password) || local.dependencias.length > 0;
    if (remoteEmpty && localHasData) {
      await writeSupabase(local);
      return local;
    }
    return remote;
  } catch (error) {
    console.warn("FriendLink sigue en el archivo local. Ejecuta supabase/add-friendlink.sql.", error);
    supabaseReady = false;
    return readFile();
  }
}

async function save(data: StoredFile) {
  if (await useSupabase()) {
    await writeSupabase(data);
    return;
  }
  await writeFile(data);
}

function toDirectory(data: StoredFile): FriendlinkDirectory {
  const dependencias: FriendlinkDependencia[] = data.dependencias
    .slice()
    .sort((a, b) => a.name.localeCompare(b.name, "es"))
    .map((item) => ({
      ...item,
      employees: item.employees
        .slice()
        .sort((a, b) =>
          `${a.lastName} ${a.firstName}`.localeCompare(`${b.lastName} ${b.firstName}`, "es"),
        ),
    }));
  return { dependencias };
}

export function validateEmployee(input: EmployeeInput) {
  const firstName = cleanText(input.firstName, 80);
  const lastName = cleanText(input.lastName, 80);
  const startedOn = parseDate(input.startedOn || "");
  const birthday = parseDate(input.birthday || "");
  const phone = cleanText(input.phone, 20);
  const email = cleanText(input.email, 120);
  const nationality = cleanText(input.nationality, 60);
  const photo = cleanPhoto(input.photo);
  if (input.photo?.trim() && !photo) return { error: "La foto no es válida." };

  if (!firstName) return { error: "Escribe el nombre." };
  if (!lastName) return { error: "Escribe el apellido." };
  if (!startedOn) return { error: "Indica la fecha en que inició en la compañía." };
  if (!birthday) return { error: "Indica la fecha de cumpleaños." };
  if (email && !isEmail(email)) return { error: "El correo no es válido." };
  if (phone && !isPhone(phone)) return { error: "El teléfono no es válido." };

  return {
    employee: { firstName, lastName, startedOn, birthday, phone, email, nationality, photo },
  };
}

export async function readFriendlinkPassword() {
  const fromEnv = process.env.FRIENDLINK_PASSWORD?.trim() || "";
  const stored = await enqueue(async () => (await load()).password.trim());
  return stored || fromEnv || DEFAULT_PASSWORD;
}

export async function friendlinkPasswordMatches(password: string) {
  const value = password.trim();
  if (!value) return false;
  return value === (await readFriendlinkPassword());
}

export async function changeFriendlinkPassword(currentPassword: string, nextPassword: string) {
  const current = currentPassword.trim();
  const next = nextPassword.trim();
  if (!(await friendlinkPasswordMatches(current))) {
    throw new Error("La contraseña actual no coincide.");
  }
  if (next.length < 6) {
    throw new Error("La nueva contraseña debe tener al menos 6 caracteres.");
  }
  if (next === current) {
    throw new Error("La nueva contraseña tiene que ser distinta.");
  }
  await enqueue(async () => {
    const data = await load();
    data.password = next;
    await save(data);
  });
}

export async function readFriendlinkDirectory() {
  return enqueue(async () => toDirectory(await load()));
}

export async function createDependencia(name: string) {
  const cleanName = cleanText(name, 80);
  if (!cleanName) throw new Error("Escribe el nombre de la dependencia.");
  return enqueue(async () => {
    const data = await load();
    const exists = data.dependencias.some(
      (item) => item.name.localeCompare(cleanName, "es", { sensitivity: "accent" }) === 0,
    );
    if (exists) throw new Error("Esa dependencia ya existe.");
    const created: StoredDependencia = {
      id: crypto.randomUUID(),
      name: cleanName,
      createdAt: new Date().toISOString(),
      employees: [],
    };
    data.dependencias.push(created);
    await save(data);
    return toDirectory(data).dependencias.find((item) => item.id === created.id)!;
  });
}

export async function renameDependencia(id: string, name: string) {
  const cleanName = cleanText(name, 80);
  if (!cleanName) throw new Error("Escribe el nombre de la dependencia.");
  return enqueue(async () => {
    const data = await load();
    const current = data.dependencias.find((item) => item.id === id);
    if (!current) throw new Error("No se encontró la dependencia.");
    const exists = data.dependencias.some(
      (item) =>
        item.id !== id &&
        item.name.localeCompare(cleanName, "es", { sensitivity: "accent" }) === 0,
    );
    if (exists) throw new Error("Esa dependencia ya existe.");
    current.name = cleanName;
    await save(data);
    return toDirectory(data);
  });
}

export async function deleteDependencia(id: string) {
  return enqueue(async () => {
    const data = await load();
    const next = data.dependencias.filter((item) => item.id !== id);
    if (next.length === data.dependencias.length) throw new Error("No se encontró la dependencia.");
    data.dependencias = next;
    await save(data);
    return toDirectory(data);
  });
}

export async function addEmployees(dependenciaId: string, inputs: EmployeeInput[]) {
  if (!inputs.length) throw new Error("No hay empleados para agregar.");
  if (inputs.length > 500) throw new Error("El archivo puede tener hasta 500 empleados.");
  const prepared = inputs.map((input) => {
    const result = validateEmployee(input);
    if ("error" in result && result.error) throw new Error(result.error);
    return result.employee!;
  });

  return enqueue(async () => {
    const data = await load();
    const dependencia = data.dependencias.find((item) => item.id === dependenciaId);
    if (!dependencia) throw new Error("No se encontró la dependencia.");
    const created = prepared.map((employee) => ({
      ...employee,
      id: crypto.randomUUID(),
      note: "",
      calamity: "",
      greetings: [],
    }));
    dependencia.employees.push(...created);
    await save(data);
    return created;
  });
}

export async function deleteEmployee(employeeId: string) {
  return enqueue(async () => {
    const data = await load();
    let removed = false;
    for (const dependencia of data.dependencias) {
      const next = dependencia.employees.filter((employee) => employee.id !== employeeId);
      if (next.length !== dependencia.employees.length) {
        dependencia.employees = next;
        removed = true;
      }
    }
    if (!removed) throw new Error("No se encontró el empleado.");
    await save(data);
    return toDirectory(data);
  });
}

function contactPhotoName(photo: string) {
  const value = photo.trim();
  const fromPath = value.startsWith("/uploads/") ? value.slice("/uploads/".length) : "";
  let name = fromPath;
  if (!name && value.startsWith("https://")) {
    try {
      const marker = "/uploads/";
      const index = new URL(value).pathname.indexOf(marker);
      if (index !== -1) name = decodeURIComponent(new URL(value).pathname.slice(index + marker.length));
    } catch {
      return "";
    }
  }
  if (!name || name.includes("/") || name.includes("..") || !name.startsWith("friendlink-")) return "";
  return name;
}

async function removeContactPhotos(names: string[]) {
  const unique = [...new Set(names)];
  if (!unique.length) return;
  if (await useSupabase()) {
    try {
      const supabase = getSupabaseAdmin();
      await supabase.storage.from("uploads").remove(unique);
    } catch (error) {
      console.warn("No se pudieron borrar las fotos de los contactos.", error);
    }
  }
  await Promise.all(
    unique.map(async (name) => {
      try {
        await fs.unlink(path.join(process.cwd(), "public", "uploads", name));
      } catch {
        // La foto puede vivir solo en Supabase.
      }
    }),
  );
}

export async function deleteAllEmployees() {
  return enqueue(async () => {
    const data = await load();
    const photos = data.dependencias.flatMap((dependencia) =>
      dependencia.employees.map((employee) => contactPhotoName(employee.photo)).filter(Boolean),
    );
    for (const dependencia of data.dependencias) dependencia.employees = [];
    await save(data);
    await removeContactPhotos(photos);
    return toDirectory(data);
  });
}

export async function updateEmployeePhoto(employeeId: string, photo: string) {
  return updateEmployeeFollowup(employeeId, { photo });
}

export async function updateEmployeeFollowup(
  employeeId: string,
  patch: {
    photo?: string;
    note?: string;
    calamity?: string;
    greeting?: { day: string; kind: "greeted" | "missed" };
  },
) {
  return enqueue(async () => {
    const data = await load();
    let found = false;
    for (const dependencia of data.dependencias) {
      const employee = dependencia.employees.find((item) => item.id === employeeId);
      if (!employee) continue;
      found = true;
      if (patch.photo !== undefined) {
        const clean = cleanPhoto(patch.photo);
        if (patch.photo.trim() && !clean) throw new Error("La foto no es válida.");
        employee.photo = clean;
      }
      if (patch.note !== undefined) employee.note = cleanMultiline(patch.note, 2000);
      if (patch.calamity !== undefined) employee.calamity = cleanMultiline(patch.calamity, 2000);
      if (patch.greeting) {
        const day = parseDate(patch.greeting.day);
        if (!day || !isTrackableDay(day)) throw new Error("Solo puedes registrar el saludo de hoy.");
        if (patch.greeting.kind !== "greeted" && patch.greeting.kind !== "missed") {
          throw new Error("El saludo no es válido.");
        }
        employee.greetings = applyGreeting(employee.greetings, day, patch.greeting.kind);
      }
    }
    if (!found) throw new Error("No se encontró el empleado.");
    await save(data);
    return toDirectory(data);
  });
}
