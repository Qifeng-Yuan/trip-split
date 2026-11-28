import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { and, eq } from "drizzle-orm";
import { auth } from "@/auth";
import { db, schema } from "@/db";

/** Error with an HTTP status and a stable code the frontend translates. */
export class HttpError extends Error {
  constructor(
    public status: number,
    public code: string,
    /** Extra fields merged into the JSON error body, e.g. `{ row: 2 }`. */
    public extra?: Record<string, unknown>,
  ) {
    super(code);
  }
}

type RouteCtx<P> = { params: Promise<P> };

/** Wraps a route handler: resolves the session user, params, and maps errors to JSON. */
export function route<P = Record<string, string>>(
  fn: (args: { req: Request; userId: string; params: P }) => Promise<unknown>,
) {
  return async (req: Request, ctx: RouteCtx<P>) => {
    try {
      const session = await auth();
      if (!session?.user?.id) throw new HttpError(401, "unauthorized");
      const params = ctx?.params ? await ctx.params : ({} as P);
      const result = await fn({ req, userId: session.user.id, params });
      return NextResponse.json(result ?? { ok: true });
    } catch (err) {
      if (err instanceof HttpError) {
        return NextResponse.json({ error: err.code, ...err.extra }, { status: err.status });
      }
      if (err instanceof ZodError) {
        return NextResponse.json(
          {
            error: "invalid_input",
            details: err.issues.map((i) => i.path.join(".") + ": " + i.message),
          },
          { status: 400 },
        );
      }
      console.error(err);
      return NextResponse.json({ error: "server_error" }, { status: 500 });
    }
  };
}

export async function readJson(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    throw new HttpError(400, "invalid_json");
  }
}

export async function isMember(groupId: string, userId: string): Promise<boolean> {
  const row = await db.query.groupMembers.findFirst({
    where: and(eq(schema.groupMembers.groupId, groupId), eq(schema.groupMembers.userId, userId)),
  });
  return Boolean(row);
}

export async function assertMember(groupId: string, userId: string): Promise<void> {
  if (!(await isMember(groupId, userId))) throw new HttpError(404, "group_not_found");
}
