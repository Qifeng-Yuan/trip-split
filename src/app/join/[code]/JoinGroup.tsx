"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useI18n } from "@/i18n/I18nProvider";
import { api } from "@/lib/fetcher";

export function JoinGroup({ code }: { code: string }) {
  const { t } = useI18n();
  const router = useRouter();
  const [failed, setFailed] = useState(false);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    api<{ groupId: string }>(`/api/join/${encodeURIComponent(code)}`, { method: "POST" })
      .then(({ groupId }) => router.replace(`/groups/${groupId}`))
      .catch(() => setFailed(true));
  }, [code, router]);

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col items-center justify-center gap-4 px-5 text-center">
      <div className="text-5xl">🧳</div>
      {failed ? (
        <>
          <p className="text-stone-600">{t("joinFailed")}</p>
          <Link href="/" className="btn-primary">
            {t("myTrips")}
          </Link>
        </>
      ) : (
        <p className="text-stone-500">{t("joining")}</p>
      )}
    </main>
  );
}
