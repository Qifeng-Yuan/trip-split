import { route } from "@/lib/api";
import { joinByInviteCode } from "@/server/groups";

export const POST = route<{ code: string }>(async ({ userId, params }) =>
  joinByInviteCode(params.code, userId),
);
