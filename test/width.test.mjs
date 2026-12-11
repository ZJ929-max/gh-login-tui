import test from "node:test";
import assert from "node:assert/strict";
import { strWidth, padEndW, centerW, truncW, wrapW, stripAnsi } from "../src/width.mjs";

test("中文按 2 列算", () => {
  assert.equal(strWidth("中文"), 4);
  assert.equal(strWidth("abc"), 3);
  assert.equal(strWidth("a中b"), 4);
  assert.equal(strWidth("─"), 1);
  assert.equal(strWidth("😀"), 2);
});

test("ANSI 不算宽度", () => {
  assert.equal(strWidth("\x1b[31m红色\x1b[0m"), 4);
  assert.equal(stripAnsi("\x1b[1;38;2;1;2;3m字\x1b[0m"), "字");
});

test("补齐与居中按显示宽度", () => {
  assert.equal(strWidth(padEndW("中", 6)), 6);
  assert.equal(strWidth(centerW("中", 6)), 6);
  assert.equal(strWidth(centerW("abc", 6)), 6);
});

test("截断不会把中文切一半", () => {
  const out = truncW("一二三四五六七八九十", 7);
  assert.ok(strWidth(out) <= 7);
  assert.ok(out.endsWith("…"));
  assert.equal(stripAnsi(out).includes("\ufffd"), false);
});

test("换行不把标点放行首", () => {
  const lines = wrapW("这是一段中文，用来测试换行是不是会把标点丢到下一行开头。", 12);
  for (const line of lines) {
    assert.ok(strWidth(line) <= 12, line);
    assert.ok(!/^[，。、；：！？）]/.test(line), "行首出现了标点：" + line);
  }
  assert.ok(lines.length > 1);
});

test("显式换行被保留", () => {
  assert.deepEqual(wrapW("a\nb", 10), ["a", "b"]);
});
test("英文单词不从中间劈开", () => {
  const lines = wrapW("地址是 github.com。", 16);
  assert.ok(lines.some((line) => line.includes("github.com")), lines.join(" | "));
  for (const line of lines) assert.ok(strWidth(line) <= 16, line);
});
