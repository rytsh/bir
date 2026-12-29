import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { compress, decompress } from "woff2-encoder";
import { createSubsetter, detectFont, fontCodePoints, fontFamily, fontWeight, formatUnicodeRange, parseUnicodeRange, selectCodePoints, unpackWoff } from "../src/lib/font-subset.ts";

const katex = new URL("../node_modules/katex/dist/fonts/", import.meta.url);
const read = async (name) => new Uint8Array(await readFile(new URL(name, katex)));
const subset = await createSubsetter(await readFile(new URL("../node_modules/harfbuzzjs/dist/harfbuzz-subset.wasm", import.meta.url)));

test("a font keeps only the chosen characters", async () => {
  const font = await read("KaTeX_Main-Regular.ttf");
  const result = subset(font, { codePoints: selectCodePoints([], "Hello"), allFeatures: false, hinting: false });
  assert.equal(detectFont(result), "ttf");
  assert.deepEqual(fontCodePoints(result), [..."Helo"].map((char) => char.codePointAt(0)));
  assert.ok(result.length < font.length / 5, `${result.length} of ${font.length}`);
  assert.equal(fontFamily(font), "KaTeX_Main");
  assert.equal(fontWeight(font), 400);
});

test("the subsetter can run many times", async () => {
  const font = await read("KaTeX_Main-Bold.ttf");
  const options = { codePoints: selectCodePoints(["basic"], ""), allFeatures: true, hinting: true };
  const first = subset(font, options);
  for (let index = 0; index < 50; index++) assert.equal(subset(font, options).length, first.length);
});

test("WOFF and WOFF2 fonts can be opened and made", async () => {
  const font = await read("KaTeX_Main-Regular.ttf");
  const woff = await read("KaTeX_Main-Regular.woff");
  const woff2 = await read("KaTeX_Main-Regular.woff2");
  assert.equal(detectFont(woff), "woff");
  assert.equal(detectFont(woff2), "woff2");
  assert.deepEqual(fontCodePoints(unpackWoff(woff)), fontCodePoints(font));
  assert.deepEqual(fontCodePoints(await decompress(woff2)), fontCodePoints(font));
  const packed = await compress(subset(font, { codePoints: [65], allFeatures: false, hinting: false }));
  assert.equal(detectFont(packed), "woff2");
  assert.deepEqual(fontCodePoints(await decompress(packed)), [65]);
  subset(unpackWoff(woff), { codePoints: [65], allFeatures: false, hinting: false });
});

test("damaged fonts give an error", () => {
  assert.throws(() => subset(new Uint8Array(200), { codePoints: [65], allFeatures: false, hinting: false }));
});

test("Unicode ranges are parsed and formatted", () => {
  assert.deepEqual(parseUnicodeRange("U+41-43, U+20AC"), [65, 66, 67, 0x20ac]);
  assert.equal(parseUnicodeRange("U+4??").length, 256);
  assert.equal(formatUnicodeRange([65, 66, 67, 0x20ac]), "U+41-43, U+20AC");
  assert.throws(() => parseUnicodeRange("latin"), /not a Unicode range/);
  assert.throws(() => parseUnicodeRange("U+50-40"), /outside/);
});

test("Turkish letters are part of the Turkish set", () => {
  const codes = new Set(selectCodePoints(["basic", "turkish"], ""));
  for (const char of "ğüşiöçıĞÜŞİÖÇ₺âîû") assert.ok(codes.has(char.codePointAt(0)), char);
});
