"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useToast } from "@/components/admin/AdminToast";
import { EmployeeFicha, PersonPhoto } from "@/components/friendlink/EmployeeFicha";
import { FriendlinkShell } from "@/components/friendlink/FriendlinkShell";
import { friendlinkCsvTemplate } from "@/lib/friendlink/csv";
import type { FriendlinkDependencia, FriendlinkDirectory, ImportRowError } from "@/lib/friendlink/types";

type EmployeeDraft = {
  firstName: string;
  lastName: string;
  startedOn: string;
  birthday: string;
  phone: string;
  email: string;
  nationality: string;
};

const emptyEmployee: EmployeeDraft = {
  firstName: "",
  lastName: "",
  startedOn: "",
  birthday: "",
  phone: "",
  email: "",
  nationality: "",
};

async function readError(response: Response) {
  const data = (await response.json().catch(() => null)) as { error?: string } | null;
  return data?.error || "No se pudo completar la acción.";
}

async function uploadPhoto(file: File) {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    throw new Error("La foto debe ser JPG, PNG o WebP.");
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error("La foto puede pesar hasta 5 MB.");
  }
  const body = new FormData();
  body.set("file", file);
  const response = await fetch("/api/friendlink/photos", { method: "POST", body });
  if (!response.ok) throw new Error(await readError(response));
  const data = (await response.json()) as { url?: string };
  if (!data.url) throw new Error("No se pudo guardar la foto.");
  return data.url;
}

type SettingsSection = "password" | "dependencias" | "personal";

const SECTIONS: {
  id: SettingsSection;
  title: string;
  hint: string;
  icon: "lock" | "building" | "people";
}[] = [
  { id: "password", title: "Contraseña", hint: "Cambiar la clave de entrada", icon: "lock" },
  { id: "dependencias", title: "Dependencias", hint: "Crear grupos, como Compañía azul", icon: "building" },
  { id: "personal", title: "Personal", hint: "Subir empleados a cada dependencia", icon: "people" },
];

export function FriendlinkSettings() {
  const [directory, setDirectory] = useState<FriendlinkDirectory | null>(null);
  const [loadError, setLoadError] = useState("");
  const [section, setSection] = useState<SettingsSection | null>(null);
  const [personalId, setPersonalId] = useState("");
  const [justCreated, setJustCreated] = useState<FriendlinkDependencia | null>(null);
  const [dependenciaName, setDependenciaName] = useState("");
  const [creating, setCreating] = useState(false);
  const [dependenciaError, setDependenciaError] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [nextPassword, setNextPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordMessage, setPasswordMessage] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);

  async function reload() {
    const response = await fetch("/api/friendlink/directory");
    if (!response.ok) {
      setLoadError(await readError(response));
      return;
    }
    setDirectory((await response.json()) as FriendlinkDirectory);
    setLoadError("");
  }

  useEffect(() => {
    void reload();
  }, []);

  async function onCreateDependencia(event: FormEvent) {
    event.preventDefault();
    setCreating(true);
    setDependenciaError("");
    const response = await fetch("/api/friendlink/dependencias", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: dependenciaName }),
    });
    setCreating(false);
    if (!response.ok) {
      setDependenciaError(await readError(response));
      return;
    }
    const data = (await response.json()) as { dependencia: FriendlinkDependencia };
    setDependenciaName("");
    setJustCreated(data.dependencia);
    await reload();
  }

  function openPersonal(id: string) {
    setPersonalId(id);
    setSection("personal");
  }

  async function onChangePassword(event: FormEvent) {
    event.preventDefault();
    setSavingPassword(true);
    setPasswordError("");
    setPasswordMessage("");
    const response = await fetch("/api/friendlink/password", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ currentPassword, nextPassword, confirmPassword }),
    });
    setSavingPassword(false);
    if (!response.ok) {
      setPasswordError(await readError(response));
      return;
    }
    setCurrentPassword("");
    setNextPassword("");
    setConfirmPassword("");
    setPasswordMessage("La contraseña de acceso quedó actualizada.");
  }

  return (
    <FriendlinkShell>
        <p className="text-sm text-slate-500">FriendLink · Configuraciones</p>
        <h1 className="mt-1 font-[family-name:var(--font-display)] text-3xl leading-none font-bold break-words text-slate-950 sm:text-4xl">
          Configuraciones
        </h1>
        <p className="mt-3 max-w-2xl text-base leading-6 text-slate-600">
          Elige una función. Contraseña, dependencias y personal se trabajan por separado.
        </p>

        <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
          {SECTIONS.map((item) => {
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={active}
                onClick={() => setSection(item.id)}
                className={`flex min-h-11 items-center gap-3 rounded-3xl border p-4 text-left shadow-sm sm:min-h-40 sm:flex-col sm:items-start ${
                  active ? "border-[#12141c] bg-[#12141c] text-white" : "border-slate-200 bg-white text-slate-950"
                }`}
              >
                <span
                  className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${
                    active ? "bg-white/10" : "bg-[#f3f4f8]"
                  }`}
                >
                  <SectionIcon name={item.icon} />
                </span>
                <span className="min-w-0">
                  <span className="block font-[family-name:var(--font-display)] text-base font-bold">
                    {item.title}
                  </span>
                  <span className={`mt-1 block text-sm leading-5 ${active ? "text-white/80" : "text-slate-500"}`}>
                    {item.hint}
                  </span>
                </span>
              </button>
            );
          })}
        </div>

        {section === "password" && (
        <section className="mt-6 scroll-mt-24 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
          <h2 className="flex items-center gap-2 font-[family-name:var(--font-display)] text-lg font-bold">
            <SectionIcon name="lock" />
            Contraseña de acceso
          </h2>
          <p className="mt-2 text-sm leading-6 text-neutral-700">
            Esta es la contraseña con la que entras a FriendLink. Si todavía no la cambias, sigue
            siendo la inicial.
          </p>
          <form onSubmit={onChangePassword} className="mt-5 grid gap-4 sm:grid-cols-3">
            <label className="block text-sm">
              <span className="mb-2 block">Contraseña actual</span>
              <input
                type="password"
                value={currentPassword}
                onChange={(event) => setCurrentPassword(event.target.value)}
                autoComplete="current-password"
                required
                className="w-full min-w-0 rounded-xl border border-slate-200 px-3 py-3 text-base outline-none focus:ring-2 focus:ring-[#6d4dff]"
              />
            </label>
            <label className="block text-sm">
              <span className="mb-2 block">Nueva contraseña</span>
              <input
                type="password"
                value={nextPassword}
                onChange={(event) => setNextPassword(event.target.value)}
                autoComplete="new-password"
                required
                minLength={6}
                className="w-full min-w-0 rounded-xl border border-slate-200 px-3 py-3 text-base outline-none focus:ring-2 focus:ring-[#6d4dff]"
              />
            </label>
            <label className="block text-sm">
              <span className="mb-2 block">Confirmar nueva</span>
              <input
                type="password"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                autoComplete="new-password"
                required
                minLength={6}
                className="w-full min-w-0 rounded-xl border border-slate-200 px-3 py-3 text-base outline-none focus:ring-2 focus:ring-[#6d4dff]"
              />
            </label>
            <div className="sm:col-span-3">
              {passwordError && <p className="mb-3 text-sm">{passwordError}</p>}
              {passwordMessage && <p className="mb-3 text-sm">{passwordMessage}</p>}
              <button
                type="submit"
                disabled={savingPassword}
                className="min-h-11 rounded-xl bg-[#6d4dff] px-4 text-sm font-semibold text-white disabled:opacity-60"
              >
                {savingPassword ? "Guardando..." : "Guardar contraseña"}
              </button>
            </div>
          </form>
        </section>
        )}

        {section === "dependencias" && (
        <section className="mt-6 scroll-mt-24 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
          <h2 className="flex items-center gap-2 font-[family-name:var(--font-display)] text-lg font-bold">
            <SectionIcon name="building" />
            Dependencias
          </h2>
          <p className="mt-2 text-sm leading-6 text-neutral-700">
            Aquí solo se crean los grupos. El personal de cada uno se carga en la función Personal.
          </p>
          <form onSubmit={onCreateDependencia} className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-end">
            <label className="block min-w-0 flex-1 text-sm">
              <span className="mb-2 block">Nombre de la dependencia</span>
              <input
                value={dependenciaName}
                onChange={(event) => setDependenciaName(event.target.value)}
                required
                maxLength={80}
                placeholder="Compañía azul"
                className="w-full min-w-0 rounded-xl border border-slate-200 px-3 py-3 text-base outline-none focus:ring-2 focus:ring-[#6d4dff]"
              />
            </label>
            <button
              type="submit"
              disabled={creating}
              className="min-h-11 rounded-xl bg-[#6d4dff] px-4 text-sm font-semibold text-white disabled:opacity-60"
            >
              {creating ? "Creando..." : "Crear dependencia"}
            </button>
          </form>
          {dependenciaError && <p className="mt-3 text-sm">{dependenciaError}</p>}
          {loadError && <p className="mt-3 text-sm">{loadError}</p>}
          {justCreated && (
            <div className="mt-4 flex flex-col gap-3 rounded-2xl border border-slate-200 bg-[#f3f4f8] p-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm">{justCreated.name} quedó creada.</p>
              <button
                type="button"
                onClick={() => openPersonal(justCreated.id)}
                className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[#6d4dff] px-4 text-sm font-semibold text-white"
              >
                Cargar su personal
              </button>
            </div>
          )}

          <div className="mt-6 space-y-3">
            {!directory && !loadError && <p className="text-sm text-neutral-600">Cargando dependencias...</p>}
            {directory && directory.dependencias.length === 0 && (
              <p className="border border-dashed border-neutral-400 p-4 text-sm text-neutral-700">
                Todavía no hay dependencias. Crea la primera, por ejemplo Compañía azul.
              </p>
            )}
            {directory?.dependencias.map((dependencia) => (
              <DependenciaCard
                key={dependencia.id}
                dependencia={dependencia}
                purpose="manage"
                onChange={reload}
                onOpenPeople={() => openPersonal(dependencia.id)}
              />
            ))}
          </div>
        </section>
        )}

        {section === "personal" && (
          <PersonalSection
            directory={directory}
            loadError={loadError}
            personalId={personalId}
            onSelect={setPersonalId}
            onCreateDependencia={() => setSection("dependencias")}
            onChange={reload}
          />
        )}
    </FriendlinkShell>
  );
}

function PersonalSection({
  directory,
  loadError,
  personalId,
  onSelect,
  onCreateDependencia,
  onChange,
}: {
  directory: FriendlinkDirectory | null;
  loadError: string;
  personalId: string;
  onSelect: (id: string) => void;
  onCreateDependencia: () => void;
  onChange: () => Promise<void>;
}) {
  const dependencias = directory?.dependencias || [];
  const selected = dependencias.find((item) => item.id === personalId) || dependencias[0];
  const total = dependencias.reduce((sum, item) => sum + item.employees.length, 0);
  const [clearOpen, setClearOpen] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [clearError, setClearError] = useState("");
  const [clearing, setClearing] = useState(false);
  const toast = useToast();
  const canClear = confirmText.trim().toLowerCase() === "eliminar";

  useEffect(() => {
    if (!clearOpen) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape" && !clearing) closeClear();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [clearOpen, clearing]);

  function closeClear() {
    if (clearing) return;
    setClearOpen(false);
    setConfirmText("");
    setClearError("");
  }

  async function clearContacts(event: FormEvent) {
    event.preventDefault();
    if (!canClear || clearing) return;
    setClearing(true);
    setClearError("");
    try {
      const response = await fetch("/api/friendlink/employees", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirm: confirmText.trim() }),
      });
      if (!response.ok) {
        const text = await readError(response);
        setClearError(text);
        toast.error(text);
        return;
      }
      setClearOpen(false);
      setConfirmText("");
      toast.success("Se eliminaron todos los contactos.");
      await onChange();
    } catch (caught) {
      const text = caught instanceof Error ? caught.message : "No se pudieron eliminar los contactos.";
      setClearError(text);
      toast.error(text);
    } finally {
      setClearing(false);
    }
  }

  return (
    <section className="mt-6 scroll-mt-24 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
      <h2 className="flex items-center gap-2 font-[family-name:var(--font-display)] text-lg font-bold">
        <SectionIcon name="people" />
        Personal
      </h2>
      <p className="mt-2 text-sm leading-6 text-neutral-700">
        Elige la dependencia y carga sus empleados, uno a uno o con un archivo.
      </p>
      {dependencias.length > 0 && (
        <button
          type="button"
          onClick={() => setClearOpen(true)}
          disabled={total === 0 || clearing}
          className="mt-4 inline-flex min-h-11 items-center rounded-xl border border-red-300 bg-red-50 px-4 text-sm font-semibold text-red-700 disabled:opacity-50"
        >
          Eliminar todos los contactos
        </button>
      )}
      {loadError && <p className="mt-3 text-sm">{loadError}</p>}
      {!directory && !loadError && <p className="mt-4 text-sm text-neutral-600">Cargando...</p>}
      {directory && dependencias.length === 0 && (
        <div className="mt-4 border border-dashed border-neutral-400 p-4">
          <p className="text-sm text-neutral-700">Primero crea una dependencia. Después podrás subirle el personal.</p>
          <button
            type="button"
            onClick={onCreateDependencia}
            className="mt-3 inline-flex min-h-11 items-center rounded-xl bg-[#6d4dff] px-4 text-sm font-semibold text-white"
          >
            Crear dependencia
          </button>
        </div>
      )}
      {dependencias.length > 0 && (
        <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
          {dependencias.map((item) => {
            const active = selected?.id === item.id;
            const count = item.employees.length;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={active}
                onClick={() => onSelect(item.id)}
                className={`flex min-h-11 items-center justify-between gap-3 rounded-2xl border px-3 py-3 text-left ${
                  active ? "border-[#12141c] bg-[#12141c] text-white" : "border-slate-200 bg-white"
                }`}
              >
                <span className="min-w-0 font-semibold break-words">{item.name}</span>
                <span className={`shrink-0 text-sm ${active ? "text-white/80" : "text-slate-500"}`}>
                  {count === 1 ? "1 empleado" : `${count} empleados`}
                </span>
              </button>
            );
          })}
        </div>
      )}
      {selected && (
        <div className="mt-6">
          <DependenciaCard dependencia={selected} purpose="people" onChange={onChange} />
        </div>
      )}
      {clearOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center"
          onClick={closeClear}
        >
          <form
            role="dialog"
            aria-modal="true"
            aria-labelledby="clear-contacts-title"
            className="w-full max-w-md rounded-3xl bg-white p-5 shadow-xl"
            onClick={(event) => event.stopPropagation()}
            onSubmit={(event) => void clearContacts(event)}
          >
            <h2 id="clear-contacts-title" className="font-[family-name:var(--font-display)] text-xl font-bold">
              Eliminar todos los contactos
            </h2>
            <p className="mt-3 text-sm leading-6 text-neutral-700">
              {total === 1
                ? "Se borra la persona de todas las dependencias: nombres, fotos, notas, calamidades y saludos."
                : `Se borran las ${total} personas de todas las dependencias: nombres, fotos, notas, calamidades y saludos.`}{" "}
              Las dependencias se quedan vacías. No se puede deshacer.
            </p>
            <label className="mt-4 block text-sm">
              <span className="mb-2 block">Escribe eliminar para confirmar.</span>
              <input
                value={confirmText}
                onChange={(event) => setConfirmText(event.target.value)}
                autoFocus
                autoComplete="off"
                spellCheck={false}
                placeholder="eliminar"
                className="w-full rounded-xl border border-slate-200 px-3 py-3 text-base outline-none focus:ring-2 focus:ring-red-400"
              />
            </label>
            {clearError && <p className="mt-3 text-sm text-red-700">{clearError}</p>}
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="submit"
                disabled={!canClear || clearing}
                className="min-h-11 rounded-xl bg-red-600 px-4 text-sm font-semibold text-white disabled:opacity-50"
              >
                {clearing ? "Eliminando..." : "Eliminar contactos"}
              </button>
              <button
                type="button"
                onClick={closeClear}
                disabled={clearing}
                className="min-h-11 rounded-xl border border-slate-200 px-4 text-sm font-semibold disabled:opacity-50"
              >
                Cancelar
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}

function DependenciaCard({
  dependencia,
  purpose,
  onChange,
  onOpenPeople,
}: {
  dependencia: FriendlinkDependencia;
  purpose: "manage" | "people";
  onChange: () => Promise<void>;
  onOpenPeople?: () => void;
}) {
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState(dependencia.name);
  const [draft, setDraft] = useState<EmployeeDraft>(emptyEmployee);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const count = dependencia.employees.length;

  useEffect(() => {
    setName(dependencia.name);
  }, [dependencia.name]);

  async function rename(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    const response = await fetch(`/api/friendlink/dependencias/${dependencia.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    });
    setBusy(false);
    if (!response.ok) {
      setError(await readError(response));
      return;
    }
    setMessage("Nombre actualizado.");
    setRenaming(false);
    await onChange();
  }

  async function removeDependencia() {
    if (!window.confirm(`¿Eliminar ${dependencia.name} y todo su personal?`)) return;
    setBusy(true);
    setError("");
    const response = await fetch(`/api/friendlink/dependencias/${dependencia.id}`, { method: "DELETE" });
    setBusy(false);
    if (!response.ok) {
      setError(await readError(response));
      return;
    }
    await onChange();
  }

  async function addManual(event: FormEvent) {
    event.preventDefault();
    const fullName = `${draft.firstName.trim()} ${draft.lastName.trim()}`.trim();
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const photo = photoFile ? await uploadPhoto(photoFile) : "";
      const response = await fetch(`/api/friendlink/dependencias/${dependencia.id}/employees`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ employee: { ...draft, photo } }),
      });
      if (!response.ok) {
        const text = await readError(response);
        setError(text);
        toast.error(text);
        return;
      }
      setDraft(emptyEmployee);
      setPhotoFile(null);
      setPhotoPreview("");
      const text = `${fullName} quedó guardado en ${dependencia.name}.`;
      setMessage(text);
      toast.success(text);
      await onChange().catch(() => undefined);
    } catch (caught) {
      const text = caught instanceof Error ? caught.message : "No se pudo agregar el empleado.";
      setError(text);
      toast.error(text);
    } finally {
      setBusy(false);
    }
  }

  async function uploadFile(file: File | undefined) {
    if (!file) return;
    if (!/\.(csv|txt)$/i.test(file.name)) {
      const text = "Usa un archivo CSV o TXT.";
      setError(text);
      toast.error(text);
      return;
    }
    setBusy(true);
    setError("");
    setMessage("");
    const csv = await file.text();
    const response = await fetch(`/api/friendlink/dependencias/${dependencia.id}/employees`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ csv }),
    });
    setBusy(false);
    if (!response.ok) {
      const text = await readError(response);
      setError(text);
      toast.error(text);
      return;
    }
    const data = (await response.json()) as { added: number; errors: ImportRowError[] };
    const failed = data.errors.length
      ? ` ${data.errors.length} fila${data.errors.length === 1 ? "" : "s"} no se cargaron: ${data.errors
          .slice(0, 3)
          .map((item) => `fila ${item.row}, ${item.message}`)
          .join(" ")}`
      : "";
    const text = `Se agregaron ${data.added} empleado${data.added === 1 ? "" : "s"}.${failed}`;
    setMessage(text);
    if (data.errors.length) toast.error(text);
    else toast.success(text);
    await onChange();
  }

  function downloadTemplate() {
    const blob = new Blob([friendlinkCsvTemplate()], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "personal-friendlink.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  async function changePhoto(employeeId: string, file: File) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const photo = await uploadPhoto(file);
      const response = await fetch(`/api/friendlink/employees/${employeeId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ photo }),
      });
      if (!response.ok) {
        const text = await readError(response);
        setError(text);
        toast.error(text);
        return;
      }
      const text = "Foto actualizada.";
      setMessage(text);
      toast.success(text);
      await onChange();
    } catch (caught) {
      const text = caught instanceof Error ? caught.message : "No se pudo guardar la foto.";
      setError(text);
      toast.error(text);
    } finally {
      setBusy(false);
    }
  }

  async function removeEmployee(employeeId: string) {
    setBusy(true);
    setError("");
    const response = await fetch(`/api/friendlink/employees/${employeeId}`, { method: "DELETE" });
    setBusy(false);
    if (!response.ok) {
      setError(await readError(response));
      return;
    }
    await onChange();
  }

  if (purpose === "manage") {
    return (
      <article className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#f3f4f8]">
              <SectionIcon name="building" />
            </span>
            <div className="min-w-0">
              <p className="font-[family-name:var(--font-display)] font-bold break-words">{dependencia.name}</p>
              <p className="text-xs text-neutral-600">
                {count === 1 ? "1 empleado" : `${count} empleados`}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setRenaming((current) => !current)}
              className="inline-flex min-h-11 items-center rounded-xl border border-slate-200 px-3 text-sm font-semibold"
            >
              Renombrar
            </button>
            <button
              type="button"
              onClick={onOpenPeople}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#6d4dff] px-3 text-sm font-semibold text-white"
            >
              <SectionIcon name="people" />
              Personal
            </button>
            <button
              type="button"
              onClick={() => void removeDependencia()}
              disabled={busy}
              className="inline-flex min-h-11 items-center px-3 text-xs font-semibold underline underline-offset-4 disabled:opacity-60"
            >
              Eliminar
            </button>
          </div>
        </div>
        {renaming && (
          <form onSubmit={rename} className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
            <label className="block min-w-0 flex-1 text-sm">
              <span className="mb-2 block">Nombre</span>
              <input
                value={name}
                onChange={(event) => setName(event.target.value)}
                required
                maxLength={80}
                className="w-full min-w-0 rounded-xl border border-slate-200 px-3 py-3 text-base outline-none focus:ring-2 focus:ring-[#6d4dff]"
              />
            </label>
            <button
              type="submit"
              disabled={busy}
              className="min-h-11 rounded-xl border border-slate-200 px-4 text-sm font-semibold disabled:opacity-60"
            >
              Guardar nombre
            </button>
          </form>
        )}
        {error && <p className="mt-3 text-sm">{error}</p>}
        {message && <p className="mt-3 text-sm">{message}</p>}
      </article>
    );
  }

  return (
    <div>
          <div className="space-y-3">
            {dependencia.employees.length === 0 && (
              <p className="text-sm text-neutral-700">Esta dependencia todavía no tiene personal.</p>
            )}
            {dependencia.employees.map((employee) => (
              <EmployeeFicha
                key={employee.id}
                employee={employee}
                actions={
                  <>
                    <label className="inline-flex min-h-11 cursor-pointer items-center rounded-xl border border-slate-200 px-3 text-sm font-semibold">
                      {employee.photo ? "Cambiar foto" : "Agregar foto"}
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="sr-only"
                        disabled={busy}
                        onChange={(event) => {
                          const file = event.target.files?.[0];
                          event.target.value = "";
                          if (file) void changePhoto(employee.id, file);
                        }}
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => void removeEmployee(employee.id)}
                      disabled={busy}
                      className="inline-flex min-h-11 items-center px-3 text-xs font-semibold underline underline-offset-4 disabled:opacity-60"
                    >
                      Quitar
                    </button>
                  </>
                }
              />
            ))}
          </div>

          <form onSubmit={addManual} className="mt-6 rounded-3xl border border-slate-200 bg-[#f8f9fc] p-4">
            <h3 className="flex items-center gap-2 font-[family-name:var(--font-display)] text-base font-bold">
              <SectionIcon name="person" />
              Agregar una persona
            </h3>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <Field label="Nombre" value={draft.firstName} onChange={(value) => setDraft({ ...draft, firstName: value })} required />
              <Field label="Apellido" value={draft.lastName} onChange={(value) => setDraft({ ...draft, lastName: value })} required />
              <Field
                label="Fecha en que inició"
                type="date"
                value={draft.startedOn}
                onChange={(value) => setDraft({ ...draft, startedOn: value })}
                required
              />
              <Field
                label="Fecha de cumpleaños"
                type="date"
                value={draft.birthday}
                onChange={(value) => setDraft({ ...draft, birthday: value })}
                required
              />
              <Field
                label="Teléfono (opcional)"
                value={draft.phone}
                onChange={(value) => setDraft({ ...draft, phone: value })}
              />
              <Field
                label="Correo (opcional)"
                type="email"
                value={draft.email}
                onChange={(value) => setDraft({ ...draft, email: value })}
              />
              <Field
                label="Nacionalidad (opcional)"
                value={draft.nationality}
                onChange={(value) => setDraft({ ...draft, nationality: value })}
              />
              <div className="sm:col-span-2">
                <span className="mb-2 block text-sm">Foto (opcional)</span>
                <div className="flex flex-wrap items-center gap-3">
                  <PersonPhoto name={draft.firstName || "?"} photo={photoPreview} />
                  <label className="inline-flex min-h-11 cursor-pointer items-center rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold">
                    Elegir foto
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="sr-only"
                      disabled={busy}
                      onChange={(event) => {
                        const file = event.target.files?.[0];
                        event.target.value = "";
                        if (!file) return;
                        setPhotoFile(file);
                        setPhotoPreview(URL.createObjectURL(file));
                      }}
                    />
                  </label>
                  {photoPreview && (
                    <button
                      type="button"
                      className="min-h-11 text-sm font-semibold underline underline-offset-4"
                      onClick={() => {
                        setPhotoFile(null);
                        setPhotoPreview("");
                      }}
                    >
                      Quitar foto
                    </button>
                  )}
                </div>
              </div>
            </div>
            <button
              type="submit"
              disabled={busy}
              className="mt-4 min-h-11 rounded-xl bg-[#6d4dff] px-4 text-sm font-semibold text-white disabled:opacity-60"
            >
              {busy ? "Guardando..." : "Agregar empleado"}
            </button>
            {error && (
              <p role="alert" className="mt-3 rounded-2xl border border-slate-200 bg-white px-3 py-3 text-sm font-semibold">
                No se guardó. {error}
              </p>
            )}
            {message && !error && (
              <p role="status" className="mt-3 rounded-2xl bg-[#12141c] px-3 py-3 text-sm font-semibold text-white">
                {message}
              </p>
            )}
          </form>

          <div className="mt-4 rounded-3xl border border-slate-200 bg-[#f8f9fc] p-4">
            <h3 className="flex items-center gap-2 font-[family-name:var(--font-display)] text-base font-bold">
              <SectionIcon name="file" />
              Subir un grupo
            </h3>
            <p className="mt-2 text-sm leading-6 text-neutral-700">
              Archivo CSV o TXT. La primera fila lleva nombre, apellido, fecha_inicio y
              fecha_cumpleanos. Teléfono, correo y nacionalidad pueden ir vacíos. La foto no va en
              el archivo: se agrega después en cada persona. Las fechas pueden ir como 2024-03-01 o
              01/03/2024.
            </p>
            <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
              <button
                type="button"
                onClick={downloadTemplate}
                className="min-h-11 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold"
              >
                Descargar plantilla
              </button>
              <label className="inline-flex min-h-11 cursor-pointer items-center rounded-xl bg-[#6d4dff] px-4 text-sm font-semibold text-white">
                Elegir archivo
                <input
                  type="file"
                  accept=".csv,.txt,text/csv,text/plain"
                  className="sr-only"
                  disabled={busy}
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    event.target.value = "";
                    void uploadFile(file);
                  }}
                />
              </label>
            </div>
          </div>

          {(error || message) && (
            <p role="status" className="mt-4 rounded-2xl border border-slate-200 bg-white px-3 py-3 text-sm font-semibold">
              {error ? `No se guardó. ${error}` : message}
            </p>
          )}
    </div>
  );
}

function SectionIcon({ name }: { name: "lock" | "building" | "people" | "person" | "file" }) {
  const className = "h-5 w-5";
  if (name === "lock") {
    return (
      <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
        <rect x="5" y="11" width="14" height="9" stroke="currentColor" strokeWidth="1.8" />
        <path d="M8 11V8a4 4 0 018 0v3" stroke="currentColor" strokeWidth="1.8" />
      </svg>
    );
  }
  if (name === "building") {
    return (
      <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
        <path d="M4 20V7l8-3 8 3v13" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
        <path d="M9 20v-5h6v5" stroke="currentColor" strokeWidth="1.8" />
        <path d="M9 9h.01M12 9h.01M15 9h.01M9 13h.01M12 13h.01M15 13h.01" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    );
  }
  if (name === "person") {
    return (
      <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
        <circle cx="12" cy="8" r="3" stroke="currentColor" strokeWidth="1.8" />
        <path d="M6 19a6 6 0 0112 0" stroke="currentColor" strokeWidth="1.8" />
      </svg>
    );
  }
  if (name === "file") {
    return (
      <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
        <path d="M7 3h7l5 5v13H7V3z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
        <path d="M14 3v5h5M9 13h6M9 17h6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <circle cx="9" cy="8" r="3" stroke="currentColor" strokeWidth="1.8" />
      <path d="M3.5 19a5.5 5.5 0 0111 0" stroke="currentColor" strokeWidth="1.8" />
      <circle cx="17" cy="9" r="2.2" stroke="currentColor" strokeWidth="1.8" />
      <path d="M16.2 14.2a4.5 4.5 0 014.3 3.3" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function Field({
  label,
  value,
  onChange,
  type = "text",
  required = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  required?: boolean;
}) {
  return (
    <label className="block min-w-0 text-sm">
      <span className="mb-2 block">{label}</span>
      <input
        type={type}
        value={value}
        required={required}
        onChange={(event) => onChange(event.target.value)}
        className="w-full min-w-0 max-w-full rounded-xl border border-slate-200 px-3 py-3 text-base outline-none focus:ring-2 focus:ring-[#6d4dff]"
      />
    </label>
  );
}
