"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import useSWR from "swr";
import { useI18n } from "@/i18n/I18nProvider";
import { api, fetcher } from "@/lib/fetcher";
import { dateRange } from "@/lib/dates";
import type { GroupSummary } from "@/lib/types";
import { GroupForm } from "./GroupForm";

export function GroupsHome() {
  const { t, errorText } = useI18n();
  const router = useRouter();
  const { data, error, isLoading } = useSWR<{ groups: GroupSummary[] }>("/api/groups", fetcher);
  const [creating, setCreating] = useState(false);
  const [code, setCode] = useState("");
  const [joinError, setJoinError] = useState<string | null>(null);

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold">{t("myTrips")}</h1>
        {!creating && (
          <button className="btn-primary" onClick={() => setCreating(true)}>
            + {t("newTrip")}
          </button>
        )}
      </div>

      {creating && (
        <div className="card">
          <GroupForm
            submitLabel={t("create")}
            onCancel={() => setCreating(false)}
            onSubmit={async (v) => {
              const { group } = await api<{ group: { id: string } }>("/api/groups", {
                method: "POST",
                json: v,
              });
              router.push(`/groups/${group.id}`);
            }}
          />
        </div>
      )}

      {isLoading && <p className="text-sm text-stone-500">{t("loading")}</p>}
      {error && <p className="text-sm text-red-600">{errorText(error.code)}</p>}
      {data && data.groups.length === 0 && !creating && (
        <div className="card space-y-2 text-center text-sm text-stone-500">
          <p>{t("noTrips")}</p>
          <Link href="/help" className="font-medium text-brand-600">
            {t("helpFirstTime")}
          </Link>
        </div>
      )}

      <ul className="space-y-3">
        {data?.groups.map((g) => (
          <li key={g.id}>
            <Link
              href={`/groups/${g.id}`}
              className="card flex items-center justify-between hover:border-brand-500"
            >
              <div>
                <div className="font-semibold">{g.destination}</div>
                <div className="mt-0.5 text-sm text-stone-500">
                  {[
                    dateRange(g.startDate, g.endDate),
                    t("members", { n: g.memberCount }),
                    t("expensesCount", { n: g.expenseCount }),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </div>
              </div>
              {g.pendingForMe > 0 && (
                <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-medium text-amber-700">
                  {t("pendingBadge", { n: g.pendingForMe })}
                </span>
              )}
            </Link>
          </li>
        ))}
      </ul>

      <form
        className="card flex items-end gap-2"
        onSubmit={async (e) => {
          e.preventDefault();
          setJoinError(null);
          try {
            const { groupId } = await api<{ groupId: string }>(
              `/api/join/${encodeURIComponent(code.trim())}`,
              {
                method: "POST",
              },
            );
            router.push(`/groups/${groupId}`);
          } catch (err) {
            setJoinError(errorText((err as { code?: string }).code));
          }
        }}
      >
        <div className="flex-1">
          <label className="label">{t("joinWithCode")}</label>
          <input
            className="input uppercase"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder={t("inviteCode")}
            required
          />
          {joinError && <p className="mt-1 text-xs text-red-600">{joinError}</p>}
        </div>
        <button className="btn-secondary">{t("join")}</button>
      </form>
    </div>
  );
}
