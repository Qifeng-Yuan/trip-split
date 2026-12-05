const { call, upload } = require("../../utils/api");
const i18n = require("../../utils/i18n");
const { CURRENCIES, formatMoney, parseAmount, parseBatchText } = require("../../utils/shared");
const { todayIso, shortDate, nameOf } = require("../../utils/format");

const CODES = CURRENCIES.map((c) => c.code);
const MAX = 50;
let keySeq = 0;

/** Draft row; null overrides mean "use the default". */
const newRow = (patch) =>
  Object.assign(
    {
      key: ++keySeq,
      title: "",
      amount: "",
      payerIndex: null,
      currencyIndex: null,
      spentAt: null,
      participants: null,
      open: false,
      error: "",
    },
    patch || {},
  );

Page({
  data: {
    t: {},
    groupId: "",
    loaded: false,
    members: [],
    memberNames: [],
    currencies: CODES,
    // defaults
    payerIndex: 0,
    currencyIndex: 0,
    spentAt: "",
    participants: [], // ids
    defaultChips: [],
    // input
    paste: "",
    notice: "",
    scanText: "",
    rows: [],
    filledCount: 0,
    rowsTitle: "",
    submitText: "",
    totalText: "—",
    error: "",
    busy: false,
  },

  async onLoad(q) {
    this.setData({
      t: i18n.dict(),
      groupId: q.groupId,
      spentAt: todayIso(),
      rows: [newRow(), newRow()],
    });
    wx.setNavigationBarTitle({ title: i18n.t("batchTitle") });
    try {
      const app = getApp();
      await app.login();
      const meId = app.globalData.user.id;
      const { group } = await call("getGroup", { groupId: q.groupId });
      const t = i18n.t;
      const members = group.members.map((m) => ({
        ...m,
        name: m.id === meId ? t("you") : nameOf(m, t),
      }));
      this.setData({
        loaded: true,
        members,
        memberNames: members.map((m) => m.name),
        payerIndex: Math.max(
          0,
          members.findIndex((m) => m.id === meId),
        ),
        currencyIndex: Math.max(0, CODES.indexOf(group.defaultCurrency)),
        participants: members.map((m) => m.id),
      });
      this.refresh();
    } catch (err) {
      this.setData({ loaded: true, error: i18n.errorText(err) });
    }
  },

  resolve(r) {
    const d = this.data;
    return {
      payerIndex: r.payerIndex === null ? d.payerIndex : r.payerIndex,
      currency: CODES[r.currencyIndex === null ? d.currencyIndex : r.currencyIndex],
      currencyIndex: r.currencyIndex === null ? d.currencyIndex : r.currencyIndex,
      spentAt: r.spentAt || d.spentAt,
      participants: r.participants || d.participants,
    };
  },

  chips(selected) {
    const members = this.data.members;
    return [
      { id: "__all", name: i18n.t("everyone"), on: selected.length === members.length, all: true },
    ].concat(members.map((m) => ({ id: m.id, name: m.name, on: selected.indexOf(m.id) >= 0 })));
  },

  /** Recompute row summaries, chips and totals. */
  refresh() {
    const d = this.data;
    const t = i18n.t;
    const totals = {};
    let filled = 0;
    const rows = d.rows.map((r) => {
      const v = this.resolve(r);
      const minor = parseAmount(r.amount, v.currency);
      if (r.title.trim() || r.amount.trim()) filled++;
      if (minor) totals[v.currency] = (totals[v.currency] || 0) + minor;
      const n = v.participants.length;
      const each = minor && n ? ` · ≈${formatMoney(Math.floor(minor / n), v.currency)}` : "";
      return Object.assign({}, r, {
        summary:
          [
            t("paidBy", { name: d.memberNames[v.payerIndex] }),
            shortDate(v.spentAt),
            v.currency,
            n === d.members.length ? t("everyone") : t("peopleSplit", { n }),
          ].join(" · ") + each,
        overridden:
          r.payerIndex !== null ||
          r.currencyIndex !== null ||
          r.spentAt !== null ||
          r.participants !== null,
        v,
        chips: r.open ? this.chips(v.participants) : [],
      });
    });
    const keys = Object.keys(totals);
    this.setData({
      rows,
      filledCount: filled,
      rowsTitle: t("batchRows", { n: filled }),
      submitText: t("batchSubmit", { n: filled }),
      defaultChips: this.chips(d.participants),
      totalText: keys.length ? keys.map((c) => formatMoney(totals[c], c)).join(" + ") : "—",
    });
  },

  rowIndex(e) {
    return this.data.rows.findIndex((r) => r.key === e.currentTarget.dataset.key);
  },
  setRow(i, patch) {
    const rows = this.data.rows.slice();
    rows[i] = Object.assign({}, rows[i], patch, { error: "" });
    this.setData({ rows });
    this.refresh();
  },

  // defaults
  onPayer(e) {
    this.setData({ payerIndex: Number(e.detail.value) });
    this.refresh();
  },
  onCurrency(e) {
    this.setData({ currencyIndex: Number(e.detail.value) });
    this.refresh();
  },
  onDate(e) {
    this.setData({ spentAt: e.detail.value });
    this.refresh();
  },
  toggled(selected, id) {
    if (id === "__all")
      return selected.length === this.data.members.length ? [] : this.data.members.map((m) => m.id);
    return selected.indexOf(id) >= 0 ? selected.filter((x) => x !== id) : selected.concat(id);
  },
  toggleDefault(e) {
    this.setData({
      participants: this.toggled(this.data.participants, e.currentTarget.dataset.id),
    });
    this.refresh();
  },

  // rows
  onRowTitle(e) {
    this.setRow(this.rowIndex(e), { title: e.detail.value });
  },
  onRowAmount(e) {
    this.setRow(this.rowIndex(e), { amount: e.detail.value });
  },
  toggleOpen(e) {
    const i = this.rowIndex(e);
    this.setRow(i, { open: !this.data.rows[i].open });
  },
  removeRow(e) {
    const i = this.rowIndex(e);
    const rows = this.data.rows.slice();
    rows.splice(i, 1);
    this.setData({ rows });
    this.refresh();
  },
  addRow() {
    if (this.data.rows.length >= MAX) return;
    this.setData({ rows: this.data.rows.concat(newRow()) });
    this.refresh();
  },
  onRowPayer(e) {
    const i = this.rowIndex(e);
    const v = Number(e.detail.value);
    this.setRow(i, { payerIndex: v === this.data.payerIndex ? null : v });
  },
  onRowCurrency(e) {
    const i = this.rowIndex(e);
    const v = Number(e.detail.value);
    this.setRow(i, { currencyIndex: v === this.data.currencyIndex ? null : v });
  },
  onRowDate(e) {
    const i = this.rowIndex(e);
    this.setRow(i, { spentAt: e.detail.value === this.data.spentAt ? null : e.detail.value });
  },
  toggleRowChip(e) {
    const i = this.rowIndex(e);
    const r = this.data.rows[i];
    this.setRow(i, {
      participants: this.toggled(
        r.participants || this.data.participants,
        e.currentTarget.dataset.id,
      ),
    });
  },

  /** Replace trailing empty rows with the new ones. */
  appendRows(list) {
    const kept = this.data.rows.filter((r) => r.title.trim() || r.amount.trim());
    this.setData({ rows: kept.concat(list).slice(0, MAX) });
    this.refresh();
  },

  onPaste(e) {
    this.setData({ paste: e.detail.value });
  },
  parsePaste() {
    const { lines, skipped } = parseBatchText(this.data.paste);
    const d = this.data;
    this.appendRows(
      lines.map((l) => {
        const ci = l.currencyHint ? CODES.indexOf(l.currencyHint) : -1;
        return newRow({
          title: l.title,
          amount: l.amount,
          currencyIndex: ci >= 0 && ci !== d.currencyIndex ? ci : null,
        });
      }),
    );
    this.setData({
      paste: "",
      notice: skipped.length
        ? i18n.t("batchSkipped", { n: skipped.length }) + "：" + skipped.slice(0, 3).join(" / ")
        : "",
    });
  },

  scanMany() {
    wx.chooseMedia({
      count: 9,
      mediaType: ["image"],
      sourceType: ["album", "camera"],
      success: async (res) => {
        const files = res.tempFiles;
        const out = [];
        for (let i = 0; i < files.length; i++) {
          this.setData({ scanText: i18n.t("batchScanning", { i: i + 1, n: files.length }) });
          try {
            const fileID = await upload(files[i].tempFilePath, "receipts");
            const { suggestion: s } = await call("ocr", { fileID });
            const ci = s.currency ? CODES.indexOf(s.currency) : -1;
            out.push(
              newRow({
                title: s.merchant || "",
                amount: s.amounts[0] || "",
                currencyIndex: ci >= 0 && ci !== this.data.currencyIndex ? ci : null,
                spentAt: s.date && s.date !== this.data.spentAt ? s.date : null,
              }),
            );
          } catch (err) {
            out.push(newRow());
          }
        }
        this.setData({ scanText: "" });
        this.appendRows(out);
      },
    });
  },

  async submit() {
    const d = this.data;
    const t = i18n.t;
    const filled = d.rows.filter((r) => r.title.trim() || r.amount.trim());
    if (!filled.length) return;
    let firstError = "";
    const rows = d.rows.slice();
    const payload = filled.map((r) => {
      const v = this.resolve(r);
      const amountMinor = parseAmount(r.amount, v.currency);
      let err = "";
      if (!amountMinor) err = t("invalidAmount", { currency: v.currency });
      else if (!v.participants.length) err = i18n.errorText({ code: "no_participants" });
      if (err) {
        const i = rows.indexOf(r);
        rows[i] = Object.assign({}, r, { error: err });
        if (!firstError) firstError = t("batchRowError", { n: i + 1, msg: err });
      }
      return {
        title: r.title.trim() || t("untitled"),
        amountMinor: amountMinor || 0,
        currency: v.currency,
        paidBy: d.members[v.payerIndex].id,
        spentAt: v.spentAt,
        splitMode: "EQUAL",
        participantIds: d.members.filter((m) => v.participants.indexOf(m.id) >= 0).map((m) => m.id),
      };
    });
    if (firstError) {
      this.setData({ rows, error: firstError });
      this.refresh();
      return;
    }
    this.setData({ busy: true, error: "" });
    try {
      await call("createExpensesBatch", { groupId: d.groupId, expenses: payload });
      wx.navigateBack();
    } catch (err) {
      const row = typeof err.row === "number" ? filled[err.row] : null;
      const msg = i18n.errorText(err);
      if (row) {
        const i = rows.indexOf(row);
        rows[i] = Object.assign({}, row, { error: msg });
        this.setData({ rows, error: t("batchRowError", { n: i + 1, msg }) });
        this.refresh();
      } else this.setData({ error: msg });
      this.setData({ busy: false });
    }
  },
});
