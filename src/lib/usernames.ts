const DEFAULT_ALLOWED = "yqf,wyk,zyf,hkw";

export function normalizeUsername(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, "");
}

/** Usernames that may register with username + password (env ALLOWED_USERNAMES). */
export function allowedUsernames(): string[] {
  return (process.env.ALLOWED_USERNAMES ?? DEFAULT_ALLOWED)
    .split(",")
    .map(normalizeUsername)
    .filter(Boolean);
}

export function isAllowedUsername(username: string): boolean {
  return allowedUsernames().includes(normalizeUsername(username));
}
