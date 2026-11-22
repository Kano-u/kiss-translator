/**
 * @file gm-cookie.js
 * @description 油猴环境的 Cookie 补齐。部分管理器（如安卓 WebView 自带的实现）不会
 * 随跨域 GM 请求发送 Cookie，豆包这种要登录态的接口只能靠显式 Cookie 头。
 */

const STORE_PREFIX = "kiss-gm-cookie:";

const readGm = (key) => {
  if (window.KISS_GM?.[key]) return window.KISS_GM[key];
  if (typeof GM !== "undefined" && GM?.[key]) return GM[key];
  return undefined;
};

export const gmCookieStoreKey = (host) => `${STORE_PREFIX}${host}`;

export const readStoredCookie = async (host) => {
  try {
    const value = await readGm("getValue")?.(gmCookieStoreKey(host));
    return typeof value === "string" ? value.trim() : "";
  } catch (err) {
    return "";
  }
};

export const writeStoredCookie = async (host, value) => {
  const setValue = readGm("setValue");
  if (setValue) await setValue(gmCookieStoreKey(host), `${value || ""}`.trim());
};

const readEngineCookies = async (url) => {
  const list = readGm("cookie")?.list;
  if (!list) return "";
  try {
    const cookies = await list({ url });
    return (cookies || [])
      .filter((cookie) => cookie?.name && cookie?.value)
      .map((cookie) => `${cookie.name}=${cookie.value}`)
      .join("; ");
  } catch (err) {
    return "";
  }
};

/**
 * 解析请求该地址时要显式带上的 Cookie 头：手动粘贴的优先，其次问引擎要。
 *
 * @param {string} url 目标地址。
 * @returns {Promise<string>} Cookie 头内容；没有任何来源时为空字符串。
 */
export const resolveCookieHeader = async (url) => {
  try {
    const host = new URL(url).hostname;
    const stored = await readStoredCookie(host);
    if (stored) return stored;
    return await readEngineCookies(url);
  } catch (err) {
    return "";
  }
};

export const inspectCookieSources = async (url) => {
  const host = new URL(url).hostname;
  const stored = await readStoredCookie(host);
  const engine = await readEngineCookies(url);
  const names = (cookie) =>
    cookie ? cookie.split(";").map((item) => item.split("=")[0].trim()) : [];
  return {
    engineApi: typeof readGm("cookie")?.list === "function",
    engineNames: names(engine),
    storedNames: names(stored),
  };
};
