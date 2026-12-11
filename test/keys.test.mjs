import test from "node:test";
import assert from "node:assert/strict";
import { createKeyParser } from "../src/keys.mjs";

function collect() {
  const keys = [];
  const parser = createKeyParser((key) => keys.push(key));
  return { keys, parser };
}

test("方向键与回车", () => {
  const { keys, parser } = collect();
  parser.feed("\x1b[A\x1b[B\r");
  assert.deepEqual(keys, ["up", "down", "enter"]);
});

test("括号粘贴整段进来，不会被当成快捷键", () => {
  const { keys, parser } = collect();
  parser.feed("\x1b[200~ghp_?q\x1b[201~");
  assert.equal(keys.length, 1);
  assert.deepEqual(keys[0], { type: "paste", text: "ghp_?q" });
});

test("普通字符与退格", () => {
  const { keys, parser } = collect();
  parser.feed("ab\x7f");
  assert.deepEqual(keys, ["a", "b", "backspace"]);
});

test("Ctrl+C 单独成键", () => {
  const { keys, parser } = collect();
  parser.feed("\x03");
  assert.deepEqual(keys, ["ctrl:c"]);
});

test("中文一次一个字符", () => {
  const { keys, parser } = collect();
  parser.feed("令牌");
  assert.deepEqual(keys, ["令", "牌"]);
});
