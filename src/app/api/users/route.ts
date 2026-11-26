import { route } from "@/lib/api";
import { searchUsers } from "@/server/groups";

export const GET = route(async ({ req }) => {
  const url = new URL(req.url);
  const q = url.searchParams.get("q") ?? "";
  const excludeGroup = url.searchParams.get("excludeGroup") ?? undefined;
  return { users: await searchUsers(q, excludeGroup) };
});
