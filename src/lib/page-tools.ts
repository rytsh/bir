import { getAllTools } from "../data/tools.ts";
import type { PageTool } from "./pageMcp.ts";
import { normalizePagePath } from "./paths.ts";

type Args = Record<string, any>;
type Schema = Record<string, unknown>;

/** Turns bytes, big integers, and maps into values that JSON can carry. */
export function toPlain(value: unknown): unknown {
  if (typeof value === "bigint") return value.toString();
  if (value instanceof Uint8Array) return Array.from(value, (byte) => byte.toString(16).padStart(2, "0")).join("");
  if (value instanceof RegExp) return value.source;
  if (value instanceof Date) return value.toISOString();
  if (value instanceof Map) return Object.fromEntries([...value].map(([key, item]) => [String(key), toPlain(item)]));
  if (Array.isArray(value)) return value.map(toPlain);
  if (typeof value === "object" && value !== null) return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, toPlain(item)]));
  return value;
}

const string = (description: string, values?: readonly string[]): Schema => ({ type: "string", description, ...(values ? { enum: values } : {}) });
const integer = (description: string): Schema => ({ type: "integer", description });
const boolean = (description: string): Schema => ({ type: "boolean", description });
const list = (description: string): Schema => ({ type: "array", items: { type: "string" }, description });

/** A tool that only computes a result. `required` lists the arguments that must be present. */
function pure(name: string, description: string, properties: Record<string, Schema>, required: string[], run: (args: Args) => unknown): PageTool {
  return {
    name,
    description,
    inputSchema: { type: "object", properties, required },
    annotations: { readOnlyHint: true },
    execute: async (args) => {
      for (const key of required) if (args[key] === undefined) throw new Error(`Missing argument: ${key}`);
      return toPlain(await run(args));
    },
  };
}

/** WebMCP tools by tool id. Tools that control their page register in their own component. */
export const PAGE_TOOLS: Record<string, PageTool[]> = {
  "string-inspector": [
    pure("inspectText", "Find hidden, invisible, and look-alike Unicode characters in a text.", { text: string("Text to inspect") }, ["text"], async ({ text }) => {
      const lib = await import("./stringInspect.ts");
      const chars = lib.inspectChars(text);
      const stats = lib.computeStats(text);
      return { stats, findings: lib.findIssues(text, chars, stats), suspicious: chars.filter((char) => char.suspicious).slice(0, 200).map(({ hex, name, index }) => ({ hex, name, index })) };
    }),
  ],
  "text-stats": [
    pure("analyzeText", "Count words, characters, and sentences, and calculate reading time and readability scores.", { text: string("Text to analyze"), topWords: integer("How many frequent words to return. Default 20") }, ["text"], async ({ text, topWords = 20 }) => {
      const lib = await import("./text-stats.ts");
      return { ...lib.analyzeText(text), frequentWords: lib.wordFrequency(text, { hideStopWords: true }).slice(0, topWords) };
    }),
  ],
  "git-patch-viewer": [
    pure("parsePatch", "Summarize a Git patch or unified diff: files, additions, deletions, and hunk headers.", { patch: string("Patch or diff text") }, ["patch"], async ({ patch }) => {
      const files = (await import("./git-patch.ts")).parsePatch(patch);
      return files.map(({ oldPath, newPath, additions, deletions, binary, hunks }) => ({ oldPath, newPath, additions, deletions, binary, hunks: hunks.map((hunk) => hunk.header) }));
    }),
  ],
  "curl-converter": [
    pure("convertCurl", "Convert a curl command to code. The request is not sent.", { command: string("curl command"), target: string("Target id such as python, go, or fetch. Leave out to list all targets") }, ["command"], async ({ command, target }) => {
      const { CURL_TARGETS } = await import("./curl-targets.ts");
      const found = CURL_TARGETS.find((item) => item.id === target);
      if (!found) return { targets: CURL_TARGETS.map((item) => item.id) };
      const library = (await import("curlconverter")) as unknown as Record<string, (command: string) => [string, [string, string][]]>;
      const [code, warnings] = library[`${found.fn}Warn`](command);
      return { code, warnings: warnings.map(([, message]) => message) };
    }),
  ],
  "json-toolkit": [
    pure("queryJson", "Run a JSONPath query on a JSON document.", { json: string("JSON document"), path: string("JSONPath, for example $.items[*].id") }, ["json", "path"], async ({ json, path }) => {
      const { JSONPath } = await import("jsonpath-plus");
      return JSONPath({ path, json: JSON.parse(json), eval: "safe" });
    }),
    pure("generateTypes", "Generate types or a JSON Schema from a JSON sample.", { json: string("JSON sample"), target: string("Output language", ["typescript", "go", "rust", "jsonSchema"]), rootName: string("Name of the root type. Default Root") }, ["json", "target"], async ({ json, target, rootName = "Root" }) =>
      (await import("./jsonTypes.ts")).generateTypes(JSON.parse(json), target, { rootName, optionalNullable: true })),
    pure("diffJson", "Create a JSON Patch (RFC 6902) or Merge Patch (RFC 7396) that turns one document into another.", { before: string("Original JSON"), after: string("Changed JSON"), format: string("Patch format. Default patch", ["patch", "merge"]) }, ["before", "after"], async ({ before, after, format }) => {
      const lib = await import("./json-patch.ts");
      return (format === "merge" ? lib.createMergePatch : lib.createPatch)(JSON.parse(before), JSON.parse(after));
    }),
  ],
  "env-converter": [
    pure("parseEnv", "Parse a .env file into keys and values, with errors and duplicate keys.", { env: string(".env content"), expand: boolean("Replace ${VAR} references. Default true") }, ["env"], async ({ env, expand = true }) => {
      const lib = await import("./env.ts");
      const parsed = lib.parseEnv(env);
      const entries = expand ? lib.expandEnv(parsed.entries) : parsed.entries;
      return { values: Object.fromEntries(entries.map(({ key, value }) => [key, value])), errors: parsed.errors, duplicates: parsed.duplicates };
    }),
  ],
  semver: [
    pure("checkVersions", "Check which versions satisfy an npm version range, sorted from newest to oldest.", { range: string("Range such as ^1.2.0"), versions: list("Versions to check") }, ["range", "versions"], async ({ range, versions }) => {
      const { default: semver } = await import("semver");
      if (!semver.validRange(range)) throw new Error(`"${range}" is not a valid range.`);
      const valid = (versions as string[]).filter((version) => semver.valid(version));
      return { satisfying: semver.rsort(valid.filter((version) => semver.satisfies(version, range))), highest: semver.maxSatisfying(valid, range), invalid: (versions as string[]).filter((version) => !semver.valid(version)) };
    }),
  ],
  "docker-compose": [
    pure("dockerRunToCompose", "Convert docker run commands to a compose.yaml file.", { commands: string("One or more docker run commands"), external: boolean("Use existing volumes and networks") }, ["commands"], async ({ commands, external = false }) => (await import("./docker-compose.ts")).runToCompose(commands, external)),
    pure("composeToDockerRun", "Convert a Compose file to docker run commands.", { compose: string("Compose YAML") }, ["compose"], async ({ compose }) => (await import("./docker-compose.ts")).composeToRun(compose)),
  ],
  "query-plan": [
    pure("analyzePlan", "Read PostgreSQL EXPLAIN output and list the slowest steps and warnings.", { plan: string("EXPLAIN output as text or JSON") }, ["plan"], async ({ plan }) => {
      const lib = await import("./query-plan.ts");
      const parsed = lib.parsePlan(plan);
      const nodes = lib.flatten(parsed.root).map(({ label, type, target, selfTime, planRows, actualRows, loops, warnings }) => ({ step: label || type, target, selfTime, planRows, actualRows, loops, warnings }));
      return { planningTime: parsed.planningTime, executionTime: parsed.executionTime, steps: nodes.sort((a, b) => (b.selfTime ?? 0) - (a.selfTime ?? 0)).slice(0, 50) };
    }),
  ],
  jwt: [
    pure("decodeJwt", "Decode a JSON Web Token and check its time claims. The signature is not verified.", { token: string("JWT") }, ["token"], async ({ token }) => {
      const lib = await import("./jwt.ts");
      const parts = lib.decodeJwtParts(token);
      return { ...parts, checks: lib.checkClaims(parts.payload) };
    }),
    pure("verifyJwt", "Verify the signature of a JSON Web Token.", { token: string("JWT"), key: string("Shared secret, PEM key or certificate, JWK, or JWKS"), secretEncoding: string("Encoding of a shared secret. Default text", ["text", "base64", "hex"]) }, ["token", "key"], async ({ token, key, secretEncoding = "text" }) => ({ valid: await (await import("./jwt.ts")).verifyJwt(token, key, secretEncoding) })),
  ],
  luhn: [
    pure("checkNumber", "Check the format and check digits of a card number, IBAN, Turkish identity number (TCKN), Turkish tax number (VKN), or IMEI.", { number: string("Number to check"), kind: string("Type. Detected when left out", ["card", "iban", "tckn", "vkn", "imei"]) }, ["number"], async ({ number, kind }) => (await import("./id-checks.ts")).checkId(number, kind)),
    pure("generateTestNumber", "Generate a random number with correct check digits for software tests.", { kind: string("Type", ["card", "iban", "tckn", "vkn", "imei"]) }, ["kind"], async ({ kind }) => (await import("./id-checks.ts")).generateTestId(kind)),
  ],
  "asn1-viewer": [
    pure("decodeAsn1", "Decode ASN.1 data (PEM, Base64, or hex) and return its structure as indented text.", { data: string("PEM, Base64, or hex") }, ["data"], async ({ data }) => {
      const lib = await import("./asn1.ts");
      return lib.decodeAsn1Text(data).map(({ label, nodes }) => ({ label, structure: lib.formatAsn1(nodes) }));
    }),
  ],
  "binary-decoder": [
    pure("decodeBinary", "Decode MessagePack, CBOR, or Protobuf data without a schema.", { data: string("Hex or Base64"), format: string("Data format", ["msgpack", "cbor", "protobuf"]) }, ["data", "format"], async ({ data, format }) => {
      const lib = await import("./binary-decode.ts");
      const { bytes } = lib.parseBytes(data);
      if (format === "protobuf") return lib.decodeProtobuf(bytes);
      return (format === "cbor" ? lib.decodeCbor : lib.decodeMsgpack)(bytes).map((value) => lib.formatValue(value, true));
    }),
  ],
  "saml-decoder": [
    pure("decodeSaml", "Decode a SAML response or request and check it for common problems. The signature is not verified.", { message: string("Base64 value, redirect URL, or XML") }, ["message"], async ({ message }) => {
      const lib = await import("./saml.ts");
      const { xml: _, ...decoded } = lib.decodeSaml(message);
      return { ...decoded, checks: lib.checkSaml(lib.decodeSaml(message)) };
    }),
  ],
  webhook: [
    pure("verifyWebhook", "Check a webhook signature and explain why it does not match.", { provider: string("Sender", ["github", "stripe", "slack", "standard", "shopify", "custom"]), secret: string("Webhook secret"), body: string("Raw request body"), signature: string("Signature header value"), timestamp: string("Timestamp header, for Slack and Standard Webhooks"), id: string("Message id header, for Standard Webhooks") }, ["provider", "secret", "body", "signature"], async ({ provider, secret, body, signature, timestamp = "", id = "" }) =>
      (await import("./webhook.ts")).verifyWebhook({ provider, secret, body, signature, timestamp, id, hash: "SHA-256" })),
  ],
  "hash-generator": [
    pure("hashText", "Hash a text.", { text: string("Text to hash, as UTF-8"), algorithms: list("Algorithm ids such as sha256, blake3, or crc32. Default sha256") }, ["text"], async ({ text, algorithms = ["sha256"] }) => {
      const lib = await import("./hashes.ts");
      const unknown = (algorithms as string[]).filter((id) => !lib.getAlgorithm(id));
      if (unknown.length) throw new Error(`Unknown algorithm: ${unknown.join(", ")}. Use one of ${lib.HASH_ALGORITHMS.map((item) => item.id).join(", ")}.`);
      return lib.hashData(new TextEncoder().encode(text), algorithms);
    }),
  ],
  "password-strength": [
    pure("checkPassword", "Estimate how hard a password is to guess.", { password: string("Password to check"), personal: list("Names or emails that make it easier to guess") }, ["password"], async ({ password, personal = [] }) => {
      const { score, bits, log10Guesses } = (await import("./password-strength.ts")).checkPassword(password, personal);
      return { score, bits, log10Guesses };
    }),
  ],
  systemd: [
    pure("checkUnit", "Find common mistakes in a systemd unit file.", { unit: string("Unit file content") }, ["unit"], async ({ unit }) => (await import("./systemd.ts")).checkUnit(unit)),
  ],
  gitignore: [
    pure("checkIgnore", "Test which .gitignore rule ignores each path.", { gitignore: string(".gitignore content"), paths: list("Paths relative to the repository. End folders with /") }, ["gitignore", "paths"], async ({ gitignore, paths }) => {
      const lib = await import("./gitignore.ts");
      const rules = lib.parseIgnore(gitignore);
      return (paths as string[]).map((path) => {
        const { ignored, rule, parent } = lib.checkIgnore(rules, path);
        return { path, ignored, rule: rule?.text, line: rule?.line, parent };
      });
    }),
  ],
  "subnet-calculator": [
    pure("describeSubnet", "Describe an IPv4 or IPv6 network, and optionally split it.", { cidr: string("Network such as 10.0.0.0/16"), splitPrefix: integer("Split into networks of this prefix length. Returns up to 256") }, ["cidr"], async ({ cidr, splitPrefix }) => {
      const lib = await import("./subnet.ts");
      const parsed = lib.parseCidr(cidr);
      const split = splitPrefix === undefined ? undefined : lib.splitCidr(parsed, splitPrefix);
      return { network: lib.formatCidr(lib.networkOf(parsed)), lastAddress: lib.formatIp(lib.lastAddress(parsed)), addresses: lib.cidrSize(parsed), usableHosts: lib.usableHosts(parsed), ...(split ? { totalSubnets: split.total, subnets: split.subnets.map(lib.formatCidr) } : {}) };
    }),
    pure("mergeCidrs", "Merge networks into the smallest list that covers the same addresses.", { cidrs: list("Networks") }, ["cidrs"], async ({ cidrs }) => {
      const lib = await import("./subnet.ts");
      return lib.aggregateCidrs((cidrs as string[]).map(lib.parseCidr)).map(lib.formatCidr);
    }),
  ],
  "csp-builder": [
    pure("analyzeCsp", "Grade a Content-Security-Policy and list its weaknesses.", { policy: string("Policy or header") }, ["policy"], async ({ policy }) => {
      const lib = await import("./csp.ts");
      const { policy: parsed, duplicates, unknown } = lib.parseCsp(policy);
      const findings = lib.analyzeCsp(parsed, { duplicates, unknown });
      return { ...lib.scoreFindings(findings), findings };
    }),
  ],
  "robots-txt": [
    pure("testRobots", "Check if a crawler may open a URL, and list problems in a robots.txt file.", { robots: string("robots.txt content"), userAgent: string("Crawler name such as Googlebot"), url: string("URL or path") }, ["robots", "userAgent", "url"], async ({ robots, userAgent, url }) => {
      const lib = await import("./robots.ts");
      const parsed = lib.parseRobots(robots);
      return { result: lib.isAllowed(parsed, userAgent, url), issues: parsed.issues };
    }),
  ],
  "url-inspector": [
    pure("inspectUrl", "Split a URL into its parts and remove tracking parameters. The URL is not opened.", { url: string("URL") }, ["url"], async ({ url }) => {
      const lib = await import("./url-inspector.ts");
      const parsed = lib.parseInspectedUrl(url);
      return { protocol: parsed.protocol, host: parsed.host, path: parsed.pathname, query: [...parsed.searchParams], fragment: parsed.hash, withoutTracking: lib.cleanTrackingParams(parsed).href };
    }),
  ],
  "mail-headers": [
    pure("analyzeMailHeaders", "Read email headers: route, delays, and SPF, DKIM, and DMARC results.", { headers: string("Raw headers or message") }, ["headers"], async ({ headers }) => {
      const { hops, totalDelay, auth, signatures, checks } = (await import("./mail-headers.ts")).analyzeMail(headers);
      return { hops, totalDelay, auth, signatures, checks };
    }),
    pure("checkMailRecord", "Check an SPF or DMARC record for mistakes.", { record: string("TXT record") }, ["record"], async ({ record }) => (await import("./mail-headers.ts")).checkRecord(record)),
  ],
  "openapi-viewer": [
    pure("listOperations", "List the endpoints of an OpenAPI or Swagger document.", { document: string("JSON or YAML") }, ["document"], async ({ document }) => {
      const api = (await import("./openapi.ts")).parseOpenApi(document);
      return { title: api.title, version: api.version, servers: api.servers, operations: api.operations.map(({ method, path, summary, tag, deprecated }) => ({ method, path, summary, tag, deprecated })) };
    }),
  ],
  passkey: [
    pure("decodePasskey", "Decode a WebAuthn registration or sign-in response and check it.", { response: string("Credential JSON, attestationObject, authenticatorData, or clientDataJSON"), rpId: string("Expected RP ID"), challenge: string("Expected challenge as Base64URL") }, ["response"], async ({ response, rpId, challenge }) => {
      const lib = await import("./webauthn.ts");
      const report = lib.parsePasskeyText(response);
      return { kind: report.kind, credentialId: report.credentialId, clientData: report.clientData, authenticator: report.authenticator, attestationFormat: report.attestationFormat, checks: await lib.checkPasskey(report, { rpId, challenge }) };
    }),
  ],
};

/** Tools for the home page, so an agent can find the right page. */
export function siteTools(open: (path: string) => void): PageTool[] {
  return [
    pure("findTools", "Search the tools on 1.tools. Pages with agentTools offer more callable tools once opened.", { query: string("Words to search for. Leave empty to list everything") }, [], ({ query = "" }) => {
      const words = String(query).toLowerCase().split(/\s+/).filter(Boolean);
      return getAllTools()
        .filter((tool) => words.every((word) => `${tool.name} ${tool.keywords} ${tool.description}`.toLowerCase().includes(word)))
        .map(({ id, name, description, path }) => ({ id, name, description, path, agentTools: PAGE_TOOLS[id]?.map((tool) => tool.name) }));
    }),
    {
      name: "openTool",
      description: "Open a tool page by its id.",
      inputSchema: { type: "object", properties: { id: string("Tool id from findTools") }, required: ["id"] },
      execute: ({ id }) => {
        const tool = getAllTools().find((item) => item.id === id);
        if (!tool) throw new Error(`Unknown tool: ${id}`);
        const path = normalizePagePath(tool.path);
        // Leave time for the result to reach the agent before this page's tools go away.
        setTimeout(() => open(path), 100);
        return { opening: path };
      },
    },
  ];
}
