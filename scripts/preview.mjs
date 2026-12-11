// 生成 PREVIEW.md。用法：node scripts/preview.mjs [输出路径]
import { writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildShots, shotsToMarkdown } from "../src/preview.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const out = process.argv[2] || path.join(here, "..", "PREVIEW.md");
const shots = await buildShots(Number(process.env.PREVIEW_COLS) || 92, Number(process.env.PREVIEW_ROWS) || 44);
await writeFile(out, shotsToMarkdown(shots), "utf8");
console.log("写了 " + shots.length + " 屏到 " + out);
