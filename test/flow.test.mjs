import test from "node:test";
import assert from "node:assert/strict";
import { App } from "../src/app.mjs";
import { demoDeps } from "../src/demo.mjs";
import { initTheme } from "../src/theme.mjs";

initTheme({ color: false });

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function makeApp(opts = {}) {
  const deps = demoDeps({ instant: true, blocked: Boolean(opts.blocked) });
  const app = new App({ quiet: true, size: { cols: 92, rows: 40 }, deps });
  return { app, deps };
}

async function goToMethod(app) {
  await app.handleKey("enter");
  assert.equal(app.state.screen, "checks");
  await app.handleKey("enter");
  assert.equal(app.state.screen, "account");
  await app.handleKey("enter");
  assert.equal(app.state.screen, "method");
}

test("浏览器登录：拿到设备码 → 授权 → 完成页", async () => {
  const { app, deps } = makeApp();
  await goToMethod(app);
  await app.handleKey("enter");
  assert.equal(app.state.screen, "protocol");
  await app.handleKey("enter");
  assert.equal(app.state.screen, "run");
  assert.equal(app.state.run.phase, "starting");

  await delay(30);
  assert.equal(app.state.run.phase, "code");
  assert.equal(app.state.run.code, "WDJB-4K9M");
  assert.ok(app.lastFrame.includes("W D J B - 4 K 9 M"), "大牌要显示设备码");

  await app.handleKey("enter");
  assert.equal(app.state.run.phase, "waiting");
  assert.ok(deps.calls.some((c) => c[0] === "openUrl" && c[1].includes("login/device")), "管道模式下 gh 不自己开浏览器，得我们开");

  await delay(80);
  assert.equal(app.state.screen, "done");
  assert.equal(app.state.user.login, "octocat-cn");
  assert.ok(app.lastFrame.includes("登录成功"));

  await app.handleKey("g");
  assert.ok(deps.calls.some((c) => c[0] === "setGitIdentity"), "按 g 要写 git 署名");
  assert.ok(app.state.notice.includes("已设置提交署名"));
  await app.quit();
});

test("令牌登录：粘贴 → 成功", async () => {
  const { app } = makeApp();
  await goToMethod(app);
  await app.handleKey("down");
  assert.equal(app.state.cursor, 1);
  await app.handleKey("enter");
  assert.equal(app.state.screen, "protocol");
  await app.handleKey("enter");
  assert.equal(app.state.screen, "token");

  await app.handleKey({ type: "paste", text: "ghp_" + "x".repeat(36) });
  assert.ok(app.state.tokenValue.startsWith("ghp_"));
  await app.handleKey("enter");
  await delay(60);
  assert.equal(app.state.screen, "done");
  assert.ok(app.lastFrame.includes("登录成功"));
  await app.quit();
});

test("网络被掐断：给中文解释，并能转成令牌登录", async () => {
  const { app } = makeApp({ blocked: true });
  await goToMethod(app);
  await app.handleKey("enter");
  await app.handleKey("enter");
  await delay(40);
  assert.equal(app.state.run.phase, "error");
  const frame = app.lastFrame;
  assert.ok(frame.includes("连不上 GitHub"), frame);
  assert.ok(frame.includes("你可以这样做"));
  assert.ok(frame.includes("tls: handshake failure"), "原始报错要露出来");
  await app.handleKey("r");
  assert.equal(app.state.run.phase, "starting", "r 应该能重试");
  await delay(30);
  await app.handleKey("t");
  assert.equal(app.state.screen, "token");
  await app.quit();
});

test("已登录时给四个选择，可以继续用", async () => {
  const deps = demoDeps({ instant: true });
  const app = new App({ quiet: true, size: { cols: 92, rows: 40 }, deps });
  await app.handleKey("enter");
  app.state.checks.existing = { authed: true, login: "octocat-cn", store: "keyring", scopes: "'repo'" };
  await app.handleKey("enter");
  assert.equal(app.state.screen, "already");
  await app.handleKey("enter");
  await delay(40);
  assert.equal(app.state.screen, "done");
  assert.equal(app.state.login, "octocat-cn");
  await app.quit();
});

test("任何时候 q 都能干净退出", async () => {
  const { app } = makeApp();
  await app.handleKey("q");
  assert.equal(app.state.quitting, true);
});

test("问号打开名词解释，Esc 回来", async () => {
  const { app } = makeApp();
  await app.handleKey("?");
  assert.equal(app.state.screen, "glossary");
  await app.handleKey("down");
  assert.equal(app.state.glossaryScroll, 1);
  await app.handleKey("esc");
  assert.equal(app.state.screen, "welcome");
  await app.quit();
});

test("令牌太短会拦下来，不瞎提交", async () => {
  const { app } = makeApp();
  await goToMethod(app);
  await app.handleKey("down");
  await app.handleKey("enter");
  await app.handleKey("enter");
  await app.handleKey({ type: "paste", text: "ghp_123" });
  await app.handleKey("enter");
  assert.equal(app.state.screen, "token");
  assert.match(app.state.notice, /太短/);
  await app.quit();
});