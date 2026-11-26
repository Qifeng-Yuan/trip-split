import { describe, expect, it } from "vitest";
import { formatMoney, parseAmount, toDecimalString } from "@/lib/money";

describe("money", () => {
  it("parses decimal input into minor units", () => {
    expect(parseAmount("12.5", "CNY")).toBe(1250);
    expect(parseAmount("1,234.56", "USD")).toBe(123456);
    expect(parseAmount("300", "JPY")).toBe(300);
  });
  it("rejects invalid input", () => {
    expect(parseAmount("abc", "CNY")).toBeNull();
    expect(parseAmount("1.234", "CNY")).toBeNull();
    expect(parseAmount("1.5", "JPY")).toBeNull();
    expect(parseAmount("-3", "CNY")).toBeNull();
  });
  it("formats", () => {
    expect(toDecimalString(5, "CNY")).toBe("0.05");
    expect(formatMoney(123456, "CNY")).toBe("¥1,234.56");
    expect(formatMoney(-1500, "JPY")).toBe("-¥1,500");
  });
});
