import assert from "node:assert/strict";
import test from "node:test";
import { findMap, formatResolved, loadSourceMap, parseStack, parseStackLine, resolveFrame } from "../src/lib/stack-trace.ts";

const map = { version: 3, sources: ["src/a.ts"], sourcesContent: ["one\ntwo\nthree"], names: ["go"], mappings: "AAAA,UACEA" };

test("frames from different browsers", () => {
  const at = (line) => { const { frame } = parseStackLine(line); return frame && [frame.fn, frame.file, frame.line, frame.column]; };
  assert.deepEqual(at("    at foo (https://x.io/app.js:1:20)"), ["foo", "https://x.io/app.js", 1, 20]);
  assert.deepEqual(at("    at async Object.run [as go] (file:///app/a b.js:3:4)"), ["async Object.run [as go]", "file:///app/a b.js", 3, 4]);
  assert.deepEqual(at("    at https://x.io/app.js?v=1:1:20"), ["", "https://x.io/app.js?v=1", 1, 20]);
  assert.deepEqual(at("foo@https://x.io/app.js:1:20"), ["foo", "https://x.io/app.js", 1, 20]);
  assert.deepEqual(at("@https://x.io/app.js:1:20"), ["", "https://x.io/app.js", 1, 20]);
  for (const line of ["TypeError: x is not a function", "    at Array.map (<anonymous>)", "Error: at 10:20:30"]) assert.equal(at(line), null, line);
});

test("positions are mapped", () => {
  const loaded = loadSourceMap("app.js.map", `)]}'\n${JSON.stringify(map)}`);
  const lines = parseStack("Error: x\n    at t (https://x.io/app.js?v=2:1:11)\n    at u (https://x.io/other.js:1:1)");
  assert.equal(findMap(lines[2].frame, [loaded]), null);
  const resolved = resolveFrame(lines[1].frame, loaded);
  assert.deepEqual([resolved.source, resolved.line, resolved.column, resolved.name], ["src/a.ts", 2, 3, "go"]);
  assert.equal(resolved.snippet.find((line) => line.current).text, "two");
  assert.equal(formatResolved(lines, [loaded]), "Error: x\n    at t (src/a.ts:2:3)\n    at u (https://x.io/other.js:1:1)");
});

test("inline maps and wrong files", () => {
  const inline = `x();\n//# sourceMappingURL=data:application/json;charset=utf-8;base64,${Buffer.from(JSON.stringify(map)).toString("base64")}`;
  assert.equal(loadSourceMap("app.js", inline).file, "app.js");
  assert.throws(() => loadSourceMap("app.js", "x()"), /not a source map/);
  assert.throws(() => loadSourceMap("a.map", "{}"), /version 3/);
});
