export type IdKind = "card" | "iban" | "tckn" | "vkn" | "imei";

export interface IdDetail {
  label: string;
  value: string;
}

export interface IdResult {
  kind: IdKind;
  valid: boolean;
  /** Input without spaces and separators. */
  cleaned: string;
  formatted: string;
  /** Why the number is not valid. */
  problem: string;
  /** The same number with correct check digits, when that can be calculated. */
  corrected: string;
  details: IdDetail[];
}

export const ID_KINDS: Record<IdKind, { label: string; placeholder: string; sample: string }> = {
  card: { label: "Card", placeholder: "4111 1111 1111 1111", sample: "4111 1111 1111 1111" },
  iban: { label: "IBAN", placeholder: "TR33 0006 1005 1978 6457 8413 26", sample: "TR33 0006 1005 1978 6457 8413 26" },
  tckn: { label: "TCKN", placeholder: "11 digits", sample: "10000000146" },
  vkn: { label: "VKN", placeholder: "10 digits", sample: "1234567890" },
  imei: { label: "IMEI", placeholder: "15 digits", sample: "49-015420-323751-8" },
};

// ---------------------------------------------------------------------------
// Luhn
// ---------------------------------------------------------------------------

/** Check digit to append to the digits. */
export function luhnDigit(digits: string): number {
  let sum = 0;
  for (let index = 0; index < digits.length; index++) {
    const digit = Number(digits[digits.length - 1 - index]);
    const value = index % 2 === 0 ? digit * 2 : digit;
    sum += value > 9 ? value - 9 : value;
  }
  return (10 - (sum % 10)) % 10;
}

export const luhnValid = (digits: string): boolean => /^\d{2,}$/.test(digits) && luhnDigit(digits.slice(0, -1)) === Number(digits.at(-1));

const CARD_PATTERNS: { name: string; pattern: RegExp }[] = [
  { name: "Visa", pattern: /^4(\d{12}|\d{15}|\d{18})$/ },
  { name: "Mastercard", pattern: /^(5[1-5]\d{2}|222[1-9]|22[3-9]\d|2[3-6]\d{2}|27[01]\d|2720)\d{12}$/ },
  { name: "American Express", pattern: /^3[47]\d{13}$/ },
  { name: "Troy", pattern: /^9792\d{12}$/ },
  { name: "Discover", pattern: /^(6011|64[4-9]\d|65\d{2})\d{12,15}$/ },
  { name: "JCB", pattern: /^35(2[89]|[3-8]\d)\d{12,15}$/ },
  { name: "Diners Club", pattern: /^3(0[0-5]|[68]\d|9\d)\d{11,16}$/ },
  { name: "UnionPay", pattern: /^62\d{14,17}$/ },
  { name: "Mir", pattern: /^220[0-4]\d{12,15}$/ },
  { name: "RuPay", pattern: /^(60|81|82|508)\d{12,16}$/ },
  { name: "Verve", pattern: /^(506[01]|507[89]|6500)\d{12,15}$/ },
  { name: "Maestro", pattern: /^(5018|5020|5038|5893|6304|6759|676[1-3])\d{8,15}$/ },
  { name: "Dankort", pattern: /^(5019|4571)\d{12}$/ },
  { name: "UATP", pattern: /^1\d{14}$/ },
  { name: "Napas", pattern: /^9704\d{12,15}$/ },
  { name: "Uzcard", pattern: /^(8600|5614)\d{12}$/ },
  { name: "HUMO", pattern: /^9860\d{12}$/ },
];

export const cardNetwork = (digits: string): string => CARD_PATTERNS.find(({ pattern }) => pattern.test(digits))?.name ?? "";

// ---------------------------------------------------------------------------
// IBAN
// ---------------------------------------------------------------------------

/** Total length per country, from the SWIFT IBAN registry. */
const IBAN_LENGTHS: Record<string, number> = {
  AD: 24, AE: 23, AL: 28, AT: 20, AZ: 28, BA: 20, BE: 16, BG: 22, BH: 22, BI: 27, BR: 29, BY: 28, CH: 21, CR: 22, CY: 28, CZ: 24,
  DE: 22, DJ: 27, DK: 18, DO: 28, EE: 20, EG: 29, ES: 24, FI: 18, FK: 18, FO: 18, FR: 27, GB: 22, GE: 22, GI: 23, GL: 18, GR: 27, GT: 28,
  HN: 28, HR: 21, HU: 28, IE: 22, IL: 23, IQ: 23, IS: 26, IT: 27, JO: 30, KW: 30, KZ: 20, LB: 28, LC: 32, LI: 21, LT: 20, LU: 20, LV: 21,
  LY: 25, MC: 27, MD: 24, ME: 22, MK: 19, MN: 20, MR: 27, MT: 31, MU: 30, NI: 28, NL: 18, NO: 15, OM: 23, PK: 24, PL: 28, PS: 29, PT: 25,
  QA: 29, RO: 24, RS: 22, RU: 33, SA: 24, SC: 31, SD: 18, SE: 24, SI: 19, SK: 24, SM: 27, SO: 23, ST: 25, SV: 28, TL: 23, TN: 24, TR: 26,
  UA: 29, VA: 22, VG: 24, XK: 20, YE: 30,
};

const TURKISH_BANKS: Record<string, string> = {
  "00001": "T.C. Merkez Bankası",
  "00010": "Ziraat Bankası",
  "00012": "Halkbank",
  "00015": "VakıfBank",
  "00032": "TEB",
  "00046": "Akbank",
  "00059": "Şekerbank",
  "00062": "Garanti BBVA",
  "00064": "İş Bankası",
  "00067": "Yapı Kredi",
  "00099": "ING",
  "00103": "Fibabanka",
  "00111": "QNB",
  "00123": "HSBC",
  "00124": "Alternatif Bank",
  "00134": "DenizBank",
  "00135": "Anadolubank",
  "00146": "Odeabank",
  "00203": "Albaraka Türk",
  "00205": "Kuveyt Türk",
  "00206": "Türkiye Finans",
  "00209": "Ziraat Katılım",
  "00210": "Vakıf Katılım",
};

function mod97(iban: string): number {
  const text = (iban.slice(4) + iban.slice(0, 4)).replace(/[A-Z]/g, (letter) => String(letter.charCodeAt(0) - 55));
  let remainder = 0;
  for (const digit of text) remainder = (remainder * 10 + Number(digit)) % 97;
  return remainder;
}

export function ibanCheckDigits(country: string, account: string): string {
  return String(98 - mod97(`${country}00${account}`)).padStart(2, "0");
}

function countryName(code: string): string {
  try {
    return new Intl.DisplayNames(["en"], { type: "region" }).of(code) ?? code;
  } catch {
    return code;
  }
}

// ---------------------------------------------------------------------------
// Turkish identity and tax numbers
// ---------------------------------------------------------------------------

/** The last two digits for the first nine digits of a TCKN. */
export function tcknCheckDigits(nine: string): string {
  const digits = Array.from(nine, Number);
  const odd = digits[0] + digits[2] + digits[4] + digits[6] + digits[8];
  const even = digits[1] + digits[3] + digits[5] + digits[7];
  const tenth = (((odd * 7 - even) % 10) + 10) % 10;
  return `${tenth}${(odd + even + tenth) % 10}`;
}

/** The last digit for the first nine digits of a VKN. */
export function vknCheckDigit(nine: string): number {
  let sum = 0;
  for (let index = 0; index < 9; index++) {
    const shifted = (Number(nine[index]) + 9 - index) % 10;
    if (shifted === 0) continue;
    sum += (shifted * 2 ** (9 - index)) % 9 || 9;
  }
  return (10 - (sum % 10)) % 10;
}

// ---------------------------------------------------------------------------
// Checks
// ---------------------------------------------------------------------------

export const cleanId = (input: string): string => input.replace(/[\s.\-–/]/g, "").toLocaleUpperCase("en-US");

const groups = (text: string, size: number): string => text.match(new RegExp(`.{1,${size}}`, "g"))?.join(" ") ?? text;

export function detectKind(input: string): IdKind {
  const cleaned = cleanId(input).replace(/^IBAN:?/, "");
  if (/^[A-Z]{2}\d{2}/.test(cleaned)) return "iban";
  if (/^[1-9]\d{10}$/.test(cleaned)) return "tckn";
  if (/^\d{10}$/.test(cleaned)) return "vkn";
  if (/^\d{15}$/.test(cleaned) && !cardNetwork(cleaned)) return "imei";
  return "card";
}

interface Outcome {
  problem?: string;
  formatted?: string;
  corrected?: string;
  details?: IdDetail[];
}

const digitsProblem = (value: string, length: number): string => {
  if (!/^\d*$/.test(value)) return "It may only contain digits.";
  return value.length === length ? "" : `It must have ${length} digits. This one has ${value.length}.`;
};

function checkCard(value: string): Outcome {
  if (!/^\d+$/.test(value)) return { problem: "It may only contain digits." };
  const network = cardNetwork(value);
  const details = [
    { label: "Card network", value: network || "Unknown" },
    { label: "Length", value: `${value.length} digits` },
    ...(value.length >= 12 ? [{ label: "Issuer number (BIN)", value: value.slice(0, 8) }] : []),
  ];
  const formatted = network === "American Express" ? value.replace(/^(.{4})(.{6})/, "$1 $2 ") : groups(value, 4);
  if (luhnValid(value)) return { formatted, details };
  const expected = luhnDigit(value.slice(0, -1));
  return {
    formatted,
    details,
    problem: `The check digit does not match. The last digit should be ${expected}.`,
    corrected: value.length > 1 ? groups(value.slice(0, -1) + expected, 4) : "",
  };
}

function checkIban(value: string): Outcome {
  const country = value.slice(0, 2);
  const formatted = groups(value, 4);
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]+$/.test(value)) return { formatted, problem: "An IBAN starts with two letters and two digits, followed by letters and digits." };
  const length = IBAN_LENGTHS[country];
  if (!length) return { formatted, problem: `${country} is not a country that uses IBANs.` };
  const account = value.slice(4);
  const details: IdDetail[] = [
    { label: "Country", value: `${countryName(country)} (${country})` },
    { label: "Check digits", value: value.slice(2, 4) },
    { label: "Account part (BBAN)", value: account },
  ];
  if (value.length !== length) return { formatted, details, problem: `An IBAN from ${countryName(country)} has ${length} characters. This one has ${value.length}.` };
  if (country === "TR") {
    const bank = account.slice(0, 5);
    details.push({ label: "Bank", value: TURKISH_BANKS[bank] ? `${TURKISH_BANKS[bank]} (${bank})` : `Code ${bank}` });
    details.push({ label: "Account number", value: account.slice(6) });
    if (!/^\d{5}0/.test(account)) return { formatted, details, problem: "In a Turkish IBAN, the bank code has five digits and is followed by 0." };
  }
  if (mod97(value) === 1) return { formatted, details };
  const check = ibanCheckDigits(country, account);
  return {
    formatted,
    details,
    problem: `The check digits do not match. For this account they should be ${check}, but the mistake can be in any character.`,
    corrected: groups(country + check + account, 4),
  };
}

function checkTckn(value: string): Outcome {
  const problem = digitsProblem(value, 11);
  if (problem) return { problem };
  if (value[0] === "0") return { problem: "It cannot start with 0." };
  const expected = tcknCheckDigits(value.slice(0, 9));
  const details = [{ label: "Type", value: value.startsWith("99") ? "Foreigner identity number (starts with 99)" : "Turkish identity number" }];
  if (value.slice(9) === expected) return { details };
  return { details, problem: `The last two digits do not match. They should be ${expected}.`, corrected: value.slice(0, 9) + expected };
}

function checkVkn(value: string): Outcome {
  const problem = digitsProblem(value, 10);
  if (problem) return { problem };
  const expected = vknCheckDigit(value.slice(0, 9));
  if (Number(value[9]) === expected) return {};
  return { problem: `The last digit does not match. It should be ${expected}.`, corrected: value.slice(0, 9) + expected };
}

function checkImei(value: string): Outcome {
  const problem = digitsProblem(value, 15);
  if (problem) return { problem };
  const formatted = value.replace(/^(\d{2})(\d{6})(\d{6})(\d)$/, "$1-$2-$3-$4");
  const details = [
    { label: "Model code (TAC)", value: value.slice(0, 8) },
    { label: "Serial number", value: value.slice(8, 14) },
  ];
  if (luhnValid(value)) return { formatted, details };
  const expected = luhnDigit(value.slice(0, 14));
  return { formatted, details, problem: `The check digit does not match. The last digit should be ${expected}.`, corrected: value.slice(0, 14) + expected };
}

const CHECKS: Record<IdKind, (value: string) => Outcome> = { card: checkCard, iban: checkIban, tckn: checkTckn, vkn: checkVkn, imei: checkImei };

export function checkId(input: string, kind: IdKind = detectKind(input)): IdResult {
  const cleaned = kind === "iban" ? cleanId(input).replace(/^IBAN:?/, "") : cleanId(input);
  const { problem = "", formatted = cleaned, corrected = "", details = [] } = CHECKS[kind](cleaned);
  return { kind, valid: !problem, cleaned, formatted, problem, corrected, details };
}

const randomDigits = (count: number): string => Array.from(crypto.getRandomValues(new Uint32Array(count)), (value) => value % 10).join("");

/** A random number that passes the checks, for use as test data. */
export function generateTestId(kind: IdKind): string {
  if (kind === "tckn") {
    const nine = `${(crypto.getRandomValues(new Uint32Array(1))[0] % 9) + 1}${randomDigits(8)}`;
    return nine + tcknCheckDigits(nine);
  }
  if (kind === "vkn") {
    const nine = randomDigits(9);
    return nine + vknCheckDigit(nine);
  }
  if (kind === "iban") {
    // Bank code 99999 is not assigned, so the IBAN cannot belong to a real account.
    const account = `999990${randomDigits(16)}`;
    return groups(`TR${ibanCheckDigits("TR", account)}${account}`, 4);
  }
  const body = kind === "imei" ? `00${randomDigits(12)}` : `400000${randomDigits(9)}`;
  return groups(body + luhnDigit(body), kind === "imei" ? 15 : 4);
}
