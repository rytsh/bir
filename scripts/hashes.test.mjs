import assert from "node:assert/strict";
import { createHash, createHmac } from "node:crypto";
import test from "node:test";
import { HASH_ALGORITHMS, decodeBytes, formatHash, guessAlgorithms, hashData, matchesHash, parseChecksums } from "../src/lib/hashes.ts";

const abc = new TextEncoder().encode("abc");
const native = { md5: "md5", sha1: "sha1", sha224: "sha224", sha256: "sha256", sha384: "sha384", sha512: "sha512", "sha3-224": "sha3-224", "sha3-256": "sha3-256", "sha3-384": "sha3-384", "sha3-512": "sha3-512", blake2b: "blake2b512", blake2s: "blake2s256" };

test("digests and HMACs match OpenSSL", async () => {
  const ids = Object.keys(native);
  const plain = await hashData(abc, ids);
  const keyed = await hashData(abc, ids, { hmacKey: new TextEncoder().encode("key") });
  for (const id of ids) {
    assert.equal(plain[id], createHash(native[id]).update("abc").digest("hex"), id);
    assert.equal(keyed[id], createHmac(native[id], "key").update("abc").digest("hex"), `HMAC ${id}`);
  }
});

test("known vectors and declared sizes", async () => {
  const digits = await hashData(new TextEncoder().encode("123456789"), HASH_ALGORITHMS.map((item) => item.id));
  assert.equal(digits.crc32, "cbf43926");
  assert.equal(digits.crc32c, "e3069283");
  assert.equal(digits.adler32, "091e01de");
  for (const item of HASH_ALGORITHMS) assert.equal(digits[item.id].length * 4, item.bits, item.id);
  assert.equal((await hashData(new Uint8Array(), ["keccak256"])).keccak256, "c5d2460186f7233c927e7db2dcc703c0e500b653ca82273b7bfad8045d85a470");
});

test("large files are hashed in chunks and can be cancelled", async () => {
  const bytes = new Uint8Array(9 * 1024 * 1024).fill(7);
  const seen = [];
  const result = await hashData(new Blob([bytes]), ["sha256"], { onprogress: (value) => seen.push(value) });
  assert.equal(result.sha256, createHash("sha256").update(bytes).digest("hex"));
  assert.equal(seen.length, 3);
  assert.equal(seen.at(-1), 1);
  await assert.rejects(hashData(new Blob([bytes]), ["sha256"], { signal: AbortSignal.abort() }));
});

test("checksum formats and comparison", async () => {
  const hex = createHash("sha256").update("abc").digest("hex");
  const base64 = createHash("sha256").update("abc").digest("base64");
  assert.deepEqual(parseChecksums(`# list\n${hex}  a b.iso\n${hex} *c.zip\nSHA256 (d.tar) = ${hex}`), [
    { hash: hex, name: "a b.iso" },
    { hash: hex, name: "c.zip" },
    { hash: hex, name: "d.tar" },
  ]);
  for (const text of [hex, `sha256:${hex}`, hex.toUpperCase(), base64, `sha256-${base64}`, hex.match(/../g).join(":")]) {
    assert.ok(matchesHash(hex, parseChecksums(text)[0].hash), text);
  }
  assert.ok(!matchesHash(hex, base64.toLowerCase()));
  assert.ok(guessAlgorithms(hex).some((item) => item.id === "sha256"));
  assert.ok(guessAlgorithms(base64).some((item) => item.id === "sha256"));
  assert.equal(formatHash("fbff", "base64url"), "-_8");
  assert.deepEqual([...decodeBytes("0xDE:AD be ef", "hex")], [0xde, 0xad, 0xbe, 0xef]);
  assert.throws(() => decodeBytes("abc", "hex"));
});
