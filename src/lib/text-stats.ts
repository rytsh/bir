/**
 * Text statistics: counts, reading time, readability, and word frequency.
 * Uses Intl.Segmenter when available so words and sentences are split
 * correctly for most languages, with a regex fallback.
 */

export interface TextStats {
  characters: number;
  charactersNoSpaces: number;
  graphemes: number;
  bytes: number;
  words: number;
  uniqueWords: number;
  sentences: number;
  paragraphs: number;
  lines: number;
  syllables: number;
  averageWordLength: number;
  averageSentenceLength: number;
  longestWord: string;
  readingSeconds: number;
  speakingSeconds: number;
  fleschReadingEase: number | null;
  fleschKincaidGrade: number | null;
  /** Share of words with 3+ syllables, used by the Gunning fog index. */
  complexWordRatio: number;
  gunningFog: number | null;
  colemanLiau: number | null;
}

export interface WordCount {
  word: string;
  count: number;
}

/** Common English function words, hidden from the frequency list on request. */
export const STOP_WORDS = new Set(
  "a about above after again against all am an and any are as at be because been before being below between both but by can could did do does doing down during each few for from further had has have having he her here hers herself him himself his how i if in into is it its itself just me more most my myself no nor not now of off on once only or other our ours ourselves out over own same she should so some such than that the their theirs them themselves then there these they this those through to too under until up very was we were what when where which while who whom why will with would you your yours yourself yourselves".split(" "),
);

const WORDS_PER_MINUTE_READING = 238;
const WORDS_PER_MINUTE_SPEAKING = 150;

type Segmenter = { segment(input: string): Iterable<{ segment: string; isWordLike?: boolean }> };

function segmenter(granularity: "word" | "sentence" | "grapheme", locale?: string): Segmenter | null {
  const Intl_ = Intl as unknown as { Segmenter?: new (locale?: string, options?: { granularity: string }) => Segmenter };
  return Intl_.Segmenter ? new Intl_.Segmenter(locale, { granularity }) : null;
}

export function splitWords(text: string, locale?: string): string[] {
  const words: string[] = [];
  const wordSegmenter = segmenter("word", locale);
  if (wordSegmenter) {
    for (const part of wordSegmenter.segment(text)) if (part.isWordLike) words.push(part.segment);
    return words;
  }
  return text.match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu) ?? [];
}

export function countSentences(text: string, locale?: string): number {
  if (!text.trim()) return 0;
  const sentenceSegmenter = segmenter("sentence", locale);
  const parts = sentenceSegmenter
    ? [...sentenceSegmenter.segment(text)].map((part) => part.segment)
    : text.split(/(?<=[.!?…。！？])\s+/);
  return parts.filter((part) => /[\p{L}\p{N}]/u.test(part)).length;
}

/** English syllable estimate; good enough for readability formulas. */
export function countSyllables(word: string): number {
  const clean = word.toLowerCase().replace(/[^a-z]/g, "");
  if (!clean) return 0;
  if (clean.length <= 3) return 1;
  const trimmed = clean.replace(/(?:[^laeiouy]es|[^laeiouytd]ed|[^laeiouy]e)$/, (ending) => ending[0]!).replace(/^y/, "");
  const groups = trimmed.match(/[aeiouy]{1,2}/g);
  return Math.max(1, groups?.length ?? 1);
}

function round(value: number, digits = 1): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

export function analyzeText(text: string, locale?: string): TextStats {
  const words = splitWords(text, locale);
  const lowerWords = words.map((word) => word.toLocaleLowerCase(locale));
  const sentences = countSentences(text, locale);
  const letters = words.reduce((sum, word) => sum + [...word].length, 0);
  const syllableCounts = words.map(countSyllables);
  const syllables = syllableCounts.reduce((sum, count) => sum + count, 0);
  const complexWords = syllableCounts.filter((count) => count >= 3).length;
  const graphemeSegmenter = segmenter("grapheme", locale);
  const graphemes = graphemeSegmenter ? [...graphemeSegmenter.segment(text)].length : [...text].length;
  const hasProse = words.length > 0 && sentences > 0;
  const wordsPerSentence = hasProse ? words.length / sentences : 0;
  const syllablesPerWord = words.length ? syllables / words.length : 0;
  const longestWord = words.reduce((longest, word) => ([...word].length > [...longest].length ? word : longest), "");

  return {
    characters: text.length,
    charactersNoSpaces: text.replace(/\s/g, "").length,
    graphemes,
    bytes: new TextEncoder().encode(text).length,
    words: words.length,
    uniqueWords: new Set(lowerWords).size,
    sentences,
    paragraphs: text.split(/\n\s*\n/).filter((block) => block.trim()).length,
    lines: text ? text.split(/\r\n|\r|\n/).length : 0,
    syllables,
    averageWordLength: words.length ? round(letters / words.length) : 0,
    averageSentenceLength: round(wordsPerSentence),
    longestWord,
    readingSeconds: Math.round((words.length / WORDS_PER_MINUTE_READING) * 60),
    speakingSeconds: Math.round((words.length / WORDS_PER_MINUTE_SPEAKING) * 60),
    fleschReadingEase: hasProse ? round(206.835 - 1.015 * wordsPerSentence - 84.6 * syllablesPerWord) : null,
    fleschKincaidGrade: hasProse ? round(0.39 * wordsPerSentence + 11.8 * syllablesPerWord - 15.59) : null,
    complexWordRatio: words.length ? complexWords / words.length : 0,
    gunningFog: hasProse ? round(0.4 * (wordsPerSentence + 100 * (complexWords / words.length))) : null,
    colemanLiau: hasProse ? round(0.0588 * ((letters / words.length) * 100) - 0.296 * ((sentences / words.length) * 100) - 15.8) : null,
  };
}

export function wordFrequency(text: string, options: { locale?: string; hideStopWords?: boolean; minLength?: number } = {}): WordCount[] {
  const counts = new Map<string, number>();
  for (const word of splitWords(text, options.locale)) {
    const key = word.toLocaleLowerCase(options.locale);
    if ([...key].length < (options.minLength ?? 1)) continue;
    if (options.hideStopWords && STOP_WORDS.has(key)) continue;
    if (/^\d+$/.test(key)) continue;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return [...counts].map(([word, count]) => ({ word, count })).sort((a, b) => b.count - a.count || a.word.localeCompare(b.word));
}

/** Counts word pairs, which often reveal repeated phrases. */
export function phraseFrequency(text: string, size = 2, locale?: string): WordCount[] {
  const words = splitWords(text, locale).map((word) => word.toLocaleLowerCase(locale));
  const counts = new Map<string, number>();
  for (let index = 0; index + size <= words.length; index++) {
    const phrase = words.slice(index, index + size);
    if (phrase.every((word) => STOP_WORDS.has(word))) continue;
    const key = phrase.join(" ");
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return [...counts].filter(([, count]) => count > 1).map(([word, count]) => ({ word, count })).sort((a, b) => b.count - a.count || a.word.localeCompare(b.word));
}

export function formatDuration(seconds: number): string {
  if (seconds < 60) return `${seconds} sec`;
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  if (minutes < 60) return rest ? `${minutes} min ${rest} sec` : `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  return `${hours} h ${minutes % 60} min`;
}

export function readingEaseLabel(score: number): string {
  if (score >= 90) return "Very easy (age 11)";
  if (score >= 80) return "Easy";
  if (score >= 70) return "Fairly easy";
  if (score >= 60) return "Plain English (age 13–15)";
  if (score >= 50) return "Fairly difficult";
  if (score >= 30) return "Difficult (college)";
  return "Very difficult (graduate)";
}

/** Common length limits, so writers can see at a glance what fits. */
export const LENGTH_LIMITS: { label: string; limit: number; unit: "characters" | "words" }[] = [
  { label: "SMS segment", limit: 160, unit: "characters" },
  { label: "Meta description", limit: 160, unit: "characters" },
  { label: "Page title (SEO)", limit: 60, unit: "characters" },
  { label: "X / Twitter post", limit: 280, unit: "characters" },
  { label: "Bluesky post", limit: 300, unit: "characters" },
  { label: "Threads post", limit: 500, unit: "characters" },
  { label: "LinkedIn post", limit: 3000, unit: "characters" },
  { label: "Git commit subject", limit: 50, unit: "characters" },
];
