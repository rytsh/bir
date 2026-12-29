import assert from "node:assert/strict";
import test from "node:test";
import { defaultSettings, exportName, languageFromFilename, mergeSettings, parseDiffLines, parseLineRanges, parseProfiles, parseSettings, splitHighlightedLines } from "../src/lib/code-screenshot.ts";

test("line ranges", () => {
  assert.deepEqual([...parseLineRanges("3, 5-8", 10)], [3, 5, 6, 7, 8]);
  assert.deepEqual([...parseLineRanges("4-2,", 10)], [2, 3, 4]);
  assert.deepEqual([...parseLineRanges("0-999999999", 3)], [1, 2, 3]);
  assert.equal(parseLineRanges("a", 10), null);
  assert.equal(parseLineRanges("3-", 10), null);
});

test("highlighted markup is split into balanced lines", () => {
  assert.deepEqual(splitHighlightedLines('<span class="a">x\n\n<span class="b">y\nz</span></span>&lt;\n'), [
    '<span class="a">x</span>',
    '<span class="a"></span>',
    '<span class="a"><span class="b">y</span></span>',
    '<span class="a"><span class="b">z</span></span>&lt;',
    "",
  ]);
});

test("diff markers", () => {
  assert.deepEqual(parseDiffLines("@@ -1 +1 @@\n a\n-b\n+c"), [
    { text: "@@ -1 +1 @@", kind: "meta" },
    { text: "a", kind: "normal" },
    { text: "b", kind: "removed" },
    { text: "c", kind: "added" },
  ]);
  assert.equal(parseDiffLines("if x:\n  y\n+  z")[1].text, "  y");
});

test("settings keep valid values and drop the rest", () => {
  const settings = parseSettings({ theme: "nord", padding: 999, fontSize: 18, wrap: "yes", constructor: 1 });
  assert.deepEqual(settings, { ...defaultSettings(), theme: "nord", fontSize: 18 });
  assert.deepEqual(parseSettings(null), defaultSettings());
  const custom = { ...defaultSettings(), background: "Fire", transparent: true };
  assert.deepEqual(parseSettings(JSON.parse(JSON.stringify(custom))), custom);
  assert.equal(parseSettings({ background: "transparent" }).transparent, true);
  assert.equal(mergeSettings(custom, { background: "Sky" }).transparent, false);
  assert.throws(() => mergeSettings(custom, { theme: "constructor" }), /Invalid theme/);
  assert.equal(parseProfiles([{ name: "Blog", settings: { theme: "nord" } }, null, {}]).length, 1);
});

test("file names", () => {
  assert.equal(languageFromFilename("src/App.TSX"), "typescript");
  assert.equal(languageFromFilename("Dockerfile"), "dockerfile");
  assert.equal(languageFromFilename("notes"), null);
  assert.equal(exportName("src/fibonacci.js"), "fibonacci");
  assert.equal(exportName(".env"), ".env");
  assert.equal(exportName("  "), "code-screenshot");
});
