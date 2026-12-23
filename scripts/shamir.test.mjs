import assert from "node:assert/strict";
import test from "node:test";
import { combineShares, splitSecret } from "../src/lib/shamir.ts";

test("any group of the right size restores the secret", async () => {
  const secret = "pässwörd 🔑\nline 2";
  const shares = await splitSecret(secret, 5, 3);
  for (let a = 0; a < 5; a++) for (let b = 0; b < 5; b++) for (let c = 0; c < 5; c++) {
    if (new Set([a, b, c]).size === 3) assert.equal(await combineShares([shares[a], shares[b], shares[c]]), secret);
  }
  assert.equal(await combineShares(shares), secret);
});

test("limits work", async () => {
  const many = await splitSecret("x", 255, 255);
  assert.equal(await combineShares(many.toReversed()), "x");
  const large = "a".repeat(64 * 1024);
  assert.equal(await combineShares((await splitSecret(large, 2, 2))), large);
  await assert.rejects(splitSecret(`${large}a`, 2, 2));
  await assert.rejects(splitSecret("x", 2, 3));
  await assert.rejects(splitSecret("x", 3, 1));
  await assert.rejects(splitSecret("", 3, 2));
});

test("bad groups are explained", async () => {
  const [a, b] = await splitSecret("one", 3, 3);
  const [other] = await splitSecret("two", 3, 3);
  await assert.rejects(combineShares([a, b]), /3 different shares are needed. You have 2/);
  await assert.rejects(combineShares([a, a, a]), /You have 1/);
  await assert.rejects(combineShares([a, other]), /different secret/);
  await assert.rejects(combineShares([a.replace(/.(?=-[^-]*$)/, (char) => (char === "0" ? "1" : "0"))]), /typo/);
  await assert.rejects(combineShares(["hello"]), /not a share/);
});

test("one share looks random", async () => {
  const seen = new Set();
  for (let index = 0; index < 1500; index++) seen.add((await splitSecret("A", 2, 2))[0].split("-")[4].slice(0, 2));
  assert.ok(seen.size > 245, String(seen.size));
});
