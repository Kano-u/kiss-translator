jest.mock("../config/doubao-cookie", () => ({
  DOUBAO_COOKIE: "sessionid=baked; ttwid=baked",
}));

import { resolveCookieHeader } from "./gm-cookie";

describe("gm-cookie", () => {
  test("uses the built-in Doubao cookie", () => {
    expect(
      resolveCookieHeader("https://www.doubao.com/samantha/plugin")
    ).toBe("sessionid=baked; ttwid=baked");
  });

  test("covers Doubao subdomains", () => {
    expect(resolveCookieHeader("https://www.doubao.com/api")).toBe(
      "sessionid=baked; ttwid=baked"
    );
  });

  test("never sends the Doubao cookie to other hosts", () => {
    expect(resolveCookieHeader("https://example.com/api")).toBe("");
  });

  test("ignores invalid URLs", () => {
    expect(resolveCookieHeader("not a url")).toBe("");
  });
});
