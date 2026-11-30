"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { GalleryAdminSection } from "@/components/admin/GalleryAdminSection";
import { AdminFooter } from "@/components/admin/AdminFooter";
import { UnsavedChangesReminder } from "@/components/admin/UnsavedChangesReminder";
import { UnsavedLeaveDialog } from "@/components/admin/UnsavedLeaveDialog";
import { useUnsavedChanges } from "@/components/admin/useUnsavedChanges";
import { useToast } from "@/components/admin/AdminToast";
import { BilingualField } from "@/components/admin/BilingualField";
import type { Dictionary, Locale, SiteContent } from "@/lib/i18n/dictionaries";
import { AdminLanguageSwitcher } from "@/components/admin/AdminLanguageSwitcher";
import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { useAdminLanguage } from "@/lib/i18n/AdminLanguageContext";

function SharedField({
  label,
  hint,
  value,
  onChange,
}: {
  label: string;
  hint: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="block min-w-0 space-y-1.5 border border-[color:var(--line)] bg-[color:var(--mist)]/40 p-3">
      <span className="text-xs font-semibold tracking-wide text-[color:var(--ink)] uppercase">
        {label}
      </span>
      <span className="block text-[11px] text-[color:var(--muted)]">{hint}</span>
      <input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="box-border w-full min-w-0 border border-[color:var(--line)] bg-white px-3 py-2 text-sm outline-none focus:border-[color:var(--accent)]"
      />
    </label>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="min-w-0 border border-[color:var(--line)] bg-white p-4 md:p-6">
      <h2 className="font-[family-name:var(--font-display)] text-xl font-bold text-[color:var(--ink)]">
        {title}
      </h2>
      <div className="mt-5 grid gap-4">{children}</div>
    </section>
  );
}

function updateLocale(
  content: SiteContent,
  locale: Locale,
  updater: (dict: Dictionary) => Dictionary,
): SiteContent {
  return {
    ...content,
    [locale]: updater(structuredClone(content[locale])),
  };
}

export function AdminEditor() {
  const router = useRouter();
  const { t: ui } = useAdminLanguage();
  const [content, setContent] = useState<SiteContent | null>(null);
  const [status, setStatus] = useState("");
  const [saving, setSaving] = useState(false);
  const [leaveTarget, setLeaveTarget] = useState<string | null>(null);
  const [leaveLogout, setLeaveLogout] = useState(false);
  const toast = useToast();
  const { isDirty, markSaved } = useUnsavedChanges(content);
  const leaveDialogOpen = leaveTarget !== null || leaveLogout;

  useEffect(() => {
    void fetch("/api/content", { cache: "no-store" })
      .then((res) => res.json())
      .then((data: SiteContent) => setContent(data));
  }, []);

  async function save(): Promise<boolean> {
    if (!content) return false;
    setSaving(true);
    setStatus("");
    const res = await fetch("/api/content", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(content),
    });
    setSaving(false);
    if (res.ok) {
      markSaved();
      setStatus("Cambios guardados");
      toast.success("Cambios del sitio guardados");
      return true;
    }
    setStatus("Error al guardar");
    toast.error("Error al guardar los cambios del sitio");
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

  if (!content) {
    return <div className="p-10 text-sm text-[color:var(--muted)]">Cargando editor...</div>;
  }

  const es = content.es;
  const en = content.en;
  const labels = ui.siteEditor.labels;

  function write(locale: Locale, apply: (dict: Dictionary) => void) {
    setContent((prev) =>
      prev
        ? updateLocale(prev, locale, (dict) => {
            apply(dict);
            return dict;
          })
        : prev,
    );
  }

  return (
    <div className="flex min-h-[100svh] min-w-0 flex-col bg-[color:var(--mist)]">
      <AdminPageHeader
        maxWidth="max-w-5xl"
        title={ui.siteEditor.pageTitle}
        subtitle={ui.siteEditor.pageSubtitle}
        pinned={
          <button
            type="button"
            onClick={() => void save()}
            disabled={saving}
            className={`bg-[color:var(--accent)] px-3 py-2 text-xs font-semibold text-white disabled:opacity-60 ${
              isDirty ? "ring-2 ring-[#f59e0b] ring-offset-2" : ""
            }`}
          >
            {saving ? ui.common.saving : ui.common.save}
          </button>
        }
        actions={
          <>
            <AdminLanguageSwitcher caption={ui.siteEditor.panelLanguage} />
            <button
              type="button"
              onClick={() => requestNavigate("/admin")}
              className="border border-[color:var(--line)] px-3 py-2 text-xs font-semibold"
            >
              {ui.common.panel}
            </button>
            <button
              type="button"
              onClick={() => requestNavigate("/")}
              className="border border-[color:var(--line)] px-3 py-2 text-xs font-semibold"
            >
              {ui.common.viewSite}
            </button>
            <button
              type="button"
              onClick={() => void save()}
              disabled={saving}
              className={`bg-[color:var(--accent)] px-4 py-2 text-xs font-semibold text-white disabled:opacity-60 ${
                isDirty ? "ring-2 ring-[#f59e0b] ring-offset-2" : ""
              }`}
            >
              {saving ? ui.common.saving : isDirty ? ui.common.saveChanges : ui.common.save}
            </button>
            <button
              type="button"
              onClick={requestLogout}
              className="border border-[color:var(--line)] px-3 py-2 text-xs font-semibold"
            >
              {ui.common.logout}
            </button>
          </>
        }
        below={
          <>
            <UnsavedChangesReminder
              visible={isDirty}
              saving={saving}
              onSave={() => void save()}
            />
            {status && (
              <p className="border-t border-[color:var(--line)] bg-white px-4 py-2 text-center text-sm text-[color:var(--accent)] md:px-8">
                {status}
              </p>
            )}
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

      <div className="mx-auto grid w-full min-w-0 max-w-5xl flex-1 gap-5 overflow-x-hidden px-4 py-6 pb-12 md:px-8 md:py-8">
        <p className="border border-[color:var(--line)] bg-white px-4 py-3 text-sm text-[color:var(--muted)]">
          {ui.siteEditor.contentHint}
        </p>

        <Section title={ui.siteEditor.sections.nav}>
          {(Object.keys(es.nav) as Array<keyof typeof es.nav>).map((key) => (
            <BilingualField
              key={key}
              label={labels[key]}
              es={es.nav[key]}
              en={en.nav[key]}
              onEs={(value) => write("es", (dict) => { dict.nav[key] = value; })}
              onEn={(value) => write("en", (dict) => { dict.nav[key] = value; })}
            />
          ))}
        </Section>

        <Section title={ui.siteEditor.sections.hero}>
          {(Object.keys(es.hero) as Array<keyof typeof es.hero>)
            .filter((key) => key !== "videoUrl")
            .map((key) => (
              <BilingualField
                key={key}
                label={labels[key]}
                es={es.hero[key]}
                en={en.hero[key]}
                multiline={key === "subhead"}
                onEs={(value) => write("es", (dict) => { dict.hero[key] = value; })}
                onEn={(value) => write("en", (dict) => { dict.hero[key] = value; })}
              />
            ))}
          <SharedField
            label={labels.videoUrl}
            hint={ui.siteEditor.shared}
            value={es.hero.videoUrl || ""}
            onChange={(value) =>
              setContent((prev) => {
                if (!prev) return prev;
                const next = structuredClone(prev);
                next.en.hero.videoUrl = value;
                next.es.hero.videoUrl = value;
                return next;
              })
            }
          />
        </Section>

        <Section title={ui.siteEditor.sections.about}>
          <BilingualField
            label={labels.eyebrow}
            es={es.about.eyebrow}
            en={en.about.eyebrow}
            onEs={(value) => write("es", (dict) => { dict.about.eyebrow = value; })}
            onEn={(value) => write("en", (dict) => { dict.about.eyebrow = value; })}
          />
          <BilingualField
            label={labels.title}
            es={es.about.title}
            en={en.about.title}
            multiline
            onEs={(value) => write("es", (dict) => { dict.about.title = value; })}
            onEn={(value) => write("en", (dict) => { dict.about.title = value; })}
          />
          <BilingualField
            label={labels.body}
            es={es.about.body}
            en={en.about.body}
            multiline
            onEs={(value) => write("es", (dict) => { dict.about.body = value; })}
            onEn={(value) => write("en", (dict) => { dict.about.body = value; })}
          />
          {es.about.values.map((valueItem, index) => (
            <div key={index} className="grid gap-3 border border-[color:var(--line)] p-4">
              <p className="text-xs font-semibold text-[color:var(--accent)]">
                {ui.siteEditor.value.replace("{n}", String(index + 1))}
              </p>
              <BilingualField
                label={labels.valueTitle}
                es={valueItem.title}
                en={en.about.values[index]?.title || ""}
                onEs={(value) =>
                  write("es", (dict) => {
                    dict.about.values[index].title = value;
                  })
                }
                onEn={(value) =>
                  write("en", (dict) => {
                    if (dict.about.values[index]) dict.about.values[index].title = value;
                  })
                }
              />
              <BilingualField
                label={labels.valueText}
                es={valueItem.text}
                en={en.about.values[index]?.text || ""}
                multiline
                onEs={(value) =>
                  write("es", (dict) => {
                    dict.about.values[index].text = value;
                  })
                }
                onEn={(value) =>
                  write("en", (dict) => {
                    if (dict.about.values[index]) dict.about.values[index].text = value;
                  })
                }
              />
            </div>
          ))}
        </Section>

        <section className="border border-[color:var(--line)] bg-white p-4 md:p-6">
          <h2 className="font-[family-name:var(--font-display)] text-xl font-bold text-[color:var(--ink)]">
            {ui.siteEditor.sections.workshops}
          </h2>
          <p className="mt-2 text-sm text-[color:var(--muted)]">{ui.siteEditor.workshopsNote}</p>
          <button
            type="button"
            onClick={() => requestNavigate("/admin/talleres")}
            className="mt-4 inline-flex bg-[color:var(--accent)] px-4 py-2.5 text-sm font-semibold text-white"
          >
            {ui.siteEditor.workshopsCta}
          </button>
        </section>

        <Section title={ui.siteEditor.sections.impact}>
          <BilingualField
            label={labels.eyebrow}
            es={es.impact.eyebrow}
            en={en.impact.eyebrow}
            onEs={(value) => write("es", (dict) => { dict.impact.eyebrow = value; })}
            onEn={(value) => write("en", (dict) => { dict.impact.eyebrow = value; })}
          />
          <BilingualField
            label={labels.title}
            es={es.impact.title}
            en={en.impact.title}
            multiline
            onEs={(value) => write("es", (dict) => { dict.impact.title = value; })}
            onEn={(value) => write("en", (dict) => { dict.impact.title = value; })}
          />
          <BilingualField
            label={labels.body}
            es={es.impact.body}
            en={en.impact.body}
            multiline
            onEs={(value) => write("es", (dict) => { dict.impact.body = value; })}
            onEn={(value) => write("en", (dict) => { dict.impact.body = value; })}
          />
          {es.impact.stats.map((stat, index) => (
            <div key={index} className="grid gap-3 border border-[color:var(--line)] p-4">
              <p className="text-xs font-semibold text-[color:var(--accent)]">
                {ui.siteEditor.stat.replace("{n}", String(index + 1))}
              </p>
              <BilingualField
                label={labels.statValue}
                es={stat.value}
                en={en.impact.stats[index]?.value || ""}
                onEs={(value) =>
                  write("es", (dict) => {
                    dict.impact.stats[index].value = value;
                  })
                }
                onEn={(value) =>
                  write("en", (dict) => {
                    if (dict.impact.stats[index]) dict.impact.stats[index].value = value;
                  })
                }
              />
              <BilingualField
                label={labels.statLabel}
                es={stat.label}
                en={en.impact.stats[index]?.label || ""}
                onEs={(value) =>
                  write("es", (dict) => {
                    dict.impact.stats[index].label = value;
                  })
                }
                onEn={(value) =>
                  write("en", (dict) => {
                    if (dict.impact.stats[index]) dict.impact.stats[index].label = value;
                  })
                }
              />
            </div>
          ))}
        </Section>

        <GalleryAdminSection content={content} setContent={setContent} />

        <Section title={ui.siteEditor.sections.contact}>
          {(Object.keys(es.contact) as Array<keyof typeof es.contact>).map((key) => (
            <BilingualField
              key={key}
              label={labels[key]}
              es={es.contact[key]}
              en={en.contact[key]}
              multiline={key === "body" || key === "placeholderMessage"}
              onEs={(value) => write("es", (dict) => { dict.contact[key] = value; })}
              onEn={(value) => write("en", (dict) => { dict.contact[key] = value; })}
            />
          ))}
        </Section>

        <Section title={ui.siteEditor.sections.footer}>
          <BilingualField
            label={labels.tagline}
            es={es.footer.tagline}
            en={en.footer.tagline}
            onEs={(value) => write("es", (dict) => { dict.footer.tagline = value; })}
            onEn={(value) => write("en", (dict) => { dict.footer.tagline = value; })}
          />
          <BilingualField
            label={labels.rights}
            es={es.footer.rights}
            en={en.footer.rights}
            onEs={(value) => write("es", (dict) => { dict.footer.rights = value; })}
            onEn={(value) => write("en", (dict) => { dict.footer.rights = value; })}
          />
        </Section>
      </div>
      <AdminFooter />
    </div>
  );
}
