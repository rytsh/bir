import assert from "node:assert/strict";
import test from "node:test";
import { ansi256Hex, parseSgr } from "../src/lib/ansi.ts";
import { advanceWinners, createBracket } from "../src/lib/bracket.ts";
import { appendInput, evaluateExpression } from "../src/lib/calculator.ts";
import { patternCss, patternImages } from "../src/lib/css-pattern.ts";
import { decodeCapacitorCode, encodeCapacitorCode, parseSI } from "../src/lib/electronics.ts";
import { decodeEntities, encodeEntities } from "../src/lib/html-entities.ts";
import { minifyHtml } from "../src/lib/html-minify.ts";
import { chooseAudioCodec, chooseVideoCodec } from "../src/lib/media-codecs.ts";
import { morseSteps } from "../src/lib/morse.ts";
import { toTableRows } from "../src/lib/table-rows.ts";
import { convertCase, titleCase } from "../src/lib/text-case.ts";
import { encodeConnectionData, generateShareURL, parseConnectionInput } from "../src/lib/webrtc.ts";

test("HTML entities handle emoji and are decoded once", () => {
  assert.equal(encodeEntities("é 🚀 <b>", true), "&#233; &#128640; &lt;b&gt;");
  assert.equal(decodeEntities("&#128640;&#x1F680;"), "🚀🚀");
  assert.equal(decodeEntities("&amp;lt;"), "&lt;");
  assert.equal(decodeEntities("&copy; &unknown;"), "&copy; &unknown;");
  assert.equal(decodeEntities("&copy;", () => "©"), "©");
  assert.equal(decodeEntities("&#x110000;"), "\ufffd");
  const text = `"Ğ" & 'x' 👩‍💻`;
  assert.equal(decodeEntities(encodeEntities(text, true)), text);
});

test("case conversion keeps word breaks from every style", () => {
  for (const input of ["user_first_name", "user-first-name", "userFirstName", "User first name", "USER_FIRST_NAME", "UserFirstName"]) {
    assert.equal(convertCase(input, "camel"), "userFirstName", input);
    assert.equal(convertCase(input, "pascal"), "UserFirstName", input);
    assert.equal(convertCase(input, "snake"), "user_first_name", input);
    assert.equal(convertCase(input, "kebab"), "user-first-name", input);
    assert.equal(convertCase(input, "constant"), "USER_FIRST_NAME", input);
  }
  assert.equal(convertCase("parseHTTPResponse", "snake"), "parse_http_response");
  assert.equal(convertCase("  first name\nlast name", "camel"), "  firstName\nlastName");
  assert.equal(titleCase("çok güzel DON'T"), "Çok Güzel Don't");
});

test("Morse playback uses standard gaps", () => {
  const steps = morseSteps("... / -");
  assert.deepEqual(steps.map(({ signal, units }) => (signal ? units : -units)), [1, -1, 1, -1, 1, -7, 3]);
  assert.equal(steps.at(-1).token, 2);
  assert.deepEqual(morseSteps(". .").map(({ units }) => units), [1, 3, 1]);
});

test("the calculator handles constants, powers, and angles", () => {
  assert.equal(evaluateExpression("-2^2"), -4);
  assert.equal(evaluateExpression("5!+10%3"), 121);
  assert.ok(Math.abs(evaluateExpression("sin(30)", "deg") - 0.5) < 1e-12);
  assert.equal(evaluateExpression("log(100)"), 2);
  assert.equal(evaluateExpression("ln(e)"), 1);
  assert.equal(evaluateExpression(appendInput("0", "pi")), Math.PI);
  assert.equal(appendInput("Error", "e"), "e");
  assert.equal(appendInput("0", "+"), "0+");
  assert.equal(appendInput("0", "00"), "0");
  assert.equal(appendInput("1", "00"), "100");
  assert.throws(() => evaluateExpression("1/0"));
  assert.throws(() => evaluateExpression("sin"));
});

test("brackets of every size have no empty first match", () => {
  for (let count = 2; count <= 33; count++) {
    const players = Array.from({ length: count }, (_, index) => `P${index + 1}`);
    const matches = createBracket(players);
    const first = matches.filter((match) => match.round === 1);
    assert.ok(first.every((match) => match.p1), String(count));
    assert.deepEqual(first.flatMap((match) => [match.p1, match.p2]).filter(Boolean), players);
    let played = 0;
    for (;;) {
      const next = matches.find((match) => match.p1 && match.p2 && !match.winner);
      if (!next) break;
      next.winner = next.p1;
      played++;
      advanceWinners(matches);
    }
    assert.equal(played, count - 1);
    assert.equal(matches.at(-1).winner, "P1");
  }
});

test("a changed result resets only the matches that depend on it", () => {
  const matches = createBracket(["A", "B", "C", "D"]);
  const [first, second, final] = matches;
  first.winner = "A";
  second.winner = "C";
  advanceWinners(matches);
  final.winner = "A";
  advanceWinners(matches);
  assert.equal(final.winner, "A");
  Object.assign(final, { score1: 2, score2: 1 });
  first.winner = "B";
  advanceWinners(matches);
  assert.deepEqual([final.p1, final.p2, final.winner, final.score1], ["B", "C", null, null]);
});

test("pattern CSS is valid for layers, opacity, and animation", () => {
  const base = { primaryColor: "#112233", secondaryColor: "#445566", backgroundColor: "#ffffff", size: 20, thickness: 4, angle: 45, opacity: 50, pixelGrid: [[true, false], [false, true]] };
  const types = ["stripes", "checkerboard", "grid", "dots", "zigzag", "noise", "isometric", "pixel-art"];
  for (const type of types) assert.ok(patternImages({ ...base, type }).every(({ image }) => /^(repeating-)?(linear|radial|conic)-gradient\(|^url\(/.test(image)), type);
  assert.match(patternImages({ ...base, type: "dots" })[0].image, /#11223380/);
  const css = patternCss(types.map((type) => ({ ...base, type })), { enabled: true, direction: "diagonal", speed: 5 });
  assert.match(css, /^@keyframes patternScroll \{\n {2}to [^\n]+\n\}\n\n\.container \{/);
  const count = (name) => new RegExp(`${name}: ([^;]+);`).exec(css.slice(css.indexOf(".container")))[1].split(",").length;
  assert.equal(count("background-position"), count("background-size"));
});

test("256-color and RGB codes are read", () => {
  assert.deepEqual(parseSgr("1;38;5;196;48;2;1;2;3"), [1, { target: "fg", hex: "#ff0000" }, { target: "bg", hex: "#010203" }]);
  assert.deepEqual(parseSgr("38:2::10:20:30"), [{ target: "fg", hex: "#0a141e" }]);
  assert.deepEqual(parseSgr(""), [0]);
  assert.equal(ansi256Hex(244), "#808080");
});

test("minified HTML keeps its text", () => {
  assert.equal(minifyHtml("<p>a = b  <b>c</b> d</p>\n<!-- x -->\n<div title=\"a  = b\"> e </div>"), '<p>a = b <b>c</b> d</p><div title="a  = b">e</div>');
  assert.equal(minifyHtml("<div>\n <pre> a\n  b </pre>\n</div>"), "<div><pre> a\n  b </pre></div>");
});

test("battery capacity accepts mAh", () => {
  assert.equal(parseSI("2500mAh"), 2.5);
  assert.equal(parseSI("2.5 Ah"), 2.5);
  assert.equal(parseSI("10mA"), 0.01);
  assert.equal(parseSI("3H"), 3);
});

test("a WebRTC answer is read from a link or raw text", () => {
  const data = { type: "answer", sdp: "v=0", candidates: [] };
  assert.equal(parseConnectionInput(generateShareURL(data, "https://1.tools/network/webrtc/")).sdp, "v=0");
  assert.equal(parseConnectionInput(` ${encodeConnectionData(data)} `).sdp, "v=0");
  assert.equal(parseConnectionInput("nonsense"), null);
});

test("capacitor codes cover large values", () => {
  assert.equal(encodeCapacitorCode(100e-6), "107");
  assert.equal(encodeCapacitorCode(100e-9), "104");
  assert.equal(encodeCapacitorCode(4.7e-12), "4R7");
  assert.equal(encodeCapacitorCode(1e-3), null);
  assert.ok(Math.abs(decodeCapacitorCode("107").farads - 100e-6) < 1e-12);
});

test("codecs fit the container", () => {
  assert.equal(chooseAudioCodec("webm", "aac"), "opus");
  assert.equal(chooseAudioCodec("mkv", "mp3"), "mp3");
  assert.equal(chooseAudioCodec("flv", "opus"), "aac");
  assert.equal(chooseVideoCodec("mp4", "auto"), "h264");
  assert.equal(chooseVideoCodec("webm", "h264"), "vp9");
  assert.equal(chooseVideoCodec("avi", "h264"), undefined);
});

test("table rows keep nested values and late columns", () => {
  assert.deepEqual(toTableRows([{ a: { b: 1 } }, { a: 2, c: [3] }]), { columns: ["a", "c"], rows: [{ a: '{"b":1}' }, { a: 2, c: "[3]" }] });
  assert.equal(toTableRows([1, 2]), null);
});
