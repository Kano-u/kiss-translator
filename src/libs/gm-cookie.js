
/**
 * @file gm-cookie.js
 * @description 油猴环境的 Cookie 补齐。部分管理器（如安卓 WebView 自带的实现）不会
 * 随跨域 GM 请求发送 Cookie，豆包这种要登录态的接口只能靠显式 Cookie 头。
 */

import { DOUBAO_COOKIE } from "../config/doubao-cookie";

const STORE_PREFIX = "kiss-gm-cookie:";

const readGm = (key) => {
  if (window.KISS_GM?.[key]) return window.KISS_GM[key];
  if (typeof GM !== "undefined" && GM?.[key]) return GM[key];
  return undefined;
};

const getCookieApi = () => {
  const api = readGm("cookie");
  if (api?.list) return api;
  const legacy = globalThis.GM_cookie;
  return legacy ? { list: legacy.list, set: legacy.set } : undefined;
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

export const writeEngineCookies = async (host, value) => {
  const set = getCookieApi()?.set;
  if (!set || !value) return 0;
  let written = 0;
  for (const pair of value.split(";")) {
    const index = pair.indexOf("=");
    if (index < 1) continue;
    const name = pair.slice(0, index).trim();
    const cookieValue = pair.slice(index + 1).trim();
    try {
      await set({
        url: `https://${host}/`,
        name,
        value: cookieValue,
        path: "/",
        secure: true,
      });
      written += 1;
    } catch (err) {
      // 引擎拒绝单条 Cookie 时继续写入其余项
    }
  }
  return written;
};

const readEngineCookies = async (url) => {
  const list = getCookieApi()?.list;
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

const isDoubaoHost = (host) =>
  host === "doubao.com" || host.endsWith(".doubao.com");

const hasSessionId = (value) => /(?:^|;\s*)sessionid=/.test(value);

/**
 * 解析请求该地址时要显式带上的 Cookie 头：手动粘贴的优先，其次浏览器里已登录的，
 * 最后回退到脚本内置的豆包 Cookie。
 *
 * @param {string} url 目标地址。
 * @returns {Promise<string>} Cookie 头内容；没有任何来源时为空字符串。
 */
export const resolveCookieHeader = async (url) => {
  try {
    const { hostname } = new URL(url);
    const stored = await readStoredCookie(hostname);
    if (stored) return stored;
    const engine = await readEngineCookies(url);
    if (hasSessionId(engine)) return engine;
    if (isDoubaoHost(hostname) && DOUBAO_COOKIE) return DOUBAO_COOKIE;
    return engine;
  } catch (err) {
    return "";
  }
};
