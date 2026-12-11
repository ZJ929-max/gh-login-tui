import test from "node:test";
import assert from "node:assert/strict";
import { App } from "../src/app.mjs";
import { demoDeps } from "../src/demo.mjs";
import { initTheme } from "../src/theme.mjs";
import { webLoginArgs } from "../src/gh.mjs";

initTheme({ color: false });

test("完成页也会显示提示（署名、小抄、SSH 补钥匙）", () => {
  const app = new App({ quiet: true, size: { cols: 92, rows: 42 }, deps: demoDeps({ instant: true }) });
  app.state.screen = "done";
  app.state.user = { login: "octocat-cn" };
  app.state.notice = "已设置提交署名：宝宝 <1+octocat-cn@users.noreply.github.com>";
  assert.match(app.compose().join("\n"), /已设置提交署名/);
});

test("SSH 模式跳过密钥生成，HTTPS 不加这个参数", () => {
  assert.ok(webLoginArgs("ssh").includes("--skip-ssh-key"));
  assert.equal(webLoginArgs("https").includes("--skip-ssh-key"), false);
  assert.ok(webLoginArgs("https").includes("--web"));
});
