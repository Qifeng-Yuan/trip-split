/**
 * Pure balance logic. Everything works per currency — amounts in different currencies
 * are never converted or netted against each other.
 */

export type ShareRow = {
  shareId: string;
  /** Participant who owes this share. */
  debtorId: string;
  /** Payer of the expense, who is owed this share. */
  creditorId: string;
  currency: string;
  amountMinor: number;
  settled: boolean;
  /** Id of a pending "I've paid" claim covering this share, if any. */
  pendingSettlementId: string | null;
};

/** A share counts as open when someone else owes it, it isn't settled and no claim covers it. */
export function isOpen(s: ShareRow): boolean {
  return s.debtorId !== s.creditorId && !s.settled && !s.pendingSettlementId && s.amountMinor > 0;
}

export type PairBalance = {
  counterpartId: string;
  currency: string;
  /** What I owe the counterpart across open shares. */
  iOweMinor: number;
  /** What the counterpart owes me across open shares. */
  theyOweMinor: number;
  /** theyOwe − iOwe. Positive: they should pay me. Negative: I should pay them. */
  netMinor: number;
  /** Open shares in both directions; settling the pair settles exactly these. */
  shareIds: string[];
};

/** Net open balances between `me` and every other user, one entry per (user, currency). */
export function pairBalancesFor(me: string, shares: ShareRow[]): PairBalance[] {
  const map = new Map<string, PairBalance>();
  for (const s of shares) {
    if (!isOpen(s)) continue;
    let counterpartId: string;
    let iOwe = 0;
    let theyOwe = 0;
    if (s.debtorId === me) {
      counterpartId = s.creditorId;
      iOwe = s.amountMinor;
    } else if (s.creditorId === me) {
      counterpartId = s.debtorId;
      theyOwe = s.amountMinor;
    } else continue;
    const key = `${counterpartId}|${s.currency}`;
    const entry =
      map.get(key) ??
      ({
        counterpartId,
        currency: s.currency,
        iOweMinor: 0,
        theyOweMinor: 0,
        netMinor: 0,
        shareIds: [],
      } satisfies PairBalance);
    entry.iOweMinor += iOwe;
    entry.theyOweMinor += theyOwe;
    entry.netMinor = entry.theyOweMinor - entry.iOweMinor;
    entry.shareIds.push(s.shareId);
    map.set(key, entry);
  }
  return [...map.values()].sort(
    (a, b) =>
      a.counterpartId.localeCompare(b.counterpartId) || a.currency.localeCompare(b.currency),
  );
}

export type MemberNet = {
  userId: string;
  currency: string;
  /** Positive: the group owes this member. Negative: this member owes the group. */
  netMinor: number;
};

/** Each member's overall open position per currency (sums to zero within a currency). */
export function memberNets(shares: ShareRow[]): MemberNet[] {
  const map = new Map<string, MemberNet>();
  const bump = (userId: string, currency: string, delta: number) => {
    const key = `${userId}|${currency}`;
    const entry = map.get(key) ?? { userId, currency, netMinor: 0 };
    entry.netMinor += delta;
    map.set(key, entry);
  };
  for (const s of shares) {
    if (!isOpen(s)) continue;
    bump(s.creditorId, s.currency, s.amountMinor);
    bump(s.debtorId, s.currency, -s.amountMinor);
  }
  return [...map.values()].filter((m) => m.netMinor !== 0);
}

export type SpendTotals = {
  userId: string;
  currency: string;
  paidMinor: number;
  consumedMinor: number;
};

/** Lifetime totals (settled or not): how much each member paid and how much was theirs. */
export function spendTotals(
  expenses: { paidById: string; currency: string; amountMinor: number }[],
  shares: { userId: string; currency: string; amountMinor: number }[],
): SpendTotals[] {
  const map = new Map<string, SpendTotals>();
  const get = (userId: string, currency: string) => {
    const key = `${userId}|${currency}`;
    const e = map.get(key) ?? { userId, currency, paidMinor: 0, consumedMinor: 0 };
    map.set(key, e);
    return e;
  };
  for (const e of expenses) get(e.paidById, e.currency).paidMinor += e.amountMinor;
  for (const s of shares) get(s.userId, s.currency).consumedMinor += s.amountMinor;
  return [...map.values()];
}
