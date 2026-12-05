export function normalizeEmail(input: string): string {
  return input.trim().toLowerCase();
}

/** Loose shape check — addresses are not verified. */
export function isValidEmail(email: string): boolean {
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}
