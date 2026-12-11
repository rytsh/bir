import assert from "node:assert/strict";
import test from "node:test";
import { EXAMPLES, buildSandboxDocument, prepareCode, withImplicitReturn } from "../src/lib/js-playground.ts";

test("the last expression becomes the result", () => {
  assert.equal(withImplicitReturn("const a = 1;\na + 1"), "const a = 1;\nreturn (a + 1);");
  assert.equal(withImplicitReturn("const a = 1;\na + 1;\n// done\n"), "const a = 1;\nreturn (a + 1);\n// done");
  assert.equal(withImplicitReturn("let x = 2"), "let x = 2");
  assert.equal(withImplicitReturn("console.log(1)"), "console.log(1)");
});

test("multi-line expressions and blocks are left alone when wrapping would break them", () => {
  const object = "const value = {\n  a: 1,\n};";
  assert.equal(withImplicitReturn(object), object);
  const chain = "[1, 2]\n  .map((n) => n * 2)";
  assert.equal(withImplicitReturn(chain), chain);
  const block = "if (true) {\n  console.log(1);\n}";
  assert.equal(withImplicitReturn(block), block);
  assert.equal(withImplicitReturn("({ a: 1 })"), "return (({ a: 1 }));");
});

test("static imports are moved out and turn on module mode", () => {
  const prepared = prepareCode('import { format } from "https://esm.sh/date-fns@4";\nimport "https://esm.sh/side-effect";\nformat(new Date(), "yyyy")');
  assert.equal(prepared.module, true);
  assert.equal(prepared.imports.split("\n").length, 2);
  assert.ok(!prepared.body.includes("import "));
  assert.ok(prepared.body.includes("return (format("));
  assert.equal(prepareCode("1 + 1").module, false);
});

test("syntax errors are reported before running", () => {
  assert.match(prepareCode("const = 5").syntaxError, /SyntaxError/);
  assert.equal(prepareCode("await Promise.resolve(1)").syntaxError, null, "top-level await is allowed");
});

test("the sandbox document cannot be broken out of with a closing script tag", () => {
  const html = buildSandboxDocument(prepareCode('const s = "</script><script>alert(1)</script>"; s'), "run-1");
  assert.equal(html.match(/<\/script>/gi).length, 2, "only the two real script tags close");
  assert.ok(html.includes("Content-Security-Policy"));
  assert.ok(html.includes('"run-1"'));
});

test("every example is valid JavaScript", () => {
  for (const example of EXAMPLES) assert.equal(prepareCode(example.code).syntaxError, null, example.id);
});

test("prepared code runs and produces the expected result", async () => {
  const prepared = prepareCode(EXAMPLES[0].code.replace(/console\.\w+\([^\n]*\n/g, ""));
  const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
  assert.equal(await new AsyncFunction(prepared.body)(), (36 + 28 + 45) / 3);
});
