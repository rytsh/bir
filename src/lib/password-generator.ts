import { randomIndex } from "./random.ts";

export type OutputFormat = "characters" | "passphrase" | "pattern" | "hex" | "base64" | "base64url";
export type WordCase = "capitalize" | "lower" | "upper";
export type CharacterType = "lower" | "upper" | "digits" | "special" | "custom";

export interface PasswordSettings {
  format: OutputFormat;
  length: number;
  bytes: number;
  count: number;
  types: Record<CharacterType, boolean>;
  min: Record<CharacterType, number>;
  customChars: string;
  excludeChars: string;
  excludeSimilar: boolean;
  words: number;
  separator: string;
  wordCase: WordCase;
  addNumber: boolean;
  pattern: string;
}

export const FORMATS: { value: OutputFormat; label: string }[] = [
  { value: "characters", label: "Characters" },
  { value: "passphrase", label: "Passphrase" },
  { value: "pattern", label: "Pattern" },
  { value: "hex", label: "Hex" },
  { value: "base64", label: "Base64" },
  { value: "base64url", label: "Base64url" },
];

export const WORD_CASES: { value: WordCase; label: string }[] = [
  { value: "capitalize", label: "Capitalize" },
  { value: "lower", label: "lowercase" },
  { value: "upper", label: "UPPERCASE" },
];

export const CHARACTER_TYPES: { key: CharacterType; label: string; name: string }[] = [
  { key: "lower", label: "Lowercase (a-z)", name: "Lowercase" },
  { key: "upper", label: "Uppercase (A-Z)", name: "Uppercase" },
  { key: "digits", label: "Digits (0-9)", name: "Digits" },
  { key: "special", label: "Special (!@#$%...)", name: "Special" },
  { key: "custom", label: "Custom", name: "Custom" },
];

export const MAX_LENGTH = 1024;
export const MAX_COUNT = 1000;
export const MIN_WORDS = 3;
export const MAX_WORDS = 12;
export const EFF_WORDLIST_SIZE = 7776;

const LOWERCASE = "abcdefghijklmnopqrstuvwxyz";
const UPPERCASE = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const DIGITS = "0123456789";
const SPECIAL = "`~!@#$%^&*()-=_+[]{}|;':\",./<>?";
const SIMILAR = "0O1lI";

const PATTERN_SETS: Record<string, string> = {
  A: UPPERCASE,
  a: LOWERCASE,
  "9": DIGITS,
  "*": LOWERCASE + UPPERCASE + DIGITS,
  "#": SPECIAL,
};

export function defaultSettings(): PasswordSettings {
  return {
    format: "characters",
    length: 16,
    bytes: 32,
    count: 1,
    types: { lower: true, upper: true, digits: true, special: true, custom: false },
    min: { lower: 0, upper: 0, digits: 1, special: 1, custom: 0 },
    customChars: "",
    excludeChars: "",
    excludeSimilar: false,
    words: 5,
    separator: "-",
    wordCase: "capitalize",
    addNumber: false,
    pattern: "AAAA-9999-aaaa",
  };
}

function mergeStored<T extends object>(defaults: T, stored: unknown): T {
  if (typeof stored !== "object" || stored === null) return defaults;
  const result = { ...defaults };
  for (const key of Object.keys(defaults) as (keyof T)[]) {
    const value = (stored as Partial<T>)[key];
    const fallback = defaults[key];
    if (typeof fallback === "object" && fallback !== null) result[key] = mergeStored(fallback, value);
    else if (typeof value === typeof fallback) result[key] = value as T[keyof T];
  }
  return result;
}

/** Restores saved settings, falling back to the default for anything missing or invalid. */
export function parseSettings(json: string | null): PasswordSettings {
  const defaults = defaultSettings();
  if (!json) return defaults;
  try {
    const settings = mergeStored(defaults, JSON.parse(json));
    if (!FORMATS.some(({ value }) => value === settings.format)) settings.format = defaults.format;
    if (!WORD_CASES.some(({ value }) => value === settings.wordCase)) settings.wordCase = defaults.wordCase;
    return settings;
  } catch {
    return defaults;
  }
}

// Cleared number inputs are bound as null or undefined
const toInteger = (value: number | null | undefined): number => Math.floor(Number(value) || 0);

const clamp = (value: number, min: number, max: number): number => Math.min(Math.max(min, value), max);

export const getCount = (settings: PasswordSettings): number => clamp(toInteger(settings.count), 1, MAX_COUNT);

export const getWordCount = (settings: PasswordSettings): number => clamp(toInteger(settings.words), MIN_WORDS, MAX_WORDS);

function getSize(value: number, label: string): number {
  const size = toInteger(value);
  if (size < 1 || size > MAX_LENGTH) throw new Error(`${label} must be between 1 and ${MAX_LENGTH}.`);
  return size;
}

function characterSet(chars: string, settings: PasswordSettings): string[] {
  const exclude = new Set(settings.excludeChars + (settings.excludeSimilar ? SIMILAR : ""));
  return [...new Set(chars)].filter((char) => !exclude.has(char));
}

/** The characters each position is drawn from, before shuffling. */
function characterSlots(settings: PasswordSettings): string[][] {
  const length = getSize(settings.length, "Length");
  const sources: Record<CharacterType, string> = {
    lower: LOWERCASE,
    upper: UPPERCASE,
    digits: DIGITS,
    special: SPECIAL,
    custom: settings.customChars,
  };
  const slots: string[][] = [];
  const all = new Set<string>();
  let required = 0;

  for (const { key, name } of CHARACTER_TYPES) {
    if (!settings.types[key]) continue;
    const chars = characterSet(sources[key], settings);
    chars.forEach((char) => all.add(char));
    const min = Math.max(0, toInteger(settings.min[key]));
    if (min > 0 && chars.length === 0) {
      throw new Error(`Cannot meet the ${name} minimum: no characters are available.`);
    }
    required += min;
    if (required > length) {
      throw new Error(`Length ${length} is too short for the minimum requirements.`);
    }
    for (let index = 0; index < min; index++) slots.push(chars);
  }

  if (all.size === 0) {
    throw new Error("No characters available. Enable at least one character type.");
  }
  const pool = [...all];
  while (slots.length < length) slots.push(pool);
  return slots;
}

/** Literal characters become single-item slots; a backslash escapes the next character. */
function patternSlots(settings: PasswordSettings): string[][] {
  const chars = Array.from(settings.pattern);
  if (chars.length === 0) throw new Error("Enter a pattern.");
  if (chars.length > MAX_LENGTH) throw new Error(`Pattern must be at most ${MAX_LENGTH} characters.`);
  const slots: string[][] = [];
  for (let index = 0; index < chars.length; index++) {
    const char = chars[index]!;
    if (char === "\\" && index + 1 < chars.length) {
      slots.push([chars[++index]!]);
      continue;
    }
    if (!Object.hasOwn(PATTERN_SETS, char)) {
      slots.push([char]);
      continue;
    }
    const set = characterSet(PATTERN_SETS[char]!, settings);
    if (set.length === 0) throw new Error(`All characters for "${char}" are excluded.`);
    slots.push(set);
  }
  return slots;
}

const slotBits = (slots: string[][]): number => slots.reduce((sum, slot) => sum + Math.log2(slot.length), 0);

/**
 * Entropy in bits. For characters with minimums this is a lower bound, because
 * the shuffled positions are not counted. Throws when the settings are invalid.
 */
export function getEntropy(settings: PasswordSettings): number {
  switch (settings.format) {
    case "characters":
      return slotBits(characterSlots(settings));
    case "pattern":
      return slotBits(patternSlots(settings));
    case "hex":
      return getSize(settings.length, "Length") * 4;
    case "base64":
    case "base64url":
      return getSize(settings.bytes, "Bytes") * 8;
    case "passphrase": {
      const words = getWordCount(settings);
      return words * Math.log2(EFF_WORDLIST_SIZE) + (settings.addNumber ? Math.log2(10 * words) : 0);
    }
  }
}

const pick = (slot: string[]): string => slot[randomIndex(slot.length)]!;

const randomBytes = (size: number): Uint8Array => crypto.getRandomValues(new Uint8Array(size));

function generateCharacters(slots: string[][]): string {
  const password = slots.map(pick);
  for (let i = password.length - 1; i > 0; i--) {
    const j = randomIndex(i + 1);
    [password[i], password[j]] = [password[j]!, password[i]!];
  }
  return password.join("");
}

function generateHex(length: number): string {
  return Array.from(randomBytes(Math.ceil(length / 2)), (byte) => byte.toString(16).padStart(2, "0"))
    .join("")
    .slice(0, length);
}

function generateBase64(size: number, urlSafe: boolean): string {
  const base64 = btoa(String.fromCharCode(...randomBytes(size)));
  return urlSafe ? base64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "") : base64;
}

export async function generatePasswords(settings: PasswordSettings): Promise<string[]> {
  const repeat = (generate: () => string): string[] => Array.from({ length: getCount(settings) }, generate);

  switch (settings.format) {
    case "characters": {
      const slots = characterSlots(settings);
      return repeat(() => generateCharacters(slots));
    }
    case "pattern": {
      const slots = patternSlots(settings);
      return repeat(() => slots.map(pick).join(""));
    }
    case "hex": {
      const length = getSize(settings.length, "Length");
      return repeat(() => generateHex(length));
    }
    case "base64":
    case "base64url": {
      const size = getSize(settings.bytes, "Bytes");
      return repeat(() => generateBase64(size, settings.format === "base64url"));
    }
    case "passphrase": {
      const { separator, wordCase, addNumber } = settings;
      const options = { words: getWordCount(settings), separator, capitalize: wordCase === "capitalize", addNumber };
      // Loaded on demand because the wordlists are large
      const { generatePassphrase } = await import("./password-strength.ts");
      return repeat(() => {
        const { passphrase } = generatePassphrase(options);
        return wordCase === "upper" ? passphrase.toUpperCase() : passphrase;
      });
    }
  }
}

export function toCsv(passwords: string[]): string {
  return ["password", ...passwords.map((value) => `"${value.replace(/"/g, '""')}"`)].join("\r\n") + "\r\n";
}
