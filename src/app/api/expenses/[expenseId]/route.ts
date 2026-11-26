import { assertMember, readJson, route } from "@/lib/api";
import { expenseInput } from "@/lib/validators";
import { deleteExpense, getExpense, updateExpense } from "@/server/expenses";

type P = { expenseId: string };

export const GET = route<P>(async ({ userId, params }) => {
  const expense = await getExpense(params.expenseId);
  await assertMember(expense.groupId, userId);
  return { expense };
});

export const PUT = route<P>(async ({ req, userId, params }) => {
  const input = expenseInput.parse(await readJson(req));
  return { expense: await updateExpense(params.expenseId, userId, input) };
});

export const DELETE = route<P>(async ({ userId, params }) => {
  await deleteExpense(params.expenseId, userId);
});
