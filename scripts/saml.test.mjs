import assert from "node:assert/strict";
import test from "node:test";
import { deflateRawSync } from "node:zlib";
import { checkSaml, decodeSaml, formatXml } from "../src/lib/saml.ts";

const XML = `<samlp:Response xmlns:samlp="urn:oasis:names:tc:SAML:2.0:protocol" xmlns:saml="urn:oasis:names:tc:SAML:2.0:assertion" ID="_r" Version="2.0" IssueInstant="2026-01-01T00:00:00Z" Destination="https://sp/acs" InResponseTo="_q"><saml:Issuer>https://idp</saml:Issuer><samlp:Status><samlp:StatusCode Value="urn:oasis:names:tc:SAML:2.0:status:Success"/></samlp:Status><saml:Assertion ID="_a"><saml:Issuer>https://idp</saml:Issuer><ds:Signature xmlns:ds="http://www.w3.org/2000/09/xmldsig#"><ds:SignedInfo><ds:SignatureMethod Algorithm="http://www.w3.org/2000/09/xmldsig#rsa-sha1"/></ds:SignedInfo><ds:KeyInfo><ds:X509Data><ds:X509Certificate>MII
A</ds:X509Certificate></ds:X509Data></ds:KeyInfo></ds:Signature><saml:Subject><saml:NameID Format="urn:oasis:names:tc:SAML:1.1:nameid-format:emailAddress">a&amp;b@x.io</saml:NameID><saml:SubjectConfirmation><saml:SubjectConfirmationData Recipient="https://sp/acs" NotOnOrAfter="2026-01-01T00:05:00Z"/></saml:SubjectConfirmation></saml:Subject><saml:Conditions NotBefore="2026-01-01T00:00:00Z" NotOnOrAfter="2026-01-01T00:05:00Z"><saml:AudienceRestriction><saml:Audience>sp</saml:Audience></saml:AudienceRestriction></saml:Conditions><saml:AttributeStatement><saml:Attribute Name="groups" FriendlyName="g"><saml:AttributeValue>007</saml:AttributeValue><saml:AttributeValue>dev</saml:AttributeValue></saml:Attribute></saml:AttributeStatement></saml:Assertion></samlp:Response>`;

test("all bindings decode to the same message", () => {
  const post = Buffer.from(XML).toString("base64");
  const redirect = deflateRawSync(XML).toString("base64");
  for (const input of [XML, post, encodeURIComponent(post), redirect, `https://sp/?SAMLResponse=${encodeURIComponent(redirect)}&RelayState=a%2Fb`]) {
    const message = decodeSaml(input);
    assert.equal(message.issuer, "https://idp");
    const [assertion] = message.assertions;
    assert.equal(message.assertions.length, 1);
    assert.equal(assertion.nameId, "a&b@x.io");
    assert.deepEqual(assertion.attributes, [{ name: "groups", friendlyName: "g", values: ["007", "dev"] }]);
    assert.deepEqual(message.certificates, ["MIIA"]);
    assert.ok(assertion.signed && !message.signed);
  }
  assert.equal(decodeSaml(`SAMLResponse=${encodeURIComponent(post)}&RelayState=a%2Fb`).relayState, "a/b");
});

test("checks depend on the time and algorithm", () => {
  const message = decodeSaml(XML);
  const text = (now) => checkSaml(message, Date.parse(now)).map((item) => item.message).join("\n");
  assert.match(text("2026-01-01T00:01:00Z"), /within its valid time/);
  assert.match(text("2026-01-02T00:00:00Z"), /expired/);
  assert.match(text("2025-01-01T00:00:00Z"), /not valid yet/);
  assert.match(text("2026-01-01T00:01:00Z"), /SHA-1/);
  assert.match(checkSaml(decodeSaml(XML.replace(/<ds:Signature [\s\S]*<\/ds:Signature>/, ""))).map((item) => item.message).join(), /Neither/);
});

test("unsafe and wrong input is rejected", () => {
  assert.throws(() => decodeSaml(`<!DOCTYPE x [<!ENTITY a "b">]>${XML}`), /DOCTYPE/);
  assert.throws(() => decodeSaml("<html></html>"), /not a SAML/);
  assert.throws(() => decodeSaml("hello world!"), /not a SAML/);
  assert.throws(() => decodeSaml(XML.slice(0, -20)), /not valid/);
  assert.throws(() => decodeSaml(deflateRawSync(Buffer.alloc(20e6, "<")).toString("base64")), /too large/);
});

test("formatting only adds whitespace", () => {
  assert.equal(formatXml('<a><b x="1>2">t</b><c/><d></d></a>'), '<a>\n  <b x="1>2">t</b>\n  <c/>\n  <d></d>\n</a>');
});
