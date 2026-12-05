import NextAuth, { CredentialsSignin, type DefaultSession } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import GitHub from "next-auth/providers/github";
import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { allowedUsernames, isAllowedUsername, normalizeUsername } from "@/lib/usernames";
import { normalizeEmail, isValidEmail } from "@/lib/email";

declare module "next-auth" {
  interface Session {
    user: { id: string; username: string } & DefaultSession["user"];
  }
}

class AuthError extends CredentialsSignin {
  constructor(
    code:
      | "not_allowed"
      | "wrong_password"
      | "weak_password"
      | "invalid_email"
      | "email_taken"
      | "email_not_registered",
  ) {
    super();
    this.code = code;
  }
}

export const MIN_PASSWORD_LENGTH = 6;
export const githubEnabled = Boolean(process.env.AUTH_GITHUB_ID && process.env.AUTH_GITHUB_SECRET);

/**
 * Pick a free username derived from `login`, avoiding taken and whitelisted names.
 * GitHub users get "-gh" suffixes on collision (alice-gh, alice-gh2); email users get numbers.
 */
async function freeUsername(login: string, suffix = ""): Promise<string> {
  const base = (normalizeUsername(login) || "user").slice(0, 24);
  const reserved = new Set(allowedUsernames());
  for (let i = 0; i < 100; i++) {
    const candidate = suffix
      ? i === 0
        ? base
        : i === 1
          ? `${base}-${suffix}`
          : `${base}-${suffix}${i}`
      : i === 0
        ? base
        : `${base}${i + 1}`;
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
    // Email + password, no verification. `mode` is "login" or "register".
    Credentials({
      id: "email",
      name: "Email",
      credentials: { email: {}, password: {}, mode: {}, displayName: {} },
      async authorize(raw) {
        const email = normalizeEmail(String(raw?.email ?? ""));
        const password = String(raw?.password ?? "");
        if (!isValidEmail(email)) throw new AuthError("invalid_email");
        const existing = await db.query.users.findFirst({ where: eq(schema.users.email, email) });

        if (raw?.mode === "register") {
          if (existing) throw new AuthError("email_taken");
          if (password.length < MIN_PASSWORD_LENGTH) throw new AuthError("weak_password");
          const displayName =
            String(raw?.displayName ?? "")
              .trim()
              .slice(0, 40) || email.split("@")[0];
          const [created] = await db
            .insert(schema.users)
            .values({
              username: await freeUsername(email.split("@")[0]),
              displayName,
              email,
              passwordHash: await bcrypt.hash(password, 10),
            })
            .returning();
          return { id: created.id, name: displayName };
        }

        if (!existing?.passwordHash) throw new AuthError("email_not_registered");
        if (!(await bcrypt.compare(password, existing.passwordHash)))
          throw new AuthError("wrong_password");
        return { id: existing.id, name: existing.displayName ?? existing.username };
      },
    }),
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
              username: await freeUsername(login, "gh"),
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
