const { call } = require("../../utils/api");
const i18n = require("../../utils/i18n");
const { dateRange } = require("../../utils/format");

Page({
  data: { t: {}, groups: [], loading: true, needsProfile: false, code: "", error: "" },

  onShow() {
    this.setData({ t: i18n.dict() });
    wx.setNavigationBarTitle({ title: i18n.t("appName") });
    this.load();
  },

  onPullDownRefresh() {
    this.load().then(() => wx.stopPullDownRefresh());
  },

  async load() {
    try {
      const app = getApp();
      const { needsProfile } = await app.login();
      const { groups } = await call("listGroups");
      this.setData({
        loading: false,
        error: "",
        needsProfile: needsProfile && app.globalData.needsProfile,
        groups: groups.map((g) => ({
          ...g,
          meta: [
            dateRange(g.startDate, g.endDate),
            i18n.t("members", { n: g.memberCount }),
            g.defaultCurrency,
          ]
            .filter(Boolean)
            .join(" · "),
          badge: g.pendingForMe ? i18n.t("pendingBadge", { n: g.pendingForMe }) : "",
        })),
      });
    } catch (err) {
      this.setData({ loading: false, error: i18n.errorText(err) });
    }
  },

  openGroup(e) {
    wx.navigateTo({ url: `/pages/group/group?id=${e.currentTarget.dataset.id}` });
  },
  newTrip() {
    wx.navigateTo({ url: "/pages/group-edit/group-edit" });
  },
  goProfile() {
    wx.navigateTo({ url: "/pages/profile/profile" });
  },
  goHelp() {
    wx.navigateTo({ url: "/pages/help/help" });
  },
  onCode(e) {
    this.setData({ code: e.detail.value });
  },
  async joinByCode() {
    const code = this.data.code.trim();
    if (!code) return;
    try {
      const { groupId } = await call("joinGroup", { code });
      this.setData({ code: "" });
      wx.navigateTo({ url: `/pages/group/group?id=${groupId}` });
    } catch (err) {
      wx.showToast({ title: i18n.errorText(err), icon: "none" });
    }
  },
});
