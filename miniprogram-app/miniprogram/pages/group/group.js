const { call } = require("../../utils/api");
const i18n = require("../../utils/i18n");
const { formatMoney } = require("../../utils/shared");
const { dateRange, shortDate, nameOf } = require("../../utils/format");

Page({
  data: {
    t: {},
    id: "",
    tab: "balances",
    loaded: false,
    error: "",
    busy: false,
    group: null,
    meta: "",
    meId: "",
    isCreator: false,
    // balances
    pairs: [],
    pendingMine: [],
    pendingOthers: [],
    overview: [],
    history: [],
    // expenses
    expenses: [],
    // members
    members: [],
  },

  onLoad(q) {
    this.setData({ id: q.id, tab: q.tab || "balances" });
    wx.showShareMenu({ menus: ["shareAppMessage"] });
  },

  onShow() {
    this.setData({ t: i18n.dict() });
    this.load();
  },

  onPullDownRefresh() {
    this.load().then(() => wx.stopPullDownRefresh());
  },

  onShareAppMessage() {
    const g = this.data.group;
    if (!g) return { title: i18n.t("appName"), path: "/pages/index/index" };
    return {
      title: i18n.t("shareTitle", { dest: g.destination }),
      path: `/pages/join/join?code=${g.inviteCode}`,
    };
  },

  async load() {
    try {
      const app = getApp();
      await app.login();
      const meId = app.globalData.user.id;
      const groupId = this.data.id;
      const [{ group }, bal, { expenses }] = await Promise.all([
        call("getGroup", { groupId }),
        call("balances", { groupId }),
        call("listExpenses", { groupId }),
      ]);
      wx.setNavigationBarTitle({ title: group.destination });
      this.render(meId, group, bal, expenses);
    } catch (err) {
      this.setData({ loaded: true, error: i18n.errorText(err) });
    }
  },

  render(meId, group, bal, expenses) {
    const t = i18n.t;
    const byId = {};
    group.members.forEach((m) => (byId[m.id] = m));
    const name = (id) => (id === meId ? t("you") : nameOf(byId[id] || { id }, t));
    const money = formatMoney;

    const pairs = bal.pairs.map((p) => {
      const owe = p.netMinor < 0;
      const even = p.netMinor === 0;
      return {
        key: `${p.counterpartId}|${p.currency}`,
        counterpartId: p.counterpartId,
        currency: p.currency,
        member: byId[p.counterpartId] || { id: p.counterpartId },
        label: t(owe ? "youOwe" : even ? "allSquare" : "owesYou", { name: name(p.counterpartId) }),
        amountText: money(Math.abs(p.netMinor), p.currency),
        cls: owe ? "red" : even ? "muted" : "green",
        breakdown:
          p.iOweMinor > 0 && p.theyOweMinor > 0
            ? t("breakdown", {
                theyOwe: money(p.theyOweMinor, p.currency),
                iOwe: money(p.iOweMinor, p.currency),
              })
            : "",
        btnText: t(owe ? "iPaid" : even ? "markSquare" : "markReceived"),
        primary: owe,
      };
    });

    const pendingMine = [];
    const pendingOthers = [];
    bal.pending.forEach((s) => {
      const amount = money(s.amountMinor, s.currency);
      if (s.to === meId)
        pendingMine.push({
          id: s.id,
          toMe: true,
          text: t("pendingToMe", { from: name(s.from), amount }),
        });
      else if (s.from === meId)
        pendingMine.push({
          id: s.id,
          toMe: false,
          text: t("pendingFromMe", { to: name(s.to), amount }),
        });
      else pendingOthers.push(t("pendingOthers", { from: name(s.from), to: name(s.to), amount }));
    });

    const currencies = [];
    bal.totals.forEach((x) => currencies.indexOf(x.currency) < 0 && currencies.push(x.currency));
    const overview = currencies.map((cur) => {
      const rows = bal.totals.filter((x) => x.currency === cur);
      return {
        currency: cur,
        total: money(
          rows.reduce((a, r) => a + r.paidMinor, 0),
          cur,
        ),
        rows: group.members
          .map((m) => {
            const r = rows.find((x) => x.userId === m.id);
            const n = bal.memberNets.find((x) => x.userId === m.id && x.currency === cur);
            const net = n ? n.netMinor : 0;
            if (!r && net === 0) return null;
            return {
              id: m.id,
              name: m.id === meId ? `${nameOf(m, t)} (${t("you")})` : nameOf(m, t),
              paid: money(r ? r.paidMinor : 0, cur),
              consumed: money(r ? r.consumedMinor : 0, cur),
              net: (net > 0 ? "+" : "") + money(net, cur),
              cls: net > 0 ? "green" : net < 0 ? "red" : "muted",
            };
          })
          .filter(Boolean),
      };
    });

    const history = bal.history.map((s) => ({
      id: s.id,
      text: `${name(s.from)} → ${name(s.to)}：${money(s.amountMinor, s.currency)}`,
      status: t(s.status === "CONFIRMED" ? "statusConfirmed" : "statusRejected"),
      cls: s.status === "CONFIRMED" ? "green" : "muted",
      date: shortDate(s.createdAt),
    }));

    const expenseVms = expenses.map((e) => {
      const mine = e.shares.find((s) => s.userId === meId);
      const done = e.owedCount > 0 && e.settledCount === e.owedCount;
      return {
        id: e.id,
        title: e.title,
        meta: `${shortDate(e.spentAt)} · ${t("paidBy", { name: name(e.paidBy) })}`,
        amount: money(e.amountMinor, e.currency),
        status:
          e.owedCount === 0
            ? t("onlyPayerShare")
            : done
              ? t("fullySettled")
              : t("settledProgress", { done: e.settledCount, total: e.owedCount }),
        statusCls: e.owedCount === 0 ? "muted" : done ? "green" : "amber",
        myShare: mine && e.paidBy !== meId ? money(mine.amountMinor, e.currency) : "",
      };
    });

    const members = group.members.map((m) => ({
      ...m,
      name: nameOf(m, t),
      isMe: m.id === meId,
      isCreator: m.id === group.createdBy,
    }));

    this.setData({
      loaded: true,
      error: "",
      meId,
      group,
      meta: [
        dateRange(group.startDate, group.endDate),
        t("members", { n: group.members.length }),
        group.defaultCurrency,
      ]
        .filter(Boolean)
        .join(" · "),
      isCreator: group.createdBy === meId,
      pairs,
      pendingMine,
      pendingOthers,
      overview,
      history,
      expenses: expenseVms,
      members,
    });
  },

  switchTab(e) {
    this.setData({ tab: e.currentTarget.dataset.tab });
  },

  async run(fn) {
    if (this.data.busy) return;
    this.setData({ busy: true });
    try {
      await fn();
      await this.load();
    } catch (err) {
      wx.showToast({ title: i18n.errorText(err), icon: "none", duration: 2500 });
    } finally {
      this.setData({ busy: false });
    }
  },

  settlePair(e) {
    const { counterpart, currency } = e.currentTarget.dataset;
    return this.run(() =>
      call("createSettlement", { groupId: this.data.id, counterpartId: counterpart, currency }),
    );
  },
  resolve(e) {
    const { id, action } = e.currentTarget.dataset;
    return this.run(() => call("resolveSettlement", { settlementId: id, action }));
  },

  editTitle() {
    wx.navigateTo({ url: `/pages/group-edit/group-edit?id=${this.data.id}` });
  },
  addExpense() {
    wx.navigateTo({ url: `/pages/expense-edit/expense-edit?groupId=${this.data.id}` });
  },
  batchAdd() {
    wx.navigateTo({ url: `/pages/batch/batch?groupId=${this.data.id}` });
  },
  openExpense(e) {
    wx.navigateTo({
      url: `/pages/expense/expense?id=${e.currentTarget.dataset.id}&groupId=${this.data.id}`,
    });
  },

  copyCode() {
    wx.setClipboardData({ data: this.data.group.inviteCode });
  },
  regenerate() {
    return this.run(() => call("regenerateInvite", { groupId: this.data.id }));
  },
  confirmThen(content, fn) {
    wx.showModal({
      content,
      confirmText: i18n.t("confirm"),
      cancelText: i18n.t("cancel"),
      success: (r) => r.confirm && fn(),
    });
  },
  leave() {
    this.confirmThen(i18n.t("leaveConfirm"), () =>
      this.run(async () => {
        await call("removeMember", { groupId: this.data.id });
        wx.reLaunch({ url: "/pages/index/index" });
      }),
    );
  },
  removeMember(e) {
    const { id, name } = e.currentTarget.dataset;
    this.confirmThen(i18n.t("removeConfirm", { name }), () =>
      this.run(() => call("removeMember", { groupId: this.data.id, userId: id })),
    );
  },
  deleteGroup() {
    this.confirmThen(i18n.t("deleteGroupConfirm"), () =>
      this.run(async () => {
        await call("deleteGroup", { groupId: this.data.id });
        wx.reLaunch({ url: "/pages/index/index" });
      }),
    );
  },
});
