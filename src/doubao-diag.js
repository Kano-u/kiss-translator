/**
 * @file doubao-diag.js
 * @description 临时自检：把手机端油猴请求豆包的结果回传本机，用于定位接口不通的原因。
 */
import { inspectCookieSources, resolveCookieHeader } from "./libs/gm-cookie";

const TARGET =
  "https://www.doubao.com/samantha/plugin/stream_article_translate";
const REPORT = "http://10.26.26.2:8899/diag";
const PAYLOAD = JSON.stringify({
  raw_text: ["Hello world"],
  target_lang: "zh",
  translate_service: "1",
  scene: 2,
  frontend_source: 1,
});

const globalGm = typeof GM === "undefined" ? undefined : GM;
const gmRequest = (options) =>
  (window.KISS_GM?.xmlHttpRequest || globalGm?.xmlHttpRequest)(options);

const send = (stage, data) =>
  gmRequest({
    method: "POST",
    url: REPORT,
    headers: { "Content-type": "application/json" },
    data: JSON.stringify({ stage, data }),
    responseType: "text",
  });

const describeCookie = (cookie) =>
  cookie
    ? `${cookie.split(";").length} 项 [${cookie
        .split(";")
        .map((item) => item.split("=")[0].trim())
        .join(", ")}]`
    : "(空)";

const probeEnv = async () => ({
  ua: navigator.userAgent,
  url: window.location.href,
  cookieEnabled: navigator.cookieEnabled,
  xmlHttpRequest: typeof (
    window.KISS_GM?.xmlHttpRequest || globalGm?.xmlHttpRequest
  ),
  registerMenuCommand: typeof (
    globalGm?.registerMenuCommand || globalGm?.GM_registerMenuCommand
  ),
  cookieSources: await inspectCookieSources(TARGET),
});

// 本机服务器会记下收到的请求头，用来确认注入的 Cookie 头有没有真的发出去
const probeHeader = () =>
  new Promise((resolve) => {
    gmRequest({
      method: "POST",
      url: REPORT,
      headers: { "Content-type": "application/json", cookie: "kissprobe=1" },
      cookie: "kisstdetail=1",
      data: JSON.stringify({ stage: "headerProbe" }),
      responseType: "text",
      onload: (event) => resolve({ status: event.status }),
      onerror: () => resolve({ error: "onerror" }),
      ontimeout: () => resolve({ error: "timeout" }),
    });
  });

const doubaoOptions = (cookieHeader, extra) => ({
  method: "POST",
  url: TARGET,
  headers: {
    "Content-type": "application/json",
    Accept: "text/event-stream",
    cookie: cookieHeader,
  },
  cookie: cookieHeader,
  anonymous: false,
  data: PAYLOAD,
  ...extra,
});

// responseType "text"：整段响应体一次拿到（引擎不支持流式时生产代码也走这条路）
const probeBuffered = (cookieHeader) =>
  new Promise((resolve) => {
    gmRequest(
      doubaoOptions(cookieHeader, {
        responseType: "text",
        onload: (event) =>
          resolve({
            status: event.status,
            headers: String(event.responseHeaders || "").slice(0, 200),
            bodyHead: String(event.responseText || event.response || "").slice(
              0,
              400
            ),
          }),
        onerror: (e) => resolve({ error: String(e?.error || "onerror") }),
        ontimeout: () => resolve({ error: "timeout" }),
      })
    );
  });

const probeStream = (cookieHeader) =>
  new Promise((resolve) => {
    let hasReader = false;
    let chunkCount = 0;
    let sample = "";
    let lastProgressLength = 0;
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      resolve({ hasReader, chunkCount, sample: sample.slice(0, 300) });
    };
    gmRequest(
      doubaoOptions(cookieHeader, {
        responseType: "stream",
        onloadstart: async ({ response } = {}) => {
          if (!response?.getReader) return;
          hasReader = true;
          try {
            const reader = response.getReader();
            const decoder = new TextDecoder();
            for (;;) {
              const { done: readerDone, value } = await reader.read();
              if (readerDone) break;
              chunkCount += 1;
              sample += decoder.decode(value, { stream: true });
            }
          } catch (err) {
            sample += `[reader error] ${err?.message || err}`;
          }
        },
        onprogress: (event) => {
          chunkCount += 1;
          const text = String(event?.responseText || "");
          if (text.length > lastProgressLength) {
            sample += text.slice(lastProgressLength);
            lastProgressLength = text.length;
          }
        },
        onload: (event) => {
          const text = String(event?.responseText || event?.response || "");
          if (text.length > lastProgressLength)
            sample += text.slice(lastProgressLength);
          setTimeout(done, 800);
        },
        onerror: (e) => {
          sample += `[error] ${e?.error || ""}`;
          done();
        },
        ontimeout: () => {
          sample += "[timeout]";
          done();
        },
      })
    );
  });

export const runDoubaoDiag = async () => {
  const results = { env: await probeEnv() };
  await send("env", results.env);

  results.headerProbe = await probeHeader();
  await send("headerProbe", results.headerProbe);

  const cookieHeader = await resolveCookieHeader(TARGET);
  results.cookie = describeCookie(cookieHeader);

  results.buffered = await probeBuffered(cookieHeader);
  await send("buffered", { cookie: results.cookie, ...results.buffered });

  results.stream = await probeStream(cookieHeader);
  await send("stream", results.stream);

  await send("result", results);
  window.alert(`豆包自检完成\n${JSON.stringify(results, null, 1)}`);
};
