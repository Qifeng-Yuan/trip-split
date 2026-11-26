"use client";

import { useState } from "react";
import { useSWRConfig } from "swr";
import { useI18n } from "@/i18n/I18nProvider";
import { api } from "@/lib/fetcher";
import { formatMoney } from "@/lib/money";
import { userLabel, type GroupDetail, type Me, type Settlement } from "@/lib/types";
import { Avatar } from "../Avatar";
import { Money } from "../Money";
import { useBalances } from "./useGroupData";

export function BalancesTab({ group, me }: { group: GroupDetail; me: Me }) {
  const { t, errorText } = useI18n();
  const { data, error, mutate } = useBalances(group.id);
  const { mutate: globalMutate } = useSWRConfig();
  const [busy, setBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  if (error) return <p className="text-sm text-red-600">{errorText(error.code)}</p>;
  if (!data) return <p className="text-sm text-stone-500">{t("loading")}</p>;

  const userById = new Map(group.members.map((m) => [m.id, m]));
  const name = (id: string) => (id === me.id ? t("you") : userLabel(userById.get(id)));

  async function run(key: string, fn: () => Promise<unknown>) {
    setBusy(key);
    setActionError(null);
    try {
      await fn();
      await mutate();
      globalMutate(`/api/groups/${group.id}/expenses`);
      globalMutate("/api/groups");
    } catch (err) {
      setActionError(errorText((err as { code?: string }).code));
    } finally {
      setBusy(null);
    }
  }

  const settle = (counterpartId: string, currency: string) =>
    run(`pair-${counterpartId}-${currency}`, () =>
      api(`/api/groups/${group.id}/settlements`, {
        method: "POST",
        json: { counterpartId, currency },
      }),
    );
  const resolve = (s: Settlement, action: "confirm" | "reject" | "cancel") =>
    run(`s-${s.id}`, () => api(`/api/settlements/${s.id}`, { method: "POST", json: { action } }));

  const mine = data.pending.filter((s) => s.toUserId === me.id || s.fromUserId === me.id);
  const others = data.pending.filter((s) => !mine.includes(s));
  const currencies = [...new Set(data.totals.map((x) => x.currency))];

  return (
    <div className="space-y-4">
      {actionError && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{actionError}</p>
      )}

      {mine.length > 0 && (
        <section className="card space-y-3 border-amber-200 bg-amber-50/50">
          <h2 className="font-semibold text-amber-800">{t("pendingTitle")}</h2>
          {mine.map((s) => {
            const amount = formatMoney(s.amountMinor, s.currency);
            const toMe = s.toUserId === me.id;
            return (
              <div key={s.id} className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm">
                  {toMe
                    ? t("pendingToMe", { from: name(s.fromUserId), amount })
                    : t("pendingFromMe", { to: name(s.toUserId), amount })}
                </p>
                <div className="flex gap-2">
                  {toMe ? (
                    <>
                      <button
                        className="btn-primary py-1.5"
                        disabled={!!busy}
                        onClick={() => resolve(s, "confirm")}
                      >
                        {t("confirm")}
                      </button>
                      <button
                        className="btn-secondary py-1.5"
                        disabled={!!busy}
                        onClick={() => resolve(s, "reject")}
                      >
                        {t("reject")}
                      </button>
                    </>
                  ) : (
                    <button
                      className="btn-secondary py-1.5"
                      disabled={!!busy}
                      onClick={() => resolve(s, "cancel")}
                    >
                      {t("cancelClaim")}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </section>
      )}

      <section className="space-y-2">
        {data.pairs.length === 0 && (
          <p className="card text-center text-sm text-stone-500">{t("allSettled")}</p>
        )}
        {data.pairs.map((p) => {
          const other = userById.get(p.counterpartId);
          const key = `pair-${p.counterpartId}-${p.currency}`;
          const label =
            p.netMinor < 0
              ? t("youOwe", { name: name(p.counterpartId) })
              : p.netMinor > 0
                ? t("owesYou", { name: name(p.counterpartId) })
                : t("allSquare", { name: name(p.counterpartId) });
          return (
            <div key={key} className="card flex items-center gap-3">
              <Avatar
                user={other ?? { username: "?", displayName: null, avatarUrl: null }}
                size={40}
              />
              <div className="min-w-0 flex-1">
                <p className="text-sm text-stone-600">{label}</p>
                <p
                  className={`text-xl font-bold ${p.netMinor < 0 ? "text-red-600" : p.netMinor > 0 ? "text-brand-600" : "text-stone-500"}`}
                >
                  <Money minor={Math.abs(p.netMinor)} currency={p.currency} />
                </p>
                {p.iOweMinor > 0 && p.theyOweMinor > 0 && (
                  <p className="text-xs text-stone-400">
                    {t("breakdown", {
                      theyOwe: formatMoney(p.theyOweMinor, p.currency),
                      iOwe: formatMoney(p.iOweMinor, p.currency),
                    })}
                  </p>
                )}
              </div>
              <button
                className={p.netMinor < 0 ? "btn-primary" : "btn-secondary"}
                disabled={!!busy}
                onClick={() => settle(p.counterpartId, p.currency)}
              >
                {busy === key
                  ? "…"
                  : p.netMinor < 0
                    ? t("iPaid")
                    : p.netMinor > 0
                      ? t("markReceived")
                      : t("markSquare")}
              </button>
            </div>
          );
        })}
      </section>

      {others.length > 0 && (
        <section className="space-y-1 text-sm text-stone-500">
          {others.map((s) => (
            <p key={s.id}>
              {t("pendingOthers", {
                from: name(s.fromUserId),
                to: name(s.toUserId),
                amount: formatMoney(s.amountMinor, s.currency),
              })}
            </p>
          ))}
        </section>
      )}

      {currencies.length > 0 && (
        <section className="card">
          <h2 className="mb-3 font-semibold">{t("groupOverview")}</h2>
          {currencies.map((cur) => {
            const rows = data.totals.filter((x) => x.currency === cur);
            const total = rows.reduce((a, r) => a + r.paidMinor, 0);
            return (
              <div key={cur} className="mb-4 last:mb-0">
                <p className="mb-2 text-sm text-stone-500">
                  {t("totalSpent")} ({cur}):{" "}
                  <Money minor={total} currency={cur} className="font-semibold text-stone-800" />
                </p>
                <table className="w-full text-sm">
                  <thead className="text-xs text-stone-400">
                    <tr>
                      <th className="pb-1 text-left font-normal" />
                      <th className="pb-1 text-right font-normal">{t("paidLabel")}</th>
                      <th className="pb-1 text-right font-normal">{t("consumedLabel")}</th>
                      <th className="pb-1 text-right font-normal">{t("netLabel")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {group.members.map((m) => {
                      const r = rows.find((x) => x.userId === m.id);
                      const net =
                        data.memberNets.find((n) => n.userId === m.id && n.currency === cur)
                          ?.netMinor ?? 0;
                      if (!r && net === 0) return null;
                      return (
                        <tr key={m.id} className="border-t border-stone-100">
                          <td className="py-1.5">
                            {m.id === me.id ? `${userLabel(m)} (${t("you")})` : userLabel(m)}
                          </td>
                          <td className="text-right">
                            <Money minor={r?.paidMinor ?? 0} currency={cur} />
                          </td>
                          <td className="text-right">
                            <Money minor={r?.consumedMinor ?? 0} currency={cur} />
                          </td>
                          <td
                            className={`text-right font-medium ${net > 0 ? "text-brand-600" : net < 0 ? "text-red-600" : "text-stone-400"}`}
                          >
                            {net > 0 ? "+" : ""}
                            <Money minor={net} currency={cur} />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            );
          })}
        </section>
      )}

      {data.history.length > 0 && (
        <section className="card">
          <h2 className="mb-2 font-semibold">{t("history")}</h2>
          <ul className="space-y-1 text-sm">
            {data.history.map((s) => (
              <li key={s.id} className="flex justify-between gap-2">
                <span>
                  {t("historyItem", {
                    from: name(s.fromUserId),
                    to: name(s.toUserId),
                    amount: formatMoney(s.amountMinor, s.currency),
                  })}
                </span>
                <span className={s.status === "CONFIRMED" ? "text-brand-600" : "text-stone-400"}>
                  {s.status === "CONFIRMED" ? t("statusConfirmed") : t("statusRejected")} ·{" "}
                  {new Date(s.createdAt).toLocaleDateString()}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
