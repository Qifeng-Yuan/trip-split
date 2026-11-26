import { assertMember, readJson, route } from "@/lib/api";
import { addMemberInput } from "@/lib/validators";
import { addMemberByUsername } from "@/server/groups";

export const POST = route<{ groupId: string }>(async ({ req, userId, params }) => {
  await assertMember(params.groupId, userId);
  const { username } = addMemberInput.parse(await readJson(req));
  return { member: await addMemberByUsername(params.groupId, username) };
});
