const { call, upload } = require("../../utils/api");
const i18n = require("../../utils/i18n");

/** Avatar + nickname (WeChat 头像昵称填写), language, help. */
Page({
  data: {
    t: {},
    user: null,
    nickname: "",
    avatarUrl: "",
    lang: "zh",
    busy: false,
    message: "",
    ok: true,
  },

  async onLoad() {
    this.applyLang();
    const app = getApp();
    const { user } = await app.login();
    this.setData({ user, nickname: user.nickname, avatarUrl: user.avatarUrl });
  },

  applyLang() {
    this.setData({ t: i18n.dict(), lang: i18n.lang() });
    wx.setNavigationBarTitle({ title: i18n.t("profile") });
  },

  async onChooseAvatar(e) {
    try {
      const fileID = await upload(e.detail.avatarUrl, "avatars");
      this.setData({ avatarUrl: fileID, user: { ...this.data.user, avatarUrl: fileID } });
    } catch (err) {
      this.setData({ message: i18n.errorText(err), ok: false });
    }
  },
  onNickname(e) {
    this.setData({ nickname: e.detail.value });
  },

  async save() {
    const nickname = (this.data.nickname || "").trim();
    if (!nickname)
      return this.setData({ message: i18n.errorText({ code: "invalid_input" }), ok: false });
    this.setData({ busy: true, message: "" });
    try {
      const { user } = await call("updateProfile", { nickname, avatarUrl: this.data.avatarUrl });
      const app = getApp();
      app.globalData.user = user;
      app.globalData.needsProfile = false;
      this.setData({ user, busy: false, message: i18n.t("saved"), ok: true });
    } catch (err) {
      this.setData({ busy: false, message: i18n.errorText(err), ok: false });
    }
  },

  setLang(e) {
    i18n.setLang(e.currentTarget.dataset.lang);
    this.applyLang();
  },

  goHelp() {
    wx.navigateTo({ url: "/pages/help/help" });
  },
});
