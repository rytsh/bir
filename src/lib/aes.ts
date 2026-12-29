import { md5 } from "hash-wasm";

export type AesMode = "aes-256-cbc" | "aes-256-ctr" | "aes-256-gcm";
export type BytesFormat = "base64" | "hex";

type Bytes = Uint8Array<ArrayBuffer>;

export interface KeyAndIv {
  key: Bytes;
  iv: Bytes;
}

export interface CipherOptions extends KeyAndIv {
  /** Additional authenticated data, for GCM. */
  aad?: string;
  /** 16-byte authentication tag, needed to decrypt GCM. */
  tag?: Uint8Array;
  /** Remove PKCS#7 padding after CTR decryption, as added by CryptoJS. */
  ctrPadding?: boolean;
}

const TAG_LENGTH = 16;
const SALT_HEADER = "Salted__";

export const randomBytes = (length: number): Bytes => crypto.getRandomValues(new Uint8Array(length));

export const ivLength = (mode: AesMode): number => (mode === "aes-256-gcm" ? 12 : 16);

export const bytesToHex = (bytes: Uint8Array): string => Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

export const encodeBytes = (bytes: Uint8Array, format: BytesFormat): string => (format === "hex" ? bytesToHex(bytes) : bytesToBase64(bytes));

/** Reads a hex field with a fixed size, such as a key or IV. */
export function parseHexField(text: string, length: number, name: string): Bytes {
  const clean = text.replace(/\s/g, "");
  if (!/^[0-9a-f]*$/i.test(clean)) throw new Error(`${name} must contain only hexadecimal characters.`);
  if (clean.length !== length * 2) throw new Error(`${name} must be exactly ${length * 2} hex characters (${length * 8} bits).`);
  return Uint8Array.from(clean.match(/../g) ?? [], (pair) => Number.parseInt(pair, 16));
}

/** Without a format, text that is valid hex is read as hex. */
export function decodeCiphertext(text: string, format: BytesFormat | "auto" = "auto"): Bytes {
  const clean = text.replace(/\s/g, "");
  const isHex = clean.length % 2 === 0 && /^[0-9a-f]+$/i.test(clean);
  if (format === "hex" || (format === "auto" && isHex)) {
    if (!isHex) throw new Error("Ciphertext is not valid hexadecimal.");
    return parseHexField(clean, clean.length / 2, "Ciphertext");
  }
  const base64 = clean.replace(/-/g, "+").replace(/_/g, "/").replace(/=+$/, "");
  if (!base64 || base64.length % 4 === 1 || !/^[A-Za-z0-9+/]+$/.test(base64)) {
    throw new Error(format === "base64" ? "Ciphertext is not valid Base64." : "Ciphertext must be valid Base64 or hexadecimal.");
  }
  return Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
}

export async function deriveFromPassword(passphrase: string, salt: Bytes, iterations: number): Promise<KeyAndIv> {
  if (!Number.isInteger(iterations) || iterations < 1) throw new Error("Iterations must be a whole number above 0.");
  const material = await crypto.subtle.importKey("raw", new TextEncoder().encode(passphrase), "PBKDF2", false, ["deriveBits"]);
  const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations }, material, 384));
  return { key: bits.slice(0, 32), iv: bits.slice(32) };
}

/** EVP_BytesToKey with MD5 and one round, as used by CryptoJS and `openssl enc -md md5`. */
async function deriveLegacy(passphrase: string, salt: Uint8Array): Promise<KeyAndIv> {
  const password = new TextEncoder().encode(passphrase);
  const derived = new Uint8Array(48);
  let block: Uint8Array = new Uint8Array(0);
  for (let offset = 0; offset < derived.length; offset += 16) {
    const input = new Uint8Array(block.length + password.length + salt.length);
    input.set(block);
    input.set(password, block.length);
    input.set(salt, block.length + password.length);
    block = parseHexField(await md5(input), 16, "Hash");
    derived.set(block, offset);
  }
  return { key: derived.slice(0, 32), iv: derived.slice(32) };
}

function parameters(mode: AesMode, { iv, aad }: CipherOptions): AesCbcParams | AesCtrParams | AesGcmParams {
  if (mode === "aes-256-cbc") return { name: "AES-CBC", iv };
  if (mode === "aes-256-ctr") return { name: "AES-CTR", counter: iv, length: 128 };
  return { name: "AES-GCM", iv, tagLength: TAG_LENGTH * 8, ...(aad ? { additionalData: new TextEncoder().encode(aad) } : {}) };
}

export async function encryptAes(plaintext: string, mode: AesMode, options: CipherOptions): Promise<{ ciphertext: Bytes; tag: Bytes | null }> {
  const params = parameters(mode, options);
  const key = await crypto.subtle.importKey("raw", options.key, params.name, false, ["encrypt"]);
  const output = new Uint8Array(await crypto.subtle.encrypt(params, key, new TextEncoder().encode(plaintext)));
  if (mode !== "aes-256-gcm") return { ciphertext: output, tag: null };
  return { ciphertext: output.slice(0, -TAG_LENGTH), tag: output.slice(-TAG_LENGTH) };
}

function removePadding(bytes: Uint8Array): Uint8Array {
  const count = bytes.at(-1) ?? 0;
  if (count < 1 || count > 16 || count > bytes.length || bytes.subarray(-count).some((byte) => byte !== count)) {
    throw new Error("The decrypted data has no padding. Turn off “Remove padding”, or check your key and IV.");
  }
  return bytes.subarray(0, -count);
}

export async function decryptAes(ciphertext: Bytes, mode: AesMode, options: CipherOptions): Promise<string> {
  if (mode === "aes-256-cbc" && (!ciphertext.length || ciphertext.length % 16)) {
    throw new Error(`CBC ciphertext must be a multiple of 16 bytes, but this has ${ciphertext.length}. Check that it is complete and that its format is right.`);
  }
  let data = ciphertext;
  if (mode === "aes-256-gcm") {
    if (!options.tag) throw new Error("GCM needs the auth tag from encryption.");
    data = new Uint8Array(ciphertext.length + options.tag.length);
    data.set(ciphertext);
    data.set(options.tag, ciphertext.length);
  }
  const params = parameters(mode, options);
  const key = await crypto.subtle.importKey("raw", options.key, params.name, false, ["decrypt"]);
  let output: Uint8Array;
  try {
    output = new Uint8Array(await crypto.subtle.decrypt(params, key, data));
  } catch {
    throw new Error("Decryption failed. Check the mode, key or passphrase, other values, and ciphertext format.");
  }
  if (mode === "aes-256-ctr" && options.ctrPadding) output = removePadding(output);
  try {
    return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(output);
  } catch {
    throw new Error("The result is not readable text. The key, IV, or passphrase is probably wrong.");
  }
}

/** Encrypts to the OpenSSL layout: "Salted__", 8 bytes of salt, then the ciphertext. */
export async function encryptOpenSsl(plaintext: string, passphrase: string, mode: AesMode): Promise<Bytes> {
  const salt = randomBytes(8);
  const { ciphertext } = await encryptAes(plaintext, mode, await deriveLegacy(passphrase, salt));
  const output = new Uint8Array(16 + ciphertext.length);
  output.set(new TextEncoder().encode(SALT_HEADER));
  output.set(salt, 8);
  output.set(ciphertext, 16);
  return output;
}

export async function decryptOpenSsl(data: Bytes, passphrase: string, mode: AesMode, ctrPadding = false): Promise<string> {
  if (new TextDecoder("latin1").decode(data.subarray(0, 8)) !== SALT_HEADER) {
    throw new Error('This is not in the OpenSSL format, which starts with "Salted__" (U2FsdGVkX1 in Base64).');
  }
  return decryptAes(data.slice(16), mode, { ...(await deriveLegacy(passphrase, data.subarray(8, 16))), ctrPadding });
}
