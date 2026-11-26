import { assertMember, route } from "@/lib/api";
import { groupBalances } from "@/server/settlements";

export const GET = route<{ groupId: string }>(async ({ userId, params }) => {
  await assertMember(params.groupId, userId);
  return groupBalances(params.groupId, userId);
});
