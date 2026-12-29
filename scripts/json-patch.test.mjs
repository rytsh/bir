import assert from "node:assert/strict";
import test from "node:test";
import { applyMergePatch, applyPatch, createMergePatch, createPatch, parseJsonLines, stringifyJsonLines } from "../src/lib/json-patch.ts";

test("RFC 6902 examples", () => {
  const cases = [
    [{ foo: ["bar", "baz"] }, [{ op: "add", path: "/foo/1", value: "qux" }], { foo: ["bar", "qux", "baz"] }],
    [{ foo: { bar: "baz", waldo: "fred" }, qux: { corge: "grault" } }, [{ op: "move", from: "/foo/waldo", path: "/qux/thud" }], { foo: { bar: "baz" }, qux: { corge: "grault", thud: "fred" } }],
    [{ foo: ["all", "grass", "cows", "eat"] }, [{ op: "move", from: "/foo/1", path: "/foo/3" }], { foo: ["all", "cows", "eat", "grass"] }],
    [{ "/": 9, "~1": 10 }, [{ op: "test", path: "/~01", value: 10 }], { "/": 9, "~1": 10 }],
    [{ foo: ["bar"] }, [{ op: "add", path: "/foo/-", value: ["abc"] }], { foo: ["bar", ["abc"]] }],
    [{ foo: [1, 2] }, [{ op: "replace", path: "/foo/0", value: 9 }, { op: "copy", from: "/foo/0", path: "/x" }], { foo: [9, 2], x: 9 }],
  ];
  for (const [before, patch, after] of cases) assert.deepEqual(applyPatch(before, patch), after);
  for (const patch of [[{ op: "add", path: "/a/b", value: 1 }], [{ op: "remove", path: "/x" }], [{ op: "test", path: "/foo", value: 2 }], [{ op: "add", path: "/foo/5", value: 1 }], [{ op: "add", path: "/x" }], {}]) assert.throws(() => applyPatch({ foo: [1] }, patch));
  const input = { a: 1 };
  applyPatch(input, [{ op: "remove", path: "/a" }]);
  assert.deepEqual(input, { a: 1 });
});

test("a created patch gives the new document", () => {
  const pairs = [
    [{ a: 1, b: [1, 2, 3], "x/y": { "~": 1 } }, { a: 2, b: [1, 3], "x/y": { "~": null } }],
    [[1, 2, 3, 4], [0, 1, 9, 4, 5]], [[{ id: 1 }, { id: 2 }], [{ id: 2 }]], [1, { a: 1 }], [{ a: [] }, { a: {} }], [[1, 2, 3], []],
  ];
  for (const [before, after] of pairs) assert.deepEqual(applyPatch(before, createPatch(before, after)), after);
  const special = JSON.parse('{"__proto__": 1}');
  assert.equal(JSON.stringify(applyPatch({}, createPatch({}, special))), '{"__proto__":1}');
});

test("RFC 7396 merge patch", () => {
  assert.deepEqual(applyMergePatch({ a: "b", c: { d: "e", f: "g" } }, { a: "z", c: { f: null } }), { a: "z", c: { d: "e" } });
  assert.deepEqual(applyMergePatch([1], { a: { b: null } }), { a: {} });
  const before = { a: 1, b: { c: 1, d: 2 }, e: [1] };
  const after = { b: { c: 1, d: 3 }, e: [1, 2], f: { g: 1 } };
  assert.deepEqual(applyMergePatch(before, createMergePatch(before, after)), after);
  assert.throws(() => createMergePatch({}, { a: { b: null } }), /null/);
});

test("JSON Lines", () => {
  assert.deepEqual(parseJsonLines('{"a":1}\r\n\n[2]\n'), [{ a: 1 }, [2]]);
  assert.throws(() => parseJsonLines('{"a":1}\n{oops}'), /Line 2/);
  assert.equal(stringifyJsonLines([{ a: 1 }, 2]), '{"a":1}\n2');
});
