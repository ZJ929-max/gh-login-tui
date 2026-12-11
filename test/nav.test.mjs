import test from "node:test";
import assert from "node:assert/strict";
import { App } from "../src/app.mjs";
import { demoDeps } from "../src/demo.mjs";
import { initTheme } from "../src/theme.mjs";

initTheme({ color: false });

async function startAtAccount() {
  const deps = demoDeps({ instant: true });
  const app = new App({ quiet: true, size: { cols: 92, rows: 40 }, deps });
  await app.handleKey("enter");
  await app.handleKey("enter");
  assert.equal(app.state.screen, "account");
  return app;
}

test("账号页按 Esc 回体检，再按回车还能回来", async () => {
  const app = await startAtAccount();
  await app.handleKey("esc");
  assert.equal(app.state.screen, "checks");
  await app.handleKey("enter");
  assert.equal(app.state.screen, "account");
  await app.quit();
});

test("已登录页按 Esc 也能回体检", async () => {
  const deps = demoDeps({ instant: true });
  const app = new App({ quiet: true, size: { cols: 92, rows: 40 }, deps });
  await app.handleKey("enter");
  app.state.checks.existing = { authed: true, login: "octocat-cn" };
  await app.handleKey("enter");
  assert.equal(app.state.screen, "already");
  await app.handleKey("esc");
  assert.equal(app.state.screen, "checks");
  await app.quit();
});

test("没装 gh 的页面按 Esc 回体检", async () => {
  const deps = demoDeps({ instant: true });
  const app = new App({ quiet: true, size: { cols: 92, rows: 40 }, deps });
  await app.handleKey("enter");
  app.state.checks.gh = { found: false, path: "", version: "" };
  await app.handleKey("enter");
  assert.equal(app.state.screen, "install");
  await app.handleKey("esc");
  assert.equal(app.state.screen, "checks");
  await app.quit();
});

test("返回时清掉上一屏的提示，不带到下一屏", async () => {
  const app = await startAtAccount();
  app.state.accountNote = "旧提示";
  await app.handleKey("esc");
  await app.handleKey("enter");
  assert.equal(app.state.accountNote, "");
  await app.quit();
});
