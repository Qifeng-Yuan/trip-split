import { readJson, route } from "@/lib/api";
import { settlementAction } from "@/lib/validators";
import { resolveSettlement } from "@/server/settlements";

export const POST = route<{ settlementId: string }>(async ({ req, userId, params }) => {
  const { action } = settlementAction.parse(await readJson(req));
  return resolveSettlement(params.settlementId, userId, action);
});
