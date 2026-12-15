"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { FriendlinkFooter } from "@/components/friendlink/FriendlinkShell";

function safeNext(value: string | null) {
  if (!value || !value.startsWith("/friendlink") || value.startsWith("/friendlink/login")) {
    return "/friendlink";
  }
  return value;
}

export function FriendlinkLoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError("");

    const res = await fetch("/api/friendlink/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    });

    setLoading(false);

    if (!res.ok) {
      setError("Contraseña incorrecta");
      return;
    }

    router.push(safeNext(searchParams.get("next")));
    router.refresh();
  }

  return (
    <div className="flex min-h-[100svh] flex-col overflow-x-hidden bg-[#f3f4f8] text-slate-900">
      <header className="bg-[#12141c] text-white">
        <div className="mx-auto flex w-full min-w-0 max-w-6xl items-center px-4 py-3">
          <Link href="/friendlink/login" className="min-w-0">
            <span className="block truncate font-[family-name:var(--font-display)] text-base leading-none font-bold sm:text-lg">
              FriendLink
            </span>
            <span className="mt-1 block truncate text-xs text-slate-400">Techoaerospace</span>
          </Link>
        </div>
      </header>

      <main className="mx-auto w-full min-w-0 max-w-6xl flex-1 px-4 py-5 sm:py-6">
        <article className="mx-auto w-full max-w-md overflow-hidden rounded-3xl bg-gradient-to-br from-[#1a1440] via-[#24185c] to-[#3a2378] p-5 text-white shadow-sm sm:p-6">
          <p className="inline-flex rounded-full bg-[#c6f54a] px-3 py-1 text-xs font-bold text-slate-950">
            Techoaerospace
          </p>
          <h1 className="mt-3 font-[family-name:var(--font-display)] text-2xl leading-tight font-bold">
            Bienvenido a tu software de seguimiento cordial.
          </h1>
          <p className="mt-2 text-base text-white/80">Ingresa con la contraseña de este espacio.</p>

          <form onSubmit={onSubmit} className="mt-5">
            <label htmlFor="friendlink-password" className="block text-sm font-semibold">
              Contraseña
            </label>
            <div className="relative mt-2">
              <input
                id="friendlink-password"
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
                autoComplete="current-password"
                className="w-full min-w-0 rounded-xl border border-white/20 bg-white px-4 py-3 pr-24 text-base text-slate-900 outline-none focus:ring-2 focus:ring-[#c6f54a]"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute top-1/2 right-3 -translate-y-1/2 text-sm font-semibold text-[#6d4dff]"
              >
                {showPassword ? "Ocultar" : "Mostrar"}
              </button>
            </div>
            {error && (
              <p role="alert" className="mt-3 rounded-2xl bg-white px-3 py-3 text-sm font-semibold text-slate-950">
                {error}
              </p>
            )}
            <button
              type="submit"
              disabled={loading}
              className="mt-4 inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-[#6d4dff] px-4 text-sm font-semibold text-white disabled:opacity-60"
            >
              {loading ? "Entrando..." : "Entrar"}
            </button>
            <p className="mt-4">
              <Link href="/login" className="text-sm font-semibold text-white/80 underline underline-offset-4">
                Volver a Inspiralab
              </Link>
            </p>
          </form>
        </article>
      </main>
      <FriendlinkFooter />
    </div>
  );
}
