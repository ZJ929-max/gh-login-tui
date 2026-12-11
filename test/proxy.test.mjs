import test from "node:test";
import assert from "node:assert/strict";
import { App } from "../src/app.mjs";
import { demoDeps } from "../src/demo.mjs";
import { initTheme } from "../src/theme.mjs";

initTheme({ color: false });

const KEYS = ["HTTPS_PROXY", "HTTP_PROXY", "https_proxy", "http_proxy"];

test("体检发现本机代理：按 p 只改本进程的环境变量", async () => {
  const saved = {};
  for (const key of KEYS) saved[key] = process.env[key];
  try {
    for (const key of KEYS) delete process.env[key];
    const deps = demoDeps({ instant: true });
    const app = new App({ quiet: true, size: { cols: 92, rows: 40 }, deps });
    app.state.checks = await deps.collectChecks({ onUpdate: () => {} });
    app.state.checks.proxy = { env: {}, envValue: "", gitProxy: "", openPorts: [7890] };
    app.state.checks.done = true;
    app.state.checks.net.verdict = "tls";
    app.state.screen = "checks";

    const frame = app.compose().join("\n");
    assert.match(frame, /按 p/);
    assert.match(frame, /走本机代理/);

    await app.handleKey("p");
    assert.equal(process.env.HTTPS_PROXY, "http://127.0.0.1:7890");
    assert.equal(process.env.HTTP_PROXY, "http://127.0.0.1:7890");
    assert.equal(app.state.proxyUsed, "http://127.0.0.1:7890");
    assert.match(app.lastFrame, /已设代理/);

    app.state.checks.proxy.openPorts = [];
    app.state.proxyUsed = "";
    await app.handleKey("p");
    assert.match(app.state.notice, /手动设 HTTPS_PROXY/);
    await app.quit();
  } finally {
    for (const key of KEYS) {
      if (saved[key] === undefined) delete process.env[key];
      else process.env[key] = saved[key];
    }
  }
});

test("已经设了代理时，不再重复提示按 p", async () => {
  const deps = demoDeps({ instant: true });
  const app = new App({ quiet: true, size: { cols: 92, rows: 40 }, deps });
  app.state.checks = await deps.collectChecks({ onUpdate: () => {} });
  app.state.checks.proxy = { env: { HTTPS_PROXY: "http://127.0.0.1:7890" }, envValue: "http://127.0.0.1:7890", gitProxy: "", openPorts: [] };
  app.state.checks.done = true;
  app.state.checks.net.verdict = "tls";
  app.state.screen = "checks";
  const frame = app.compose().join("\n");
  assert.equal(frame.includes("走本机代理"), false);
  await app.quit();
});
test("报错页也能按 p 走代理，且会提示重试", async () => {
  const saved = process.env.HTTPS_PROXY;
  delete process.env.HTTPS_PROXY;
  try {
    const app = new App({ quiet: true, size: { cols: 92, rows: 42 }, deps: demoDeps({ instant: true }) });
    app.state.checks = { proxy: { env: {}, envValue: "", gitProxy: "", openPorts: [7890] } };
    app.state.screen = "run";
    app.state.run = { phase: "error", error: { kind: "dns", raw: "dial tcp: lookup api.github.com: no such host", code: 1 }, logs: [], startedAt: Date.now(), slow: false };
    const frame = app.compose().join("\n");
    assert.match(frame, /按 p/);
    assert.match(frame, /网络没通/);
    await app.handleKey("p");
    assert.equal(process.env.HTTPS_PROXY, "http://127.0.0.1:7890");
    assert.match(app.state.notice, /按回车重试/);
    await app.quit();
  } finally {
    if (saved === undefined) delete process.env.HTTPS_PROXY;
    else process.env.HTTPS_PROXY = saved;
  }
});
