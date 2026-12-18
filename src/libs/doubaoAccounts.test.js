import {
  getDoubaoAccountIdentity,
  getDoubaoAccounts,
  parseDoubaoTestResponse,
  testDoubaoAccount,
} from "./doubaoAccounts";

jest.mock("@streamparser/json", () => ({ JSONParser: jest.fn() }));
jest.mock("../config/doubao-cookie", () => ({
  DOUBAO_COOKIES: ["sessionid=abcdef123456; other=1", "sessionid=abcdef987654"],
}));

const SSE =
  'id:0\nevent:json\ndata:{"code":0,"data":{"items":[{"index":0,"res":"你好<br>世界"}]}}\n\nevent:done\ndata:\n\n';

afterEach(() => {
  delete globalThis.GM;
  delete globalThis.KISS_GM;
  delete globalThis.browser;
  delete globalThis.chrome;
  delete globalThis.fetch;
});

test("lists configured accounts with masked identities only", () => {
  expect(getDoubaoAccountIdentity("sessionid=abcdef123456; foo=1")).toBe(
    "sessionid=…123456"
  );
  expect(getDoubaoAccountIdentity("foo=1")).toBe("");
  expect(getDoubaoAccountIdentity("sessionid=abc")).toBe("sessionid=…");
  expect(getDoubaoAccounts(["sessionid=1", "", "  ", "sessionid=2"])).toEqual([
    { index: 0, cookie: "sessionid=1", identity: "sessionid=…" },
    { index: 1, cookie: "sessionid=2", identity: "sessionid=…" },
  ]);
  expect(getDoubaoAccounts()).toHaveLength(2);
});

test("parses successful SSE and whole JSON error responses", () => {
  expect(parseDoubaoTestResponse(SSE)).toEqual({ preview: "你好\n世界" });
  expect(() => parseDoubaoTestResponse("", 200)).toThrow(/空响应/);
  expect(() => parseDoubaoTestResponse("oops", 502)).toThrow(/HTTP 502/);
  expect(() =>
    parseDoubaoTestResponse('{"code":710012001,"msg":"login"}', 200)
  ).toThrow();
  expect(() => parseDoubaoTestResponse("not-json", 200)).toThrow(
    /没有返回有效/
  );
});

test("tests an account through GM XMLHttpRequest with the explicit cookie", async () => {
  const xmlHttpRequest = jest.fn((options) => {
    options.onload({ status: 200, responseText: SSE });
    return { abort: jest.fn() };
  });
  globalThis.GM = { xmlHttpRequest };

  await expect(testDoubaoAccount("sessionid=target")).resolves.toEqual({
    preview: "你好\n世界",
  });
  expect(xmlHttpRequest).toHaveBeenCalledWith(
    expect.objectContaining({
      method: "POST",
      url: expect.stringContaining("/samantha/plugin/stream_article_translate"),
      cookie: "sessionid=target",
      anonymous: false,
      responseType: "text",
      headers: expect.objectContaining({ cookie: "sessionid=target" }),
    })
  );
});

test("tests an account through a temporary extension header rule", async () => {
  const updateSessionRules = jest.fn().mockResolvedValue(undefined);
  globalThis.chrome = {
    declarativeNetRequest: { updateSessionRules },
    tabs: { getCurrent: jest.fn().mockResolvedValue({ id: 7 }) },
  };
  globalThis.fetch = jest.fn().mockResolvedValue({
    status: 200,
    text: jest.fn().mockResolvedValue(SSE),
  });

  await expect(testDoubaoAccount("sessionid=ext")).resolves.toEqual({
    preview: "你好\n世界",
  });
  expect(updateSessionRules).toHaveBeenNthCalledWith(1, {
    removeRuleIds: [990001],
    addRules: [
      expect.objectContaining({
        id: 990001,
        action: {
          type: "modifyHeaders",
          requestHeaders: [
            { header: "cookie", operation: "set", value: "sessionid=ext" },
          ],
        },
        condition: expect.objectContaining({ tabIds: [7] }),
      }),
    ],
  });
  expect(updateSessionRules).toHaveBeenNthCalledWith(2, {
    removeRuleIds: [990001],
  });
  expect(globalThis.fetch).toHaveBeenCalledWith(
    expect.stringContaining("/samantha/plugin/stream_article_translate"),
    expect.objectContaining({
      method: "POST",
      credentials: "include",
    })
  );
});

test("fails clearly when no request transport is available", async () => {
  await expect(testDoubaoAccount("sessionid=target")).rejects.toThrow(
    /不支持使用指定 Cookie/
  );
  await expect(testDoubaoAccount("")).rejects.toThrow(/Cookie 为空/);
});
