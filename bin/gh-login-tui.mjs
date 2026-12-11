#!/usr/bin/env node
// 入口：真终端跑 TUI；管道/CI 里给文字版；--snapshot / --check / --demo 给预览和排障。
import process from "node:process";
import { initTheme, paint } from "../src/theme.mjs";
import { App, realDeps } from "../src/app.mjs";
import { buildShots } from "../src/preview.mjs";
import { demoDeps } from "../src/demo.mjs";
import { collectChecks } from "../src/checks.mjs";
import { createKeyParser } from "../src/keys.mjs";

const HELP = [
  "gh 登录向导 · 中国宝宝版",
  "",
  "用法：",
  "  node bin/gh-login-tui.mjs                 在真正的终端里打开向导",
  "  node bin/gh-login-tui.mjs --demo          演示模式（不碰真的 gh，不联网）",
  "  node bin/gh-login-tui.mjs --demo=blocked  演示「网络被掐断」那条分支",
  "  node bin/gh-login-tui.mjs --check         只做体检，文字输出（适合脚本/CI）",
  "  node bin/gh-login-tui.mjs --snapshot      把每个界面渲染成文字（不带颜色）",
  "  node bin/gh-login-tui.mjs --snapshot welcome --width 100",
  "",
  "选项：",
  "  --plain      纯文字模式，不画界面（终端太怪 / 读屏 / CI 时用）",
  "  --no-color   关掉颜色（NO_COLOR 也认）",
  "  --width N    强制宽度（预览用）",
  "  --height N   强制高度（预览用）",
  "  --instant    演示模式立即出结果，不等待",
  "  --version    版本号",
].join("\n");

function parseArgs(argv) {
  const opts = { demo: null, snapshot: null, check: false, plain: false, color: null, width: 0, height: 0, instant: false, help: false, version: false };
  const queue = argv.slice();
  while (queue.length) {
    const arg = queue.shift();
    if (arg === "--demo") opts.demo = opts.demo || "ok";
    else if (arg.startsWith("--demo=")) opts.demo = arg.slice(7) || "ok";
    else if (arg === "--snapshot") {
      const next = queue[0];
      if (next && !next.startsWith("-")) opts.snapshot = queue.shift();
      else opts.snapshot = "all";
    } else if (arg === "--check") opts.check = true;
    else if (arg === "--plain") opts.plain = true;
    else if (arg === "--no-color") opts.color = false;
    else if (arg === "--color") opts.color = true;
    else if (arg === "--instant") opts.instant = true;
    else if (arg === "--width") opts.width = Number(queue.shift()) || 0;
    else if (arg === "--height") opts.height = Number(queue.shift()) || 0;
    else if (arg === "--help" || arg === "-h") opts.help = true;
    else if (arg === "--version" || arg === "-v") opts.version = true;
  }
  return opts;
}

const NODE_MAJOR = Number(String(process.versions.node || "0").split(".")[0]);
if (!Number.isFinite(NODE_MAJOR) || NODE_MAJOR < 18) {
  console.error("");
  console.error("  这个向导需要 Node.js 18 或更新版本。");
  console.error("  你现在的版本：" + process.version);
  console.error("  去 https://nodejs.org 装一个 LTS，再回来运行。");
  console.error("");
  process.exit(1);
}

const opts = parseArgs(process.argv.slice(2));

if (opts.version) {
  console.log("gh-login-tui 1.0.0");
  process.exit(0);
}
if (opts.help) {
  console.log(HELP);
  process.exit(0);
}

const color = opts.color === null ? !opts.snapshot : opts.color;
initTheme({ color });

const PLAIN = [
  "",
  paint("GitHub 登录向导（文字版）", "sky", "bold"),
  paint("  这个窗口不是交互终端，所以给你文字版。在 cmd / Windows Terminal / PowerShell 里直接运行才有图形界面。", "muted"),
  "",
  "  1) 先体检：确认 gh 和网络",
  "       gh --version",
  "       gh auth status --hostname github.com",
  "",
  "  2) 登录（推荐，浏览器点两下）：",
  "       gh auth login --hostname github.com --git-protocol https --web",
  "     看到 one-time code 就抄下来，按回车打开浏览器，输入设备码 → Continue → Authorize。",
  "",
  "  3) 登录不上时，用令牌：",
  "       先去 https://github.com/settings/tokens 生成 classic token（勾 repo / read:org / gist）",
  "       gh auth login --hostname github.com --git-protocol https --with-token",
  "     然后把令牌粘进去，回车。",
  "",
  "  4) 验证：",
  "       gh auth status --hostname github.com",
  "",
  paint("  想要图形版：node bin/gh-login-tui.mjs（在真终端里）", "green"),
  "",
].join("\n");

function printPlain() {
  console.log(PLAIN);
}

async function runCheck() {
  process.stdout.write(paint("  正在体检…\n", "muted"));
  const state = await collectChecks({});
  const mark = { ok: "✓", bad: "✗", warn: "!", skip: "·", pending: "○", busy: "…" };
  for (const item of state.items) {
    const detail = item.detail ? "  " + item.detail : "";
    process.stdout.write("  " + (mark[item.state] || "·") + " " + item.label + detail + "\n");
    if (item.hint) process.stdout.write("      " + item.hint + "\n");
  }
  const verdict = state.net ? state.net.verdict : "unknown";
  const text = {
    ok: "GitHub 直连正常，可以跑 gh auth login。",
    tls: "TCP 通、TLS 握手被断：国内直连常见，需要代理再登录。",
    dns: "DNS 解析失败：先确认网络，再考虑换 DNS / 开代理。",
    timeout: "连接超时：网络抖动或代理没生效。",
    tcp: "连不上 443 端口：确认网络与代理。",
    unknown: "没得出明确结论，看上面每一项。",
  };
  process.stdout.write("\n  结论：" + (text[verdict] || text.unknown) + "\n\n");
  process.exit(state.gh && state.gh.found ? 0 : 2);
}

async function snapshotApp() {
  const shots = await buildShots(opts.width || 92, opts.height || 44);
  const pick = opts.snapshot === "all" ? shots : shots.filter(([name]) => name === opts.snapshot);
  if (!pick.length) {
    console.error("没有这个快照：" + opts.snapshot);
    console.error("可选：" + shots.map(([n]) => n).join(", "));
    process.exit(1);
  }
  for (const [name, frameText] of pick) {
    console.log("\n════════ " + name + " ════════");
    console.log(frameText);
  }
  process.exit(0);
}

function runApp() {
  if (process.env.TERM === "dumb") {
    printPlain();
    process.exit(0);
  }
  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    printPlain();
    process.exit(0);
  }
  const deps = opts.demo ? demoDeps({ instant: opts.instant, blocked: opts.demo === "blocked" }) : realDeps();
  const app = new App({
    size: { cols: process.stdout.columns || 88, rows: process.stdout.rows || 30 },
    deps,
  });
  let finished = false;
  const finish = () => {
    if (finished) return;
    finished = true;
    try {
      process.stdin.setRawMode(false);
    } catch {
      // ignore
    }
    process.stdin.pause();
    setTimeout(() => process.exit(0), 40);
  };
  const parser = createKeyParser((key) => {
    Promise.resolve(app.handleKey(key))
      .then(() => {
        if (app.state.quitting) finish();
      })
      .catch((err) => {
        app.leave();
        process.stderr.write("\n向导自己出错了：" + (err && err.stack ? err.stack : String(err)) + "\n");
        process.exit(1);
      });
  });

  process.stdin.setRawMode(true);
  process.stdin.resume();
  process.stdin.setEncoding("utf8");
  process.stdin.on("data", (chunk) => parser.feed(chunk));
  process.stdout.on("resize", () => app.resize({ cols: process.stdout.columns || 88, rows: process.stdout.rows || 30 }));
  process.on("SIGTERM", () => {
    app.leave();
    process.exit(0);
  });
  process.on("uncaughtException", (err) => {
    app.leave();
    process.stderr.write("\n出错了：" + (err && err.stack ? err.stack : String(err)) + "\n");
    process.exit(1);
  });
  process.on("unhandledRejection", (err) => {
    app.leave();
    process.stderr.write("\n出错了：" + (err && err.stack ? err.stack : String(err)) + "\n");
    process.exit(1);
  });
  process.on("SIGHUP", () => {
    app.leave();
    process.exit(0);
  });
  process.stdin.on("end", () => {
    void app.quit();
  });
  process.stdin.on("error", () => {
    void app.quit();
  });
  process.stdout.on("error", (err) => {
    if (err && err.code === "EPIPE") process.exit(0);
    app.leave();
    process.exit(1);
  });
  app.start();
}

async function main() {
  if (opts.plain || process.env.GH_TUI_PLAIN === "1") {
    printPlain();
    process.exit(0);
  }
  if (opts.snapshot) {
    await snapshotApp();
  } else if (opts.check) {
    await runCheck();
  } else {
    runApp();
  }
}

main().catch((err) => {
  console.error("\n向导启动失败：" + (err && err.stack ? err.stack : String(err)));
  process.exit(1);
});