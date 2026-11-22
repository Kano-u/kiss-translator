import { isHtmlDocument } from "./libs/htmlDocument";
import {
  readStoredCookie,
  writeEngineCookies,
  writeStoredCookie,
} from "./libs/gm-cookie";

const DOUBAO_HOST = "www.doubao.com";

// 手动粘贴的 Cookie 优先；未设置时使用脚本内置的 Cookie。
const saveDoubaoCookie = async (value) => {
  const cookie = value.trim();
  await writeStoredCookie(DOUBAO_HOST, cookie);
  const saved = await readStoredCookie(DOUBAO_HOST);
  if (cookie && saved !== cookie) {
    window.alert("保存失败：当前脚本管理器不支持 GM.setValue");
    return;
  }
  if (cookie) await writeEngineCookies(DOUBAO_HOST, cookie);
  window.alert(
    cookie ? `豆包 Cookie 已保存（${cookie.length} 字符）` : "已清除手动 Cookie"
  );
};

const promptDoubaoCookie = async () => {
  const input = window.prompt(
    `粘贴 ${DOUBAO_HOST} 的 Cookie（整串；留空则恢复脚本内置 Cookie）`,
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
