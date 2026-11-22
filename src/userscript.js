import { isHtmlDocument } from "./libs/htmlDocument";
import { readStoredCookie, writeStoredCookie } from "./libs/gm-cookie";

const DOUBAO_HOST = "www.doubao.com";

// 安卓上的油猴引擎不发跨域 Cookie，豆包登录态只能靠手动粘贴的 Cookie。
const saveDoubaoCookie = async (value) => {
  await writeStoredCookie(DOUBAO_HOST, value);
  window.alert(value.trim() ? "豆包 Cookie 已保存" : "已清除手动 Cookie");
};

const promptDoubaoCookie = async () => {
  const input = window.prompt(
    `粘贴 ${DOUBAO_HOST} 的 Cookie（整串；留空则改用引擎读到的 Cookie）`,
    await readStoredCookie(DOUBAO_HOST)
  );
  if (input === null) return;
  await saveDoubaoCookie(input);
};

const registerDoubaoCookieMenu = () => {
  const register =
    globalThis.GM?.registerMenuCommand || globalThis.GM_registerMenuCommand;
  if (!register) return;
  register("设置豆包 Cookie", promptDoubaoCookie);
};

// SVG/XML 等非 HTML 文档直接跳过，避免 react-dom 等依赖在求值阶段崩溃
// 使用 require 延迟求值依赖（静态 import 会被提升，无法被条件判断拦截）
if (isHtmlDocument(document)) {
  const hash = window.location.hash;
  if (hash === "#doubao-cookie") {
    promptDoubaoCookie();
  } else if (hash.startsWith("#doubao-cookie=")) {
    saveDoubaoCookie(decodeURIComponent(hash.slice("#doubao-cookie=".length)));
  } else {
    registerDoubaoCookieMenu();
    // 启动前端翻译流程，并传入 isUserscript = true 标识为油猴脚本模式运行
    require("./common").run(true);
  }
}
