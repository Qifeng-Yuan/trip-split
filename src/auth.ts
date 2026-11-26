import NextAuth, { CredentialsSignin, type DefaultSession } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import GitHub from "next-auth/providers/github";
import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { allowedUsernames, isAllowedUsername, normalizeUsername } from "@/lib/usernames";

declare module "next-auth" {
  interface Session {
    user: { id: string; username: string } & DefaultSession["user"];
  }
}

class AuthError extends CredentialsSignin {
  constructor(code: "not_allowed" | "wrong_password" | "weak_password") {
    super();
    this.code = code;
  }
}

export const MIN_PASSWORD_LENGTH = 6;
export const githubEnabled = Boolean(process.env.AUTH_GITHUB_ID && process.env.AUTH_GITHUB_SECRET);

/** Pick a free username for a GitHub user, avoiding taken and whitelisted names. */
async function freeUsername(login: string): Promise<string> {
  const base = normalizeUsername(login) || "user";
  const reserved = new Set(allowedUsernames());
  for (let i = 0; i < 100; i++) {
    const candidate = i === 0 ? base : i === 1 ? `${base}-gh` : `${base}-gh${i}`;
    if (reserved.has(candidate)) continue;
    const taken = await db.query.users.findFirst({ where: eq(schema.users.username, candidate) });
    if (!taken) return candidate;
  }
  return `${base}-${Date.now()}`;
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  session: { strategy: "jwt" },
  pages: { signIn: "/login" },
  trustHost: true,
  providers: [
    ...(githubEnabled ? [GitHub] : []),
    Credentials({
      credentials: { username: {}, password: {} },
      async authorize(raw) {
        const username = normalizeUsername(String(raw?.username ?? ""));
        const password = String(raw?.password ?? "");
        if (!isAllowedUsername(username)) throw new AuthError("not_allowed");

        const existing = await db.query.users.findFirst({
          where: eq(schema.users.username, username),
        });

        // First login for this whitelisted name: whoever logs in first sets the password.
        if (!existing?.passwordHash) {
          if (password.length < MIN_PASSWORD_LENGTH) throw new AuthError("weak_password");
          const passwordHash = await bcrypt.hash(password, 10);
          if (existing) {
            await db
              .update(schema.users)
              .set({ passwordHash })
              .where(eq(schema.users.id, existing.id));
            return { id: existing.id, name: existing.displayName ?? username };
          }
          const [created] = await db
            .insert(schema.users)
            .values({ username, displayName: username, passwordHash })
            .returning();
          return { id: created.id, name: username };
        }

        const ok = await bcrypt.compare(password, existing.passwordHash);
        if (!ok) throw new AuthError("wrong_password");
        return {
          id: existing.id,
          name: existing.displayName ?? username,
          image: existing.avatarUrl,
        };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user, account, profile }) {
      if (account?.provider === "github" && profile) {
        const githubId = String(profile.id);
        let dbUser = await db.query.users.findFirst({ where: eq(schema.users.githubId, githubId) });
        if (!dbUser) {
          const login = String((profile as { login?: string }).login ?? profile.name ?? "user");
          [dbUser] = await db
            .insert(schema.users)
            .values({
              username: await freeUsername(login),
              displayName: profile.name ?? login,
              avatarUrl: (profile as { avatar_url?: string }).avatar_url ?? null,
              githubId,
            })
            .returning();
        }
        token.uid = dbUser.id;
      } else if (user?.id) {
        token.uid = user.id;
      }
      if (token.uid && !token.username) {
        const u = await db.query.users.findFirst({
          where: eq(schema.users.id, token.uid as string),
        });
        if (u) {
          token.username = u.username;
          token.name = u.displayName ?? u.username;
          token.picture = u.avatarUrl;
        }
      }
      return token;
    },
    session({ session, token }) {
      session.user.id = token.uid as string;
      session.user.username = token.username as string;
      return session;
    },
  },
});
