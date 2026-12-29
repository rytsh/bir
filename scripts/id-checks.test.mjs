import assert from "node:assert/strict";
import test from "node:test";
import { cardNetwork, checkId, detectKind, generateTestId, ID_KINDS } from "../src/lib/id-checks.ts";

test("every sample is valid and detected", () => {
  for (const [kind, { sample }] of Object.entries(ID_KINDS)) {
    assert.equal(detectKind(sample), kind);
    assert.equal(checkId(sample).valid, true, `${kind}: ${checkId(sample).problem}`);
  }
});

test("published IBAN examples are valid", () => {
  for (const iban of ["GB29 NWBK 6016 1331 9268 19", "DE89 3704 0044 0532 0130 00", "NL91 ABNA 0417 1643 00", "FR14 2004 1010 0505 0001 3M02 606", "NO93 8601 1117 947", "MT84 MALT 0110 0001 2345 MTLC AST0 01S"]) {
    assert.equal(checkId(iban).valid, true, iban);
  }
});

test("IBAN mistakes are explained", () => {
  assert.match(checkId("TR33 0006 1005 1978 6457 8413 27").problem, /check digits do not match/);
  assert.match(checkId("TR33 0006 1005 1978 6457 8413 2").problem, /has 26 characters. This one has 25/);
  assert.match(checkId("US12 3456", "iban").problem, /not a country that uses IBANs/);
  assert.equal(checkId(checkId("TR00 0006 1005 1978 6457 8413 26").corrected).cleaned, "TR330006100519786457841326");
});

test("TCKN and VKN check digits are verified", () => {
  assert.equal(checkId("10000000146", "tckn").valid, true);
  assert.equal(checkId("10000000147", "tckn").valid, false);
  assert.equal(checkId("10000000147", "tckn").corrected, "10000000146");
  assert.match(checkId("01234567890", "tckn").problem, /start with 0/);
  assert.match(checkId("123", "vkn").problem, /10 digits/);
  assert.equal(checkId("1234567891", "vkn").corrected, "1234567890");
});

test("generated test numbers pass their own check", () => {
  for (const kind of Object.keys(ID_KINDS)) {
    for (let index = 0; index < 200; index++) {
      const value = generateTestId(kind);
      assert.equal(checkId(value, kind).valid, true, `${kind} ${value}`);
    }
  }
});

test("card networks are recognized", () => {
  assert.equal(cardNetwork("4111111111111111"), "Visa");
  assert.equal(cardNetwork("5555555555554444"), "Mastercard");
  assert.equal(cardNetwork("2221000000000009"), "Mastercard");
  assert.equal(cardNetwork("2230000000000000"), "Mastercard");
  assert.equal(cardNetwork("378282246310005"), "American Express");
  assert.equal(cardNetwork("9792000000000001"), "Troy");
  assert.equal(checkId("378282246310005").formatted, "3782 822463 10005");
});
