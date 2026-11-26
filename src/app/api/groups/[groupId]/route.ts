import { assertMember, readJson, route } from "@/lib/api";
import { groupPatch } from "@/lib/validators";
import { deleteGroup, getGroup, updateGroup } from "@/server/groups";

type P = { groupId: string };

export const GET = route<P>(async ({ userId, params }) => {
  await assertMember(params.groupId, userId);
  return { group: await getGroup(params.groupId) };
});

/** Any member may edit the title (destination / dates) and default currency. */
export const PATCH = route<P>(async ({ req, userId, params }) => {
  await assertMember(params.groupId, userId);
  const patch = groupPatch.parse(await readJson(req));
  return { group: await updateGroup(params.groupId, patch) };
});

export const DELETE = route<P>(async ({ userId, params }) => {
  await assertMember(params.groupId, userId);
  await deleteGroup(params.groupId, userId);
});
