"use client";

import { useEffect, useState } from "react";
import { signIn } from "next-auth/react";
import { useI18n } from "@/i18n/I18nProvider";
import { LangToggle } from "@/components/LangToggle";
import { EmailForm } from "./EmailForm";

type Status = { allowed: boolean; hasPassword: boolean } | null;

export function LoginForm({
  githubEnabled,
  callbackUrl,
}: {
  githubEnabled: boolean;
  callbackUrl: string;
}) {
  const { t, errorText } = useI18n();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [lookedUp, setStatus] = useState<Status>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<"username" | "email">("username");

  // Look up whether this is a whitelisted name and whether it already has a password.
  useEffect(() => {
    const u = username.trim();
    if (!u) return;
    const timer = setTimeout(async () => {
      const res = await fetch(`/api/username-status?u=${encodeURIComponent(u)}`);
      setStatus(await res.json());
    }, 300);
    return () => clearTimeout(timer);
  }, [username]);

  const status = username.trim() ? lookedUp : null;
  const firstLogin = status?.allowed && !status.hasPassword;

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (status && !status.allowed) return setError(t("usernameNotAllowed"));
    if (firstLogin && password !== confirm) return setError(t("passwordMismatch"));
    setBusy(true);
    const res = await signIn("credentials", { username, password, redirect: false });
    setBusy(false);
    if (res?.error) {
      setError(errorText(res.code ?? "wrong_password"));
      return;
    }
    window.location.href = callbackUrl;
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-5 py-10">
      <div className="mb-2 flex justify-end">
        <LangToggle />
      </div>
      <div className="mb-8 text-center">
        <div className="mb-2 text-5xl">🧳</div>
        <h1 className="text-2xl font-bold text-brand-700">{t("appName")}</h1>
        <p className="mt-1 text-sm text-stone-500">{t("tagline")}</p>
      </div>

      <div className="mb-3 grid grid-cols-2 rounded-xl bg-stone-200/70 p-1 text-sm">
        {(["username", "email"] as const).map((k) => (
          <button
            type="button"
            key={k}
            onClick={() => setTab(k)}
            className={`rounded-lg py-2 font-medium transition ${tab === k ? "bg-white shadow-sm" : "text-stone-600"}`}
          >
            {k === "username" ? t("tabUsername") : t("tabEmail")}
          </button>
        ))}
      </div>

      {tab === "email" ? (
        <EmailForm callbackUrl={callbackUrl} />
      ) : (
        <form onSubmit={onSubmit} className="card space-y-4">
          <div>
            <label className="label" htmlFor="username">
              {t("username")}
            </label>
            <input
              id="username"
              className="input"
              autoComplete="username"
              autoCapitalize="none"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
            />
            {status && !status.allowed && username && (
              <p className="mt-1 text-xs text-amber-600">{t("usernameNotAllowed")}</p>
            )}
          </div>
          {firstLogin && (
            <p className="rounded-lg bg-brand-50 px-3 py-2 text-sm text-brand-700">
              {t("firstLoginHint", { username: username.trim().toLowerCase() })}
            </p>
          )}
          <div>
            <label className="label" htmlFor="password">
              {t("password")}
            </label>
            <input
              id="password"
              type="password"
              className="input"
              autoComplete={firstLogin ? "new-password" : "current-password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              minLength={firstLogin ? 6 : undefined}
              required
            />
          </div>
          {firstLogin && (
            <div>
              <label className="label" htmlFor="confirm">
                {t("confirmPassword")}
              </label>
              <input
                id="confirm"
                type="password"
                className="input"
                autoComplete="new-password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                required
              />
            </div>
          )}
          {error && <p className="text-sm text-red-600">{error}</p>}
          <button className="btn-primary w-full" disabled={busy}>
            {busy ? t("loading") : firstLogin ? t("setPasswordAndLogin") : t("login")}
          </button>
        </form>
      )}

      {githubEnabled && (
        <>
          <div className="my-5 flex items-center gap-3 text-xs text-stone-400">
            <div className="h-px flex-1 bg-stone-200" />
            {t("or")}
            <div className="h-px flex-1 bg-stone-200" />
          </div>
          <button
            className="btn w-full bg-stone-900 text-white hover:bg-stone-800"
            onClick={() => signIn("github", { redirectTo: callbackUrl })}
          >
            <svg viewBox="0 0 16 16" width="18" height="18" fill="currentColor" aria-hidden>
              <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" />
            </svg>
            {t("loginWithGithub")}
          </button>
        </>
      )}
    </main>
  );
}
