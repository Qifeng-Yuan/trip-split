import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { HttpError, readJson, route } from "@/lib/api";

export const GET = route(async ({ userId }) => {
  const u = await db.query.users.findFirst({ where: eq(schema.users.id, userId) });
  if (!u) throw new HttpError(404, "user_not_found");
  return {
    user: {
      id: u.id,
      username: u.username,
      displayName: u.displayName,
      avatarUrl: u.avatarUrl,
      hasPassword: Boolean(u.passwordHash),
      hasGithub: Boolean(u.githubId),
      email: u.email,
    },
  };
});

export const PATCH = route(async ({ req, userId }) => {
  const { displayName } = z
    .object({ displayName: z.string().trim().min(1).max(40) })
    .parse(await readJson(req));
  await db.update(schema.users).set({ displayName }).where(eq(schema.users.id, userId));
});
