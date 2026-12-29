import { toHex } from "./binary-decode.ts";

export type Asn1Class = "universal" | "application" | "context" | "private";

export interface Asn1Node {
  offset: number;
  headerLength: number;
  /** Content length in bytes, without the header and end marker. */
  length: number;
  /** Total size including the header and end marker. */
  size: number;
  indefinite: boolean;
  tagClass: Asn1Class;
  constructed: boolean;
  tag: number;
  name: string;
  value: string;
  /** Extra meaning, such as the name of an object identifier. */
  note: string;
  children: Asn1Node[];
  /** The children were found inside a BIT STRING or OCTET STRING. */
  encapsulated: boolean;
}

export interface Asn1Document {
  label: string;
  bytes: Uint8Array;
  nodes: Asn1Node[];
}

const MAX_DEPTH = 60;
const MAX_NODES = 50_000;
const CLASSES: Asn1Class[] = ["universal", "application", "context", "private"];

const TAG_NAMES: Record<number, string> = {
  0: "END OF CONTENTS",
  1: "BOOLEAN",
  2: "INTEGER",
  3: "BIT STRING",
  4: "OCTET STRING",
  5: "NULL",
  6: "OBJECT IDENTIFIER",
  7: "ObjectDescriptor",
  8: "EXTERNAL",
  9: "REAL",
  10: "ENUMERATED",
  11: "EMBEDDED PDV",
  12: "UTF8String",
  13: "RELATIVE-OID",
  14: "TIME",
  16: "SEQUENCE",
  17: "SET",
  18: "NumericString",
  19: "PrintableString",
  20: "TeletexString",
  21: "VideotexString",
  22: "IA5String",
  23: "UTCTime",
  24: "GeneralizedTime",
  25: "GraphicString",
  26: "VisibleString",
  27: "GeneralString",
  28: "UniversalString",
  30: "BMPString",
};

export const OID_NAMES: Record<string, string> = {
  "0.9.2342.19200300.100.1.1": "userId",
  "0.9.2342.19200300.100.1.25": "domainComponent",
  "1.2.840.10040.4.1": "dsa",
  "1.2.840.10040.4.3": "dsaWithSHA1",
  "1.2.840.10045.2.1": "ecPublicKey",
  "1.2.840.10045.3.1.7": "P-256 (prime256v1)",
  "1.2.840.10045.4.1": "ecdsaWithSHA1",
  "1.2.840.10045.4.3.2": "ecdsaWithSHA256",
  "1.2.840.10045.4.3.3": "ecdsaWithSHA384",
  "1.2.840.10045.4.3.4": "ecdsaWithSHA512",
  "1.2.840.10046.2.1": "dhPublicNumber",
  "1.2.840.113549.1.1.1": "rsaEncryption",
  "1.2.840.113549.1.1.5": "sha1WithRSAEncryption",
  "1.2.840.113549.1.1.7": "rsaesOaep",
  "1.2.840.113549.1.1.8": "mgf1",
  "1.2.840.113549.1.1.10": "rsassaPss",
  "1.2.840.113549.1.1.11": "sha256WithRSAEncryption",
  "1.2.840.113549.1.1.12": "sha384WithRSAEncryption",
  "1.2.840.113549.1.1.13": "sha512WithRSAEncryption",
  "1.2.840.113549.1.5.12": "pbkdf2",
  "1.2.840.113549.1.5.13": "pbes2",
  "1.2.840.113549.1.7.1": "pkcs7-data",
  "1.2.840.113549.1.7.2": "pkcs7-signedData",
  "1.2.840.113549.1.7.3": "pkcs7-envelopedData",
  "1.2.840.113549.1.7.6": "pkcs7-encryptedData",
  "1.2.840.113549.1.9.1": "emailAddress",
  "1.2.840.113549.1.9.3": "contentType",
  "1.2.840.113549.1.9.4": "messageDigest",
  "1.2.840.113549.1.9.5": "signingTime",
  "1.2.840.113549.1.9.7": "challengePassword",
  "1.2.840.113549.1.9.14": "extensionRequest",
  "1.2.840.113549.1.9.15": "smimeCapabilities",
  "1.2.840.113549.1.9.16.1.4": "timeStampToken info",
  "1.2.840.113549.1.9.16.2.14": "timeStampToken",
  "1.2.840.113549.1.9.16.2.47": "signingCertificateV2",
  "1.2.840.113549.1.9.20": "friendlyName",
  "1.2.840.113549.1.9.21": "localKeyID",
  "1.2.840.113549.1.9.22.1": "x509Certificate",
  "1.2.840.113549.1.12.10.1.1": "keyBag",
  "1.2.840.113549.1.12.10.1.2": "pkcs8ShroudedKeyBag",
  "1.2.840.113549.1.12.10.1.3": "certBag",
  "1.2.840.113549.2.9": "hmacWithSHA256",
  "1.2.840.113549.2.10": "hmacWithSHA384",
  "1.2.840.113549.2.11": "hmacWithSHA512",
  "1.3.6.1.4.1.311.60.2.1.2": "jurisdictionState",
  "1.3.6.1.4.1.311.60.2.1.3": "jurisdictionCountry",
  "1.3.6.1.4.1.11129.2.1.17": "Android key attestation",
  "1.3.6.1.4.1.11129.2.4.2": "certificate transparency SCTs",
  "1.3.6.1.4.1.11129.2.4.3": "certificate transparency poison",
  "1.3.6.1.4.1.45724.1.1.4": "FIDO AAGUID",
  "1.3.6.1.4.1.45724.2.1.1": "FIDO U2F transports",
  "1.3.6.1.5.5.7.1.1": "authorityInfoAccess",
  "1.3.6.1.5.5.7.1.24": "tlsFeature",
  "1.3.6.1.5.5.7.2.1": "certificate practice statement",
  "1.3.6.1.5.5.7.2.2": "user notice",
  "1.3.6.1.5.5.7.3.1": "serverAuth",
  "1.3.6.1.5.5.7.3.2": "clientAuth",
  "1.3.6.1.5.5.7.3.3": "codeSigning",
  "1.3.6.1.5.5.7.3.4": "emailProtection",
  "1.3.6.1.5.5.7.3.8": "timeStamping",
  "1.3.6.1.5.5.7.3.9": "OCSPSigning",
  "1.3.6.1.5.5.7.48.1": "OCSP",
  "1.3.6.1.5.5.7.48.1.1": "OCSP basic response",
  "1.3.6.1.5.5.7.48.2": "caIssuers",
  "1.3.101.110": "X25519",
  "1.3.101.111": "X448",
  "1.3.101.112": "Ed25519",
  "1.3.101.113": "Ed448",
  "1.3.14.3.2.26": "sha1",
  "1.3.132.0.10": "secp256k1",
  "1.3.132.0.34": "P-384 (secp384r1)",
  "1.3.132.0.35": "P-521 (secp521r1)",
  "2.5.4.3": "commonName",
  "2.5.4.4": "surname",
  "2.5.4.5": "serialNumber",
  "2.5.4.6": "countryName",
  "2.5.4.7": "localityName",
  "2.5.4.8": "stateOrProvinceName",
  "2.5.4.9": "streetAddress",
  "2.5.4.10": "organizationName",
  "2.5.4.11": "organizationalUnitName",
  "2.5.4.12": "title",
  "2.5.4.15": "businessCategory",
  "2.5.4.17": "postalCode",
  "2.5.4.42": "givenName",
  "2.5.4.97": "organizationIdentifier",
  "2.5.29.14": "subjectKeyIdentifier",
  "2.5.29.15": "keyUsage",
  "2.5.29.17": "subjectAltName",
  "2.5.29.18": "issuerAltName",
  "2.5.29.19": "basicConstraints",
  "2.5.29.20": "cRLNumber",
  "2.5.29.21": "cRLReason",
  "2.5.29.30": "nameConstraints",
  "2.5.29.31": "cRLDistributionPoints",
  "2.5.29.32": "certificatePolicies",
  "2.5.29.32.0": "anyPolicy",
  "2.5.29.35": "authorityKeyIdentifier",
  "2.5.29.37": "extKeyUsage",
  "2.16.840.1.101.3.4.1.2": "aes128-CBC",
  "2.16.840.1.101.3.4.1.6": "aes128-GCM",
  "2.16.840.1.101.3.4.1.42": "aes256-CBC",
  "2.16.840.1.101.3.4.1.46": "aes256-GCM",
  "2.16.840.1.101.3.4.2.1": "sha256",
  "2.16.840.1.101.3.4.2.2": "sha384",
  "2.16.840.1.101.3.4.2.3": "sha512",
  "2.16.840.1.101.3.4.3.17": "ML-DSA-44",
  "2.16.840.1.101.3.4.3.18": "ML-DSA-65",
  "2.16.840.1.101.3.4.3.19": "ML-DSA-87",
  "2.16.840.1.101.3.4.4.1": "ML-KEM-512",
  "2.16.840.1.101.3.4.4.2": "ML-KEM-768",
  "2.16.840.1.101.3.4.4.3": "ML-KEM-1024",
  "2.23.140.1.1": "extended validation",
  "2.23.140.1.2.1": "domain validated",
  "2.23.140.1.2.2": "organization validated",
  "2.23.140.1.2.3": "individual validated",
};

function oidArcs(bytes: Uint8Array): bigint[] {
  const arcs: bigint[] = [];
  let value = 0n;
  bytes.forEach((byte, index) => {
    value = (value << 7n) | BigInt(byte & 127);
    if (byte < 128) {
      arcs.push(value);
      value = 0n;
    } else if (index === bytes.length - 1) throw new Error("The object identifier ends early.");
  });
  return arcs;
}

export function decodeOid(bytes: Uint8Array): string {
  if (!bytes.length) throw new Error("The object identifier is empty.");
  const [first, ...rest] = oidArcs(bytes);
  const root = first < 40n ? 0n : first < 80n ? 1n : 2n;
  return [root, first - root * 40n, ...rest].join(".");
}

function decodeInteger(bytes: Uint8Array): bigint {
  if (!bytes.length) throw new Error("The integer is empty.");
  return BigInt.asIntN(bytes.length * 8, BigInt(`0x${toHex(bytes)}`));
}

function decodeTime(text: string, utc: boolean): string {
  const match = (utc ? /^(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})?(Z|[+-]\d{4})$/ : /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})?(\d{2})?(?:[.,]\d+)?(Z|[+-]\d{4})?$/).exec(text);
  if (!match) return text;
  const [, year, month, day, hour, minute = "00", second = "00", zone = ""] = match;
  const fullYear = utc ? `${Number(year) < 50 ? "20" : "19"}${year}` : year;
  return `${fullYear}-${month}-${day} ${hour}:${minute}:${second}${zone === "Z" ? " UTC" : zone ? ` ${zone}` : ""}`;
}

const decodeText = (bytes: Uint8Array, encoding: string): string => new TextDecoder(encoding, { fatal: true }).decode(bytes);

function decodeUtf32(bytes: Uint8Array): string {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let text = "";
  for (let index = 0; index + 4 <= bytes.length; index += 4) text += String.fromCodePoint(view.getUint32(index));
  return text;
}

function describe(tag: number, content: Uint8Array): { value: string; note: string } {
  const hex = (): string => toHex(content, " ");
  switch (tag) {
    case 1:
      return { value: content[0] ? "TRUE" : "FALSE", note: "" };
    case 2:
    case 10: {
      const number = decodeInteger(content);
      return { value: String(number), note: content.length > 8 ? `${(number < 0n ? -number : number).toString(2).length} bits` : "" };
    }
    case 3: {
      const unused = content[0] ?? 0;
      const bits = Math.max(0, (content.length - 1) * 8 - unused);
      const data = content.subarray(1);
      const value = bits <= 32
        ? Array.from(data, (byte) => byte.toString(2).padStart(8, "0")).join("").slice(0, bits)
        : toHex(data, " ");
      return { value, note: `${bits} bits` };
    }
    case 5:
      return { value: "", note: "" };
    case 6: {
      const oid = decodeOid(content);
      return { value: oid, note: OID_NAMES[oid] ?? "" };
    }
    case 13:
      return { value: oidArcs(content).join("."), note: "" };
    case 12:
      return { value: decodeText(content, "utf-8"), note: "" };
    case 18:
    case 19:
    case 20:
    case 21:
    case 22:
    case 25:
    case 26:
    case 27:
      return { value: decodeText(content, "latin1"), note: "" };
    case 23:
    case 24:
      return { value: decodeTime(decodeText(content, "latin1"), tag === 23), note: "" };
    case 28:
      return { value: decodeUtf32(content), note: "" };
    case 30:
      return { value: decodeText(content, "utf-16be"), note: "" };
    default:
      return { value: hex(), note: "" };
  }
}

interface Budget {
  nodes: number;
}

function readNode(bytes: Uint8Array, start: number, end: number, depth: number, budget: Budget): Asn1Node {
  if (depth > MAX_DEPTH) throw new Error("The data is nested too deeply.");
  if (++budget.nodes > MAX_NODES) throw new Error("The data has too many elements to show.");
  let position = start;
  const next = (): number => {
    if (position >= end) throw new Error(`The data ends early at offset ${position}.`);
    return bytes[position++];
  };

  const first = next();
  const tagClass = CLASSES[first >> 6];
  const constructed = (first & 0x20) !== 0;
  let tag = first & 31;
  if (tag === 31) {
    tag = 0;
    let byte: number;
    do {
      byte = next();
      tag = tag * 128 + (byte & 127);
      if (tag > Number.MAX_SAFE_INTEGER / 128) throw new Error(`The tag at offset ${start} is too large.`);
    } while (byte >= 128);
  }

  let length = next();
  let indefinite = false;
  if (length === 0x80) {
    if (!constructed) throw new Error(`The element at offset ${start} has no length.`);
    indefinite = true;
  } else if (length > 0x80) {
    const count = length & 127;
    if (count > 6) throw new Error(`The length at offset ${start + 1} is not valid.`);
    length = 0;
    for (let index = 0; index < count; index++) length = length * 256 + next();
  }

  const contentStart = position;
  const node: Asn1Node = {
    offset: start,
    headerLength: contentStart - start,
    length,
    size: 0,
    indefinite,
    tagClass,
    constructed,
    tag,
    name: tagClass === "universal" ? TAG_NAMES[tag] ?? `UNIVERSAL ${tag}` : `[${tagClass === "context" ? "" : `${tagClass.toUpperCase()} `}${tag}]`,
    value: "",
    note: "",
    children: [],
    encapsulated: false,
  };

  if (indefinite) {
    while (!(bytes[position] === 0 && bytes[position + 1] === 0 && position + 2 <= end)) {
      const child = readNode(bytes, position, end, depth + 1, budget);
      node.children.push(child);
      position += child.size;
    }
    node.length = position - contentStart;
    node.size = position + 2 - start;
    return node;
  }

  if (length > end - contentStart) {
    throw new Error(`The element at offset ${start} needs ${length} bytes, but only ${end - contentStart} are left.`);
  }
  node.size = contentStart + length - start;
  const contentEnd = contentStart + length;
  if (constructed) {
    node.children = readNodes(bytes, contentStart, contentEnd, depth + 1, budget);
    return node;
  }

  const content = bytes.subarray(contentStart, contentEnd);
  if (tagClass === "universal") {
    try {
      Object.assign(node, describe(tag, content));
    } catch {
      node.value = toHex(content, " ");
      node.note = "not a valid value";
    }
    const inner = tag === 4 ? contentStart : tag === 3 && content[0] === 0 ? contentStart + 1 : -1;
    if (inner >= 0) tryEncapsulated(node, bytes, inner, contentEnd, depth, budget);
  } else {
    const printable = content.length > 0 && content.every((byte) => byte >= 0x20 && byte < 0x7f);
    node.value = printable ? decodeText(content, "latin1") : toHex(content, " ");
  }
  return node;
}

function tryEncapsulated(node: Asn1Node, bytes: Uint8Array, start: number, end: number, depth: number, budget: Budget): void {
  if (end - start < 2) return;
  const before = budget.nodes;
  try {
    const children = readNodes(bytes, start, end, depth + 1, budget);
    // Random bytes can look like one short element, so only accept known types.
    const plausible = children.every((child) => child.tagClass === "universal" && child.tag !== 0 && child.tag in TAG_NAMES && child.note !== "not a valid value");
    if (plausible && (children.length === 1 || children.every((child) => child.constructed))) {
      node.children = children;
      node.encapsulated = true;
      return;
    }
  } catch {
    // The string holds plain bytes.
  }
  budget.nodes = before;
}

function readNodes(bytes: Uint8Array, start: number, end: number, depth: number, budget: Budget): Asn1Node[] {
  const nodes: Asn1Node[] = [];
  let position = start;
  while (position < end) {
    const node = readNode(bytes, position, end, depth, budget);
    nodes.push(node);
    position += node.size;
  }
  return nodes;
}

export function parseAsn1(bytes: Uint8Array): Asn1Node[] {
  if (!bytes.length) throw new Error("There is no data to decode.");
  return readNodes(bytes, 0, bytes.length, 0, { nodes: 0 });
}

const fromBase64 = (text: string): Uint8Array => {
  const clean = text.replace(/\s/g, "").replace(/-/g, "+").replace(/_/g, "/").replace(/=+$/, "");
  if (!clean || clean.length % 4 === 1 || !/^[A-Za-z0-9+/]+$/.test(clean)) throw new Error("This is not valid Base64.");
  return Uint8Array.from(atob(clean), (char) => char.charCodeAt(0));
};

/** Reads PEM (one or more blocks), hex, or Base64 text. */
export function decodeAsn1Text(text: string): Asn1Document[] {
  const trimmed = text.trim();
  if (!trimmed) throw new Error("There is no data to decode.");
  if (trimmed.includes("-----BEGIN")) {
    const blocks = [...trimmed.matchAll(/-----BEGIN ([^-\r\n]+)-----([\s\S]*?)-----END \1-----/g)];
    if (!blocks.length) throw new Error("The PEM block has no matching END line.");
    return blocks.map(([, label, body]) => {
      if (/^Proc-Type:.*ENCRYPTED/m.test(body)) throw new Error(`${label}: this key is encrypted, so its content cannot be read.`);
      if (label.startsWith("OPENSSH")) throw new Error("OpenSSH private keys do not use ASN.1. Open them in the SSH Key tool.");
      const bytes = fromBase64(body.split(/\r?\n/).filter((line) => !line.includes(":")).join(""));
      return { label, bytes, nodes: parseAsn1(bytes) };
    });
  }
  const hex = trimmed.replace(/0x|\\x|[\s:,]/gi, "");
  const bytes = hex.length % 2 === 0 && /^[0-9a-f]+$/i.test(hex)
    ? Uint8Array.from(hex.match(/../g) ?? [], (pair) => Number.parseInt(pair, 16))
    : fromBase64(trimmed);
  return [{ label: "", bytes, nodes: parseAsn1(bytes) }];
}

/** Reads a file that holds DER, BER, or one of the text forms. */
export function decodeAsn1File(bytes: Uint8Array): Asn1Document[] {
  const isText = bytes.every((byte) => byte === 9 || byte === 10 || byte === 13 || (byte >= 0x20 && byte < 0x7f));
  if (isText) return decodeAsn1Text(new TextDecoder().decode(bytes));
  return [{ label: "", bytes, nodes: parseAsn1(bytes) }];
}

export function formatAsn1(nodes: Asn1Node[], indent: string = ""): string {
  return nodes
    .map((node) => {
      const value = node.children.length ? "" : node.value;
      const line = `${indent}${node.name}${node.encapsulated ? " (contains)" : ""}${value ? ` ${value}` : ""}${node.note ? ` -- ${node.note}` : ""}`;
      return node.children.length ? `${line}\n${formatAsn1(node.children, `${indent}  `)}` : line;
    })
    .join("\n");
}
