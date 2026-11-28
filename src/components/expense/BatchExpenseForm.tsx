"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { useSWRConfig } from "swr";
import { useI18n } from "@/i18n/I18nProvider";
import { parseBatchText } from "@/lib/batch-parse";
import { shortDate, todayIso } from "@/lib/dates";
import { ApiError, api } from "@/lib/fetcher";
import { CURRENCIES, formatMoney, parseAmount } from "@/lib/money";
import { userLabel, type GroupDetail } from "@/lib/types";
import { MAX_BATCH } from "@/lib/validators";
import { Money } from "../Money";
import { useGroup, useMe } from "../group/useGroupData";
import { recognizeImages } from "./ocr";

type Member = GroupDetail["members"][number];

/** A draft row. `null` overrides mean "use the default". */
type Row = {
  key: number;
  title: string;
  amount: string;
  currency: string | null;
  payerId: string | null;
  spentAt: string | null;
  participants: string[] | null;
  open: boolean;
};

let keySeq = 0;
const nextKey = () => ++keySeq;

type Defaults = { currency: string; payerId: string; spentAt: string; participants: string[] };

export function BatchExpenseForm({ groupId }: { groupId: string }) {
  const { data } = useGroup(groupId);
  const me = useMe();
  const { t } = useI18n();
  if (!data || !me) return <p className="text-sm text-stone-500">{t("loading")}</p>;
  return <BatchInner group={data.group} meId={me.id} />;
}

function ParticipantChips({
  members,
  selected,
  onChange,
}: {
  members: Member[];
  selected: string[];
  onChange: (ids: string[]) => void;
}) {
  const { t } = useI18n();
  const all = selected.length === members.length;
  return (
    <div className="flex flex-wrap gap-1.5">
      <button
        type="button"
        onClick={() => onChange(all ? [] : members.map((m) => m.id))}
        className={`rounded-full border px-3 py-1 text-sm ${all ? "border-brand-600 bg-brand-600 text-white" : "border-stone-300 bg-white text-stone-600"}`}
      >
        {t("everyone")}
      </button>
      {members.map((m) => {
        const on = selected.includes(m.id);
        return (
          <button
            type="button"
            key={m.id}
            onClick={() =>
              onChange(on ? selected.filter((id) => id !== m.id) : [...selected, m.id])
            }
            className={`rounded-full border px-3 py-1 text-sm ${on ? "border-brand-500 bg-brand-50 text-brand-700" : "border-stone-300 bg-white text-stone-400 line-through"}`}
          >
            {userLabel(m)}
          </button>
        );
      })}
    </div>
  );
}

function BatchInner({ group, meId }: { group: GroupDetail; meId: string }) {
  const { t, errorText } = useI18n();
  const router = useRouter();
  const { mutate } = useSWRConfig();
  const members = group.members;
  const fileRef = useRef<HTMLInputElement>(null);

  const [defaults, setDefaults] = useState<Defaults>({
    currency: group.defaultCurrency,
    payerId: meId,
    spentAt: todayIso(),
    participants: members.map((m) => m.id),
  });
  const newRow = (patch: Partial<Row> = {}): Row => ({
    key: nextKey(),
    title: "",
    amount: "",
    currency: null,
    payerId: null,
    spentAt: null,
    participants: null,
    open: false,
    ...patch,
  });
  const [rows, setRows] = useState<Row[]>(() => [newRow(), newRow()]);
  const [paste, setPaste] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [scan, setScan] = useState<{ done: number; total: number } | null>(null);
  const [rowErrors, setRowErrors] = useState<Record<number, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const memberByUsername = new Map(members.map((m) => [m.username, m.id]));
  const nameOf = (id: string) =>
    id === meId ? t("you") : userLabel(members.find((m) => m.id === id));
  const resolve = (r: Row) => ({
    currency: r.currency ?? defaults.currency,
    payerId: r.payerId ?? defaults.payerId,
    spentAt: r.spentAt ?? defaults.spentAt,
    participants: r.participants ?? defaults.participants,
  });

  const update = (key: number, patch: Partial<Row>) => {
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));
    setRowErrors((e) => {
      if (!(key in e)) return e;
      const next = { ...e };
      delete next[key];
      return next;
    });
  };
  /** Append rows, reusing trailing empty rows first. */
  const addRows = (incoming: Row[]) =>
    setRows((rs) => {
      const kept = rs.filter((r) => r.title.trim() || r.amount.trim());
      return [...kept, ...incoming].slice(0, MAX_BATCH);
    });

  function handlePaste() {
    const { lines, skipped } = parseBatchText(paste);
    addRows(
      lines.map((l) =>
        newRow({
          title: l.title,
          amount: l.amount,
          currency: l.currencyHint && l.currencyHint !== defaults.currency ? l.currencyHint : null,
          payerId: (l.payerUsername && memberByUsername.get(l.payerUsername)) || null,
        }),
      ),
    );
    setPaste("");
    setNotice(
      skipped.length
        ? t("batchSkipped", { n: skipped.length, lines: skipped.slice(0, 3).join(" / ") })
        : null,
    );
  }

  async function handleFiles(files: File[]) {
    if (files.length === 0) return;
    setNotice(null);
    setScan({ done: 0, total: files.length });
    try {
      const results = await recognizeImages(files, (done, total) => setScan({ done, total }));
      addRows(
        results.map((r) =>
          newRow({
            title: r?.merchant ?? "",
            amount: r?.amounts[0] ?? "",
            currency:
              r?.currency &&
              r.currency !== defaults.currency &&
              CURRENCIES.some((c) => c.code === r.currency)
                ? r.currency
                : null,
            spentAt: r?.date && r.date !== defaults.spentAt ? r.date : null,
          }),
        ),
      );
    } catch (err) {
      console.error(err);
      setNotice(t("error"));
    } finally {
      setScan(null);
    }
  }

  const filled = rows.filter((r) => r.title.trim() || r.amount.trim());
  const totals = new Map<string, number>();
  for (const r of filled) {
    const cur = resolve(r).currency;
    const minor = parseAmount(r.amount, cur);
    if (minor) totals.set(cur, (totals.get(cur) ?? 0) + minor);
  }

  async function submit() {
    setError(null);
    const errs: Record<number, string> = {};
    const payload = filled.map((r) => {
      const v = resolve(r);
      const amountMinor = parseAmount(r.amount, v.currency);
      if (!amountMinor) errs[r.key] = t("invalidAmount", { currency: v.currency });
      else if (v.participants.length === 0) errs[r.key] = errorText("no_participants");
      return {
        title: r.title.trim() || t("untitled"),
        amountMinor: amountMinor ?? 0,
        currency: v.currency,
        paidById: v.payerId,
        spentAt: v.spentAt,
        splitMode: "EQUAL" as const,
        // Keep group order so leftover cents go to the same people each time.
        participantIds: members.filter((m) => v.participants.includes(m.id)).map((m) => m.id),
      };
    });
    setRowErrors(errs);
    const firstBad = filled.findIndex((r) => errs[r.key]);
    if (firstBad >= 0) {
      const r = filled[firstBad];
      setError(t("batchRowError", { n: rows.indexOf(r) + 1, msg: errs[r.key] }));
      document
        .getElementById(`row-${r.key}`)
        ?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    if (payload.length === 0) return;

    setBusy(true);
    try {
      await api(`/api/groups/${group.id}/expenses/batch`, {
        method: "POST",
        json: { expenses: payload },
      });
      mutate(`/api/groups/${group.id}/expenses`);
      mutate(`/api/groups/${group.id}/balances`);
      mutate("/api/groups");
      router.push(`/groups/${group.id}?tab=expenses`);
    } catch (err) {
      const e = err as ApiError;
      const rowIndex = e.data?.row;
      const row = typeof rowIndex === "number" ? filled[rowIndex] : undefined;
      if (row) {
        setRowErrors({ [row.key]: errorText(e.code) });
        setError(t("batchRowError", { n: rows.indexOf(row) + 1, msg: errorText(e.code) }));
      } else setError(errorText(e.code));
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4 pb-28">
      <Link href={`/groups/${group.id}`} className="text-sm text-stone-500 hover:text-stone-800">
        ← {group.destination}
      </Link>
      <h1 className="text-xl font-bold">{t("batchTitle")}</h1>

      {/* Defaults */}
      <section className="card space-y-3">
        <div>
          <h2 className="font-semibold">{t("batchDefaults")}</h2>
          <p className="text-xs text-stone-500">{t("batchDefaultsHint")}</p>
        </div>
        <div className="grid grid-cols-3 gap-2">
          <div>
            <label className="label text-xs">{t("payer")}</label>
            <select
              className="input px-2 text-sm"
              value={defaults.payerId}
              onChange={(e) => setDefaults({ ...defaults, payerId: e.target.value })}
            >
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {nameOf(m.id)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label text-xs">{t("date")}</label>
            <input
              type="date"
              className="input px-2 text-sm"
              value={defaults.spentAt}
              onChange={(e) => setDefaults({ ...defaults, spentAt: e.target.value || todayIso() })}
            />
          </div>
          <div>
            <label className="label text-xs">{t("currency")}</label>
            <select
              className="input px-2 text-sm"
              value={defaults.currency}
              onChange={(e) => setDefaults({ ...defaults, currency: e.target.value })}
            >
              {CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div>
          <label className="label text-xs">{t("participants")}</label>
          <ParticipantChips
            members={members}
            selected={defaults.participants}
            onChange={(ids) => setDefaults({ ...defaults, participants: ids })}
          />
        </div>
        <p className="text-xs text-stone-400">{t("batchEqualOnly")}</p>
      </section>

      {/* Quick input */}
      <section className="card space-y-3">
        <div>
          <h2 className="font-semibold">{t("batchPasteTitle")}</h2>
          <p className="text-xs text-stone-500">{t("batchPasteHint")}</p>
        </div>
        <textarea
          className="input font-mono text-sm"
          rows={4}
          value={paste}
          onChange={(e) => setPaste(e.target.value)}
          placeholder={t("batchPastePlaceholder")}
        />
        <div className="flex gap-2">
          <button
            type="button"
            className="btn-secondary flex-1"
            disabled={!paste.trim()}
            onClick={handlePaste}
          >
            {t("batchParse")}
          </button>
          <button
            type="button"
            className="btn-secondary flex-1"
            disabled={scan !== null}
            onClick={() => fileRef.current?.click()}
          >
            📷{" "}
            {scan
              ? t("batchScanning", { i: Math.min(scan.done + 1, scan.total), n: scan.total })
              : t("batchScan")}
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => {
              handleFiles(Array.from(e.target.files ?? []).slice(0, MAX_BATCH));
              e.target.value = "";
            }}
          />
        </div>
        <p className="text-xs text-stone-400">{t("batchScanHint")}</p>
        {notice && <p className="text-xs text-amber-600">{notice}</p>}
      </section>

      {/* Rows */}
      <section className="space-y-2">
        <h2 className="font-semibold">{t("batchRows", { n: filled.length })}</h2>
        {rows.length === 0 && (
          <p className="card text-center text-sm text-stone-500">{t("batchEmpty")}</p>
        )}
        {rows.map((r, i) => {
          const v = resolve(r);
          const minor = parseAmount(r.amount, v.currency);
          const each =
            minor && v.participants.length ? Math.floor(minor / v.participants.length) : null;
          const overridden = r.currency || r.payerId || r.spentAt || r.participants;
          return (
            <div
              key={r.key}
              id={`row-${r.key}`}
              className={`card space-y-2 py-3 ${rowErrors[r.key] ? "border-red-300 bg-red-50/40" : ""}`}
            >
              <div className="flex items-center gap-2">
                <span className="w-5 text-center text-xs text-stone-400">{i + 1}</span>
                <input
                  className="input flex-1 py-2"
                  placeholder={t("expenseTitlePlaceholder")}
                  value={r.title}
                  maxLength={100}
                  onChange={(e) => update(r.key, { title: e.target.value })}
                />
                <input
                  className="input w-28 py-2 text-right font-semibold tabular-nums"
                  inputMode="decimal"
                  placeholder="0.00"
                  value={r.amount}
                  onChange={(e) => update(r.key, { amount: e.target.value })}
                />
                <button
                  type="button"
                  className="btn-ghost px-1.5 text-stone-400"
                  aria-label={t("removeRow")}
                  onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))}
                >
                  ✕
                </button>
              </div>
              <div className="flex items-center justify-between gap-2 pl-7 text-xs">
                <span className={overridden ? "text-brand-700" : "text-stone-500"}>
                  {[
                    t("paidBy", { name: nameOf(v.payerId) }),
                    shortDate(v.spentAt),
                    v.currency,
                    v.participants.length === members.length
                      ? t("everyone")
                      : t("peopleSplit", { n: v.participants.length }),
                  ].join(" · ")}
                  {each !== null && (
                    <span className="text-stone-400"> · ≈{formatMoney(each, v.currency)}</span>
                  )}
                </span>
                <button
                  type="button"
                  className="shrink-0 text-brand-600"
                  onClick={() => update(r.key, { open: !r.open })}
                >
                  {r.open ? t("collapse") : t("adjust")}
                </button>
              </div>
              {r.open && (
                <div className="space-y-2 rounded-xl bg-stone-50 p-3">
                  <div className="grid grid-cols-3 gap-2">
                    <select
                      className="input px-2 text-sm"
                      value={v.payerId}
                      onChange={(e) =>
                        update(r.key, {
                          payerId: e.target.value === defaults.payerId ? null : e.target.value,
                        })
                      }
                    >
                      {members.map((m) => (
                        <option key={m.id} value={m.id}>
                          {nameOf(m.id)}
                        </option>
                      ))}
                    </select>
                    <input
                      type="date"
                      className="input px-2 text-sm"
                      value={v.spentAt}
                      onChange={(e) =>
                        update(r.key, {
                          spentAt:
                            !e.target.value || e.target.value === defaults.spentAt
                              ? null
                              : e.target.value,
                        })
                      }
                    />
                    <select
                      className="input px-2 text-sm"
                      value={v.currency}
                      onChange={(e) =>
                        update(r.key, {
                          currency: e.target.value === defaults.currency ? null : e.target.value,
                        })
                      }
                    >
                      {CURRENCIES.map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.code}
                        </option>
                      ))}
                    </select>
                  </div>
                  <ParticipantChips
                    members={members}
                    selected={v.participants}
                    onChange={(ids) => update(r.key, { participants: ids })}
                  />
                </div>
              )}
              {rowErrors[r.key] && <p className="pl-7 text-xs text-red-600">{rowErrors[r.key]}</p>}
            </div>
          );
        })}
        <button
          type="button"
          className="btn-secondary w-full border-dashed"
          disabled={rows.length >= MAX_BATCH}
          onClick={() => setRows((rs) => [...rs, newRow()])}
        >
          {rows.length >= MAX_BATCH ? t("batchTooMany", { n: MAX_BATCH }) : t("addRow")}
        </button>
      </section>

      {/* Sticky footer */}
      <div className="fixed inset-x-0 bottom-0 z-10 border-t border-stone-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-2xl items-center gap-3 px-4 py-3">
          <div className="min-w-0 flex-1 text-sm">
            <span className="text-stone-500">{t("batchTotal")} </span>
            {totals.size === 0 ? (
              <span className="text-stone-400">—</span>
            ) : (
              [...totals].map(([cur, minor], i) => (
                <span key={cur} className="font-semibold">
                  {i > 0 && " + "}
                  <Money minor={minor} currency={cur} />
                </span>
              ))
            )}
            {error && <p className="truncate text-xs text-red-600">{error}</p>}
          </div>
          <button
            className="btn-primary px-5"
            disabled={busy || filled.length === 0}
            onClick={submit}
          >
            {busy ? t("saving") : t("batchSubmit", { n: filled.length })}
          </button>
        </div>
      </div>
    </div>
  );
}
