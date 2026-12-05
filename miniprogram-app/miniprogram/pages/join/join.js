const { call } = require("../../utils/api");
const i18n = require("../../utils/i18n");

/** Landing page for shared invites: /pages/join/join?code=XXXX */
Page({
  data: { t: {}, failed: false },

  async onLoad(q) {
    this.setData({ t: i18n.dict() });
    wx.setNavigationBarTitle({ title: i18n.t("appName") });
    try {
      await getApp().login();
      const { groupId } = await call("joinGroup", { code: q.code || "" });
      wx.redirectTo({ url: `/pages/group/group?id=${groupId}` });
    } catch (err) {
      this.setData({ failed: true });
    }
  },

  home() {
    wx.reLaunch({ url: "/pages/index/index" });
  },
});
