import assert from "node:assert/strict";
import test from "node:test";
import { CPU_TESTS, CPU_WORKLOAD_SOURCE, REFERENCE, overallScore, reactionRating, reactionStats } from "../src/lib/benchmark.ts";
import { hidUsageName, ndefRecordLabel, parseBytes, toAscii, toHex, usbClassName } from "../src/lib/device-bytes.ts";

test("byte input is parsed in every format", () => {
  assert.deepEqual([...parseBytes("0a ff 00", "hex")], [10, 255, 0]);
  assert.deepEqual([...parseBytes("0x0a,0xFF", "hex")], [10, 255]);
  assert.deepEqual([...parseBytes("0aff", "hex")], [10, 255]);
  assert.deepEqual([...parseBytes("a f", "hex")], [10, 15]);
  assert.deepEqual([...parseBytes("1, 2 255", "decimal")], [1, 2, 255]);
  assert.deepEqual([...parseBytes("Hi", "text")], [72, 105]);
  assert.deepEqual([...parseBytes("SGk=", "base64")], [72, 105]);
  assert.equal(parseBytes("  ", "hex").length, 0);
  assert.throws(() => parseBytes("abc", "hex"), /odd/);
  assert.throws(() => parseBytes("zz", "hex"), /0-9/);
  assert.throws(() => parseBytes("256", "decimal"), /0 to 255/);
});

test("bytes are formatted as hex and printable ASCII", () => {
  const bytes = new Uint8Array([72, 105, 0, 255]);
  assert.equal(toHex(bytes), "48 69 00 ff");
  assert.equal(toHex(new DataView(bytes.buffer, 1, 2), ""), "6900");
  assert.equal(toAscii(bytes), "Hi..");
});

test("USB classes, HID usages, and NDEF records have readable names", () => {
  assert.equal(usbClassName(0x02), "Communications (CDC)");
  assert.equal(usbClassName(0x42), "Unknown (0x42)");
  assert.equal(hidUsageName(0x01, 0x05), "Generic Desktop · Gamepad");
  assert.equal(hidUsageName(0xf1d0, 0x01), "FIDO U2F / Security key");
  assert.match(hidUsageName(0xff60, 0x61), /^Vendor defined/);
  assert.equal(ndefRecordLabel("url"), "URL");
  assert.equal(ndefRecordLabel("example.com:type"), "External type example.com:type");
});

test("CPU workloads run, produce work, and cover every test", () => {
  const runWorkload = new Function(`${CPU_WORKLOAD_SOURCE}; return runWorkload;`)();
  for (const { id } of CPU_TESTS) {
    const result = runWorkload(id, 30);
    assert.ok(result.ops > 0, id);
    assert.ok(result.seconds > 0.02, id);
    assert.ok(REFERENCE[id], `${id} has a reference value`);
  }
});

test("overall score is a geometric mean scaled to 1000", () => {
  assert.equal(overallScore(CPU_TESTS.map(({ id }) => ({ id, opsPerSecond: REFERENCE[id] }))), 1000);
  assert.equal(overallScore(CPU_TESTS.map(({ id }) => ({ id, opsPerSecond: REFERENCE[id] * 2 }))), 2000);
  assert.equal(overallScore([]), 0);
});

test("reaction statistics and ratings", () => {
  const stats = reactionStats([250, 200, 300, 220]);
  assert.equal(stats.average, 242.5);
  assert.equal(stats.median, 235);
  assert.equal(stats.best, 200);
  assert.equal(stats.worst, 300);
  assert.ok(Math.abs(stats.standardDeviation - 37.666) < 0.01);
  assert.equal(reactionStats([]), null);
  assert.equal(reactionRating(150), "Exceptional");
  assert.equal(reactionRating(280), "Average");
  assert.equal(reactionRating(500), "Slow");
});

test("speech chunks keep sentences together and track offsets", async () => {
  const { splitForSpeech } = await import("../src/lib/speech.ts");
  const text = "First sentence. Second one!\nThird line without a stop";
  const chunks = splitForSpeech(text, 30);
  assert.ok(chunks.length >= 2);
  for (const chunk of chunks) assert.equal(text.slice(chunk.start, chunk.start + chunk.text.length), chunk.text);
  assert.equal(chunks.map((chunk) => chunk.text).join(""), text);
  const long = Array.from({ length: 80 }, (_, index) => `word${index}`).join(" ");
  const parts = splitForSpeech(long, 100);
  assert.ok(parts.every((part) => part.text.length <= 100));
  assert.equal(parts.map((part) => part.text).join(""), long);
  assert.deepEqual(splitForSpeech("   "), []);
});
