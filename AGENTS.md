# AGENTS.md

## 硬性规则：不用服务器，手机独立使用

- 本项目**不使用服务器形态**。翻译功能全部在油猴脚本 / 浏览器扩展内实现，
  由脚本直接请求 `https://www.doubao.com/samantha/plugin/stream_article_translate`。
- **手机必须能独立于电脑使用**。禁止再提出「局域网 IP」「本地服务」「127.0.0.1:8788」
  「电脑上跑一个服务」之类的方案；也不要在文档或回答里暗示手机需要连电脑。
- 豆包登录 Cookie **内置**在 `src/config/doubao-cookie.js`（`src/libs/gm-cookie.js` 注入）。
  用 `pnpm cookie:sync` 从 Brave 抓最新 Cookie，随每次发版打包进脚本，开箱即用。
- 本项目为个人自用，Cookie 进入版本库与发布产物是可接受的。

## 失败记录

- 失败信息不默认保留。只有开新对话后能防止重犯错误时才记录。
- 保留时压缩为最小条目：`触发条件 → 根因 → 规避/修复 → 验证方式`。
