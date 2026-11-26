import { readJson, route } from "@/lib/api";
import { groupInput } from "@/lib/validators";
import { createGroup, listGroupsForUser } from "@/server/groups";
import { pendingForUser } from "@/server/settlements";

export const GET = route(async ({ userId }) => {
  const [groups, pending] = await Promise.all([listGroupsForUser(userId), pendingForUser(userId)]);
  return {
    groups: groups.map((g) => ({
      ...g,
      pendingForMe: pending.filter((p) => p.groupId === g.id && p.toUserId === userId).length,
    })),
  };
});

export const POST = route(async ({ req, userId }) => {
  const input = groupInput.parse(await readJson(req));
  return { group: await createGroup(userId, input) };
});
