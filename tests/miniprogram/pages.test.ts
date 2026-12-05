/**
 * Runs the real mini program page code against a fake `wx` whose cloud calls go to the
 * real cloud-function handlers (with the in-memory repo). Covers the main user journey.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { createRequire } from "node:module";
import path from "node:path";
import { createMemoryRepo } from "./memory-repo";

const req = createRequire(import.meta.url);
const MP = path.resolve(__dirname, "../../miniprogram-app/miniprogram");
const { createHandlers } = req("../../miniprogram-app/cloudfunctions/api/handlers.js");

const repo = createMemoryRepo();
let n = 0;
const handlers = createHandlers(repo, {
  now: () => new Date(Date.UTC(2026, 11, 1, 0, 0, n++)).toISOString(),
  ocr: async () => "海底捞\n合计 ￥356.00\n实付 ￥336.00\n2026年12月20日",
});

let currentUser = "oA";
const nav: string[] = [];
const toasts: string[] = [];
const pending: Promise<unknown>[] = [];
const storage: Record<string, unknown> = {};

(globalThis as any).wx = {
  cloud: {
    DYNAMIC_CURRENT_ENV: "env",
    init() {},
    callFunction({ data, success }: any) {
      const fn = handlers[data.action];
      Promise.resolve()
        .then(() => fn(currentUser, data.payload))
        .then(
          (d: unknown) => success({ result: { ok: true, data: d } }),
          (err: any) => success({ result: { ok: false, error: err.code, ...(err.extra || {}) } }),
        );
    },
    uploadFile: async ({ cloudPath }: any) => ({ fileID: `cloud://env/${cloudPath}` }),
  },
  getStorageSync: (k: string) => storage[k] ?? "",
  setStorageSync: (k: string, v: unknown) => (storage[k] = v),
  getAppBaseInfo: () => ({ language: "zh_CN" }),
  setNavigationBarTitle() {},
  showShareMenu() {},
  stopPullDownRefresh() {},
  setClipboardData() {},
  navigateTo: ({ url }: any) => nav.push(url),
  redirectTo: ({ url }: any) => nav.push(url),
  reLaunch: ({ url }: any) => nav.push(url),
  navigateBack: () => nav.push("back"),
  showToast: ({ title }: any) => toasts.push(title),
  showModal: ({ success }: any) => success({ confirm: true }),
  chooseMedia: ({ success, count }: any) =>
    pending.push(
      success({
        tempFiles: Array.from({ length: count > 1 ? 2 : 1 }, (_, i) => ({
          tempFilePath: `/tmp/r${i}.jpg`,
        })),
      }),
    ),
};

let appCfg: any;
(globalThis as any).App = (cfg: any) => (appCfg = cfg);
let app: any;
(globalThis as any).getApp = () => app;
req(path.join(MP, "app.js"));

function asUser(openid: string) {
  currentUser = openid;
  app = { ...appCfg, globalData: { ...appCfg.globalData } };
  app.onLaunch();
}

/** Minimal Page() runtime: data + setData with "a.b[0].c" paths. */
function loadPage(name: string) {
  let cfg: any;
  (globalThis as any).Page = (c: any) => (cfg = c);
  const file = path.join(MP, `pages/${name}/${name}.js`);
  delete req.cache[req.resolve(file)];
  req(file);
  const page: any = { ...cfg, data: JSON.parse(JSON.stringify(cfg.data)) };
  page.setData = (patch: Record<string, unknown>) => {
    for (const [key, value] of Object.entries(patch)) {
      const parts = key.replace(/\[(\d+)\]/g, ".$1").split(".");
      let obj = page.data;
      for (const p of parts.slice(0, -1)) obj = obj[p];
      obj[parts[parts.length - 1]] = value;
    }
  };
  return page;
}
const ev = (dataset: object = {}, detail: object = {}) => ({ currentTarget: { dataset }, detail });
const flush = async () => {
  for (let i = 0; i < 5; i++) {
    await Promise.all(pending.splice(0));
    await new Promise((r) => setTimeout(r, 0));
  }
};

let groupId = "";
let inviteCode = "";

describe("mini program user journey", () => {
  beforeAll(() => asUser("oA"));

  it("home shows the profile prompt for a new user", async () => {
    const home = loadPage("index");
    home.onShow();
    await flush();
    expect(home.data.needsProfile).toBe(true);
    expect(home.data.groups).toEqual([]);
    expect(home.data.t.myTrips).toBe("我的旅行");
  });

  it("sets a nickname", async () => {
    const p = loadPage("profile");
    await p.onLoad();
    p.onNickname(ev({}, { value: "yqf" }));
    await p.save();
    expect(p.data.message).toBe("已保存");
    expect(app.globalData.needsProfile).toBe(false);
  });

  it("creates a trip and shares an invite", async () => {
    const f = loadPage("group-edit");
    await f.onLoad({});
    f.onDest(ev({}, { value: "东京" }));
    f.onStart(ev({}, { value: "2026-12-20" }));
    f.onEnd(ev({}, { value: "2026-12-27" }));
    await f.submit();
    const url = nav.pop()!;
    expect(url).toMatch(/^\/pages\/group\/group\?id=/);
    groupId = url.split("id=")[1];

    const g = loadPage("group");
    g.onLoad({ id: groupId });
    await g.load();
    inviteCode = g.data.group.inviteCode;
    expect(g.data.meta).toContain("1 人");
    expect(g.onShareAppMessage()).toMatchObject({
      path: `/pages/join/join?code=${inviteCode}`,
      title: expect.stringContaining("东京"),
    });
  });

  it("friends join from the share card", async () => {
    for (const u of ["oB", "oC"]) {
      asUser(u);
      const j = loadPage("join");
      await j.onLoad({ code: inviteCode });
      expect(nav.pop()).toBe(`/pages/group/group?id=${groupId}`);
    }
  });

  it("adds an expense with equal split, and rejects a bad custom split", async () => {
    asUser("oA");
    const f = loadPage("expense-edit");
    await f.onLoad({ groupId });
    expect(f.data.members).toHaveLength(3);
    f.onTitle(ev({}, { value: "晚饭" }));
    f.onAmount(ev({}, { value: "300" }));
    expect(f.data.hint).toBe("每人约 ¥100.00");
    f.setMode(ev({ mode: "CUSTOM" }));
    f.onCustom(ev({ index: 1 }, { value: "50" }));
    expect(f.data.hint).toBe("还差 ¥250.00");
    await f.submit();
    expect(f.data.error).toBe("各人金额之和必须等于总金额");
    f.setMode(ev({ mode: "EQUAL" }));
    await f.submit();
    expect(nav.pop()).toBe("back");
  });

  it("fills the form from a scanned receipt", async () => {
    const f = loadPage("expense-edit");
    await f.onLoad({ groupId });
    f.scan();
    await flush();
    expect(f.data.amount).toBe("336.00");
    expect(f.data.spentAt).toBe("2026-12-20");
    expect(f.data.title).toBe("海底捞");
    expect(f.data.scanAmounts.slice(0, 2)).toEqual(["336.00", "356.00"]);
  });

  it("batch-adds from pasted text", async () => {
    asUser("oB");
    const b = loadPage("batch");
    await b.onLoad({ groupId });
    b.onPaste(ev({}, { value: "打车 90\n门票 60\n备注一下" }));
    b.parsePaste();
    expect(b.data.filledCount).toBe(2);
    expect(b.data.rowsTitle).toBe("待提交（2 笔）");
    expect(b.data.notice).toContain("1 行");
    expect(b.data.totalText).toBe("¥150.00");
    await b.submit();
    expect(nav.pop()).toBe("back");
  });

  it("shows net balances and settles with claim → confirm", async () => {
    asUser("oA");
    let g = loadPage("group");
    g.onLoad({ id: groupId });
    await g.load();
    const labels = g.data.pairs.map((p: any) => `${p.label} ${p.amountText}`);
    expect(labels).toHaveLength(2);
    expect(g.data.pairs.every((p: any) => p.cls === "green")).toBe(true);
    expect(g.data.pairs.map((p: any) => p.amountText).sort()).toEqual(["¥100.00", "¥50.00"]);
    expect(g.data.expenses).toHaveLength(3);

    asUser("oB");
    g = loadPage("group");
    g.onLoad({ id: groupId });
    await g.load();
    const toA = g.data.pairs.find((p: any) => p.counterpartId === "oA");
    expect(toA).toMatchObject({ cls: "red", btnText: "我已转账", amountText: "¥50.00" });
    await g.settlePair(ev({ counterpart: "oA", currency: "CNY" }));
    expect(g.data.pendingMine[0].toMe).toBe(false);

    asUser("oA");
    g = loadPage("group");
    g.onLoad({ id: groupId });
    await g.load();
    expect(g.data.pendingMine[0]).toMatchObject({ toMe: true });
    expect(g.data.pendingMine[0].text).toContain("¥50.00");
    await g.resolve(ev({ id: g.data.pendingMine[0].id, action: "confirm" }));
    expect(g.data.pairs.map((p: any) => p.counterpartId)).toEqual(["oC"]);
    expect(g.data.history[0].status).toBe("已结清");
  });

  it("ticks a share on the expense page and locks editing", async () => {
    const g = loadPage("group");
    g.onLoad({ id: groupId });
    await g.load();
    const dinner = g.data.expenses.find((e: any) => e.title === "晚饭");
    const d = loadPage("expense");
    d.onLoad({ id: dinner.id, groupId });
    await d.load();
    expect(d.data.canTick).toBe(true);
    await d.tickOne(ev({ user: "oC", settled: false, pending: false, payer: false }));
    const c = d.data.shares.find((s: any) => s.userId === "oC");
    expect(c.status).toBe("已结清");
    expect(d.data.locked).toBe(true);
  });

  it("blocks removing a member who still owes money, in English", async () => {
    storage.lang = "en";
    asUser("oA");
    const g = loadPage("group");
    g.onLoad({ id: groupId });
    g.onShow();
    await flush();
    expect(g.data.t.tabBalances).toBe("Balances");
    await g.removeMember(ev({ id: "oC", name: "C" }));
    await flush();
    expect(toasts.pop()).toBe("Settle all balances before leaving / removing");
  });
});
