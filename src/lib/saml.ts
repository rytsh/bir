import { XMLParser, XMLValidator } from "fast-xml-parser";
import { Inflate } from "fflate";

export interface SamlCheck {
  level: "ok" | "warning" | "error" | "info";
  message: string;
}

export interface SamlAssertion {
  id: string;
  issuer: string;
  nameId: string;
  nameIdFormat: string;
  notBefore: string;
  notOnOrAfter: string;
  audiences: string[];
  recipient: string;
  inResponseTo: string;
  confirmationExpires: string;
  authnInstant: string;
  authnContext: string;
  sessionIndex: string;
  attributes: { name: string; friendlyName: string; values: string[] }[];
  signed: boolean;
}

export interface SamlMessage {
  xml: string;
  binding: string;
  relayState: string;
  type: string;
  id: string;
  issuer: string;
  issueInstant: string;
  destination: string;
  inResponseTo: string;
  /** Other attributes of an AuthnRequest, such as AssertionConsumerServiceURL. */
  details: { label: string; value: string }[];
  status: string;
  statusMessage: string;
  signed: boolean;
  signatureAlgorithms: string[];
  encryptedAssertions: number;
  assertions: SamlAssertion[];
  /** Base64 DER certificates embedded in signatures or metadata. */
  certificates: string[];
}

type Node = Record<string, unknown>;

const MAX_XML_BYTES = 5 * 1024 * 1024;

function inflateRaw(bytes: Uint8Array): Uint8Array {
  const chunks: Uint8Array[] = [];
  let size = 0;
  const stream = new Inflate((chunk) => {
    size += chunk.length;
    if (size > MAX_XML_BYTES) throw new Error("The message is too large.");
    chunks.push(chunk);
  });
  stream.push(bytes, true);
  const result = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    result.set(chunk, offset);
    offset += chunk.length;
  }
  return result;
}

const looksLikeXml = (text: string): boolean => /^\uFEFF?\s*<[?!A-Za-z]/.test(text);

export function extractSaml(input: string): { xml: string; binding: string; relayState: string } {
  let text = input.trim();
  if (!text) throw new Error("Paste a SAML message.");
  if (looksLikeXml(text)) return { xml: text, binding: "XML", relayState: "" };

  let relayState = "";
  const parameter = /(?:^|[?&\s])SAML(?:Response|Request)=([^&\s]+)/i.exec(text);
  if (parameter) {
    const relay = /(?:^|[?&\s])RelayState=([^&\s]+)/i.exec(text);
    if (relay) {
      try {
        relayState = decodeURIComponent(relay[1]!.replaceAll("+", " "));
      } catch {
        relayState = relay[1]!;
      }
    }
    text = parameter[1]!;
  }
  for (let pass = 0; pass < 2 && /%[0-9a-f]{2}/i.test(text); pass++) text = decodeURIComponent(text);
  const base64 = text.replace(/^["']|["']$/g, "").replace(/\s/g, "").replaceAll("-", "+").replaceAll("_", "/").replace(/=+$/, "");
  if (!/^[A-Za-z0-9+/]+$/.test(base64) || base64.length % 4 === 1) throw new Error("This is not a SAML message. Paste XML, Base64, or a URL with SAMLRequest or SAMLResponse.");
  const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
  const plain = new TextDecoder().decode(bytes);
  if (looksLikeXml(plain)) return { xml: plain, binding: "HTTP-POST (Base64)", relayState };
  try {
    const xml = new TextDecoder().decode(inflateRaw(bytes));
    if (looksLikeXml(xml)) return { xml, binding: "HTTP-Redirect (DEFLATE + Base64)", relayState };
  } catch (error) {
    if ((error as Error).message.includes("too large")) throw error;
  }
  throw new Error("The decoded data is not XML. The message may be cut off.");
}

const nodes = (value: unknown): Node[] => (value === undefined || value === null ? [] : (Array.isArray(value) ? value : [value]).map((item) => (typeof item === "object" ? (item as Node) : { "#text": item })));
const child = (node: Node | undefined, name: string): Node | undefined => nodes(node?.[name])[0];
const attribute = (node: Node | undefined, name: string): string => (node?.[`@${name}`] === undefined ? "" : String(node[`@${name}`]));
const content = (node: Node | undefined): string => (node?.["#text"] === undefined ? "" : String(node["#text"]).trim());
const short = (urn: string): string => urn.split(/[:#/]/).filter(Boolean).pop() ?? urn;

function collect(value: unknown, name: string, result: Node[] = []): Node[] {
  if (Array.isArray(value)) value.forEach((item) => collect(item, name, result));
  else if (value && typeof value === "object") {
    for (const [key, item] of Object.entries(value)) {
      if (key === name) result.push(...nodes(item));
      if (!key.startsWith("@")) collect(item, name, result);
    }
  }
  return result;
}

function readAssertion(node: Node): SamlAssertion {
  const subject = child(node, "Subject");
  const nameId = child(subject, "NameID");
  const confirmation = child(child(subject, "SubjectConfirmation"), "SubjectConfirmationData");
  const conditions = child(node, "Conditions");
  const authn = child(node, "AuthnStatement");
  return {
    id: attribute(node, "ID"),
    issuer: content(child(node, "Issuer")),
    nameId: content(nameId) || (child(subject, "EncryptedID") ? "(encrypted)" : ""),
    nameIdFormat: short(attribute(nameId, "Format")),
    notBefore: attribute(conditions, "NotBefore"),
    notOnOrAfter: attribute(conditions, "NotOnOrAfter"),
    audiences: nodes(conditions?.AudienceRestriction).flatMap((restriction) => nodes(restriction.Audience).map(content)),
    recipient: attribute(confirmation, "Recipient"),
    inResponseTo: attribute(confirmation, "InResponseTo"),
    confirmationExpires: attribute(confirmation, "NotOnOrAfter"),
    authnInstant: attribute(authn, "AuthnInstant"),
    authnContext: short(content(child(child(authn, "AuthnContext"), "AuthnContextClassRef"))),
    sessionIndex: attribute(authn, "SessionIndex"),
    attributes: nodes(node.AttributeStatement).flatMap((statement) => nodes(statement.Attribute).map((item) => ({
      name: attribute(item, "Name"),
      friendlyName: attribute(item, "FriendlyName"),
      values: nodes(item.AttributeValue).map((value) => content(value) || content(child(value, "NameID"))),
    }))),
    signed: Boolean(child(node, "Signature")),
  };
}

export function decodeSaml(input: string): SamlMessage {
  const { xml, binding, relayState } = extractSaml(input);
  if (/<!DOCTYPE/i.test(xml)) throw new Error("The message contains a DOCTYPE. SAML does not allow it, and it can be an XXE attack.");
  const valid = XMLValidator.validate(xml, { allowBooleanAttributes: false });
  if (valid !== true) throw new Error(`The XML is not valid: ${valid.err.msg} (line ${valid.err.line})`);
  const document = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: "@", removeNSPrefix: true, parseTagValue: false, parseAttributeValue: false, ignoreDeclaration: true, ignorePiTags: true }).parse(xml) as Node;
  const type = Object.keys(document).find((key) => !key.startsWith("#") && !key.startsWith("@")) ?? "";
  const root = child(document, type);
  if (!root) throw new Error("The message has no content.");
  if (!/^(Response|Assertion|AuthnRequest|LogoutRequest|LogoutResponse|EntityDescriptor|EntitiesDescriptor|ArtifactResponse|ArtifactResolve|Envelope)$/.test(type)) throw new Error(`<${type}> is not a SAML message.`);

  const status = collect(root, "Status")[0];
  const statusCode = child(status, "StatusCode");
  const innerCode = attribute(child(statusCode, "StatusCode"), "Value");
  const details = ([
    ["Response URL (ACS)", attribute(root, "AssertionConsumerServiceURL")],
    ["Response binding", short(attribute(root, "ProtocolBinding"))],
    ["Force login", attribute(root, "ForceAuthn")],
    ["Passive", attribute(root, "IsPassive")],
    ["NameID policy", short(attribute(child(root, "NameIDPolicy"), "Format"))],
    ["NameID", type === "LogoutRequest" ? content(child(root, "NameID")) : ""],
    ["Entity ID", attribute(root, "entityID")],
    ["Valid until", attribute(root, "validUntil")],
    ...(type === "EntityDescriptor" ? [...collect(root, "SingleSignOnService"), ...collect(root, "AssertionConsumerService"), ...collect(root, "SingleLogoutService")].map((service): [string, string] => [short(attribute(service, "Binding")), attribute(service, "Location")]) : []),
  ] as [string, string][]).filter(([, value]) => value).map(([label, value]) => ({ label, value }));

  return {
    xml, binding, relayState, type,
    id: attribute(root, "ID"),
    issuer: content(child(root, "Issuer")),
    issueInstant: attribute(root, "IssueInstant"),
    destination: attribute(root, "Destination"),
    inResponseTo: attribute(root, "InResponseTo"),
    details,
    status: [attribute(statusCode, "Value"), innerCode].filter(Boolean).map(short).join(" / "),
    statusMessage: content(child(status, "StatusMessage")),
    signed: Boolean(child(root, "Signature")),
    signatureAlgorithms: [...new Set([...collect(root, "SignatureMethod"), ...collect(root, "DigestMethod")].map((item) => attribute(item, "Algorithm")).filter(Boolean).map((value) => value.split("#").pop() ?? value))],
    encryptedAssertions: collect(root, "EncryptedAssertion").length,
    assertions: (type === "Assertion" ? [root] : collect(root, "Assertion")).map(readAssertion),
    certificates: [...new Set(collect(root, "X509Certificate").map((item) => content(item).replace(/\s/g, "")).filter(Boolean))],
  };
}

export function checkSaml(message: SamlMessage, now: number = Date.now()): SamlCheck[] {
  const checks: SamlCheck[] = [];
  const add = (level: SamlCheck["level"], text: string): void => void checks.push({ level, message: text });
  if (message.status) {
    if (message.status === "Success") add("ok", "The status is Success.");
    else add("error", `The status is ${message.status}${message.statusMessage ? `: ${message.statusMessage}` : "."}`);
  }
  for (const assertion of message.assertions) {
    const start = Date.parse(assertion.notBefore);
    const end = Date.parse(assertion.notOnOrAfter);
    if (now < start) add("error", "The assertion is not valid yet. Check the clocks on both servers.");
    else if (now >= end) add("warning", "The assertion has expired. This is normal for an old message.");
    else if (!Number.isNaN(end)) add("ok", "The assertion is within its valid time.");
    if (!assertion.audiences.length) add("warning", "The assertion has no audience, so it is not limited to one service.");
    if (message.type === "Response" && message.destination && assertion.recipient && message.destination !== assertion.recipient) add("warning", "Destination and Recipient are different.");
    if (message.type === "Response" && !message.signed && !assertion.signed) add("error", "Neither the response nor the assertion is signed.");
  }
  if (message.type === "Response" && message.assertions.length && !message.inResponseTo) add("info", "There is no InResponseTo, so the login was started by the identity provider.");
  if (message.assertions.length > 1) add("warning", "There is more than one assertion. Check that your service reads the signed one.");
  if (message.encryptedAssertions) add("info", "An assertion is encrypted. Its content cannot be shown without the service provider's private key.");
  if (message.signatureAlgorithms.some((algorithm) => /(^|-)sha1$/i.test(algorithm))) add("warning", "The signature uses SHA-1, which is outdated. Use SHA-256.");
  if (message.signed || message.assertions.some((assertion) => assertion.signed)) add("info", "A signature is present, but this tool does not verify it.");
  return checks;
}

export function formatXml(xml: string): string {
  let depth = 0;
  const tokens = xml.replace(/>\s+</g, "><").match(/<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<(?:"[^"]*"|'[^']*'|[^>"'])*>|[^<]+/g) ?? [];
  const lines: string[] = [];
  for (let index = 0; index < tokens.length; index++) {
    const token = tokens[index]!;
    if (token.startsWith("</")) {
      depth = Math.max(0, depth - 1);
      lines.push("  ".repeat(depth) + token);
    } else if (/^<[^!?]/.test(token) && !token.endsWith("/>")) {
      if (tokens[index + 1]?.startsWith("</")) lines.push("  ".repeat(depth) + token + tokens[++index]);
      else if (tokens[index + 2]?.startsWith("</") && !tokens[index + 1]!.startsWith("<")) {
        lines.push("  ".repeat(depth) + token + tokens[index + 1]!.trim() + tokens[index + 2]);
        index += 2;
      } else lines.push("  ".repeat(depth++) + token);
    } else if (token.trim()) lines.push("  ".repeat(depth) + token.trim());
  }
  return lines.join("\n");
}
