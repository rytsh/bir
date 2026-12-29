export type WebhookProvider = "github" | "stripe" | "slack" | "standard" | "shopify" | "custom";
export type SignatureEncoding = "hex" | "base64";
export type HashName = "SHA-256" | "SHA-1" | "SHA-512";

export interface WebhookInput {
  provider: WebhookProvider;
  secret: string;
  body: string;
  signature: string;
  timestamp: string;
  id: string;
  hash: HashName;
}

export interface WebhookResult {
  valid: boolean;
  expected: string;
  signedContent: string;
  timestamp: number | null;
  notes: string[];
}

export interface ProviderInfo {
  label: string;
  signatureHeader: string;
  timestampHeader?: string;
  idHeader?: string;
  secretHint: string;
}

export const PROVIDERS: Record<WebhookProvider, ProviderInfo> = {
  github: { label: "GitHub", signatureHeader: "X-Hub-Signature-256", secretHint: "The secret from the webhook settings" },
  stripe: { label: "Stripe", signatureHeader: "Stripe-Signature", secretHint: "whsec_…" },
  slack: { label: "Slack", signatureHeader: "X-Slack-Signature", timestampHeader: "X-Slack-Request-Timestamp", secretHint: "The signing secret of the app" },
  standard: { label: "Standard Webhooks / Svix", signatureHeader: "webhook-signature", timestampHeader: "webhook-timestamp", idHeader: "webhook-id", secretHint: "whsec_…" },
  shopify: { label: "Shopify", signatureHeader: "X-Shopify-Hmac-Sha256", secretHint: "The client secret of the app" },
  custom: { label: "Other (HMAC of the body)", signatureHeader: "Signature", secretHint: "Shared secret" },
};

export const TOLERANCE_SECONDS = 300;

const encoder = new TextEncoder();
const toHex = (bytes: Uint8Array): string => Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
const toBase64 = (bytes: Uint8Array): string => btoa(String.fromCharCode(...bytes));

const fromBase64 = (text: string): Uint8Array<ArrayBuffer> | null => {
  try {
    return Uint8Array.from(atob(text.replaceAll("-", "+").replaceAll("_", "/")), (char) => char.charCodeAt(0));
  } catch {
    return null;
  }
};

const fromHex = (text: string): Uint8Array<ArrayBuffer> | null =>
  /^([0-9a-f]{2})+$/i.test(text) ? Uint8Array.from(text.match(/../g) ?? [], (byte) => parseInt(byte, 16)) : null;

export const hmac = async (key: Uint8Array<ArrayBuffer>, content: string, hash: HashName): Promise<Uint8Array> => {
  if (!key.length) throw new Error("Enter the secret");
  const cryptoKey = await crypto.subtle.importKey("raw", key, { name: "HMAC", hash }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", cryptoKey, encoder.encode(content)));
};

interface Scheme {
  key: Uint8Array<ArrayBuffer>;
  content: (body: string) => string;
  signatures: string[];
  timestamp: number | null;
  encoding: SignatureEncoding;
  hash: HashName;
  format: (signature: string) => string;
}

const stripName = (value: string): string => value.trim().replace(/^[\w-]+:\s+/, "");

const parseTimestamp = (value: string, name: string): number => {
  if (!/^\d+$/.test(value)) throw new Error(`Enter the ${name} value as seconds`);
  return Number(value);
};

const readScheme = (input: WebhookInput): Scheme => {
  const signature = stripName(input.signature);
  if (!signature) throw new Error(`Enter the ${PROVIDERS[input.provider].signatureHeader} value`);
  const timestampText = stripName(input.timestamp);
  const base: Scheme = {
    key: encoder.encode(input.secret),
    content: (body) => body,
    signatures: [signature],
    timestamp: null,
    encoding: "hex",
    hash: "SHA-256",
    format: (value) => value,
  };
  switch (input.provider) {
    case "github": {
      if (signature.startsWith("sha1=")) return { ...base, hash: "SHA-1", signatures: [signature.slice(5)], format: (value) => `sha1=${value}` };
      if (!signature.startsWith("sha256=")) throw new Error("A GitHub signature starts with sha256=");
      return { ...base, signatures: [signature.slice(7)], format: (value) => `sha256=${value}` };
    }
    case "stripe": {
      const parts = signature.split(",").map((part) => part.trim().split("="));
      const time = parts.find(([name]) => name === "t")?.[1] ?? "";
      const signatures = parts.filter(([name]) => name === "v1").map(([, value]) => value ?? "");
      if (!time || !signatures.length) throw new Error("A Stripe signature looks like t=…,v1=…");
      const timestamp = parseTimestamp(time, "t");
      return { ...base, timestamp, signatures, content: (body) => `${time}.${body}`, format: (value) => `t=${time},v1=${value}` };
    }
    case "slack": {
      const timestamp = parseTimestamp(timestampText, "X-Slack-Request-Timestamp");
      if (!signature.startsWith("v0=")) throw new Error("A Slack signature starts with v0=");
      return { ...base, timestamp, signatures: [signature.slice(3)], content: (body) => `v0:${timestampText}:${body}`, format: (value) => `v0=${value}` };
    }
    case "standard": {
      const timestamp = parseTimestamp(timestampText, "webhook-timestamp");
      const id = stripName(input.id);
      if (!id) throw new Error("Enter the webhook-id value");
      const key = fromBase64(input.secret.trim().replace(/^whsec_/, ""));
      if (!key) throw new Error("The secret must be Base64, usually with a whsec_ prefix");
      const signatures = signature.split(/\s+/).filter((part) => part.startsWith("v1,")).map((part) => part.slice(3));
      if (!signatures.length) throw new Error("The signature must contain a v1,… value");
      return { ...base, key, timestamp, signatures, encoding: "base64", content: (body) => `${id}.${timestampText}.${body}`, format: (value) => `v1,${value}` };
    }
    case "shopify":
      return { ...base, encoding: "base64" };
    case "custom": {
      const [, prefix = "", value] = /^((?:sha\d+|v\d+)=)?(.+)$/i.exec(signature) ?? [];
      const encoding: SignatureEncoding = fromHex(value) ? "hex" : "base64";
      return { ...base, hash: input.hash, encoding, signatures: [value], format: (text) => prefix + text };
    }
  }
};

const encode = (bytes: Uint8Array, encoding: SignatureEncoding): string => (encoding === "hex" ? toHex(bytes) : toBase64(bytes));

const bodyVariants = (body: string): [string, string][] => {
  const variants: [string, string][] = [
    ["the body has an extra line break at the end", body.replace(/\r?\n$/, "")],
    ["the body is missing a line break at the end", `${body}\n`],
    ["the body has Windows line breaks (CRLF) that were not in the original", body.replaceAll("\r\n", "\n")],
    ["the body lost its Windows line breaks (CRLF)", body.replace(/\r?\n/g, "\r\n")],
    ["the body has extra spaces around it", body.trim()],
  ];
  try {
    const value: unknown = JSON.parse(body);
    variants.push(
      ["the JSON was formatted after it was signed. Use the raw request body", JSON.stringify(value)],
      ["the JSON was changed after it was signed. The original was indented with 2 spaces", JSON.stringify(value, null, 2)],
    );
  } catch {
    // Not JSON, so there is no formatting to undo.
  }
  return variants.filter(([, text], index) => text !== body && variants.findIndex(([, other]) => other === text) === index);
};

export const verifyWebhook = async (input: WebhookInput, now = Date.now()): Promise<WebhookResult> => {
  if (!input.secret) throw new Error("Enter the secret");
  const scheme = readScheme(input);
  const matches = async (body: string, key = scheme.key): Promise<boolean> => {
    const value = encode(await hmac(key, scheme.content(body), scheme.hash), scheme.encoding);
    return scheme.signatures.some((signature) => (scheme.encoding === "hex" ? signature.toLowerCase() : signature) === value);
  };
  const expected = scheme.format(encode(await hmac(scheme.key, scheme.content(input.body), scheme.hash), scheme.encoding));
  const valid = await matches(input.body);
  const notes: string[] = [];

  if (!valid) {
    for (const [reason, body] of bodyVariants(input.body)) {
      if (await matches(body)) {
        notes.push(`It matches when changed: ${reason}.`);
        break;
      }
    }
    const trimmed = input.secret.trim();
    const keys: [string, Uint8Array<ArrayBuffer> | null][] = input.provider === "standard"
      ? [["the secret is used as plain text instead of Base64", encoder.encode(trimmed)]]
      : [
          ["the secret has spaces or a line break around it", trimmed === input.secret ? null : encoder.encode(trimmed)],
          ["the secret must be decoded from Base64 first", fromBase64(trimmed.replace(/^whsec_/, ""))],
          ["the secret must be decoded from hex first", fromHex(trimmed)],
        ];
    for (const [reason, key] of keys) {
      if (key?.length && (await matches(input.body, key))) notes.push(`It matches when changed: ${reason}.`);
    }
    if (!notes.length) notes.push("No common cause was found. Check that the secret belongs to this endpoint and that the body is the raw request body.");
  }
  if (scheme.timestamp !== null) {
    const age = Math.round(now / 1000 - scheme.timestamp);
    if (Math.abs(age) > TOLERANCE_SECONDS) {
      notes.push(`The timestamp is ${Math.abs(age).toLocaleString("en")} seconds ${age > 0 ? "old" : "in the future"}. Most libraries reject more than ${TOLERANCE_SECONDS} seconds.`);
    }
  }
  if (input.provider === "github" && scheme.hash === "SHA-1") notes.push("This is the old SHA-1 header. Use X-Hub-Signature-256 instead.");
  return { valid, expected, signedContent: scheme.content(input.body), timestamp: scheme.timestamp, notes };
};
