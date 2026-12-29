import assert from "node:assert/strict";
import { createCipheriv, createDecipheriv, createHash, pbkdf2Sync } from "node:crypto";
import test from "node:test";
import CryptoJS from "crypto-js";
import { decodeCiphertext, decryptAes, decryptOpenSsl, deriveFromPassword, encodeBytes, encryptAes, encryptOpenSsl, ivLength, parseHexField, randomBytes } from "../src/lib/aes.ts";

const TEXTS = ["a", "abc", "exactly 16 bytes", "Merhaba dünya 🚀\n".repeat(50), "x".repeat(300_000)];
const MODES = ["aes-256-cbc", "aes-256-ctr", "aes-256-gcm"];

test("every mode and output format decrypts its own output", async () => {
  for (const mode of MODES) {
    for (const format of ["hex", "base64"]) {
      for (const text of TEXTS) {
        const options = { key: randomBytes(32), iv: randomBytes(ivLength(mode)), aad: "header" };
        const { ciphertext, tag } = await encryptAes(text, mode, options);
        const encoded = encodeBytes(ciphertext, format);
        assert.equal(await decryptAes(decodeCiphertext(encoded, format), mode, { ...options, tag }), text);
        // Short Base64 can look like hex, so only longer text is detected reliably.
        if (format === "hex" || text.length > 50) assert.equal(await decryptAes(decodeCiphertext(encoded), mode, { ...options, tag }), text);
      }
    }
  }
});

test("results match OpenSSL in every mode, without padding in CTR", async () => {
  const key = randomBytes(32);
  for (const mode of MODES) {
    const iv = randomBytes(ivLength(mode));
    const { ciphertext, tag } = await encryptAes("hello", mode, { key, iv });
    const cipher = createCipheriv(mode, key, iv);
    assert.deepEqual(Buffer.from(ciphertext), Buffer.concat([cipher.update("hello"), cipher.final()]));
    if (tag) assert.deepEqual(Buffer.from(tag), cipher.getAuthTag());
    if (mode === "aes-256-ctr") assert.equal(ciphertext.length, 5);
  }
});

test("PBKDF2 gives the key and IV that earlier versions used", async () => {
  const salt = randomBytes(16);
  const { key, iv } = await deriveFromPassword("şifre", salt, 10_000);
  assert.deepEqual(Buffer.concat([key, iv]), pbkdf2Sync("şifre", salt, 10_000, 48, "sha256"));
  await assert.rejects(deriveFromPassword("a", salt, 0), /Iterations/);
});

test("the OpenSSL format works in both directions with CryptoJS and OpenSSL", async () => {
  const fromCryptoJs = CryptoJS.AES.encrypt("Merhaba", "secret").toString();
  assert.equal(await decryptOpenSsl(decodeCiphertext(fromCryptoJs), "secret", "aes-256-cbc"), "Merhaba");
  const ours = encodeBytes(await encryptOpenSsl("Merhaba", "secret", "aes-256-cbc"), "base64");
  assert.equal(CryptoJS.AES.decrypt(ours, "secret").toString(CryptoJS.enc.Utf8), "Merhaba");

  const data = Buffer.from(await encryptOpenSsl("Merhaba", "secret", "aes-256-ctr"));
  let derived = Buffer.alloc(0);
  for (let block = Buffer.alloc(0); derived.length < 48; derived = Buffer.concat([derived, block])) {
    block = createHash("md5").update(Buffer.concat([block, Buffer.from("secret"), data.subarray(8, 16)])).digest();
  }
  const decipher = createDecipheriv("aes-256-ctr", derived.subarray(0, 32), derived.subarray(32));
  assert.equal(Buffer.concat([decipher.update(data.subarray(16)), decipher.final()]).toString(), "Merhaba");
});

test("padded CTR text from CryptoJS and earlier versions can still be read", async () => {
  const old = CryptoJS.AES.encrypt("old text", "secret", { mode: CryptoJS.mode.CTR }).toString();
  assert.equal(await decryptOpenSsl(decodeCiphertext(old), "secret", "aes-256-ctr", true), "old text");
  assert.notEqual(await decryptOpenSsl(decodeCiphertext(old), "secret", "aes-256-ctr"), "old text");
});

test("mistakes give a clear error", async () => {
  const options = { key: randomBytes(32), iv: randomBytes(16) };
  await assert.rejects(decryptAes(randomBytes(15), "aes-256-cbc", options), /multiple of 16/);
  await assert.rejects(decryptOpenSsl(randomBytes(32), "a", "aes-256-cbc"), /Salted__/);
  const gcm = { key: options.key, iv: randomBytes(12) };
  const { ciphertext } = await encryptAes("text", "aes-256-gcm", gcm);
  await assert.rejects(decryptAes(ciphertext, "aes-256-gcm", { ...gcm, tag: randomBytes(16) }), /Decryption failed/);
  assert.throws(() => parseHexField("abc", 32, "Key"), /Key must be exactly 64/);
  assert.throws(() => parseHexField("xy", 1, "Key"), /only hexadecimal/);
  assert.throws(() => decodeCiphertext("%%"), /valid Base64 or hexadecimal/);
});
