"use client";

import { useRouter } from "next/navigation";
import { useI18n } from "@/i18n/I18nProvider";

export function LangToggle({ className = "" }: { className?: string }) {
  const { lang, setLang } = useI18n();
  const router = useRouter();
  return (
    <button
      type="button"
      className={`btn-ghost text-xs ${className}`}
      onClick={() => {
        setLang(lang === "zh" ? "en" : "zh");
        router.refresh();
      }}
      aria-label="Switch language"
    >
      {lang === "zh" ? "EN" : "中文"}
    </button>
  );
}
