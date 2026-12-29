export const PBKDF2_ITERATIONS = 600_000;

// DER content bytes of the object identifiers in an encrypted PKCS#8 key.
const OID_PBES2 = [0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x05, 0x0d];
const OID_PBKDF2 = [0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x05, 0x0c];
const OID_HMAC_SHA256 = [0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x02, 0x09];
const OID_AES256_CBC = [0x60, 0x86, 0x48, 0x01, 0x65, 0x03, 0x04, 0x01, 0x2a];

function der(tag: number, ...parts: ArrayLike<number>[]): Uint8Array<ArrayBuffer> {
  const length = parts.reduce((sum, part) => sum + part.length, 0);
  const size: number[] = [];
  for (let rest = length; rest > 0; rest = Math.floor(rest / 256)) size.unshift(rest % 256);
  const header = length < 128 ? [tag, length] : [tag, 0x80 | size.length, ...size];
  const output = new Uint8Array(header.length + length);
  output.set(header);
  let offset = header.length;
  for (const part of parts) {
    output.set(part, offset);
    offset += part.length;
  }
  return output;
}

const sequence = (...parts: ArrayLike<number>[]): Uint8Array => der(0x30, ...parts);
const oid = (bytes: number[]): Uint8Array => der(0x06, bytes);
const octets = (bytes: Uint8Array): Uint8Array => der(0x04, bytes);

function integer(value: number): Uint8Array {
  const bytes: number[] = [];
  for (let rest = value; rest > 0; rest = Math.floor(rest / 256)) bytes.unshift(rest % 256);
  if (!bytes.length || bytes[0] & 0x80) bytes.unshift(0);
  return der(0x02, bytes);
}

export function toPem(data: ArrayBuffer | Uint8Array, label: string): string {
  let binary = "";
  for (const byte of new Uint8Array(data)) binary += String.fromCharCode(byte);
  return `-----BEGIN ${label}-----\n${btoa(binary).match(/.{1,64}/g)?.join("\n") ?? ""}\n-----END ${label}-----\n`;
}

/** Encrypts a PKCS#8 key as standard PBES2 (PBKDF2 with SHA-256, AES-256-CBC), which OpenSSL can read. */
export async function encryptPkcs8(pkcs8: ArrayBuffer, passphrase: string, iterations = PBKDF2_ITERATIONS): Promise<Uint8Array<ArrayBuffer>> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(16));
  const material = await crypto.subtle.importKey("raw", new TextEncoder().encode(passphrase), "PBKDF2", false, ["deriveKey"]);
  const key = await crypto.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt, iterations }, material, { name: "AES-CBC", length: 256 }, false, ["encrypt"]);
  const encrypted = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-CBC", iv }, key, pkcs8));

  const derivation = sequence(oid(OID_PBKDF2), sequence(octets(salt), integer(iterations), sequence(oid(OID_HMAC_SHA256), der(0x05))));
  const cipher = sequence(oid(OID_AES256_CBC), octets(iv));
  return der(0x30, sequence(oid(OID_PBES2), sequence(derivation, cipher)), octets(encrypted));
}

export async function generateRsaPem(bits: number, passphrase = ""): Promise<{ publicKey: string; privateKey: string }> {
  const pair = await crypto.subtle.generateKey(
    { name: "RSA-OAEP", modulusLength: bits, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" },
    true,
    ["encrypt", "decrypt"],
  );
  const pkcs8 = await crypto.subtle.exportKey("pkcs8", pair.privateKey);
  return {
    publicKey: toPem(await crypto.subtle.exportKey("spki", pair.publicKey), "PUBLIC KEY"),
    privateKey: passphrase ? toPem(await encryptPkcs8(pkcs8, passphrase), "ENCRYPTED PRIVATE KEY") : toPem(pkcs8, "PRIVATE KEY"),
  };
}
