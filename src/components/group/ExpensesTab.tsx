"use client";

import Link from "next/link";
import { useI18n } from "@/i18n/I18nProvider";
import { shortDate } from "@/lib/dates";
import { userLabel, type GroupDetail, type Me } from "@/lib/types";
import { Money } from "../Money";
import { useExpenses } from "./useGroupData";

export function ExpensesTab({ group, me }: { group: GroupDetail; me: Me }) {
  const { t, errorText } = useI18n();
  const { data, error } = useExpenses(group.id);

  if (error) return <p className="text-sm text-red-600">{errorText(error.code)}</p>;
  if (!data) return <p className="text-sm text-stone-500">{t("loading")}</p>;
  const batchLink = (
    <div className="flex justify-end">
      <Link href={`/groups/${group.id}/expenses/batch`} className="btn-secondary py-1.5 text-sm">
        ⊞ {t("batchAdd")}
      </Link>
    </div>
  );

  if (data.expenses.length === 0)
    return (
      <div className="space-y-2">
        {batchLink}
        <p className="card text-center text-sm text-stone-500">{t("noExpenses")}</p>
      </div>
    );

  return (
    <div className="space-y-2">
      {batchLink}
      <ul className="space-y-2">
        {data.expenses.map((e) => {
          const myShare = e.shares.find((s) => s.userId === me.id);
          const done = e.owedCount > 0 && e.settledCount === e.owedCount;
          return (
            <li key={e.id}>
              <Link
                href={`/groups/${group.id}/expenses/${e.id}`}
                className="card flex items-center justify-between gap-3 py-3 hover:border-brand-500"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium">{e.title}</p>
                  <p className="text-xs text-stone-500">
                    {shortDate(e.spentAt)} ·{" "}
                    {t("paidBy", { name: e.paidById === me.id ? t("you") : userLabel(e.payer) })}
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="font-semibold">
                    <Money minor={e.amountMinor} currency={e.currency} />
                  </p>
                  <p className="text-xs">
                    {e.owedCount === 0 ? (
                      <span className="text-stone-400">{t("onlyPayerShare")}</span>
                    ) : done ? (
                      <span className="text-brand-600">✓ {t("fullySettled")}</span>
                    ) : (
                      <span className="text-amber-600">
                        {t("settledProgress", { done: e.settledCount, total: e.owedCount })}
                      </span>
                    )}
                    {myShare && e.paidById !== me.id && (
                      <span className="ml-1 text-stone-400">
                        · <Money minor={myShare.amountMinor} currency={e.currency} />
                      </span>
                    )}
                  </p>
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
