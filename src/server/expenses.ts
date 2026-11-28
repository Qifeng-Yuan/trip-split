import { and, asc, desc, eq, inArray, isNull, ne } from "drizzle-orm";
import { db, schema, type Tx } from "@/db";
import { HttpError } from "@/lib/api";
import { splitEqually, validateCustomSplit, type ShareInput } from "@/lib/split";
import type { ExpenseInput } from "@/lib/validators";
import { memberIdsOf, publicUserColumns } from "./groups";

const { expenses, expenseShares, settlements, users } = schema;

/** Turn validated input into share rows, checking everyone involved is a group member. */
function buildShares(members: Set<string>, input: ExpenseInput): ShareInput[] {
  if (!members.has(input.paidById)) throw new HttpError(400, "payer_not_member");

  let shares: ShareInput[];
  if (input.splitMode === "EQUAL") {
    const ids = input.participantIds ?? [];
    if (ids.length === 0) throw new HttpError(400, "no_participants");
    shares = splitEqually(input.amountMinor, ids);
  } else {
    shares = (input.shares ?? []).filter((s) => s.amountMinor > 0);
    const err = validateCustomSplit(input.amountMinor, shares);
    if (err) throw new HttpError(400, err.toLowerCase());
  }
  if (shares.some((s) => !members.has(s.userId)))
    throw new HttpError(400, "participant_not_member");
  return shares;
}

async function insertShares(tx: Tx, expenseId: string, shares: ShareInput[]) {
  if (shares.length === 0) return;
  await tx.insert(expenseShares).values(shares.map((s) => ({ ...s, expenseId })));
}

export async function listExpenses(groupId: string) {
  const rows = await db
    .select({
      expense: expenses,
      payer: publicUserColumns,
    })
    .from(expenses)
    .innerJoin(users, eq(users.id, expenses.paidById))
    .where(eq(expenses.groupId, groupId))
    .orderBy(desc(expenses.spentAt), desc(expenses.createdAt));

  const ids = rows.map((r) => r.expense.id);
  const shares = ids.length
    ? await db
        .select({
          expenseId: expenseShares.expenseId,
          userId: expenseShares.userId,
          amountMinor: expenseShares.amountMinor,
          settledAt: expenseShares.settledAt,
          settlementStatus: settlements.status,
        })
        .from(expenseShares)
        .leftJoin(settlements, eq(settlements.id, expenseShares.settlementId))
        .where(inArray(expenseShares.expenseId, ids))
    : [];

  return rows.map(({ expense, payer }) => {
    const mine = shares.filter((s) => s.expenseId === expense.id);
    const owed = mine.filter((s) => s.userId !== expense.paidById && s.amountMinor > 0);
    return {
      ...expense,
      payer,
      shares: mine.map((s) => ({
        userId: s.userId,
        amountMinor: s.amountMinor,
        settled: Boolean(s.settledAt),
        pending: !s.settledAt && s.settlementStatus === "PENDING",
      })),
      owedCount: owed.length,
      settledCount: owed.filter((s) => s.settledAt).length,
    };
  });
}

export async function getExpense(expenseId: string) {
  const expense = await db.query.expenses.findFirst({ where: eq(expenses.id, expenseId) });
  if (!expense) throw new HttpError(404, "expense_not_found");
  const shares = await db
    .select({
      id: expenseShares.id,
      userId: expenseShares.userId,
      amountMinor: expenseShares.amountMinor,
      settledAt: expenseShares.settledAt,
      settledById: expenseShares.settledById,
      settlementId: expenseShares.settlementId,
      settlementStatus: settlements.status,
      user: publicUserColumns,
    })
    .from(expenseShares)
    .innerJoin(users, eq(users.id, expenseShares.userId))
    .leftJoin(settlements, eq(settlements.id, expenseShares.settlementId))
    .where(eq(expenseShares.expenseId, expenseId))
    .orderBy(asc(users.username));
  return {
    ...expense,
    shares: shares.map((s) => ({
      ...s,
      settled: Boolean(s.settledAt),
      pending: !s.settledAt && s.settlementStatus === "PENDING",
      isPayer: s.userId === expense.paidById,
    })),
  };
}

async function insertExpense(
  tx: Tx,
  groupId: string,
  userId: string,
  input: ExpenseInput,
  shares: ShareInput[],
) {
  const [expense] = await tx
    .insert(expenses)
    .values({
      groupId,
      title: input.title,
      amountMinor: input.amountMinor,
      currency: input.currency,
      splitMode: input.splitMode,
      paidById: input.paidById,
      createdById: userId,
      spentAt: input.spentAt,
      note: input.note ?? null,
    })
    .returning();
  await insertShares(tx, expense.id, shares);
  return expense;
}

export async function createExpense(groupId: string, userId: string, input: ExpenseInput) {
  const shares = buildShares(await memberIdsOf(groupId), input);
  return db.transaction((tx) => insertExpense(tx, groupId, userId, input, shares));
}

/**
 * Create several expenses at once. All-or-nothing: if any row is invalid nothing is saved,
 * and the error carries the 0-based `row` index so the UI can point at it.
 */
export async function createExpensesBatch(groupId: string, userId: string, inputs: ExpenseInput[]) {
  const members = await memberIdsOf(groupId);
  const prepared = inputs.map((input, row) => {
    try {
      return { input, shares: buildShares(members, input) };
    } catch (err) {
      if (err instanceof HttpError) throw new HttpError(err.status, err.code, { row });
      throw err;
    }
  });
  return db.transaction(async (tx) => {
    const created = [];
    for (const { input, shares } of prepared) {
      created.push(await insertExpense(tx, groupId, userId, input, shares));
    }
    return created;
  });
}

/** An expense is locked once any owed share is settled or covered by a pending claim. */
async function assertEditable(expenseId: string, paidById: string) {
  const rows = await db
    .select({ settledAt: expenseShares.settledAt, settlementId: expenseShares.settlementId })
    .from(expenseShares)
    .where(and(eq(expenseShares.expenseId, expenseId), ne(expenseShares.userId, paidById)));
  if (rows.some((r) => r.settledAt || r.settlementId)) throw new HttpError(409, "expense_locked");
}

async function loadOwned(expenseId: string, userId: string) {
  const expense = await db.query.expenses.findFirst({ where: eq(expenses.id, expenseId) });
  if (!expense) throw new HttpError(404, "expense_not_found");
  if (expense.createdById !== userId) throw new HttpError(403, "only_publisher");
  return expense;
}

export async function updateExpense(expenseId: string, userId: string, input: ExpenseInput) {
  const expense = await loadOwned(expenseId, userId);
  await assertEditable(expenseId, expense.paidById);
  const shares = buildShares(await memberIdsOf(expense.groupId), input);
  return db.transaction(async (tx) => {
    const [updated] = await tx
      .update(expenses)
      .set({
        title: input.title,
        amountMinor: input.amountMinor,
        currency: input.currency,
        splitMode: input.splitMode,
        paidById: input.paidById,
        spentAt: input.spentAt,
        note: input.note ?? null,
        updatedAt: new Date(),
      })
      .where(eq(expenses.id, expenseId))
      .returning();
    await tx.delete(expenseShares).where(eq(expenseShares.expenseId, expenseId));
    await insertShares(tx, expenseId, shares);
    return updated;
  });
}

export async function deleteExpense(expenseId: string, userId: string) {
  const expense = await loadOwned(expenseId, userId);
  await assertEditable(expenseId, expense.paidById);
  await db.delete(expenses).where(eq(expenses.id, expenseId));
}

/**
 * Tick / untick owed shares. The publisher or the payer may do this, for one participant
 * (`targetUserId`) or for the whole expense. Shares under a pending claim are left alone.
 */
export async function setShareSettled(
  expenseId: string,
  actorId: string,
  settled: boolean,
  targetUserId?: string,
) {
  const expense = await db.query.expenses.findFirst({ where: eq(expenses.id, expenseId) });
  if (!expense) throw new HttpError(404, "expense_not_found");
  if (actorId !== expense.createdById && actorId !== expense.paidById)
    throw new HttpError(403, "only_publisher_or_payer");
  if (targetUserId === expense.paidById) throw new HttpError(400, "payer_share");

  const conditions = [
    eq(expenseShares.expenseId, expenseId),
    ne(expenseShares.userId, expense.paidById),
  ];
  if (targetUserId) conditions.push(eq(expenseShares.userId, targetUserId));

  const rows = await db
    .select({
      id: expenseShares.id,
      settledAt: expenseShares.settledAt,
      status: settlements.status,
    })
    .from(expenseShares)
    .leftJoin(settlements, eq(settlements.id, expenseShares.settlementId))
    .where(and(...conditions));
  if (targetUserId && rows.length === 0) throw new HttpError(404, "share_not_found");

  const pending = rows.filter((r) => !r.settledAt && r.status === "PENDING");
  if (targetUserId && pending.length) throw new HttpError(409, "share_pending");
  const ids = rows.filter((r) => !pending.includes(r)).map((r) => r.id);
  if (ids.length === 0) return { updated: 0 };

  await db
    .update(expenseShares)
    .set(
      settled
        ? { settledAt: new Date(), settledById: actorId }
        : { settledAt: null, settledById: null, settlementId: null },
    )
    .where(
      and(inArray(expenseShares.id, ids), settled ? isNull(expenseShares.settledAt) : undefined),
    );
  return { updated: ids.length };
}
