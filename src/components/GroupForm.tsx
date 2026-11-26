"use client";

import { useState } from "react";
import { useI18n } from "@/i18n/I18nProvider";
import { CURRENCIES } from "@/lib/money";

export type GroupFormValues = {
  destination: string;
  startDate: string | null;
  endDate: string | null;
  defaultCurrency: string;
};

export function GroupForm({
  initial,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  initial?: Partial<GroupFormValues>;
  submitLabel: string;
  onSubmit: (v: GroupFormValues) => Promise<void>;
  onCancel?: () => void;
}) {
  const { t, errorText } = useI18n();
  const [v, setV] = useState<GroupFormValues>({
    destination: initial?.destination ?? "",
    startDate: initial?.startDate ?? null,
    endDate: initial?.endDate ?? null,
    defaultCurrency: initial?.defaultCurrency ?? "CNY",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return (
    <form
      className="space-y-3"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError(null);
        try {
          await onSubmit(v);
        } catch (err) {
          setError(errorText((err as { code?: string }).code));
        } finally {
          setBusy(false);
        }
      }}
    >
      <div>
        <label className="label">{t("destination")}</label>
        <input
          className="input"
          value={v.destination}
          onChange={(e) => setV({ ...v, destination: e.target.value })}
          placeholder="Tokyo / 大理 / Iceland"
          maxLength={80}
          required
        />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="label">{t("startDate")}</label>
          <input
            type="date"
            className="input"
            value={v.startDate ?? ""}
            onChange={(e) => setV({ ...v, startDate: e.target.value || null })}
          />
        </div>
        <div>
          <label className="label">{t("endDate")}</label>
          <input
            type="date"
            className="input"
            value={v.endDate ?? ""}
            min={v.startDate ?? undefined}
            onChange={(e) => setV({ ...v, endDate: e.target.value || null })}
          />
        </div>
      </div>
      <div>
        <label className="label">{t("defaultCurrency")}</label>
        <select
          className="input"
          value={v.defaultCurrency}
          onChange={(e) => setV({ ...v, defaultCurrency: e.target.value })}
        >
          {CURRENCIES.map((c) => (
            <option key={c.code} value={c.code}>
              {c.code} {c.symbol.trim()}
            </option>
          ))}
        </select>
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <div className="flex gap-2">
        <button className="btn-primary flex-1" disabled={busy}>
          {busy ? t("saving") : submitLabel}
        </button>
        {onCancel && (
          <button type="button" className="btn-secondary" onClick={onCancel}>
            {t("cancel")}
          </button>
        )}
      </div>
    </form>
  );
}
