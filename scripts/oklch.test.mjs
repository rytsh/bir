import assert from "node:assert/strict";
import test from "node:test";
import { formatOklch, oklchToRgb, parseOklch, rgbToOklch } from "../src/lib/oklch.ts";

test("known colors", () => {
  assert.equal(formatOklch(rgbToOklch({ r: 255, g: 0, b: 0 })), "oklch(62.8% 0.2577 29.23)");
  assert.equal(formatOklch(rgbToOklch({ r: 255, g: 255, b: 255 }), 50), "oklch(100% 0 0 / 50%)");
});

test("sRGB colors survive a round trip", () => {
  for (let r = 0; r < 256; r += 51) for (let g = 0; g < 256; g += 51) for (let b = 0; b < 256; b += 51) {
    const { color } = parseOklch(formatOklch(rgbToOklch({ r, g, b })));
    assert.deepEqual(oklchToRgb(color), { rgb: { r, g, b }, clipped: false });
  }
});

test("parsing and colors outside sRGB", () => {
  assert.deepEqual(parseOklch("oklch(0.5 50% -90deg / .5)"), { color: { l: 0.5, c: 0.2, h: 270 }, alpha: 50 });
  assert.equal(parseOklch("oklch(0.5 0.1)"), null);
  assert.equal(oklchToRgb({ l: 0.7, c: 0.37, h: 150 }).clipped, true);
});
