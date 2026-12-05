/** Calls the "api" cloud function. Rejects with { code, ...extra } on failure. */
function call(action, payload) {
  return new Promise((resolve, reject) => {
    wx.cloud.callFunction({
      name: "api",
      data: { action, payload: payload || {} },
      success: (res) => {
        const r = res.result || {};
        if (r.ok) resolve(r.data);
        else reject(Object.assign({ code: r.error || "server_error" }, r));
      },
      fail: (err) => {
        console.error(action, err);
        reject({ code: "network_error" });
      },
    });
  });
}

/** Upload a local temp file to cloud storage, returns its fileID. */
function upload(tempFilePath, dir) {
  const ext = (tempFilePath.match(/\.\w+$/) || [".jpg"])[0];
  const cloudPath = `${dir}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}${ext}`;
  return wx.cloud.uploadFile({ cloudPath, filePath: tempFilePath }).then((r) => r.fileID);
}

module.exports = { call, upload };
