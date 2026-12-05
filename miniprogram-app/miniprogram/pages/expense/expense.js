const { call } = require("../../utils/api");
const i18n = require("../../utils/i18n");
const { formatMoney } = require("../../utils/shared");
const { shortDate, nameOf } = require("../../utils/format");

Page({
  data: {
    t: {},
    id: "",
    groupId: "",
    loaded: false,
    error: "",
    busy: false,
    e: null,
    amountText: "",
    meta: "",
    createdByText: "",
    modeText: "",
    shares: [],
    canTick: false,
    isPublisher: false,
    allSettled: false,
    hasOwed: false,
    locked: false,
  },

  onLoad(q) {
    this.setData({ id: q.id, groupId: q.groupId });
  },
  onShow() {
    this.setData({ t: i18n.dict() });
    this.load();
  },

  async load() {
    try {
      const app = getApp();
      await app.login();
      const meId = app.globalData.user.id;
      const [{ expense: e }, { group }] = await Promise.all([
        call("getExpense", { expenseId: this.data.id }),
        call("getGroup", { groupId: this.data.groupId }),
      ]);
      const t = i18n.t;
      const byId = {};
      group.members.forEach((m) => (byId[m.id] = m));
      const member = (id) => byId[id] || { id, nickname: "" };
      const name = (id) => nameOf(member(id), t);
      const owed = e.shares.filter((s) => !s.isPayer);
      wx.setNavigationBarTitle({ title: e.title });
      this.setData({
        loaded: true,
        error: "",
        e,
        amountText: formatMoney(e.amountMinor, e.currency),
        meta: `${shortDate(e.spentAt)} · ${t("paidBy", { name: e.paidBy === meId ? t("you") : name(e.paidBy) })}`,
        createdByText: e.createdBy !== e.paidBy ? t("createdBy", { name: name(e.createdBy) }) : "",
        modeText: t(e.splitMode === "EQUAL" ? "splitEqual" : "splitCustom"),
        shares: e.shares.map((s) => ({
          ...s,
          member: member(s.userId),
          name: name(s.userId) + (s.userId === meId ? ` (${t("you")})` : ""),
          amount: formatMoney(s.amountMinor, e.currency),
          status: t(
            s.isPayer
              ? "payerSelf"
              : s.settled
                ? "settledMark"
                : s.pending
                  ? "pendingMark"
                  : "unsettledMark",
          ),
          cls: s.isPayer ? "muted" : s.settled ? "green" : s.pending ? "amber" : "red",
        })),
        canTick: meId === e.createdBy || meId === e.paidBy,
        isPublisher: meId === e.createdBy,
        hasOwed: owed.length > 0,
        allSettled: owed.length > 0 && owed.every((s) => s.settled),
        locked: owed.some((s) => s.settled || s.pending),
      });
    } catch (err) {
      this.setData({ loaded: true, error: i18n.errorText(err) });
    }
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

  tickOne(e) {
    const { user, settled, pending, payer } = e.currentTarget.dataset;
    if (!this.data.canTick || payer || pending) return;
    return this.run(() =>
      call("settleShare", { expenseId: this.data.id, userId: user, settled: !settled }),
    );
  },
  tickAll() {
    return this.run(() =>
      call("settleShare", { expenseId: this.data.id, settled: !this.data.allSettled }),
    );
  },
  edit() {
    if (this.data.locked) return;
    wx.navigateTo({
      url: `/pages/expense-edit/expense-edit?groupId=${this.data.groupId}&id=${this.data.id}`,
    });
  },
  remove() {
    if (this.data.locked) return;
    wx.showModal({
      content: i18n.t("deleteConfirm"),
      confirmText: i18n.t("delete"),
      cancelText: i18n.t("cancel"),
      confirmColor: "#dc2626",
      success: (r) => {
        if (!r.confirm) return;
        return this.run(async () => {
          await call("deleteExpense", { expenseId: this.data.id });
          wx.navigateBack();
        });
      },
    });
  },
});
