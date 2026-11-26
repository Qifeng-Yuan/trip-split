/** "2026-12-01" → "12/01" (or "2026/12/01" when the year differs from now). */
export function shortDate(iso: string | null | undefined): string {
  if (!iso) return "";
  const [y, m, d] = iso.slice(0, 10).split("-");
  return y === String(new Date().getFullYear()) ? `${m}/${d}` : `${y}/${m}/${d}`;
}

export function dateRange(start: string | null, end: string | null): string {
  if (start && end)
    return start === end ? shortDate(start) : `${shortDate(start)} – ${shortDate(end)}`;
  return shortDate(start ?? end);
}

export function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
