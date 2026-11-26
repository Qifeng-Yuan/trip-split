import { describe, expect, it } from "vitest";
import { splitEqually, validateCustomSplit } from "@/lib/split";

describe("splitEqually", () => {
  it("distributes leftover cents to the first participants", () => {
    const shares = splitEqually(1000, ["a", "b", "c"]);
    expect(shares.map((s) => s.amountMinor)).toEqual([334, 333, 333]);
    expect(shares.reduce((x, s) => x + s.amountMinor, 0)).toBe(1000);
  });
  it("dedupes participants", () => {
    expect(splitEqually(100, ["a", "a", "b"])).toHaveLength(2);
  });
});

describe("validateCustomSplit", () => {
  it("accepts amounts that sum to the total", () => {
    expect(
      validateCustomSplit(1000, [
        { userId: "a", amountMinor: 700 },
        { userId: "b", amountMinor: 300 },
      ]),
    ).toBeNull();
  });
  it("rejects mismatched sums", () => {
    expect(validateCustomSplit(1000, [{ userId: "a", amountMinor: 700 }])).toBe("SUM_MISMATCH");
  });
});
