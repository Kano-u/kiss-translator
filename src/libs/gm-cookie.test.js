jest.mock("../config/doubao-cookie", () => ({
  DOUBAO_COOKIE: "sessionid=baked; ttwid=baked",
}));

import {
  readStoredCookie,
  resolveCookieHeader,
  writeEngineCookies,
  writeStoredCookie,
} from "./gm-cookie";

const installGm = ({ stored = "", engine = "", set } = {}) => {
  const setValue = jest.fn(async (key, value) => {
    storedMap.set(key, value);
  });
  const storedMap = new Map();
  if (stored) storedMap.set("kiss-gm-cookie:www.doubao.com", stored);
  window.KISS_GM = {
    getValue: jest.fn(async (key) => storedMap.get(key)),
    setValue,
    ...(engine || set
      ? {
          cookie: {
            list: jest.fn(async () =>
              engine
                ? [
                    { name: "sessionid", value: engine },
                    { name: "ttwid", value: "engine" },
                  ]
                : []
            ),
            set,
          },
        }
      : {}),
  };
  return { setValue, storedMap };
};

describe("gm-cookie", () => {
  afterEach(() => {
    delete window.KISS_GM;
    delete globalThis.GM_cookie;
  });

  test("falls back to the built-in Doubao cookie", async () => {
    installGm();
    await expect(
      resolveCookieHeader("https://www.doubao.com/samantha/plugin")
    ).resolves.toBe("sessionid=baked; ttwid=baked");
  });

  test("manual cookie overrides the built-in one", async () => {
    installGm({ stored: "sessionid=manual" });
    await expect(
      resolveCookieHeader("https://www.doubao.com/samantha/plugin")
    ).resolves.toBe("sessionid=manual");
  });

  test("a logged-in engine session overrides the built-in one", async () => {
    installGm({ engine: "engine-session" });
    await expect(
      resolveCookieHeader("https://www.doubao.com/samantha/plugin")
    ).resolves.toBe("sessionid=engine-session; ttwid=engine");
  });

  test("other hosts never receive the Doubao cookie", async () => {
    installGm();
    await expect(resolveCookieHeader("https://example.com/api")).resolves.toBe(
      ""
    );
  });

  test("persists and reads back the manual cookie", async () => {
    const { setValue } = installGm();
    await writeStoredCookie("www.doubao.com", " sessionid=manual ");
    expect(setValue).toHaveBeenCalledWith(
      "kiss-gm-cookie:www.doubao.com",
      "sessionid=manual"
    );
    await expect(readStoredCookie("www.doubao.com")).resolves.toBe(
      "sessionid=manual"
    );
  });

  test("writes every cookie pair into the engine jar", async () => {
    const set = jest.fn(async () => {});
    installGm({ set });
    await expect(
      writeEngineCookies("www.doubao.com", "sessionid=1; uid_tt=2")
    ).resolves.toBe(2);
    expect(set).toHaveBeenCalledWith(
      expect.objectContaining({ name: "sessionid", value: "1" })
    );
    expect(set).toHaveBeenCalledWith(
      expect.objectContaining({ name: "uid_tt", value: "2" })
    );
  });
});
