import CryptoJS from "crypto-js";

/**
 * SSH key helpers: OpenSSH wire format, fingerprints, PEM import and key
 * generation. Pure functions so they can be tested in Node. Generation uses
 * Web Crypto and PEM reading uses a small DER reader, so no key library is
 * needed on the main thread.
 */

export type SshKeyAlgorithm = "ed25519" | "ecdsa256" | "ecdsa384" | "ecdsa521" | "rsa3072" | "rsa4096";
type Curve = "nistp256" | "nistp384" | "nistp521";

export interface SshPublicKey {
  type: string;
  /** Public key wire blob. Fingerprints are hashes of these bytes. */
  blob: Uint8Array;
  n?: Uint8Array;
  e?: Uint8Array;
  ed25519?: Uint8Array;
  curve?: Curve;
  point?: Uint8Array;
}

export interface SshPrivateKey extends SshPublicKey {
  d?: Uint8Array;
  p?: Uint8Array;
  q?: Uint8Array;
  iqmp?: Uint8Array;
  seed?: Uint8Array;
  scalar?: Uint8Array;
  comment?: string;
}

export interface SshKeyDetails {
  type: string;
  label: string;
  bits: number;
  sha256: string;
  md5: string;
  comment: string;
  publicKey: string;
}

export const SSH_KEY_ALGORITHMS: { id: SshKeyAlgorithm; label: string; note: string }[] = [
  { id: "ed25519", label: "Ed25519", note: "Small, fast, modern" },
  { id: "ecdsa256", label: "ECDSA P-256", note: "Widely supported" },
  { id: "ecdsa384", label: "ECDSA P-384", note: "Larger curve" },
  { id: "ecdsa521", label: "ECDSA P-521", note: "Largest curve" },
  { id: "rsa3072", label: "RSA 3072", note: "For legacy systems" },
  { id: "rsa4096", label: "RSA 4096", note: "Slowest to generate" },
];

// ---------------------------------------------------------------------------
// Byte helpers
// ---------------------------------------------------------------------------

export function bytesToBase64(bytes: Uint8Array): string {
  let text = "";
  for (let index = 0; index < bytes.length; index += 0x8000) {
    text += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
  }
  return btoa(text);
}

export function base64ToBytes(text: string): Uint8Array {
  const binary = atob(text.replace(/\s+/g, ""));
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

function base64UrlToBytes(text: string): Uint8Array {
  return base64ToBytes(text.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(text.length / 4) * 4, "="));
}

function concat(...parts: Uint8Array[]): Uint8Array {
  const result = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    result.set(part, offset);
    offset += part.length;
  }
  return result;
}

function randomBytes(length: number): Uint8Array {
  return crypto.getRandomValues(new Uint8Array(length));
}

/** Removes the leading zero bytes of an unsigned big-endian integer. */
function unsigned(bytes: Uint8Array): Uint8Array {
  let start = 0;
  while (start < bytes.length - 1 && bytes[start] === 0) start++;
  return bytes.subarray(start);
}

class Writer {
  private parts: Uint8Array[] = [];

  uint32(value: number): this {
    const bytes = new Uint8Array(4);
    new DataView(bytes.buffer).setUint32(0, value);
    this.parts.push(bytes);
    return this;
  }

  bytes(value: Uint8Array): this {
    this.uint32(value.length);
    this.parts.push(value);
    return this;
  }

  string(value: string): this {
    return this.bytes(new TextEncoder().encode(value));
  }

  mpint(value: Uint8Array): this {
    const trimmed = unsigned(value);
    if (trimmed.length === 1 && trimmed[0] === 0) return this.bytes(new Uint8Array());
    return this.bytes(trimmed[0]! & 0x80 ? concat(new Uint8Array([0]), trimmed) : trimmed);
  }

  finish(): Uint8Array {
    return concat(...this.parts);
  }
}

class Reader {
  offset = 0;

  private readonly data: Uint8Array;

  constructor(data: Uint8Array) {
    this.data = data;
  }

  uint32(): number {
    if (this.offset + 4 > this.data.length) throw new Error("The key data ends unexpectedly.");
    const value = new DataView(this.data.buffer, this.data.byteOffset + this.offset, 4).getUint32(0);
    this.offset += 4;
    return value;
  }

  bytes(): Uint8Array {
    const length = this.uint32();
    if (this.offset + length > this.data.length) throw new Error("The key data ends unexpectedly.");
    const value = this.data.subarray(this.offset, this.offset + length);
    this.offset += length;
    return value;
  }

  string(): string {
    return new TextDecoder().decode(this.bytes());
  }

  mpint(): Uint8Array {
    return unsigned(this.bytes());
  }
}

// ---------------------------------------------------------------------------
// Fingerprints (OpenSSH formats: SHA256 in unpadded Base64, MD5 in hex)
// ---------------------------------------------------------------------------

export function fingerprints(blob: Uint8Array): { sha256: string; md5: string } {
  const words: number[] = [];
  for (let index = 0; index < blob.length; index += 4) {
    words.push(((blob[index] ?? 0) << 24) | ((blob[index + 1] ?? 0) << 16) | ((blob[index + 2] ?? 0) << 8) | (blob[index + 3] ?? 0));
  }
  const input = CryptoJS.lib.WordArray.create(words, blob.length);
  return {
    sha256: `SHA256:${CryptoJS.SHA256(input).toString(CryptoJS.enc.Base64).replace(/=+$/, "")}`,
    md5: `MD5:${CryptoJS.MD5(input).toString().match(/.{2}/g)!.join(":")}`,
  };
}

// ---------------------------------------------------------------------------
// Public keys
// ---------------------------------------------------------------------------

export function encodePublicKeyBlob(key: SshPublicKey): Uint8Array {
  const writer = new Writer().string(key.type);
  switch (key.type) {
    case "ssh-rsa":
      if (!key.e || !key.n) throw new Error("The RSA key is missing its public values.");
      return writer.mpint(key.e).mpint(key.n).finish();
    case "ssh-ed25519":
      if (!key.ed25519) throw new Error("The Ed25519 key is missing its public value.");
      return writer.bytes(key.ed25519).finish();
    case "ecdsa-sha2-nistp256":
    case "ecdsa-sha2-nistp384":
    case "ecdsa-sha2-nistp521":
      if (!key.curve || !key.point) throw new Error("The ECDSA key is missing its public point.");
      return writer.string(key.curve).bytes(key.point).finish();
    default:
      return key.blob;
  }
}

export function decodePublicKeyBlob(blob: Uint8Array): SshPublicKey {
  const reader = new Reader(blob);
  const type = reader.string();
  switch (type) {
    case "ssh-rsa":
      return { type, blob, e: reader.mpint(), n: reader.mpint() };
    case "ssh-ed25519":
      return { type, blob, ed25519: reader.bytes() };
    case "ecdsa-sha2-nistp256":
    case "ecdsa-sha2-nistp384":
    case "ecdsa-sha2-nistp521": {
      const curve = reader.string();
      if (!["nistp256", "nistp384", "nistp521"].includes(curve)) throw new Error(`Unknown ECDSA curve "${curve}".`);
      return { type, blob, curve: curve as Curve, point: reader.bytes() };
    }
    default:
      // Unknown types (for example ssh-dss) still have usable fingerprints.
      return { type, blob };
  }
}

export function publicKeyLine(key: SshPublicKey, comment = ""): string {
  const line = `${key.type} ${bytesToBase64(encodePublicKeyBlob(key))}`;
  return comment ? `${line} ${comment}` : line;
}

export function keySize(key: SshPublicKey): number {
  if (key.type === "ssh-rsa") {
    const bytes = key.n ? unsigned(key.n) : new Uint8Array();
    return bytes.length ? (bytes.length - 1) * 8 + 32 - Math.clz32(bytes[0]!) : 0;
  }
  if (key.type === "ssh-ed25519") return 256;
  if (key.curve) return { nistp256: 256, nistp384: 384, nistp521: 521 }[key.curve];
  return 0;
}

export function describeKey(key: SshPublicKey): string {
  const size = keySize(key);
  if (key.type.startsWith("ecdsa-")) return `ECDSA ${size}-bit (${key.curve})`;
  if (key.type === "ssh-ed25519") return "Ed25519 256-bit";
  if (key.type === "ssh-rsa") return `RSA ${size}-bit`;
  return key.type;
}

export function keyDetails(key: SshPublicKey): SshKeyDetails {
  const print = fingerprints(encodePublicKeyBlob(key));
  return {
    type: key.type,
    label: describeKey(key),
    bits: keySize(key),
    sha256: print.sha256,
    md5: print.md5,
    comment: (key as SshPrivateKey).comment ?? "",
    publicKey: publicKeyLine(key, (key as SshPrivateKey).comment ?? ""),
  };
}

/** File name ssh-keygen would use for this key, for example id_ed25519. */
export function defaultFileName(key: SshPublicKey): string {
  if (key.type === "ssh-ed25519") return "id_ed25519";
  if (key.type.startsWith("ecdsa-")) return "id_ecdsa";
  if (key.type === "ssh-rsa") return "id_rsa";
  return "id_key";
}

/** The ssh-keygen command that creates the same kind of key. */
export function sshKeygenCommand(algorithm: SshKeyAlgorithm, comment: string): string {
  const [type, bits] = { ed25519: ["ed25519", ""], ecdsa256: ["ecdsa", " -b 256"], ecdsa384: ["ecdsa", " -b 384"], ecdsa521: ["ecdsa", " -b 521"], rsa3072: ["rsa", " -b 3072"], rsa4096: ["rsa", " -b 4096"] }[algorithm];
  return `ssh-keygen -t ${type}${bits}${comment ? ` -C "${comment}"` : ""}`;
}

/** Parses authorized_keys-style text: one key per line, with optional leading options and a trailing comment. */
export function parsePublicKeyText(text: string): { key: SshPublicKey; comment: string }[] {
  const results: { key: SshPublicKey; comment: string }[] = [];
  const pattern = /(ssh-rsa|ssh-ed25519|ecdsa-sha2-nistp\d+|ssh-dss)\s+([A-Za-z0-9+/=]+)(?:\s+([^\r\n]*))?$/;
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim() || line.trim().startsWith("#")) continue;
    const match = pattern.exec(line);
    if (!match) continue;
    try {
      const key = decodePublicKeyBlob(base64ToBytes(match[2]!));
      if (key.type === match[1]) results.push({ key, comment: (match[3] ?? "").trim() });
    } catch {
      // A line that looks like a key but is malformed is reported as "not found" instead of thrown.
    }
  }
  return results;
}

// ---------------------------------------------------------------------------
// OpenSSH private keys (the "BEGIN OPENSSH PRIVATE KEY" container)
// ---------------------------------------------------------------------------

const OPENSSH_MAGIC = "openssh-key-v1\0";

function wrapPem(type: string, bytes: Uint8Array): string {
  return `-----BEGIN ${type}-----\n${bytesToBase64(bytes).match(/.{1,70}/g)!.join("\n")}\n-----END ${type}-----\n`;
}

export function encodeOpenSshPrivateKey(key: SshPrivateKey): string {
  const section = new Writer();
  const check = randomBytes(4);
  section.uint32(new DataView(check.buffer).getUint32(0)).uint32(new DataView(check.buffer).getUint32(0)).string(key.type);
  switch (key.type) {
    case "ssh-rsa":
      if (!key.n || !key.e || !key.d || !key.iqmp || !key.p || !key.q) throw new Error("The RSA key is missing its private values.");
      section.mpint(key.n).mpint(key.e).mpint(key.d).mpint(key.iqmp).mpint(key.p).mpint(key.q);
      break;
    case "ssh-ed25519":
      if (!key.ed25519 || !key.seed) throw new Error("The Ed25519 key is missing its private values.");
      section.bytes(key.ed25519).bytes(concat(key.seed, key.ed25519));
      break;
    case "ecdsa-sha2-nistp256":
    case "ecdsa-sha2-nistp384":
    case "ecdsa-sha2-nistp521":
      if (!key.curve || !key.point || !key.scalar) throw new Error("The ECDSA key is missing its private values.");
      section.string(key.curve).bytes(key.point).mpint(key.scalar);
      break;
    default:
      throw new Error(`Private keys of type "${key.type}" cannot be written.`);
  }
  section.string(key.comment ?? "");
  const body = section.finish();
  const padding = Uint8Array.from({ length: (8 - (body.length % 8)) % 8 }, (_, index) => index + 1);
  return wrapPem(
    "OPENSSH PRIVATE KEY",
    concat(
      new TextEncoder().encode(OPENSSH_MAGIC),
      new Writer()
        .string("none")
        .string("none")
        .string("")
        .uint32(1)
        .bytes(encodePublicKeyBlob(key))
        .bytes(concat(body, padding))
        .finish(),
    ),
  );
}

export function parseOpenSshPrivateKey(text: string): SshPrivateKey {
  const match = /-----BEGIN OPENSSH PRIVATE KEY-----([A-Za-z0-9+/=\s]+)-----END OPENSSH PRIVATE KEY-----/.exec(text);
  if (!match) throw new Error("No OpenSSH private key was found.");
  const data = base64ToBytes(match[1]!);
  const magicLength = OPENSSH_MAGIC.length;
  if (new TextDecoder().decode(data.subarray(0, magicLength)) !== OPENSSH_MAGIC) throw new Error("This is not an OpenSSH private key.");
  const reader = new Reader(data.subarray(magicLength));
  const cipher = reader.string();
  reader.string();
  reader.bytes();
  if (cipher !== "none") throw new Error("This key is protected with a passphrase. Remove it with ssh-keygen -p before inspecting the key here.");
  if (reader.uint32() < 1) throw new Error("The private key file contains no keys.");
  const stored = reader.bytes();
  const section = new Reader(reader.bytes());
  if (section.uint32() !== section.uint32()) throw new Error("The private key data is corrupted.");
  const type = section.string();
  if (type !== new Reader(stored).string()) throw new Error("The private key data does not match its public key.");
  const key: SshPrivateKey = { type, blob: stored };
  switch (type) {
    case "ssh-rsa":
      key.n = section.mpint();
      key.e = section.mpint();
      key.d = section.mpint();
      key.iqmp = section.mpint();
      key.p = section.mpint();
      key.q = section.mpint();
      break;
    case "ssh-ed25519":
      key.ed25519 = section.bytes();
      key.seed = section.bytes().slice(0, 32);
      break;
    case "ecdsa-sha2-nistp256":
    case "ecdsa-sha2-nistp384":
    case "ecdsa-sha2-nistp521":
      key.curve = section.string() as Curve;
      key.point = section.bytes();
      key.scalar = section.mpint();
      break;
    default:
      throw new Error(`Private keys of type "${type}" are not supported.`);
  }
  key.comment = section.string();
  if (bytesToBase64(encodePublicKeyBlob(key)) !== bytesToBase64(stored)) throw new Error("The private key data does not match its public key.");
  return key;
}

// ---------------------------------------------------------------------------
// PEM keys (OpenSSL formats) through a minimal DER reader
// ---------------------------------------------------------------------------

interface DerNode {
  tag: number;
  content: Uint8Array;
  children: DerNode[];
}

function readDer(data: Uint8Array, start = 0, end = data.length): DerNode[] {
  const nodes: DerNode[] = [];
  let offset = start;
  while (offset < end) {
    if (offset + 2 > end) throw new Error("The key data ends unexpectedly.");
    const tag = data[offset++]!;
    let length = data[offset++]!;
    if (length & 0x80) {
      const count = length & 0x7f;
      if (count === 0 || count > 4) throw new Error("This key uses an unsupported DER encoding.");
      length = 0;
      if (offset + count > end) throw new Error("The key data ends unexpectedly.");
      for (let index = 0; index < count; index++) length = length * 256 + data[offset++]!;
    }
    if (offset + length > end) throw new Error("The key data ends unexpectedly.");
    const content = data.subarray(offset, offset + length);
    offset += length;
    nodes.push({ tag, content, children: tag & 0x20 ? readDer(content) : [] });
  }
  return nodes;
}

function oidText(bytes: Uint8Array): string {
  let text = `${Math.floor(bytes[0]! / 40)}.${bytes[0]! % 40}`;
  let value = 0;
  for (const byte of bytes.subarray(1)) {
    value = value * 128 + (byte & 0x7f);
    if (!(byte & 0x80)) {
      text += `.${value}`;
      value = 0;
    }
  }
  return text;
}

const CURVE_OIDS: Record<string, Curve> = { "1.2.840.10045.3.1.7": "nistp256", "1.3.132.0.34": "nistp384", "1.3.132.0.35": "nistp521" };
const NAMED_CURVES: Record<Curve, string> = { nistp256: "P-256", nistp384: "P-384", nistp521: "P-521" };
const RSA_OID = "1.2.840.113549.1.1.1";
const EC_OID = "1.2.840.10045.2.1";
const ED25519_OID = "1.3.101.112";
const PEM_KEY_TYPES = ["PUBLIC KEY", "RSA PUBLIC KEY", "RSA PRIVATE KEY", "EC PRIVATE KEY", "PRIVATE KEY"];
const integerBytes = (node: DerNode | undefined): Uint8Array => unsigned(node?.content ?? new Uint8Array());

/**
 * Reads any supported public or private key: an OpenSSH private key, one or
 * more public key lines, or a PEM key. PKCS#8 EC and Ed25519 private keys do
 * not carry their public half, so it is derived with Web Crypto.
 */
export async function importKeyText(text: string): Promise<SshPrivateKey[]> {
  if (text.includes("-----BEGIN OPENSSH PRIVATE KEY-----")) return [parseOpenSshPrivateKey(text)];
  const encrypted = /-----BEGIN ENCRYPTED PRIVATE KEY-----/.test(text) || /Proc-Type: 4,ENCRYPTED/.test(text);
  if (encrypted) throw new Error("This PEM key is protected with a passphrase. Decrypt it first, for example with: openssl pkcs8 -topk8 -in key.pem -out key-open.pem");

  const block = [...text.matchAll(/-----BEGIN ([A-Z0-9 ]+)-----([A-Za-z0-9+/=\s]+?)-----END \1-----/g)].find((item) => PEM_KEY_TYPES.includes(item[1]!));
  if (block) {
    const der = base64ToBytes(block[2]!);
    let key: SshPrivateKey;
    try {
      key = readPemKey(block[1]!, der);
    } catch (issue) {
      throw issue instanceof TypeError ? new Error("The PEM key is incomplete or damaged.") : issue;
    }
    return [await completePemKey(key, der)];
  }
  const publicKeys = parsePublicKeyText(text);
  if (!publicKeys.length) throw new Error("No key was found. Paste an OpenSSH public or private key, or a PEM key.");
  return publicKeys.map(({ key, comment }) => ({ ...key, comment }));
}

function readPemKey(type: string, der: Uint8Array): SshPrivateKey {
  const root = readDer(der)[0];
  if (!root) throw new Error("The PEM key is empty.");
  const top = root.children;
  const key: SshPrivateKey = { type: "", blob: new Uint8Array() };
  const rsaPrivate = (nodes: DerNode[]): void => {
    key.type = "ssh-rsa";
    key.n = integerBytes(nodes[1]);
    key.e = integerBytes(nodes[2]);
    key.d = integerBytes(nodes[3]);
    key.p = integerBytes(nodes[4]);
    key.q = integerBytes(nodes[5]);
    key.iqmp = integerBytes(nodes[8]);
  };
  switch (type) {
    case "RSA PUBLIC KEY":
      key.type = "ssh-rsa";
      key.n = integerBytes(top[0]);
      key.e = integerBytes(top[1]);
      break;
    case "PUBLIC KEY": {
      const algorithm = oidText(top[0]!.children[0]!.content);
      if (algorithm === RSA_OID) {
        const values = readDer(top[1]!.content.subarray(1))[0]!.children;
        key.type = "ssh-rsa";
        key.n = integerBytes(values[0]);
        key.e = integerBytes(values[1]);
      } else if (algorithm === EC_OID) {
        key.curve = CURVE_OIDS[oidText(top[0]!.children[1]!.content)];
        if (!key.curve) throw new Error("This ECDSA curve is not supported.");
        key.type = `ecdsa-sha2-${key.curve}`;
        key.point = top[1]!.content.subarray(1);
      } else if (algorithm === ED25519_OID) {
        key.type = "ssh-ed25519";
        key.ed25519 = top[1]!.content.subarray(1);
      } else {
        throw new Error(`This public key algorithm (OID ${algorithm}) is not supported.`);
      }
      break;
    }
    case "RSA PRIVATE KEY":
      rsaPrivate(top);
      break;
    case "EC PRIVATE KEY":
      key.curve = CURVE_OIDS[oidText(top.find((node) => node.tag === 0xa0)!.children[0]!.content)];
      if (!key.curve) throw new Error("This ECDSA curve is not supported.");
      key.type = `ecdsa-sha2-${key.curve}`;
      key.scalar = unsigned(top[1]!.content);
      key.point = top.find((node) => node.tag === 0xa1)?.children[0]?.content.subarray(1);
      break;
    case "PRIVATE KEY": {
      const algorithm = oidText(top[1]!.children[0]!.content);
      const inner = readDer(top[2]!.content)[0];
      if (algorithm === RSA_OID) rsaPrivate(readDer(top[2]!.content)[0]!.children);
      else if (algorithm === EC_OID) {
        key.curve = CURVE_OIDS[oidText(top[1]!.children[1]!.content)];
        if (!key.curve) throw new Error("This ECDSA curve is not supported.");
        key.type = `ecdsa-sha2-${key.curve}`;
        key.scalar = unsigned(inner!.children[1]!.content);
        key.point = inner!.children.find((node) => node.tag === 0xa1)?.children[0]?.content.subarray(1);
      } else if (algorithm === ED25519_OID) {
        key.type = "ssh-ed25519";
        key.seed = inner!.content;
        if (key.seed.length !== 32) throw new Error("The Ed25519 key has an unexpected length.");
      } else {
        throw new Error(`This key algorithm (OID ${algorithm}) is not supported.`);
      }
      break;
    }
  }
  if (key.scalar) key.scalar = unsigned(key.scalar);
  return key;
}

/** Derives the public half of PEM private keys that do not include it. */
async function completePemKey(key: SshPrivateKey, der: Uint8Array): Promise<SshPrivateKey> {
  const empty = (value?: Uint8Array): boolean => !value || value.length === 0 || (value.length === 1 && value[0] === 0);
  if (key.type === "ssh-rsa" && (empty(key.n) || empty(key.e))) throw new Error("The RSA key is incomplete or damaged.");
  if (key.type.startsWith("ecdsa-") && empty(key.scalar) && empty(key.point)) throw new Error("The ECDSA key is incomplete or damaged.");
  if (key.type.startsWith("ecdsa-") && key.scalar && !key.point) {
    const privateKey = await crypto.subtle.importKey("pkcs8", new Uint8Array(der), { name: "ECDSA", namedCurve: NAMED_CURVES[key.curve!] }, true, ["sign"]);
    const jwk = (await crypto.subtle.exportKey("jwk", privateKey)) as JsonWebKey;
    key.point = concat(new Uint8Array([4]), base64UrlToBytes(jwk.x!), base64UrlToBytes(jwk.y!));
  }
  if (key.type === "ssh-ed25519" && key.seed && !key.ed25519) key.ed25519 = await ed25519PublicFromSeed(key.seed);
  key.blob = encodePublicKeyBlob(key);
  return key;
}

async function ed25519PublicFromSeed(seed: Uint8Array): Promise<Uint8Array> {
  try {
    const der = concat(new Uint8Array([0x30, 0x47, 0x02, 0x01, 0x00, 0x30, 0x05, 0x06, 0x03, 0x2b, 0x65, 0x70, 0x04, 0x22, 0x04, 0x20]), seed);
    const imported = await crypto.subtle.importKey("pkcs8", new Uint8Array(der), "Ed25519", true, ["sign"]);
    return base64UrlToBytes((await crypto.subtle.exportKey("jwk", imported) as JsonWebKey).x!);
  } catch {
    // Browsers without Ed25519 in Web Crypto use node-forge for the one curve operation.
    const forge = (await import("node-forge")).default;
    const pair = forge.pki.ed25519.generateKeyPair({ seed });
    return new Uint8Array(pair.publicKey);
  }
}

// ---------------------------------------------------------------------------
// Generation
// ---------------------------------------------------------------------------

/** Generates a key pair with Web Crypto. Keys are unencrypted, like ssh-keygen without a passphrase. */
export async function generateKey(algorithm: SshKeyAlgorithm, comment = ""): Promise<SshPrivateKey> {
  if (!globalThis.crypto?.subtle) throw new Error("Key generation needs a secure context. Open this page over HTTPS.");
  const subtle = crypto.subtle;
  const key: SshPrivateKey = { type: "", blob: new Uint8Array() };
  if (algorithm.startsWith("rsa")) {
    const pair = await subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: algorithm === "rsa4096" ? 4096 : 3072, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"]);
    const jwk = (await subtle.exportKey("jwk", pair.privateKey)) as JsonWebKey;
    key.type = "ssh-rsa";
    key.n = base64UrlToBytes(jwk.n!);
    key.e = base64UrlToBytes(jwk.e!);
    key.d = base64UrlToBytes(jwk.d!);
    key.p = base64UrlToBytes(jwk.p!);
    key.q = base64UrlToBytes(jwk.q!);
    key.iqmp = base64UrlToBytes(jwk.qi!);
  } else if (algorithm.startsWith("ecdsa")) {
    const curve = ({ ecdsa256: "nistp256", ecdsa384: "nistp384", ecdsa521: "nistp521" } as const)[algorithm as "ecdsa256" | "ecdsa384" | "ecdsa521"];
    const pair = await subtle.generateKey({ name: "ECDSA", namedCurve: NAMED_CURVES[curve] }, true, ["sign", "verify"]);
    key.type = `ecdsa-sha2-${curve}`;
    key.curve = curve;
    key.point = new Uint8Array(await subtle.exportKey("raw", pair.publicKey));
    key.scalar = unsigned(base64UrlToBytes(((await subtle.exportKey("jwk", pair.privateKey)) as JsonWebKey).d!));
  } else {
    key.type = "ssh-ed25519";
    key.seed = randomBytes(32);
    key.ed25519 = await ed25519PublicFromSeed(key.seed);
  }
  key.comment = comment;
  key.blob = encodePublicKeyBlob(key);
  return key;
}
