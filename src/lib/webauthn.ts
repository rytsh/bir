import { decodeCbor, toHex } from "./binary-decode.ts";

export interface AuthenticatorFlags {
  userPresent: boolean;
  userVerified: boolean;
  backupEligible: boolean;
  backedUp: boolean;
  attestedData: boolean;
  extensionData: boolean;
}

export interface PasskeyPublicKey {
  algorithm: number;
  algorithmName: string;
  jwk: JsonWebKey;
}

export interface AuthenticatorData {
  rpIdHash: string;
  flags: AuthenticatorFlags;
  signCount: number;
  aaguid?: string;
  credentialId?: string;
  publicKey?: PasskeyPublicKey;
  extensions?: unknown;
}

export interface ClientData {
  type: string;
  challenge: string;
  origin: string;
  crossOrigin?: boolean;
  topOrigin?: string;
}

export interface PasskeyReport {
  kind: "registration" | "authentication";
  credentialId: string;
  clientData: ClientData | null;
  authenticator: AuthenticatorData | null;
  attestationFormat: string;
  attestationCertificates: Uint8Array[];
  signature: Uint8Array | null;
  userHandle: string;
  transports: string[];
  authenticatorBytes: Uint8Array | null;
  clientDataBytes: Uint8Array | null;
}

export interface PasskeyCheck {
  level: "ok" | "warning" | "error" | "info";
  message: string;
}

export const COSE_ALGORITHMS: Record<number, string> = {
  [-7]: "ES256",
  [-8]: "EdDSA",
  [-35]: "ES384",
  [-36]: "ES512",
  [-37]: "PS256",
  [-38]: "PS384",
  [-39]: "PS512",
  [-48]: "ML-DSA-44",
  [-49]: "ML-DSA-65",
  [-50]: "ML-DSA-87",
  [-257]: "RS256",
  [-258]: "RS384",
  [-259]: "RS512",
};

const EC_CURVES: Record<number, string> = { 1: "P-256", 2: "P-384", 3: "P-521" };

export function toBase64Url(data: ArrayBuffer | Uint8Array): string {
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function fromBase64Url(text: string): Uint8Array<ArrayBuffer> {
  const clean = text.replace(/\s/g, "").replace(/-/g, "+").replace(/_/g, "/").replace(/=+$/, "");
  if (clean.length % 4 === 1 || !/^[A-Za-z0-9+/]*$/.test(clean)) throw new Error("A value is not valid Base64URL.");
  return Uint8Array.from(atob(clean), (char) => char.charCodeAt(0));
}

const bytesOf = (value: unknown, field: string): Uint8Array => {
  if (value instanceof Uint8Array) return value;
  throw new Error(`The public key has no ${field}.`);
};

function readCoseKey(value: unknown): PasskeyPublicKey {
  if (!(value instanceof Map)) throw new Error("The public key is not a COSE key.");
  const type = value.get(1);
  const algorithm = Number(value.get(3));
  const algorithmName = COSE_ALGORITHMS[algorithm] ?? `COSE ${algorithm}`;
  const field = (key: number, name: string): string => toBase64Url(bytesOf(value.get(key), name));
  let jwk: JsonWebKey;
  if (type === 2) jwk = { kty: "EC", crv: EC_CURVES[Number(value.get(-1))] ?? "unknown", x: field(-2, "x"), y: field(-3, "y") };
  else if (type === 1) jwk = { kty: "OKP", crv: Number(value.get(-1)) === 6 ? "Ed25519" : `curve ${value.get(-1)}`, x: field(-2, "x") };
  else if (type === 3) jwk = { kty: "RSA", n: field(-1, "n"), e: field(-2, "e") };
  else if (type === 7) jwk = { kty: "AKP", alg: algorithmName, pub: field(-1, "key data") } as JsonWebKey;
  else throw new Error(`Unknown public key type ${String(type)}.`);
  return { algorithm, algorithmName, jwk };
}

const uuid = (bytes: Uint8Array): string => toHex(bytes).replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5");

export function parseAuthenticatorData(bytes: Uint8Array): AuthenticatorData {
  if (bytes.length < 37) throw new Error(`Authenticator data has at least 37 bytes. This has ${bytes.length}.`);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const flagByte = bytes[32];
  const flags: AuthenticatorFlags = {
    userPresent: (flagByte & 0x01) !== 0,
    userVerified: (flagByte & 0x04) !== 0,
    backupEligible: (flagByte & 0x08) !== 0,
    backedUp: (flagByte & 0x10) !== 0,
    attestedData: (flagByte & 0x40) !== 0,
    extensionData: (flagByte & 0x80) !== 0,
  };
  const result: AuthenticatorData = { rpIdHash: toHex(bytes.subarray(0, 32)), flags, signCount: view.getUint32(33) };
  let rest = bytes.subarray(37);
  if (flags.attestedData) {
    if (rest.length < 18) throw new Error("The credential data ends early.");
    const idLength = (rest[16] << 8) | rest[17];
    if (rest.length < 18 + idLength) throw new Error("The credential ID ends early.");
    result.aaguid = uuid(rest.subarray(0, 16));
    result.credentialId = toBase64Url(rest.subarray(18, 18 + idLength));
    rest = rest.subarray(18 + idLength);
  }
  if (flags.attestedData || flags.extensionData) {
    const values = decodeCbor(rest);
    if (flags.attestedData) result.publicKey = readCoseKey(values.shift());
    if (flags.extensionData) result.extensions = values.shift();
  }
  return result;
}

export function parseClientData(bytes: Uint8Array): ClientData {
  try {
    return JSON.parse(new TextDecoder().decode(bytes)) as ClientData;
  } catch {
    throw new Error("clientDataJSON is not valid JSON.");
  }
}

interface AttestationObject {
  format: string;
  authData: Uint8Array;
  certificates: Uint8Array[];
}

export function parseAttestationObject(bytes: Uint8Array): AttestationObject {
  const [value] = decodeCbor(bytes);
  const authData = value instanceof Map ? value.get("authData") : undefined;
  if (!(value instanceof Map) || !(authData instanceof Uint8Array)) throw new Error("This is not an attestation object.");
  const statement = value.get("attStmt");
  const chain = statement instanceof Map ? statement.get("x5c") : undefined;
  return {
    format: String(value.get("fmt") ?? ""),
    authData,
    certificates: Array.isArray(chain) ? chain.filter((item) => item instanceof Uint8Array) : [],
  };
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

/** Finds the credential in JSON that a site may have wrapped, for example `{ "credential": { … } }`. */
function findCredential(value: unknown, depth: number = 0): Record<string, unknown> | null {
  if (!isRecord(value) || depth > 4) return null;
  if (isRecord(value.response) && ("clientDataJSON" in value.response || "attestationObject" in value.response)) return value;
  if ("clientDataJSON" in value || "attestationObject" in value) return { response: value };
  for (const child of Object.values(value)) {
    const found = findCredential(child, depth + 1);
    if (found) return found;
  }
  return null;
}

/** Reads the JSON form of a credential, as made by `credential.toJSON()`. */
export function parseCredential(input: unknown): PasskeyReport {
  const credential = findCredential(input);
  if (!credential) throw new Error("There is no passkey response in this JSON. It needs a clientDataJSON or attestationObject field.");
  const response = credential.response as Record<string, unknown>;
  const read = (key: string): Uint8Array | null => (typeof response[key] === "string" && response[key] ? fromBase64Url(response[key]) : null);
  const attestation = read("attestationObject");
  const parsed = attestation ? parseAttestationObject(attestation) : null;
  const clientDataBytes = read("clientDataJSON");
  const authenticatorBytes = parsed?.authData ?? read("authenticatorData");
  const authenticator = authenticatorBytes ? parseAuthenticatorData(authenticatorBytes) : null;
  const id = credential.id ?? credential.rawId;
  return {
    kind: parsed ? "registration" : "authentication",
    credentialId: typeof id === "string" ? id : authenticator?.credentialId ?? "",
    clientData: clientDataBytes ? parseClientData(clientDataBytes) : null,
    authenticator,
    attestationFormat: parsed?.format ?? "",
    attestationCertificates: parsed?.certificates ?? [],
    signature: read("signature"),
    userHandle: typeof response.userHandle === "string" ? response.userHandle : "",
    transports: Array.isArray(response.transports) ? response.transports.map(String) : [],
    authenticatorBytes,
    clientDataBytes,
  };
}

/** Reads credential JSON, or a single attestation object, authenticator data, or client data value. */
export function parsePasskeyText(text: string): PasskeyReport {
  const trimmed = text.trim();
  if (trimmed.startsWith("{")) {
    let json: unknown;
    try {
      json = JSON.parse(trimmed);
    } catch {
      throw new Error("The JSON is not valid.");
    }
    if (isRecord(json) && typeof json.challenge === "string" && typeof json.origin === "string") {
      return parseCredential({ clientDataJSON: toBase64Url(new TextEncoder().encode(trimmed)) });
    }
    return parseCredential(json);
  }
  const bytes = fromBase64Url(trimmed);
  const value = toBase64Url(bytes);
  if (bytes[0] === 0x7b) return parseCredential({ clientDataJSON: value });
  try {
    parseAttestationObject(bytes);
  } catch {
    return { ...parseCredential({ clientDataJSON: "" }), authenticator: parseAuthenticatorData(bytes), authenticatorBytes: bytes };
  }
  return parseCredential({ attestationObject: value });
}

async function sha256(data: Uint8Array): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", new Uint8Array(data)));
}

/** WebAuthn signs with DER-encoded ECDSA values, but Web Crypto expects r and s joined. */
export function derToRawSignature(der: Uint8Array, size: number): Uint8Array<ArrayBuffer> {
  const raw = new Uint8Array(size * 2);
  let offset = der[1] & 0x80 ? 2 + (der[1] & 0x7f) : 2;
  for (const part of [0, 1]) {
    if (der[0] !== 0x30 || der[offset] !== 0x02) throw new Error("The signature is not a DER ECDSA signature.");
    const length = der[offset + 1];
    const value = der.subarray(offset + 2, offset + 2 + length);
    const trimmed = value.subarray(Math.max(0, value.length - size));
    raw.set(trimmed, size * part + size - trimmed.length);
    offset += 2 + length;
  }
  return raw;
}

export async function verifyAssertion(report: PasskeyReport, key: PasskeyPublicKey): Promise<boolean> {
  if (!report.signature || !report.authenticatorBytes || !report.clientDataBytes) throw new Error("The signature, authenticatorData, and clientDataJSON are all needed.");
  const clientHash = await sha256(report.clientDataBytes);
  const signed = new Uint8Array(report.authenticatorBytes.length + clientHash.length);
  signed.set(report.authenticatorBytes);
  signed.set(clientHash, report.authenticatorBytes.length);

  const { jwk, algorithmName } = key;
  let importAlgorithm: AlgorithmIdentifier | RsaHashedImportParams | EcKeyImportParams;
  let verifyAlgorithm: AlgorithmIdentifier | EcdsaParams | RsaPssParams;
  let signature = new Uint8Array(report.signature);
  const hash = `SHA-${algorithmName.slice(-3)}`;
  if (jwk.kty === "EC") {
    importAlgorithm = { name: "ECDSA", namedCurve: jwk.crv ?? "" };
    verifyAlgorithm = { name: "ECDSA", hash };
    signature = derToRawSignature(signature, jwk.crv === "P-521" ? 66 : jwk.crv === "P-384" ? 48 : 32);
  } else if (jwk.kty === "RSA") {
    const name = algorithmName.startsWith("PS") ? "RSA-PSS" : "RSASSA-PKCS1-v1_5";
    importAlgorithm = { name, hash };
    verifyAlgorithm = name === "RSA-PSS" ? { name, saltLength: Number(algorithmName.slice(-3)) / 8 } : { name };
  } else if (jwk.crv === "Ed25519") {
    importAlgorithm = verifyAlgorithm = { name: "Ed25519" };
  } else throw new Error(`${algorithmName} signatures cannot be checked in the browser yet.`);

  const cryptoKey = await crypto.subtle.importKey("jwk", jwk, importAlgorithm, false, ["verify"]);
  return crypto.subtle.verify(verifyAlgorithm, cryptoKey, signature, signed);
}

export interface ExpectedValues {
  /** Domain such as example.com. */
  rpId?: string;
  /** Base64URL challenge that was sent. */
  challenge?: string;
}

export async function checkPasskey(report: PasskeyReport, expected: ExpectedValues = {}): Promise<PasskeyCheck[]> {
  const checks: PasskeyCheck[] = [];
  const add = (level: PasskeyCheck["level"], message: string): void => void checks.push({ level, message });
  const { clientData, authenticator } = report;

  if (clientData) {
    const type = report.kind === "registration" ? "webauthn.create" : "webauthn.get";
    if (clientData.type !== type && (authenticator || report.signature)) add("error", `The type is ${clientData.type}, but ${type} is expected.`);
    if (expected.challenge) {
      const same = expected.challenge.replace(/=+$/, "") === clientData.challenge;
      add(same ? "ok" : "error", same ? "The challenge matches." : "The challenge is different from the one that was sent.");
    }
    if (clientData.crossOrigin) add("warning", "The request came from an iframe on another site.");
  }

  if (authenticator) {
    let rpId = expected.rpId?.trim().toLowerCase() ?? "";
    let source = "";
    if (!rpId && clientData?.origin) {
      try {
        rpId = new URL(clientData.origin).hostname;
        source = " from the origin";
      } catch {
        rpId = "";
      }
    }
    if (rpId) {
      // A site may use its own domain or any parent domain as the RP ID.
      const candidates = source ? rpId.split(".").map((_, index, parts) => parts.slice(index).join(".")) : [rpId];
      let match = "";
      for (const candidate of candidates) {
        if (toHex(await sha256(new TextEncoder().encode(candidate))) === authenticator.rpIdHash) match = candidate;
      }
      if (match) add("ok", `The RP ID is ${match}.`);
      else add("error", `The RP ID hash does not match ${rpId}${source}.`);
    }
    const { flags } = authenticator;
    add(flags.userPresent ? "ok" : "error", flags.userPresent ? "The user was present." : "The user presence flag is missing. Servers must reject this response.");
    add(flags.userVerified ? "ok" : "warning", flags.userVerified ? "The user was verified with a fingerprint, face, or PIN." : "The user was not verified. Reject this if you require user verification.");
    if (flags.backedUp && !flags.backupEligible) add("error", "The backup flags contradict each other.");
    else if (flags.backedUp) add("info", "The passkey is synced, so it can be used on other devices.");
    else if (flags.backupEligible) add("info", "The passkey can be synced, but it is not backed up yet.");
    else add("info", "The passkey stays on this device or security key.");
    if (authenticator.signCount === 0) add("info", "The signature counter is 0. Synced passkeys usually do not count, so do not use it to detect copies.");
  }

  if (report.kind === "registration" && report.attestationFormat === "none") add("info", "There is no attestation, so the type of authenticator is not proven. This is normal for passkeys.");
  return checks;
}
