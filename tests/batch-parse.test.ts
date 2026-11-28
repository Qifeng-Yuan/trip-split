import { describe, expect, it } from "vitest";
import { parseBatchLine, parseBatchText } from "@/lib/batch-parse";

describe("parseBatchLine", () => {
  it("splits title and amount", () => {
    expect(parseBatchLine("晚饭 400")).toEqual({
      title: "晚饭",
      amount: "400",
      payerUsername: null,
      currencyHint: null,
    });
  });
  it("handles colons, symbols, suffixes and thousands separators", () => {
    expect(parseBatchLine("打车：86.5")).toMatchObject({ title: "打车", amount: "86.5" });
    expect(parseBatchLine("门票 ¥240 元")).toMatchObject({
      title: "门票",
      amount: "240",
      currencyHint: "CNY",
    });
    expect(parseBatchLine("Hotel $1,280.00")).toMatchObject({
      title: "Hotel",
      amount: "1280.00",
      currencyHint: "USD",
    });
  });
  it("picks up @payer anywhere on the line", () => {
    expect(parseBatchLine("@WYK 烧烤 320")).toMatchObject({
      title: "烧烤",
      amount: "320",
      payerUsername: "wyk",
    });
    expect(parseBatchLine("烧烤 320 @zyf")).toMatchObject({
      title: "烧烤",
      amount: "320",
      payerUsername: "zyf",
    });
  });
  it("uses only the last number as the amount", () => {
    expect(parseBatchLine("7-11 买水 2瓶 12")).toMatchObject({
      title: "7-11 买水 2瓶",
      amount: "12",
    });
  });
  it("rejects lines without an amount", () => {
    expect(parseBatchLine("没有金额")).toBeNull();
    expect(parseBatchLine("免费 0")).toBeNull();
  });
});

describe("parseBatchText", () => {
  it("parses many lines and reports the ones it skipped", () => {
    const r = parseBatchText("晚饭 400\n\n打车 90\n备注一下\n门票 240");
    expect(r.lines.map((l) => l.amount)).toEqual(["400", "90", "240"]);
    expect(r.skipped).toEqual(["备注一下"]);
  });
});
