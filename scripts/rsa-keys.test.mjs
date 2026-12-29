import assert from "node:assert/strict";
import { createPrivateKey, createPublicKey, privateDecrypt, publicEncrypt } from "node:crypto";
import test from "node:test";
import { decodeAsn1Text, formatAsn1 } from "../src/lib/asn1.ts";
import { generateRsaPem } from "../src/lib/rsa-keys.ts";

test("a key with a passphrase opens in OpenSSL and matches its public key", async () => {
  const passphrase = " gizli şifre ";
  const { publicKey, privateKey } = await generateRsaPem(2048, passphrase);
  assert.match(privateKey, /^-----BEGIN ENCRYPTED PRIVATE KEY-----\n/);
  const key = createPrivateKey({ key: privateKey, passphrase });
  assert.equal(key.asymmetricKeyDetails.modulusLength, 2048);
  assert.equal(createPublicKey(key).export({ type: "spki", format: "pem" }), publicKey);
  assert.equal(privateDecrypt(key, publicEncrypt(publicKey, Buffer.from("test"))).toString(), "test");
  assert.throws(() => createPrivateKey({ key: privateKey, passphrase: "wrong" }));
  assert.match(formatAsn1(decodeAsn1Text(privateKey)[0].nodes), /pbes2[\s\S]*pbkdf2[\s\S]*INTEGER 600000[\s\S]*hmacWithSHA256[\s\S]*aes256-CBC/);
});

test("a key without a passphrase is plain PKCS#8", async () => {
  const { publicKey, privateKey } = await generateRsaPem(2048);
  assert.match(privateKey, /^-----BEGIN PRIVATE KEY-----\n/);
  assert.equal(createPublicKey(createPrivateKey(privateKey)).export({ type: "spki", format: "pem" }), publicKey);
});
