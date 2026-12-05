"use client";

import { useState } from "react";
import { signIn } from "next-auth/react";
import { useI18n } from "@/i18n/I18nProvider";

/** Email login / registration. No verification code — registering signs you in right away. */
export function EmailForm({ callbackUrl }: { callbackUrl: string }) {
  const { t, errorText } = useI18n();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const registering = mode === "register";

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (registering && password !== confirm) return setError(t("passwordMismatch"));
    setBusy(true);
    const res = await signIn("email", {
      email,
      password,
      mode,
      displayName: registering ? displayName : "",
      redirect: false,
    });
    setBusy(false);
    if (res?.error) return setError(errorText(res.code ?? "wrong_password"));
    window.location.href = callbackUrl;
  }

  return (
    <form onSubmit={onSubmit} className="card space-y-4">
      <div className="grid grid-cols-2 rounded-lg bg-stone-100 p-0.5 text-sm">
        {(["login", "register"] as const).map((m) => (
          <button
            type="button"
            key={m}
            onClick={() => {
              setMode(m);
              setError(null);
            }}
            className={`rounded-md py-1.5 ${mode === m ? "bg-white font-medium shadow-sm" : "text-stone-500"}`}
          >
            {m === "login" ? t("emailLogin") : t("emailRegister")}
          </button>
        ))}
      </div>
      <div>
        <label className="label" htmlFor="email">
          {t("email")}
        </label>
        <input
          id="email"
          type="email"
          className="input"
          autoComplete="email"
          autoCapitalize="none"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
      </div>
      {registering && (
        <div>
          <label className="label" htmlFor="displayName">
            {t("displayName")}
          </label>
          <input
            id="displayName"
            className="input"
            autoComplete="nickname"
            maxLength={40}
            placeholder={t("displayNamePlaceholder")}
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
          />
        </div>
      )}
      <div>
        <label className="label" htmlFor="email-password">
          {t("password")}
        </label>
        <input
          id="email-password"
          type="password"
          className="input"
          autoComplete={registering ? "new-password" : "current-password"}
          minLength={registering ? 6 : undefined}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
      </div>
      {registering && (
        <div>
          <label className="label" htmlFor="email-confirm">
            {t("confirmPassword")}
          </label>
          <input
            id="email-confirm"
            type="password"
            className="input"
            autoComplete="new-password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            required
          />
          <p className="mt-2 text-xs text-stone-500">{t("emailNoVerifyHint")}</p>
        </div>
      )}
      {error && <p className="text-sm text-red-600">{error}</p>}
      <button className="btn-primary w-full" disabled={busy}>
        {busy ? t("loading") : registering ? t("registerAndLogin") : t("login")}
      </button>
    </form>
  );
}
