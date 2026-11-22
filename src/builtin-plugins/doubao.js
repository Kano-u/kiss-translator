import { OPT_TRANS_DOUBAO, OPT_TRANS_DOUBAO_VOLCENGINE } from "../config";

/**
 * 构造豆包插件翻译接口（stream_article_translate）的请求。
 *
 * 该接口没有请求签名，登录态完全靠浏览器 Cookie，所以必须带 `credentials: "include"`
 * （内容脚本会把请求转给 background 发出，init 会原样透传过去）。
 *
 * 两条铁律：`scene` 必须是数字（传字符串会回错误码 710010202）；`translate_service` 必须是字符串。
 *
 * @param {Object} params
 * @param {Array<string>} params.texts 待翻译的原文数组（一批最多 50 段、10000 字符）
 * @param {string} params.to 已映射成豆包语言码的目标语言
 * @param {string} params.apiType 翻译接口类型，决定 translate_service
 * @returns {{url: string, body: Object, headers: Object, credentials: string}}
 */
export const genDoubao = ({ texts, to, apiType }) => {
  const body = {
    raw_text: texts,
    target_lang: to,
    translate_service: DOUBAO_ENGINES[apiType],
    // scene：1 整页 / 2 AI 阅读器 / 3 划词 / 4 截图 / 5 图片文字 / 6 悬停。
    scene: 2,
    frontend_source: 1,
  };

  return {
    url: "https://www.doubao.com/samantha/plugin/stream_article_translate",
    body,
    headers: {
      "Content-type": "application/json",
      Accept: "text/event-stream",
    },
    credentials: "include",
  };
};

const DOUBAO_ENGINES = {
  // translate_service：0 火山引擎，1 豆包 AI。
  [OPT_TRANS_DOUBAO]: "1",
  [OPT_TRANS_DOUBAO_VOLCENGINE]: "0",
};

const DOUBAO_ERROR_HINTS = {
  710012001: "豆包登录态已失效：请在浏览器里登录 www.doubao.com 后再试。",
  710010202: "豆包接口报系统错误（通常是请求字段类型不对）。",
  710020202: "豆包接口报插件错误（通常是单次段落数超过 50 段）。",
  710020702: "豆包接口报流错误（通常是目标语言不受支持）。",
};

/**
 * 生成豆包错误码的可读文案。
 * @param {number} code 豆包业务码
 * @param {string} [detail] 原始 msg 或响应体片段，仅用于定位没有文案的错误
 * @returns {string} 可读错误文案
 */
const describeDoubaoError = (code, detail) => {
  const suffix = detail ? `，原始信息：${detail}` : "";
  const hint = DOUBAO_ERROR_HINTS[code] || "豆包接口返回未知错误";
  return `${hint}（code=${code}${suffix}）`;
};

/**
 * 把一帧 SSE JSON 转换成 kiss-translator 行协议文本（`id | 译文`，译文内部换行写成 `<br>`）。
 *
 * 为什么用行协议而不是拼 JSON：`getStreamDelta` 每帧独立调用，聚合批次的并发请求又不能共享
 * 模块级状态，而 JSON 数组只能有一个开头，逐帧拼不出合法文档；行协议的每一行天然自洽，
 * 正好交给流式层既有的 `parseStreamingSegments` 按 `<id>|<译文>` 解析。
 * 同一 id 重复出现时由流式层的 processedIds 保留先到的那条（与豆包网页版回填口径一致）。
 *
 * @param {Object} frame 解析后的 SSE data JSON
 * @returns {string} 行协议增量文本，无增量则返回空字符串
 */
export const doubaoStreamDelta = (frame) => {
  if (!frame || typeof frame !== "object") return "";

  if (typeof frame.code === "number" && frame.code !== 0) {
    const error = new Error(describeDoubaoError(frame.code, frame.msg));
    // 流式层会吞掉单帧异常，只有这个标记能让豆包的错误码冒到上层。
    error.isAIStreamTerminal = true;
    throw error;
  }

  const items = frame.data?.items;
  if (!Array.isArray(items)) return "";

  let delta = "";
  for (const item of items) {
    const index = item?.index;
    const res = item?.res;
    if (!Number.isInteger(index) || typeof res !== "string") continue;
    delta += `${index} | ${res.replace(/\r?\n/g, "<br>")}\n`;
  }
  return delta;
};

/**
 * 解析豆包的非流式响应。
 *
 * 豆包只有流式端点：流式失败后回退到非流式时，响应体只可能是纯 JSON 错误体
 * （参数错误、段落超限、登录态失效），这里把错误码还原成可读文案。
 *
 * @param {*} res 接口原始响应
 * @returns {never} 恒抛错
 */
export const parseDoubaoRes = (res) => {
  const isPlainBody = typeof res === "string";
  const hasCode = !isPlainBody && typeof res?.code === "number";
  const code = hasCode ? res.code : 710020702;
  const detail = isPlainBody ? res.slice(0, 200) : res?.msg;
  throw new Error(describeDoubaoError(code, detail));
};
