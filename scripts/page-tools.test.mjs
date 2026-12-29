import assert from "node:assert/strict";
import test from "node:test";
import { getAllTools } from "../src/data/tools.ts";
import { toolGuides } from "../src/data/toolGuides.ts";
import { PAGE_TOOLS, siteTools } from "../src/lib/page-tools.ts";

const call = async (page, name, args) => {
  const result = await PAGE_TOOLS[page].find((tool) => tool.name === name).execute(args, { signal: new AbortController().signal });
  return JSON.parse(JSON.stringify(result));
};
const JWT = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c";
const KEY = "MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEyrOcVUIOt13Z3CbNnk07zy3wNxiste1l1/a5jUihXQ0AGW1XiS1xfYcRPAp1yq5/dW9XC1wDPnC8Wub/MG7xaw==";
const CLIENT = Buffer.from('{"type":"webauthn.get","challenge":"YQ","origin":"https://example.com"}').toString("base64url");

/** One call per tool, with a value that must appear in the JSON result. */
const CASES = [
  ["string-inspector", "inspectText", { text: "a\u200bb" }, "U+200B"],
  ["text-stats", "analyzeText", { text: "Hello big world." }, '"words":3'],
  ["git-patch-viewer", "parsePatch", { patch: "diff --git a/x b/x\n--- a/x\n+++ b/x\n@@ -1 +1 @@\n-a\n+b\n" }, '"additions":1'],
  ["curl-converter", "convertCurl", { command: "curl https://example.com" }, "python"],
  ["json-toolkit", "queryJson", { json: '{"a":[{"b":1},{"b":2}]}', path: "$.a[*].b" }, "[1,2]"],
  ["json-toolkit", "generateTypes", { json: '{"a":1}', target: "typescript" }, "interface Root"],
  ["json-toolkit", "diffJson", { before: '{"a":1}', after: '{"a":2}' }, "replace"],
  ["env-converter", "parseEnv", { env: "A=1\nB=${A}2" }, '"B":"12"'],
  ["semver", "checkVersions", { range: "^1.2.0", versions: ["1.3.0", "2.0.0", "x"] }, '"highest":"1.3.0"'],
  ["docker-compose", "dockerRunToCompose", { commands: "docker run -p 80:80 nginx" }, "services:"],
  ["docker-compose", "composeToDockerRun", { compose: "services:\n  web:\n    image: nginx" }, "docker run"],
  ["query-plan", "analyzePlan", { plan: "Seq Scan on t  (cost=0.00..1.00 rows=1 width=4) (actual time=0.1..0.2 rows=1 loops=1)" }, "Seq Scan"],
  ["jwt", "decodeJwt", { token: JWT }, "John Doe"],
  ["jwt", "verifyJwt", { token: JWT, key: "your-256-bit-secret" }, '"valid":true'],
  ["luhn", "checkNumber", { number: "10000000146" }, '"valid":true'],
  ["luhn", "generateTestNumber", { kind: "vkn" }, '"'],
  ["asn1-viewer", "decodeAsn1", { data: KEY }, "ecPublicKey"],
  ["binary-decoder", "decodeBinary", { data: "a16161 01", format: "cbor" }, "a"],
  ["binary-decoder", "decodeBinary", { data: "08 96 01", format: "protobuf" }, "150"],
  ["saml-decoder", "decodeSaml", { message: '<samlp:AuthnRequest xmlns:samlp="urn:oasis:names:tc:SAML:2.0:protocol" ID="_1" Version="2.0"/>' }, "_1"],
  ["webhook", "verifyWebhook", { provider: "github", secret: "It's a Secret to Everybody", body: "Hello, World!", signature: "sha256=757107ea0eb2509fc211221cce984b8a37570b6d7586c22c46f4379c8b043e17" }, '"valid":true'],
  ["hash-generator", "hashText", { text: "abc" }, "ba7816bf"],
  ["password-strength", "checkPassword", { password: "password" }, '"score":0'],
  ["systemd", "checkUnit", { unit: "[Service]\nExecStart=ls | wc" }, "line"],
  ["gitignore", "checkIgnore", { gitignore: "*.log", paths: ["a.log", "a.txt"] }, '"ignored":true'],
  ["subnet-calculator", "describeSubnet", { cidr: "10.0.0.0/24", splitPrefix: 25 }, "10.0.0.128/25"],
  ["subnet-calculator", "mergeCidrs", { cidrs: ["10.0.0.0/25", "10.0.0.128/25"] }, "10.0.0.0/24"],
  ["csp-builder", "analyzeCsp", { policy: "script-src 'unsafe-inline'" }, "grade"],
  ["robots-txt", "testRobots", { robots: "User-agent: *\nDisallow: /a", userAgent: "Googlebot", url: "/a" }, "false"],
  ["url-inspector", "inspectUrl", { url: "https://example.com/?a=1&utm_source=x" }, '"withoutTracking":"https://example.com/?a=1"'],
  ["mail-headers", "analyzeMailHeaders", { headers: "From: a@example.com\nSubject: Hi\n" }, "checks"],
  ["mail-headers", "checkMailRecord", { record: "v=spf1 +all" }, "level"],
  ["openapi-viewer", "listOperations", { document: '{"openapi":"3.0.0","info":{"title":"T","version":"1"},"paths":{"/x":{"get":{"responses":{}}}}}' }, "/x"],
  ["passkey", "decodePasskey", { response: CLIENT }, "https://example.com"],
];

test("every agent tool works and returns JSON", async () => {
  for (const [page, name, args, expected] of CASES) {
    const text = JSON.stringify(await call(page, name, args));
    assert.ok(text.includes(expected), `${page}.${name}: ${text.slice(0, 300)}`);
  }
  const tested = new Set(CASES.map(([page, name]) => `${page}.${name}`));
  for (const [page, tools] of Object.entries(PAGE_TOOLS)) for (const tool of tools) assert.ok(tested.has(`${page}.${tool.name}`), `${page}.${tool.name} has no test`);
});

test("agent tools belong to real pages and check their arguments", async () => {
  const known = new Set(getAllTools().map((tool) => tool.id));
  for (const page of Object.keys(PAGE_TOOLS)) assert.ok(known.has(page), page);
  await assert.rejects(call("jwt", "decodeJwt", {}), /Missing argument: token/);
});

test("the home page tools find and open pages", async () => {
  const opened = [];
  const [find, open] = siteTools((path) => opened.push(path));
  const found = await find.execute({ query: "iban" }, {});
  assert.equal(found[0].id, "luhn");
  assert.deepEqual(await open.execute({ id: "luhn" }, {}), { opening: "/codecs/luhn/" });
  await new Promise((resolve) => setTimeout(resolve, 150));
  assert.deepEqual(opened, ["/codecs/luhn/"]);
  assert.throws(() => open.execute({ id: "nope" }, {}), /Unknown tool/);
});

test("every tool has a complete guide", () => {
  const ids = getAllTools().map((tool) => tool.id);
  for (const id of ids) {
    const guide = toolGuides[id];
    assert.ok(guide?.title && guide.intro && guide.steps.length && guide.faq.length, `${id} has no guide`);
  }
  for (const id of Object.keys(toolGuides)) assert.ok(ids.includes(id), `The guide ${id} has no tool`);
});
