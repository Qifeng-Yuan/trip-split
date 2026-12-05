const { call, upload } = require("../../utils/api");
const i18n = require("../../utils/i18n");
const {
  CURRENCIES,
  formatMoney,
  parseAmount,
  toDecimalString,
  splitEqually,
} = require("../../utils/shared");
const { todayIso, nameOf } = require("../../utils/format");

const CODES = CURRENCIES.map((c) => c.code);

/** Add (?groupId=) or edit (?groupId=&id=) an expense. */
Page({
  data: {
    t: {},
    groupId: "",
    expenseId: "",
    loaded: false,
    members: [], // { id, name, avatarUrl, nickname, on, custom }
    memberNames: [],
    title: "",
    amount: "",
    currencies: CODES,
    currencyIndex: 0,
    payerIndex: 0,
    spentAt: "",
    note: "",
    mode: "EQUAL",
    hint: "",
    hintCls: "muted",
    amountError: "",
    scanning: false,
    scanAmounts: [],
    scanMeta: "",
    scanMessage: "",
    busy: false,
    error: "",
  },

  async onLoad(q) {
    this.setData({
      t: i18n.dict(),
      groupId: q.groupId,
      expenseId: q.id || "",
      spentAt: todayIso(),
    });
    wx.setNavigationBarTitle({ title: i18n.t(q.id ? "edit" : "addExpense").replace("+ ", "") });
    try {
      const app = getApp();
      await app.login();
      const meId = app.globalData.user.id;
      const { group } = await call("getGroup", { groupId: q.groupId });
      const t = i18n.t;
      let members = group.members.map((m) => ({
        ...m,
        name: m.id === meId ? `${nameOf(m, t)} (${t("you")})` : nameOf(m, t),
        on: true,
        custom: "",
      }));
      const patch = {
        currencyIndex: Math.max(0, CODES.indexOf(group.defaultCurrency)),
        payerIndex: Math.max(
          0,
          members.findIndex((m) => m.id === meId),
        ),
      };

      if (q.id) {
        const { expense: e } = await call("getExpense", { expenseId: q.id });
        const shareOf = {};
        e.shares.forEach((s) => (shareOf[s.userId] = s.amountMinor));
        members = members.map((m) => ({
          ...m,
          on: shareOf[m.id] !== undefined,
          custom:
            e.splitMode === "CUSTOM" && shareOf[m.id]
              ? toDecimalString(shareOf[m.id], e.currency)
              : "",
        }));
        Object.assign(patch, {
          title: e.title,
          amount: toDecimalString(e.amountMinor, e.currency),
          currencyIndex: Math.max(0, CODES.indexOf(e.currency)),
          payerIndex: Math.max(
            0,
            members.findIndex((m) => m.id === e.paidBy),
          ),
          spentAt: e.spentAt,
          note: e.note || "",
          mode: e.splitMode,
        });
      }
      this.setData({ ...patch, members, memberNames: members.map((m) => m.name), loaded: true });
      this.refresh();
    } catch (err) {
      this.setData({ loaded: true, error: i18n.errorText(err) });
    }
  },

  currency() {
    return CODES[this.data.currencyIndex];
  },

  /** Recompute the split hint and amount validation. */
  refresh() {
    const d = this.data;
    const cur = this.currency();
    const total = parseAmount(d.amount, cur);
    const amountError =
      d.amount && total === null ? i18n.t("invalidAmount", { currency: cur }) : "";
    let hint = "";
    let hintCls = "muted";
    if (total) {
      if (d.mode === "EQUAL") {
        const ids = d.members.filter((m) => m.on).map((m) => m.id);
        if (ids.length)
          hint = i18n.t("perPerson", {
            amount: formatMoney(splitEqually(total, ids)[ids.length - 1].amountMinor, cur),
          });
      } else {
        const sum = d.members.reduce((a, m) => a + (parseAmount(m.custom || "0", cur) || 0), 0);
        if (sum === total) ((hint = i18n.t("customOk")), (hintCls = "green"));
        else if (sum < total)
          ((hint = i18n.t("customRemaining", { amount: formatMoney(total - sum, cur) })),
            (hintCls = "amber"));
        else
          ((hint = i18n.t("customOver", { amount: formatMoney(sum - total, cur) })),
            (hintCls = "red"));
      }
    }
    this.setData({ hint, hintCls, amountError });
  },

  onTitle(e) {
    this.setData({ title: e.detail.value });
  },
  onAmount(e) {
    this.setData({ amount: e.detail.value });
    this.refresh();
  },
  onCurrency(e) {
    this.setData({ currencyIndex: Number(e.detail.value) });
    this.refresh();
  },
  onPayer(e) {
    this.setData({ payerIndex: Number(e.detail.value) });
  },
  onDate(e) {
    this.setData({ spentAt: e.detail.value });
  },
  onNote(e) {
    this.setData({ note: e.detail.value });
  },
  setMode(e) {
    this.setData({ mode: e.currentTarget.dataset.mode });
    this.refresh();
  },
  toggle(e) {
    const i = e.currentTarget.dataset.index;
    this.setData({ [`members[${i}].on`]: !this.data.members[i].on });
    this.refresh();
  },
  selectAll() {
    this.setData({ members: this.data.members.map((m) => ({ ...m, on: true })) });
    this.refresh();
  },
  onCustom(e) {
    this.setData({ [`members[${e.currentTarget.dataset.index}].custom`]: e.detail.value });
    this.refresh();
  },
  useAmount(e) {
    this.setData({ amount: e.currentTarget.dataset.amount });
    this.refresh();
  },
  goBatch() {
    wx.redirectTo({ url: `/pages/batch/batch?groupId=${this.data.groupId}` });
  },

  scan() {
    wx.chooseMedia({
      count: 1,
      mediaType: ["image"],
      sourceType: ["album", "camera"],
      success: async (res) => {
        this.setData({ scanning: true, scanAmounts: [], scanMeta: "", scanMessage: "" });
        try {
          const fileID = await upload(res.tempFiles[0].tempFilePath, "receipts");
          const { suggestion: s } = await call("ocr", { fileID });
          const patch = {
            scanAmounts: s.amounts,
            scanMeta: [s.date, s.merchant].filter(Boolean).join(" · "),
          };
          if (!s.amounts.length) patch.scanMessage = i18n.t("scanNoAmount");
          else patch.amount = s.amounts[0];
          if (s.currency && CODES.indexOf(s.currency) >= 0)
            patch.currencyIndex = CODES.indexOf(s.currency);
          if (s.date) patch.spentAt = s.date;
          if (s.merchant && !this.data.title) patch.title = s.merchant;
          this.setData(patch);
          this.refresh();
        } catch (err) {
          this.setData({ scanMessage: i18n.errorText(err) });
        } finally {
          this.setData({ scanning: false });
        }
      },
    });
  },

  async submit() {
    const d = this.data;
    const cur = this.currency();
    const amountMinor = parseAmount(d.amount, cur);
    if (!d.title.trim() || !amountMinor)
      return this.setData({ error: i18n.errorText({ code: "invalid_input" }) });
    const expense = {
      title: d.title.trim(),
      amountMinor,
      currency: cur,
      paidBy: d.members[d.payerIndex].id,
      spentAt: d.spentAt,
      note: d.note.trim(),
      splitMode: d.mode,
    };
    if (d.mode === "EQUAL") {
      expense.participantIds = d.members.filter((m) => m.on).map((m) => m.id);
      if (!expense.participantIds.length)
        return this.setData({ error: i18n.errorText({ code: "no_participants" }) });
    } else {
      expense.shares = d.members
        .map((m) => ({ userId: m.id, amountMinor: m.custom ? parseAmount(m.custom, cur) : 0 }))
        .filter((s) => s.amountMinor !== 0);
      if (
        expense.shares.some((s) => s.amountMinor === null) ||
        expense.shares.reduce((a, s) => a + s.amountMinor, 0) !== amountMinor
      )
        return this.setData({ error: i18n.errorText({ code: "sum_mismatch" }) });
    }
    this.setData({ busy: true, error: "" });
    try {
      if (d.expenseId) await call("updateExpense", { expenseId: d.expenseId, expense });
      else await call("createExpense", { groupId: d.groupId, expense });
      wx.navigateBack();
    } catch (err) {
      this.setData({ busy: false, error: i18n.errorText(err) });
    }
  },
});
