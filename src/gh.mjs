// 和 gh 打交道：启动登录、抓设备码、令牌登录、登录后取资料、打开网页、写剪贴板。
import { spawn } from "node:child_process";
import { EventEmitter } from "node:events";

const CHILD_ENV = () => ({
  ...process.env,
  NO_COLOR: "1",
  CLICOLOR: "0",
  GH_NO_UPDATE_NOTIFIER: "1",
  GH_SPINNER_DISABLED: "1",
});

export function runCapture(cmd, args, { input = "", timeoutMs = 20000, env } = {}) {
  return new Promise((resolve) => {
    let child;
    try {
      child = spawn(cmd, args, { stdio: ["pipe", "pipe", "pipe"], windowsHide: true, env: env || CHILD_ENV() });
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
      clearTimeout(timer);
      resolve(value);
    };
    const timer = setTimeout(() => {
      try {
        child.kill();
      } catch {
        // ignore
      }
      finish({ ok: false, code: null, out, err: err + "\n[超时]", timedOut: true });
    }, timeoutMs);
    child.on("error", (e) => finish({ ok: false, missing: e.code === "ENOENT", code: null, out, err: String(e.message) }));
    if (child.stdout) child.stdout.on("data", (d) => (out += d.toString("utf8")));
    if (child.stderr) child.stderr.on("data", (d) => (err += d.toString("utf8")));
    child.on("close", (code) => finish({ ok: code === 0, code, out, err }));
    if (child.stdin) {
      if (input) child.stdin.write(input);
      child.stdin.end();
    }
  });
}

const ENTER_PROMPT_RE = /press enter/i;
const URL_RE = /(https:\/\/github\.com\/login\/device[^\s]*)/i;

// gh 的写法换过好几版：`one-time code: XXXX-XXXX`、`One-time code (XXXX-XXXX) copied to clipboard`……
const CODE_PATTERNS = [
  /one[- ]time code\s*[:：(（]?\s*([A-Z0-9]{4}-[A-Z0-9]{4})/i,
  /one[- ]time code[\s\S]{0,40}?([A-Z0-9]{4}-[A-Z0-9]{4})/i,
  /\bcode\b\D{0,12}([A-Z0-9]{4}-[A-Z0-9]{4})/i,
  /\b([A-Z0-9]{4}-[A-Z0-9]{4})\b/,
];

export function parseDeviceCode(text) {
  const raw = String(text || "");
  for (const pattern of CODE_PATTERNS) {
    const m = pattern.exec(raw);
    if (m) return m[1].toUpperCase();
  }
  return "";
}

export function parseDeviceUrl(text) {
  const m = URL_RE.exec(String(text || ""));
  return m ? m[1] : "";
}

// 错误知识库：先按「最像哪一类」的顺序匹配，越靠前越具体。
const ERROR_RULES = [
  ["oldgh", /unknown flag|unknown shorthand|flag provided but not defined|invalid flag/i],
  ["denied", /access_denied|user denied|denied by user|authorization denied|denied the request/i],
  ["expired", /expired_token|device code (has )?expired|code has expired/i],
  ["prompt", /could not prompt|must be run interactively|not a terminal|isn't a terminal|no tty/i],
  ["terminal", /mintty|pseudo.?terminal|winpty|appear to be running in/i],
  ["browser", /failed to open (the )?browser|failed opening your browser|unable to open (the )?browser|could not open browser|xdg-open|no browser/i],
  ["storage", /failed to store (the )?credentials?|could not store credentials?|error storing credentials?|failed to write credentials|keyring is locked|secret service .{0,20}(not available|unavailable)|credential manager .{0,20}(not|failed)/i],
  ["envtoken", /(GH_TOKEN|GITHUB_TOKEN) environment variable|value of the .*_TOKEN environment variable/i],
  ["proxy", /proxyconnect|proxy authentication|\b407\b|socks|connect tunnel failed|proxy error|proxy denied/i],
  ["tls", /tls:|handshake|x509|certificate|sslv3|schannel|ssl read|ssl error|remote error: tls|self[- ]signed|sec_e_|gnutls/i],
  [
    "dns",
    /no such host|not known|name resolution|getaddrinfo|could not resolve|resolve hostname|\bdns\b|nxdomain|server misbehaving|network is unreachable|no route to host|enetunreach|无法解析|名称解析|网络不可达/i,
  ],
  ["ratelimit", /rate limit|rate_limit|too many requests|abuse detection|slow_down|same timeframe|\b429\b/i],
  ["server", /\b5(00|02|03|04)\b|internal server error|bad gateway|service unavailable|gateway timeout|unicorn/i],
  ["ssh", /(^|[^a-z])ssh:|publickey|host key verification|port 22\b/i],
  [
    "conn",
    /connection refused|connection (was )?reset|forcibly closed|broken pipe|wsarecv|connectex|\beof\b|unexpected eof|actively refused|couldn't connect|failed to connect|did not properly respond|远程主机强迫关闭|积极拒绝/i,
  ],
  ["timeout", /i\/o timeout|context deadline exceeded|timed out|timeout|etimedout/i],
  [
    "stale",
    /token in keyring is invalid|token is invalid|failed to log in to github\.com account|re-?authenticate|credentials? (?:have|has|is) expired|expired credential/i,
  ],
  [
    "permission",
    /saml|single sign-?on|\bsso\b|resource not accessible|insufficient scopes|missing required scopes|must have (the )?.*scope|\b403\b|forbidden/i,
  ],
  [
    "auth",
    /bad credentials|\b401\b|invalid token|authentication failed|requires authentication|credentials are invalid|not logged in/i,
  ],
  ["http", /\b400\b|bad request|\b404\b|unprocessable|\b422\b/i],
  ["git", /exec: "git"|git: command not found|git executable|failed to run git/i],
  ["network", /failed to authenticate|post "https?:\/\/|get "https?:\/\/|network error|connection error|dial tcp/i],
];
export function classifyGhError(raw) {
  const text = String(raw || "");
  if (!text.trim()) return "unknown";
  for (const [kind, pattern] of ERROR_RULES) {
    if (pattern.test(text)) return kind;
  }
  return "unknown";
}

// SSH 模式在管道里没法回答「要不要生成密钥」，跳过它，登录后再提示补公钥。
export function webLoginArgs(protocol = "https") {
  const args = ["auth", "login", "--hostname", "github.com", "--git-protocol", protocol, "--web"];
  if (protocol === "ssh") args.push("--skip-ssh-key");
  return args;
}

// 浏览器登录（device flow）。返回一个控制器：sendEnter / cancel / done。
export function startWebLogin({ ghPath = "gh", protocol = "https", onEvent = () => {} } = {}) {
  const args = webLoginArgs(protocol);
  let child;
  let buffer = "";
  let sawCode = false;
  let sawPrompt = false;
  let finished = false;
  let slowTimer = null;
  let startupTimer = null;
  const emitter = new EventEmitter();

  const emit = (event) => onEvent(event);

  const inspectText = () => {
    if (!sawCode) {
      const code = parseDeviceCode(buffer);
      if (code) {
        sawCode = true;
        emit({ type: "code", code, url: parseDeviceUrl(buffer) || "https://github.com/login/device" });
      }
    }
    if (!sawPrompt && ENTER_PROMPT_RE.test(buffer)) {
      sawPrompt = true;
      emit({ type: "prompt" });
    }
  };

  const onData = (chunk) => {
    const text = chunk.toString("utf8").replace(/\x1b\[[0-9;?]*[ -/]*[@-~]/g, "");
    buffer += text;
    if (buffer.length > 20000) buffer = buffer.slice(-8000);
    emit({ type: "log", text });
    inspectText();
    if (!sawCode && /(error|failed|refused|denied)/i.test(text)) {
      // 先不急着报错，等进程退出再统一翻译
    }
  };

  const controller = {
    sendEnter() {
      try {
        child.stdin.write("\n");
        emit({ type: "sent-enter" });
      } catch {
        // stdin 已关，忽略
      }
    },
    cancel(reason = "用户取消") {
      if (finished) return;
      finished = true;
      clearTimeout(slowTimer);
      clearTimeout(startupTimer);
      try {
        child.kill();
      } catch {
        // ignore
      }
      emit({ type: "cancelled", reason });
    },
    get raw() {
      return buffer;
    },
    get pid() {
      return child && child.pid;
    },
  };

  try {
    child = spawn(ghPath, args, { stdio: ["pipe", "pipe", "pipe"], windowsHide: true, env: CHILD_ENV() });
  } catch (err) {
    emit({ type: "error", kind: "unknown", message: String(err && err.message), raw: String(err && err.message) });
    return controller;
  }

  child.stdout.on("data", onData);
  child.stderr.on("data", onData);
  child.on("error", (err) => {
    if (finished) return;
    finished = true;
    emit({ type: "error", kind: err.code === "ENOENT" ? "unknown" : "unknown", message: String(err.message), raw: String(err.message) });
  });
  child.on("close", (code) => {
    clearTimeout(slowTimer);
    clearTimeout(startupTimer);
    if (finished) return;
    finished = true;
    if (code === 0) {
      emit({ type: "success" });
    } else {
      const kind = classifyGhError(buffer);
      emit({ type: "error", kind, message: "gh 退出码 " + code, raw: buffer.trim(), code });
    }
  });

  startupTimer = setTimeout(() => {
    if (!sawCode && !finished) emit({ type: "slow" });
  }, 20000);

  return controller;
}

export async function loginWithToken({ ghPath = "gh", protocol = "https", token = "" } = {}) {
  const res = await runCapture(
    ghPath,
    ["auth", "login", "--hostname", "github.com", "--git-protocol", protocol, "--with-token"],
    { input: token.trim() + "\n", timeoutMs: 30000 },
  );
  if (res.ok) return { ok: true, raw: (res.out + res.err).trim() };
  return { ok: false, kind: classifyGhError(res.out + res.err), raw: (res.out + res.err).trim(), code: res.code };
}

export async function fetchUser({ ghPath = "gh" } = {}) {
  const res = await runCapture(ghPath, ["api", "user"], { timeoutMs: 12000 });
  if (!res.ok) return null;
  try {
    const data = JSON.parse(res.out);
    return { login: data.login || "", name: data.name || "", id: data.id || 0, htmlUrl: data.html_url || "" };
  } catch {
    return null;
  }
}

export async function readAuth({ ghPath = "gh" } = {}) {
  const res = await runCapture(ghPath, ["auth", "status", "--hostname", "github.com"], { timeoutMs: 10000 });
  return (res.out + res.err).trim();
}

export async function setGitIdentity({ name, email, ghPath = "git" } = {}) {
  const a = await runCapture(ghPath, ["config", "--global", "user.name", name], { timeoutMs: 8000 });
  const b = await runCapture(ghPath, ["config", "--global", "user.email", email], { timeoutMs: 8000 });
  return { ok: a.ok && b.ok, detail: (a.out + a.err + b.out + b.err).trim() };
}

export async function setGitProxy({ url } = {}) {
  return runCapture("git", ["config", "--global", "http.proxy", url], { timeoutMs: 8000 });
}

export function openUrl(url) {
  return new Promise((resolve) => {
    const platform = process.platform;
    let child;
    try {
      if (platform === "win32") {
        child = spawn("cmd", ["/c", "start", "", url], { stdio: "ignore", windowsHide: true, detached: true });
      } else if (platform === "darwin") {
        child = spawn("open", [url], { stdio: "ignore", detached: true });
      } else {
        child = spawn("xdg-open", [url], { stdio: "ignore", detached: true });
      }
      child.on("error", () => resolve(false));
      child.unref();
      resolve(true);
    } catch {
      resolve(false);
    }
  });
}

export function copyToClipboard(text) {
  return new Promise((resolve) => {
    const platform = process.platform;
    const cmd = platform === "win32" ? "clip" : platform === "darwin" ? "pbcopy" : "xclip";
    const args = platform === "win32" || platform === "darwin" ? [] : ["-selection", "clipboard"];
    let child;
    try {
      child = spawn(cmd, args, { stdio: ["pipe", "ignore", "ignore"], windowsHide: true });
    } catch {
      resolve(false);
      return;
    }
    child.on("error", () => resolve(false));
    child.on("close", (code) => resolve(code === 0));
    try {
      child.stdin.end(text);
    } catch {
      resolve(false);
    }
  });
}

// 手动接管：把终端还给 gh，让它自己的英文提问界面跑。
export function runInherit(cmd, args, { env } = {}) {
  return new Promise((resolve) => {
    let child;
    try {
      child = spawn(cmd, args, { stdio: "inherit", windowsHide: false, env: env || CHILD_ENV() });
    } catch (err) {
      resolve({ ok: false, code: null, err: String(err && err.message) });
      return;
    }
    child.on("error", (err) => resolve({ ok: false, code: null, err: String(err.message) }));
    child.on("close", (code) => resolve({ ok: code === 0, code, err: "" }));
  });
}

export async function installWithWinget({ onLog = () => {} } = {}) {
  return new Promise((resolve) => {
    let child;
    try {
      child = spawn(
        "winget",
        ["install", "--id", "GitHub.cli", "-e", "--source", "winget", "--accept-source-agreements", "--accept-package-agreements"],
        { stdio: ["ignore", "pipe", "pipe"], windowsHide: true, env: CHILD_ENV() },
      );
    } catch (err) {
      resolve({ ok: false, err: String(err && err.message) });
      return;
    }
    const onData = (d) => onLog(d.toString("utf8"));
    if (child.stdout) child.stdout.on("data", onData);
    if (child.stderr) child.stderr.on("data", onData);
    const timer = setTimeout(() => {
      try {
        child.kill();
      } catch {
        // ignore
      }
      resolve({ ok: false, timedOut: true, err: "winget 跑了 5 分钟还没完，先停下来了。" });
    }, 300000);
    child.on("error", (err) => {
      clearTimeout(timer);
      const missing = err && err.code === "ENOENT";
      resolve({
        ok: false,
        missing,
        err: missing
          ? "这台机器上没有 winget（LTSC、Server 常见）。按 o 去官网自己下载也一样。"
          : String(err && err.message),
      });
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ ok: code === 0, code });
    });
  });
}

export async function logout({ ghPath = "gh" } = {}) {
  const res = await runCapture(ghPath, ["auth", "logout", "--hostname", "github.com"], { input: "y\n", timeoutMs: 15000 });
  return { ok: res.ok, raw: (res.out + res.err).trim() };
}