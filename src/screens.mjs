// 每个屏幕只负责“算出一屏文字”。状态机在 app.mjs，副作用不在这一层。
import { paint, paintBg, hgrad, PALETTE } from "./theme.mjs";
import { strWidth, padEndW, centerW, wrapW, truncW } from "./width.mjs";
import {
  bannerLines,
  bullet,
  bullets,
  callout,
  codeBoard,
  keyRow,
  kv,
  menu,
  spinner,
  heading,
} from "./ui.mjs";
import { BROWSER_PAGE_STEPS, ERRORS, GLOSSARY, NEXT_STEPS, REGISTER_STEPS, CHEATSHEET } from "./copy.mjs";

export const STEPS = ["环境", "账号", "登录", "完成"];

function stepText(index) {
  return "第 " + (index + 1) + " 步 / 共 4 步";
}

function bulletList(lines, tone = "muted") {
  return lines.map((l) => bullet("·", l, tone));
}

function numbered(items, width) {
  const out = [];
  items.forEach((text, i) => {
    const head = "  " + paint(i + 1 + ".", "amber") + " ";
    const lines = wrapW(text, Math.max(12, width - 6));
    out.push(head + lines[0]);
    for (const extra of lines.slice(1)) out.push("     " + extra);
  });
  return out;
}

function statusMark(item, tick) {
  if (item.state === "busy") return paint(spinner(tick), "sky");
  if (item.state === "ok") return paint("✓", "green");
  if (item.state === "bad") return paint("✗", "red");
  if (item.state === "warn") return paint("!", "amber");
  if (item.state === "skip") return paint("·", "faint");
  return paint("○", "faint");
}

export function welcome(state, w, compact) {
  const body = [""];
  if (compact) {
    body.push(centerW(hgrad("GitHub 登录向导", "#c4b5fd", "#7dd3fc"), w));
  } else {
    body.push(...bannerLines(w));
  }
  body.push("");
  body.push(centerW(paint("给第一次用命令行的你 · 每一步都有中文解释", "muted"), w));
  body.push("");
  body.push("  这个向导只做一件事：把这台电脑登录进 GitHub。");
  body.push("  登录完，你就能把代码推上去，也能把别人的项目拉到本地。");
  if (!compact) {
    body.push("");
    body.push(
      ...callout({
        width: w,
        title: "我们的默认设定",
        tone: "violet",
        lines: [
          "· 你可能没装 gh，也没装 git",
          "· 你可能没有 GitHub 账号",
          "· 英文提示你看不下去（页面上的英文，这里一句句对照）",
          "· token、SSH 这些词你没听过（按 ? 随时查）",
        ],
        gap: 1,
      }),
    );
  }
  body.push("");
  body.push(paint("  以上都不符合？那更好，直接往下走。", "muted"));
  body.push("");
  return {
    title: "GitHub 登录向导",
    step: prevStep("欢迎"),
    body,
    footer: [keyRow([["⏎", "开始检查"], ["?", "名词解释"], ["q", "退出"]], w)],
  };
}

function prevStep(label) {
  return "" + label;
}

export function checks(state, w, compact) {
  const c = state.checks;
  const tick = state.tick || 0;
  const body = [""];
  const done = c && c.done;
  const settled = c ? c.items.filter((item) => item.state !== "pending" && item.state !== "busy").length : 0;
  const total = c ? c.items.length : 7;
  body.push(
    "  " +
      (done
        ? paint("看完了。", "text", "bold")
        : paint("先看看这台电脑准备得怎么样…", "text", "bold") + "  " + paint(spinner(tick), "sky") + "  " + paint(settled + "/" + total, "faint")),
  );
  body.push("");
  if (c) {
    for (const item of c.items) {
      const mark = statusMark(item, tick);
      const label = padEndW(item.label, 14);
      const detail = item.detail ? paint(item.detail, "muted") : "";
      body.push("  " + mark + "  " + label + "  " + truncW(detail, Math.max(10, w - 22)));
      if (item.hint && !compact && (item.state === "bad" || item.state === "warn")) {
        body.push("       " + paint(truncW(item.hint, w - 9), "faint"));
      }
    }
  }
  body.push("");
  if (done && c.net) {
    const v = c.net.verdict;
    if (v === "ok") {
      body.push(
        ...callout({
          width: w,
          title: "结果",
          tone: "green",
          lines: ["GitHub 连得上，gh 也在。按回车，开始登录。"],
          gap: 1,
        }),
      );
    } else if (v === "tls") {
      body.push(
        ...callout({
          width: w,
          title: "直连被掐断了，不是你不行",
          tone: "amber",
          lines: [
            "能摸到 GitHub 的服务器，握手没走完就断了。国内直连常这样。",
            "开了代理按 r 再看一次。不想折腾代理，按回车改用令牌。",
          ],
          gap: 1,
        }),
      );
    } else if (v === "web") {
      body.push(
        ...callout({
          width: w,
          title: "API 通，但网页域名不通",
          tone: "amber",
          lines: [
            "设备码登录必须打开 github.com，可它连不上，所以登录走不完。",
            "开代理后按 p 让这次走它；不想折腾代理，按回车用令牌登录。",
          ],
          gap: 1,
        }),
      );
    } else if (v === "dns") {
      body.push(
        ...callout({
          width: w,
          title: "没查到 GitHub 的地址",
          tone: "red",
          lines: ["先看看别的网站能不能开（比如 baidu.com），能开就开代理，再按 r。"],
          gap: 1,
        }),
      );
    } else if (v === "timeout" || v === "tcp") {
      body.push(
        ...callout({
          width: w,
          title: "连 GitHub 超时了",
          tone: "red",
          lines: ["网络抖动、代理没生效都会这样。等半分钟按 r，或者按回车改用令牌。"],
          gap: 1,
        }),
      );
    }
    if (c.proxy && c.proxy.envValue) {
      if (v !== "ok") body.push("  " + paint("注：你设了代理，但这次查的是直连。gh 会走代理，可以直接按回车。", "faint"));
    } else if (c.proxy && c.proxy.openPorts && c.proxy.openPorts.length) {
      if (state.proxyUsed) {
        body.push("  " + paint("这次登录已设代理：" + state.proxyUsed + "（只影响这个窗口）。", "green"));
      } else if (v !== "ok") {
        body.push("  " + paint("本机 " + c.proxy.openPorts.join("/") + " 端口像是代理。按 p 让这次登录走它（只影响这个窗口）。", "sky"));
      }
    }
  }
  body.push("");
  const canProxy = Boolean(done && c && c.proxy && !c.proxy.envValue && c.proxy.openPorts && c.proxy.openPorts.length);
  const checkKeys = [["⏎", "继续"]];
  if (canProxy) checkKeys.push(["p", "走本机代理"]);
  checkKeys.push(["r", "重新检查"], ["?", "名词解释"], ["q", "退出"]);
  const footer = done ? [keyRow(checkKeys, w)] : [keyRow([["…", "正在检查"], ["?", "名词解释"]], w)];
  return { title: "体检", step: stepText(0), body, footer };
}

export function install(state, w, compact) {
  const body = [""];
  body.push("  没找到 " + paint("gh", "sky", "bold") + "。它是 GitHub 官方的小工具，装上它，后面能省很多事。");
  body.push("");
  body.push(
    ...callout({
      width: w,
      title: "三条路，挑一条",
      tone: "amber",
      lines: [
        paint("i", "amber", "bold") + "  我用 winget 装（联网下载，装之前再问你一次）",
        paint("o", "amber", "bold") + "  打开官网，我自己下（双击安装包，一路下一步）",
        paint("q", "amber", "bold") + "  先不装，退出",
      ],
      gap: 1,
    }),
  );
  body.push("");
  body.push("  装好回来按 " + paint("r", "sky") + " 再看一次。窗口不用重开。");
  if (!compact) {
    body.push("");
    body.push("  " + paint("官网：https://cli.github.com（国内可能要多刷几次）", "faint"));
  }
  body.push("");
  return {
    title: "少一样东西",
    step: stepText(0),
    body,
    footer: [keyRow([["i", "winget 装"], ["o", "官网下载"], ["r", "重新检查"], ["Esc", "返回"], ["q", "退出"]], w)],
  };
}

export function already(state, w) {
  const ex = state.checks.existing || {};
  const body = [""];
  body.push("  这台电脑登录过 GitHub。要用现成的，还是换个账号？");
  body.push("");
  body.push(kv("账号", paint("@" + (ex.login || "?"), "green", "bold"), w));
  if (ex.store) body.push(kv("凭证位置", ex.store, w));
  if (ex.scopes) body.push(kv("令牌权限", ex.scopes, w));
  body.push("");
  body.push(...menu({ items: state.alreadyItems, cursor: state.cursor, width: w }));
  body.push("");
  return {
    title: "已经登录过了",
    step: stepText(1),
    body,
    footer: [keyRow([["↑↓", "选择"], ["⏎", "确认"], ["Esc", "返回"], ["q", "退出"]], w)],
  };
}

export function account(state, w) {
  const body = [""];
  body.push("  先问一句：你有 GitHub 账号吗？");
  body.push("");
  body.push(...menu({ items: state.accountItems, cursor: state.cursor, width: w }));
  body.push("");
  body.push("  " + paint("拿不准就选第 3 个，我帮你判断。", "faint"));
  body.push("");
  return {
    title: "账号",
    step: stepText(1),
    body,
    footer: [keyRow([["↑↓", "选择"], ["⏎", "确认"], ["Esc", "返回"], ["?", "名词解释"], ["q", "退出"]], w)],
  };
}

export function register(state, w, compact) {
  const body = [""];
  body.push("  注册大概三分钟。填错了也没事，用户名以后能改。");
  body.push("");
  body.push(...numbered(REGISTER_STEPS, w));
  body.push("");
  if (!compact) {
    body.push(
      ...callout({
        width: w,
        title: "小提醒",
        tone: "violet",
        lines: [
          "· 用户名会出现在你的主页地址里，别用手机号或真名。",
          "· 密码至少 8 位，别和别的网站用同一个。",
          "· 页面上的词：Sign up 注册，Email 邮箱，Password 密码，Username 用户名。",
        ],
        gap: 1,
      }),
    );
    body.push("");
  }
  return {
    title: "先注册一个账号",
    step: stepText(1),
    body,
    footer: [keyRow([["o", "打开注册页"], ["⏎", "我注册好了，继续"], ["Esc", "返回"]], w)],
  };
}

export function method(state, w) {
  const body = [""];
  body.push("  两种登录方式，选一种。拿不准就按回车。");
  body.push("");
  body.push(...menu({ items: state.methodItems, cursor: state.cursor, width: w }));
  body.push("");
  body.push("  " + paint("两种都不用把密码交给我。", "faint"));
  body.push("");
  return {
    title: "怎么登录",
    step: stepText(2),
    body,
    footer: [keyRow([["↑↓", "选择"], ["⏎", "确认"], ["?", "名词解释"], ["Esc", "返回"]], w)],
  };
}

export function protocol(state, w) {
  const body = [""];
  body.push("  最后一个选择：以后代码怎么送到 GitHub。");
  body.push("");
  body.push(...menu({ items: state.protocolItems, cursor: state.cursor, width: w }));
  body.push("");
  body.push("  " + paint("选错了也没关系，一条命令就能改。", "faint"));
  body.push("");
  return {
    title: "用哪种方式",
    step: stepText(2),
    body,
    footer: [keyRow([["↑↓", "选择"], ["⏎", "确认"], ["?", "名词解释"], ["Esc", "返回"]], w)],
  };
}

export function tokenInput(state, w) {
  const body = [""];
  body.push("  把令牌粘进来。它只换成本机的登录凭证，不会发到别处。");
  body.push("");
  body.push(...numbered([
    "打开 github.com/settings/tokens（按 o 帮你开）",
    "点 Generate new token → Generate new token (classic)",
    "勾上 repo、read:org、gist，点最下面的 Generate token",
    "复制那串 ghp_ 开头的。只显示一次，别关页面",
  ], w));
  body.push("");
  const value = state.tokenValue || "";
  const masked = value.length ? value.slice(0, 4) + "•".repeat(Math.max(0, Math.min(value.length - 8, 24))) + value.slice(-4) : "";
  const line = "  " + paint("令牌", "sky") + "  " + (masked || paint("（还没输入）", "faint"));
  const caretOn = (state.tick || 0) % 10 < 5;
  body.push(...callout({ width: w, tone: "sky", lines: [line + (state.focusInput && caretOn ? paint("▏", "sky") : "")], gap: 1 }));
  body.push("");
  body.push("  " + paint("Ctrl+V 粘贴，回车确认。带了个换行也没关系。", "faint"));
  body.push("");
  return {
    title: "粘贴令牌",
    step: stepText(2),
    body,
    footer: [keyRow([["⏎", "确认登录"], ["o", "打开令牌页"], ["Esc", "返回"]], w)],
  };
}

function logBox(lines, w, max = 5, title = "gh 的原话") {
  const tail = lines.slice(-max);
  const cleaned = tail.length ? tail : ["（gh 还没说话）"];
  return callout({
    width: w,
    title,
    tone: "muted",
    lines: cleaned.map((l) => truncW(l, w - 6)),
  });
}

export function run(state, w, compact) {
  const r = state.run;
  const body = [""];
  const elapsed = Math.max(0, Math.round((Date.now() - (r.startedAt || Date.now())) / 1000));

  if (r.phase === "starting") {
    body.push("  " + paint(spinner(state.tick || 0), "sky") + "  在叫 gh 去联系 GitHub…（" + elapsed + " 秒）");
    body.push("");
    body.push(...logBox(r.logs, w, compact ? 3 : 5));
    body.push("");
    if (r.slow) {
      body.push("  " + paint("有点慢。国内直连常这样，也可能是代理没生效。", "amber"));
      body.push("  " + paint("再等等也行。不想等就按 Esc，换条不靠浏览器的路。", "faint"));
    }
    body.push("");
    return {
      title: "登录中",
      step: stepText(2),
      body,
      footer: [keyRow([["…", "联系 GitHub"], ["m", "改手动"], ["Esc", "取消"]], w)],
    };
  }

  if (r.phase === "code") {
    body.push("  gh 把设备码拿回来了。" + paint("15 分钟内有效，只能用一次。", "muted"));
    body.push("");
    body.push(...codeBoard(r.code, w));
    body.push("");
    body.push(heading("网页上就这 5 步", w));
    body.push(...numbered(BROWSER_PAGE_STEPS, w));
    body.push("");
    body.push("  " + paint("按回车，浏览器会打开授权页。没打开就复制下面这行。", "muted"));
    body.push("  " + paint("https://github.com/login/device", "sky"));
    body.push("");
    return {
      title: "该你了",
      step: stepText(2),
      body,
      footer: [keyRow([["⏎", "打开浏览器，开始授权"], ["c", "复制设备码"], ["Esc", "取消"]], w)],
    };
  }

  if (r.phase === "waiting") {
    body.push("  " + paint(spinner(state.tick || 0), "sky") + "  在等你网页上点授权…（" + elapsed + " 秒）");
    body.push("");
    if (r.code) {
      body.push("  设备码  " + paintBg("  " + [...r.code].join(" ") + "  ", PALETTE.amber, PALETTE.ink) + "   按 c 再复制一次");
      body.push("");
    }
    body.push(...callout({
      width: w,
      title: "浏览器那边应该是这样",
      tone: "violet",
      lines: [
        "1. 输入设备码 → Continue",
        "2. 看到 Authorize GitHub CLI → 点绿色按钮",
        "3. 出现 Congratulations，回这里，我自动往下走",
      ],
      gap: 1,
    }));
    body.push("");
    if (elapsed >= 300) {
      body.push("  " + paint("已经五分钟了。设备码可能过期，按 Esc 重来一次更快。", "amber"));
      body.push("");
    }
    body.push("  " + paint("浏览器关了、或者卡住了，按 Esc，换条路。", "faint"));
    body.push("");
    return {
      title: "等你授权",
      step: stepText(2),
      body,
      footer: [keyRow([["…", "等待网页授权"], ["c", "复制设备码"], ["Esc", "取消，换方式"]], w)],
    };
  }

  if (r.phase === "error") {
    const key = r.error && r.error.kind ? r.error.kind : "unknown";
    const info = ERRORS[key] || ERRORS.unknown;
    body.push("  " + paint("没成功。", "amber", "bold") + paint("这不是你的错。下面说清楚发生了什么。", "muted"));
    body.push("");
    body.push(heading(info.title, w, "amber"));
    for (const line of wrapW(info.why, w - 4)) body.push("  " + line);
    body.push("");
    const rawLines = String((r.error && r.error.raw) || "")
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);
    const exitCode = r.error && r.error.code != null ? r.error.code : "?";
    const detail = rawLines.length ? rawLines : ["（gh 退出码 " + exitCode + "，没留下别的说明）"];
    body.push(...logBox(detail, w, compact ? 3 : 5, "gh 最后说的话"));
    body.push("");
    body.push(heading("你可以这样做", w, "green"));
    body.push(...numbered(info.todo, w));
    if (state.errorLogPath) {
      body.push("");
      body.push("  " + paint("完整输出也存了一份：" + state.errorLogPath, "faint"));
    }
    const proxyPorts =
      state.checks && state.checks.proxy && !state.proxyUsed && state.checks.proxy.openPorts ? state.checks.proxy.openPorts : [];
    if (proxyPorts.length) {
      body.push("");
      body.push("  " + paint("本机 " + proxyPorts.join("/") + " 端口像是代理，按 p 让这次重试走它。", "sky"));
    }
    body.push("");
    const errKeys = [["⏎", "再试一次"]];
    if (proxyPorts.length) errKeys.push(["p", "走本机代理"]);
    errKeys.push(["m", "换手动模式"], ["t", "改用令牌"], ["Esc", "返回"]);
    return {
      title: "出了点问题",
      step: stepText(2),
      body,
      footer: [keyRow(errKeys, w)],
    };
  }

  if (r.phase === "manual") {
    body.push("  接下来会离开这个界面一会儿，把终端交给 gh 自己。");
    body.push("");
    body.push(...numbered([
      "它会显示一串 one-time code，抄下来",
      "按回车，它会打开浏览器",
      "在网页里输入那 8 个字符 → Continue → Authorize",
      "回来我会自动查结果，成功就告诉你",
    ], w));
    body.push("");
    body.push("  " + paint("gh 说的是英文，但你只需要按回车、看数字。", "faint"));
    body.push("");
    return {
      title: "换个姿势",
      step: stepText(2),
      body,
      footer: [keyRow([["⏎", "开始"], ["Esc", "算了，用令牌"]], w)],
    };
  }

  body.push("");
  return { title: "登录中", step: stepText(2), body, footer: [] };
}

export function done(state, w, compact) {
  const info = state.user || {};
  const body = [""];
  body.push(centerW(paint("✓ 登录成功", "green", "bold"), w));
  body.push(centerW(paint("以后这台电脑就认识你了", "faint"), w));
  body.push("");
  body.push(kv("账号", paint("@" + (info.login || state.login || "?"), "green", "bold"), w));
  body.push(kv("方式", state.protocol === "ssh" ? "SSH" : "HTTPS", w));
  body.push(kv("凭证", "在系统的凭证库里，gh 自己管", w));
  body.push("");
  body.push(heading("接下来最常用的三件事", w, "violet"));
  for (const [label, cmd] of NEXT_STEPS) {
    body.push("  " + paint("·", "faint") + " " + paint(label, "muted"));
    body.push("    " + paint(truncW(cmd, w - 6), "sky"));
  }
  if (state.proxyUsed) {
    body.push("");
    body.push("  " + paint("git 也要走同一个代理：git config --global http.proxy " + state.proxyUsed, "faint"));
  }
  if (!compact) {
    body.push("");
    body.push(...callout({
      width: w,
      title: "第一次推代码之前",
      tone: "amber",
      lines: [
        "git 得知道这条提交是谁写的。按 g，我照你 GitHub 的资料填。",
        "填完，提交记录里显示的是你的名字，不是一串看不懂的 ID。",
      ],
      gap: 1,
    }));
  }
  body.push("");
  return {
    title: "完成",
    step: stepText(3),
    body,
    footer: [keyRow([["g", "帮我设提交署名"], ["c", "复制命令小抄"], ["o", "打开我的主页"], ["q", "退出"]], w)],
  };
}

export function glossary(state, w, compact) {
  const body = [""];
  const start = state.glossaryScroll || 0;
  const perPage = compact ? 2 : 3;
  const slice = GLOSSARY.slice(start, start + perPage);
  for (const entry of slice) {
    body.push("  " + paint(entry.term, "sky", "bold"));
    for (const line of wrapW(entry.plain, w - 6)) body.push("    " + line);
    for (const line of wrapW(entry.more, w - 6)) body.push("    " + paint(line, "faint"));
    body.push("");
  }
  body.push("  " + paint("第 " + (start + 1) + "-" + Math.min(GLOSSARY.length, start + perPage) + " 条 / 共 " + GLOSSARY.length + " 条", "faint"));
  body.push("");
  return {
    title: "名词解释",
    step: "",
    body,
    footer: [keyRow([["↑↓", "翻页"], ["Esc", "返回"]], w)],
  };
}

export function choose(note, w) {
  const body = [""];
  body.push(...(Array.isArray(note) ? note : [note]));
  body.push("");
  return body;
}

export { CHEATSHEET };