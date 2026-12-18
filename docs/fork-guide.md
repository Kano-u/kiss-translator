# 本 fork 开发速查

面向在 `D:\2\doubao-translator` + `D:\2\kiss-translator` 之间协作时的高信噪比入口。通用工程文档见 [docs/README.md](README.md)、[AGENTS.md](../AGENTS.md)。

## 仓库分工

- `D:\2\doubao-translator`：只抓取 Brave / Zen 的豆包登录 Cookie 并写入 `.env`。
- `D:\2\kiss-translator`：实际翻译功能、设置页、构建与发版所在仓库；禁止引入服务端，手机必须能独立于电脑使用。
- 同步链路：Brave/Zen Cookie → `doubao-translator/.env` → `pnpm cookie:sync` → `src/config/doubao-cookie.js` 的 `DOUBAO_COOKIES` → 构建产物内置。

## 常用命令

在 `D:\2\kiss-translator` 执行：

```sh
pnpm cookie:sync       # 抓 Brave + Zen Cookie 并生成内置 Cookie 文件
pnpm cookie:sync:zen   # 只刷新 Zen，无需退出 Brave
pnpm build:chrome      # 输出 build/chrome
pnpm build:web         # 输出 build/web（设置页）和 build/userscript/kiss-translator.user.js
```

抓 Brave Cookie 前必须先完全退出 Brave；命令细节见 `D:\2\doubao-translator\README.md`。

定向跑单测：

```sh
CI=true pnpm exec react-app-rewired test --watchAll=false --runTestsByPath <test-file>
```

## 设置页改动清单

新增一个 `src/views/Options/` 页面时，逐项检查：

- `src/views/Options/Navigator.js`：导航项与分组；同步更新 `Navigator.test.js`。
- `src/views/Options/index.js`：导入页面并注册路由。
- `src/views/Options/Layout.js`：宽页面加入 `WIDE_PAGE_PATHS`；在页面元数据中登记标题/描述。Layout 会统一渲染标题和描述，页面组件不要再渲染标题区。
- `src/views/Options/search.js`：登记搜索 key 与页面映射。
- `src/config/i18n.js`：为 `UI_LANGS` 中每种语言补齐文案。
- 补页面测试与相关库测试；提交前可按需跑 `pnpm check:pr`。

## 运行环境差异

- `src/libs/client.js` 的 `isGm()` 区分油猴与扩展。
- 油猴：`src/libs/requestStream.js` 使用 `GM.xmlHttpRequest`；豆包请求通过 `src/libs/gm-cookie.js` 的 `resolveCookieHeader` 显式带上内置 Cookie 并按请求轮换，`anonymous: false`。Via 不支持稳定流式时走缓冲回退。
- 扩展：请求使用 `fetch(..., { credentials: "include" })` 依赖浏览器登录态。需要临时指定某个账号测试时，使用 `declarativeNetRequest.updateSessionRules` 临时 `cookie` 规则（账号测试占 990001），必须在 `finally` 中移除。
- 油猴返回的 `responseText` 可能是 UTF-8 字节串；沿用 `requestStream.js` 里的解码约定，不要直接按普通文本硬解析。

## 豆包接口协议

接口位于 `src/builtin-plugins/doubao.js` 的 `genDoubao`：

- `POST https://www.doubao.com/samantha/plugin/stream_article_translate`
- JSON 字段：`raw_text`（字符串数组）、`target_lang`、`translate_service`（`"1"` 豆包 AI / `"0"` 火山引擎，必须是字符串）、`scene`（数字，统一传 `2`）、`frontend_source`（`1`）。
- 请求头：`Content-type: application/json`、`Accept: text/event-stream`；依赖登录 Cookie。

典型成功响应（注意末尾 `event:done` 的空 `data:` 帧必须跳过）：

```text
id:0
event:json
data:{"code":0,"msg":"success","data":{"items":[{"res":"你好","detect_lang":"en","index":0}]}}

event:done
data:

```

SSE 解析统一用 `src/libs/stream.js` 的 `createSSEParser`；帧增量转文本用 `doubaoStreamDelta`，纯 JSON 错误体用 `parseDoubaoRes`，错误码说明在 `DOUBAO_ERROR_HINTS`。

## 构建与发版

- 版本号只能通过 `pnpm version:*` 维护，禁止手改版本号；流程见 `VERSION_MANAGEMENT.md` 与 `.agents/skills/release-kiss-translator/SKILL.md`。
- 设置页必须与脚本版本同步：将 `build/web` 部署到 `gh-pages`，使 `REACT_APP_OPTIONSPAGE` 指向 `https://kano-u.github.io/kiss-translator/options.html`。
- 豆包登录 Cookie 会内置进脚本与发布产物，属于本 fork 的预期行为。
