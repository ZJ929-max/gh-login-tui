// 配色与 ANSI。所有颜色名集中在 PALETTE，改这里就能整体换肤。

const RESET = "\x1b[0m";

export const PALETTE = {
  sky: "#7dd3fc",
  violet: "#a78bfa",
  pink: "#f9a8d4",
  green: "#86efac",
  amber: "#fcd34d",
  red: "#fca5a5",
  muted: "#94a3b8",
  faint: "#64748b",
  text: "#e6edf3",
  slate: "#334155",
  ink: "#0b1220",
  white: "#ffffff",
};

let colorOn = true;
let truecolor = false;

export function initTheme(opts = {}) {
  const env = (typeof process !== "undefined" && process.env) || {};
  colorOn = opts.color !== false && env.NO_COLOR == null && env.TERM !== "dumb";
  const probe = [env.COLORTERM, env.TERM, env.TERM_PROGRAM, env.KONSOLE_VERSION ? "konsole" : ""].join(" ");
  truecolor =
    /truecolor|24bit|direct/i.test(probe) ||
    env.WT_SESSION != null ||
    env.TERM_PROGRAM === "vscode" ||
    env.TERM_PROGRAM === "WezTerm";
  return { colorOn, truecolor };
}

export function themeState() {
  return { colorOn, truecolor };
}

function hexToRgb(hex) {
  const h = String(hex).replace("#", "");
  const full = h.length === 3 ? h.replace(/./g, (c) => c + c) : h;
  const n = parseInt(full, 16);
  if (!Number.isFinite(n)) return [255, 255, 255];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbToHex(r, g, b) {
  const c = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0");
  return "#" + c(r) + c(g) + c(b);
}

function nearest256(hex) {
  const [r, g, b] = hexToRgb(hex);
  const gray = Math.round(((r + g + b) / 3 / 255) * 23) + 232;
  const cube = [Math.round(r / 51), Math.round(g / 51), Math.round(b / 51)];
  const idx = 16 + 36 * cube[0] + 6 * cube[1] + cube[2];
  const spread = Math.max(r, g, b) - Math.min(r, g, b);
  return spread < 12 ? gray : idx;
}

export function fgCode(hex) {
  if (!colorOn) return "";
  if (truecolor) {
    const [r, g, b] = hexToRgb(hex);
    return "38;2;" + r + ";" + g + ";" + b;
  }
  return "38;5;" + nearest256(hex);
}

export function bgCode(hex) {
  if (!colorOn) return "";
  if (truecolor) {
    const [r, g, b] = hexToRgb(hex);
    return "48;2;" + r + ";" + g + ";" + b;
  }
  return "48;5;" + nearest256(hex);
}

const ATTRS = {
  bold: "1",
  dim: "2",
  italic: "3",
  underline: "4",
  reverse: "7",
};

export function paint(text, ...specs) {
  const str = String(text);
  if (!colorOn || str === "") return str;
  const codes = [];
  for (const spec of specs) {
    if (!spec) continue;
    if (ATTRS[spec]) codes.push(ATTRS[spec]);
    else if (spec.startsWith("bg:")) codes.push(bgCode(PALETTE[spec.slice(3)] || spec.slice(3)));
    else codes.push(fgCode(PALETTE[spec] || spec));
  }
  if (!codes.length) return str;
  return "\x1b[" + codes.filter(Boolean).join(";") + "m" + str + RESET;
}

// 横向渐变：标题 banner 用。逐字上色，中文/方块字符宽度不影响布局。
export function hgrad(text, from, to, attrs = ["bold"]) {
  const str = String(text);
  if (!colorOn) return str;
  const a = hexToRgb(from);
  const b = hexToRgb(to);
  const chars = [...str];
  const span = Math.max(1, chars.length - 1);
  const attrCodes = attrs.map((x) => ATTRS[x]).filter(Boolean).join(";");
  let out = "";
  for (let i = 0; i < chars.length; i += 1) {
    const t = i / span;
    const hex = rgbToHex(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t);
    out += "\x1b[" + [fgCode(hex), attrCodes].filter(Boolean).join(";") + "m" + chars[i];
  }
  return out + RESET;
}

export function paintBg(text, bgHex, fgHex = PALETTE.ink) {
  const str = String(text);
  if (!colorOn) return str;
  return "\x1b[" + bgCode(bgHex) + ";" + fgCode(fgHex) + ";1m" + str + RESET;
}

export function dimIf(flag, text) {
  return flag ? paint(text, "dim") : text;
}
