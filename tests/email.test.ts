import { describe, expect, it } from "vitest";
import { isValidEmail, normalizeEmail } from "@/lib/email";

describe("email helpers", () => {
  it("normalizes case and whitespace", () => {
    expect(normalizeEmail("  Alice@Example.COM ")).toBe("alice@example.com");
  });
  it("accepts plausible addresses and rejects junk", () => {
    expect(isValidEmail("a.b+trip@umich.edu")).toBe(true);
    expect(isValidEmail("no-at-sign")).toBe(false);
    expect(isValidEmail("a@b")).toBe(false);
    expect(isValidEmail("a b@c.com")).toBe(false);
  });
});
