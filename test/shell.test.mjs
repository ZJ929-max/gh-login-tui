import test from "node:test";
import assert from "node:assert/strict";
import { App } from "../src/app.mjs";
import { demoDeps } from "../src/demo.mjs";
import { createKeyParser } from "../src/keys.mjs";
import { initTheme } from "../src/theme.mjs";
import { strWidth } from "../src/width.mjs";

initTheme({ color: false });

function fakeOut() {
  const chunks = [];
  return {
    write(s) {
      chunks.push(String(s));
      return true;
    },
    get text() {
      return chunks.join("");
    },
  };
}

test("进入备用屏、每帧落到 out、退出恢复原样", async () => {
  const out = fakeOut();
  const app = new App({ out, size: { cols: 92, rows: 40 }, deps: demoDeps({ instant: true }) });
  app.start();
  assert.ok(out.text.includes("\x1b[?1049h"), "要进备用屏");
  assert.ok(out.text.includes("\x1b[?2004h"), "要开粘贴模式");
  assert.ok(out.text.includes("\x1b[?25l"), "要藏光标");
  assert.ok(app.lastFrame.includes("GitHub 登录向导"));
  assert.ok(out.text.includes(app.lastFrame.split("\n")[0]));

  await app.handleKey("q");
  assert.ok(out.text.includes("\x1b[?1049l"), "要回原屏幕");
  assert.ok(out.text.includes("\x1b[?2004l"));
  assert.ok(out.text.includes("\x1b[?25h"), "要还光标");
  assert.match(out.text, /下次见/);
  assert.equal(app.state.quitting, true);
  assert.equal(app.timer, null);
});

test("改窗口大小后重新排版，不超宽", async () => {
  const out = fakeOut();
  const app = new App({ out, size: { cols: 92, rows: 40 }, deps: demoDeps({ instant: true }) });
  app.start();
  for (const cols of [60, 72, 100]) {
    app.resize({ cols, rows: 38 });
    const widths = app.lastFrame.split("\n").filter((l) => l.trim()).map((l) => strWidth(l));
    assert.equal(new Set(widths).size, 1, "cols=" + cols + " 宽度不一致：" + [...new Set(widths)].join("/"));
    assert.ok(Math.max(...widths) <= cols);
  }
  await app.quit();
});

test("键盘从解析器一路走到状态机", async () => {
  const out = fakeOut();
  const app = new App({ out, size: { cols: 92, rows: 40 }, deps: demoDeps({ instant: true }) });
  app.start();
  const parser = createKeyParser((key) => {
    pending.push(app.handleKey(key));
  });
  const pending = [];
  parser.feed("\r");
  await Promise.all(pending);
  assert.equal(app.state.screen, "checks");
  await app.quit();
});
