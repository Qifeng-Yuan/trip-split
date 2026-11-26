"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import useSWR, { useSWRConfig } from "swr";
import { useI18n } from "@/i18n/I18nProvider";
import { api, fetcher } from "@/lib/fetcher";
import { shortDate } from "@/lib/dates";
import { userLabel, type ExpenseDetail } from "@/lib/types";
import { Avatar } from "../Avatar";
import { Money } from "../Money";
import { useGroup, useMe } from "../group/useGroupData";

export function ExpenseDetailView({ groupId, expenseId }: { groupId: string; expenseId: string }) {
  const { t, errorText } = useI18n();
  const router = useRouter();
  const { mutate: globalMutate } = useSWRConfig();
  const me = useMe();
  const { data: groupData } = useGroup(groupId);
  const { data, error, mutate } = useSWR<{ expense: ExpenseDetail }>(
    `/api/expenses/${expenseId}`,
    fetcher,
  );
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  if (error) return <p className="card text-sm text-red-600">{errorText(error.code)}</p>;
  if (!data || !me || !groupData) return <p className="text-sm text-stone-500">{t("loading")}</p>;

  const e = data.expense;
  const members = new Map(groupData.group.members.map((m) => [m.id, m]));
  const payer = members.get(e.paidById) ?? e.shares.find((s) => s.userId === e.paidById)?.user;
  const creator = members.get(e.createdById);
  const canTick = me.id === e.createdById || me.id === e.paidById;
  const isPublisher = me.id === e.createdById;
  const owed = e.shares.filter((s) => !s.isPayer);
  const locked = owed.some((s) => s.settled || s.pending);
  const allSettled = owed.length > 0 && owed.every((s) => s.settled);

  async function run(fn: () => Promise<unknown>) {
    setBusy(true);
    setActionError(null);
    try {
      await fn();
      await mutate();
      globalMutate(`/api/groups/${groupId}/expenses`);
      globalMutate(`/api/groups/${groupId}/balances`);
    } catch (err) {
      setActionError(errorText((err as { code?: string }).code));
    } finally {
      setBusy(false);
    }
  }

  const tick = (settled: boolean, userId?: string) =>
    run(() =>
      api(`/api/expenses/${expenseId}/settle`, { method: "POST", json: { settled, userId } }),
    );

  return (
    <div className="space-y-4">
      <Link
        href={`/groups/${groupId}?tab=expenses`}
        className="text-sm text-stone-500 hover:text-stone-800"
      >
        ← {groupData.group.destination}
      </Link>

      <div className="card">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold">{e.title}</h1>
            <p className="mt-0.5 text-sm text-stone-500">
              {shortDate(e.spentAt)} · {t("paidBy", { name: userLabel(payer) })}
            </p>
            {e.createdById !== e.paidById && (
              <p className="text-xs text-stone-400">
                {t("createdBy", { name: userLabel(creator) })}
              </p>
            )}
          </div>
          <p className="text-2xl font-bold">
            <Money minor={e.amountMinor} currency={e.currency} />
          </p>
        </div>
        {e.note && (
          <p className="mt-3 whitespace-pre-wrap rounded-lg bg-stone-50 p-2 text-sm text-stone-600">
            {e.note}
          </p>
        )}
      </div>

      <div className="card">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="font-semibold">
            {t("shares")} · {e.splitMode === "EQUAL" ? t("splitEqual") : t("splitCustom")}
          </h2>
          {canTick && owed.length > 0 && (
            <button
              className="text-sm text-brand-600 disabled:opacity-50"
              disabled={busy}
              onClick={() => tick(!allSettled)}
            >
              {allSettled ? t("untickAll") : t("tickAll")}
            </button>
          )}
        </div>
        <ul className="divide-y divide-stone-100">
          {e.shares.map((s) => (
            <li key={s.id} className="flex items-center gap-3 py-2.5">
              {canTick && !s.isPayer ? (
                <input
                  type="checkbox"
                  className="h-5 w-5 accent-brand-600"
                  checked={s.settled}
                  disabled={busy || s.pending}
                  onChange={(ev) => tick(ev.target.checked, s.userId)}
                  aria-label={t("settledMark")}
                />
              ) : (
                <span className="w-5" />
              )}
              <Avatar user={s.user} size={28} />
              <span className="flex-1">
                {userLabel(s.user)}
                {s.userId === me.id && <span className="text-stone-400"> ({t("you")})</span>}
              </span>
              <Money minor={s.amountMinor} currency={e.currency} className="font-medium" />
              <span
                className={`w-14 text-right text-xs ${
                  s.isPayer
                    ? "text-stone-400"
                    : s.settled
                      ? "text-brand-600"
                      : s.pending
                        ? "text-amber-600"
                        : "text-red-500"
                }`}
              >
                {s.isPayer
                  ? t("payerSelf")
                  : s.settled
                    ? t("settledMark")
                    : s.pending
                      ? t("pendingMark")
                      : t("unsettledMark")}
              </span>
            </li>
          ))}
        </ul>
      </div>

      {actionError && <p className="text-sm text-red-600">{actionError}</p>}

      {isPublisher && (
        <div className="space-y-2">
          {locked && <p className="text-xs text-stone-500">{t("lockedHint")}</p>}
          <div className="flex gap-2">
            <Link
              href={`/groups/${groupId}/expenses/${expenseId}/edit`}
              className={`btn-secondary flex-1 ${locked ? "pointer-events-none opacity-50" : ""}`}
              aria-disabled={locked}
            >
              {t("edit")}
            </Link>
            <button
              className="btn-danger flex-1"
              disabled={locked || busy}
              onClick={() =>
                confirm(t("deleteConfirm")) &&
                run(async () => {
                  await api(`/api/expenses/${expenseId}`, { method: "DELETE" });
                  router.push(`/groups/${groupId}?tab=expenses`);
                })
              }
            >
              {t("delete")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
