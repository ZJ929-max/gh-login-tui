import test from "node:test";
import assert from "node:assert/strict";
import { App } from "../src/app.mjs";
import { demoDeps } from "../src/demo.mjs";
import { blankChecks } from "../src/checks.mjs";
import { initTheme } from "../src/theme.mjs";
import { redact } from "../src/log.mjs";
import { classifyGhError } from "../src/gh.mjs";

initTheme({ color: false });

function fakeOut() {
  return {
    text: "",
    write(s) {
      this.text += String(s);
      return true;
    },
  };
}

function liveApp(screen = "checks") {
  const out = fakeOut();
  const app = new App({ out, size: { cols: 92, rows: 40 }, deps: demoDeps({ instant: true }) });
  app.entered = true;
  app.state.screen = screen;
  if (screen === "checks") {
    app.state.checks = blankChecks();
    app.state.checking = true;
  }
  return { app, out };
}

test("同一个界面重复刷新：一个字节都不写", () => {
  const { app, out } = liveApp();
  app.draw();
  const before = out.text.length;
  app.draw();
  app.draw();
  assert.equal(out.text.length, before);
});

test("只有转圈在动：只写那一行", () => {
  const { app, out } = liveApp();
  app.draw();
  out.text = "";
  app.state.tick = 1;
  app.draw();
  assert.ok(out.text.length < 600, "差分写了 " + out.text.length + " 字节");
  assert.ok(out.text.includes("\x1b[?2026h"), "要包同步输出");
  assert.ok(out.text.includes("\x1b[?2026l"));
});

test("菜单挪一格：只写被影响的行", () => {
  const { app, out } = liveApp("method");
  app.draw();
  out.text = "";
  app.state.cursor = 1;
  app.draw();
  assert.ok(out.text.length < 700, "差分写了 " + out.text.length + " 字节");
});

test("界面变矮时会清掉下面的残影", () => {
  const { app, out } = liveApp("welcome");
  app.draw();
  out.text = "";
  app.state.screen = "checks";
  app.state.checks = blankChecks();
  app.state.checking = true;
  app.draw();
  assert.ok(out.text.includes("\x1b[J"), "要用 \\x1b[J 清掉多余的行");
});

test("连按回车不会把体检跑两遍", async () => {
  const base = demoDeps({ instant: true });
  let calls = 0;
  const deps = {
    ...base,
    collectChecks(opts) {
      calls += 1;
      return base.collectChecks(opts);
    },
  };
  const app = new App({ quiet: true, size: { cols: 92, rows: 40 }, deps });
  await Promise.all([app.handleKey("enter"), app.handleKey("enter")]);
  assert.equal(calls, 1);
  await app.quit();
});

test("一次粘贴 5000 个字符也不会撑爆令牌框", async () => {
  const app = new App({ quiet: true, size: { cols: 92, rows: 40 }, deps: demoDeps({ instant: true }) });
  app.state.screen = "token";
  await app.handleKey({ type: "paste", text: "g".repeat(5000) });
  assert.equal(app.state.tokenValue.length, 4096);
  await app.quit();
});

test("日志落盘前会把令牌抹掉", () => {
  const raw = "bad token ghp_abcdefghijklmnopqrstuvwxyz0123456789 / github_pat_11ABCDEFGabcdefghijklmnop";
  const clean = redact(raw);
  assert.ok(!clean.includes("ghp_abcdefghijklmnopqrstuvwxyz0123456789"));
  assert.ok(!clean.includes("github_pat_11ABCDEFG"));
  assert.ok(clean.includes("***"));
});

test("老版本 gh 和频率限制有专门分类", () => {
  assert.equal(classifyGhError("unknown flag: --web"), "oldgh");
  assert.equal(classifyGhError("API rate limit exceeded for user"), "ratelimit");
});

test("窗口太小/太矮都有提示，不会崩", () => {
  for (const size of [{ cols: 40, rows: 30 }, { cols: 100, rows: 10 }]) {
    const app = new App({ quiet: true, size, deps: demoDeps({ instant: true }) });
    const text = app.compose().join("\n");
    assert.match(text, /窗口太窄|窗口太矮/);
  }
});
