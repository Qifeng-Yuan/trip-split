import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { isAllowedUsername, normalizeUsername } from "@/lib/usernames";

/** Public: lets the login form show "set your password" on a whitelisted name's first login. */
export async function GET(req: Request) {
  const username = normalizeUsername(new URL(req.url).searchParams.get("u") ?? "");
  if (!username || !isAllowedUsername(username)) {
    return NextResponse.json({ allowed: false, hasPassword: false });
  }
  const user = await db.query.users.findFirst({ where: eq(schema.users.username, username) });
  return NextResponse.json({ allowed: true, hasPassword: Boolean(user?.passwordHash) });
}
