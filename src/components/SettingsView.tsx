"use client";

import Link from "next/link";
import { useState } from "react";
import type { Me } from "@/lib/types";
import { useI18n } from "@/i18n/I18nProvider";
import { api } from "@/lib/fetcher";
import { useMe } from "./group/useGroupData";
import { Avatar } from "./Avatar";

export function SettingsView() {
  const { t } = useI18n();
  const me = useMe();
  if (!me) return <p className="text-sm text-stone-500">{t("loading")}</p>;
  return <SettingsInner me={me} />;
}

function SettingsInner({ me }: { me: Me }) {
  const { t, errorText, lang, setLang } = useI18n();
  const [displayName, setDisplayName] = useState(me.displayName ?? me.username);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function run(fn: () => Promise<unknown>) {
    setMsg(null);
    try {
      await fn();
      setMsg({ ok: true, text: t("saved") });
    } catch (err) {
      setMsg({ ok: false, text: errorText((err as { code?: string }).code) });
    }
  }

  return (
    <div className="space-y-4">
      <Link href="/" className="text-sm text-stone-500 hover:text-stone-800">
        ← {t("myTrips")}
      </Link>
      <div className="flex items-center gap-3">
        <Avatar user={me} size={48} />
        <div>
          <h1 className="text-xl font-bold">{me.displayName || me.username}</h1>
          <p className="text-sm text-stone-500">
            @{me.username}
            {me.email && ` · ${me.email}`}
          </p>
        </div>
      </div>

      <Link href="/help" className="card flex items-center justify-between text-sm">
        <span>❓ {t("help")}</span>
        <span className="text-stone-400">›</span>
      </Link>

      {msg && <p className={`text-sm ${msg.ok ? "text-brand-600" : "text-red-600"}`}>{msg.text}</p>}

      <form
        className="card space-y-2"
        onSubmit={(e) => {
          e.preventDefault();
          run(() => api("/api/me", { method: "PATCH", json: { displayName } }));
        }}
      >
        <label className="label">{t("displayName")}</label>
        <div className="flex gap-2">
          <input
            className="input flex-1"
            value={displayName}
            maxLength={40}
            onChange={(e) => setDisplayName(e.target.value)}
          />
          <button className="btn-primary">{t("save")}</button>
        </div>
      </form>

      <div className="card flex items-center justify-between">
        <span className="label mb-0">{t("language")}</span>
        <div className="flex rounded-lg bg-stone-100 p-0.5 text-sm">
          {(["zh", "en"] as const).map((l) => (
            <button
              key={l}
              onClick={() => setLang(l)}
              className={`rounded-md px-3 py-1 ${lang === l ? "bg-white font-medium shadow-sm" : "text-stone-500"}`}
            >
              {l === "zh" ? "中文" : "English"}
            </button>
          ))}
        </div>
      </div>

      {me.hasPassword && (
        <form
          className="card space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            run(async () => {
              await api("/api/me/password", {
                method: "POST",
                json: { currentPassword: current, newPassword: next },
              });
              setCurrent("");
              setNext("");
            });
          }}
        >
          <h2 className="font-semibold">{t("changePassword")}</h2>
          <input
            type="password"
            className="input"
            placeholder={t("currentPassword")}
            autoComplete="current-password"
            value={current}
            onChange={(e) => setCurrent(e.target.value)}
            required
          />
          <input
            type="password"
            className="input"
            placeholder={t("newPassword")}
            autoComplete="new-password"
            minLength={6}
            value={next}
            onChange={(e) => setNext(e.target.value)}
            required
          />
          <button className="btn-primary w-full">{t("save")}</button>
        </form>
      )}
    </div>
  );
}
