/**
 * Single cloud function "api": routes { action, payload } to handlers.js.
 * The caller's identity comes from cloud.getWXContext().OPENID (set by WeChat, not the client).
 */
const cloud = require("wx-server-sdk");
const { createHandlers, AppError } = require("./handlers");
const { createRepo } = require("./repo");

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

async function ocr(fileID) {
  const { fileList } = await cloud.getTempFileURL({ fileList: [fileID] });
  const imgUrl = fileList[0] && fileList[0].tempFileURL;
  try {
    const res = await cloud.openapi.ocr.printedText({ type: "photo", imgUrl });
    return (res.items || []).map((i) => i.text).join("\n");
  } finally {
    // Receipts are only needed for recognition; don't keep them.
    cloud.deleteFile({ fileList: [fileID] }).catch(() => {});
  }
}

const handlers = createHandlers(createRepo(db), { ocr });

exports.main = async (event) => {
  const { OPENID } = cloud.getWXContext();
  const { action, payload } = event || {};
  if (!OPENID) return { ok: false, error: "unauthorized" };
  const fn = Object.prototype.hasOwnProperty.call(handlers, action) ? handlers[action] : null;
  if (!fn) return { ok: false, error: "unknown_action" };
  try {
    return { ok: true, data: await fn(OPENID, payload || {}) };
  } catch (err) {
    if (err instanceof AppError) return { ok: false, error: err.code, ...err.extra };
    console.error(action, err);
    return { ok: false, error: "server_error" };
  }
};
