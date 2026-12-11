// 预览：把每个界面按固定宽度渲染成文字。bin 的 --snapshot 和 scripts/preview.mjs 共用。
import { App } from "./app.mjs";
import { demoDeps } from "./demo.mjs";
import { initTheme } from "./theme.mjs";

export async function buildShots(cols = 92, rows = 44) {
  initTheme({ color: false });
  const deps = demoDeps({ instant: true });
  const app = new App({ quiet: true, size: { cols, rows }, deps });
  const state = app.state;
  const shots = [];
  const shot = (name) => shots.push([name, app.compose().join("\n")]);

  state.screen = "welcome";
  shot("welcome");

  state.checks = await deps.collectChecks({ onUpdate: () => {} });
  state.checks.existing = { authed: false, login: "" };
  state.screen = "checks";
  shot("checks-ok");

  const blocked = demoDeps({ instant: true, blocked: true });
  state.checks = await blocked.collectChecks({ onUpdate: () => {} });
  shot("checks-blocked");

  state.screen = "install";
  shot("install");

  state.checks.existing = { authed: true, login: "octocat-cn", store: "keyring", scopes: "'gist', 'read:org', 'repo'" };
  state.screen = "already";
  shot("already");

  state.screen = "account";
  state.cursor = 0;
  shot("account");

  state.screen = "register";
  shot("register");

  state.screen = "method";
  shot("method");

  state.screen = "protocol";
  shot("protocol");

  state.screen = "token";
  state.tokenValue = "ghp_abcdefghijklmnopqrstuvwxyz0123456789";
  shot("token");

  state.screen = "run";
  state.run = { phase: "code", code: "A4F8-54DD", url: "https://github.com/login/device", logs: ["! One-time code (A4F8-54DD) copied to clipboard"], startedAt: Date.now(), slow: false };
  shot("run-code");

  state.run = { phase: "waiting", code: "A4F8-54DD", url: "https://github.com/login/device", logs: [], startedAt: Date.now() - 12000, slow: false };
  shot("run-waiting");

  state.run = { phase: "error", error: { kind: "tls", raw: "error connecting to github.com: tls: handshake failure" }, logs: [], startedAt: Date.now(), slow: false };
  shot("run-error");

  state.run = {
    phase: "error",
    error: {
      kind: "dns",
      raw: [
        "- To re-authenticate, run: gh auth refresh -h github.com",
        "- To forget about this account, run: gh auth logout -h github.com -u ZJ929-max",
        "- Error: Get \"https://api.github.com/\": dial tcp: lookup api.github.com: no such host",
      ].join("\n"),
      code: 1,
    },
    logs: [],
    startedAt: Date.now(),
    slow: false,
  };
  shot("run-error-offline");

  state.screen = "done";
  state.user = { login: "octocat-cn", name: "宝宝", id: 1234567, htmlUrl: "https://github.com/octocat-cn" };
  state.login = "octocat-cn";
  state.protocol = "https";
  state.notice = "";
  shot("done");

  state.screen = "glossary";
  state.glossaryScroll = 2;
  shot("glossary");

  return shots;
}

export function shotsToMarkdown(shots) {
  const header = [
    "# 界面预览",
    "",
    "> 由渲染函数直接生成（92 列、无颜色）。真实终端里标题有渐变、菜单有高亮、检查项有转圈。",
    "> 重新生成：`node scripts/preview.mjs`",
    "",
  ].join("\n");
  const body = shots.map(([name, text]) => "## " + name + "\n\n```text\n" + text + "\n```").join("\n\n");
  return header + body + "\n";
}
