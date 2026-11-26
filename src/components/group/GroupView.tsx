"use client";

import Link from "next/link";
import { useState } from "react";
import { useSWRConfig } from "swr";
import { useI18n } from "@/i18n/I18nProvider";
import { api } from "@/lib/fetcher";
import { dateRange } from "@/lib/dates";
import { GroupForm } from "../GroupForm";
import { BalancesTab } from "./BalancesTab";
import { ExpensesTab } from "./ExpensesTab";
import { MembersTab } from "./MembersTab";
import { useGroup, useMe } from "./useGroupData";

export type Tab = "balances" | "expenses" | "members";

export function GroupView({ groupId, initialTab }: { groupId: string; initialTab: Tab }) {
  const { t, errorText } = useI18n();
  const { data, error, mutate } = useGroup(groupId);
  const me = useMe();
  const { mutate: globalMutate } = useSWRConfig();
  const [tab, setTab] = useState<Tab>(initialTab);
  const [editing, setEditing] = useState(false);

  if (error) return <p className="card text-sm text-red-600">{errorText(error.code)}</p>;
  if (!data || !me) return <p className="text-sm text-stone-500">{t("loading")}</p>;
  const group = data.group;

  const switchTab = (next: Tab) => {
    setTab(next);
    window.history.replaceState(null, "", `?tab=${next}`);
  };

  return (
    <div className="space-y-4">
      <Link href="/" className="text-sm text-stone-500 hover:text-stone-800">
        ← {t("myTrips")}
      </Link>

      {editing ? (
        <div className="card">
          <GroupForm
            initial={group}
            submitLabel={t("save")}
            onCancel={() => setEditing(false)}
            onSubmit={async (v) => {
              await api(`/api/groups/${groupId}`, { method: "PATCH", json: v });
              await mutate();
              globalMutate("/api/groups");
              setEditing(false);
            }}
          />
        </div>
      ) : (
        <div className="flex items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold">{group.destination}</h1>
            <p className="mt-0.5 text-sm text-stone-500">
              {[
                dateRange(group.startDate, group.endDate),
                t("members", { n: group.members.length }),
                group.defaultCurrency,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </div>
          <button className="btn-ghost text-sm" onClick={() => setEditing(true)}>
            ✎ {t("editTitle")}
          </button>
        </div>
      )}

      <nav className="grid grid-cols-3 rounded-xl bg-stone-200/70 p-1 text-sm">
        {(["balances", "expenses", "members"] as const).map((k) => (
          <button
            key={k}
            onClick={() => switchTab(k)}
            className={`rounded-lg py-2 font-medium transition ${tab === k ? "bg-white shadow-sm" : "text-stone-600"}`}
          >
            {t(k === "balances" ? "tabBalances" : k === "expenses" ? "tabExpenses" : "tabMembers")}
          </button>
        ))}
      </nav>

      {tab === "balances" && <BalancesTab group={group} me={me} />}
      {tab === "expenses" && <ExpensesTab group={group} me={me} />}
      {tab === "members" && <MembersTab group={group} me={me} onChanged={() => mutate()} />}

      <Link
        href={`/groups/${groupId}/expenses/new`}
        className="btn-primary fixed bottom-6 left-1/2 z-10 -translate-x-1/2 rounded-full px-6 py-3 text-base shadow-lg"
      >
        + {t("addExpense")}
      </Link>
    </div>
  );
}
