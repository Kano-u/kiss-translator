import fs from "node:fs";
import path from "node:path";

const envPath =
  process.env.DOUBAO_ENV_PATH ||
  path.resolve(process.cwd(), "..", "doubao-translator", ".env");
const targetPath = path.resolve(
  process.cwd(),
  "src",
  "config",
  "doubao-cookie.js"
);

const text = fs.readFileSync(envPath, "utf8");
const matched = text.match(/^DOUBAO_COOKIE='([^']*)'/m);
if (!matched?.[1]) {
  throw new Error(`未在 ${envPath} 找到 DOUBAO_COOKIE`);
}

const source = `// 由 pnpm cookie:sync 从 doubao-translator/.env 生成，请勿手改。
export const DOUBAO_COOKIE = ${JSON.stringify(matched[1])};
`;

fs.writeFileSync(targetPath, source);
console.log(
  `已同步豆包 Cookie：${matched[1].length} 字符 → ${targetPath}`
);
