"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AdminFooter } from "@/components/admin/AdminFooter";
import { AdminLanguageSwitcher } from "@/components/admin/AdminLanguageSwitcher";
import { useAdminLanguage } from "@/lib/i18n/AdminLanguageContext";
import { UnsavedChangesReminder } from "@/components/admin/UnsavedChangesReminder";
import { UnsavedLeaveDialog } from "@/components/admin/UnsavedLeaveDialog";
import { useUnsavedChanges } from "@/components/admin/useUnsavedChanges";
import { useToast } from "@/components/admin/AdminToast";
import {
  WorkshopsAssistant,
  type WorkshopAssistantDraft,
} from "@/components/admin/WorkshopsAssistant";
import {
  WorkshopSurveyButtons,
  WorkshopSurveyEditor,
} from "@/components/admin/WorkshopSurveyPanel";
import type { WorkshopSurvey } from "@/lib/surveys/types";
import type { Dictionary, Locale, SiteContent } from "@/lib/i18n/dictionaries";
import { createWorkshopId } from "@/lib/media/youtube";
import { workshopCoachesLabel } from "@/lib/content/workshop-coaches";
import { AutoGrowTextarea } from "@/components/admin/AutoGrowTextarea";
import { AdminPageHeader } from "@/components/admin/AdminPageHeader";

const FLOWER_LABELS: Record<Locale, string[]> = {
  es: ["Flor del Amor", "Flor de la Fe", "Flor de la Esperanza"],
  en: ["Flower of Love", "Flower of Faith", "Flower of Hope"],
};

const LEVEL_OPTIONS = [
  { value: 1 as const, label: "Nivel 1 · Básico" },
  { value: 2 as const, label: "Nivel 2 · Intermedio" },
  { value: 3 as const, label: "Nivel 3 · Avanzado" },
];

function Field({
  label,
  value,
  onChange,
  multiline = false,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  multiline?: boolean;
  placeholder?: string;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="text-xs font-semibold tracking-wide text-[color:var(--muted)] uppercase">
        {label}
      </span>
      {multiline ? (
        <textarea
          value={value}
          onChange={(e) => onChange(e.target.value)}
          rows={3}
          placeholder={placeholder}
          className="w-full border border-[color:var(--line)] bg-white px-3 py-2 text-sm outline-none focus:border-[color:var(--accent)]"
        />
      ) : (
        <input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="w-full border border-[color:var(--line)] bg-white px-3 py-2 text-sm outline-none focus:border-[color:var(--accent)]"
        />
      )}
    </label>
  );
}

function updateBothLocales(
  content: SiteContent,
  updater: (dict: Dictionary, locale: Locale) => void,
): SiteContent {
  const next = structuredClone(content);
  updater(next.en, "en");
  updater(next.es, "es");
  return next;
}

function updateOneLocale(
  content: SiteContent,
  locale: Locale,
  updater: (dict: Dictionary) => void,
): SiteContent {
  const next = structuredClone(content);
  updater(next[locale]);
  return next;
}

function findWorkshop(dict: Dictionary, catIndex: number, workshopId: string) {
  return dict.workshops.categories[catIndex]?.workshops.find((item) => item.id === workshopId);
}

function workshopToAssistantDraft(
  content: SiteContent,
  catIndex: number,
  workshopId: string,
): WorkshopAssistantDraft | null {
  const esWorkshop = findWorkshop(content.es, catIndex, workshopId);
  const enWorkshop = findWorkshop(content.en, catIndex, workshopId);
  if (!esWorkshop || !enWorkshop) return null;

  return {
    flowerIndex: catIndex,
    titleEs: esWorkshop.title,
    titleEn: enWorkshop.title,
    textEs: esWorkshop.text,
    textEn: enWorkshop.text,
    duration: esWorkshop.duration || "",
    level: esWorkshop.level || 1,
    coaches: [...(esWorkshop.coaches || [])],
    materials: (esWorkshop.materials || []).map((item) => item.title),
    studyContent: (esWorkshop.studyContent || []).map((item) => ({
      title: item.title,
      url: item.url,
    })),
    steps: (esWorkshop.steps || []).map((item) => ({
      title: item.title,
      simbologia: item.simbologia || "",
    })),
    surveyQuestions: [],
  };
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function levelLabel(level: number) {
  return LEVEL_OPTIONS.find((item) => item.value === level)?.label || `Nivel ${level}`;
}

function exportWorkshopDocument({
  flowerName,
  flowerSubtitle,
  workshop,
}: {
  flowerName: string;
  flowerSubtitle: string;
  workshop: Dictionary["workshops"]["categories"][number]["workshops"][number];
}) {
  const materials = workshop.materials || [];
  const studyContent = workshop.studyContent || [];
  const steps = workshop.steps || [];
  const materialsHtml = materials.length
    ? `<ul>${materials.map((item) => `<li>${escapeHtml(item.title)}</li>`).join("")}</ul>`
    : "<p>Sin materiales registrados.</p>";
  const studyHtml = studyContent.length
    ? `<ul>${studyContent
        .map(
          (item) =>
            `<li><strong>${escapeHtml(item.title)}</strong> — <a href="${escapeHtml(
              item.url,
            )}">${escapeHtml(item.url)}</a></li>`,
        )
        .join("")}</ul>`
    : "<p>Sin contenido de estudio registrado.</p>";
  const stepsHtml = steps.length
    ? `<ol>${steps
        .map((step, index) => {
          const simbologia = (step.simbologia || "").trim();
          return `<li>
            <strong>Paso ${index + 1}.</strong> ${escapeHtml(step.title)}${
              step.done ? " <em>(completado)</em>" : ""
            }
            ${
              simbologia
                ? `<div class="simbologia"><span>Simbología:</span> ${escapeHtml(
                    simbologia,
                  ).replace(/\n/g, "<br/>")}</div>`
                : ""
            }
          </li>`;
        })
        .join("")}</ol>`
    : "<p>Sin pasos registrados.</p>";

  const body = `
    <header>
      <p class="brand">Inspiralab</p>
      <h1>${escapeHtml(workshop.title || "Taller")}</h1>
      <p class="meta">${escapeHtml(flowerName)} · ${escapeHtml(flowerSubtitle)}</p>
    </header>
    <section>
      <h2>Ficha del taller</h2>
      <table>
        <tr><th>Duración</th><td>${escapeHtml(workshop.duration || "—")}</td></tr>
        <tr><th>Nivel</th><td>${escapeHtml(levelLabel(workshop.level || 1))}</td></tr>
        <tr><th>Coaches</th><td>${escapeHtml(workshopCoachesLabel(workshop, ", ") || "—")}</td></tr>
      </table>
    </section>
    <section>
      <h2>Descripción</h2>
      <p>${escapeHtml(workshop.text || "Sin descripción.").replace(/\n/g, "<br/>")}</p>
    </section>
    <section>
      <h2>Materiales</h2>
      ${materialsHtml}
    </section>
    <section>
      <h2>Contenido de estudio</h2>
      ${studyHtml}
    </section>
    <section>
      <h2>Paso a paso</h2>
      ${stepsHtml}
    </section>
    ${
      workshop.youtubeUrl
        ? `<section><h2>Video</h2><p>${escapeHtml(workshop.youtubeUrl)}</p></section>`
        : ""
    }
  `;

  const html = `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(workshop.title || "Taller")} · Inspiralab</title>
  <style>
    body { font-family: Georgia, "Times New Roman", serif; color: #1a1a1a; max-width: 720px; margin: 0 auto; padding: 32px 24px; line-height: 1.5; }
    .brand { color: #e00d45; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; font-size: 12px; margin: 0; }
    h1 { font-size: 28px; margin: 8px 0 4px; }
    .meta { color: #666; margin: 0 0 24px; }
    h2 { font-size: 16px; margin: 28px 0 10px; border-bottom: 1px solid #ddd; padding-bottom: 6px; }
    table { width: 100%; border-collapse: collapse; }
    th, td { text-align: left; padding: 8px 0; border-bottom: 1px solid #eee; vertical-align: top; }
    th { width: 140px; color: #666; font-weight: 600; }
    ul, ol { padding-left: 1.25rem; margin: 0; }
    li { margin: 10px 0; }
    .simbologia { margin-top: 4px; color: #555; font-size: 0.95em; }
    .simbologia span { font-weight: 600; color: #333; }
    @media print { body { padding: 0; } @page { margin: 14mm; } }
  </style>
</head>
<body>${body}</body>
</html>`;

  const blob = new Blob([html], { type: "text/html" });
  const url = URL.createObjectURL(blob);
  const win = window.open(url, "_blank");
  if (!win) {
    URL.revokeObjectURL(url);
    alert("Permite ventanas emergentes para exportar el documento");
    return;
  }
  win.addEventListener("load", () => {
    try {
      win.focus();
      win.print();
    } catch {
      // impresión manual
    }
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  });
}

export function WorkshopsBoard() {
  const router = useRouter();
  const toast = useToast();
  const { t, locale } = useAdminLanguage();
  const [content, setContent] = useState<SiteContent | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());
  const [stepDrafts, setStepDrafts] = useState<Record<string, string>>({});
  const [materialDrafts, setMaterialDrafts] = useState<Record<string, string>>({});
  const [coachDrafts, setCoachDrafts] = useState<Record<string, string>>({});
  const [studyDrafts, setStudyDrafts] = useState<
    Record<string, { title: string; url: string }>
  >({});
  const [activeFlower, setActiveFlower] = useState(0);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [assistantMode, setAssistantMode] = useState<"create" | "edit">("create");
  const [assistantInitialDraft, setAssistantInitialDraft] =
    useState<WorkshopAssistantDraft | null>(null);
  const [assistantEditing, setAssistantEditing] = useState<{
    workshopId: string;
    catIndex: number;
  } | null>(null);
  const [leaveTarget, setLeaveTarget] = useState<string | null>(null);
  const [leaveLogout, setLeaveLogout] = useState(false);
  const [surveys, setSurveys] = useState<Record<string, WorkshopSurvey>>({});
  const [editingSurveyId, setEditingSurveyId] = useState<string | null>(null);
  const [surveyBusyId, setSurveyBusyId] = useState<string | null>(null);
  const [highlightWorkshopId, setHighlightWorkshopId] = useState<string | null>(null);
  const { isDirty, markSaved } = useUnsavedChanges(content);
  const leaveDialogOpen = leaveTarget !== null || leaveLogout;

  useEffect(() => {
    void fetch("/api/content", { cache: "no-store" })
      .then((res) => res.json())
      .then((data: SiteContent) => setContent(data))
      .catch(() => {});
  }, []);

  useEffect(() => {
    void fetch("/api/surveys", { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) return null;
        return (await res.json()) as { surveys?: WorkshopSurvey[] };
      })
      .then((data) => {
        if (!data?.surveys) return;
        const next: Record<string, WorkshopSurvey> = {};
        for (const survey of data.surveys) next[survey.workshopId] = survey;
        setSurveys(next);
      })
      .catch(() => {});
  }, []);

  async function save(): Promise<boolean> {
    if (!content) return false;
    setSaving(true);
    const res = await fetch("/api/content", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(content),
    });
    setSaving(false);
    if (res.ok) {
      markSaved();
      toast.success(t.workshops.saved);
      return true;
    }
    toast.error(t.common.errorSave);
    return false;
  }

  async function doLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  function requestNavigate(href: string) {
    if (!isDirty) {
      router.push(href);
      return;
    }
    setLeaveLogout(false);
    setLeaveTarget(href);
  }

  function requestLogout() {
    if (!isDirty) {
      void doLogout();
      return;
    }
    setLeaveTarget(null);
    setLeaveLogout(true);
  }

  function closeLeaveDialog() {
    setLeaveTarget(null);
    setLeaveLogout(false);
  }

  async function handleSaveAndLeave() {
    const ok = await save();
    if (!ok) return;
    const href = leaveTarget;
    const shouldLogout = leaveLogout;
    closeLeaveDialog();
    if (shouldLogout) {
      await doLogout();
      return;
    }
    if (href) router.push(href);
  }

  function handleLeaveWithoutSaving() {
    const href = leaveTarget;
    const shouldLogout = leaveLogout;
    closeLeaveDialog();
    if (shouldLogout) {
      void doLogout();
      return;
    }
    if (href) router.push(href);
  }

  useEffect(() => {
    if (!highlightWorkshopId) return;
    const timer = window.setTimeout(() => {
      const node = document.getElementById(`workshop-${highlightWorkshopId}`);
      node?.scrollIntoView({ behavior: "smooth", block: "center" });
      const field = node?.querySelector("textarea");
      if (field instanceof HTMLTextAreaElement) field.focus();
    }, 60);
    return () => window.clearTimeout(timer);
  }, [highlightWorkshopId]);

  function toggleExpanded(id: string) {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function expandWorkshop(id: string) {
    setExpandedIds((prev) => new Set(prev).add(id));
  }

  function openCreateAssistant() {
    setAssistantMode("create");
    setAssistantEditing(null);
    setAssistantInitialDraft(null);
    setAssistantOpen(true);
  }

  function openAssistantEdit(catIndex: number, workshopId: string) {
    if (!content) return;
    const draft = workshopToAssistantDraft(content, catIndex, workshopId);
    if (!draft) return;
    setAssistantMode("edit");
    setAssistantEditing({ workshopId, catIndex });
    setAssistantInitialDraft(draft);
    setAssistantOpen(true);
  }

  function closeAssistant() {
    setAssistantOpen(false);
    setAssistantMode("create");
    setAssistantEditing(null);
    setAssistantInitialDraft(null);
  }

  async function uploadImage(catIndex: number, workshopId: string, file: File) {
    const key = `${catIndex}-${workshopId}`;
    setUploadingKey(key);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/upload", { method: "POST", body: form });
      if (!res.ok) {
        toast.error("Error al subir la imagen");
        return;
      }
      const data = (await res.json()) as { url: string };
      setContent((prev) =>
        prev
          ? updateBothLocales(prev, (dict) => {
              const workshop = findWorkshop(dict, catIndex, workshopId);
              if (workshop) workshop.image = data.url;
            })
          : prev,
      );
      toast.success(t.workshops.imageUpdated);
    } finally {
      setUploadingKey(null);
    }
  }

  async function ensureSurvey(workshopId: string, title: string) {
    setSurveyBusyId(workshopId);
    const res = await fetch("/api/surveys", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ workshopId, title }),
    });
    const data = (await res.json().catch(() => null)) as {
      survey?: WorkshopSurvey;
      error?: string;
    } | null;
    setSurveyBusyId(null);
    if (!res.ok || !data?.survey) {
      toast.error(data?.error || t.common.errorSave);
      return null;
    }
    setSurveys((prev) => ({ ...prev, [workshopId]: data.survey as WorkshopSurvey }));
    setEditingSurveyId(workshopId);
    setExpandedIds((prev) => new Set(prev).add(workshopId));
    return data.survey;
  }

  async function removeSurvey(workshopId: string) {
    if (!window.confirm(t.workshops.surveyDeleteConfirm)) return;
    setSurveyBusyId(workshopId);
    const res = await fetch(`/api/surveys/${encodeURIComponent(workshopId)}`, {
      method: "DELETE",
    });
    setSurveyBusyId(null);
    if (!res.ok) {
      const data = (await res.json().catch(() => null)) as { error?: string } | null;
      toast.error(data?.error || t.common.errorSave);
      return;
    }
    setSurveys((prev) => {
      const next = { ...prev };
      delete next[workshopId];
      return next;
    });
    setEditingSurveyId((current) => (current === workshopId ? null : current));
    toast.success(t.workshops.surveyDeleted);
  }

  function addWorkshop(catIndex: number) {
    const id = createWorkshopId();
    const title = locale === "es" ? "Nuevo taller" : "New workshop";
    setContent((prev) =>
      prev
        ? updateBothLocales(prev, (dict, lang) => {
            dict.workshops.categories[catIndex]?.workshops.unshift({
              id,
              title: lang === "es" ? "Nuevo taller" : "New workshop",
              text: "",
              image: "",
              youtubeUrl: "",
              duration: "",
              level: 1,
              coaches: [],
              materials: [],
              studyContent: [],
              steps: [],
            });
          })
        : prev,
    );
    setExpandedIds(new Set([id]));
    setHighlightWorkshopId(id);
    void ensureSurvey(id, title).then((survey) => {
      if (survey) toast.success(t.workshops.surveyCreated);
    });
  }

  function handleAssistantCreate(draft: WorkshopAssistantDraft) {
    const id = createWorkshopId();
    const flowerIndex = Math.min(
      Math.max(0, draft.flowerIndex),
      FLOWER_LABELS.es.length - 1,
    );
    setContent((prev) => {
      if (!prev) return prev;
      return updateBothLocales(prev, (dict, lang) => {
        const category = dict.workshops.categories[flowerIndex];
        if (!category) return;
        category.workshops.unshift({
          id,
          title: lang === "es" ? draft.titleEs : draft.titleEn,
          text: lang === "es" ? draft.textEs : draft.textEn,
          image: "",
          youtubeUrl: "",
          duration: draft.duration,
          level: draft.level,
          coaches: draft.coaches,
          materials: draft.materials.map((title) => ({
            id: createWorkshopId(),
            title,
          })),
          studyContent: draft.studyContent.map((item) => ({
            id: createWorkshopId(),
            title: item.title,
            url: item.url,
          })),
          steps: draft.steps.map((step) => ({
            id: createWorkshopId(),
            title: step.title,
            done: false,
            simbologia: step.simbologia,
          })),
        });
      });
    });
    setActiveFlower(flowerIndex);
    setExpandedIds(new Set([id]));
    setHighlightWorkshopId(id);
    closeAssistant();
    toast.success(t.workshops.created);
    const questions = draft.surveyQuestions
      .map((question, index) => ({
        id: `q-${Date.now().toString(36)}-${index}-${Math.random().toString(36).slice(2, 6)}`,
        kind: question.kind,
        prompt: question.prompt.trim(),
        options:
          question.kind === "multiple"
            ? question.options.map((option) => option.trim()).filter(Boolean)
            : [],
      }))
      .filter(
        (question) =>
          question.prompt && (question.kind !== "multiple" || question.options.length >= 2),
      );
    if (questions.length) {
      void ensureSurvey(id, draft.titleEs).then(async (survey) => {
        if (!survey) return;
        const res = await fetch(`/api/surveys/${encodeURIComponent(id)}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ title: draft.titleEs, questions }),
        });
        const saved = (await res.json().catch(() => null)) as {
          survey?: WorkshopSurvey;
          error?: string;
        } | null;
        if (!res.ok || !saved?.survey) {
          toast.error(saved?.error || t.common.errorSave);
          return;
        }
        setSurveys((prev) => ({ ...prev, [id]: saved.survey as WorkshopSurvey }));
        toast.success(t.workshops.surveySaved);
      });
    }
    return true;
  }

  function handleAssistantUpdate(workshopId: string, draft: WorkshopAssistantDraft) {
    const origin = assistantEditing;
    if (!origin || origin.workshopId !== workshopId) return false;

    const originalCatIndex = origin.catIndex;
    const targetCatIndex = Math.min(
      Math.max(0, draft.flowerIndex),
      FLOWER_LABELS.es.length - 1,
    );

    setContent((prev) => {
      if (!prev) return prev;
      const next = structuredClone(prev) as SiteContent;

      (["en", "es"] as const).forEach((lang) => {
        const dict = next[lang];
        let workshop = findWorkshop(dict, originalCatIndex, workshopId);
        if (!workshop) return;

        const preserved = {
          image: workshop.image,
          youtubeUrl: workshop.youtubeUrl,
          materials: workshop.materials || [],
          studyContent: workshop.studyContent || [],
          steps: workshop.steps || [],
        };

        if (targetCatIndex !== originalCatIndex) {
          dict.workshops.categories[originalCatIndex].workshops =
            dict.workshops.categories[originalCatIndex].workshops.filter(
              (item) => item.id !== workshopId,
            );
          workshop = structuredClone(workshop);
          dict.workshops.categories[targetCatIndex]?.workshops.push(workshop);
        }

        workshop.title = lang === "es" ? draft.titleEs : draft.titleEn;
        workshop.text = lang === "es" ? draft.textEs : draft.textEn;
        workshop.duration = draft.duration;
        workshop.level = draft.level;
        workshop.coaches = [...draft.coaches];
        workshop.image = preserved.image;
        workshop.youtubeUrl = preserved.youtubeUrl;
        workshop.materials = draft.materials.map((title, index) => ({
          id: preserved.materials[index]?.id || createWorkshopId(),
          title,
        }));
        workshop.studyContent = draft.studyContent.map((item, index) => ({
          id: preserved.studyContent[index]?.id || createWorkshopId(),
          title: item.title,
          url: item.url,
        }));
        workshop.steps = draft.steps.map((step, index) => ({
          id: preserved.steps[index]?.id || createWorkshopId(),
          title: step.title,
          simbologia: step.simbologia,
          done: preserved.steps[index]?.done ?? false,
        }));
      });

      return next;
    });

    setActiveFlower(targetCatIndex);
    setExpandedIds((prev) => new Set(prev).add(workshopId));
    closeAssistant();
    toast.success(t.workshops.updated);
    return true;
  }

  function removeWorkshop(catIndex: number, workshopId: string) {
    if (!window.confirm(t.workshops.deleteConfirm)) return;
    setContent((prev) =>
      prev
        ? updateBothLocales(prev, (dict) => {
            const category = dict.workshops.categories[catIndex];
            if (!category) return;
            category.workshops = category.workshops.filter((item) => item.id !== workshopId);
          })
        : prev,
    );
    if (surveys[workshopId]) {
      void fetch(`/api/surveys/${encodeURIComponent(workshopId)}`, { method: "DELETE" });
      setSurveys((prev) => {
        const next = { ...prev };
        delete next[workshopId];
        return next;
      });
    }
  }

  function patchShared(
    catIndex: number,
    workshopId: string,
    patch: Partial<{
      duration: string;
      level: 1 | 2 | 3;
      coaches: string[];
      youtubeUrl: string;
      image: string;
    }>,
  ) {
    setContent((prev) =>
      prev
        ? updateBothLocales(prev, (dict) => {
            const workshop = findWorkshop(dict, catIndex, workshopId);
            if (!workshop) return;
            Object.assign(workshop, patch);
          })
        : prev,
    );
  }

  function addStep(catIndex: number, workshopId: string) {
    const title = (stepDrafts[workshopId] || "").trim();
    if (!title) return;
    const id = createWorkshopId();
    setContent((prev) =>
      prev
        ? updateBothLocales(prev, (dict) => {
            const workshop = findWorkshop(dict, catIndex, workshopId);
            if (!workshop) return;
            if (!Array.isArray(workshop.steps)) workshop.steps = [];
            workshop.steps.push({ id, title, done: false, simbologia: "" });
          })
        : prev,
    );
    setStepDrafts((prev) => ({ ...prev, [workshopId]: "" }));
  }

  function toggleStep(catIndex: number, workshopId: string, stepId: string) {
    setContent((prev) =>
      prev
        ? updateBothLocales(prev, (dict) => {
            const step = findWorkshop(dict, catIndex, workshopId)?.steps.find(
              (item) => item.id === stepId,
            );
            if (step) step.done = !step.done;
          })
        : prev,
    );
  }

  function updateStepTitle(
    catIndex: number,
    workshopId: string,
    stepId: string,
    title: string,
  ) {
    setContent((prev) =>
      prev
        ? updateBothLocales(prev, (dict) => {
            const step = findWorkshop(dict, catIndex, workshopId)?.steps.find(
              (item) => item.id === stepId,
            );
            if (step) step.title = title;
          })
        : prev,
    );
  }

  function updateStepSimbologia(
    catIndex: number,
    workshopId: string,
    stepId: string,
    simbologia: string,
  ) {
    setContent((prev) =>
      prev
        ? updateBothLocales(prev, (dict) => {
            const step = findWorkshop(dict, catIndex, workshopId)?.steps.find(
              (item) => item.id === stepId,
            );
            if (step) step.simbologia = simbologia;
          })
        : prev,
    );
  }

  function removeStep(catIndex: number, workshopId: string, stepId: string) {
    setContent((prev) =>
      prev
        ? updateBothLocales(prev, (dict) => {
            const workshop = findWorkshop(dict, catIndex, workshopId);
            if (!workshop) return;
            workshop.steps = workshop.steps.filter((item) => item.id !== stepId);
          })
        : prev,
    );
  }

  function addCoach(catIndex: number, workshopId: string) {
    const name = (coachDrafts[workshopId] || "").trim();
    if (!name) return;
    setContent((prev) =>
      prev
        ? updateBothLocales(prev, (dict) => {
            const workshop = findWorkshop(dict, catIndex, workshopId);
            if (!workshop) return;
            if (!Array.isArray(workshop.coaches)) workshop.coaches = [];
            workshop.coaches.push(name);
          })
        : prev,
    );
    setCoachDrafts((prev) => ({ ...prev, [workshopId]: "" }));
  }

  function updateCoachName(
    catIndex: number,
    workshopId: string,
    coachIndex: number,
    name: string,
  ) {
    setContent((prev) =>
      prev
        ? updateBothLocales(prev, (dict) => {
            const workshop = findWorkshop(dict, catIndex, workshopId);
            if (!workshop?.coaches[coachIndex]) return;
            workshop.coaches[coachIndex] = name;
          })
        : prev,
    );
  }

  function removeCoach(catIndex: number, workshopId: string, coachIndex: number) {
    setContent((prev) =>
      prev
        ? updateBothLocales(prev, (dict) => {
            const workshop = findWorkshop(dict, catIndex, workshopId);
            if (!workshop) return;
            workshop.coaches = workshop.coaches.filter((_, index) => index !== coachIndex);
          })
        : prev,
    );
  }

  function addMaterial(catIndex: number, workshopId: string) {
    const title = (materialDrafts[workshopId] || "").trim();
    if (!title) return;
    const id = createWorkshopId();
    setContent((prev) =>
      prev
        ? updateBothLocales(prev, (dict) => {
            const workshop = findWorkshop(dict, catIndex, workshopId);
            if (!workshop) return;
            if (!Array.isArray(workshop.materials)) workshop.materials = [];
            workshop.materials.push({ id, title });
          })
        : prev,
    );
    setMaterialDrafts((prev) => ({ ...prev, [workshopId]: "" }));
  }

  function updateMaterialTitle(
    catIndex: number,
    workshopId: string,
    materialId: string,
    title: string,
  ) {
    setContent((prev) =>
      prev
        ? updateBothLocales(prev, (dict) => {
            const material = findWorkshop(dict, catIndex, workshopId)?.materials.find(
              (item) => item.id === materialId,
            );
            if (material) material.title = title;
          })
        : prev,
    );
  }

  function removeMaterial(catIndex: number, workshopId: string, materialId: string) {
    setContent((prev) =>
      prev
        ? updateBothLocales(prev, (dict) => {
            const workshop = findWorkshop(dict, catIndex, workshopId);
            if (!workshop) return;
            workshop.materials = workshop.materials.filter((item) => item.id !== materialId);
          })
        : prev,
    );
  }

  function addStudyContent(catIndex: number, workshopId: string) {
    const draft = studyDrafts[workshopId] || { title: "", url: "" };
    const title = draft.title.trim();
    const url = draft.url.trim();
    if (!title || !url) return;
    const id = createWorkshopId();
    setContent((prev) =>
      prev
        ? updateBothLocales(prev, (dict) => {
            const workshop = findWorkshop(dict, catIndex, workshopId);
            if (!workshop) return;
            if (!Array.isArray(workshop.studyContent)) workshop.studyContent = [];
            workshop.studyContent.push({ id, title, url });
          })
        : prev,
    );
    setStudyDrafts((prev) => ({ ...prev, [workshopId]: { title: "", url: "" } }));
  }

  function updateStudyContentItem(
    catIndex: number,
    workshopId: string,
    itemId: string,
    patch: Partial<{ title: string; url: string }>,
  ) {
    setContent((prev) =>
      prev
        ? updateBothLocales(prev, (dict) => {
            const item = findWorkshop(dict, catIndex, workshopId)?.studyContent.find(
              (entry) => entry.id === itemId,
            );
            if (item) Object.assign(item, patch);
          })
        : prev,
    );
  }

  function removeStudyContent(catIndex: number, workshopId: string, itemId: string) {
    setContent((prev) =>
      prev
        ? updateBothLocales(prev, (dict) => {
            const workshop = findWorkshop(dict, catIndex, workshopId);
            if (!workshop) return;
            workshop.studyContent = workshop.studyContent.filter((item) => item.id !== itemId);
          })
        : prev,
    );
  }

  if (!content) {
    return (
      <div className="p-10 text-sm text-[color:var(--muted)]">{t.workshops.loading}</div>
    );
  }

  const site = content[locale];
  const category = site.workshops.categories[activeFlower];
  const levelOptions = [
    { value: 1 as const, label: `${t.workshops.level1} · ${t.workshops.basic}` },
    { value: 2 as const, label: `${t.workshops.level2} · ${t.workshops.intermediate}` },
    { value: 3 as const, label: `${t.workshops.level3} · ${t.workshops.advanced}` },
  ];

  return (
    <div className="flex min-h-[100svh] min-w-0 flex-col bg-[color:var(--mist)]">
      <AdminPageHeader
        maxWidth="max-w-5xl"
        title={t.workshops.pageTitle}
        subtitle={t.workshops.pageSubtitle}
        pinned={
          <button
            type="button"
            onClick={() => void save()}
            disabled={saving}
            className={`bg-[color:var(--accent)] px-3 py-2 text-xs font-semibold text-white disabled:opacity-50 ${
              isDirty ? "ring-2 ring-[#f59e0b] ring-offset-2" : ""
            }`}
          >
            {saving ? t.common.saving : t.common.save}
          </button>
        }
        actions={
          <>
            <AdminLanguageSwitcher />
            <button
              type="button"
              onClick={() => requestNavigate("/")}
              className="border border-[color:var(--line)] px-3 py-2 text-xs font-semibold"
            >
              {t.common.viewSite}
            </button>
            <button
              type="button"
              onClick={() => requestNavigate("/admin")}
              className="border border-[color:var(--line)] px-3 py-2 text-xs font-semibold"
            >
              {t.common.panel}
            </button>
            <button
              type="button"
              onClick={() => void save()}
              disabled={saving}
              className={`bg-[color:var(--accent)] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50 ${
                isDirty ? "ring-2 ring-[#f59e0b] ring-offset-2" : ""
              }`}
            >
              {saving ? t.common.saving : isDirty ? t.common.saveChanges : t.common.save}
            </button>
            <button
              type="button"
              onClick={requestLogout}
              className="border border-[color:var(--line)] px-3 py-2 text-xs font-semibold"
            >
              {t.common.logout}
            </button>
          </>
        }
        below={
          <>
        {(category?.workshops || [])
          .filter((item) => expandedIds.has(item.id))
          .map((item) => (
            <div
              key={item.id}
              className="border-t border-[color:var(--accent)] bg-[#fff1f4]"
            >
              <div className="mx-auto flex max-w-5xl flex-col gap-3 px-4 py-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between md:px-8">
                <p className="min-w-0 break-words text-sm font-bold text-[color:var(--ink)] [overflow-wrap:anywhere]">
                  {item.title || t.workshops.surveyTitle}
                  <span className="ml-2 font-semibold text-[color:var(--accent)]">
                    {t.workshops.surveyTitle}
                  </span>
                </p>
                {surveys[item.id] ? (
                  <button
                    type="button"
                    onClick={() => {
                      setExpandedIds((prev) => new Set(prev).add(item.id));
                      setEditingSurveyId(item.id);
                      document.getElementById(`survey-${item.id}`)?.scrollIntoView({
                        behavior: "smooth",
                        block: "center",
                      });
                    }}
                    className="bg-[color:var(--accent)] px-4 py-2 text-xs font-semibold text-white"
                  >
                    {t.workshops.surveyEdit}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={surveyBusyId === item.id}
                    onClick={() => {
                      void ensureSurvey(item.id, item.title).then((survey) => {
                        if (survey) toast.success(t.workshops.surveyCreated);
                      });
                    }}
                    className="bg-[color:var(--accent)] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
                  >
                    {t.workshops.surveyCreate}
                  </button>
                )}
              </div>
            </div>
          ))}
        <UnsavedChangesReminder
          visible={isDirty}
          saving={saving}
          onSave={() => void save()}
        />
          </>
        }
      />

      <UnsavedLeaveDialog
        open={leaveDialogOpen}
        saving={saving}
        onSaveAndLeave={() => void handleSaveAndLeave()}
        onLeaveWithoutSaving={handleLeaveWithoutSaving}
        onCancel={closeLeaveDialog}
      />

      <main className="mx-auto w-full min-w-0 max-w-5xl flex-1 space-y-6 overflow-x-hidden px-4 py-6 pb-16 md:px-8 md:py-8">
        <details className="min-w-0 border border-[color:var(--line)] bg-white p-4 md:p-6">
          <summary className="cursor-pointer break-words font-[family-name:var(--font-display)] text-lg font-bold text-[color:var(--ink)]">
            {t.workshops.publicSection}
          </summary>
          <p className="mt-1 text-sm text-[color:var(--muted)]">
            Textos del encabezado de la sección Talleres en la home.
          </p>
          <div className="mt-5 grid gap-4">
            <Field
              label={t.workshops.eyebrow}
              value={site.workshops.eyebrow}
              onChange={(value) =>
                setContent((prev) =>
                  prev
                    ? updateOneLocale(prev, locale, (dict) => {
                        dict.workshops.eyebrow = value;
                      })
                    : prev,
                )
              }
            />
            <Field
              label={t.workshops.title}
              value={site.workshops.title}
              multiline
              onChange={(value) =>
                setContent((prev) =>
                  prev
                    ? updateOneLocale(prev, locale, (dict) => {
                        dict.workshops.title = value;
                      })
                    : prev,
                )
              }
            />
            <Field
              label={t.workshops.description}
              value={site.workshops.body}
              multiline
              onChange={(value) =>
                setContent((prev) =>
                  prev
                    ? updateOneLocale(prev, locale, (dict) => {
                        dict.workshops.body = value;
                      })
                    : prev,
                )
              }
            />
          </div>
        </details>

        <div className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-3">
          {FLOWER_LABELS[locale].map((label, index) => {
            const count = site.workshops.categories[index]?.workshops.length || 0;
            const active = activeFlower === index;
            return (
              <button
                key={label}
                type="button"
                onClick={() => setActiveFlower(index)}
                className={`min-w-0 border px-3 py-3 text-left transition-colors ${
                  active
                    ? "border-[color:var(--accent)] bg-[#fff1f4]"
                    : "border-[color:var(--line)] bg-white"
                }`}
              >
                <p className="break-words font-[family-name:var(--font-display)] text-sm font-bold [overflow-wrap:anywhere]">
                  {label}
                </p>
                <p className="text-xs text-[color:var(--muted)]">
                  {count} {count === 1 ? "taller" : "talleres"}
                </p>
              </button>
            );
          })}
        </div>

        {category ? (
          <section className="min-w-0 border border-[color:var(--line)] bg-white p-4 md:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="font-[family-name:var(--font-display)] text-xl font-bold text-[color:var(--accent)]">
                  {FLOWER_LABELS[locale][activeFlower]}
                </h2>
                <p className="mt-1 text-sm text-[color:var(--muted)]">
                  Talleres de esta flor · visibles en la home
                </p>
              </div>
              <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap">
                <button
                  type="button"
                  onClick={openCreateAssistant}
                  className="bg-[color:var(--accent)] px-4 py-2 text-xs font-semibold text-white"
                >
                  {t.common.guidedAssistant}
                </button>
                <button
                  type="button"
                  onClick={() => addWorkshop(activeFlower)}
                  className="bg-[color:var(--accent)] px-4 py-2 text-xs font-semibold text-white"
                >
                  {t.workshops.addWorkshop}
                </button>
              </div>
            </div>

            <p className="mt-4 border border-[color:var(--line)] bg-[color:var(--mist)] px-3 py-2 text-sm text-[color:var(--ink)]">
              {t.workshops.createSteps}
            </p>

            <details className="mt-4 border border-[color:var(--line)] p-4">
              <summary className="cursor-pointer text-sm font-semibold text-[color:var(--ink)]">
                {t.workshops.flowerTexts}
              </summary>
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              <Field
                label={t.workshops.flowerTitle}
                value={category.title}
                onChange={(value) =>
                  setContent((prev) =>
                    prev
                      ? updateOneLocale(prev, locale, (dict) => {
                          dict.workshops.categories[activeFlower].title = value;
                        })
                      : prev,
                  )
                }
              />
              <Field
                label={t.workshops.flowerSubtitle}
                value={category.subtitle}
                onChange={(value) =>
                  setContent((prev) =>
                    prev
                      ? updateOneLocale(prev, locale, (dict) => {
                          dict.workshops.categories[activeFlower].subtitle = value;
                        })
                      : prev,
                  )
                }
              />
            </div>
            </details>

            <p className="mt-4 text-xs text-[color:var(--muted)]">{t.workshops.expandToEdit}</p>

            <div className="mt-6 grid gap-3">
              {category.workshops.length === 0 ? (
                <div className="border border-dashed border-[color:var(--line)] p-8 text-center text-sm text-[color:var(--muted)]">
                  {t.workshops.noWorkshops}
                </div>
              ) : (
                category.workshops.map((workshop, wIndex) => {
                  const expanded = expandedIds.has(workshop.id);
                  const steps = workshop.steps || [];
                  const materials = workshop.materials || [];
                  const coaches = workshop.coaches || [];
                  const studyContent = workshop.studyContent || [];
                  const doneCount = steps.filter((step) => step.done).length;
                  const uploadKey = `${activeFlower}-${workshop.id}`;

                  return (
                    <article
                      id={`workshop-${workshop.id}`}
                      key={workshop.id || wIndex}
                      className={`min-w-0 max-w-full scroll-mt-28 overflow-hidden border bg-[color:var(--mist)] ${
                        highlightWorkshopId === workshop.id
                          ? "border-[color:var(--accent)] ring-2 ring-[color:var(--accent)]"
                          : "border-[color:var(--line)]"
                      }`}
                    >
                      <div className="flex min-w-0 flex-col gap-3 px-3 py-3 sm:px-4 md:px-5">
                        <button
                          type="button"
                          onClick={() => toggleExpanded(workshop.id)}
                          className="flex min-w-0 items-start gap-3 text-left"
                        >
                          <span className="mt-1 shrink-0 text-xs font-semibold text-[color:var(--muted)]">
                            {expanded ? "▾" : "▸"}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="break-words font-[family-name:var(--font-display)] text-base font-bold text-[color:var(--ink)] [overflow-wrap:anywhere]">
                              {workshop.title || `Taller ${wIndex + 1}`}
                            </p>
                            <p className="break-words text-xs text-[color:var(--muted)] [overflow-wrap:anywhere]">
                              {[
                                workshop.duration || null,
                                `Nivel ${workshop.level || 1}`,
                                coaches.length
                                  ? `Coaches: ${coaches.join(", ")}`
                                  : null,
                                steps.length
                                  ? `${doneCount}/${steps.length} pasos`
                                  : "Sin paso a paso",
                              ]
                                .filter(Boolean)
                                .join(" · ")}
                            </p>
                          </div>
                        </button>
                        <div className="flex w-full min-w-0 flex-wrap gap-2 [&>button]:w-full [&>button]:max-w-full [&>button]:whitespace-normal [&>button]:text-left sm:[&>button]:w-auto">
                          <button
                            type="button"
                            onClick={() => expandWorkshop(workshop.id)}
                            className="border border-[color:var(--line)] px-3 py-1.5 text-xs font-semibold"
                          >
                            {t.workshops.editWorkshop}
                          </button>
                          <button
                            type="button"
                            onClick={() => openAssistantEdit(activeFlower, workshop.id)}
                            className="border border-[color:var(--accent)] px-3 py-1.5 text-xs font-semibold text-[color:var(--accent)]"
                          >
                            {t.workshops.editWithAssistant}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              exportWorkshopDocument({
                                flowerName: category.title,
                                flowerSubtitle: category.subtitle,
                                workshop,
                              })
                            }
                            className="border border-[color:var(--ink)] px-3 py-1.5 text-xs font-semibold text-[color:var(--ink)]"
                          >
                            {t.workshops.export}
                          </button>
                          <WorkshopSurveyButtons
                            survey={surveys[workshop.id] || null}
                            workshopTitle={workshop.title}
                            busy={surveyBusyId === workshop.id}
                            onEdit={() => {
                              setExpandedIds((prev) => new Set(prev).add(workshop.id));
                              setEditingSurveyId(workshop.id);
                            }}
                            onCreate={() => {
                              void ensureSurvey(workshop.id, workshop.title).then((survey) => {
                                if (survey) toast.success(t.workshops.surveyCreated);
                              });
                            }}
                            onDelete={() => void removeSurvey(workshop.id)}
                          />
                          <button
                            type="button"
                            onClick={() => removeWorkshop(activeFlower, workshop.id)}
                            className="border border-[color:var(--accent)] px-3 py-1.5 text-xs font-semibold text-[color:var(--accent)]"
                          >
                            {t.common.delete}
                          </button>
                        </div>
                      </div>

                      {expanded ? (
                        <div className="min-w-0 space-y-5 border-t border-[color:var(--line)] bg-white px-3 py-5 sm:px-4 md:px-5">
                          {highlightWorkshopId === workshop.id ? (
                            <p className="border border-[color:var(--accent)] bg-[#fff1f4] px-3 py-2 text-sm text-[color:var(--ink)]">
                              {t.workshops.newWorkshopBanner}
                            </p>
                          ) : null}
                          <h3 className="font-[family-name:var(--font-display)] text-base font-bold">
                            {t.workshops.workshopData}
                          </h3>
                          <div className="grid gap-4">
                            <label className="block space-y-1.5">
                              <span className="text-xs font-semibold tracking-wide text-[color:var(--muted)] uppercase">
                                {t.workshops.workshopTitle}
                              </span>
                              <AutoGrowTextarea
                                ariaLabel={t.workshops.workshopTitle}
                                value={workshop.title}
                                onChange={(value) =>
                                  setContent((prev) =>
                                    prev
                                      ? updateOneLocale(prev, locale, (dict) => {
                                          const item = findWorkshop(
                                            dict,
                                            activeFlower,
                                            workshop.id,
                                          );
                                          if (item) item.title = value;
                                        })
                                      : prev,
                                  )
                                }
                                className="border border-[color:var(--line)] bg-white px-3 py-2 text-sm outline-none focus:border-[color:var(--accent)]"
                              />
                            </label>
                            <Field
                              label={t.workshops.workshopDesc}
                              value={workshop.text}
                              multiline
                              onChange={(value) =>
                                setContent((prev) =>
                                  prev
                                    ? updateOneLocale(prev, locale, (dict) => {
                                        const item = findWorkshop(
                                          dict,
                                          activeFlower,
                                          workshop.id,
                                        );
                                        if (item) item.text = value;
                                      })
                                    : prev,
                                )
                              }
                            />
                          </div>

                          <div className="grid gap-4 md:grid-cols-3">
                            <Field
                              label={t.workshops.duration}
                              value={workshop.duration || ""}
                              placeholder={t.workshops.durationPlaceholder}
                              onChange={(value) =>
                                patchShared(activeFlower, workshop.id, { duration: value })
                              }
                            />
                            <label className="block space-y-1.5">
                              <span className="text-xs font-semibold tracking-wide text-[color:var(--muted)] uppercase">
                                Nivel de dificultad
                              </span>
                              <select
                                value={workshop.level || 1}
                                onChange={(e) =>
                                  patchShared(activeFlower, workshop.id, {
                                    level: Number(e.target.value) as 1 | 2 | 3,
                                  })
                                }
                                className="w-full border border-[color:var(--line)] bg-white px-3 py-2 text-sm outline-none focus:border-[color:var(--accent)]"
                              >
                                {levelOptions.map((option) => (
                                  <option key={option.value} value={option.value}>
                                    {option.label}
                                  </option>
                                ))}
                              </select>
                            </label>
                          </div>

                          <section className="space-y-3 border border-[color:var(--line)] bg-[color:var(--mist)]/50 p-4">
                            <h3 className="font-[family-name:var(--font-display)] text-base font-bold">
                              {t.workshops.surveyStep}
                            </h3>
                            <p className="text-sm text-[color:var(--muted)]">{t.workshops.surveyHint}</p>
                            {surveys[workshop.id] ? (
                              <WorkshopSurveyEditor
                                survey={surveys[workshop.id]}
                                workshopTitle={workshop.title}
                                editing={editingSurveyId === workshop.id}
                                onClose={() => setEditingSurveyId(null)}
                                onSaved={(survey) => {
                                  setSurveys((prev) => ({ ...prev, [workshop.id]: survey }));
                                  setEditingSurveyId(null);
                                  toast.success(t.workshops.surveySaved);
                                }}
                              />
                            ) : (
                              <button
                                type="button"
                                disabled={surveyBusyId === workshop.id}
                                onClick={() => {
                                  void ensureSurvey(workshop.id, workshop.title).then((survey) => {
                                    if (survey) toast.success(t.workshops.surveyCreated);
                                  });
                                }}
                                className="bg-[color:var(--accent)] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
                              >
                                {t.workshops.surveyCreate}
                              </button>
                            )}
                          </section>

                          <h3 className="font-[family-name:var(--font-display)] text-base font-bold">
                            {t.workshops.moreDetails}
                          </h3>
                          <div className="border border-[color:var(--line)] p-4">
                            <h3 className="text-sm font-bold text-[color:var(--ink)]">
                              {t.workshops.coaches}
                            </h3>
                            <p className="text-xs text-[color:var(--muted)]">
                              Facilitadores o responsables del taller
                            </p>
                            <ul className="mt-3 space-y-2">
                              {coaches.length === 0 ? (
                                <li className="text-sm text-[color:var(--muted)]">
                                  {t.workshops.noCoaches}
                                </li>
                              ) : (
                                coaches.map((coachName, coachIndex) => (
                                  <li
                                    key={`${workshop.id}-coach-${coachIndex}`}
                                    className="flex items-center gap-2 border border-[color:var(--line)] bg-[color:var(--mist)] px-3 py-2"
                                  >
                                    <input
                                      value={coachName}
                                      onChange={(e) =>
                                        updateCoachName(
                                          activeFlower,
                                          workshop.id,
                                          coachIndex,
                                          e.target.value,
                                        )
                                      }
                                      className="min-w-0 flex-1 bg-transparent text-sm outline-none"
                                    />
                                    <button
                                      type="button"
                                      onClick={() =>
                                        removeCoach(activeFlower, workshop.id, coachIndex)
                                      }
                                      className="text-xs font-semibold text-[color:var(--accent)]"
                                    >
                                      {t.common.remove}
                                    </button>
                                  </li>
                                ))
                              )}
                            </ul>
                            <form
                              className="mt-3 flex min-w-0 flex-col gap-2 sm:flex-row"
                              onSubmit={(e) => {
                                e.preventDefault();
                                addCoach(activeFlower, workshop.id);
                              }}
                            >
                              <input
                                value={coachDrafts[workshop.id] || ""}
                                onChange={(e) =>
                                  setCoachDrafts((prev) => ({
                                    ...prev,
                                    [workshop.id]: e.target.value,
                                  }))
                                }
                                placeholder={t.workshops.coachesPlaceholder}
                                className="w-full min-w-0 flex-1 border border-[color:var(--line)] bg-white px-3 py-2 text-sm outline-none focus:border-[color:var(--accent)]"
                              />
                              <button
                                type="submit"
                                className="bg-[color:var(--ink)] px-3 py-2 text-xs font-semibold text-white"
                              >
                                {t.common.add}
                              </button>
                            </form>
                          </div>

                          <div className="grid gap-4 md:grid-cols-2">
                            <div className="space-y-2">
                              <p className="text-xs font-semibold tracking-wide text-[color:var(--muted)] uppercase">
                                Imagen
                              </p>
                              <input
                                type="file"
                                accept="image/png,image/jpeg,image/webp,image/gif"
                                onChange={(e) => {
                                  const file = e.target.files?.[0];
                                  if (file) void uploadImage(activeFlower, workshop.id, file);
                                  e.target.value = "";
                                }}
                                className="block w-full text-xs"
                              />
                              {uploadingKey === uploadKey && (
                                <p className="text-xs text-[color:var(--muted)]">Subiendo…</p>
                              )}
                              {workshop.image ? (
                                <div className="space-y-2">
                                  {/* eslint-disable-next-line @next/next/no-img-element */}
                                  <img
                                    src={workshop.image}
                                    alt=""
                                    className="h-28 w-full object-cover"
                                  />
                                  <button
                                    type="button"
                                    className="text-xs font-semibold text-[color:var(--accent)]"
                                    onClick={() =>
                                      patchShared(activeFlower, workshop.id, { image: "" })
                                    }
                                  >
                                    {t.workshops.removeImage}
                                  </button>
                                </div>
                              ) : null}
                            </div>

                            <Field
                              label="URL de YouTube"
                              value={workshop.youtubeUrl || ""}
                              placeholder="https://www.youtube.com/watch?v=..."
                              onChange={(value) =>
                                patchShared(activeFlower, workshop.id, { youtubeUrl: value })
                              }
                            />
                          </div>

                          <div className="border border-[color:var(--line)] p-4">
                            <h3 className="text-sm font-bold text-[color:var(--ink)]">
                              {t.workshops.materials}
                            </h3>
                            <p className="text-xs text-[color:var(--muted)]">
                              Lo que se lleva o se usa en el taller
                            </p>
                            <ul className="mt-3 space-y-2">
                              {materials.length === 0 ? (
                                <li className="text-sm text-[color:var(--muted)]">
                                  {t.workshops.noMaterials}
                                </li>
                              ) : (
                                materials.map((material) => (
                                  <li
                                    key={material.id}
                                    className="flex items-center gap-2 border border-[color:var(--line)] bg-[color:var(--mist)] px-3 py-2"
                                  >
                                    <input
                                      value={material.title}
                                      onChange={(e) =>
                                        updateMaterialTitle(
                                          activeFlower,
                                          workshop.id,
                                          material.id,
                                          e.target.value,
                                        )
                                      }
                                      className="min-w-0 flex-1 bg-transparent text-sm outline-none"
                                    />
                                    <button
                                      type="button"
                                      onClick={() =>
                                        removeMaterial(activeFlower, workshop.id, material.id)
                                      }
                                      className="text-xs font-semibold text-[color:var(--accent)]"
                                    >
                                      {t.common.remove}
                                    </button>
                                  </li>
                                ))
                              )}
                            </ul>
                            <form
                              className="mt-3 flex min-w-0 flex-col gap-2 sm:flex-row"
                              onSubmit={(e) => {
                                e.preventDefault();
                                addMaterial(activeFlower, workshop.id);
                              }}
                            >
                              <input
                                value={materialDrafts[workshop.id] || ""}
                                onChange={(e) =>
                                  setMaterialDrafts((prev) => ({
                                    ...prev,
                                    [workshop.id]: e.target.value,
                                  }))
                                }
                                placeholder={t.workshops.materialsPlaceholder}
                                className="w-full min-w-0 flex-1 border border-[color:var(--line)] bg-white px-3 py-2 text-sm outline-none focus:border-[color:var(--accent)]"
                              />
                              <button
                                type="submit"
                                className="bg-[color:var(--ink)] px-3 py-2 text-xs font-semibold text-white"
                              >
                                {t.common.add}
                              </button>
                            </form>
                          </div>

                          <div className="border border-[color:var(--line)] p-4">
                            <h3 className="text-sm font-bold text-[color:var(--ink)]">
                              {t.workshops.studyContent}
                            </h3>
                            <p className="text-xs text-[color:var(--muted)]">
                              {t.workshops.studyContentHint}
                            </p>
                            <ul className="mt-3 space-y-2">
                              {studyContent.length === 0 ? (
                                <li className="text-sm text-[color:var(--muted)]">
                                  {t.workshops.noStudyContent}
                                </li>
                              ) : (
                                studyContent.map((item) => (
                                  <li
                                    key={item.id}
                                    className="space-y-2 border border-[color:var(--line)] bg-[color:var(--mist)] px-3 py-2"
                                  >
                                    <input
                                      value={item.title}
                                      onChange={(e) =>
                                        updateStudyContentItem(
                                          activeFlower,
                                          workshop.id,
                                          item.id,
                                          { title: e.target.value },
                                        )
                                      }
                                      placeholder={t.workshops.studyTitlePlaceholder}
                                      className="w-full bg-transparent text-sm font-semibold outline-none"
                                    />
                                    <div className="flex items-center gap-2">
                                      <input
                                        value={item.url}
                                        onChange={(e) =>
                                          updateStudyContentItem(
                                            activeFlower,
                                            workshop.id,
                                            item.id,
                                            { url: e.target.value },
                                          )
                                        }
                                        placeholder={t.workshops.studyUrlPlaceholder}
                                        className="min-w-0 flex-1 bg-transparent text-sm outline-none"
                                      />
                                      <button
                                        type="button"
                                        onClick={() =>
                                          removeStudyContent(activeFlower, workshop.id, item.id)
                                        }
                                        className="text-xs font-semibold text-[color:var(--accent)]"
                                      >
                                        {t.common.remove}
                                      </button>
                                    </div>
                                  </li>
                                ))
                              )}
                            </ul>
                            <form
                              className="mt-3 space-y-2"
                              onSubmit={(e) => {
                                e.preventDefault();
                                addStudyContent(activeFlower, workshop.id);
                              }}
                            >
                              <input
                                value={studyDrafts[workshop.id]?.title || ""}
                                onChange={(e) =>
                                  setStudyDrafts((prev) => ({
                                    ...prev,
                                    [workshop.id]: {
                                      title: e.target.value,
                                      url: prev[workshop.id]?.url || "",
                                    },
                                  }))
                                }
                                placeholder={t.workshops.studyTitlePlaceholder}
                                className="w-full border border-[color:var(--line)] bg-white px-3 py-2 text-sm outline-none focus:border-[color:var(--accent)]"
                              />
                              <div className="flex gap-2">
                                <input
                                  value={studyDrafts[workshop.id]?.url || ""}
                                  onChange={(e) =>
                                    setStudyDrafts((prev) => ({
                                      ...prev,
                                      [workshop.id]: {
                                        title: prev[workshop.id]?.title || "",
                                        url: e.target.value,
                                      },
                                    }))
                                  }
                                  placeholder={t.workshops.studyUrlPlaceholder}
                                  className="w-full min-w-0 flex-1 border border-[color:var(--line)] bg-white px-3 py-2 text-sm outline-none focus:border-[color:var(--accent)]"
                                />
                                <button
                                  type="submit"
                                  className="bg-[color:var(--ink)] px-3 py-2 text-xs font-semibold text-white"
                                >
                                  {t.common.add}
                                </button>
                              </div>
                            </form>
                          </div>

                          <div className="border border-[color:var(--line)] p-4">
                            <h3 className="text-sm font-bold text-[color:var(--ink)]">
                              {t.workshops.steps}
                            </h3>
                            <p className="text-xs text-[color:var(--muted)]">
                              Secuencia de la sesión · simbología solo en la exportación (no en
                              la web pública)
                            </p>
                            <ul className="mt-3 space-y-2">
                              {steps.length === 0 ? (
                                <li className="text-sm text-[color:var(--muted)]">
                                  {t.workshops.noSteps}
                                </li>
                              ) : (
                                steps.map((step, index) => (
                                  <li
                                    key={step.id}
                                    className="space-y-2 border border-[color:var(--line)] bg-[color:var(--mist)] px-3 py-2"
                                  >
                                    <div className="flex min-w-0 items-start gap-2">
                                      <span className="mt-1 w-6 shrink-0 text-xs font-semibold text-[color:var(--muted)]">
                                        {index + 1}.
                                      </span>
                                      <input
                                        type="checkbox"
                                        checked={step.done}
                                        onChange={() =>
                                          toggleStep(activeFlower, workshop.id, step.id)
                                        }
                                        className="mt-1 h-4 w-4 accent-[color:var(--accent)]"
                                        title="Marcar paso como hecho"
                                      />
                                      <AutoGrowTextarea
                                        value={step.title}
                                        onChange={(value) =>
                                          updateStepTitle(
                                            activeFlower,
                                            workshop.id,
                                            step.id,
                                            value,
                                          )
                                        }
                                        placeholder="Descripción del paso"
                                        className={`w-auto min-w-0 max-w-full flex-1 bg-transparent text-sm outline-none ${
                                          step.done
                                            ? "text-[color:var(--muted)] line-through"
                                            : "text-[color:var(--ink)]"
                                        }`}
                                      />
                                      <button
                                        type="button"
                                        onClick={() =>
                                          removeStep(activeFlower, workshop.id, step.id)
                                        }
                                        className="text-xs font-semibold text-[color:var(--accent)]"
                                      >
                                        Quitar
                                      </button>
                                    </div>
                                    <label className="block pl-8">
                                      <span className="mb-1 block text-[11px] font-semibold tracking-wide text-[color:var(--muted)] uppercase">
                                        Simbología
                                      </span>
                                      <textarea
                                        value={step.simbologia || ""}
                                        onChange={(e) =>
                                          updateStepSimbologia(
                                            activeFlower,
                                            workshop.id,
                                            step.id,
                                            e.target.value,
                                          )
                                        }
                                        rows={2}
                                        placeholder="Notas de simbología para el documento exportado…"
                                        className="w-full border border-[color:var(--line)] bg-white px-3 py-2 text-sm outline-none focus:border-[color:var(--accent)]"
                                      />
                                    </label>
                                  </li>
                                ))
                              )}
                            </ul>
                            <form
                              className="mt-3 flex min-w-0 flex-col gap-2 sm:flex-row"
                              onSubmit={(e) => {
                                e.preventDefault();
                                addStep(activeFlower, workshop.id);
                              }}
                            >
                              <AutoGrowTextarea
                                value={stepDrafts[workshop.id] || ""}
                                onChange={(value) =>
                                  setStepDrafts((prev) => ({
                                    ...prev,
                                    [workshop.id]: value,
                                  }))
                                }
                                placeholder={t.workshops.newStep}
                                className="w-full min-w-0 flex-1 border border-[color:var(--line)] bg-white px-3 py-2 text-sm outline-none focus:border-[color:var(--accent)]"
                                onKeyDown={(event) => {
                                  if (event.key === "Enter" && !event.shiftKey) {
                                    event.preventDefault();
                                    addStep(activeFlower, workshop.id);
                                  }
                                }}
                              />
                              <button
                                type="submit"
                                className="bg-[color:var(--ink)] px-3 py-2 text-xs font-semibold text-white"
                              >
                                {t.common.add}
                              </button>
                            </form>
                          </div>

                          <div className="flex flex-wrap justify-end gap-2 border-t border-[color:var(--line)] pt-4">
                            <button
                              type="button"
                              onClick={() =>
                                exportWorkshopDocument({
                                  flowerName: category.title,
                                  flowerSubtitle: category.subtitle,
                                  workshop,
                                })
                              }
                              className="bg-[color:var(--accent)] px-4 py-2.5 text-sm font-semibold text-white"
                            >
                              {t.workshops.exportFull}
                            </button>
                          </div>
                        </div>
                      ) : null}
                    </article>
                  );
                })
              )}
            </div>
          </section>
        ) : null}
      </main>
      <AdminFooter />

      <WorkshopsAssistant
        key={
          assistantMode === "edit" && assistantEditing
            ? `edit-${assistantEditing.workshopId}`
            : "create"
        }
        open={assistantOpen}
        mode={assistantMode}
        initialDraft={assistantInitialDraft}
        editingWorkshopId={assistantEditing?.workshopId ?? null}
        flowerLabels={FLOWER_LABELS.es}
        defaultFlowerIndex={activeFlower}
        saving={saving}
        onClose={closeAssistant}
        onCreate={handleAssistantCreate}
        onUpdate={handleAssistantUpdate}
      />
    </div>
  );
}
