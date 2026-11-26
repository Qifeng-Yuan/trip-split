import { and, desc, eq, inArray, isNull, ne, or } from "drizzle-orm";
import { db, schema, type Tx } from "@/db";
import { HttpError } from "@/lib/api";
import { memberNets, pairBalancesFor, spendTotals, type ShareRow } from "@/lib/balances";

const { expenses, expenseShares, settlements } = schema;

async function loadShareRows(groupId: string, tx: Tx | typeof db = db): Promise<ShareRow[]> {
  const rows = await tx
    .select({
      shareId: expenseShares.id,
      debtorId: expenseShares.userId,
      creditorId: expenses.paidById,
      currency: expenses.currency,
      amountMinor: expenseShares.amountMinor,
      settledAt: expenseShares.settledAt,
      settlementId: expenseShares.settlementId,
      settlementStatus: settlements.status,
    })
    .from(expenseShares)
    .innerJoin(expenses, eq(expenses.id, expenseShares.expenseId))
    .leftJoin(settlements, eq(settlements.id, expenseShares.settlementId))
    .where(eq(expenses.groupId, groupId));
  return rows.map((r) => ({
    shareId: r.shareId,
    debtorId: r.debtorId,
    creditorId: r.creditorId,
    currency: r.currency,
    amountMinor: r.amountMinor,
    settled: Boolean(r.settledAt),
    pendingSettlementId: !r.settledAt && r.settlementStatus === "PENDING" ? r.settlementId : null,
  }));
}

export async function groupBalances(groupId: string, me: string) {
  const shareRows = await loadShareRows(groupId);
  const expenseRows = await db
    .select({
      paidById: expenses.paidById,
      currency: expenses.currency,
      amountMinor: expenses.amountMinor,
    })
    .from(expenses)
    .where(eq(expenses.groupId, groupId));

  const settlementRows = await db
    .select()
    .from(settlements)
    .where(and(eq(settlements.groupId, groupId), ne(settlements.status, "CANCELLED")))
    .orderBy(desc(settlements.createdAt))
    .limit(50);

  return {
    pairs: pairBalancesFor(me, shareRows).map((p) => ({
      counterpartId: p.counterpartId,
      currency: p.currency,
      iOweMinor: p.iOweMinor,
      theyOweMinor: p.theyOweMinor,
      netMinor: p.netMinor,
    })),
    memberNets: memberNets(shareRows),
    totals: spendTotals(
      expenseRows,
      shareRows.map((s) => ({
        userId: s.debtorId,
        currency: s.currency,
        amountMinor: s.amountMinor,
      })),
    ),
    pending: settlementRows.filter((s) => s.status === "PENDING"),
    history: settlementRows.filter((s) => s.status !== "PENDING").slice(0, 20),
  };
}

/**
 * Settle everything open between `me` and `counterpartId` in one currency.
 * - If I owe money: creates a PENDING claim ("I've transferred") the counterpart must confirm.
 * - If I'm owed money (or it nets to zero): I'm the receiver, so it is settled right away.
 */
export async function createSettlement(
  groupId: string,
  me: string,
  counterpartId: string,
  currency: string,
) {
  if (me === counterpartId) throw new HttpError(400, "self_settlement");
  return db.transaction(async (tx) => {
    const rows = await loadShareRows(groupId, tx);
    const pair = pairBalancesFor(me, rows).find(
      (p) => p.counterpartId === counterpartId && p.currency === currency,
    );
    if (!pair || pair.shareIds.length === 0) throw new HttpError(409, "nothing_to_settle");

    const iOwe = pair.netMinor < 0;
    const [settlement] = await tx
      .insert(settlements)
      .values({
        groupId,
        fromUserId: iOwe ? me : counterpartId,
        toUserId: iOwe ? counterpartId : me,
        currency,
        amountMinor: Math.abs(pair.netMinor),
        status: iOwe ? "PENDING" : "CONFIRMED",
        resolvedAt: iOwe ? null : new Date(),
      })
      .returning();

    await tx
      .update(expenseShares)
      .set(
        iOwe
          ? { settlementId: settlement.id }
          : { settlementId: settlement.id, settledAt: new Date(), settledById: me },
      )
      .where(
        and(
          inArray(expenseShares.id, pair.shareIds),
          isNull(expenseShares.settledAt),
          isNull(expenseShares.settlementId),
        ),
      );
    return settlement;
  });
}

export async function resolveSettlement(
  settlementId: string,
  actorId: string,
  action: "confirm" | "reject" | "cancel",
) {
  const s = await db.query.settlements.findFirst({ where: eq(settlements.id, settlementId) });
  if (!s) throw new HttpError(404, "settlement_not_found");
  if (s.status !== "PENDING") throw new HttpError(409, "settlement_not_pending");
  if (action === "cancel" ? s.fromUserId !== actorId : s.toUserId !== actorId)
    throw new HttpError(403, "not_allowed");

  await db.transaction(async (tx) => {
    const status =
      action === "confirm" ? "CONFIRMED" : action === "reject" ? "REJECTED" : "CANCELLED";
    await tx
      .update(settlements)
      .set({ status, resolvedAt: new Date() })
      .where(eq(settlements.id, settlementId));
    await tx
      .update(expenseShares)
      .set(
        action === "confirm"
          ? { settledAt: new Date(), settledById: actorId }
          : { settlementId: null },
      )
      .where(eq(expenseShares.settlementId, settlementId));
  });
  return { groupId: s.groupId };
}

/** Pending claims waiting on this user, across all their groups (for the home page badge). */
export async function pendingForUser(userId: string) {
  return db
    .select()
    .from(settlements)
    .where(
      and(
        eq(settlements.status, "PENDING"),
        or(eq(settlements.toUserId, userId), eq(settlements.fromUserId, userId)),
      ),
    );
}
