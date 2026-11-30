"use client";

import { useState, type Dispatch, type SetStateAction } from "react";
import type { Dictionary, Locale, SiteContent } from "@/lib/i18n/dictionaries";
import { createWorkshopId } from "@/lib/media/youtube";
import { useToast } from "@/components/admin/AdminToast";
import { BilingualField } from "@/components/admin/BilingualField";
import { useAdminLanguage } from "@/lib/i18n/AdminLanguageContext";

type Props = {
  content: SiteContent;
  setContent: Dispatch<SetStateAction<SiteContent | null>>;
};

function updateBoth(content: SiteContent, updater: (dict: Dictionary) => void): SiteContent {
  const next = structuredClone(content);
  updater(next.en);
  updater(next.es);
  return next;
}

function updateOne(
  content: SiteContent,
  locale: Locale,
  updater: (dict: Dictionary) => void,
): SiteContent {
  const next = structuredClone(content);
  updater(next[locale]);
  return next;
}

export function GalleryAdminSection({ content, setContent }: Props) {
  const { t } = useAdminLanguage();
  const copy = t.siteEditor;
  const toast = useToast();
  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const es = content.es;
  const en = content.en;

  function write(locale: Locale, apply: (dict: Dictionary) => void) {
    setContent((prev) => (prev ? updateOne(prev, locale, apply) : prev));
  }

  async function uploadImage(itemId: string, file: File) {
    setUploadingId(itemId);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/upload", { method: "POST", body: form });
      if (!res.ok) {
        toast.error(copy.uploadError);
        return;
      }
      const data = (await res.json()) as { url: string };
      setContent((prev) =>
        prev
          ? updateBoth(prev, (dict) => {
              const item = dict.gallery.items.find((entry) => entry.id === itemId);
              if (item) item.image = data.url;
            })
          : prev,
      );
      toast.success(copy.uploadOk);
    } finally {
      setUploadingId(null);
    }
  }

  function addItem() {
    const id = `gallery-${createWorkshopId()}`;
    setContent((prev) => {
      if (!prev) return prev;
      const next = structuredClone(prev);
      next.en.gallery.items.push({
        id,
        label: "New image",
        alt: "",
        image: "",
      });
      next.es.gallery.items.push({
        id,
        label: "Nueva imagen",
        alt: "",
        image: "",
      });
      return next;
    });
  }

  function removeItem(itemId: string) {
    if (!window.confirm(copy.deleteConfirm)) return;
    setContent((prev) =>
      prev
        ? updateBoth(prev, (dict) => {
            dict.gallery.items = dict.gallery.items.filter((item) => item.id !== itemId);
          })
        : prev,
    );
  }

  return (
    <section className="min-w-0 border border-[color:var(--line)] bg-white p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-[family-name:var(--font-display)] text-xl font-bold text-[color:var(--ink)]">
          {copy.sections.gallery}
        </h2>
        <button
          type="button"
          onClick={addItem}
          className="bg-[color:var(--accent)] px-3 py-2 text-xs font-semibold text-white"
        >
          {copy.addImage}
        </button>
      </div>

      <div className="mt-5 grid gap-4">
        <BilingualField
          label={copy.labels.eyebrow}
          es={es.gallery.eyebrow}
          en={en.gallery.eyebrow}
          onEs={(value) => write("es", (dict) => { dict.gallery.eyebrow = value; })}
          onEn={(value) => write("en", (dict) => { dict.gallery.eyebrow = value; })}
        />
        <BilingualField
          label={copy.labels.title}
          es={es.gallery.title}
          en={en.gallery.title}
          multiline
          onEs={(value) => write("es", (dict) => { dict.gallery.title = value; })}
          onEn={(value) => write("en", (dict) => { dict.gallery.title = value; })}
        />
        <BilingualField
          label={copy.labels.body}
          es={es.gallery.body}
          en={en.gallery.body}
          multiline
          onEs={(value) => write("es", (dict) => { dict.gallery.body = value; })}
          onEn={(value) => write("en", (dict) => { dict.gallery.body = value; })}
        />

        {es.gallery.items.map((item, index) => {
          const english = en.gallery.items.find((entry) => entry.id === item.id) || en.gallery.items[index];
          return (
            <div key={item.id || index} className="grid min-w-0 gap-3 border border-[color:var(--line)] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold text-[color:var(--muted)]">
                  {copy.image.replace("{n}", String(index + 1))}
                </p>
                <button
                  type="button"
                  onClick={() => removeItem(item.id)}
                  className="border border-[color:var(--accent)] px-3 py-1.5 text-xs font-semibold text-[color:var(--accent)]"
                >
                  {copy.delete}
                </button>
              </div>

              <BilingualField
                label={copy.labels.imageLabel}
                es={item.label}
                en={english?.label || ""}
                onEs={(value) =>
                  write("es", (dict) => {
                    const entry = dict.gallery.items.find((galleryItem) => galleryItem.id === item.id);
                    if (entry) entry.label = value;
                  })
                }
                onEn={(value) =>
                  write("en", (dict) => {
                    const entry =
                      dict.gallery.items.find((galleryItem) => galleryItem.id === item.id) ||
                      dict.gallery.items[index];
                    if (entry) entry.label = value;
                  })
                }
              />
              <BilingualField
                label={copy.labels.alt}
                es={item.alt}
                en={english?.alt || ""}
                onEs={(value) =>
                  write("es", (dict) => {
                    const entry = dict.gallery.items.find((galleryItem) => galleryItem.id === item.id);
                    if (entry) entry.alt = value;
                  })
                }
                onEn={(value) =>
                  write("en", (dict) => {
                    const entry =
                      dict.gallery.items.find((galleryItem) => galleryItem.id === item.id) ||
                      dict.gallery.items[index];
                    if (entry) entry.alt = value;
                  })
                }
              />

              <div className="space-y-2">
                <p className="text-xs font-semibold tracking-wide text-[color:var(--muted)] uppercase">
                  {copy.upload}
                </p>
                <p className="text-[11px] text-[color:var(--muted)]">{copy.shared}</p>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) void uploadImage(item.id, file);
                    event.target.value = "";
                  }}
                  className="block w-full min-w-0 text-xs"
                />
                {uploadingId === item.id && (
                  <p className="text-xs text-[color:var(--muted)]">{copy.uploading}</p>
                )}
                {item.image ? (
                  <div className="space-y-2">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={item.image} alt="" className="h-32 w-full object-cover" />
                    <button
                      type="button"
                      className="text-xs font-semibold text-[color:var(--accent)]"
                      onClick={() =>
                        setContent((prev) =>
                          prev
                            ? updateBoth(prev, (dict) => {
                                const entry = dict.gallery.items.find((galleryItem) => galleryItem.id === item.id);
                                if (entry) entry.image = "";
                              })
                            : prev,
                        )
                      }
                    >
                      {copy.removeImage}
                    </button>
                  </div>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
