/**
 * Shamir secret sharing over GF(256), byte by byte.
 *
 * Share text: sss1-<set id>-<threshold>-<index>-<hex data>-<checksum>. The data
 * holds the secret plus 4 bytes of its SHA-256, so a wrong result is detected.
 */

export const MAX_SHARES = 255;
export const MAX_SECRET_BYTES = 64 * 1024;

interface Share {
  set: string;
  threshold: number;
  index: number;
  data: Uint8Array;
}

const EXP = new Uint8Array(510);
const LOG = new Uint8Array(256);
for (let power = 0, value = 1; power < 255; power++) {
  EXP[power] = EXP[power + 255] = value;
  LOG[value] = power;
  // Multiply by the generator 3 modulo x^8 + x^4 + x^3 + x + 1
  value ^= (value << 1) ^ (value & 0x80 ? 0x11b : 0);
}

const multiply = (a: number, b: number): number => (a && b ? EXP[LOG[a]! + LOG[b]!]! : 0);
const divide = (a: number, b: number): number => (a ? EXP[LOG[a]! + 255 - LOG[b]!]! : 0);

const toHex = (bytes: Uint8Array): string => Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
const fromHex = (hex: string): Uint8Array => Uint8Array.from(hex.match(/../g) ?? [], (pair) => Number.parseInt(pair, 16));

async function digest(bytes: Uint8Array, size: number): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", new Uint8Array(bytes))).slice(0, size);
}

const checksum = async (body: string): Promise<string> => toHex(await digest(new TextEncoder().encode(body), 2));

function randomBytes(size: number): Uint8Array {
  const bytes = new Uint8Array(size);
  for (let offset = 0; offset < size; offset += 65536) crypto.getRandomValues(bytes.subarray(offset, offset + 65536));
  return bytes;
}

export async function splitSecret(secret: string, shares: number, threshold: number): Promise<string[]> {
  if (!Number.isInteger(threshold) || threshold < 2) throw new Error("At least 2 shares must be needed to restore the secret.");
  if (!Number.isInteger(shares) || shares < threshold || shares > MAX_SHARES) throw new Error(`The number of shares must be between ${threshold} and ${MAX_SHARES}.`);
  const text = new TextEncoder().encode(secret);
  if (!text.length) throw new Error("Enter a secret to split.");
  if (text.length > MAX_SECRET_BYTES) throw new Error("The secret is larger than 64 KB. Encrypt it and split the password instead.");
  const payload = new Uint8Array([...text, ...(await digest(text, 4))]);
  const coefficients = Array.from({ length: threshold - 1 }, () => randomBytes(payload.length));
  const set = toHex(randomBytes(4));
  return Promise.all(Array.from({ length: shares }, async (_, position) => {
    const x = position + 1;
    const data = payload.map((constant, offset) => {
      let result = 0;
      for (let degree = coefficients.length - 1; degree >= 0; degree--) result = multiply(result ^ coefficients[degree]![offset]!, x);
      return result ^ constant;
    });
    const body = `sss1-${set}-${threshold}-${x}-${toHex(data)}`;
    return `${body}-${await checksum(body)}`;
  }));
}

export async function parseShare(text: string): Promise<Share> {
  const clean = text.trim().toLowerCase();
  const match = /^(sss1-([0-9a-f]{8})-(\d{1,3})-(\d{1,3})-((?:[0-9a-f]{2})+))-([0-9a-f]{4})$/.exec(clean);
  if (!match) throw new Error("This is not a share from this tool.");
  if ((await checksum(match[1]!)) !== match[6]) throw new Error("This share has a typo or is incomplete.");
  const share = { set: match[2]!, threshold: Number(match[3]), index: Number(match[4]), data: fromHex(match[5]!) };
  if (share.index < 1 || share.index > MAX_SHARES || share.threshold < 2 || share.data.length < 5) throw new Error("This share is not valid.");
  return share;
}

export async function combineShares(texts: string[]): Promise<string> {
  const unique = new Map<number, Share>();
  for (const [position, text] of texts.entries()) {
    let share: Share;
    try {
      share = await parseShare(text);
    } catch (error) {
      throw new Error(`Share ${position + 1}: ${(error as Error).message}`);
    }
    const first = unique.values().next().value;
    if (first && (first.set !== share.set || first.threshold !== share.threshold || first.data.length !== share.data.length)) throw new Error(`Share ${position + 1} belongs to a different secret.`);
    unique.set(share.index, share);
  }
  const all = [...unique.values()];
  if (!all.length) throw new Error("Paste your shares, one per line.");
  const { threshold, data } = all[0]!;
  if (all.length < threshold) throw new Error(`${threshold} different shares are needed. You have ${all.length}.`);

  const used = all.slice(0, threshold);
  const payload = new Uint8Array(data.length);
  for (const share of used) {
    // Lagrange basis at x = 0; subtraction is XOR in GF(256)
    let basis = 1;
    for (const other of used) if (other !== share) basis = multiply(basis, divide(other.index, other.index ^ share.index));
    share.data.forEach((byte, offset) => (payload[offset]! ^= multiply(byte, basis)));
  }
  const secret = payload.slice(0, -4);
  if (toHex(await digest(secret, 4)) !== toHex(payload.slice(-4))) throw new Error("The shares do not fit together, so the secret could not be restored.");
  return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(secret);
}
