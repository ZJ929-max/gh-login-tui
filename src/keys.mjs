// 键盘解析：方向键、Ctrl 组合、括号粘贴（bracketed paste）。
// 粘贴很关键：令牌里可能带 ? 或 q，不能当成快捷键。

const CSI_MAP = {
  A: "up",
  B: "down",
  C: "right",
  D: "left",
  H: "home",
  F: "end",
  Z: "backtab",
};

const TILDE_MAP = {
  "1": "home",
  "7": "home",
  "4": "end",
  "8": "end",
  "3": "delete",
  "5": "pgup",
  "6": "pgdn",
  "2": "insert",
};

export function createKeyParser(onKey) {
  let buf = "";
  let pasting = false;
  let pasteBuf = "";
  let escTimer = null;

  const emit = (key) => {
    if (!key) return;
    onKey(key);
  };

  const clearEsc = () => {
    if (escTimer) {
      clearTimeout(escTimer);
      escTimer = null;
    }
  };

  const parse = () => {
    clearEsc();
    let i = 0;
    while (i < buf.length) {
      if (pasting) {
        const end = buf.indexOf("\x1b[201~", i);
        if (end === -1) {
          pasteBuf += buf.slice(i);
          i = buf.length;
          break;
        }
        pasteBuf += buf.slice(i, end);
        emit({ type: "paste", text: pasteBuf });
        pasteBuf = "";
        pasting = false;
        i = end + 6;
        continue;
      }
      const ch = buf[i];
      if (ch === "\x1b") {
        const rest = buf.slice(i);
        if (rest.startsWith("\x1b[200~")) {
          pasting = true;
          i += 6;
          continue;
        }
        const csi = /^\x1b\[(\d*)([A-Za-z~])/.exec(rest);
        if (csi) {
          const num = csi[1];
          const final = csi[2];
          if (final === "~") emit(TILDE_MAP[num] || "");
          else emit(CSI_MAP[final] || "");
          i += csi[0].length;
          continue;
        }
        const ss3 = /^\x1bO([A-Za-z])/.exec(rest);
        if (ss3) {
          emit(CSI_MAP[ss3[1]] || "");
          i += 3;
          continue;
        }
        if (rest.length === 1) {
          escTimer = setTimeout(() => {
            escTimer = null;
            if (buf === "\x1b") {
              buf = "";
              emit("esc");
            }
          }, 40);
          break;
        }
        i += 1;
        continue;
      }
      if (ch === "\r" || ch === "\n") {
        emit("enter");
        i += 1;
        continue;
      }
      if (ch === "\t") {
        emit("tab");
        i += 1;
        continue;
      }
      if (ch === "\x7f" || ch === "\b") {
        emit("backspace");
        i += 1;
        continue;
      }
      if (ch === "\x03") {
        emit("ctrl:c");
        i += 1;
        continue;
      }
      if (ch === "\x0c") {
        emit("ctrl:l");
        i += 1;
        continue;
      }
      if (ch === "\x16") {
        emit("ctrl:v");
        i += 1;
        continue;
      }
      if (ch === "\x11") {
        emit("ctrl:q");
        i += 1;
        continue;
      }
      if (ch === " ") {
        emit("space");
        i += 1;
        continue;
      }
      const cp = buf.codePointAt(i);
      const chr = String.fromCodePoint(cp);
      emit(chr);
      i += chr.length;
    }
    buf = buf.slice(i);
  };

  return {
    feed(chunk) {
      buf += chunk;
      parse();
    },
    reset() {
      buf = "";
      pasteBuf = "";
      pasting = false;
      clearEsc();
    },
  };
}

export function beginBracketedPaste() {
  return "\x1b[?2004h";
}

export function endBracketedPaste() {
  return "\x1b[?2004l";
}
