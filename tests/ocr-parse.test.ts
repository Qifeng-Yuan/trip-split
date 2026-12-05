import { describe, expect, it } from "vitest";
import { parseOcrText } from "@/lib/ocr-parse";

describe("parseOcrText", () => {
  it("reads a WeChat-style payment screenshot", () => {
    const text = `星 巴 克 咖 啡\n-128.00\n当前状态 支付成功\n支付时间 2026年11月20日 14:32:10\n商户全称 上海星巴克咖啡经营有限公司`;
    const r = parseOcrText(text);
    expect(r.amounts[0]).toBe("128.00");
    expect(r.date).toBe("2026-11-20");
    expect(r.merchant).toBe("上海星巴克咖啡经营有限公司");
    expect(r.currency).toBeNull();
  });
  it("prefers keyword amounts on receipts", () => {
    const text = `Joe's Diner\n11/02/2026\nBurger 12.50\nFries 4.00\nTax 1.49\nTotal $17.99`;
    const r = parseOcrText(text);
    expect(r.amounts[0]).toBe("17.99");
    expect(r.currency).toBe("USD");
    expect(r.date).toBe("2026-11-02");
    expect(r.merchant).toBe("Joe's Diner");
  });
  it("handles 实付 with yuan sign", () => {
    const r = parseOcrText("海底捞\n合计 ￥356.00\n优惠 20.00\n实付 ￥336.00");
    expect(r.amounts.slice(0, 2)).toEqual(["336.00", "356.00"]);
    expect(r.currency).toBe("CNY");
  });
});

describe("parseOcrText line handling", () => {
  it("does not glue CJK text across line breaks", () => {
    const r = parseOcrText("海底捞\n合计 ￥356.00");
    expect(r.merchant).toBe("海底捞");
  });
});
