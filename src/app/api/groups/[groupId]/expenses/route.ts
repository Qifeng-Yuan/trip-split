import { assertMember, readJson, route } from "@/lib/api";
import { expenseInput } from "@/lib/validators";
import { createExpense, listExpenses } from "@/server/expenses";

type P = { groupId: string };

export const GET = route<P>(async ({ userId, params }) => {
  await assertMember(params.groupId, userId);
  return { expenses: await listExpenses(params.groupId) };
});

export const POST = route<P>(async ({ req, userId, params }) => {
  await assertMember(params.groupId, userId);
  const input = expenseInput.parse(await readJson(req));
  return { expense: await createExpense(params.groupId, userId, input) };
});
