// 状态机：屏幕切换、按键处理、异步动作。渲染只调用 screens.mjs。
import { frame, keyRow, callout, spinner, keycap } from "./ui.mjs";
import { paint } from "./theme.mjs";
import { strWidth, padStartW, truncW } from "./width.mjs";
import * as S from "./screens.mjs";
import { blankChecks, collectChecks, parseAuthStatus } from "./checks.mjs";
import * as gh from "./gh.mjs";
import { beginBracketedPaste, endBracketedPaste } from "./keys.mjs";
import { saveErrorLog } from "./log.mjs";
import { BRAND, CHEATSHEET } from "./copy.mjs";

const ALT_ON = "\x1b[?1049h";
const ALT_OFF = "\x1b[?1049l";
const HIDE_CURSOR = "\x1b[?25l";
const SHOW_CURSOR = "\x1b[?25h";

export function realDeps() {
  return {
    collectChecks,
    blankChecks,
    parseAuthStatus,
    gh: {
      startWebLogin: gh.startWebLogin,
      loginWithToken: gh.loginWithToken,
      readAuth: gh.readAuth,
      fetchUser: gh.fetchUser,
      setGitIdentity: gh.setGitIdentity,
      openUrl: gh.openUrl,
      copyToClipboard: gh.copyToClipboard,
      runInherit: gh.runInherit,
      installWithWinget: gh.installWithWinget,
      logout: gh.logout,
    },
  };
}

const ALREADY = [
  { title: "继续用现在这个账号", desc: "什么都不改，直接往下走。" },
  { title: "换一个账号登录", desc: "重新走浏览器登录，换成另一个账号。" },
  { title: "先退出登录，再重新登录", desc: "清掉这台电脑上的凭证，从头来一遍。" },
];

const ACCOUNT = [
  { title: "我有账号", desc: "你在 github.com 上用的那个，用户名或邮箱都行。" },
  { title: "没有，教我怎么注册", desc: "三分钟的活，我把每一步写出来。" },
  { title: "不确定 / 我忘了", desc: "我给你个办法，一试就知道。" },
];

const METHODS = [
  { title: "浏览器登录", badge: "推荐", desc: "网页上点两下授权就行。密码不经过这个程序。" },
  { title: "粘贴令牌（token）", desc: "先在网页上生成一串密码，再粘进来。适合没浏览器、或者要登录好几台机器。" },
];

const PROTOCOLS = [
  { title: "HTTPS", badge: "推荐", desc: "用刚才的登录凭证，不用再配什么。换网络、换电脑都不用改。" },
  { title: "SSH", desc: "要多一步：生成一对密钥，传到 GitHub。经常推代码、或者公司要求，就选它。" },
];

export class App {
  constructor(opts = {}) {
    this.out = opts.out || process.stdout;
    this.quiet = Boolean(opts.quiet);
    this.size = opts.size || { cols: 88, rows: 34 };
    this.deps = opts.deps || realDeps();
    this.state = {
      screen: "welcome",
      cursor: 0,
      tick: 0,
      checks: null,
      checking: false,
      accountNote: "",
      alreadyItems: ALREADY,
      accountItems: ACCOUNT,
      methodItems: METHODS,
      protocolItems: PROTOCOLS,
      method: "web",
      protocol: "https",
      tokenValue: "",
      focusInput: true,
      run: null,
      user: null,
      login: "",
      notice: "",
      noticeTone: "green",
      overlay: null,
      glossaryScroll: 0,
      installLogs: [],
      installError: "",
      errorLogPath: "",
      proxyUsed: "",
      quitting: false,
    };
    this.controller = null;
    this.timer = null;
    this.drawTimer = null;
    this.lastFrame = "";
    this.prevLines = [];
    this.entered = false;
    this.finishing = false;
  }

  ghPath() {
    const ghInfo = this.state.checks && this.state.checks.gh;
    return ghInfo && ghInfo.path ? ghInfo.path : "gh";
  }

  enter() {
    if (this.entered) return;
    this.entered = true;
    if (this.quiet) return;
    this.prevLines = [];
    this.out.write(ALT_ON + HIDE_CURSOR + beginBracketedPaste() + "\x1b]0;gh 登录向导\x07" + "\x1b[2J\x1b[H");
  }

  leave() {
    if (!this.entered) return;
    this.entered = false;
    if (this.quiet) return;
    this.out.write("\x1b]0;\x07" + endBracketedPaste() + SHOW_CURSOR + ALT_OFF);
  }

  start() {
    this.enter();
    this.draw();
    this.timer = setInterval(() => {
      if (this.needsTick()) {
        this.state.tick += 1;
        this.draw();
      }
    }, 110);
  }

  needsTick() {
    if (this.state.checking) return true;
    const run = this.state.run;
    if (run && (run.phase === "starting" || run.phase === "waiting")) return true;
    if (this.state.screen === "installing") return true;
    if (this.state.screen === "token") return true;
    return false;
  }

  resize(size) {
    this.size = size;
    this.draw();
  }

  draw() {
    if (this.drawTimer) {
      clearTimeout(this.drawTimer);
      this.drawTimer = null;
    }
    const lines = this.compose();
    this.lastFrame = lines.join("\n");
    if (!this.entered || this.quiet) return;
    this.flush(lines);
  }

  // gh 一次吐好几行时，别每行都重画一遍；攒 40ms 合成一帧。
  scheduleDraw(delay = 40) {
    if (this.drawTimer || !this.entered || this.quiet) return;
    this.drawTimer = setTimeout(() => {
      this.drawTimer = null;
      this.draw();
    }, delay);
  }

  // 差分刷新：只写变了的行，外面套一层同步输出，避免闪烁。
  flush(lines) {
    const prev = this.prevLines;
    const changed = [];
    const max = Math.max(prev.length, lines.length);
    for (let i = 0; i < max; i += 1) {
      if (prev[i] !== lines[i]) changed.push(i);
    }
    if (!changed.length) return;
    const chunks = ["\x1b[?2026h"];
    for (const row of changed) {
      if (row >= lines.length) continue;
      chunks.push("\x1b[" + (row + 1) + ";1H" + lines[row] + "\x1b[K");
    }
    if (prev.length > lines.length) chunks.push("\x1b[" + (lines.length + 1) + ";1H\x1b[J");
    chunks.push("\x1b[?2026l");
    this.prevLines = lines.slice();
    this.out.write(chunks.join(""));
  }

  compose() {
    const { cols, rows } = this.size;
    if (cols < 48 || rows < 16) {
      const note = cols < 48 ? "窗口太窄了，拉宽一点点（至少 48 列）" : "窗口太矮了，拉高一点点（至少 16 行）";
      const line = paint(note, "amber");
      return ["", "", " ".repeat(Math.max(0, Math.floor((cols - strWidth(note)) / 2))) + line, "", " ".repeat(Math.max(0, Math.floor((cols - 30) / 2))) + paint("按 q 退出  ·  按 Ctrl+C 也行", "faint")];
    }
    const compact = rows < 34;
    const cardW = Math.min(90, cols - 4);
    const w = cardW - 4;
    const screen = this.pickScreen(w, compact);
    const body = screen.body.slice();
    if (this.state.notice) {
      body.push("", "  " + paint(this.state.notice, this.state.noticeTone || "green"));
    }
    const card = frame({ width: cardW, title: screen.title, step: screen.step, body, footer: screen.footer || [], tone: this.screenTone() });
    const margin = Math.max(0, Math.floor((cols - cardW) / 2));
    const pad = " ".repeat(margin);
    const out = [];
    if (rows > card.length + 2) out.push("");
    for (const line of card) out.push(pad + line);
    if (rows > out.length + 2) {
      out.push("");
      out.push(pad + padStartW(paint(BRAND, "faint"), cardW));
    }
    return out;
  }

  screenTone() {
    const st = this.state;
    if (st.screen === "run" && st.run) {
      if (st.run.phase === "error") return "amber";
      if (st.run.phase === "code") return "green";
    }
    const map = {
      welcome: "sky",
      checks: "sky",
      install: "amber",
      confirmInstall: "amber",
      installing: "amber",
      already: "sky",
      account: "sky",
      register: "violet",
      method: "sky",
      protocol: "sky",
      token: "sky",
      run: "sky",
      done: "green",
      glossary: "violet",
    };
    return map[st.screen] || "sky";
  }

  pickScreen(w, compact) {
    const st = this.state;
    switch (st.screen) {
      case "welcome":
        return S.welcome(st, w, compact);
      case "checks":
        return S.checks(st, w, compact);
      case "install":
        return S.install(st, w, compact);
      case "confirmInstall":
        return this.confirmInstallScreen(w);
      case "installing":
        return this.installingScreen(w, compact);
      case "already":
        return S.already(st, w);
      case "account":
        return this.accountScreen(w);
      case "register":
        return S.register(st, w, compact);
      case "method":
        return S.method(st, w);
      case "protocol":
        return S.protocol(st, w);
      case "token":
        return S.tokenInput(st, w);
      case "run":
        return S.run(st, w, compact);
      case "done":
        return S.done(st, w, compact);
      case "glossary":
        return S.glossary(st, w, compact);
      default:
        return S.welcome(st, w, compact);
    }
  }

  accountScreen(w) {
    const base = S.account(this.state, w);
    if (this.state.accountNote) {
      const note = ["", ...callout({ width: w, title: "帮你判断", tone: "violet", lines: this.state.accountNote, gap: 1 })];
      base.body = [...base.body.slice(0, 1), ...note, ...base.body.slice(1)];
    }
    return base;
  }

  confirmInstallScreen(w) {
    const body = [
      "",
      "  接下来我会执行这一条：",
      "",
      "    " + paint("winget install --id GitHub.cli -e", "sky"),
      "",
      "  它只会装 gh 这一个官方工具，不会动你别的软件。",
      "  大概要一两分钟，中途你别关窗口。",
      "",
      "  不想让我动手的话，按 n 返回，我告诉你官网在哪。",
      "",
    ];
    return { title: "动手之前问一句", step: "第 1 步 / 共 4 步", body, footer: [keyRow([["y", "装吧"], ["n", "算了"]], w)] };
  }

  installingScreen(w, compact) {
    const logs = this.state.installLogs.slice(-6);
    const body = [""];
    if (this.state.installError) {
      body.push("  " + paint("没装成。", "amber", "bold"));
      body.push("  " + paint(truncW(this.state.installError, w - 4), "muted"));
      body.push("");
      body.push("  可以按 o 去官网自己下载，或者按 r 重新检查（也许你已经装好了）。");
    } else {
      body.push("  " + paint(spinner(this.state.tick), "sky") + "  正在用 winget 安装 gh…（可能要一两分钟，别关窗口）");
    }
    body.push("");
    body.push(...callout({ width: w, title: "winget 的原话", tone: "muted", lines: logs.length ? logs.map((l) => truncW(l, w - 6)) : ["（还没输出）"] }));
    body.push("");
    const footer = this.state.installError
      ? [keyRow([["o", "打开下载页"], ["r", "重新检查"], ["Esc", "返回"]], w)]
      : [];
    return { title: "安装 gh", step: "第 1 步 / 共 4 步", body, footer };
  }

  async handleKey(key) {
    const st = this.state;
    if (st.quitting) return;
    if (key === "ctrl:c") {
      await this.quit();
      return;
    }
    if (st.screen === "token") {
      await this.tokenKey(key);
      return;
    }
    if (st.screen === "glossary") {
      if (key === "esc" || key === "?" || key === "q") st.screen = "welcome";
      else if (key === "up" || key === "k") st.glossaryScroll = Math.max(0, st.glossaryScroll - 1);
      else if (key === "down" || key === "j") st.glossaryScroll = Math.min(7, st.glossaryScroll + 1);
      this.draw();
      return;
    }
    if (key === "?") {
      st.screen = "glossary";
      st.glossaryScroll = 0;
      this.draw();
      return;
    }
    if (key === "ctrl:l") {
      this.draw();
      return;
    }

    switch (st.screen) {
      case "welcome":
        if (key === "enter" || key === "space") await this.beginChecks();
        else if (key === "q") await this.quit();
        break;
      case "checks":
        if (st.checking) break;
        if (key === "r") await this.beginChecks();
        else if (key === "p") this.applyProxy();
        else if (key === "enter") this.routeAfterChecks();
        else if (key === "q") await this.quit();
        break;
      case "install":
        if (key === "i") { st.screen = "confirmInstall"; st.notice = ""; this.draw(); }
        else if (key === "o") await this.openExternal("https://cli.github.com");
        else if (key === "r") await this.beginChecks();
        else if (key === "esc") this.go("checks");
        else if (key === "q") await this.quit();
        break;
      case "confirmInstall":
        if (key === "y") await this.installGh();
        else if (key === "n" || key === "esc" || key === "q") { st.screen = "install"; this.draw(); }
        break;
      case "installing":
        if (st.installError) {
          if (key === "o") await this.openExternal("https://cli.github.com");
          else if (key === "r") await this.beginChecks();
          else if (key === "esc") { st.screen = "install"; this.draw(); }
        }
        break;
      case "already":
        if (key === "esc") {
          this.go("checks");
          break;
        }
        await this.menuKey(key, st.alreadyItems.length, async (index) => {
          if (index === 0) await this.enterDone();
          else if (index === 1) this.go("method");
          else if (index === 2) await this.logoutThenLogin();
        });
        break;
      case "account":
        if (key === "esc") {
          this.go("checks");
          break;
        }
        await this.menuKey(key, st.accountItems.length, async (index) => {
          if (index === 0) this.go("method");
          else if (index === 1) this.go("register");
          else {
            st.accountNote = [
              "有没有账号，看你能不能打开 github.com 登录进去。",
              "更快的办法：去 github.com/password_reset 输入邮箱。",
              "  · 收到邮件：你有账号。选第 1 个，按邮件重置密码。",
              "  · 没收到：换个邮箱再试。还是没有，就选第 2 个注册。",
            ];
            this.draw();
          }
        });
        break;
      case "register":
        if (key === "o") await this.openExternal("https://github.com/signup");
        else if (key === "enter") { st.accountNote = ""; this.go("account"); }
        else if (key === "esc") { st.accountNote = ""; this.go("account"); }
        break;
      case "method":
        await this.menuKey(key, st.methodItems.length, async (index) => {
          st.method = index === 0 ? "web" : "token";
          this.go("protocol");
        });
        if (key === "esc") this.go("account");
        break;
      case "protocol":
        await this.menuKey(key, st.protocolItems.length, async (index) => {
          st.protocol = index === 0 ? "https" : "ssh";
          if (st.method === "web") this.startWebLogin();
          else this.go("token");
        });
        if (key === "esc") this.go("method");
        break;
      case "run":
        await this.runKey(key);
        break;
      case "done":
        if (key === "g") await this.applyIdentity();
        else if (key === "c") await this.copyCheatsheet();
        else if (key === "o") await this.openExternal(st.user && st.user.htmlUrl ? st.user.htmlUrl : "https://github.com/" + (st.login || ""));
        else if (key === "q" || key === "esc") await this.quit();
        break;
      default:
        break;
    }
  }

  async menuKey(key, count, onChoose) {
    const st = this.state;
    if (key === "up" || key === "k") st.cursor = (st.cursor - 1 + count) % count;
    else if (key === "down" || key === "j") st.cursor = (st.cursor + 1) % count;
    else if (key === "home") st.cursor = 0;
    else if (key === "end") st.cursor = count - 1;
    else if (/^[1-9]$/.test(key)) {
      const index = Number(key) - 1;
      if (index < count) {
        st.cursor = index;
        await onChoose(index);
      }
    } else if (key === "enter") {
      await onChoose(st.cursor);
    }
    this.draw();
  }

  go(screen) {
    this.state.screen = screen;
    this.state.cursor = 0;
    this.state.notice = "";
    this.state.accountNote = "";
    this.draw();
  }

  async beginChecks() {
    const st = this.state;
    if (st.checking) return;
    st.screen = "checks";
    st.checking = true;
    st.checks = (this.deps.blankChecks || blankChecks)();
    st.notice = "";
    this.draw();
    try {
      const res = await this.deps.collectChecks({ onUpdate: (next) => { st.checks = next; this.draw(); } });
      st.checks = res;
    } catch (err) {
      st.checks = st.checks || (this.deps.blankChecks || blankChecks)();
      st.checks.done = true;
      st.notice = "检查时卡了一下：" + (err && err.message ? err.message : String(err));
      st.noticeTone = "amber";
    } finally {
      st.checking = false;
    }
    this.draw();
  }

  applyProxy() {
    const st = this.state;
    const proxy = st.checks && st.checks.proxy;
    const port = proxy && proxy.openPorts && proxy.openPorts[0];
    if (!port) {
      st.notice = "没发现本机代理端口。手动设 HTTPS_PROXY 更靠谱。";
      st.noticeTone = "amber";
      this.draw();
      return;
    }
    const url = "http://127.0.0.1:" + port;
    process.env.HTTPS_PROXY = url;
    process.env.HTTP_PROXY = url;
    process.env.https_proxy = url;
    process.env.http_proxy = url;
    st.proxyUsed = url;
    if (st.screen === "checks") st.notice = "";
    else {
      st.notice = "已设代理 " + url + "，按回车重试。";
      st.noticeTone = "green";
    }
    this.draw();
  }

  routeAfterChecks() {
    const st = this.state;
    const c = st.checks;
    if (!c || st.checking) return;
    if (!c.gh || !c.gh.found) this.go("install");
    else if (c.existing && c.existing.authed) this.go("already");
    else this.go("account");
  }

  async installGh() {
    const st = this.state;
    if (st.installing) return;
    st.installing = true;
    st.screen = "installing";
    st.installLogs = [];
    st.installError = "";
    this.draw();
    const res = await this.deps.gh.installWithWinget({
      onLog: (text) => {
        for (const line of String(text).split(/\r?\n/)) {
          const t = line.trim();
          if (t) st.installLogs.push(t);
        }
        if (st.installLogs.length > 200) st.installLogs.splice(0, st.installLogs.length - 200);
        this.draw();
      },
    });
    st.installing = false;
    if (res.ok) {
      st.notice = "gh 装好了，我再看一遍…";
      await this.beginChecks();
    } else {
      st.installError = res.err || "winget 退出码 " + res.code;
      this.draw();
    }
  }

  async logoutThenLogin() {
    const raw = await this.deps.gh.logout({ ghPath: this.ghPath() });
    if (raw && raw.ok === false) {
      this.state.notice = "退出登录没走完，可能本来就登着一半。直接试新登录也行。";
      this.state.noticeTone = "amber";
    }
    this.go("method");
  }

  async runKey(key) {
    const st = this.state;
    const run = st.run;
    if (!run) return;
    if (run.phase === "starting") {
      if (key === "esc") this.cancelLogin();
      else if (key === "m") {
        if (this.controller) this.controller.cancel();
        this.controller = null;
        run.phase = "manual";
        this.draw();
      }
      return;
    }
    if (run.phase === "code") {
      if (key === "enter") {
        run.phase = "waiting";
        run.startedAt = Date.now();
        this.draw();
        // gh 在真终端里会等这一下回车再开浏览器；管道模式下它不等，得我们开。
        if (this.controller) this.controller.sendEnter();
        if (!run.promptSeen && run.url) this.deps.gh.openUrl(run.url);
      } else if (key === "c") {
        const ok = await this.deps.gh.copyToClipboard(run.code);
        st.notice = ok ? "设备码复制好了，去网页上粘一下。" : "复制没成功，手动抄一下也行。";
        st.noticeTone = ok ? "green" : "amber";
        this.draw();
      } else if (key === "esc") {
        this.cancelLogin();
      }
      return;
    }
    if (run.phase === "waiting") {
      if (key === "esc") this.cancelLogin();
      else if (key === "c" && run.code) {
        const ok = await this.deps.gh.copyToClipboard(run.code);
        st.notice = ok ? "又复制了一次。" : "复制没成功，照着屏幕敲也行。";
        st.noticeTone = ok ? "green" : "amber";
        this.draw();
      }
      return;
    }
    if (run.phase === "manual") {
      if (key === "enter") await this.runManual();
      else if (key === "esc") this.go("token");
      return;
    }
    if (run.phase === "error") {
      if (key === "enter" || key === "r") {
        if (run.error && run.error.kind === "auth") this.go("token");
        else if (run.error && run.error.kind === "prompt") {
          run.phase = "manual";
          this.draw();
        } else this.startWebLogin();
      } else if (key === "m") {
        run.phase = "manual";
        this.draw();
      } else if (key === "t") {
        this.go("token");
      } else if (key === "p") {
        this.applyProxy();
      } else if (key === "esc") {
        this.go("method");
      }
      return;
    }
    if (run.phase === "success") return;
  }

  startWebLogin() {
    const st = this.state;
    if (this.controller) {
      try {
        this.controller.cancel();
      } catch {
        // ignore
      }
    }
    this.controller = null;
    st.screen = "run";
    st.run = { phase: "starting", logs: [], startedAt: Date.now(), slow: false, code: "", url: "https://github.com/login/device", method: "web" };
    st.notice = "";
    st.errorLogPath = "";
    this.finishing = false;
    this.draw();
    this.controller = this.deps.gh.startWebLogin({
      ghPath: this.ghPath(),
      protocol: st.protocol,
      onEvent: (event) => this.onLoginEvent(event),
    });
  }

  cancelLogin() {
    if (this.controller) {
      try {
        this.controller.cancel();
      } catch {
        // ignore
      }
    }
    this.controller = null;
    this.state.run = null;
    this.state.notice = "刚才取消了，什么都没改。";
    this.state.noticeTone = "muted";
    this.go("method");
    this.state.notice = "刚才取消了，什么都没改。";
    this.state.noticeTone = "muted";
    this.draw();
  }

  onLoginEvent(event) {
    const st = this.state;
    const run = st.run;
    if (!run) return;
    if (event.type === "log") {
      for (const line of String(event.text).split(/\r?\n/)) {
        const text = line.trim();
        if (text) run.logs.push(text);
      }
      if (run.logs.length > 200) run.logs.splice(0, run.logs.length - 200);
      this.scheduleDraw();
      return;
    }
    if (event.type === "code") {
      run.phase = "code";
      run.code = event.code;
      run.url = event.url || run.url;
      run.startedAt = Date.now();
      this.deps.gh.copyToClipboard(event.code);
      this.draw();
      return;
    }
    if (event.type === "prompt") {
      run.promptSeen = true;
      return;
    }
    if (event.type === "slow") {
      run.slow = true;
      this.draw();
      return;
    }
    if (event.type === "success") {
      run.phase = "success";
      this.finishSuccess();
      return;
    }
    if (event.type === "error") {
      run.phase = "error";
      let kind = event.kind;
      if (!kind || kind === "unknown") {
        kind = gh.classifyGhError((event.raw || "") + "\n" + run.logs.join("\n"));
      }
      run.error = { kind, raw: event.raw || event.message || "", code: event.code };
      st.errorLogPath = saveErrorLog(
        "kind=" + run.error.kind + "\ncode=" + run.error.code + "\nprotocol=" + st.protocol + "\n--- raw ---\n" + (run.error.raw || "") + "\n--- all gh output ---\n" + run.logs.join("\n"),
      );
      this.draw();
      return;
    }
  }

  async finishSuccess() {
    if (this.finishing) return;
    this.finishing = true;
    const st = this.state;
    if (this.controller) this.controller = null;
    st.run = null;
    st.screen = "done";
    st.notice = "";
    st.user = st.user || { login: st.login || "" };
    this.draw();
    try {
      const raw = await this.deps.gh.readAuth({ ghPath: this.ghPath() });
      const parsed = (this.deps.parseAuthStatus || parseAuthStatus)(raw);
      if (parsed.login) st.login = parsed.login;
      if (parsed.protocol) st.protocol = parsed.protocol;
      if ((!st.user || !st.user.login) && parsed.login) st.user = { login: parsed.login };
      if (st.protocol === "ssh") {
        st.notice = "SSH 登录好了，但要推代码还得上传一把公钥：gh ssh-key add ~/.ssh/id_ed25519.pub";
        st.noticeTone = "amber";
      }
      this.draw();
      const user = await this.deps.gh.fetchUser({ ghPath: this.ghPath() });
      if (user) {
        st.user = user;
        st.login = user.login || st.login;
        this.draw();
      }
    } catch {
      // 拿不到资料也不影响已经登录成功
    }
  }

  async enterDone() {
    const st = this.state;
    const login = (st.checks && st.checks.existing && st.checks.existing.login) || "";
    st.login = login;
    st.user = { login };
    st.notice = "";
    st.screen = "done";
    this.draw();
    const user = await this.deps.gh.fetchUser({ ghPath: this.ghPath() });
    if (user) {
      st.user = user;
      this.draw();
    }
  }

  async tokenKey(key) {
    const st = this.state;
    if (key === "esc") {
      st.tokenValue = "";
      this.go("protocol");
      return;
    }
    if (key === "o") {
      await this.openExternal("https://github.com/settings/tokens");
      return;
    }
    if (key === "enter") {
      const token = String(st.tokenValue || "").trim();
      if (token.length < 20) {
        st.notice = "这串太短，不像令牌。再复制一次？（通常以 ghp_ 或 github_pat_ 开头）";
        st.noticeTone = "amber";
        this.draw();
        return;
      }
      await this.startTokenLogin(token);
      return;
    }
    if (key === "backspace" || key === "delete") {
      st.tokenValue = String(st.tokenValue || "").slice(0, -1);
      this.draw();
      return;
    }
    if (key.type === "paste") {
      st.tokenValue = (String(st.tokenValue || "") + key.text).replace(/\s+/g, "").slice(0, 4096);
      this.draw();
      return;
    }
    if (key === "ctrl:v") {
      st.notice = "这个终端收不到系统剪贴板，请用鼠标右键粘贴，或 Ctrl+Shift+V。";
      st.noticeTone = "amber";
      this.draw();
      return;
    }
    if (key === "space") {
      st.tokenValue = (String(st.tokenValue || "") + " ").slice(0, 4096);
      this.draw();
      return;
    }
    if (typeof key === "string" && key.length === 1 && key >= " ") {
      st.tokenValue = (String(st.tokenValue || "") + key).slice(0, 4096);
      this.draw();
    }
  }

  async startTokenLogin(token) {
    const st = this.state;
    st.tokenValue = "";
    st.screen = "run";
    st.notice = "";
    st.errorLogPath = "";
    this.finishing = false;
    st.run = { phase: "starting", logs: [], startedAt: Date.now(), slow: false, method: "token" };
    this.draw();
    const res = await this.deps.gh.loginWithToken({ ghPath: this.ghPath(), protocol: st.protocol, token });
    if (res.ok) {
      await this.finishSuccess();
      return;
    }
    st.run.phase = "error";
    st.run.error = { kind: res.kind || "auth", raw: res.raw || "", code: res.code };
    st.errorLogPath = saveErrorLog("kind=" + st.run.error.kind + "\n--- raw ---\n" + (st.run.error.raw || ""));
    this.draw();
  }

  async runManual() {
    const st = this.state;
    const ghPath = this.ghPath();
    st.errorLogPath = "";
    this.leave();
    const intro = [
      "",
      "  " + paint("手动模式", "sky", "bold"),
      "  下面由 gh 自己问你（英文）。你只需要：",
      "    1. 看到 one-time code: XXXX-XXXX 就记下",
      "    2. 按回车，它会打开浏览器",
      "    3. 在网页里输入、点 Authorize",
      "",
      "  " + paint("按回车开始。", "muted"),
      "",
    ].join("\n");
    this.out.write(intro);
    const res = await this.deps.gh.runInherit(ghPath, ["auth", "login", "--hostname", "github.com", "--git-protocol", st.protocol, "--web"], {});
    this.enter();
    st.screen = "run";
    st.run = { phase: "starting", logs: [], startedAt: Date.now(), slow: false, method: "manual" };
    this.draw();
    try {
      const raw = await this.deps.gh.readAuth({ ghPath });
      const parsed = (this.deps.parseAuthStatus || parseAuthStatus)(raw);
      if (parsed.authed) {
        st.login = parsed.login;
        await this.finishSuccess();
        return;
      }
      st.run.phase = "error";
      const rawText = ((res && res.err ? res.err + "\n" : "") + raw).trim();
      const kind = gh.classifyGhError(rawText);
      st.run.error = { kind, raw: rawText };
      st.errorLogPath = saveErrorLog("kind=" + kind + "\n--- raw ---\n" + rawText);
      this.draw();
    } catch (err) {
      st.run.phase = "error";
      st.run.error = { kind: "unknown", raw: String(err && err.message) };
      this.draw();
    }
  }

  async applyIdentity() {
    const st = this.state;
    const user = st.user || {};
    const login = user.login || st.login;
    if (!login) {
      st.notice = "还没拿到你的账号名，等【完成】页面显示出来再按 g。";
      st.noticeTone = "amber";
      this.draw();
      return;
    }
    const name = user.name || login;
    const email = user.id ? user.id + "+" + login + "@users.noreply.github.com" : login + "@users.noreply.github.com";
    const res = await this.deps.gh.setGitIdentity({ name, email });
    if (res.ok) {
      st.notice = "已设置提交署名：" + name + " <" + email + ">（以后想改：git config --global user.name \"新名字\"）";
      st.noticeTone = "green";
    } else {
      st.notice = "设置失败：" + (res.detail || "git 不在 PATH 里？");
      st.noticeTone = "amber";
    }
    this.draw();
  }

  async copyCheatsheet() {
    const ok = await this.deps.gh.copyToClipboard(CHEATSHEET.join("\n"));
    this.state.notice = ok ? "命令小抄复制好了，粘到记事本里存着。" : "复制没成功，你可以截图下面这几条。";
    this.state.noticeTone = ok ? "green" : "amber";
    this.draw();
  }

  async openExternal(url) {
    const ok = await this.deps.gh.openUrl(url);
    if (!ok) {
      this.state.notice = "没能自动打开浏览器，手动复制这个地址：" + url;
      this.state.noticeTone = "amber";
      this.draw();
    }
  }

  async quit() {
    const st = this.state;
    if (st.quitting) return;
    st.quitting = true;
    if (this.controller) {
      try {
        this.controller.cancel();
      } catch {
        // ignore
      }
      this.controller = null;
    }
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    if (this.drawTimer) clearTimeout(this.drawTimer);
    this.drawTimer = null;
    this.leave();
    if (this.quiet) return;
    const lines = [
      "",
      "  " + paint("好的，下次见。", "sky", "bold"),
      "  刚才什么都没改：没动代理，没碰别的程序，也没替你登录。",
      "  想回来了，再运行一次就行。",
      "",
    ];
    this.out.write(lines.join("\n") + "\n");
  }
}