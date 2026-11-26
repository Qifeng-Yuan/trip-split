import { assertMember, readJson, route } from "@/lib/api";
import { settlementCreate } from "@/lib/validators";
import { createSettlement } from "@/server/settlements";

export const POST = route<{ groupId: string }>(async ({ req, userId, params }) => {
  await assertMember(params.groupId, userId);
  const { counterpartId, currency } = settlementCreate.parse(await readJson(req));
  return { settlement: await createSettlement(params.groupId, userId, counterpartId, currency) };
});
