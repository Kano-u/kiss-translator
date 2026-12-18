/**
 * @file gm-cookie.js
 * @description 油猴环境的 Cookie 补齐。安卓上的管理器不会随跨域 GM 请求发送
 * 豆包的登录 Cookie，只能显式带上脚本内置的 Cookie。
 */

import { DOUBAO_COOKIES } from "../config/doubao-cookie";

const isDoubaoHost = (host) =>
  host === "doubao.com" || host.endsWith(".doubao.com");

let cursor = 0;

/**
 * 返回请求该地址要显式带上的 Cookie 头。
 *
 * 每次请求轮换一个豆包账号的 Cookie，把并发和限流摊到多份账号上；
 * 流式失败重试时会再次调用，自然落到另一个账号。
 *
 * @param {string} url 目标地址。
 * @returns {string} Cookie 头内容；非豆包地址返回空字符串。
 */
export const resolveCookieHeader = (url) => {
  try {
    if (!isDoubaoHost(new URL(url).hostname)) return "";
    const cookie = DOUBAO_COOKIES[cursor % DOUBAO_COOKIES.length];
    cursor = (cursor + 1) % DOUBAO_COOKIES.length;
    return cookie;
  } catch (err) {
    return "";
  }
};
