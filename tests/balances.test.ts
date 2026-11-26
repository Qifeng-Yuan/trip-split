import { describe, expect, it } from "vitest";
import { memberNets, pairBalancesFor, type ShareRow } from "@/lib/balances";

const row = (
  p: Partial<ShareRow> & Pick<ShareRow, "shareId" | "debtorId" | "creditorId" | "amountMinor">,
): ShareRow => ({
  currency: "CNY",
  settled: false,
  pendingSettlementId: null,
  ...p,
});

// yqf paid 400 dinner for 4 (100 each); wyk paid 90 taxi for yqf/wyk/zyf (30 each); hkw paid $20 for yqf
const shares: ShareRow[] = [
  row({ shareId: "s1", debtorId: "yqf", creditorId: "yqf", amountMinor: 100 }),
  row({ shareId: "s2", debtorId: "wyk", creditorId: "yqf", amountMinor: 100 }),
  row({ shareId: "s3", debtorId: "zyf", creditorId: "yqf", amountMinor: 100 }),
  row({ shareId: "s4", debtorId: "hkw", creditorId: "yqf", amountMinor: 100 }),
  row({ shareId: "s5", debtorId: "yqf", creditorId: "wyk", amountMinor: 30 }),
  row({ shareId: "s6", debtorId: "wyk", creditorId: "wyk", amountMinor: 30 }),
  row({ shareId: "s7", debtorId: "zyf", creditorId: "wyk", amountMinor: 30 }),
  row({ shareId: "s8", debtorId: "yqf", creditorId: "hkw", amountMinor: 2000, currency: "USD" }),
];

describe("pairBalancesFor", () => {
  it("nets both directions per currency", () => {
    const pairs = pairBalancesFor("yqf", shares);
    const wyk = pairs.find((p) => p.counterpartId === "wyk")!;
    expect(wyk.netMinor).toBe(70); // wyk owes yqf 100 − yqf owes wyk 30
    expect(wyk.shareIds.sort()).toEqual(["s2", "s5"]);
    const hkwCny = pairs.find((p) => p.counterpartId === "hkw" && p.currency === "CNY")!;
    const hkwUsd = pairs.find((p) => p.counterpartId === "hkw" && p.currency === "USD")!;
    expect(hkwCny.netMinor).toBe(100);
    expect(hkwUsd.netMinor).toBe(-2000); // no currency conversion
  });

  it("ignores settled and pending shares", () => {
    const changed = shares.map((s) =>
      s.shareId === "s2"
        ? { ...s, settled: true }
        : s.shareId === "s5"
          ? { ...s, pendingSettlementId: "x" }
          : s,
    );
    expect(pairBalancesFor("yqf", changed).find((p) => p.counterpartId === "wyk")).toBeUndefined();
  });
});

describe("memberNets", () => {
  it("sums to zero within each currency", () => {
    const nets = memberNets(shares).filter((n) => n.currency === "CNY");
    expect(nets.reduce((a, n) => a + n.netMinor, 0)).toBe(0);
    expect(nets.find((n) => n.userId === "yqf")!.netMinor).toBe(270);
  });
});
