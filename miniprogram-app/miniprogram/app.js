const { getInitialLang } = require("./utils/i18n");

App({
  globalData: {
    lang: "zh",
    user: null,
    needsProfile: false,
  },

  onLaunch() {
    if (!wx.cloud) {
      console.error("请使用 2.2.3 或以上的基础库以使用云能力");
      return;
    }
    wx.cloud.init({ env: wx.cloud.DYNAMIC_CURRENT_ENV, traceUser: true });
    this.globalData.lang = getInitialLang();
  },

  /** Ensures the user record exists; resolves with { user, needsProfile }. Cached per launch. */
  login() {
    if (!this._loginPromise) {
      const { call } = require("./utils/api");
      this._loginPromise = call("login").then((r) => {
        this.globalData.user = r.user;
        this.globalData.needsProfile = r.needsProfile;
        return r;
      });
      this._loginPromise.catch(() => {
        this._loginPromise = null;
      });
    }
    return this._loginPromise;
  },
});
