import { z } from "zod";
import { CURRENCY_CODES } from "./money";

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "expected YYYY-MM-DD");

export const groupInput = z
  .object({
    destination: z.string().trim().min(1).max(80),
    startDate: isoDate.nullable().optional(),
    endDate: isoDate.nullable().optional(),
    defaultCurrency: z.enum(CURRENCY_CODES).default("CNY"),
  })
  .refine((g) => !g.startDate || !g.endDate || g.startDate <= g.endDate, {
    message: "endDate must not be before startDate",
    path: ["endDate"],
  });

export const groupPatch = z.object({
  destination: z.string().trim().min(1).max(80).optional(),
  startDate: isoDate.nullable().optional(),
  endDate: isoDate.nullable().optional(),
  defaultCurrency: z.enum(CURRENCY_CODES).optional(),
});

export const expenseInput = z.object({
  title: z.string().trim().min(1).max(100),
  amountMinor: z.number().int().positive().max(2_000_000_000),
  currency: z.enum(CURRENCY_CODES),
  paidById: z.string().min(1),
  spentAt: isoDate,
  note: z.string().trim().max(500).nullable().optional(),
  splitMode: z.enum(["EQUAL", "CUSTOM"]),
  /** EQUAL: participant ids. */
  participantIds: z.array(z.string().min(1)).optional(),
  /** CUSTOM: explicit amounts per participant. */
  shares: z
    .array(z.object({ userId: z.string().min(1), amountMinor: z.number().int().min(0) }))
    .optional(),
});
export type ExpenseInput = z.infer<typeof expenseInput>;

export const MAX_BATCH = 50;
export const expenseBatchInput = z.object({
  expenses: z.array(expenseInput).min(1).max(MAX_BATCH),
});

export const settleInput = z.object({
  /** Omit to tick / untick the whole expense. */
  userId: z.string().min(1).optional(),
  settled: z.boolean(),
});

export const settlementCreate = z.object({
  counterpartId: z.string().min(1),
  currency: z.enum(CURRENCY_CODES),
});

export const settlementAction = z.object({
  action: z.enum(["confirm", "reject", "cancel"]),
});

export const addMemberInput = z.object({ username: z.string().trim().min(1) });

export const passwordChange = z.object({
  currentPassword: z.string().optional(),
  newPassword: z.string().min(6).max(100),
});
