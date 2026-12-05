"use client";

import Link from "next/link";
import { signOut } from "next-auth/react";
import { useI18n } from "@/i18n/I18nProvider";
import { LangToggle } from "./LangToggle";
import { Avatar } from "./Avatar";

export function Header({
  user,
}: {
  user: { username: string; name?: string | null; image?: string | null };
}) {
  const { t } = useI18n();
  return (
    <header className="sticky top-0 z-20 border-b border-stone-200 bg-white/90 backdrop-blur">
      <div className="mx-auto flex max-w-2xl items-center justify-between px-4 py-2.5">
        <Link href="/" className="flex items-center gap-2 font-semibold text-brand-700">
          <span className="text-xl">🧳</span>
          {t("appName")}
        </Link>
        <div className="flex items-center gap-1">
          <Link href="/help" className="btn-ghost text-xs" title={t("help")}>
            <span className="flex h-5 w-5 items-center justify-center rounded-full border border-stone-400 text-[11px] font-semibold">
              ?
            </span>
            <span className="hidden sm:inline">{t("help")}</span>
          </Link>
          <LangToggle />
          <Link href="/settings" className="btn-ghost" title={t("settings")}>
            <Avatar
              user={{
                username: user.username,
                displayName: user.name ?? null,
                avatarUrl: user.image ?? null,
              }}
              size={26}
            />
          </Link>
          <button className="btn-ghost text-xs" onClick={() => signOut({ redirectTo: "/login" })}>
            {t("logout")}
          </button>
        </div>
      </div>
    </header>
  );
}
