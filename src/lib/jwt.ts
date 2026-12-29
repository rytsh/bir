import * as jose from "jose";

export interface JwtParts {
  header: Record<string, unknown>;
  payload: unknown;
}

export interface JwtCheck {
  level: "ok" | "warning" | "error" | "info";
  message: string;
}

export type SecretEncoding = "text" | "base64" | "hex";

const decodePart = (part: string, name: string): unknown => {
  try {
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(jose.base64url.decode(part)));
  } catch {
    throw new Error(`The ${name} is not valid Base64URL-encoded JSON`);
  }
};

export const decodeJwtParts = (token: string): JwtParts => {
  const parts = token.trim().replace(/^Bearer\s+/i, "").split(".");
  if (parts.length === 5) throw new Error("This is an encrypted token (JWE). It cannot be read without its key.");
  if (parts.length !== 3) throw new Error("Invalid JWT format. Expected 3 parts separated by dots.");
  const header = decodePart(parts[0], "header");
  if (header === null || typeof header !== "object" || Array.isArray(header)) throw new Error("The header must be a JSON object");
  return { header: header as Record<string, unknown>, payload: decodePart(parts[1], "payload") };
};

export const secretBytes = (secret: string, encoding: SecretEncoding): Uint8Array => {
  if (encoding === "text") return new TextEncoder().encode(secret);
  const source = secret.replace(/\s/g, "");
  if (encoding === "hex") {
    if (!/^([0-9a-f]{2})+$/i.test(source)) throw new Error("The secret is not valid hex");
    return Uint8Array.from(source.match(/../g) ?? [], (byte) => parseInt(byte, 16));
  }
  try {
    return jose.base64url.decode(source.replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, ""));
  } catch {
    throw new Error("The secret is not valid Base64");
  }
};

const publicPart = (jwk: jose.JWK): jose.JWK => {
  const { d: _d, p: _p, q: _q, dp: _dp, dq: _dq, qi: _qi, oth: _oth, key_ops: _ops, use: _use, ...rest } = jwk;
  return rest;
};

const KEY_TYPES: Record<string, string> = { HS: "oct", RS: "RSA", PS: "RSA", ES: "EC", Ed: "OKP" };

const importJwk = async (jwk: jose.JWK, alg: string): Promise<jose.CryptoKey | Uint8Array> => {
  if (jwk.kty !== KEY_TYPES[alg.slice(0, 2)]) throw new Error(`A ${jwk.kty ?? "missing"} key cannot verify ${alg}`);
  return jose.importJWK(jwk.kty === "oct" ? jwk : publicPart(jwk), alg);
};

export const loadVerificationKeys = async (
  text: string,
  header: Record<string, unknown>,
  encoding: SecretEncoding = "text",
): Promise<(jose.CryptoKey | Uint8Array)[]> => {
  const source = text.trim();
  const alg = String(header.alg ?? "");
  if (!source) throw new Error("Enter a key to check the signature");
  if (source.startsWith("{")) {
    let value: jose.JWK & { keys?: jose.JWK[] };
    try {
      value = JSON.parse(source);
    } catch {
      throw new Error("The key is not valid JSON");
    }
    if (!Array.isArray(value.keys)) return [await importJwk(value, alg)];
    const type = KEY_TYPES[alg.slice(0, 2)];
    const candidates = value.keys.filter((key) => key.kty === type && (!key.alg || key.alg === alg) && key.use !== "enc");
    const matches = header.kid === undefined ? candidates : candidates.filter((key) => key.kid === header.kid);
    if (!matches.length) throw new Error(header.kid === undefined ? `The key set has no key for ${alg}` : `The key set has no ${alg} key with kid "${header.kid}"`);
    return Promise.all(matches.map((key) => importJwk(key, alg)));
  }
  if (alg.startsWith("HS")) return [secretBytes(text, encoding)];
  if (source.includes("BEGIN CERTIFICATE")) return [await jose.importX509(source, alg)];
  if (source.includes("BEGIN PUBLIC KEY")) return [await jose.importSPKI(source, alg)];
  if (source.includes("BEGIN RSA PUBLIC KEY")) throw new Error("PKCS#1 keys are not supported. Convert it with: openssl rsa -RSAPublicKey_in -in key.pem -pubout");
  if (source.includes("PRIVATE KEY")) throw new Error("Use the public key to verify, not the private key");
  throw new Error("Use a PEM public key, a certificate, a JWK, or a JWKS");
};

export const verifyJwt = async (token: string, keyText: string, encoding: SecretEncoding = "text"): Promise<boolean> => {
  const source = token.trim().replace(/^Bearer\s+/i, "");
  const { header } = decodeJwtParts(source);
  const alg = String(header.alg ?? "");
  if (alg.toLowerCase() === "none") throw new Error('This token uses "none" and has no signature. Never accept it.');
  if (!/^(HS|RS|PS|ES)(256|384|512)$|^EdDSA$|^Ed25519$/.test(alg)) throw new Error(`Algorithm "${alg}" is not supported`);
  for (const key of await loadVerificationKeys(keyText, header, encoding)) {
    try {
      await jose.compactVerify(source, key, { algorithms: [alg] });
      return true;
    } catch (issue) {
      if (!(issue instanceof jose.errors.JWSSignatureVerificationFailed)) throw issue;
    }
  }
  return false;
};

export const checkClaims = (payload: unknown, now = Date.now()): JwtCheck[] => {
  if (payload === null || typeof payload !== "object" || Array.isArray(payload)) return [];
  const claims = payload as Record<string, unknown>;
  const checks: JwtCheck[] = [];
  const read = (name: string): number | null => {
    const value = claims[name];
    if (value === undefined) return null;
    if (typeof value !== "number" || !Number.isFinite(value)) {
      checks.push({ level: "error", message: `"${name}" must be a number of seconds` });
      return null;
    }
    if (value > 1e11) checks.push({ level: "warning", message: `"${name}" looks like milliseconds. JWT times are in seconds` });
    return value * 1000;
  };
  const show = (time: number): string => {
    const date = new Date(time);
    return Number.isNaN(date.getTime()) ? "an invalid date" : date.toLocaleString();
  };
  const exp = read("exp");
  const nbf = read("nbf");
  const iat = read("iat");
  if (exp !== null) checks.push(exp <= now ? { level: "error", message: `Expired on ${show(exp)}` } : { level: "ok", message: `Expires on ${show(exp)}` });
  else if (claims.exp === undefined) checks.push({ level: "warning", message: 'No "exp" claim, so the token never expires' });
  if (nbf !== null && nbf > now) checks.push({ level: "error", message: `Not valid before ${show(nbf)}` });
  if (iat !== null) checks.push(iat > now + 60_000 ? { level: "warning", message: `Issued in the future: ${show(iat)}` } : { level: "info", message: `Issued on ${show(iat)}` });
  return checks;
};
