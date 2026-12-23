import assert from "node:assert/strict";
import test from "node:test";
import { checkPassword, formatCrackTime, generatePassphrase, WORDLIST_SIZE } from "../src/lib/password-strength.ts";
import { randomIndex } from "../src/lib/random.ts";

test("the most common passwords are very weak", () => {
  for (const password of ["password", "123456", "qwerty", "letmein", "Password"]) {
    const result = checkPassword(password);
    assert.equal(result.score, 0, password);
    assert.ok(result.warnings.length, password);
  }
});

test("letter swaps, keyboard walks, sequences, and repeats are recognized", () => {
  const cases = [["p@ssw0rd", "common"], ["qwertyuiop", "keyboard"], ["abcdefgh", "sequence"], ["zzzzzzzzzz", "repeat"], ["19871987", "repeat"]];
  for (const [password, kind] of cases) {
    const result = checkPassword(password);
    assert.ok(result.matches.some((match) => match.kind === kind), `${password} → ${result.matches.map((m) => m.kind).join(",")}`);
    assert.ok(result.score <= 1, `${password} scored ${result.score}`);
  }
});

test("dates and personal details lower the score", () => {
  assert.ok(checkPassword("summer1987").matches.some((match) => match.kind === "date"));
  const plain = checkPassword("rubenhorse42!");
  const personal = checkPassword("rubenhorse42!", ["ruben"]);
  assert.ok(personal.log10Guesses < plain.log10Guesses);
  assert.ok(personal.matches.some((match) => match.note.includes("name")));
});

test("long random passwords and passphrases are strong", () => {
  assert.equal(checkPassword("k9#Vq2!xLm$7Tz@4").score, 4);
  const phrase = checkPassword("correct-horse-battery-staple-lantern");
  assert.ok(phrase.score >= 3, `score ${phrase.score}`);
  assert.ok(phrase.matches.filter((match) => match.kind === "word" || match.kind === "common").length >= 5, "the words are identified");
  assert.ok(phrase.matches.some((match) => match.kind === "separator"), "separators are recognized");
});

test("longer passwords never get easier", () => {
  let previous = 0;
  for (const password of ["Tr", "Tr0", "Tr0u", "Tr0ub", "Tr0ub4", "Tr0ub4d", "Tr0ub4d&", "Tr0ub4d&3x", "Tr0ub4d&3xQ9"]) {
    const { log10Guesses } = checkPassword(password);
    assert.ok(log10Guesses >= previous, password);
    previous = log10Guesses;
  }
});

test("crack times are formatted for people", () => {
  assert.equal(formatCrackTime(0.2), "instantly");
  assert.equal(formatCrackTime(1), "1 second");
  assert.equal(formatCrackTime(90), "2 minutes");
  assert.equal(formatCrackTime(86400 * 3), "3 days");
  assert.equal(formatCrackTime(3155760000 * 5000), "centuries+");
});

test("passphrases use the EFF list and report entropy", () => {
  assert.equal(WORDLIST_SIZE, 7776);
  const { passphrase, bits } = generatePassphrase({ words: 5, separator: "-", capitalize: true, addNumber: false });
  const words = passphrase.split("-");
  assert.equal(words.length, 5);
  assert.ok(words.every((word) => /^[A-Z][a-z-]+$/.test(word)), passphrase);
  assert.ok(Math.abs(bits - 5 * Math.log2(7776)) < 1e-9);
  const withNumber = generatePassphrase({ words: 4, separator: " ", capitalize: false, addNumber: true });
  assert.match(withNumber.passphrase, /\d/);
  assert.ok(withNumber.bits > 4 * Math.log2(7776));
});

test("random index is in range and roughly uniform", () => {
  const counts = new Array(6).fill(0);
  for (let index = 0; index < 6000; index++) counts[randomIndex(6)]++;
  assert.ok(counts.every((count) => count > 800 && count < 1200), counts.join(","));
});

test("very long input stays fast and finite", () => {
  const started = performance.now();
  const result = checkPassword("aB3$".repeat(5000));
  assert.ok(performance.now() - started < 1000);
  assert.ok(Number.isFinite(result.log10Guesses));
  assert.equal(result.score, 4);
});
