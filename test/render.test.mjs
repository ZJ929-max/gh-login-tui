import test from "node:test";
import assert from "node:assert/strict";
import { App } from "../src/app.mjs";
import { demoDeps } from "../src/demo.mjs";
import { strWidth, stripAnsi } from "../src/width.mjs";
import { initTheme } from "../src/theme.mjs";

initTheme({ color: false });

async function makeApp(cols = 92, rows = 40) {
  const deps = demoDeps({ instant: true });
  const app = new App({ quiet: true, size: { cols, rows }, deps });
  app.state.checks = await deps.collectChecks({ onUpdate: () => {} });
  app.state.checks.existing = { authed: false, login: "" };
  return { app, deps };
}

function scenarios(app) {
  const s = app.state;
  return [
    ["welcome", () => { s.screen = "welcome"; }],
    ["checks", () => { s.screen = "checks"; }],
    ["install", () => { s.screen = "install"; }],
    ["confirmInstall", () => { s.screen = "confirmInstall"; }],
    ["installing", () => { s.screen = "installing"; s.installLogs = ["正在下载", "已成功安装"]; }],
    ["already", () => { s.screen = "already"; s.checks.existing = { authed: true, login: "octocat-cn", store: "keyring", scopes: "'repo'" }; }],
    ["account", () => { s.screen = "account"; }],
    ["register", () => { s.screen = "register"; }],
    ["method", () => { s.screen = "method"; }],
    ["protocol", () => { s.screen = "protocol"; }],
    ["token", () => { s.screen = "token"; s.tokenValue = "ghp_abcdefghijklmnopqrstuvwxyz012345"; }],
    ["run-starting", () => { s.screen = "run"; s.run = { phase: "starting", logs: ["! First copy your one-time code: WDJB-4K9M"], startedAt: Date.now(), slow: true }; }],
    ["run-code", () => { s.screen = "run"; s.run = { phase: "code", code: "WDJB-4K9M", url: "https://github.com/login/device", logs: [], startedAt: Date.now(), slow: false }; }],
    ["run-waiting", () => { s.screen = "run"; s.run = { phase: "waiting", logs: [], startedAt: Date.now() - 9000, slow: false }; }],
    ["run-error", () => { s.screen = "run"; s.run = { phase: "error", error: { kind: "tls", raw: "tls: handshake failure" }, logs: [], startedAt: Date.now(), slow: false }; }],
    ["run-manual", () => { s.screen = "run"; s.run = { phase: "manual", logs: [], startedAt: Date.now(), slow: false }; }],
    ["done", () => { s.screen = "done"; s.user = { login: "octocat-cn", name: "宝宝", id: 1 }; s.login = "octocat-cn"; }],
    ["glossary", () => { s.screen = "glossary"; s.glossaryScroll = 2; }],
  ];
}

test("每一屏的内容都不超出卡片内宽", async () => {
  const { app } = await makeApp(92, 40);
  const cardW = 88;
  const w = cardW - 4;
  for (const [name, setup] of scenarios(app)) {
    setup();
    const screen = app.pickScreen(w, false);
    for (const line of screen.body) {
      assert.ok(strWidth(line) <= w, name + " 正文超宽：" + strWidth(line) + " > " + w + " -> " + stripAnsi(line));
    }
    for (const line of screen.footer || []) {
      assert.ok(strWidth(line) <= w, name + " 页脚超宽：" + stripAnsi(line));
    }
  }
});

test("所有卡片行等宽（不同终端宽度）", async () => {
  for (const cols of [60, 76, 92, 120]) {
    const { app } = await makeApp(cols, 40);
    app.state.screen = "welcome";
    const lines = app.compose().filter((line) => line.trim() !== "");
    const widths = new Set(lines.map((line) => strWidth(line)));
    assert.equal(widths.size, 1, "终端宽 " + cols + " 时出现了 " + [...widths].join("/") + " 种宽度");
    for (const line of lines) assert.ok(strWidth(line) <= cols);
  }
});

test("窄窗口给出人话提示", async () => {
  const { app } = await makeApp(40, 20);
  const text = app.compose().join("\n");
  assert.match(text, /窗口太窄/);
});

test("欢迎页带 banner 和默认设定", async () => {
  const { app } = await makeApp();
  const text = app.compose().join("\n");
  assert.match(text, /我们的默认设定/);
  assert.match(text, /直接往下走/);
  assert.match(text, /GITHUB/i);
});

test("体检页把结论翻译成人话", async () => {
  const deps = demoDeps({ instant: true, blocked: true });
  const app = new App({ quiet: true, size: { cols: 92, rows: 40 }, deps });
  app.state.checks = await deps.collectChecks({ onUpdate: () => {} });
  app.state.screen = "checks";
  const text = app.compose().join("\n");
  assert.match(text, /直连被掐断/);
  assert.match(text, /国内直连常这样/);
});
test("窗口矮的时候也要把 gh 的原始报错露出来", () => {
  const app = new App({ quiet: true, size: { cols: 92, rows: 26 }, deps: demoDeps({ instant: true }) });
  app.state.screen = "run";
  app.state.run = { phase: "error", error: { kind: "unknown", raw: "failed to authenticate: weird thing", code: 1 }, logs: [], startedAt: Date.now(), slow: false };
  const text = app.compose().join("\n");
  assert.match(text, /weird thing/);
  assert.match(text, /你可以这样做/);
});

test("gh 什么都没说时，至少报退出码", () => {
  const app = new App({ quiet: true, size: { cols: 92, rows: 30 }, deps: demoDeps({ instant: true }) });
  app.state.screen = "run";
  app.state.run = { phase: "error", error: { kind: "unknown", raw: "", code: 7 }, logs: [], startedAt: Date.now(), slow: false };
  const text = app.compose().join("\n");
  assert.match(text, /退出码 7/);
});

test("设备码过期 / 网页点了取消，有专门的人话解释", () => {
  for (const [kind, needle] of [["expired", /设备码过期/], ["denied", /点了「取消」/]]) {
    const app = new App({ quiet: true, size: { cols: 92, rows: 34 }, deps: demoDeps({ instant: true }) });
    app.state.screen = "run";
    app.state.run = { phase: "error", error: { kind, raw: "x", code: 1 }, logs: [], startedAt: Date.now(), slow: false };
    assert.match(app.compose().join("\n"), needle);
  }
});
test("API 通但 github.com 网页不通时，体检页说清楚", async () => {
  const deps = demoDeps({ instant: true });
  const app = new App({ quiet: true, size: { cols: 92, rows: 44 }, deps });
  app.state.checks = await deps.collectChecks({ onUpdate: () => {} });
  app.state.checks.net.verdict = "web";
  app.state.screen = "checks";
  const text = app.compose().join("\n");
  assert.match(text, /API 通，但网页域名不通/);
  assert.match(text, /github\.com/);
});
