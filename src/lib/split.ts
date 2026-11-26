export type ShareInput = { userId: string; amountMinor: number };

/**
 * Split `total` evenly between participants. Leftover minor units go to the first
 * participants in the given order, so the shares always add up to the total exactly.
 */
export function splitEqually(total: number, userIds: string[]): ShareInput[] {
  if (userIds.length === 0) throw new Error("At least one participant is required");
  const unique = [...new Set(userIds)];
  const base = Math.floor(total / unique.length);
  const remainder = total - base * unique.length;
  return unique.map((userId, i) => ({ userId, amountMinor: base + (i < remainder ? 1 : 0) }));
}

export type SplitError =
  "NO_PARTICIPANTS" | "DUPLICATE_PARTICIPANT" | "NEGATIVE_SHARE" | "SUM_MISMATCH";

/** Validate custom amounts: no duplicates, no negatives, and they must sum to the total. */
export function validateCustomSplit(total: number, shares: ShareInput[]): SplitError | null {
  const positive = shares.filter((s) => s.amountMinor !== 0);
  if (positive.length === 0) return "NO_PARTICIPANTS";
  if (new Set(shares.map((s) => s.userId)).size !== shares.length) return "DUPLICATE_PARTICIPANT";
  if (shares.some((s) => s.amountMinor < 0 || !Number.isInteger(s.amountMinor)))
    return "NEGATIVE_SHARE";
  const sum = shares.reduce((acc, s) => acc + s.amountMinor, 0);
  if (sum !== total) return "SUM_MISMATCH";
  return null;
}
