"use client";

import useSWR from "swr";
import { useI18n } from "@/i18n/I18nProvider";
import { fetcher } from "@/lib/fetcher";
import type { ExpenseDetail } from "@/lib/types";
import { ExpenseForm } from "./ExpenseForm";

export function EditExpense({ groupId, expenseId }: { groupId: string; expenseId: string }) {
  const { t, errorText } = useI18n();
  const { data, error } = useSWR<{ expense: ExpenseDetail }>(`/api/expenses/${expenseId}`, fetcher);
  if (error) return <p className="card text-sm text-red-600">{errorText(error.code)}</p>;
  if (!data) return <p className="text-sm text-stone-500">{t("loading")}</p>;
  return <ExpenseForm groupId={groupId} existing={data.expense} />;
}
