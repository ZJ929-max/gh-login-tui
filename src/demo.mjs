// 演示模式：不碰真的 gh，也不联网。--demo 用，测试也用。
import { blankChecks, parseAuthStatus } from "./checks.mjs";

export function demoDeps(opts = {}) {
  const blocked = Boolean(opts.blocked);
  const instant = Boolean(opts.instant);
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, instant ? 0 : ms));
  const calls = [];

  const authText = [
    "github.com",
    "  ✓ Logged in to github.com account octocat-cn (keyring)",
    "  - Active account: true",
    "  - Git operations protocol: https",
    "  - Token scopes: 'gist', 'read:org', 'repo'",
  ].join("\n");

  return {
    blankChecks,
    parseAuthStatus,
    calls,
    async collectChecks({ onUpdate = () => {} } = {}) {
      const state = blankChecks();
      const set = (id, patch) => {
        const item = state.items.find((it) => it.id === id);
        if (item) Object.assign(item, { state: "busy" });
        onUpdate(state);
        return item;
      };
      const finish = (id, patch) => {
        const item = state.items.find((it) => it.id === id);
        if (item) Object.assign(item, patch);
        onUpdate(state);
      };
      set("gh");
      await wait(180);
      finish("gh", { state: "ok", detail: "2.105.0  C:\\Program Files\\GitHub CLI\\gh.exe" });
      state.gh = { found: true, path: "gh", version: "2.105.0", via: "PATH" };
      set("git");
      await wait(140);
      finish("git", { state: "ok", detail: "2.56.1.windows.1" });
      state.git = { found: true, version: "2.56.1.windows.1" };
      set("dns");
      await wait(160);
      finish("dns", { state: "ok", detail: "20.205.243.166" });
      set("tcp");
      await wait(180);
      finish("tcp", { state: "ok", detail: "43ms  ·  20.205.243.168" });
      set("tls");
      await wait(240);
      if (blocked) finish("tls", { state: "bad", detail: "ECONNRESET", hint: "TCP 通了但握手被断，国内直连很常见，需要代理。" });
      else finish("tls", { state: "ok", detail: "312ms  ·  HTTP 200" });
      set("web");
      await wait(200);
      if (blocked) finish("web", { state: "bad", detail: "ECONNRESET", hint: "网页域名连不上，设备码登录走不完。" });
      else finish("web", { state: "ok", detail: "268ms  ·  HTTP 200" });
      set("proxy");
      await wait(120);
      finish("proxy", { state: "warn", detail: blocked ? "本机开着端口 7890，但没设环境变量" : "没设置代理" });
      state.proxy = { env: {}, envValue: "", gitProxy: "", openPorts: blocked ? [7890] : [] };
      set("auth");
      await wait(160);
      finish("auth", { state: "ok", detail: "还没登录" });
      state.existing = { authed: false, login: "", raw: "" };
      state.net = {
        verdict: blocked ? "tls" : "ok",
        web: blocked ? { ok: false, code: "ECONNRESET" } : { ok: true, ms: 268, status: 200 },
        dns: { ok: true, address: "20.205.243.166" },
        tcp: { ok: true, ms: 43 },
        tls: blocked ? { ok: false, code: "ECONNRESET" } : { ok: true, ms: 312, status: 200 },
        proxy: state.proxy,
      };
      state.done = true;
      state.current = "";
      onUpdate(state);
      return state;
    },
    gh: {
      startWebLogin({ protocol = "https", onEvent = () => {} } = {}) {
        const timers = [];
        let closed = false;
        const later = (fn, ms) => {
          timers.push(setTimeout(() => {
            if (!closed) fn();
          }, instant ? 0 : ms));
        };
        later(() => onEvent({ type: "log", text: "! One-time code (WDJB-4K9M) copied to clipboard" }), 420);
        later(() => onEvent({ type: "log", text: "Open this URL to continue in your web browser: https://github.com/login/device" }), 520);
        later(() => onEvent({ type: "log", text: "Waiting for authentication..." }), 560);
        later(() => onEvent({ type: "code", code: "WDJB-4K9M", url: "https://github.com/login/device" }), 620);
        if (blocked) {
          later(() => onEvent({ type: "error", kind: "tls", raw: "error connecting to github.com: tls: handshake failure" }), 260);
        }
        return {
          sendEnter() {
            later(() => onEvent({ type: "log", text: "✓ Authentication complete." }), 900);
            later(() => onEvent({ type: "success" }), 1100);
          },
          cancel() {
            closed = true;
            for (const timer of timers) clearTimeout(timer);
          },
          get raw() {
            return "";
          },
        };
      },
      async loginWithToken({ token = "" } = {}) {
        await wait(600);
        if (String(token).startsWith("ghp_") || String(token).startsWith("github_pat_") || String(token).length > 30) {
          return { ok: true, raw: "✓ Logged in to github.com" };
        }
        return { ok: false, kind: "auth", raw: "Bad credentials" };
      },
      async readAuth() {
        await wait(120);
        return authText;
      },
      async fetchUser() {
        await wait(150);
        return { login: "octocat-cn", name: "宝宝", id: 1234567, htmlUrl: "https://github.com/octocat-cn" };
      },
      async setGitIdentity({ name, email }) {
        calls.push(["setGitIdentity", name, email]);
        await wait(120);
        return { ok: true, detail: "" };
      },
      async logout() {
        calls.push(["logout"]);
        return { ok: true, raw: "" };
      },
      async openUrl(url) {
        calls.push(["openUrl", url]);
        return true;
      },
      async copyToClipboard(text) {
        calls.push(["copy", text]);
        return true;
      },
      async runInherit() {
        calls.push(["runInherit"]);
        return { ok: true };
      },
      async installWithWinget({ onLog = () => {} } = {}) {
        onLog("已找到 GitHub.cli");
        await wait(300);
        onLog("正在下载...");
        await wait(300);
        onLog("已成功安装");
        return { ok: true };
      },
    },
  };
}