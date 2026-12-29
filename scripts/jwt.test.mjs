import assert from "node:assert/strict";
import test from "node:test";
import * as jose from "jose";
import { checkClaims, decodeJwtParts, verifyJwt } from "../src/lib/jwt.ts";

const sign = (alg, key, header = {}) => new jose.SignJWT({ name: "Ağaç" }).setProtectedHeader({ alg, ...header }).sign(key);

test("HMAC secrets as text, Base64, and hex", async () => {
  const bytes = new TextEncoder().encode("a-secret-that-is-long-enough-1234");
  const token = await sign("HS256", bytes);
  assert.equal(decodeJwtParts(`Bearer ${token}`).payload.name, "Ağaç");
  assert.equal(await verifyJwt(token, "a-secret-that-is-long-enough-1234"), true);
  assert.equal(await verifyJwt(token, Buffer.from(bytes).toString("base64"), "base64"), true);
  assert.equal(await verifyJwt(token, Buffer.from(bytes).toString("hex"), "hex"), true);
  assert.equal(await verifyJwt(token, "wrong"), false);
});

test("public keys, JWK, and JWKS", async () => {
  for (const alg of ["RS256", "PS256", "ES256", "EdDSA"]) {
    const { publicKey, privateKey } = await jose.generateKeyPair(alg, { extractable: true });
    const other = await jose.exportJWK((await jose.generateKeyPair(alg, { extractable: true })).publicKey);
    const jwk = await jose.exportJWK(publicKey);
    const token = await sign(alg, privateKey, { kid: "two" });
    assert.equal(await verifyJwt(token, await jose.exportSPKI(publicKey)), true, alg);
    assert.equal(await verifyJwt(token, JSON.stringify(jwk)), true);
    assert.equal(await verifyJwt(token, JSON.stringify(await jose.exportJWK(privateKey))), true);
    assert.equal(await verifyJwt(token, JSON.stringify(other)), false);
    assert.equal(await verifyJwt(token, JSON.stringify({ keys: [{ ...other, kid: "one" }, { ...jwk, kid: "two" }] })), true);
    await assert.rejects(verifyJwt(token, JSON.stringify({ keys: [{ ...jwk, kid: "one" }] })), /kid/);
  }
});

test("unsafe and broken tokens are rejected", async () => {
  await assert.rejects(verifyJwt("eyJhbGciOiJub25lIn0.e30.", "x"), /none/);
  const { publicKey } = await jose.generateKeyPair("RS256", { extractable: true });
  const token = await sign("HS256", new TextEncoder().encode("x".repeat(32)));
  await assert.rejects(verifyJwt(token, JSON.stringify(await jose.exportJWK(publicKey))), /cannot verify/);
  assert.throws(() => decodeJwtParts("a.b"));
  assert.throws(() => decodeJwtParts("a.b.c.d.e"), /JWE/);
});

test("claims", () => {
  const levels = (payload) => checkClaims(payload, 1_000_000).map((check) => check.level);
  assert.deepEqual(levels({ exp: 999 }), ["error"]);
  assert.deepEqual(levels({ exp: 1001, nbf: 1001 }), ["ok", "error"]);
  assert.deepEqual(levels({}), ["warning"]);
  assert.deepEqual(levels({ exp: "1" }), ["error"]);
});
