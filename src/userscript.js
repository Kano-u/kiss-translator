import { run } from "./common";
import { runDoubaoDiag } from "./doubao-diag";
import { ensureDoubaoApis } from "./libs/storage";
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

// 启动前端翻译流程，并传入 isUserscript = true 标识为油猴脚本模式运行
// 豆包接口来自本仓库的改动，先补进存储设置，再用油猴脚本模式启动前端翻译流程
// 临时：URL 带 #doubao-diag 时只跑豆包自检，用于定位手机端接口不通的原因
if (window.location.hash === "#doubao-diag") {
  runDoubaoDiag();
} else if (window.location.hash === "#doubao-cookie") {
  promptDoubaoCookie();
} else if (window.location.hash.startsWith("#doubao-cookie=")) {
  saveDoubaoCookie(
    decodeURIComponent(window.location.hash.slice("#doubao-cookie=".length))
  );
} else {
  registerDoubaoCookieMenu();
  ensureDoubaoApis().finally(() => run(true));
}
