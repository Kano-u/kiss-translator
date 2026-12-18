import { genDoubao, doubaoStreamDelta } from "../builtin-plugins/doubao";
import { OPT_TRANS_DOUBAO } from "../config/apiConstants";
import { DOUBAO_COOKIES } from "../config/doubao-cookie";
import { createSSEParser } from "./stream";

export const DOUBAO_TEST_TIMEOUT = 20000;
const DOUBAO_TEST_RULE_ID = 990001;

/**
 * 从 Cookie 中提取一个不可还原的账号标识，避免在设置页展示完整登录凭据。
 * @param {string} cookie 豆包 Cookie 头内容
 * @returns {string} 账号标识；找不到 sessionid 时返回空字符串
 */
export const getDoubaoAccountIdentity = (cookie) => {
  const match = /(?:^|;\s*)sessionid=([^;]+)/.exec(String(cookie || ""));
  if (!match?.[1]) return "";
  const value = match[1];
  return value.length > 6 ? `sessionid=…${value.slice(-6)}` : "sessionid=…";
};

/**
 * 读取构建时写入的豆包账号列表。
 * @param {string[]} [cookies=DOUBAO_COOKIES] Cookie 列表
 * @returns {{index: number, cookie: string, identity: string}[]} 账号列表
 */
export const getDoubaoAccounts = (cookies = DOUBAO_COOKIES) =>
  (Array.isArray(cookies) ? cookies : [])
    .filter((cookie) => typeof cookie === "string" && cookie.trim())
    .map((cookie, index) => ({
      index,
      cookie,
      identity: getDoubaoAccountIdentity(cookie),
    }));

const buildTestRequest = () => {
  const { url, body, headers } = genDoubao({
    texts: ["Hello"],
    to: "zh",
    apiType: OPT_TRANS_DOUBAO,
  });
  return { url, headers, body: JSON.stringify(body) };
};

/**
 * 把豆包测试接口的响应解析成测试结果。
 * @param {string} text 响应正文（SSE 或纯 JSON 错误体）
 * @param {number} [status=200] HTTP 状态码
 * @returns {{preview: string}} 测试结果与译文预览
 */
export const parseDoubaoTestResponse = (text, status = 200) => {
  const raw = typeof text === "string" ? text : "";
  if (status && (status < 200 || status >= 300)) {
    const detail = raw.trim().slice(0, 200);
    throw new Error(
      `豆包接口返回 HTTP ${status}${detail ? `：${detail}` : ""}`
    );
  }

  const trimmed = raw.trim();
  if (!trimmed) throw new Error("豆包接口返回了空响应");

  let preview = "";
  let sawFrame = false;
  const consume = (data) => {
    let frame;
    try {
      frame = typeof data === "string" ? JSON.parse(data) : data;
    } catch {
      throw new Error("豆包接口返回了无法解析的数据");
    }
    sawFrame = true;
    const delta = doubaoStreamDelta(frame);
    for (const line of delta.split("\n")) {
      const match = /^\d+ \| (.*)$/.exec(line);
      if (match) preview += `${match[1].replace(/<br>/g, "\n")}\n`;
    }
  };

  let whole;
  try {
    whole = JSON.parse(trimmed);
  } catch {
    whole = undefined;
  }
  if (whole && typeof whole === "object") {
    consume(whole);
  } else {
    const parseSSE = createSSEParser();
    for (const data of [...parseSSE(raw), ...parseSSE("\n\n")]) {
      if (typeof data === "string" && !data.trim()) continue;
      consume(data);
    }
  }

  if (!sawFrame) throw new Error("豆包接口没有返回有效的测试结果");
  return { preview: preview.trim() };
};

const getGmRequest = () => {
  if (globalThis.GM?.xmlHttpRequest) return globalThis.GM.xmlHttpRequest;
  if (globalThis.KISS_GM?.xmlHttpRequest)
    return globalThis.KISS_GM.xmlHttpRequest;
  return null;
};

const readGmResponseText = (event) => {
  if (typeof event?.responseText === "string") return event.responseText;
  if (typeof event?.response?.responseText === "string")
    return event.response.responseText;
  if (typeof event?.response === "string") return event.response;
  return "";
};

const requestViaGm = (
  cookie,
  { url, headers, body },
  timeout,
  xmlHttpRequest
) =>
  new Promise((resolve, reject) => {
    let settled = false;
    const finish = (fn, value) => {
      if (settled) return;
      settled = true;
      fn(value);
    };
    const requestHeaders = { ...headers, cookie };
    const handle = xmlHttpRequest({
      method: "POST",
      url,
      headers: requestHeaders,
      data: body,
      anonymous: false,
      timeout,
      responseType: "text",
      cookie,
      onload: (event) =>
        finish(resolve, {
          status: event?.status ?? 0,
          text: readGmResponseText(event),
        }),
      onerror: () => finish(reject, new Error("豆包账号测试网络请求失败")),
      onabort: () => finish(reject, new Error("豆包账号测试已取消")),
      ontimeout: () => finish(reject, new Error("豆包账号测试超时")),
    });
    if (settled) handle?.abort?.();
  });

const requestViaExtension = async (cookie, { url, headers, body }, timeout) => {
  const api = globalThis.browser || globalThis.chrome;
  const dnr = api?.declarativeNetRequest;
  if (!dnr?.updateSessionRules) {
    throw new Error("当前环境不支持使用指定 Cookie 测试豆包账号");
  }

  let tabId;
  try {
    tabId = (await api.tabs?.getCurrent?.())?.id;
  } catch {
    tabId = undefined;
  }

  const rule = {
    id: DOUBAO_TEST_RULE_ID,
    priority: 1,
    action: {
      type: "modifyHeaders",
      requestHeaders: [{ header: "cookie", operation: "set", value: cookie }],
    },
    condition: {
      urlFilter: `|${url}|`,
      resourceTypes: ["xmlhttprequest"],
      ...(Number.isInteger(tabId) ? { tabIds: [tabId] } : {}),
    },
  };
  await dnr.updateSessionRules({
    removeRuleIds: [DOUBAO_TEST_RULE_ID],
    addRules: [rule],
  });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const response = await fetch(url, {
      method: "POST",
      headers,
      body,
      credentials: "include",
      signal: controller.signal,
    });
    return { status: response.status, text: await response.text() };
  } catch (error) {
    if (error?.name === "AbortError") throw new Error("豆包账号测试超时");
    throw error;
  } finally {
    clearTimeout(timer);
    try {
      await dnr.updateSessionRules({ removeRuleIds: [DOUBAO_TEST_RULE_ID] });
    } catch {
      // 临时规则清理失败不覆盖真正的测试结果。
    }
  }
};

/**
 * 用指定账号的 Cookie 单独请求一次豆包翻译接口，验证该账号登录态。
 * @param {string} cookie 豆包 Cookie 头内容
 * @param {{timeout?: number}} [options] 测试选项
 * @returns {Promise<{preview: string}>} 测试结果与译文预览
 */
export const testDoubaoAccount = async (
  cookie,
  { timeout = DOUBAO_TEST_TIMEOUT } = {}
) => {
  if (typeof cookie !== "string" || !cookie.trim()) {
    throw new Error("豆包账号 Cookie 为空");
  }
  const request = buildTestRequest();
  const xmlHttpRequest = getGmRequest();
  const response = xmlHttpRequest
    ? await requestViaGm(cookie, request, timeout, xmlHttpRequest)
    : await requestViaExtension(cookie, request, timeout);
  return parseDoubaoTestResponse(response.text, response.status);
};
