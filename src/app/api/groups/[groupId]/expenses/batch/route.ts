import { assertMember, readJson, route } from "@/lib/api";
import { expenseBatchInput } from "@/lib/validators";
import { createExpensesBatch } from "@/server/expenses";

/** Create up to 50 expenses in one go (all-or-nothing). */
export const POST = route<{ groupId: string }>(async ({ req, userId, params }) => {
  await assertMember(params.groupId, userId);
  const { expenses } = expenseBatchInput.parse(await readJson(req));
  const created = await createExpensesBatch(params.groupId, userId, expenses);
  return { count: created.length, expenses: created };
});
