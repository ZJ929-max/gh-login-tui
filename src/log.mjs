// 失败时把 gh 的完整输出留一份，方便事后发给人看。写不进就安静放弃。
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

// 令牌、密码这类东西别写进日志文件。
export function redact(text) {
  return String(text || "")
    .replace(/gh[pousr]_[A-Za-z0-9]{16,}/g, "***")
    .replace(/github_pat_[A-Za-z0-9_]{16,}/g, "***");
}

export function saveErrorLog(text) {
  try {
    const file = path.join(os.tmpdir(), "gh-login-tui-last-error.log");
    const stamp = new Date().toISOString();
    fs.writeFileSync(file, "# " + stamp + "\n" + redact(text) + "\n", { encoding: "utf8" });
    return file;
  } catch {
    return "";
  }
}