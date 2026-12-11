// 界面组件：卡片边框、渐变 banner、菜单、提示框、设备码大牌。
import { strWidth, padEndW, centerW, wrapW, truncW, stripAnsi } from "./width.mjs";
import { paint, paintBg, hgrad, PALETTE } from "./theme.mjs";

export const SPIN = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"];

export function spinner(tick) {
  return SPIN[Math.abs(tick) % SPIN.length];
}

export function keycap(key, label) {
  return paint(" " + key + " ", "bg:slate", "text") + paint(" " + label, "muted");
}

export function keyRow(pairs, width) {
  return truncW(pairs.map(([k, l]) => keycap(k, l)).join("   "), width);
}

export function stepLine(labels, current) {
  return truncW(
    labels
      .map((label, i) => (i === current ? paint(label, "sky", "bold") : i < current ? paint(label, "muted") : paint(label, "faint")))
      .join(paint("  ›  ", "faint")),
    999,
  );
}

const BANNER = [
  " ██████╗ ██╗████████╗██╗  ██╗██╗   ██╗██████╗ ",
  "██╔════╝ ██║╚══██╔══╝██║  ██║██║   ██║██╔══██╗",
  "██║  ███╗██║   ██║   ███████║██║   ██║██████╔╝",
  "██║   ██║██║   ██║   ██╔══██║██║   ██║██╔══██╗",
  "╚██████╔╝██║   ██║   ██║  ██║╚██████╔╝██████╔╝",
  " ╚═════╝ ╚═╝   ╚═╝   ╚═╝  ╚═╝ ╚═════╝ ╚═════╝ ",
];

export function bannerLines(width) {
  const artW = Math.max(...BANNER.map((l) => strWidth(l)));
  if (width < artW + 2) {
    return [centerW(hgrad("GitHub 登录向导", "#c4b5fd", "#7dd3fc"), width)];
  }
  return BANNER.map((line) => centerW(hgrad(padEndW(line, artW), "#c4b5fd", "#67e8f9"), width));
}

function headLine(width, title, step, tone = "sky") {
  const tW = strWidth(title);
  const sW = strWidth(step);
  if (step && width - tW - sW - 8 >= 4) {
    const d = width - tW - sW - 8;
    return (
      paint("╭─ ", "muted") +
      paint(title, tone, "bold") +
      paint(" " + "─".repeat(d) + " ", "muted") +
      paint(step, "faint") +
      paint(" ─╮", "muted")
    );
  }
  const d = Math.max(0, width - tW - 6);
  return paint("╭─ ", "muted") + paint(title, tone, "bold") + paint(" " + "─".repeat(d) + " ╮", "muted");
}

function row(content, inner) {
  return paint("│", "muted") + " " + padEndW(content, inner) + " " + paint("│", "muted");
}

export function frame({ width, title, step = "", body = [], footer = [], tone = "sky" }) {
  const inner = width - 4;
  const out = [headLine(width, title, step, tone)];
  for (const line of body) out.push(row(truncW(line, inner), inner));
  if (footer.length) {
    out.push(paint("├" + "─".repeat(width - 2) + "┤", "muted"));
    for (const line of footer) out.push(row(truncW(line, inner), inner));
  }
  out.push(paint("╰" + "─".repeat(width - 2) + "╯", "muted"));
  return out;
}

// 卡片内部的“小提示框”。lines 会自动折行。
export function callout({ width, title = "", tone = "sky", lines = [], gap = 0 }) {
  const inner = width - 4;
  const out = [];
  const tW = strWidth(title);
  if (title) {
    const d = Math.max(0, width - tW - 6);
    out.push(paint("╭─ " + title + " " + "─".repeat(d) + " ╮", tone));
  } else {
    out.push(paint("╭" + "─".repeat(width - 2) + "╮", tone));
  }
  const flat = [];
  for (const line of lines) {
    if (strWidth(line) > inner) for (const piece of wrapW(line, inner)) flat.push(piece);
    else flat.push(line);
  }
  if (gap) flat.unshift("");
  if (gap) flat.push("");
  for (const line of flat) {
    out.push(paint("│", tone) + " " + padEndW(line, inner) + " " + paint("│", tone));
  }
  out.push(paint("╰" + "─".repeat(width - 2) + "╯", tone));
  return out;
}

export function menu({ items, cursor, width, numbered = true }) {
  const out = [];
  items.forEach((item, i) => {
    const active = i === cursor;
    const num = numbered ? (active ? paint(" " + (i + 1) + ". ", "bg:sky", "ink") : paint(" " + (i + 1) + ". ", "faint")) : " ";
    const mark = active ? paint("▸", "sky", "bold") : " ";
    const title = active ? paint(item.title, "sky", "bold") : paint(item.title, "text");
    const badge = item.badge ? "  " + paint(" " + item.badge + " ", "bg:green", "ink") : "";
    const suffix = item.suffix ? "  " + paint(item.suffix, "faint") : "";
    out.push(" " + mark + " " + num + title + badge + suffix);
    if (item.desc) {
      for (const line of wrapW(item.desc, Math.max(10, width - 8))) out.push("      " + paint(line, active ? "muted" : "faint"));
    }
  });
  return out;
}

export function bullet(char, text, tone = "muted") {
  return "  " + paint(char, tone) + " " + text;
}

export function heading(text, width, tone = "violet") {
  const t = "▍ " + paint(text, tone, "bold");
  const rest = width - strWidth(text) - 3;
  if (rest < 3) return t;
  return t + paint(" " + "·".repeat(rest), "faint");
}

// 设备码大牌：一眼能看清，能照着敲。
export function codeBoard(code, width) {
  const inner = width - 4;
  const shown = [...code].join(" ");
  const out = [];
  out.push(paint("┏" + "━".repeat(width - 2) + "┓", "amber"));
  const line = (text) => paint("┃", "amber") + " " + padEndW(text, inner) + " " + paint("┃", "amber");
  out.push(line(centerW(paint("网页上要你输入的 8 个字符", "amber"), inner)));
  out.push(line(""));
  out.push(line(centerW(paintBg("  " + shown + "  ", PALETTE.amber, PALETTE.ink), inner)));
  out.push(line(""));
  out.push(line(centerW(paint("不分大小写 · 已尝试复制到剪贴板", "muted"), inner)));
  out.push(paint("┗" + "━".repeat(width - 2) + "┛", "amber"));
  return out;
}

export function kv(label, value, width) {
  const l = paint(padEndW(label, 8), "faint");
  const room = width - 12;
  return "  " + l + "  " + truncW(value, Math.max(6, room));
}

export function blank() {
  return "";
}

export function bullets(lines, tone = "muted") {
  return lines.map((l) => "  " + paint("·", tone) + " " + l);
}

export { paint, paintBg, PALETTE, hgrad, strWidth, padEndW, centerW, wrapW, truncW, stripAnsi };