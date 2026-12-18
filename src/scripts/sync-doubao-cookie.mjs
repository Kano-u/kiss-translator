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
const readCookie = (key) =>
  text.match(new RegExp(`^${key}='([^']*)'`, "m"))?.[1];

const cookies = ["DOUBAO_COOKIE", "DOUBAO_COOKIE_2"]
  .map(readCookie)
  .filter(Boolean);
if (cookies.length === 0) {
  throw new Error(`未在 ${envPath} 找到 DOUBAO_COOKIE / DOUBAO_COOKIE_2`);
}

const source = `// 由 pnpm cookie:sync 抓取并生成，请勿手改。
export const DOUBAO_COOKIES = ${JSON.stringify(cookies, null, 2)};
`;

fs.writeFileSync(targetPath, source);
console.log(
  `已同步 ${cookies.length} 份豆包 Cookie（${cookies
    .map((cookie) => cookie.length)
    .join(" / ")} 字符）→ ${targetPath}`
);
