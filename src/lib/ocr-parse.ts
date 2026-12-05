/**
 * Heuristics that turn raw OCR text from a receipt or a WeChat / Alipay payment
 * screenshot into form suggestions. The user always reviews them before submitting.
 */

export type OcrSuggestion = {
  /** Candidate amounts as decimal strings, best guess first. */
  amounts: string[];
  currency: string | null;
  /** ISO date (YYYY-MM-DD) if one was found. */
  date: string | null;
  merchant: string | null;
};

const NUM = String.raw`(-?\d{1,3}(?:[,，]\d{3})*(?:[.．]\d{1,2})?|-?\d+(?:[.．]\d{1,2})?)`;
/** Keywords for the amount actually paid — checked first. */
const STRONG_AMOUNT = new RegExp(
  String.raw`(实付|实收|支付金额|付款金额|应付|grand\s*total|amount\s*paid|paid)[^\d\-]{0,8}` + NUM,
  "gi",
);
const KEYWORD_AMOUNT =
  /(实付|实收|合计|总计|总额|应付|金额|支付金额|付款金额|消费|小计|total|amount|grand\s*total|paid)[^\d\-]{0,8}(-?\d{1,3}(?:[,，]\d{3})*(?:[.．]\d{1,2})?|-?\d+(?:[.．]\d{1,2})?)/gi;
const SIGNED_AMOUNT = /(?:^|\s)[-−—]\s?(\d{1,3}(?:[,，]\d{3})*[.．]\d{2}|\d+[.．]\d{2})(?!\d)/gm;
const SYMBOL_AMOUNT =
  /[¥￥$€£₩฿]\s?(\d{1,3}(?:[,，]\d{3})*(?:[.．]\d{1,2})?|\d+(?:[.．]\d{1,2})?)/g;
const DECIMAL_AMOUNT = /(?<![\d.])(\d{1,3}(?:[,，]\d{3})*[.．]\d{2}|\d+[.．]\d{2})(?![\d.])/g;

function normalizeNumber(raw: string): string {
  return raw
    .replace(/[,，]/g, "")
    .replace("．", ".")
    .replace(/^[-−—]/, "");
}

function pushUnique(list: string[], value: string) {
  const v = normalizeNumber(value);
  if (!/^\d+(\.\d{1,2})?$/.test(v) || Number(v) === 0) return;
  if (!list.includes(v)) list.push(v);
}

export function detectCurrency(text: string): string | null {
  if (/[¥￥]|元|人民币|CNY|RMB/i.test(text)) {
    // ¥ is shared with JPY; prefer JPY only with explicit hints.
    if (/円|JPY|日元/i.test(text)) return "JPY";
    return "CNY";
  }
  if (/円|JPY/i.test(text)) return "JPY";
  if (/HK\$|HKD|港币/i.test(text)) return "HKD";
  if (/€|EUR/i.test(text)) return "EUR";
  if (/£|GBP/i.test(text)) return "GBP";
  if (/₩|KRW|원/i.test(text)) return "KRW";
  if (/฿|THB|บาท/i.test(text)) return "THB";
  if (/\$|USD/i.test(text)) return "USD";
  return null;
}

export function detectDate(text: string): string | null {
  const patterns = [
    /(20\d{2})[-/.年](\d{1,2})[-/.月](\d{1,2})/,
    /(\d{1,2})[/-](\d{1,2})[/-](20\d{2})/, // MM/DD/YYYY
  ];
  const m1 = text.match(patterns[0]);
  if (m1) return toIso(+m1[1], +m1[2], +m1[3]);
  const m2 = text.match(patterns[1]);
  if (m2) return toIso(+m2[3], +m2[1], +m2[2]);
  return null;
}

function toIso(y: number, m: number, d: number): string | null {
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

export function detectMerchant(text: string): string | null {
  const lines = text
    .split(/\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  for (const line of lines) {
    const m = line.match(
      /^(商户全称|商户名称|商户|收款方|商品|店名|门店|merchant|store)[:：\s]*(.+)$/i,
    );
    if (m && m[2].trim().length > 1) return m[2].trim().slice(0, 60);
  }
  // Receipts usually start with the shop name; skip lines that are mostly digits.
  const first = lines.find((l) => l.length >= 2 && !/^[\d\s.:/\-¥￥$]+$/.test(l));
  return first ? first.slice(0, 60) : null;
}

export function parseOcrText(raw: string): OcrSuggestion {
  // Tesseract often inserts spaces between CJK characters; drop them.
  const text = raw.replace(/(?<=[一-鿿])[ \t]+(?=[一-鿿])/g, "");
  const amounts: string[] = [];
  for (const m of text.matchAll(STRONG_AMOUNT)) pushUnique(amounts, m[2]);
  for (const m of text.matchAll(KEYWORD_AMOUNT)) pushUnique(amounts, m[2]);
  for (const m of text.matchAll(SIGNED_AMOUNT)) pushUnique(amounts, m[1]);
  for (const m of text.matchAll(SYMBOL_AMOUNT)) pushUnique(amounts, m[1]);
  const rest: string[] = [];
  for (const m of text.matchAll(DECIMAL_AMOUNT)) pushUnique(rest, m[1]);
  rest.sort((a, b) => Number(b) - Number(a));
  for (const r of rest) if (!amounts.includes(r)) amounts.push(r);

  return {
    amounts: amounts.slice(0, 6),
    currency: detectCurrency(text),
    date: detectDate(text),
    merchant: detectMerchant(text),
  };
}
