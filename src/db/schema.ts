import { relations } from "drizzle-orm";
import {
  date,
  index,
  integer,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { createId } from "@/lib/id";

const id = () =>
  text("id")
    .primaryKey()
    .$defaultFn(() => createId());
const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

export const users = pgTable("users", {
  id: id(),
  /** Lower-case handle shown in the UI, used for search and username login. */
  username: text("username").notNull().unique(),
  displayName: text("display_name"),
  avatarUrl: text("avatar_url"),
  githubId: text("github_id").unique(),
  /** Lower-cased; set for users who registered with email + password (not verified). */
  email: text("email").unique(),
  /** Null until a whitelisted username logs in for the first time and sets one. */
  passwordHash: text("password_hash"),
  createdAt: createdAt(),
});

export const groups = pgTable("groups", {
  id: id(),
  destination: text("destination").notNull(),
  startDate: date("start_date"),
  endDate: date("end_date"),
  /** ISO 4217 code used as the default for new expenses. */
  defaultCurrency: text("default_currency").notNull().default("CNY"),
  inviteCode: text("invite_code").notNull().unique(),
  createdById: text("created_by_id")
    .notNull()
    .references(() => users.id),
  createdAt: createdAt(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const groupMembers = pgTable(
  "group_members",
  {
    groupId: text("group_id")
      .notNull()
      .references(() => groups.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    joinedAt: timestamp("joined_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.groupId, t.userId] }), index().on(t.userId)],
);

export const splitMode = pgEnum("split_mode", ["EQUAL", "CUSTOM"]);

export const expenses = pgTable(
  "expenses",
  {
    id: id(),
    groupId: text("group_id")
      .notNull()
      .references(() => groups.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    /** Amount in the currency's minor unit (fen / cents; JPY has none). */
    amountMinor: integer("amount_minor").notNull(),
    currency: text("currency").notNull(),
    splitMode: splitMode("split_mode").notNull(),
    paidById: text("paid_by_id")
      .notNull()
      .references(() => users.id),
    createdById: text("created_by_id")
      .notNull()
      .references(() => users.id),
    spentAt: date("spent_at").notNull(),
    note: text("note"),
    createdAt: createdAt(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index().on(t.groupId)],
);

export const settlementStatus = pgEnum("settlement_status", [
  "PENDING",
  "CONFIRMED",
  "REJECTED",
  "CANCELLED",
]);

/**
 * "I've transferred the money" claim between two members for one currency.
 * Covers every unsettled share between the pair (both directions) at claim time.
 */
export const settlements = pgTable(
  "settlements",
  {
    id: id(),
    groupId: text("group_id")
      .notNull()
      .references(() => groups.id, { onDelete: "cascade" }),
    fromUserId: text("from_user_id")
      .notNull()
      .references(() => users.id),
    toUserId: text("to_user_id")
      .notNull()
      .references(() => users.id),
    currency: text("currency").notNull(),
    amountMinor: integer("amount_minor").notNull(),
    status: settlementStatus("status").notNull().default("PENDING"),
    createdAt: createdAt(),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
  },
  (t) => [index().on(t.groupId)],
);

/** One row per participant of an expense. The payer's own share is stored but never owed. */
export const expenseShares = pgTable(
  "expense_shares",
  {
    id: id(),
    expenseId: text("expense_id")
      .notNull()
      .references(() => expenses.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id),
    amountMinor: integer("amount_minor").notNull(),
    settledAt: timestamp("settled_at", { withTimezone: true }),
    settledById: text("settled_by_id").references(() => users.id),
    /** Set while a pending claim covers this share, and kept once it is confirmed. */
    settlementId: text("settlement_id").references(() => settlements.id, {
      onDelete: "set null",
    }),
  },
  (t) => [
    uniqueIndex().on(t.expenseId, t.userId),
    index().on(t.userId),
    index().on(t.settlementId),
  ],
);

export const usersRelations = relations(users, ({ many }) => ({
  memberships: many(groupMembers),
}));

export const groupsRelations = relations(groups, ({ one, many }) => ({
  createdBy: one(users, { fields: [groups.createdById], references: [users.id] }),
  members: many(groupMembers),
  expenses: many(expenses),
  settlements: many(settlements),
}));

export const groupMembersRelations = relations(groupMembers, ({ one }) => ({
  group: one(groups, { fields: [groupMembers.groupId], references: [groups.id] }),
  user: one(users, { fields: [groupMembers.userId], references: [users.id] }),
}));

export const expensesRelations = relations(expenses, ({ one, many }) => ({
  group: one(groups, { fields: [expenses.groupId], references: [groups.id] }),
  paidBy: one(users, {
    fields: [expenses.paidById],
    references: [users.id],
  }),
  createdBy: one(users, {
    fields: [expenses.createdById],
    references: [users.id],
  }),
  shares: many(expenseShares),
}));

export const expenseSharesRelations = relations(expenseShares, ({ one }) => ({
  expense: one(expenses, { fields: [expenseShares.expenseId], references: [expenses.id] }),
  user: one(users, { fields: [expenseShares.userId], references: [users.id] }),
  settlement: one(settlements, {
    fields: [expenseShares.settlementId],
    references: [settlements.id],
  }),
}));

export const settlementsRelations = relations(settlements, ({ one, many }) => ({
  group: one(groups, { fields: [settlements.groupId], references: [groups.id] }),
  fromUser: one(users, {
    fields: [settlements.fromUserId],
    references: [users.id],
  }),
  toUser: one(users, {
    fields: [settlements.toUserId],
    references: [users.id],
  }),
  shares: many(expenseShares),
}));

export type User = typeof users.$inferSelect;
export type Group = typeof groups.$inferSelect;
export type Expense = typeof expenses.$inferSelect;
export type ExpenseShare = typeof expenseShares.$inferSelect;
export type Settlement = typeof settlements.$inferSelect;
