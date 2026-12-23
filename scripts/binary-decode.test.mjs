import assert from "node:assert/strict";
import test from "node:test";
import protobuf from "protobufjs";
import { decodeCbor, decodeMsgpack, decodeProtobuf, formatValue, grpcMessages, parseBytes, Tagged } from "../src/lib/binary-decode.ts";
import { loadProtoSchema } from "../src/lib/protobuf-schema.ts";

const hex = (text) => parseBytes(text, "hex").bytes;

test("input encodings are detected", () => {
  assert.equal(parseBytes("0x08 96:01").encoding, "hex");
  assert.deepEqual([...parseBytes("CJYB").bytes], [8, 150, 1]);
  assert.deepEqual([...parseBytes("-_8").bytes], [251, 255]);
  assert.throws(() => parseBytes("!!"));
});

test("MessagePack values", () => {
  assert.equal(formatValue(decodeMsgpack(hex("82a7636f6d70616374c3a6736368656d6100"))[0], true), '{\n  "compact": true,\n  "schema": 0\n}');
  assert.deepEqual(decodeMsgpack(hex("cfffffffffffffffff d0ff e0 c0 cb3ff8000000000000")), [18446744073709551615n, -1, -32, null, 1.5]);
  assert.equal(decodeMsgpack(hex("d6ff00000001"))[0].toISOString(), "1970-01-01T00:00:01.000Z");
  for (const bad of ["c1", "ddffffffff", "a5", "dfffffffff00", "91".repeat(200)]) assert.throws(() => decodeMsgpack(hex(bad)));
});

test("CBOR examples from RFC 8949", () => {
  const cases = [["1bffffffffffffffff", 18446744073709551615n], ["3bffffffffffffffff", -18446744073709551616n], ["c249010000000000000000", 18446744073709551616n], ["f93c00", 1], ["f90001", 5.960464477539063e-8], ["f97c00", Infinity], ["fb3ff199999999999a", 1.1], ["f6", null], ["f7", undefined], ["9f018202039f0405ffff", [1, [2, 3], [4, 5]]], ["7f657374726561646d696e67ff", "streaming"], ["5f42010243030405ff", Uint8Array.of(1, 2, 3, 4, 5)]];
  for (const [input, expected] of cases) assert.deepEqual(decodeCbor(hex(input))[0], expected, input);
  assert.equal(formatValue(decodeCbor(hex("d818456449455446"))[0], false), "24(h'6449455446')");
  assert.ok(decodeCbor(hex("d9d9f701"))[0] instanceof Tagged);
  assert.equal(formatValue(decodeCbor(hex("bf61610161629f0203ffff"))[0], true), '{\n  "a": 1,\n  "b": [\n    2,\n    3\n  ]\n}');
  for (const bad of ["ff", "9bffffffffffffffff", "1f", "bf01ff", "5f01ff", "81ff"]) assert.throws(() => decodeCbor(hex(bad)), bad);
});

test("Protobuf without a schema matches protobufjs output", () => {
  const { root } = protobuf.parse('syntax="proto3"; message A { int32 id=1; string name=2; A child=3; repeated int32 n=4; double d=5; float f=6; sint32 s=7; }');
  const type = root.lookupType("A");
  const bytes = type.encode({ id: -5, name: "héllo", child: { id: 150, d: 2 }, n: [1, 300, 70000], d: 1.5, f: 0.1, s: -3 }).finish();
  const fields = decodeProtobuf(Uint8Array.from(bytes));
  const find = (number) => fields.find((field) => field.number === number);
  assert.equal(find(1).readings[1].value, "-5");
  assert.equal(find(2).readings[0].value, '"héllo"');
  assert.equal(find(3).children[0].readings[0].value, "150");
  assert.equal(find(4).readings[0].value, "1, 300, 70000");
  assert.equal(find(5).readings[0].value, "1.5");
  assert.equal(find(6).readings[0].value, "0.1");
  assert.equal(find(7).readings[1].value, "-3");
  assert.throws(() => decodeProtobuf(hex("0affff03")));
});

test("nested messages are not mistaken for text", () => {
  assert.equal(decodeProtobuf(hex("1a0b0a09416d7374657264616d"))[0].children[0].readings[0].value, '"Amsterdam"');
  assert.equal(decodeProtobuf(hex("0a0474657374"))[0].readings[0].value, '"test"');
});

test("gRPC frames are unwrapped", () => {
  assert.deepEqual(grpcMessages(hex("0000000003089601 800000000161")).map((m) => [...m]), [[8, 150, 1]]);
  assert.equal(grpcMessages(hex("089601")), null);
});

test("Protobuf with a schema", () => {
  const schema = loadProtoSchema('syntax="proto3"; package p; import "google/protobuf/timestamp.proto"; enum E { X=0; Y=1; } message A { int64 big_id=1; E e=2; google.protobuf.Timestamp at=3; message B { string s=1; } B b=4; }');
  assert.deepEqual(schema.types, ["p.A", "p.A.B"]);
  assert.deepEqual(JSON.parse(schema.decode("p.A", hex("08ffffffffffffffff7f10011a02080122030a0161"))), { big_id: "9223372036854775807", e: "Y", at: { seconds: "1" }, b: { s: "a" } });
  assert.throws(() => loadProtoSchema('syntax="proto3"; import "x.proto"; message A { Missing m=1; }'), /x\.proto/);
  assert.throws(() => loadProtoSchema("message {"));
});
