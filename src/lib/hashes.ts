import {
  createAdler32,
  createBLAKE2b,
  createBLAKE2s,
  createBLAKE3,
  createCRC32,
  createCRC64,
  createHMAC,
  createKeccak,
  createMD4,
  createMD5,
  createRIPEMD160,
  createSHA1,
  createSHA224,
  createSHA256,
  createSHA3,
  createSHA384,
  createSHA512,
  createSM3,
  createWhirlpool,
  createXXHash128,
  createXXHash3,
  createXXHash32,
  createXXHash64,
  type IHasher,
} from "hash-wasm";

export type HashGroup = "Common" | "SHA-3" | "BLAKE" | "Other" | "Checksums";
export type HashOutput = "hex" | "hex-upper" | "base64" | "base64url";
export type BytesEncoding = "utf8" | "hex" | "base64";

export interface HashAlgorithm {
  id: string;
  label: string;
  group: HashGroup;
  bits: number;
  hmac: boolean;
  /** Broken for security use, still fine for detecting accidental changes. */
  weak?: boolean;
  create: () => Promise<IHasher>;
}

export interface ChecksumLine {
  hash: string;
  name: string;
}

export const HASH_ALGORITHMS: HashAlgorithm[] = [
  { id: "md5", label: "MD5", group: "Common", bits: 128, hmac: true, weak: true, create: () => createMD5() },
  { id: "sha1", label: "SHA-1", group: "Common", bits: 160, hmac: true, weak: true, create: () => createSHA1() },
  { id: "sha224", label: "SHA-224", group: "Common", bits: 224, hmac: true, create: () => createSHA224() },
  { id: "sha256", label: "SHA-256", group: "Common", bits: 256, hmac: true, create: () => createSHA256() },
  { id: "sha384", label: "SHA-384", group: "Common", bits: 384, hmac: true, create: () => createSHA384() },
  { id: "sha512", label: "SHA-512", group: "Common", bits: 512, hmac: true, create: () => createSHA512() },
  { id: "sha3-224", label: "SHA3-224", group: "SHA-3", bits: 224, hmac: true, create: () => createSHA3(224) },
  { id: "sha3-256", label: "SHA3-256", group: "SHA-3", bits: 256, hmac: true, create: () => createSHA3(256) },
  { id: "sha3-384", label: "SHA3-384", group: "SHA-3", bits: 384, hmac: true, create: () => createSHA3(384) },
  { id: "sha3-512", label: "SHA3-512", group: "SHA-3", bits: 512, hmac: true, create: () => createSHA3(512) },
  { id: "keccak256", label: "Keccak-256", group: "SHA-3", bits: 256, hmac: true, create: () => createKeccak(256) },
  { id: "blake3", label: "BLAKE3", group: "BLAKE", bits: 256, hmac: false, create: () => createBLAKE3() },
  { id: "blake2b", label: "BLAKE2b", group: "BLAKE", bits: 512, hmac: true, create: () => createBLAKE2b() },
  { id: "blake2s", label: "BLAKE2s", group: "BLAKE", bits: 256, hmac: true, create: () => createBLAKE2s() },
  { id: "ripemd160", label: "RIPEMD-160", group: "Other", bits: 160, hmac: true, create: () => createRIPEMD160() },
  { id: "sm3", label: "SM3", group: "Other", bits: 256, hmac: true, create: () => createSM3() },
  { id: "whirlpool", label: "Whirlpool", group: "Other", bits: 512, hmac: true, create: () => createWhirlpool() },
  { id: "md4", label: "MD4", group: "Other", bits: 128, hmac: true, weak: true, create: () => createMD4() },
  { id: "crc32", label: "CRC32", group: "Checksums", bits: 32, hmac: false, create: () => createCRC32() },
  { id: "crc32c", label: "CRC32C", group: "Checksums", bits: 32, hmac: false, create: () => createCRC32(0x82f63b78) },
  { id: "crc64", label: "CRC64", group: "Checksums", bits: 64, hmac: false, create: () => createCRC64() },
  { id: "adler32", label: "Adler-32", group: "Checksums", bits: 32, hmac: false, create: () => createAdler32() },
  { id: "xxh32", label: "xxHash32", group: "Checksums", bits: 32, hmac: false, create: () => createXXHash32() },
  { id: "xxh64", label: "xxHash64", group: "Checksums", bits: 64, hmac: false, create: () => createXXHash64() },
  { id: "xxh3", label: "XXH3", group: "Checksums", bits: 64, hmac: false, create: () => createXXHash3() },
  { id: "xxh128", label: "XXH128", group: "Checksums", bits: 128, hmac: false, create: () => createXXHash128() },
];

export const HASH_GROUPS: HashGroup[] = ["Common", "SHA-3", "BLAKE", "Other", "Checksums"];
export const DEFAULT_HASHES: string[] = ["md5", "sha1", "sha256", "sha512", "sha3-256", "blake3", "crc32"];

const CHUNK_SIZE = 4 * 1024 * 1024;

export const getAlgorithm = (id: string): HashAlgorithm | undefined => HASH_ALGORITHMS.find((item) => item.id === id);

function base64ToBytes(text: string): Uint8Array {
  const clean = text.replace(/\s+/g, "").replace(/-/g, "+").replace(/_/g, "/").replace(/=+$/, "");
  if (!/^[a-z0-9+/]*$/i.test(clean) || clean.length % 4 === 1) throw new Error("This is not valid Base64.");
  return Uint8Array.from(atob(clean), (char) => char.charCodeAt(0));
}

export function decodeBytes(text: string, encoding: BytesEncoding): Uint8Array {
  if (encoding === "utf8") return new TextEncoder().encode(text);
  if (encoding === "base64") return base64ToBytes(text);
  const clean = text.replace(/0x/gi, "").replace(/[\s:,-]+/g, "");
  if (!/^[0-9a-f]*$/i.test(clean) || clean.length % 2) throw new Error("Hex needs an even number of digits from 0-9 and a-f.");
  return Uint8Array.from(clean.match(/../g) ?? [], (byte) => parseInt(byte, 16));
}

export function formatHash(hex: string, output: HashOutput): string {
  if (output === "hex") return hex;
  if (output === "hex-upper") return hex.toUpperCase();
  const base64 = btoa(String.fromCharCode(...decodeBytes(hex, "hex")));
  return output === "base64" ? base64 : base64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** Hashes in one pass, reading files in chunks so their size is not limited by memory. Returns lowercase hex by algorithm id. */
export async function hashData(
  data: Uint8Array | Blob,
  ids: string[],
  options: { hmacKey?: Uint8Array; signal?: AbortSignal; onprogress?: (ratio: number) => void } = {},
): Promise<Record<string, string>> {
  const algorithms = ids.map(getAlgorithm).filter((item): item is HashAlgorithm => Boolean(item && (!options.hmacKey || item.hmac)));
  const hashers = await Promise.all(
    algorithms.map(async (item) => (options.hmacKey ? await createHMAC(item.create(), options.hmacKey) : await item.create()).init()),
  );
  const size = data instanceof Blob ? data.size : data.length;
  for (let offset = 0; offset < size; offset += CHUNK_SIZE) {
    options.signal?.throwIfAborted();
    const chunk = data instanceof Blob ? new Uint8Array(await data.slice(offset, offset + CHUNK_SIZE).arrayBuffer()) : data.subarray(offset, offset + CHUNK_SIZE);
    for (const hasher of hashers) hasher.update(chunk);
    options.onprogress?.(Math.min(1, (offset + chunk.length) / size));
    if (size > CHUNK_SIZE) await new Promise((resolve) => setTimeout(resolve));
  }
  options.signal?.throwIfAborted();
  return Object.fromEntries(algorithms.map((item, index) => [item.id, hashers[index]!.digest("hex")]));
}

/** Reads `sha256sum`, BSD (`SHA256 (file) = …`), and bare or prefixed single hashes. */
export function parseChecksums(text: string): ChecksumLine[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("#") && !line.startsWith(";"))
    .map((line) => {
      const bsd = line.match(/^[\w/-]+\s*\((.+)\)\s*=\s*([0-9a-f]+)$/i);
      if (bsd) return { hash: bsd[2]!, name: bsd[1]! };
      const gnu = line.match(/^\\?([0-9a-f]{8,128})\s+[ *]?(.+)$/i);
      if (gnu && !/^[0-9a-f\s]+$/i.test(line)) return { hash: gnu[1]!, name: gnu[2]! };
      if (/^[0-9a-f]{2}(:[0-9a-f]{2})+$/i.test(line)) return { hash: line.replaceAll(":", ""), name: "" };
      const plain = line.replace(/^[a-z][a-z0-9-]*[:=]\s*/i, "").replace(/^(sha(?:256|384|512))-(?=[a-z0-9+/]{40,}={0,2}$)/i, "");
      return { hash: /^[0-9a-f\s:]+$/i.test(plain) ? plain.replace(/[\s:]/g, "") : plain, name: "" };
    });
}

/** Compares against a hex, Base64, or Base64URL hash. */
export function matchesHash(hex: string, expected: string): boolean {
  if (!hex || !expected) return false;
  if (expected.toLowerCase() === hex) return true;
  const base64 = formatHash(hex, "base64url");
  return expected.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "") === base64;
}

/** Algorithms whose output length fits the pasted hash. */
export function guessAlgorithms(expected: string): HashAlgorithm[] {
  let bits = 0;
  if (/^[0-9a-f]+$/i.test(expected) && expected.length % 2 === 0) bits = expected.length * 4;
  else {
    try {
      bits = base64ToBytes(expected).length * 8;
    } catch {
      return [];
    }
  }
  return HASH_ALGORITHMS.filter((item) => item.bits === bits);
}

export const baseName = (path: string): string => path.split(/[\\/]/).pop() ?? path;
