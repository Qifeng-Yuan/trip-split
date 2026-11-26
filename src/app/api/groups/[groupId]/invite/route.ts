import { assertMember, route } from "@/lib/api";
import { regenerateInvite } from "@/server/groups";

export const POST = route<{ groupId: string }>(async ({ userId, params }) => {
  await assertMember(params.groupId, userId);
  return regenerateInvite(params.groupId, userId);
});
