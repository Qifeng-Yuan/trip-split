/** Currencies offered in the UI. Amounts are stored as integers in the minor unit. */
export const CURRENCIES = [
  { code: "CNY", symbol: "¥", decimals: 2 },
  { code: "USD", symbol: "$", decimals: 2 },
  { code: "EUR", symbol: "€", decimals: 2 },
  { code: "JPY", symbol: "¥", decimals: 0 },
  { code: "HKD", symbol: "HK$", decimals: 2 },
  { code: "GBP", symbol: "£", decimals: 2 },
  { code: "KRW", symbol: "₩", decimals: 0 },
  { code: "THB", symbol: "฿", decimals: 2 },
  { code: "SGD", symbol: "S$", decimals: 2 },
  { code: "TWD", symbol: "NT$", decimals: 2 },
  { code: "AUD", symbol: "A$", decimals: 2 },
  { code: "CAD", symbol: "C$", decimals: 2 },
  { code: "CHF", symbol: "CHF ", decimals: 2 },
  { code: "MYR", symbol: "RM", decimals: 2 },
  { code: "VND", symbol: "₫", decimals: 0 },
] as const;

export type CurrencyCode = (typeof CURRENCIES)[number]["code"];
export const CURRENCY_CODES = CURRENCIES.map((c) => c.code) as [CurrencyCode, ...CurrencyCode[]];

export function currencyInfo(code: string) {
  return CURRENCIES.find((c) => c.code === code) ?? { code, symbol: `${code} `, decimals: 2 };
}

/** Parse a user-typed amount ("12.5", "1,234.56") into minor units. Returns null if invalid. */
export function parseAmount(input: string, currency: string): number | null {
  const { decimals } = currencyInfo(currency);
  const cleaned = input.replace(/[,\s，]/g, "").trim();
  if (!/^\d+(\.\d+)?$/.test(cleaned)) return null;
  const [whole, frac = ""] = cleaned.split(".");
  if (frac.length > decimals) return null;
  const minor = Number(whole) * 10 ** decimals + Number(frac.padEnd(decimals, "0") || 0);
  return Number.isSafeInteger(minor) ? minor : null;
}

/** Minor units → plain decimal string without symbol, e.g. 12345 CNY → "123.45". */
export function toDecimalString(minor: number, currency: string): string {
  const { decimals } = currencyInfo(currency);
  const sign = minor < 0 ? "-" : "";
  const abs = Math.abs(minor);
  if (decimals === 0) return sign + String(abs);
  const base = 10 ** decimals;
  return `${sign}${Math.floor(abs / base)}.${String(abs % base).padStart(decimals, "0")}`;
}

/** Minor units → display string with symbol and thousands separators. */
export function formatMoney(minor: number, currency: string): string {
  const { symbol } = currencyInfo(currency);
  const [whole, frac] = toDecimalString(Math.abs(minor), currency).split(".");
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${minor < 0 ? "-" : ""}${symbol}${grouped}${frac ? "." + frac : ""}`;
}
