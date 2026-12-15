"use client";

import { useEffect } from "react";

export type EmployeePhotoView = { src: string; name: string };

export function EmployeePhotoModal({
  photo,
  onClose,
}: {
  photo: EmployeePhotoView | null;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!photo) return;
    function onKey(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [photo, onClose]);

  if (!photo) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/70 p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="employee-photo-title"
        className="my-auto flex w-full max-w-3xl flex-col items-center"
        onClick={(event) => event.stopPropagation()}
      >
        <img
          src={photo.src}
          alt={photo.name}
          className="h-auto max-h-[calc(100svh-8rem)] w-[min(92vw,40rem)] rounded-3xl object-contain shadow-2xl"
        />
        <div className="mt-3 flex w-full items-center justify-between gap-3">
          <p id="employee-photo-title" className="min-w-0 truncate text-base font-bold text-white">
            {photo.name}
          </p>
          <button
            type="button"
            onClick={onClose}
            className="min-h-11 shrink-0 rounded-full bg-white px-4 text-sm font-semibold text-slate-950"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
}
