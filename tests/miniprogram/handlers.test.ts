import { beforeEach, describe, expect, it } from "vitest";
const { createHandlers } = require("../../miniprogram-app/cloudfunctions/api/handlers.js");
import { createMemoryRepo } from "./memory-repo";

type H = Record<string, (openid: string, p?: any) => Promise<any>>;
let h: H;
let repo: ReturnType<typeof createMemoryRepo>;
let gid: string;
const [A, B, C, D] = ["oA", "oB", "oC", "oD"];

const expectError = async (p: Promise<unknown>, code: string, extra?: object) => {
  await expect(p).rejects.toMatchObject({
    code,
    ...(extra ? { extra: expect.objectContaining(extra) } : {}),
  });
};
const exp = (over: Record<string, unknown> = {}) => ({
  title: "晚饭",
  amountMinor: 40000,
  currency: "CNY",
  paidBy: A,
  spentAt: "2026-12-20",
  splitMode: "EQUAL",
  participantIds: [A, B, C, D],
  ...over,
});
const pair = (b: any, who: string, cur = "CNY") =>
  b.pairs.find((p: any) => p.counterpartId === who && p.currency === cur)?.netMinor;

beforeEach(async () => {
  repo = createMemoryRepo();
  let n = 0;
  h = createHandlers(repo, {
    now: () => new Date(Date.UTC(2026, 11, 1, 0, 0, n++)).toISOString(),
    randomCode: () => "CODE" + n,
    ocr: async () => "海底捞\n合计 ￥356.00\n实付 ￥336.00\n2026年12月20日",
  });
  for (const u of [A, B, C, D]) await h.login(u);
  await h.updateProfile(A, { nickname: "yqf" });
  gid = (
    await h.createGroup(A, {
      destination: "东京",
      startDate: "2026-12-20",
      endDate: "2026-12-27",
      defaultCurrency: "JPY",
    })
  ).groupId;
  const { group } = await h.getGroup(A, { groupId: gid });
  for (const u of [B, C, D]) await h.joinGroup(u, { code: group.inviteCode.toLowerCase() });
});

describe("profile & groups", () => {
  it("flags users without a nickname", async () => {
    expect((await h.login(B)).needsProfile).toBe(true);
    expect((await h.login(A)).needsProfile).toBe(false);
  });
  it("joins by invite code and lists members in join order", async () => {
    const { group } = await h.getGroup(B, { groupId: gid });
    expect(group.members.map((m: any) => m.id)).toEqual([A, B, C, D]);
    expect(group.members[0].nickname).toBe("yqf");
    expect((await h.listGroups(C)).groups[0]).toMatchObject({
      destination: "东京",
      memberCount: 4,
    });
  });
  it("hides groups from non-members and rejects bad invite codes", async () => {
    await expectError(h.getGroup("oX", { groupId: gid }), "group_not_found");
    await expectError(h.joinGroup("oX", { code: "NOPE" }), "invite_invalid");
  });
  it("lets any member edit the title but only the creator delete", async () => {
    await h.updateGroup(B, { groupId: gid, destination: "东京+大阪" });
    expect((await h.getGroup(A, { groupId: gid })).group.destination).toBe("东京+大阪");
    await expectError(h.updateGroup(B, { groupId: gid, startDate: "2026-12-30" }), "invalid_dates");
    await expectError(h.deleteGroup(B, { groupId: gid }), "only_creator");
  });
});

describe("expenses & balances", () => {
  beforeEach(async () => {
    await h.createExpense(A, { groupId: gid, expense: exp() });
    await h.createExpense(B, {
      groupId: gid,
      expense: exp({ title: "打车", amountMinor: 9000, paidBy: B, participantIds: [A, B, C] }),
    });
    // A records an expense paid by D, custom split, in USD
    await h.createExpense(A, {
      groupId: gid,
      expense: exp({
        title: "Ticket",
        amountMinor: 2000,
        currency: "USD",
        paidBy: D,
        splitMode: "CUSTOM",
        participantIds: undefined,
        shares: [{ userId: A, amountMinor: 2000 }],
      }),
    });
  });

  it("nets pairs per currency", async () => {
    const b = await h.balances(A, { groupId: gid });
    expect(pair(b, B)).toBe(7000);
    expect(pair(b, C)).toBe(10000);
    expect(pair(b, D)).toBe(10000);
    expect(pair(b, D, "USD")).toBe(-2000);
    const cny = b.memberNets.filter((n: any) => n.currency === "CNY");
    expect(cny.reduce((s: number, n: any) => s + n.netMinor, 0)).toBe(0);
  });

  it("validates splits and membership", async () => {
    await expectError(
      h.createExpense(A, {
        groupId: gid,
        expense: exp({
          splitMode: "CUSTOM",
          participantIds: undefined,
          shares: [{ userId: B, amountMinor: 1 }],
        }),
      }),
      "sum_mismatch",
    );
    await expectError(
      h.createExpense(A, { groupId: gid, expense: exp({ participantIds: ["oX"] }) }),
      "participant_not_member",
    );
    await expectError(
      h.createExpense(A, { groupId: gid, expense: exp({ paidBy: "oX" }) }),
      "payer_not_member",
    );
    await expectError(
      h.createExpense(A, { groupId: gid, expense: exp({ amountMinor: 1.5 }) }),
      "invalid_input",
    );
  });

  it("claim → confirm settles both directions", async () => {
    const { settlementId, status } = await h.createSettlement(B, {
      groupId: gid,
      counterpartId: A,
      currency: "CNY",
    });
    expect(status).toBe("PENDING");
    let b = await h.balances(A, { groupId: gid });
    expect(pair(b, B)).toBeUndefined();
    expect(b.pending).toHaveLength(1);
    expect((await h.listGroups(A)).groups[0].pendingForMe).toBe(1);
    await expectError(h.resolveSettlement(B, { settlementId, action: "confirm" }), "not_allowed");
    await h.resolveSettlement(A, { settlementId, action: "confirm" });
    b = await h.balances(B, { groupId: gid });
    expect(b.pairs.find((p: any) => p.counterpartId === A)).toBeUndefined();
    expect(b.history[0]).toMatchObject({ status: "CONFIRMED", amountMinor: 7000 });
  });

  it("reject returns the shares to open", async () => {
    const { settlementId } = await h.createSettlement(B, {
      groupId: gid,
      counterpartId: A,
      currency: "CNY",
    });
    await h.resolveSettlement(A, { settlementId, action: "reject" });
    expect(pair(await h.balances(A, { groupId: gid }), B)).toBe(7000);
  });

  it("creditor marking received settles immediately", async () => {
    const r = await h.createSettlement(A, { groupId: gid, counterpartId: C, currency: "CNY" });
    expect(r.status).toBe("CONFIRMED");
    expect(pair(await h.balances(A, { groupId: gid }), C)).toBeUndefined();
    await expectError(
      h.createSettlement(A, { groupId: gid, counterpartId: C, currency: "CNY" }),
      "nothing_to_settle",
    );
  });

  it("per-share and whole-expense ticks, with edit lock", async () => {
    const dinner = (await h.listExpenses(A, { groupId: gid })).expenses.find(
      (e: any) => e.title === "晚饭",
    );
    await expectError(
      h.settleShare(C, { expenseId: dinner.id, userId: C, settled: true }),
      "only_publisher_or_payer",
    );
    expect(
      (await h.settleShare(A, { expenseId: dinner.id, userId: D, settled: true })).updated,
    ).toBe(1);
    expect(pair(await h.balances(A, { groupId: gid }), D)).toBeUndefined();
    await expectError(
      h.updateExpense(A, { expenseId: dinner.id, expense: exp({ title: "x" }) }),
      "expense_locked",
    );
    await expectError(h.deleteExpense(A, { expenseId: dinner.id }), "expense_locked");
    expect((await h.settleShare(A, { expenseId: dinner.id, settled: false })).updated).toBe(3);
    expect((await h.settleShare(A, { expenseId: dinner.id, settled: true })).updated).toBe(3);
    const list = (await h.listExpenses(B, { groupId: gid })).expenses;
    expect(list.find((e: any) => e.id === dinner.id)).toMatchObject({
      settledCount: 3,
      owedCount: 3,
    });
  });

  it("only the publisher edits; leaving requires a clean balance", async () => {
    const taxi = (await h.listExpenses(A, { groupId: gid })).expenses.find(
      (e: any) => e.title === "打车",
    );
    await expectError(h.deleteExpense(A, { expenseId: taxi.id }), "only_publisher");
    await h.updateExpense(B, {
      expenseId: taxi.id,
      expense: exp({ title: "打车", amountMinor: 12000, paidBy: B, participantIds: [A, B] }),
    });
    expect(pair(await h.balances(A, { groupId: gid }), B)).toBe(10000 - 6000);
    await expectError(h.removeMember(C, { groupId: gid }), "member_has_balance");
    await expectError(h.removeMember(B, { groupId: gid, userId: C }), "only_creator");
  });
});

describe("batch & ocr", () => {
  it("is all-or-nothing and reports the failing row", async () => {
    await expectError(
      h.createExpensesBatch(A, {
        groupId: gid,
        expenses: [exp(), exp({ participantIds: ["oX"] })],
      }),
      "participant_not_member",
      { row: 1 },
    );
    expect((await h.listExpenses(A, { groupId: gid })).expenses).toHaveLength(0);
    expect(
      (
        await h.createExpensesBatch(A, {
          groupId: gid,
          expenses: [exp(), exp({ title: "门票", amountMinor: 24000 })],
        })
      ).count,
    ).toBe(2);
  });
  it("parses OCR text into suggestions", async () => {
    const r = await h.ocr(A, { fileID: "cloud://x/receipt.jpg" });
    expect(r.suggestion.amounts[0]).toBe("336.00");
    expect(r.suggestion.date).toBe("2026-12-20");
  });
});

describe("group lifecycle", () => {
  it("hands creator role over when the creator leaves and deletes empty groups", async () => {
    await h.removeMember(A, { groupId: gid });
    expect((await h.getGroup(B, { groupId: gid })).group.createdBy).toBe(B);
    for (const u of [B, C]) await h.removeMember(u, { groupId: gid });
    expect((await h.removeMember(D, { groupId: gid })).deleted).toBe(true);
    expect(repo.tables.groups.size).toBe(0);
  });
});
