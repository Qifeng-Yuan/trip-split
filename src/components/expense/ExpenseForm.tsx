"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { useSWRConfig } from "swr";
import { useI18n } from "@/i18n/I18nProvider";
import { api } from "@/lib/fetcher";
import { todayIso } from "@/lib/dates";
import { CURRENCIES, formatMoney, parseAmount, toDecimalString } from "@/lib/money";
import { splitEqually } from "@/lib/split";
import { userLabel, type ExpenseDetail } from "@/lib/types";
import { Avatar } from "../Avatar";
import { useGroup, useMe } from "../group/useGroupData";
import { ReceiptScanner } from "./ReceiptScanner";

export function ExpenseForm({ groupId, existing }: { groupId: string; existing?: ExpenseDetail }) {
  const { data } = useGroup(groupId);
  const me = useMe();
  const { t } = useI18n();
  if (!data || !me) return <p className="text-sm text-stone-500">{t("loading")}</p>;
  return <ExpenseFormInner groupId={groupId} group={data.group} meId={me.id} existing={existing} />;
}

function ExpenseFormInner({
  groupId,
  group,
  meId,
  existing,
}: {
  groupId: string;
  group: NonNullable<ReturnType<typeof useGroup>["data"]>["group"];
  meId: string;
  existing?: ExpenseDetail;
}) {
  const { t, errorText } = useI18n();
  const router = useRouter();
  const { mutate } = useSWRConfig();
  const members = group.members;

  const [title, setTitle] = useState(existing?.title ?? "");
  const [currency, setCurrency] = useState(existing?.currency ?? group.defaultCurrency);
  const [amount, setAmount] = useState(
    existing ? toDecimalString(existing.amountMinor, existing.currency) : "",
  );
  const [paidById, setPaidById] = useState(existing?.paidById ?? meId);
  const [spentAt, setSpentAt] = useState(existing?.spentAt?.slice(0, 10) ?? todayIso());
  const [note, setNote] = useState(existing?.note ?? "");
  const [mode, setMode] = useState<"EQUAL" | "CUSTOM">(existing?.splitMode ?? "EQUAL");
  const [participants, setParticipants] = useState<Set<string>>(
    new Set(existing ? existing.shares.map((s) => s.userId) : members.map((m) => m.id)),
  );
  const [custom, setCustom] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      (existing?.splitMode === "CUSTOM" ? existing.shares : []).map((s) => [
        s.userId,
        toDecimalString(s.amountMinor, existing!.currency),
      ]),
    ),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const amountMinor = parseAmount(amount, currency);
  const customMinor = useMemo(
    () =>
      Object.fromEntries(
        members.map((m) => [m.id, custom[m.id] ? parseAmount(custom[m.id], currency) : 0]),
      ) as Record<string, number | null>,
    [custom, members, currency],
  );
  const customSum = Object.values(customMinor).reduce<number>((a, v) => a + (v ?? 0), 0);
  const customInvalid = Object.values(customMinor).some((v) => v === null);

  const equalPreview =
    mode === "EQUAL" && amountMinor && participants.size > 0
      ? splitEqually(amountMinor, [...participants])[participants.size - 1].amountMinor
      : null;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!amountMinor) return setError(errorText("invalid_input"));
    const payload = {
      title,
      amountMinor,
      currency,
      paidById,
      spentAt,
      note: note || null,
      splitMode: mode,
      ...(mode === "EQUAL"
        ? { participantIds: members.filter((m) => participants.has(m.id)).map((m) => m.id) }
        : {
            shares: members
              .map((m) => ({ userId: m.id, amountMinor: customMinor[m.id] ?? 0 }))
              .filter((s) => s.amountMinor > 0),
          }),
    };
    if (mode === "EQUAL" && participants.size === 0) return setError(errorText("no_participants"));
    if (mode === "CUSTOM" && (customInvalid || customSum !== amountMinor))
      return setError(errorText("sum_mismatch"));

    setBusy(true);
    try {
      if (existing) {
        await api(`/api/expenses/${existing.id}`, { method: "PUT", json: payload });
        mutate(`/api/expenses/${existing.id}`);
      } else {
        await api(`/api/groups/${groupId}/expenses`, { method: "POST", json: payload });
      }
      mutate(`/api/groups/${groupId}/expenses`);
      mutate(`/api/groups/${groupId}/balances`);
      router.push(
        existing ? `/groups/${groupId}/expenses/${existing.id}` : `/groups/${groupId}?tab=expenses`,
      );
    } catch (err) {
      setError(errorText((err as { code?: string }).code));
      setBusy(false);
    }
  }

  const toggle = (id: string) => {
    const next = new Set(participants);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setParticipants(next);
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <Link href={`/groups/${groupId}`} className="text-sm text-stone-500 hover:text-stone-800">
        ← {group.destination}
      </Link>
      <div className="flex items-baseline justify-between gap-2">
        <h1 className="text-xl font-bold">{existing ? t("edit") : t("addExpense")}</h1>
        {!existing && (
          <Link href={`/groups/${groupId}/expenses/batch`} className="text-sm text-brand-600">
            {t("batchLink")}
          </Link>
        )}
      </div>

      {!existing && (
        <ReceiptScanner
          onAmount={setAmount}
          onDetected={(s) => {
            if (s.currency && CURRENCIES.some((c) => c.code === s.currency))
              setCurrency(s.currency);
            if (s.date) setSpentAt(s.date);
            if (s.merchant && !title) setTitle(s.merchant);
          }}
        />
      )}

      <div className="card space-y-3">
        <div>
          <label className="label">{t("expenseTitle")}</label>
          <input
            className="input"
            value={title}
            maxLength={100}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={t("expenseTitlePlaceholder")}
            required
          />
        </div>
        <div className="grid grid-cols-[1fr_7rem] gap-3">
          <div>
            <label className="label">{t("amount")}</label>
            <input
              className="input text-lg font-semibold tabular-nums"
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0.00"
              required
            />
            {amount && amountMinor === null && (
              <p className="mt-1 text-xs text-red-600">{t("invalidAmount", { currency })}</p>
            )}
          </div>
          <div>
            <label className="label">{t("currency")}</label>
            <select
              className="input"
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
            >
              {CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label">{t("payer")}</label>
            <select
              className="input"
              value={paidById}
              onChange={(e) => setPaidById(e.target.value)}
            >
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {userLabel(m)}
                  {m.id === meId ? ` (${t("you")})` : ""}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">{t("date")}</label>
            <input
              type="date"
              className="input"
              value={spentAt}
              onChange={(e) => setSpentAt(e.target.value)}
              required
            />
          </div>
        </div>
      </div>

      <div className="card space-y-3">
        <div className="flex items-center justify-between">
          <span className="label mb-0">{t("splitMode")}</span>
          <div className="flex rounded-lg bg-stone-100 p-0.5 text-sm">
            {(["EQUAL", "CUSTOM"] as const).map((m) => (
              <button
                type="button"
                key={m}
                onClick={() => setMode(m)}
                className={`rounded-md px-3 py-1 ${mode === m ? "bg-white font-medium shadow-sm" : "text-stone-500"}`}
              >
                {m === "EQUAL" ? t("splitEqual") : t("splitCustom")}
              </button>
            ))}
          </div>
        </div>

        {mode === "EQUAL" ? (
          <>
            <div className="flex items-center justify-between text-sm">
              <span className="text-stone-500">{t("participants")}</span>
              <button
                type="button"
                className="text-brand-600"
                onClick={() => setParticipants(new Set(members.map((m) => m.id)))}
              >
                {t("selectAll")}
              </button>
            </div>
            <ul className="space-y-1">
              {members.map((m) => (
                <li key={m.id}>
                  <label className="flex cursor-pointer items-center gap-3 rounded-lg px-1 py-1.5 hover:bg-stone-50">
                    <input
                      type="checkbox"
                      className="h-5 w-5 accent-brand-600"
                      checked={participants.has(m.id)}
                      onChange={() => toggle(m.id)}
                    />
                    <Avatar user={m} size={26} />
                    <span className="flex-1">{userLabel(m)}</span>
                  </label>
                </li>
              ))}
            </ul>
            {equalPreview !== null && (
              <p className="text-sm text-stone-500">
                {t("perPerson", { amount: formatMoney(equalPreview, currency) })}
              </p>
            )}
          </>
        ) : (
          <>
            <ul className="space-y-2">
              {members.map((m) => (
                <li key={m.id} className="flex items-center gap-3">
                  <Avatar user={m} size={26} />
                  <span className="flex-1">{userLabel(m)}</span>
                  <input
                    className="input w-32 text-right tabular-nums"
                    inputMode="decimal"
                    placeholder="0"
                    value={custom[m.id] ?? ""}
                    onChange={(e) => setCustom({ ...custom, [m.id]: e.target.value })}
                  />
                </li>
              ))}
            </ul>
            {amountMinor ? (
              <p
                className={`text-sm ${customSum === amountMinor ? "text-brand-600" : "text-amber-600"}`}
              >
                {customSum === amountMinor
                  ? t("customOk")
                  : customSum < amountMinor
                    ? t("customRemaining", {
                        amount: formatMoney(amountMinor - customSum, currency),
                      })
                    : t("customOver", { amount: formatMoney(customSum - amountMinor, currency) })}
              </p>
            ) : null}
          </>
        )}
      </div>

      <div className="card">
        <label className="label">{t("note")}</label>
        <textarea
          className="input"
          rows={2}
          maxLength={500}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}
      <button className="btn-primary w-full py-3 text-base" disabled={busy}>
        {busy ? t("saving") : t("submit")}
      </button>
    </form>
  );
}
