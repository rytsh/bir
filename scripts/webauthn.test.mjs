import assert from "node:assert/strict";
import { createHash, generateKeyPairSync, sign } from "node:crypto";
import test from "node:test";
import { checkPasskey, parsePasskeyText, toBase64Url, verifyAssertion } from "../src/lib/webauthn.ts";

const bytes = (...parts) => Buffer.concat(parts.map((part) => (typeof part === "number" ? Buffer.from([part]) : Buffer.from(part))));
const text = (value) => bytes(0x60 + value.length, value);
const blob = (value) => (value.length < 24 ? bytes(0x40 + value.length, value) : value.length < 256 ? bytes(0x58, value.length, value) : bytes(0x59, value.length >> 8, value.length & 255, value));
const rpIdHash = createHash("sha256").update("example.com").digest();
const clientData = (type) => Buffer.from(JSON.stringify({ type, challenge: "Y2hhbGxlbmdl", origin: "https://login.example.com", crossOrigin: false }));

function registration(cose) {
  const id = Buffer.from("0123456789abcdef");
  const authData = bytes(rpIdHash, 0x5d, [0, 0, 0, 0], Buffer.alloc(16, 0xab), 0, id.length, id, cose);
  const attestation = bytes(0xa3, text("fmt"), text("none"), text("attStmt"), 0xa0, text("authData"), blob(authData));
  return JSON.stringify({ id: toBase64Url(id), type: "public-key", response: { attestationObject: toBase64Url(attestation), clientDataJSON: toBase64Url(clientData("webauthn.create")), transports: ["internal"] } });
}

function assertion(privateKey, algorithm) {
  const authData = bytes(rpIdHash, 0x1d, [0, 0, 0, 7]);
  const client = clientData("webauthn.get");
  const signature = sign(algorithm, bytes(authData, createHash("sha256").update(client).digest()), privateKey);
  return JSON.stringify({ credential: { id: "x", response: { authenticatorData: toBase64Url(authData), clientDataJSON: toBase64Url(client), signature: toBase64Url(signature) } } });
}

const ec = generateKeyPairSync("ec", { namedCurve: "P-256" });
const ecJwk = ec.publicKey.export({ format: "jwk" });
const ecCose = bytes(0xa5, 0x01, 0x02, 0x03, 0x26, 0x20, 0x01, 0x21, blob(Buffer.from(ecJwk.x, "base64url")), 0x22, blob(Buffer.from(ecJwk.y, "base64url")));

test("a registration is decoded", async () => {
  const report = parsePasskeyText(registration(ecCose));
  assert.equal(report.kind, "registration");
  assert.equal(report.attestationFormat, "none");
  assert.equal(report.authenticator.aaguid, "abababab-abab-abab-abab-abababababab");
  assert.equal(report.authenticator.credentialId, report.credentialId);
  assert.equal(report.authenticator.publicKey.algorithmName, "ES256");
  assert.equal(report.authenticator.publicKey.jwk.x, ecJwk.x);
  const checks = await checkPasskey(report, { challenge: "Y2hhbGxlbmdl" });
  assert.ok(checks.every((check) => check.level !== "error"), JSON.stringify(checks));
  assert.ok(checks.some((check) => check.message === "The RP ID is example.com."));
});

test("signatures are verified for EC, RSA, and Ed25519", async () => {
  const rsa = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const ed = generateKeyPairSync("ed25519");
  const rsaJwk = rsa.publicKey.export({ format: "jwk" });
  const rsaCose = bytes(0xa4, 0x01, 0x03, 0x03, 0x39, 0x01, 0x00, 0x20, blob(Buffer.from(rsaJwk.n, "base64url")), 0x21, blob(Buffer.from(rsaJwk.e, "base64url")));
  const edCose = bytes(0xa4, 0x01, 0x01, 0x03, 0x27, 0x20, 0x06, 0x21, blob(Buffer.from(ed.publicKey.export({ format: "jwk" }).x, "base64url")));
  for (const [name, pair, cose, algorithm] of [["ES256", ec, ecCose, "sha256"], ["RS256", rsa, rsaCose, "sha256"], ["EdDSA", ed, edCose, null]]) {
    const { publicKey } = parsePasskeyText(registration(cose)).authenticator;
    assert.equal(publicKey.algorithmName, name);
    for (let round = 0; round < 20; round++) {
      const report = parsePasskeyText(assertion(pair.privateKey, algorithm));
      assert.equal(report.authenticator.signCount, 7);
      assert.equal(await verifyAssertion(report, publicKey), true, name);
      report.authenticatorBytes = Uint8Array.from(report.authenticatorBytes, (byte, index) => (index === 36 ? byte ^ 1 : byte));
      assert.equal(await verifyAssertion(report, publicKey), false, name);
    }
  }
});

test("wrong values are reported", async () => {
  const report = parsePasskeyText(assertion(ec.privateKey, "sha256"));
  const checks = await checkPasskey(report, { rpId: "other.com", challenge: "bm8" });
  assert.equal(checks.filter((check) => check.level === "error").length, 2);
});

test("single values and bad input are handled", () => {
  assert.equal(parsePasskeyText(toBase64Url(clientData("webauthn.get"))).clientData.origin, "https://login.example.com");
  assert.equal(parsePasskeyText(toBase64Url(bytes(rpIdHash, 0x05, [0, 0, 1, 0]))).authenticator.signCount, 256);
  assert.throws(() => parsePasskeyText("{}"), /no passkey response/);
  assert.throws(() => parsePasskeyText("AAAA"), /at least 37 bytes/);
});
