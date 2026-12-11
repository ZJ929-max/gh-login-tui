// 体检：gh / git / DNS / TCP / TLS / 代理 / 登录态。全部自带超时，不卡界面。
import { spawn } from "node:child_process";
import { promises as dns } from "node:dns";
import net from "node:net";
import https from "node:https";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export const CHECK_PLAN = [
  { id: "gh", label: "gh 命令", why: "GitHub 官方的命令行小工具，负责记住你是谁。" },
  { id: "git", label: "git 命令", why: "记录改动、把代码送上去的工具，gh 的搭档。" },
  { id: "dns", label: "DNS 解析", why: "把 github.com 翻译成一串 IP 地址。" },
  { id: "tcp", label: "TCP 443 连接", why: "能不能摸到 GitHub 服务器的那扇门。" },
  { id: "tls", label: "HTTPS 握手", why: "门能不能真的打开。国内直连最常卡在这一步。" },
  { id: "web", label: "github.com", why: "设备码登录要打开的网页域名，和 API 可能不是一条路。" },
  { id: "proxy", label: "代理设置", why: "如果你在用 Clash / V2Ray，这里能看出来。" },
  { id: "auth", label: "登录状态", why: "这台电脑现在是不是已经登录过了。" },
];

export function blankChecks() {
  return {
    items: CHECK_PLAN.map((p) => ({ ...p, state: "pending", detail: "", hint: "" })),
    current: "",
    done: false,
    net: null,
    existing: null,
    proxy: null,
  };
}

function run(cmd, args, opts = {}) {
  return new Promise((resolve) => {
    let child;
    try {
      child = spawn(cmd, args, {
        timeout: opts.timeoutMs || 8000,
        windowsHide: true,
        env: opts.env || process.env,
      });
    } catch (err) {
      resolve({ ok: false, missing: true, code: null, out: "", err: String(err && err.message) });
      return;
    }
    let out = "";
    let err = "";
    let settled = false;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      resolve(value);
    };
    if (child.stdout) child.stdout.on("data", (d) => (out += d));
    if (child.stderr) child.stderr.on("data", (d) => (err += d));
    child.on("error", (e) => finish({ ok: false, missing: e.code === "ENOENT", code: null, out, err: String(e.message) }));
    child.on("close", (code) => finish({ ok: code === 0, code, out, err }));
  });
}

function withTimeout(promise, ms, fallback) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => resolve(fallback), ms);
    promise.then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      (e) => {
        clearTimeout(timer);
        reject(e);
      },
    );
  });
}

const GH_CANDIDATES = [
  path.join(process.env.LOCALAPPDATA || "", "GitHubCLI", "bin", "gh.exe"),
  "C:\\Program Files\\GitHub CLI\\gh.exe",
  "C:\\Program Files (x86)\\GitHub CLI\\gh.exe",
  "/usr/local/bin/gh",
  "/opt/homebrew/bin/gh",
  "/usr/bin/gh",
  path.join(os.homedir(), ".local", "bin", "gh"),
];

function pathEntries() {
  return String(process.env.PATH || "").split(path.delimiter).filter(Boolean);
}

export function findOnPath(names) {
  for (const dir of pathEntries()) {
    for (const name of names) {
      const full = path.join(dir, name);
      try {
        if (fs.existsSync(full)) return full;
      } catch {
        // 忽略没权限的目录
      }
    }
  }
  return "";
}

export function findGhFile() {
  const names = process.platform === "win32" ? ["gh.exe", "gh.cmd", "gh.bat"] : ["gh"];
  const onPath = findOnPath(names);
  if (onPath) return onPath;
  for (const candidate of GH_CANDIDATES) {
    try {
      if (candidate && fs.existsSync(candidate)) return candidate;
    } catch {
      // 继续找
    }
  }
  return "";
}

export async function detectGh() {
  const probe = await run("gh", ["--version"], { timeoutMs: 6000 });
  if (probe.ok) {
    const m = /gh version (\S+)/.exec(probe.out + probe.err);
    return { found: true, path: "gh", version: m ? m[1] : "?", via: "PATH" };
  }
  // 跑不起来不等于没装：可能 PATH 没配好，或者被权限/杀毒拦住。
  const file = findGhFile();
  if (!file) return { found: false, path: "", version: "", via: "" };
  const direct = await run(file, ["--version"], { timeoutMs: 6000 });
  if (direct.ok) {
    const m = /gh version (\S+)/.exec(direct.out + direct.err);
    return { found: true, path: file, version: m ? m[1] : "?", via: "文件路径" };
  }
  return { found: true, path: file, version: "", via: "文件路径", blocked: true, reason: (direct.err || "").slice(0, 200) };
}
export function parseAuthStatus(text) {
  const raw = String(text || "");
  const account = /Logged in to github\.com account (\S+)/i.exec(raw);
  const scopes = /Token scopes:\s*(.+)/i.exec(raw);
  const protocol = /Git operations protocol:\s*(\S+)/i.exec(raw);
  const keyring = /account \S+ \(([^)]+)\)/.exec(raw);
  return {
    authed: Boolean(account),
    login: account ? account[1] : "",
    scopes: scopes ? scopes[1].trim() : "",
    protocol: protocol ? protocol[1] : "",
    store: keyring ? keyring[1] : "",
  };
}

export async function detectAuth(ghPath) {
  if (!ghPath) return { authed: false, login: "", raw: "" };
  const res = await run(ghPath, ["auth", "status", "--hostname", "github.com"], { timeoutMs: 8000 });
  const raw = res.out + res.err;
  return { ...parseAuthStatus(raw), raw, code: res.code };
}

export async function detectGit() {
  const res = await run("git", ["--version"], { timeoutMs: 6000 });
  if (res.ok) {
    const m = /git version (\S+)/.exec(res.out + res.err);
    return { found: true, version: m ? m[1] : "?" };
  }
  const file = findOnPath(process.platform === "win32" ? ["git.exe"] : ["git"]);
  if (file) return { found: true, version: "", path: file, blocked: true };
  return { found: false, version: "" };
}
function probeDns(host) {
  return withTimeout(dns.lookup(host, { all: true }), 2500, null).then(
    (list) => (list && list.length ? { ok: true, address: list[0].address } : { ok: false, code: "EMPTY" }),
    (err) => ({ ok: false, code: err.code || "DNS_FAIL" }),
  );
}

function probeTcp(host, port, timeoutMs) {
  return new Promise((resolve) => {
    const started = Date.now();
    const socket = net.connect({ host, port });
    let settled = false;
    const done = (value) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve(value);
    };
    socket.setTimeout(timeoutMs);
    socket.once("connect", () => done({ ok: true, ms: Date.now() - started, address: socket.remoteAddress }));
    socket.once("timeout", () => done({ ok: false, code: "ETIMEDOUT", ms: Date.now() - started }));
    socket.once("error", (e) => done({ ok: false, code: e.code || "TCP_FAIL", ms: Date.now() - started }));
  });
}

function probeTls(host, timeoutMs) {
  return new Promise((resolve) => {
    const started = Date.now();
    const req = https.request(
      {
        host,
        port: 443,
        path: "/",
        method: "HEAD",
        timeout: timeoutMs,
        headers: { "user-agent": "gh-login-tui (network check)", accept: "*/*" },
      },
      (res) => {
        res.resume();
        resolve({ ok: true, status: res.statusCode, ms: Date.now() - started });
      },
    );
    req.setTimeout(timeoutMs, () => {
      req.destroy(Object.assign(new Error("timeout"), { code: "ETIMEDOUT" }));
    });
    req.on("error", (e) => resolve({ ok: false, code: e.code || "TLS_FAIL", message: String(e.message), ms: Date.now() - started }));
    req.end();
  });
}

const LOCAL_PORTS = [7890, 7897, 7891, 1080, 10808, 10809, 2080, 33210];

export async function detectProxy() {
  const envKeys = ["HTTPS_PROXY", "https_proxy", "HTTP_PROXY", "http_proxy", "ALL_PROXY", "all_proxy"];
  const env = {};
  for (const key of envKeys) {
    const value = process.env[key];
    if (value) env[key] = value;
  }
  let gitProxy = "";
  const git = await run("git", ["config", "--global", "--get", "http.proxy"], { timeoutMs: 4000 });
  if (git.ok) gitProxy = git.out.trim();

  const open = [];
  await Promise.all(
    LOCAL_PORTS.map(async (port) => {
      const res = await probeTcp("127.0.0.1", port, 350);
      if (res.ok) open.push(port);
    }),
  );
  open.sort((a, b) => a - b);
  const envValue = env.HTTPS_PROXY || env.https_proxy || env.HTTP_PROXY || env.http_proxy || env.ALL_PROXY || env.all_proxy || "";
  return { env, envValue, gitProxy, openPorts: open };
}

function classifyNet({ dnsRes, tcpRes, tlsRes, webRes }) {
  if (!dnsRes.ok) return "dns";
  if (!tcpRes.ok) return tcpRes.code === "ETIMEDOUT" ? "timeout" : "tcp";
  if (!tlsRes.ok) {
    if (tlsRes.code === "ETIMEDOUT") return "timeout";
    return "tls";
  }
  if (webRes && !webRes.ok) {
    if (webRes.code === "ENOTFOUND" || webRes.code === "EAI_AGAIN") return "dns";
    if (webRes.code === "ETIMEDOUT") return "timeout";
    return "web";
  }
  return "ok";
}

export async function collectChecks({ onUpdate = () => {}, ghPathOverride = "" } = {}) {
  const state = blankChecks();
  const patch = (id, patchObj) => {
    const item = state.items.find((it) => it.id === id);
    if (item) Object.assign(item, patchObj);
    onUpdate(state, id);
  };
  const start = (id) => {
    state.current = id;
    patch(id, { state: "busy" });
  };

  start("gh");
  const gh = ghPathOverride ? { found: true, path: ghPathOverride, version: "?", via: "指定路径" } : await detectGh();
  state.gh = gh;
  if (gh.found && gh.blocked) patch("gh", { state: "warn", detail: "找到了，但运行被拦住", hint: "常见于杀毒或权限限制。换个普通窗口，或用管理员运行试试。" });
  else if (gh.found) patch("gh", { state: "ok", detail: gh.version + "  " + gh.path });
  else patch("gh", { state: "bad", detail: "没找到", hint: "需要先装 gh。下一步我告诉你怎么装。" });

  start("git");
  const git = await detectGit();
  state.git = git;
  if (git.found && git.blocked) patch("git", { state: "warn", detail: "找到了，但版本没读到", hint: "登录还能继续。推代码前确认 git 能用。" });
  else if (git.found) patch("git", { state: "ok", detail: git.version });
  else patch("git", { state: "warn", detail: "没找到", hint: "登录还能继续，但之后推代码要先装 git。" });

  start("dns");
  const dnsRes = await probeDns("api.github.com");
  if (dnsRes.ok) patch("dns", { state: "ok", detail: dnsRes.address });
  else patch("dns", { state: "bad", detail: dnsRes.code, hint: "查不到地址，通常是没联网，或者 DNS 被污染。" });

  let tcpRes = { ok: false, code: "SKIP" };
  let tlsRes = { ok: false, code: "SKIP" };
  if (dnsRes.ok) {
    start("tcp");
    tcpRes = await probeTcp("api.github.com", 443, 3000);
    if (tcpRes.ok) patch("tcp", { state: "ok", detail: tcpRes.ms + "ms  ·  " + (tcpRes.address || "") });
    else patch("tcp", { state: "bad", detail: tcpRes.code, hint: "连不到 443 端口。先确认网络和代理。" });
  } else {
    patch("tcp", { state: "skip", detail: "DNS 没通过，先跳过" });
  }

  if (tcpRes.ok) {
    start("tls");
    tlsRes = await probeTls("api.github.com", 6000);
    if (tlsRes.ok) patch("tls", { state: "ok", detail: tlsRes.ms + "ms  ·  HTTP " + tlsRes.status });
    else patch("tls", { state: "bad", detail: tlsRes.code, hint: "TCP 通了，握手被断。国内直连常这样，需要代理。" });
  } else {
    patch("tls", { state: "skip", detail: "TCP 没通过，先跳过" });
  }

  let webRes = { ok: false, code: "SKIP" };
  if (tcpRes.ok) {
    start("web");
    webRes = await probeTls("github.com", 6000);
    if (webRes.ok) patch("web", { state: "ok", detail: webRes.ms + "ms  ·  HTTP " + webRes.status });
    else patch("web", { state: "bad", detail: webRes.code, hint: "网页域名连不上，设备码登录走不完；开代理或用令牌。" });
  } else {
    patch("web", { state: "skip", detail: "TCP 没通过，先跳过" });
  }

  start("proxy");
  const proxy = await detectProxy();
  state.proxy = proxy;
  if (proxy.envValue) patch("proxy", { state: "ok", detail: "环境变量 " + proxy.envValue });
  else if (proxy.gitProxy) patch("proxy", { state: "warn", detail: "git 配置 " + proxy.gitProxy + "（gh 不读它）" });
  else if (proxy.openPorts.length) patch("proxy", { state: "warn", detail: "本机开着端口 " + proxy.openPorts.join(", ") + "，但没设环境变量" });
  else patch("proxy", { state: "warn", detail: "没设置代理" });

  start("auth");
  const existing = await detectAuth(gh.found ? gh.path : "");
  state.existing = existing;
  const envToken = process.env.GH_TOKEN || process.env.GITHUB_TOKEN ? "GH_TOKEN/GITHUB_TOKEN" : "";
  if (existing.authed) patch("auth", { state: "ok", detail: "已登录：@" + existing.login });
  else if (envToken) patch("auth", { state: "warn", detail: "环境变量里有 " + envToken, hint: "gh 会优先用它，登录后可能仍是这个身份。" });
  else patch("auth", { state: "ok", detail: "还没登录" });

  const verdict = classifyNet({ dnsRes, tcpRes, tlsRes, webRes });
  state.net = { verdict, dns: dnsRes, tcp: tcpRes, tls: tlsRes, web: webRes, proxy: proxy };
  state.current = "";
  state.done = true;
  onUpdate(state, "");
  return state;
}