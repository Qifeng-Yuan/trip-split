const { call } = require("../../utils/api");
const i18n = require("../../utils/i18n");
const { CURRENCIES } = require("../../utils/shared");

const CODES = CURRENCIES.map((c) => c.code);

/** Create a trip (no id) or edit its title / dates / default currency (?id=). */
Page({
  data: {
    t: {},
    id: "",
    destination: "",
    startDate: "",
    endDate: "",
    currencies: CODES,
    currencyIndex: 0,
    busy: false,
    error: "",
  },

  async onLoad(q) {
    this.setData({ t: i18n.dict(), id: q.id || "" });
    wx.setNavigationBarTitle({ title: i18n.t(q.id ? "editTripTitle" : "newTripTitle") });
    if (q.id) {
      try {
        const { group } = await call("getGroup", { groupId: q.id });
        this.setData({
          destination: group.destination,
          startDate: group.startDate || "",
          endDate: group.endDate || "",
          currencyIndex: Math.max(0, CODES.indexOf(group.defaultCurrency)),
        });
      } catch (err) {
        this.setData({ error: i18n.errorText(err) });
      }
    }
  },

  onDest(e) {
    this.setData({ destination: e.detail.value });
  },
  onStart(e) {
    this.setData({ startDate: e.detail.value });
  },
  onEnd(e) {
    this.setData({ endDate: e.detail.value });
  },
  clearDates() {
    this.setData({ startDate: "", endDate: "" });
  },
  onCurrency(e) {
    this.setData({ currencyIndex: Number(e.detail.value) });
  },

  async submit() {
    const d = this.data;
    if (!d.destination.trim())
      return this.setData({ error: i18n.errorText({ code: "invalid_input" }) });
    const payload = {
      destination: d.destination.trim(),
      startDate: d.startDate || null,
      endDate: d.endDate || null,
      defaultCurrency: CODES[d.currencyIndex],
    };
    this.setData({ busy: true, error: "" });
    try {
      if (d.id) {
        await call("updateGroup", { groupId: d.id, ...payload });
        wx.navigateBack();
      } else {
        const { groupId } = await call("createGroup", payload);
        wx.redirectTo({ url: `/pages/group/group?id=${groupId}` });
      }
    } catch (err) {
      this.setData({ busy: false, error: i18n.errorText(err) });
    }
  },
});
