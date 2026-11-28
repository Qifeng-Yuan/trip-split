/**
 * Parse pasted text into draft expenses, one per line:
 *
 *   晚饭 400
 *   打车：86.5 @wyk
 *   门票 ¥240 元
 *   Coffee $12.80
 *
 * The last number on a line is the amount; everything else is the title.
 * An optional `@username` sets the payer.
 */

export type ParsedLine = {
  title: string;
  amount: string;
  payerUsername: string | null;
  currencyHint: string | null;
};

const AMOUNT =
  /([¥￥$€£])?\s*(\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)\s*(元|块|rmb|cny|usd|eur|jpy|円)?\s*$/i;

function currencyFrom(symbol?: string, suffix?: string): string | null {
  const s = (suffix ?? "").toLowerCase();
  if (symbol === "$" || s === "usd") return "USD";
  if (symbol === "€" || s === "eur") return "EUR";
  if (symbol === "£") return "GBP";
  if (s === "jpy" || s === "円") return "JPY";
  if (symbol === "¥" || symbol === "￥" || ["元", "块", "rmb", "cny"].includes(s)) return "CNY";
  return null;
}

export function parseBatchLine(raw: string): ParsedLine | null {
  let line = raw.trim();
  if (!line) return null;

  let payerUsername: string | null = null;
  line = line
    .replace(/@([A-Za-z0-9_-]+)/, (_, u: string) => {
      payerUsername = u.toLowerCase();
      return "";
    })
    .trim();

  const m = line.match(AMOUNT);
  if (!m) return null;
  const amount = m[2].replace(/,/g, "");
  if (Number(amount) <= 0) return null;
  const title = line
    .slice(0, m.index)
    .replace(/[\s:：,，\-–—=]+$/, "")
    .trim();

  return {
    title: title || "",
    amount,
    payerUsername,
    currencyHint: currencyFrom(m[1], m[3]),
  };
}

export function parseBatchText(text: string): { lines: ParsedLine[]; skipped: string[] } {
  const lines: ParsedLine[] = [];
  const skipped: string[] = [];
  for (const raw of text.split(/\r?\n/)) {
    if (!raw.trim()) continue;
    const parsed = parseBatchLine(raw);
    if (parsed) lines.push(parsed);
    else skipped.push(raw.trim());
  }
  return { lines, skipped };
}
