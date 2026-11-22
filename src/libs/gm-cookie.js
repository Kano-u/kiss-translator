/**
 * @file gm-cookie.js
 * @description 油猴环境的 Cookie 补齐。安卓上的管理器不会随跨域 GM 请求发送
 * 豆包的登录 Cookie，只能显式带上脚本内置的 Cookie。
 */

import { DOUBAO_COOKIE } from "../config/doubao-cookie";

const isDoubaoHost = (host) =>
  host === "doubao.com" || host.endsWith(".doubao.com");

/**
 * 返回请求该地址要显式带上的 Cookie 头。
 *
 * @param {string} url 目标地址。
 * @returns {string} Cookie 头内容；非豆包地址返回空字符串。
 */
export const resolveCookieHeader = (url) => {
  try {
    return isDoubaoHost(new URL(url).hostname) ? DOUBAO_COOKIE : "";
  } catch (err) {
    return "";
  }
};
