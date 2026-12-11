import assert from "node:assert/strict";
import test from "node:test";
import { analyzeText, countSentences, countSyllables, formatDuration, phraseFrequency, readingEaseLabel, splitWords, wordFrequency } from "../src/lib/text-stats.ts";

test("empty text has zero counts and no readability scores", () => {
  const stats = analyzeText("");
  assert.equal(stats.words, 0);
  assert.equal(stats.sentences, 0);
  assert.equal(stats.lines, 0);
  assert.equal(stats.paragraphs, 0);
  assert.equal(stats.fleschReadingEase, null);
  assert.equal(stats.readingSeconds, 0);
});

test("words, sentences, paragraphs, and lines are counted", () => {
  const text = "The cat sat on the mat. It was happy!\n\nThen it slept. Did it dream?\nMaybe.";
  const stats = analyzeText(text, "en");
  assert.equal(stats.words, 16);
  assert.equal(stats.sentences, 5);
  assert.equal(stats.paragraphs, 2);
  assert.equal(stats.lines, 4);
  assert.equal(stats.uniqueWords, 13);
  assert.equal(stats.characters, text.length);
  assert.equal(stats.charactersNoSpaces, text.replace(/\s/g, "").length);
});

test("contractions stay single words", () => {
  assert.deepEqual(splitWords("Don't stop, it's fine.", "en"), ["Don't", "stop", "it's", "fine"]);
});

test("non-Latin scripts and emoji are handled", () => {
  const stats = analyzeText("Merhaba dünya. Привет мир! 👋🏽", "tr");
  assert.equal(stats.words, 4);
  assert.equal(stats.sentences, 2);
  assert.ok(stats.graphemes < stats.characters, "the emoji with a skin tone is one grapheme but several UTF-16 units");
  assert.equal(stats.bytes, new TextEncoder().encode("Merhaba dünya. Привет мир! 👋🏽").length);
});

test("syllable estimates match common words", () => {
  for (const [word, expected] of [["cat", 1], ["table", 2], ["wonderful", 3], ["readability", 5], ["the", 1], ["created", 2], ["make", 1]]) {
    assert.equal(countSyllables(word), expected, word);
  }
});

test("readability scores follow the published formulas", () => {
  const simple = analyzeText("The cat sat. The dog ran. We had fun.", "en");
  const complex = analyzeText("Comprehensive institutional documentation necessitates considerable organizational deliberation regarding interdepartmental responsibilities.", "en");
  assert.ok(simple.fleschReadingEase > 90, `simple ease ${simple.fleschReadingEase}`);
  assert.ok(complex.fleschReadingEase < 0, `complex ease ${complex.fleschReadingEase}`);
  assert.ok(complex.fleschKincaidGrade > simple.fleschKincaidGrade);
  assert.ok(complex.gunningFog > simple.gunningFog);
  assert.equal(readingEaseLabel(95), "Very easy (age 11)");
  assert.equal(readingEaseLabel(10), "Very difficult (graduate)");
});

test("reading time uses 238 words per minute", () => {
  const text = Array.from({ length: 476 }, () => "word").join(" ") + ".";
  assert.equal(analyzeText(text).readingSeconds, 120);
  assert.equal(formatDuration(120), "2 min");
  assert.equal(formatDuration(45), "45 sec");
  assert.equal(formatDuration(3725), "1 h 2 min");
});

test("word frequency is case-insensitive and can hide stop words", () => {
  const text = "The API and the api. An API key! 2024 2024";
  assert.deepEqual(wordFrequency(text, { locale: "en" }).slice(0, 2), [{ word: "api", count: 3 }, { word: "the", count: 2 }]);
  const filtered = wordFrequency(text, { locale: "en", hideStopWords: true });
  assert.ok(!filtered.some((item) => item.word === "the"));
  assert.ok(!filtered.some((item) => item.word === "2024"), "numbers are skipped");
});

test("phrase frequency finds repeated pairs", () => {
  const phrases = phraseFrequency("open source tools are great. open source wins. the end", 2, "en");
  assert.deepEqual(phrases[0], { word: "open source", count: 2 });
  assert.equal(countSentences("One. Two. Three.", "en"), 3);
});
