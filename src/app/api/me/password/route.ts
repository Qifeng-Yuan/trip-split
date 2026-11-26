import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { HttpError, readJson, route } from "@/lib/api";
import { passwordChange } from "@/lib/validators";

export const POST = route(async ({ req, userId }) => {
  const { currentPassword, newPassword } = passwordChange.parse(await readJson(req));
  const u = await db.query.users.findFirst({ where: eq(schema.users.id, userId) });
  if (!u) throw new HttpError(404, "user_not_found");
  if (!u.passwordHash) throw new HttpError(400, "no_password_login");
  if (!(await bcrypt.compare(currentPassword ?? "", u.passwordHash)))
    throw new HttpError(400, "wrong_password");
  await db
    .update(schema.users)
    .set({ passwordHash: await bcrypt.hash(newPassword, 10) })
    .where(eq(schema.users.id, userId));
});
