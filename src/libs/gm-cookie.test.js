jest.mock("../config/doubao-cookie", () => ({
  DOUBAO_COOKIES: ["sessionid=baked; ttwid=baked", "sessionid=second; ttwid=two"],
}));

import { resolveCookieHeader } from "./gm-cookie";

describe("gm-cookie", () => {
  test("uses the built-in Doubao cookies", () => {
    expect([
      "sessionid=baked; ttwid=baked",
      "sessionid=second; ttwid=two",
    ]).toContain(resolveCookieHeader("https://www.doubao.com/samantha/plugin"));
  });

  test("rotates through every Doubao cookie", () => {
    const first = resolveCookieHeader("https://www.doubao.com/api");
    const second = resolveCookieHeader("https://www.doubao.com/api");
    expect(first).not.toBe(second);
    expect(resolveCookieHeader("https://www.doubao.com/api")).toBe(first);
  });

  test("covers Doubao subdomains", () => {
    expect(
      resolveCookieHeader("https://www.doubao.com/api")
    ).toMatch(/^sessionid=/);
  });

  test("never sends the Doubao cookie to other hosts", () => {
    expect(resolveCookieHeader("https://example.com/api")).toBe("");
  });

  test("ignores invalid URLs", () => {
    expect(resolveCookieHeader("not a url")).toBe("");
  });
});
