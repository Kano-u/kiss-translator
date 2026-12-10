jest.mock("query-string", () => ({
  stringify: (obj) => new URLSearchParams(obj).toString(),
}));

jest.mock("@streamparser/json", () =>
  jest.requireActual("../../node_modules/@streamparser/json/dist/cjs/index.js")
);

jest.mock("../libs/fetch", () => ({
  fetchData: jest.fn(),
  fetchStream: jest.fn(),
}));

jest.mock("../libs/docInfo", () => ({
  getDocInfo: () => ({}),
}));

const { TextDecoder, TextEncoder } = require("util");
global.TextEncoder = global.TextEncoder || TextEncoder;
global.TextDecoder = global.TextDecoder || TextDecoder;

import {
  doubaoStreamDelta,
  genDoubao,
  parseDoubaoRes,
} from "../builtin-plugins/doubao";
import { handleTranslate } from "./trans";
import { apiTranslate } from "./index";
import {
  DEFAULT_API_LIST,
  OPT_LANGS_TO_SPEC,
  OPT_TRANS_DOUBAO,
  OPT_TRANS_DOUBAO_VOLCENGINE,
} from "../config";
import { fetchData, fetchStream } from "../libs/fetch";

const DOUBAO_URL =
  "https://www.doubao.com/samantha/plugin/stream_article_translate";

const getDoubaoApiSetting = (apiType, overrides = {}) => ({
  ...DEFAULT_API_LIST.find((api) => api.apiType === apiType),
  apiSlug: `${apiType}_test`,
  fetchInterval: 0,
  fetchLimit: 1,
  httpTimeout: 1000,
  ...overrides,
});

describe("豆包翻译接口", () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  test("genDoubao 拼出流式接口的请求体与凭据", () => {
    expect(
      genDoubao({ texts: ["Hello"], to: "zh", apiType: OPT_TRANS_DOUBAO })
    ).toEqual({
      url: DOUBAO_URL,
      body: {
        raw_text: ["Hello"],
        target_lang: "zh",
        translate_service: "1",
        scene: 2,
        frontend_source: 1,
      },
      headers: {
        "Content-type": "application/json",
        Accept: "text/event-stream",
      },
      credentials: "include",
    });

    expect(
      genDoubao({
        texts: ["Hello"],
        to: "zh",
        apiType: OPT_TRANS_DOUBAO_VOLCENGINE,
      }).body.translate_service
    ).toBe("0");
  });

  test("doubaoStreamDelta 把豆包帧转成行协议文本", () => {
    expect(
      doubaoStreamDelta({
        code: 0,
        msg: "success",
        data: {
          items: [
            { index: 2, res: "第三段" },
            { index: 0, res: "第一行\n第二行" },
            { index: "1", res: "非法下标" },
            { index: 3 },
          ],
        },
      })
    ).toBe("2 | 第三段\n0 | 第一行<br>第二行\n");

    expect(doubaoStreamDelta({ code: 0, msg: "success" })).toBe("");
    expect(doubaoStreamDelta(undefined)).toBe("");
  });

  test("doubaoStreamDelta 把错误帧抛成终端错误", () => {
    let error = null;
    try {
      doubaoStreamDelta({ code: 710012001, msg: "not login" });
    } catch (err) {
      error = err;
    }

    expect(error).not.toBeNull();
    expect(error.isAIStreamTerminal).toBe(true);
    expect(error.message).toContain("710012001");
    expect(error.message).toContain("not login");
  });

  test("parseDoubaoRes 把非流式错误体还原成可读错误", () => {
    expect(() => parseDoubaoRes({ code: 710020202, msg: "too many" })).toThrow(
      /710020202.*too many/
    );
    expect(() => parseDoubaoRes("upstream boom")).toThrow(
      /710020702.*upstream boom/
    );
  });

  test("语言映射只放行豆包支持的语言", () => {
    const langMap = OPT_LANGS_TO_SPEC[OPT_TRANS_DOUBAO];

    expect(OPT_LANGS_TO_SPEC[OPT_TRANS_DOUBAO_VOLCENGINE]).toBe(langMap);
    expect(langMap.get("zh-TW")).toBe("zh-Hant");
    expect(langMap.get("pt")).toBe("pt");
    // 豆包不支持的语言必须映射为空，好让上层抛出 not support 而不是发给豆包换回错误码。
    expect(langMap.get("tr")).toBeUndefined();
  });

  test("豆包默认开启聚合与流式，并默认启用", () => {
    expect(
      DEFAULT_API_LIST.find((api) => api.apiType === OPT_TRANS_DOUBAO)
    ).toMatchObject({
      useBatchFetch: true,
      useStream: true,
      isDisabled: false,
    });
  });

  test("handleTranslate 走流式请求并带上浏览器 Cookie", async () => {
    const streamChunks = async function* () {
      yield JSON.stringify({
        code: 0,
        msg: "success",
        data: { items: [{ index: 0, res: "第一段\n第二段" }] },
      });
      yield JSON.stringify({
        code: 0,
        msg: "success",
        data: { items: [{ index: 1, res: "第二段译文" }] },
      });
    };
    fetchStream.mockReturnValueOnce(streamChunks());

    const results = [];
    for await (const chunk of handleTranslate(["one", "two"], {
      from: "en",
      to: "zh-Hant",
      fromLang: "en",
      toLang: "zh-TW",
      langMap: OPT_LANGS_TO_SPEC[OPT_TRANS_DOUBAO],
      glossary: "",
      apiSetting: getDoubaoApiSetting(OPT_TRANS_DOUBAO),
      usePool: false,
    })) {
      results.push(chunk);
    }

    const [url, init] = fetchStream.mock.calls[0];
    expect(url).toBe(DOUBAO_URL);
    expect(init.credentials).toBe("include");
    expect(init.headers).toMatchObject({ Accept: "text/event-stream" });
    expect(JSON.parse(init.body)).toEqual({
      raw_text: ["one", "two"],
      target_lang: "zh-Hant",
      translate_service: "1",
      scene: 2,
      frontend_source: 1,
    });

    expect(results).toEqual([
      { id: 0, result: ["第一段\n第二段", ""] },
      { id: 1, result: ["第二段译文", ""] },
    ]);
    expect(fetchData).not.toHaveBeenCalled();
  });

  // 回归：豆包的流式增量是 `id | 译文` 行协议文本，非聚合路径会把它当译文直接显示成 `0 | 译文`。
  // 豆包只有批量形态，因此在 executeApiTranslate 里恒走聚合。
  const translateDoubaoOnce = async (apiType, overrides = {}) => {
    fetchStream.mockReturnValueOnce(
      (async function* () {
        yield JSON.stringify({
          code: 0,
          msg: "success",
          data: { items: [{ index: 0, res: "你好" }] },
        });
      })()
    );
    const result = await apiTranslate({
      text: "Hello",
      fromLang: "en",
      toLang: "zh-CN",
      textFormat: "text",
      useCache: false,
      usePool: false,
      apiSetting: getDoubaoApiSetting(apiType, {
        useBatchFetch: false,
        ...overrides,
      }),
    });
    return result;
  };

  test("关闭聚合发送请求时译文依然不带 id 前缀", async () => {
    const result = await translateDoubaoOnce(OPT_TRANS_DOUBAO);

    expect(result.trText).toBe("你好");
    expect(fetchStream).toHaveBeenCalledTimes(1);
    expect(JSON.parse(fetchStream.mock.calls[0][1].body).raw_text).toEqual([
      "Hello",
    ]);
  });

  test("火山引擎豆包与重新翻译（cacheMode: refresh）也不带 id 前缀", async () => {
    const volcengine = await translateDoubaoOnce(OPT_TRANS_DOUBAO_VOLCENGINE, {
      cacheMode: "refresh",
    });

    expect(volcengine.trText).toBe("你好");
    expect(fetchStream).toHaveBeenCalledTimes(1);
  });
});
