// 字符串宽度：中文/emoji 占 2 列，ANSI 转义占 0 列。
// 整个界面的对齐全靠这里，别用 .length 量中文。

const ANSI_RE = /\x1b\[[0-9;?]*[ -/]*[@-~]/g;

export function stripAnsi(s) {
  return String(s).replace(ANSI_RE, "");
}

const WIDE_RANGES = [
  [0x1100, 0x115f],
  [0x2e80, 0x303e],
  [0x3041, 0x33ff],
  [0x3400, 0x4dbf],
  [0x4e00, 0x9fff],
  [0xa000, 0xa4cf],
  [0xa960, 0xa97f],
  [0xac00, 0xd7a3],
  [0xf900, 0xfaff],
  [0xfe10, 0xfe19],
  [0xfe30, 0xfe6f],
  [0xff00, 0xff60],
  [0xffe0, 0xffe6],
  [0x1f300, 0x1f64f],
  [0x1f680, 0x1f6ff],
  [0x1f900, 0x1f9ff],
  [0x20000, 0x3fffd],
];

const ZERO_RANGES = [
  [0x0300, 0x036f],
  [0x200b, 0x200f],
  [0x20d0, 0x20f0],
  [0xfe00, 0xfe0f],
];

export function cpWidth(cp) {
  if (!Number.isFinite(cp) || cp === 0) return 0;
  if (cp < 32 || (cp >= 0x7f && cp < 0xa0)) return 0;
  for (const [a, b] of ZERO_RANGES) if (cp >= a && cp <= b) return 0;
  for (const [a, b] of WIDE_RANGES) if (cp >= a && cp <= b) return 2;
  return 1;
}

export function strWidth(s) {
  let w = 0;
  for (const ch of stripAnsi(s)) w += cpWidth(ch.codePointAt(0));
  return w;
}

export function padEndW(s, width, fill = " ") {
  const pad = width - strWidth(s);
  return pad > 0 ? s + fill.repeat(pad) : s;
}

export function padStartW(s, width, fill = " ") {
  const pad = width - strWidth(s);
  return pad > 0 ? fill.repeat(pad) + s : s;
}

export function centerW(s, width) {
  const pad = width - strWidth(s);
  if (pad <= 0) return s;
  const left = Math.floor(pad / 2);
  return " ".repeat(left) + s + " ".repeat(pad - left);
}

export function truncW(s, width, tail = "…") {
  if (strWidth(s) <= width) return s;
  const tailW = strWidth(tail);
  let out = "";
  let w = 0;
  for (const ch of stripAnsi(s)) {
    const cw = cpWidth(ch.codePointAt(0));
    if (w + cw > width - tailW) break;
    out += ch;
    w += cw;
  }
  return out + tail;
}

// 中文不能在“行首”出现的标点：换行时把上一行最后一个字带下来。
const NO_LINE_START = new Set([
  "，", "。", "、", "；", "：", "！", "？", "）", "】", "》", "」", "』",
  "”", "’", "…", "·", "％", ",", ".", ";", ":", "!", "?", ")", "]", "}", "%",
]);

const WORD_CHAR = /[A-Za-z0-9._:/@%+#~=-]/;

// 中文按字断行；英文单词（github.com 这种）尽量整个挪到下一行，别从中间劈开。
export function wrapW(text, width) {
  const out = [];
  const limit = Math.max(2, width);
  for (const para of String(text).split("\n")) {
    if (para === "") {
      out.push("");
      continue;
    }
    let line = "";
    let lineW = 0;
    for (const ch of para) {
      const cw = cpWidth(ch.codePointAt(0));
      if (lineW + cw > limit && lineW > 0) {
        const chars = [...line];
        if (NO_LINE_START.has(ch) && chars.length > 1) {
          const last = chars.pop();
          out.push(chars.join(""));
          line = last + ch;
          lineW = strWidth(line);
          continue;
        }
        if (WORD_CHAR.test(ch) && WORD_CHAR.test(chars[chars.length - 1])) {
          let k = chars.length;
          while (k > 0 && WORD_CHAR.test(chars[k - 1])) k -= 1;
          const word = chars.slice(k).join("") + ch;
          if (k > 0 && strWidth(word) <= limit) {
            out.push(chars.slice(0, k).join("").replace(/\s+$/, ""));
            line = word;
            lineW = strWidth(word);
            continue;
          }
        }
        out.push(line);
        line = ch;
        lineW = cw;
        continue;
      }
      line += ch;
      lineW += cw;
    }
    if (line !== "") out.push(line);
  }
  return out;
}
export function indentW(text, n, ch = " ") {
  const pad = ch.repeat(n);
  return String(text)
    .split("\n")
    .map((line) => (line === "" ? line : pad + line))
    .join("\n");
}