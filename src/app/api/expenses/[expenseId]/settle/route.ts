import { readJson, route } from "@/lib/api";
import { settleInput } from "@/lib/validators";
import { setShareSettled } from "@/server/expenses";

export const POST = route<{ expenseId: string }>(async ({ req, userId, params }) => {
  const { userId: target, settled } = settleInput.parse(await readJson(req));
  return setShareSettled(params.expenseId, userId, settled, target);
});
