import { assertMember, route } from "@/lib/api";
import { removeMember } from "@/server/groups";

/** Leave (own id) or remove a member (creator only). Balances must be settled first. */
export const DELETE = route<{ groupId: string; userId: string }>(async ({ userId, params }) => {
  await assertMember(params.groupId, userId);
  await removeMember(params.groupId, userId, params.userId);
});
