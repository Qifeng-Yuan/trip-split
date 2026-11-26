import { and, asc, desc, eq, isNull, or, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { HttpError } from "@/lib/api";
import { createInviteCode } from "@/lib/id";
import { normalizeUsername } from "@/lib/usernames";
import type { z } from "zod";
import type { groupInput, groupPatch } from "@/lib/validators";

const { groups, groupMembers, users, expenses, expenseShares } = schema;

export const publicUserColumns = {
  id: users.id,
  username: users.username,
  displayName: users.displayName,
  avatarUrl: users.avatarUrl,
};

export async function listGroupsForUser(userId: string) {
  const rows = await db
    .select({
      id: groups.id,
      destination: groups.destination,
      startDate: groups.startDate,
      endDate: groups.endDate,
      defaultCurrency: groups.defaultCurrency,
      memberCount: sql<number>`(select count(*)::int from ${groupMembers} gm where gm.group_id = ${groups.id})`,
      expenseCount: sql<number>`(select count(*)::int from ${expenses} e where e.group_id = ${groups.id})`,
    })
    .from(groups)
    .innerJoin(groupMembers, eq(groupMembers.groupId, groups.id))
    .where(eq(groupMembers.userId, userId))
    .orderBy(desc(groups.startDate), desc(groups.createdAt));
  return rows;
}

export async function createGroup(userId: string, input: z.infer<typeof groupInput>) {
  return db.transaction(async (tx) => {
    const [group] = await tx
      .insert(groups)
      .values({
        destination: input.destination,
        startDate: input.startDate ?? null,
        endDate: input.endDate ?? null,
        defaultCurrency: input.defaultCurrency,
        inviteCode: createInviteCode(),
        createdById: userId,
      })
      .returning();
    await tx.insert(groupMembers).values({ groupId: group.id, userId });
    return group;
  });
}

export async function getGroup(groupId: string) {
  const group = await db.query.groups.findFirst({ where: eq(groups.id, groupId) });
  if (!group) throw new HttpError(404, "group_not_found");
  const members = await db
    .select({ ...publicUserColumns, joinedAt: groupMembers.joinedAt })
    .from(groupMembers)
    .innerJoin(users, eq(users.id, groupMembers.userId))
    .where(eq(groupMembers.groupId, groupId))
    .orderBy(asc(groupMembers.joinedAt));
  return { ...group, members };
}

export async function updateGroup(groupId: string, patch: z.infer<typeof groupPatch>) {
  const current = await db.query.groups.findFirst({ where: eq(groups.id, groupId) });
  if (!current) throw new HttpError(404, "group_not_found");
  const startDate = patch.startDate !== undefined ? patch.startDate : current.startDate;
  const endDate = patch.endDate !== undefined ? patch.endDate : current.endDate;
  if (startDate && endDate && startDate > endDate) throw new HttpError(400, "invalid_dates");
  const [updated] = await db
    .update(groups)
    .set({ ...patch, updatedAt: new Date() })
    .where(eq(groups.id, groupId))
    .returning();
  return updated;
}

export async function addMemberByUsername(groupId: string, rawUsername: string) {
  const username = normalizeUsername(rawUsername);
  const user = await db.query.users.findFirst({ where: eq(users.username, username) });
  if (!user) throw new HttpError(404, "user_not_found");
  await db.insert(groupMembers).values({ groupId, userId: user.id }).onConflictDoNothing();
  return { id: user.id, username: user.username };
}

export async function joinByInviteCode(code: string, userId: string) {
  const group = await db.query.groups.findFirst({
    where: eq(groups.inviteCode, code.trim().toUpperCase()),
  });
  if (!group) throw new HttpError(404, "invite_invalid");
  await db.insert(groupMembers).values({ groupId: group.id, userId }).onConflictDoNothing();
  return { groupId: group.id };
}

export async function regenerateInvite(groupId: string, userId: string) {
  const group = await db.query.groups.findFirst({ where: eq(groups.id, groupId) });
  if (!group) throw new HttpError(404, "group_not_found");
  if (group.createdById !== userId) throw new HttpError(403, "only_creator");
  const [updated] = await db
    .update(groups)
    .set({ inviteCode: createInviteCode() })
    .where(eq(groups.id, groupId))
    .returning();
  return { inviteCode: updated.inviteCode };
}

/** True if the user still owes, or is owed, anything unsettled (or pending) in the group. */
async function hasOpenBalance(groupId: string, userId: string): Promise<boolean> {
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(expenseShares)
    .innerJoin(expenses, eq(expenses.id, expenseShares.expenseId))
    .where(
      and(
        eq(expenses.groupId, groupId),
        isNull(expenseShares.settledAt),
        sql`${expenseShares.userId} <> ${expenses.paidById}`,
        sql`${expenseShares.amountMinor} > 0`,
        or(eq(expenseShares.userId, userId), eq(expenses.paidById, userId)),
      ),
    );
  return row.n > 0;
}

/** Leave the group (self) or remove someone (creator only). Requires a clean balance. */
export async function removeMember(groupId: string, actorId: string, targetId: string) {
  const group = await db.query.groups.findFirst({ where: eq(groups.id, groupId) });
  if (!group) throw new HttpError(404, "group_not_found");
  if (actorId !== targetId && group.createdById !== actorId)
    throw new HttpError(403, "only_creator");
  if (await hasOpenBalance(groupId, targetId)) throw new HttpError(409, "member_has_balance");

  await db.transaction(async (tx) => {
    await tx
      .delete(groupMembers)
      .where(and(eq(groupMembers.groupId, groupId), eq(groupMembers.userId, targetId)));
    const remaining = await tx
      .select({ userId: groupMembers.userId })
      .from(groupMembers)
      .where(eq(groupMembers.groupId, groupId))
      .orderBy(asc(groupMembers.joinedAt));
    if (remaining.length === 0) {
      await tx.delete(groups).where(eq(groups.id, groupId));
    } else if (group.createdById === targetId) {
      // Hand the creator role to the longest-standing member.
      await tx
        .update(groups)
        .set({ createdById: remaining[0].userId })
        .where(eq(groups.id, groupId));
    }
  });
}

export async function deleteGroup(groupId: string, actorId: string) {
  const group = await db.query.groups.findFirst({ where: eq(groups.id, groupId) });
  if (!group) throw new HttpError(404, "group_not_found");
  if (group.createdById !== actorId) throw new HttpError(403, "only_creator");
  await db.delete(groups).where(eq(groups.id, groupId));
}

export async function memberIdsOf(groupId: string): Promise<Set<string>> {
  const rows = await db
    .select({ userId: groupMembers.userId })
    .from(groupMembers)
    .where(eq(groupMembers.groupId, groupId));
  return new Set(rows.map((r) => r.userId));
}

export async function searchUsers(q: string, excludeGroupId?: string) {
  const term = normalizeUsername(q);
  if (!term) return [];
  const exclude = excludeGroupId ? [...(await memberIdsOf(excludeGroupId))] : [];
  const rows = await db
    .select(publicUserColumns)
    .from(users)
    .where(
      or(
        sql`${users.username} ilike ${term + "%"}`,
        sql`${users.displayName} ilike ${"%" + q.trim() + "%"}`,
      ),
    )
    .orderBy(asc(users.username))
    .limit(10);
  return exclude.length ? rows.filter((r) => !exclude.includes(r.id)) : rows;
}
