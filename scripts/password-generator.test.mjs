import assert from "node:assert/strict";
import test from "node:test";
import { defaultSettings, EFF_WORDLIST_SIZE, generatePasswords, getEntropy, parseSettings, toCsv } from "../src/lib/password-generator.ts";
import { WORDLIST_SIZE } from "../src/lib/password-strength.ts";

const settings = (changes) => ({ ...defaultSettings(), count: 200, ...changes });
const none = { lower: false, upper: false, digits: false, special: false, custom: false };
const zero = { lower: 0, upper: 0, digits: 0, special: 0, custom: 0 };

test("every minimum is met at the requested length", async () => {
  const types = { lower: true, upper: true, digits: true, special: true, custom: true };
  const min = { lower: 2, upper: 2, digits: 2, special: 2, custom: 2 };
  for (const value of await generatePasswords(settings({ length: 10, types, min, customChars: "é🙂" }))) {
    assert.equal([...value].length, 10);
    for (const pattern of [/[a-z]/g, /[A-Z]/g, /[0-9]/g, /[!-/:-@[-`{-~]/g, /[é🙂]/gu]) assert.equal(value.match(pattern)?.length, 2, value);
  }
});

test("custom characters work alone and duplicates do not add entropy", async () => {
  const options = settings({ types: { ...none, custom: true }, min: zero, customChars: "aabb" });
  assert.equal(getEntropy(options), 16);
  for (const value of await generatePasswords(options)) assert.match(value, /^[ab]{16}$/);
});

test("excluded characters never appear", async () => {
  for (const format of ["characters", "pattern"]) {
    const values = await generatePasswords(settings({ format, pattern: "****Aa99", excludeSimilar: true, excludeChars: "x" }));
    for (const value of values) assert.doesNotMatch(value, /[0O1lIx]/);
  }
});

test("impossible settings are rejected", async () => {
  for (const options of [
    settings({ types: none }),
    settings({ length: 1 }),
    settings({ length: null }),
    settings({ excludeChars: "0123456789" }),
    settings({ format: "pattern", pattern: "" }),
    settings({ format: "pattern", pattern: "9", excludeChars: "0123456789" }),
    settings({ format: "base64", bytes: 0 }),
  ]) {
    assert.throws(() => getEntropy(options));
    await assert.rejects(generatePasswords(options));
  }
});

test("patterns keep literals and escapes", async () => {
  for (const value of await generatePasswords(settings({ format: "pattern", pattern: "\\A-A9a*#" }))) {
    assert.match(value, /^A-[A-Z][0-9][a-z][A-Za-z0-9][^A-Za-z0-9]$/);
  }
});

test("byte formats have the right size and alphabet", async () => {
  for (const value of await generatePasswords(settings({ format: "hex", length: 33 }))) assert.match(value, /^[0-9a-f]{33}$/);
  for (const value of await generatePasswords(settings({ format: "base64" }))) assert.equal(Buffer.from(value, "base64").length, 32);
  for (const value of await generatePasswords(settings({ format: "base64url" }))) assert.match(value, /^[\w-]{43}$/);
});

test("passphrase entropy matches the wordlist", async () => {
  assert.equal(EFF_WORDLIST_SIZE, WORDLIST_SIZE);
  assert.equal((await generatePasswords(settings({ format: "passphrase", count: 5000 }))).length, 1000);
});

test("passphrase case applies to every word", async () => {
  const cases = { capitalize: /^([A-Z][a-z-]*\.){4}[A-Z][a-z-]*$/, lower: /^[a-z.-]+$/, upper: /^[A-Z.-]+$/ };
  for (const [wordCase, pattern] of Object.entries(cases)) {
    for (const value of await generatePasswords(settings({ format: "passphrase", separator: ".", wordCase }))) assert.match(value, pattern);
  }
});

test("stored settings are validated", () => {
  assert.deepEqual(parseSettings("{broken"), defaultSettings());
  assert.deepEqual(parseSettings('{"format":"nope","wordCase":"nope","length":null,"types":5}'), defaultSettings());
  const parsed = parseSettings('{"length":20,"types":{"custom":true},"extra":1}');
  assert.deepEqual(parsed, { ...defaultSettings(), length: 20, types: { ...defaultSettings().types, custom: true } });
});

test("CSV quotes special characters", () => {
  assert.equal(toCsv(['a"b,c']), 'password\r\n"a""b,c"\r\n');
});
