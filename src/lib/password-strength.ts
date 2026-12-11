/**
 * Password strength estimation and passphrase generation.
 *
 * The estimate follows the zxcvbn idea in a smaller form: a password is split
 * into the cheapest sequence of recognizable patterns (common passwords,
 * dictionary words, keyboard walks, sequences, repeats, dates) and the
 * number of guesses an attacker needs is the product of each part's guesses.
 * Unmatched characters are charged by character class.
 */

import { commonPasswords } from "./data/common-passwords.ts";
import { effWordlist } from "./data/eff-wordlist.ts";

export type PatternKind = "common" | "word" | "keyboard" | "sequence" | "repeat" | "date" | "separator" | "brute";

export interface PasswordMatch {
  kind: PatternKind;
  token: string;
  start: number;
  end: number;
  guesses: number;
  note: string;
}

export interface CrackTime {
  label: string;
  guessesPerSecond: number;
  seconds: number;
}

export interface StrengthResult {
  guesses: number;
  log10Guesses: number;
  bits: number;
  score: 0 | 1 | 2 | 3 | 4;
  label: string;
  matches: PasswordMatch[];
  crackTimes: CrackTime[];
  warnings: string[];
  suggestions: string[];
}

const commonRank = new Map<string, number>();
commonPasswords.forEach((password, index) => {
  const key = password.toLowerCase();
  if (!commonRank.has(key)) commonRank.set(key, index + 1);
});
const dictionaryRank = new Map<string, number>();
effWordlist.forEach((word, index) => dictionaryRank.set(word, index + 1));

const LEET: Record<string, string> = { "4": "a", "@": "a", "8": "b", "(": "c", "3": "e", "6": "g", "1": "l", "!": "i", "0": "o", "$": "s", "5": "s", "7": "t", "+": "t", "2": "z" };

const KEYBOARD_ROWS = ["`1234567890-=", "qwertyuiop[]\\", "asdfghjkl;'", "zxcvbnm,./", "1234567890", "qwertzuiop", "asdfghjkl", "yxcvbnm", "azertyuiop", "qsdfghjklm", "wxcvbn"];

export const ATTACK_SCENARIOS: { label: string; guessesPerSecond: number }[] = [
  { label: "Online, rate limited (100/hour)", guessesPerSecond: 100 / 3600 },
  { label: "Online, no rate limit (10/s)", guessesPerSecond: 10 },
  { label: "Offline, slow hash like bcrypt (10k/s)", guessesPerSecond: 1e4 },
  { label: "Offline, fast hash like MD5 on GPUs (10B/s)", guessesPerSecond: 1e10 },
];

function deLeet(text: string): string {
  return [...text].map((char) => LEET[char] ?? char).join("");
}

function charsetSize(token: string): number {
  let size = 0;
  if (/[a-z]/.test(token)) size += 26;
  if (/[A-Z]/.test(token)) size += 26;
  if (/[0-9]/.test(token)) size += 10;
  if (/[^a-zA-Z0-9]/.test(token)) size += 33;
  if ([...token].some((char) => char.charCodeAt(0) > 127)) size += 100;
  return Math.max(size, 10);
}

/** Extra guesses for capitalization variants of a dictionary token. */
function caseVariations(token: string): number {
  if (token === token.toLowerCase()) return 1;
  if (/^[A-Z][^A-Z]+$/.test(token) || /^[^A-Z]+[A-Z]$/.test(token) || token === token.toUpperCase()) return 2;
  const upper = [...token].filter((char) => /[A-Z]/.test(char)).length;
  const lower = [...token].filter((char) => /[a-z]/.test(char)).length;
  let variations = 0;
  for (let index = 1; index <= Math.min(upper, lower); index++) variations += binomial(upper + lower, index);
  return Math.max(variations, 2);
}

function binomial(n: number, k: number): number {
  let result = 1;
  for (let index = 1; index <= k; index++) result = (result * (n - k + index)) / index;
  return result;
}

function dictionaryMatches(password: string): PasswordMatch[] {
  const matches: PasswordMatch[] = [];
  const lower = password.toLowerCase();
  const unleeted = deLeet(lower);
  for (let start = 0; start < password.length; start++) {
    for (let end = start + 3; end <= Math.min(password.length, start + 24); end++) {
      const token = password.slice(start, end);
      for (const [candidate, leet] of [[lower.slice(start, end), false], [unleeted.slice(start, end), true]] as const) {
        if (leet && candidate === lower.slice(start, end)) continue;
        const leetFactor = leet ? 2 ** [...token].filter((char) => LEET[char]).length : 1;
        const rank = commonRank.get(candidate);
        if (rank) {
          matches.push({ kind: "common", token, start, end, guesses: rank * caseVariations(token) * leetFactor, note: `#${rank.toLocaleString()} most common password${leet ? " with letter swaps" : ""}` });
        }
        const word = dictionaryRank.get(candidate);
        if (word && end - start >= 4) {
          matches.push({ kind: "word", token, start, end, guesses: 7776 * caseVariations(token) * leetFactor, note: `Dictionary word${leet ? " with letter swaps" : ""}` });
        }
        const reversed = [...candidate].reverse().join("");
        const reversedRank = commonRank.get(reversed);
        if (reversedRank && reversed !== candidate) {
          matches.push({ kind: "common", token, start, end, guesses: reversedRank * 2 * caseVariations(token) * leetFactor, note: "Common password written backwards" });
        }
      }
    }
  }
  return matches;
}

function keyboardMatches(password: string): PasswordMatch[] {
  const matches: PasswordMatch[] = [];
  const lower = password.toLowerCase();
  let start = 0;
  while (start < lower.length - 2) {
    let end = start + 1;
    const adjacent = (a: string, b: string): boolean =>
      KEYBOARD_ROWS.some((row) => {
        const index = row.indexOf(a);
        return index >= 0 && (row[index + 1] === b || row[index - 1] === b);
      });
    while (end < lower.length && adjacent(lower[end - 1]!, lower[end]!)) end++;
    if (end - start >= 4) {
      const token = password.slice(start, end);
      matches.push({ kind: "keyboard", token, start, end, guesses: 40 * (end - start) * caseVariations(token), note: "Keys next to each other on the keyboard" });
      start = end;
    } else start++;
  }
  return matches;
}

function sequenceMatches(password: string): PasswordMatch[] {
  const matches: PasswordMatch[] = [];
  let start = 0;
  while (start < password.length - 2) {
    const delta = password.charCodeAt(start + 1) - password.charCodeAt(start);
    let end = start + 1;
    if (Math.abs(delta) === 1 || Math.abs(delta) === 2) {
      while (end < password.length && password.charCodeAt(end) - password.charCodeAt(end - 1) === delta) end++;
    }
    if (end - start >= 3) {
      const token = password.slice(start, end);
      const base = /^[0-9]/.test(token) ? 10 : /^[a-z]/i.test(token) ? 26 : 50;
      matches.push({ kind: "sequence", token, start, end, guesses: base * (end - start) * (delta < 0 ? 2 : 1), note: delta > 0 ? "Sequence like abc or 123" : "Reverse sequence like cba or 321" });
      start = end;
    } else start++;
  }
  return matches;
}

function repeatMatches(password: string): PasswordMatch[] {
  const matches: PasswordMatch[] = [];
  const pattern = /(.+?)\1+/g;
  for (const match of password.matchAll(pattern)) {
    if (match[0].length < 3) continue;
    const unit = match[1]!;
    const count = match[0].length / unit.length;
    const unitGuesses = unit.length === 1 ? charsetSize(unit) : Math.min(charsetSize(unit) ** unit.length, estimate(unit).guesses);
    matches.push({ kind: "repeat", token: match[0], start: match.index!, end: match.index! + match[0].length, guesses: unitGuesses * count, note: `"${unit}" repeated ${count} times` });
  }
  return matches;
}

function dateMatches(password: string): PasswordMatch[] {
  const matches: PasswordMatch[] = [];
  const patterns = [/(19|20)\d{2}/g, /\d{1,2}[./-]\d{1,2}[./-](\d{2}|\d{4})/g, /(0[1-9]|[12]\d|3[01])(0[1-9]|1[0-2])((19|20)?\d{2})/g];
  for (const pattern of patterns) {
    for (const match of password.matchAll(pattern)) {
      const isYear = match[0].length === 4;
      matches.push({ kind: "date", token: match[0], start: match.index!, end: match.index! + match[0].length, guesses: isYear ? 120 : 365 * 120, note: isYear ? "Looks like a year" : "Looks like a date" });
    }
  }
  return matches;
}

function separatorMatches(password: string): PasswordMatch[] {
  return [...password.matchAll(/[-_ .,+]/g)].map((match) => ({ kind: "separator" as const, token: match[0], start: match.index!, end: match.index! + 1, guesses: 6, note: "Word separator" }));
}

function bruteGuesses(token: string): number {
  // Capped so very long passwords stay finite; 1e300 is far beyond any attack.
  return Math.min(charsetSize(token) ** token.length, 1e300);
}

/** Finds the cheapest way to cover the password with matches and brute-force gaps. */
function estimate(password: string, candidates?: PasswordMatch[]): { guesses: number; matches: PasswordMatch[] } {
  const length = password.length;
  if (!length) return { guesses: 1, matches: [] };
  const all = candidates ?? [];
  const best: { log: number; matches: PasswordMatch[] }[] = Array.from({ length: length + 1 }, () => ({ log: Infinity, matches: [] }));
  best[0] = { log: 0, matches: [] };
  for (let end = 1; end <= length; end++) {
    // Patterns are at most 24 characters long, so longer gaps never beat a split brute-force run.
    for (let start = Math.max(0, end - 32); start < end; start++) {
      const prior = best[start]!;
      if (prior.log === Infinity) continue;
      const token = password.slice(start, end);
      const brute: PasswordMatch = { kind: "brute", token, start, end, guesses: bruteGuesses(token), note: "Random characters" };
      const options = [brute, ...all.filter((match) => match.start === start && match.end === end)];
      for (const option of options) {
        // Each extra part adds a small cost for the attacker having to try combinations.
        const log = prior.log + Math.log10(Math.max(option.guesses, 1)) + (prior.matches.length ? 0.3 : 0);
        if (log < best[end]!.log) best[end] = { log, matches: [...prior.matches, option] };
      }
    }
  }
  const result = best[length]!;
  const merged: PasswordMatch[] = [];
  for (const match of result.matches) {
    const previous = merged.at(-1);
    if (previous && previous.kind === "brute" && match.kind === "brute") {
      const token = previous.token + match.token;
      merged[merged.length - 1] = { ...previous, token, end: match.end, guesses: bruteGuesses(token) };
    } else merged.push(match);
  }
  return { guesses: 10 ** result.log, matches: merged };
}

/** Longer input is analyzed only up to this length; the rest is charged as random characters. */
export const MAX_ANALYZED_LENGTH = 128;

export function checkPassword(fullPassword: string, userInputs: string[] = []): StrengthResult {
  const password = fullPassword.slice(0, MAX_ANALYZED_LENGTH);
  const lowered = password.toLowerCase();
  const custom: PasswordMatch[] = [];
  for (const input of userInputs.map((value) => value.trim().toLowerCase()).filter((value) => value.length >= 3)) {
    let index = lowered.indexOf(input);
    while (index >= 0) {
      custom.push({ kind: "common", token: password.slice(index, index + input.length), start: index, end: index + input.length, guesses: 2 * caseVariations(password.slice(index, index + input.length)), note: "Contains your name, email, or site" });
      index = lowered.indexOf(input, index + 1);
    }
  }
  const candidates = [...dictionaryMatches(password), ...keyboardMatches(password), ...sequenceMatches(password), ...repeatMatches(password), ...dateMatches(password), ...separatorMatches(password), ...custom];
  const estimated = estimate(password, candidates);
  const rest = fullPassword.slice(MAX_ANALYZED_LENGTH);
  const guesses = Math.min(rest ? estimated.guesses * bruteGuesses(rest) : estimated.guesses, 1e300);
  const matches = rest ? [...estimated.matches, { kind: "brute" as const, token: rest, start: MAX_ANALYZED_LENGTH, end: fullPassword.length, guesses: bruteGuesses(rest), note: "Random characters" }] : estimated.matches;
  const log10Guesses = Math.log10(Math.max(guesses, 1));
  const score = (log10Guesses < 3 ? 0 : log10Guesses < 6 ? 1 : log10Guesses < 8 ? 2 : log10Guesses < 10 ? 3 : 4) as StrengthResult["score"];
  const warnings: string[] = [];
  const suggestions: string[] = [];
  const kinds = new Set(matches.map((match) => match.kind));
  if (matches.some((match) => match.kind === "common" && match.note.startsWith("#") && match.token.length === password.length)) warnings.push("This is one of the most common passwords. Attackers try it first.");
  else if (kinds.has("common")) warnings.push("Part of this password is a common password or personal detail.");
  if (kinds.has("keyboard")) warnings.push("Keyboard patterns like qwerty are easy to guess.");
  if (kinds.has("sequence")) warnings.push("Sequences like abc or 1234 are easy to guess.");
  if (kinds.has("repeat")) warnings.push("Repeated characters add little strength.");
  if (kinds.has("date")) warnings.push("Dates and years are easy to guess, especially birthdays.");
  if (fullPassword.length && fullPassword.length < 12) suggestions.push("Use at least 12 characters, or a passphrase of 4 to 6 random words.");
  if (score < 3) suggestions.push("Add more words or characters rather than swapping letters for symbols. Swaps like a → @ are well known.");
  if (score >= 3 && !kinds.has("common")) suggestions.push("Use a password manager so every site gets a different password.");
  return {
    guesses,
    log10Guesses,
    bits: Math.log2(Math.max(guesses, 1)),
    score,
    label: ["Very weak", "Weak", "Fair", "Strong", "Very strong"][score]!,
    matches,
    crackTimes: ATTACK_SCENARIOS.map((scenario) => ({ ...scenario, seconds: guesses / 2 / scenario.guessesPerSecond })),
    warnings,
    suggestions,
  };
}

export function formatCrackTime(seconds: number): string {
  if (seconds < 1) return "instantly";
  const units: [string, number][] = [["second", 1], ["minute", 60], ["hour", 3600], ["day", 86400], ["month", 2629800], ["year", 31557600], ["century", 3155760000]];
  let unit = units[0]!;
  for (const candidate of units) if (seconds >= candidate[1]) unit = candidate;
  const value = seconds / unit[1];
  if (unit[0] === "century" && value >= 100) return "centuries+";
  const rounded = Math.round(value);
  const plural = unit[0] === "century" ? "centuries" : `${unit[0]}s`;
  return `${rounded} ${rounded === 1 ? unit[0] : plural}`;
}

// ---------------------------------------------------------------------------
// Passphrases
// ---------------------------------------------------------------------------

export interface PassphraseOptions {
  words: number;
  separator: string;
  capitalize: boolean;
  addNumber: boolean;
}

/** Unbiased random integer in [0, max) from crypto.getRandomValues. */
export function randomIndex(max: number): number {
  const limit = Math.floor(0x100000000 / max) * max;
  const buffer = new Uint32Array(1);
  do crypto.getRandomValues(buffer);
  while (buffer[0]! >= limit);
  return buffer[0]! % max;
}

export function generatePassphrase(options: PassphraseOptions): { passphrase: string; bits: number } {
  const words = Array.from({ length: options.words }, () => {
    const word = effWordlist[randomIndex(effWordlist.length)]!;
    return options.capitalize ? word[0]!.toUpperCase() + word.slice(1) : word;
  });
  let bits = options.words * Math.log2(effWordlist.length);
  if (options.addNumber) {
    const position = randomIndex(words.length);
    words[position] = `${words[position]}${randomIndex(10)}`;
    bits += Math.log2(10 * words.length);
  }
  return { passphrase: words.join(options.separator), bits };
}

export const WORDLIST_SIZE = effWordlist.length;
