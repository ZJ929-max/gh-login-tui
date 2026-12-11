// 渲染基准：compose 耗时 + 整帧字节数（重绘）与差分字节数（只写变了的行）。
// 用法：node scripts/bench.mjs [帧数]
import { App } from "../src/app.mjs";
import { demoDeps } from "../src/demo.mjs";
import { initTheme } from "../src/theme.mjs";

initTheme({ color: true });
const N = Number(process.argv[2]) || 600;
const deps = demoDeps({ instant: true });
const checks = await deps.collectChecks({ onUpdate: () => {} });
checks.done = false;

const app = new App({ quiet: true, size: { cols: 100, rows: 38 }, deps });
app.state.checks = checks;
app.state.screen = "checks";
app.state.checking = true;

const bytesOf = (lines) => lines.reduce((n, line) => n + line.length + 1, 0);

for (let i = 0; i < 40; i += 1) {
  app.state.tick = i;
  app.compose();
}

let bytes = 0;
const started = process.hrtime.bigint();
for (let i = 0; i < N; i += 1) {
  app.state.tick = i;
  bytes += bytesOf(app.compose());
}
const ms = Number(process.hrtime.bigint() - started) / 1e6;

const out = { text: "", write(s) { this.text += s; return true; } };
const live = new App({ out, size: { cols: 100, rows: 38 }, deps });
live.state.checks = checks;
live.state.screen = "checks";
live.state.checking = true;
live.entered = true;
live.draw();
out.text = "";
live.state.tick = 1;
live.draw();
const diffBytes = out.text.length;

out.text = "";
live.state.tick = 2;
live.draw();
const diffBytesKeep = out.text.length;

const menu = new App({ out, size: { cols: 100, rows: 38 }, deps });
menu.state.screen = "method";
menu.entered = true;
menu.draw();
out.text = "";
menu.state.cursor = 1;
menu.draw();
const menuMoveBytes = out.text.length;

console.log(JSON.stringify({
  frames: N,
  composeMsPerFrame: Number((ms / N).toFixed(3)),
  fullFrameBytes: Math.round(bytes / N),
  diffBytesSpinner: diffBytes,
  diffBytesSpinnerNext: diffBytesKeep,
  diffBytesMenuMove: menuMoveBytes,
}, null, 2));
