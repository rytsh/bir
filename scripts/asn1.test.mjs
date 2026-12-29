import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import test from "node:test";
import { decodeAsn1File, decodeAsn1Text, decodeOid, formatAsn1, parseAsn1 } from "../src/lib/asn1.ts";

const hex = (text) => Uint8Array.from(text.replace(/\s/g, "").match(/../g) ?? [], (pair) => Number.parseInt(pair, 16));
const one = (text) => parseAsn1(hex(text))[0];

test("primitive values are decoded", () => {
  assert.equal(one("01 01 ff").value, "TRUE");
  assert.equal(one("02 01 80").value, "-128");
  assert.equal(one("02 02 00 80").value, "128");
  assert.equal(one("05 00").name, "NULL");
  assert.equal(one("0c 03 c3 bc 21").value, "ü!");
  assert.equal(one("03 02 05 a0").value, "101");
  assert.equal(one("17 0d 32 36 31 32 32 39 31 30 30 30 30 30 5a").value, "2026-12-29 10:00:00 UTC");
  assert.equal(one("18 0f 32 30 32 36 31 32 32 39 31 30 30 30 30 30 5a").value, "2026-12-29 10:00:00 UTC");
});

test("object identifiers are decoded and named", () => {
  const rsa = one("06 09 2a 86 48 86 f7 0d 01 01 01");
  assert.equal(rsa.value, "1.2.840.113549.1.1.1");
  assert.equal(rsa.note, "rsaEncryption");
  assert.equal(decodeOid(hex("88 37")), "2.999");
  assert.throws(() => decodeOid(hex("2a 86")), /ends early/);
});

test("indefinite lengths, long tags, and context tags work", () => {
  const sequence = one("30 80 02 01 05 00 00");
  assert.equal(sequence.indefinite, true);
  assert.equal(sequence.size, 7);
  assert.equal(sequence.children[0].value, "5");
  assert.equal(one("bf 81 01 02 05 00").tag, 129);
  assert.equal(one("80 02 68 69").value, "hi");
});

test("a real key is decoded, with its nested structure", () => {
  const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const [document] = decodeAsn1Text(publicKey.export({ type: "spki", format: "pem" }));
  assert.equal(document.label, "PUBLIC KEY");
  const [algorithm, key] = document.nodes[0].children;
  assert.equal(algorithm.children[0].note, "rsaEncryption");
  assert.equal(key.encapsulated, true);
  assert.equal(key.children[0].children[0].note, "2048 bits");
  assert.equal(key.children[0].children[1].value, "65537");

  const der = privateKey.export({ type: "pkcs8", format: "der" });
  assert.equal(decodeAsn1File(der)[0].nodes[0].size, der.length);
  assert.match(formatAsn1(decodeAsn1File(der)[0].nodes), /OCTET STRING \(contains\)/);
});

test("random bytes in an OCTET STRING stay bytes", () => {
  assert.equal(one("04 04 02 01 05 ff").encapsulated, false);
  assert.equal(one("04 04 80 02 01 02").encapsulated, false);
});

test("hex and Base64 input give the same result", () => {
  assert.deepEqual(decodeAsn1Text("30 03 02 01 05")[0].nodes, decodeAsn1Text("MAMCAQU=")[0].nodes);
});

test("damaged data gives a clear error", () => {
  assert.throws(() => one("30 05 02 01"), /needs 5 bytes, but only 2 are left/);
  assert.throws(() => decodeAsn1Text("hello!"), /not valid Base64/);
  assert.throws(() => decodeAsn1Text(""), /no data/);
  assert.throws(() => parseAsn1(hex("30 80".repeat(100))), /nested too deeply/);
});
