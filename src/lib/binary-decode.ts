export type InputEncoding = "auto" | "hex" | "base64";

export interface DecodedBytes {
  bytes: Uint8Array;
  encoding: "hex" | "base64";
}

/** A CBOR tag or MessagePack extension that has no plain JSON form. */
export class Tagged {
  readonly tag: number | bigint;
  readonly value: unknown;
  readonly kind: "tag" | "ext";

  constructor(kind: "tag" | "ext", tag: number | bigint, value: unknown) {
    this.kind = kind;
    this.tag = tag;
    this.value = value;
  }
}

export class SimpleValue {
  readonly value: number;

  constructor(value: number) {
    this.value = value;
  }
}

const MAX_DEPTH = 100;

export const toHex = (bytes: Uint8Array, separator: string = ""): string => Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join(separator);

function hexBytes(text: string): Uint8Array | null {
  const clean = text.replace(/0x|\\x|[\s:,-]/gi, "");
  if (!clean || clean.length % 2 || !/^[0-9a-f]+$/i.test(clean)) return null;
  return Uint8Array.from(clean.match(/../g)!, (pair) => Number.parseInt(pair, 16));
}

function base64Bytes(text: string): Uint8Array | null {
  const clean = text.replace(/\s/g, "").replace(/-/g, "+").replace(/_/g, "/").replace(/=+$/, "");
  if (!clean || clean.length % 4 === 1 || !/^[A-Za-z0-9+/]+$/.test(clean)) return null;
  return Uint8Array.from(atob(clean), (char) => char.charCodeAt(0));
}

export function parseBytes(text: string, encoding: InputEncoding = "auto"): DecodedBytes {
  if (encoding !== "base64") {
    const bytes = hexBytes(text);
    if (bytes) return { bytes, encoding: "hex" };
    if (encoding === "hex") throw new Error("This is not valid hex. Use pairs of 0-9 and a-f.");
  }
  const bytes = base64Bytes(text);
  if (bytes) return { bytes, encoding: "base64" };
  throw new Error(encoding === "base64" ? "This is not valid Base64." : "The input is neither hex nor Base64.");
}

/** Splits gRPC and gRPC-Web framing. Returns null when the data is not framed. */
export function grpcMessages(bytes: Uint8Array): Uint8Array[] | null {
  const messages: Uint8Array[] = [];
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = 0;
  while (offset < bytes.length) {
    if (offset + 5 > bytes.length) return null;
    const flags = bytes[offset]!;
    const length = view.getUint32(offset + 1);
    if ((flags !== 0 && flags !== 0x80) || offset + 5 + length > bytes.length) return null;
    if (flags === 0) messages.push(bytes.subarray(offset + 5, offset + 5 + length));
    offset += 5 + length;
  }
  return messages.length ? messages : null;
}

class Reader {
  offset = 0;
  readonly bytes: Uint8Array;
  readonly view: DataView;

  constructor(bytes: Uint8Array) {
    this.bytes = bytes;
    this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  }

  get done(): boolean {
    return this.offset >= this.bytes.length;
  }

  advance(size: number): number {
    const start = this.offset;
    if (size > this.bytes.length - start) throw new Error(`The data ends early: ${size} bytes expected at offset ${start}, ${this.bytes.length - start} left.`);
    this.offset += size;
    return start;
  }

  take(size: number): Uint8Array {
    const start = this.advance(size);
    return this.bytes.subarray(start, start + size);
  }

  uint(size: 1 | 2 | 4 | 8): number | bigint {
    const start = this.advance(size);
    if (size === 1) return this.view.getUint8(start);
    if (size === 2) return this.view.getUint16(start);
    if (size === 4) return this.view.getUint32(start);
    return shrink(this.view.getBigUint64(start));
  }

  length(size: 1 | 2 | 4 | 8): number {
    const value = this.uint(size);
    if (typeof value === "bigint") throw new Error("A length is too large.");
    return value;
  }
}

const shrink = (value: bigint): number | bigint => (value >= BigInt(Number.MIN_SAFE_INTEGER) && value <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(value) : value);

const utf8 = (bytes: Uint8Array): string => new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);

function repeat<T>(count: number, reader: Reader, read: () => T): T[] {
  // Every item takes at least one byte, so this rejects hostile lengths early
  if (count > reader.bytes.length - reader.offset) throw new Error(`The data ends early: ${count} items expected at offset ${reader.offset}.`);
  return Array.from({ length: count }, read);
}

function readAll(bytes: Uint8Array, read: (reader: Reader) => unknown): unknown[] {
  const reader = new Reader(bytes);
  const values: unknown[] = [];
  while (!reader.done) values.push(read(reader));
  if (!values.length) throw new Error("There is no data to decode.");
  return values;
}

// ---------------------------------------------------------------------------
// MessagePack
// ---------------------------------------------------------------------------

function msgpackExtension(reader: Reader, size: number): unknown {
  const type = reader.view.getInt8(reader.advance(1));
  const data = reader.take(size);
  if (type === -1 && (size === 4 || size === 8 || size === 12)) {
    const view = new DataView(data.buffer, data.byteOffset, size);
    let seconds: number;
    let nanoseconds = 0;
    if (size === 4) seconds = view.getUint32(0);
    else if (size === 8) {
      const value = view.getBigUint64(0);
      nanoseconds = Number(value >> 34n);
      seconds = Number(value & 0x3ffffffffn);
    } else {
      nanoseconds = view.getUint32(0);
      seconds = Number(view.getBigInt64(4));
    }
    const date = new Date(seconds * 1000 + nanoseconds / 1e6);
    if (!Number.isNaN(date.getTime())) return date;
  }
  return new Tagged("ext", type, data);
}

function readMsgpack(reader: Reader, depth: number = 0): unknown {
  if (depth > MAX_DEPTH) throw new Error("The data is nested too deeply.");
  const start = reader.offset;
  const byte = reader.uint(1) as number;
  const array = (count: number): unknown[] => repeat(count, reader, () => readMsgpack(reader, depth + 1));
  const map = (count: number): Map<unknown, unknown> => new Map(repeat(count, reader, () => [readMsgpack(reader, depth + 1), readMsgpack(reader, depth + 1)]));
  if (byte <= 0x7f) return byte;
  if (byte <= 0x8f) return map(byte & 15);
  if (byte <= 0x9f) return array(byte & 15);
  if (byte <= 0xbf) return utf8(reader.take(byte & 31));
  if (byte >= 0xe0) return byte - 256;
  switch (byte) {
    case 0xc0: return null;
    case 0xc2: return false;
    case 0xc3: return true;
    case 0xc4: return reader.take(reader.length(1));
    case 0xc5: return reader.take(reader.length(2));
    case 0xc6: return reader.take(reader.length(4));
    case 0xc7: return msgpackExtension(reader, reader.length(1));
    case 0xc8: return msgpackExtension(reader, reader.length(2));
    case 0xc9: return msgpackExtension(reader, reader.length(4));
    case 0xca: return reader.view.getFloat32(reader.advance(4));
    case 0xcb: return reader.view.getFloat64(reader.advance(8));
    case 0xcc: return reader.uint(1);
    case 0xcd: return reader.uint(2);
    case 0xce: return reader.uint(4);
    case 0xcf: return reader.uint(8);
    case 0xd0: return reader.view.getInt8(reader.advance(1));
    case 0xd1: return reader.view.getInt16(reader.advance(2));
    case 0xd2: return reader.view.getInt32(reader.advance(4));
    case 0xd3: return shrink(reader.view.getBigInt64(reader.advance(8)));
    case 0xd4: return msgpackExtension(reader, 1);
    case 0xd5: return msgpackExtension(reader, 2);
    case 0xd6: return msgpackExtension(reader, 4);
    case 0xd7: return msgpackExtension(reader, 8);
    case 0xd8: return msgpackExtension(reader, 16);
    case 0xd9: return utf8(reader.take(reader.length(1)));
    case 0xda: return utf8(reader.take(reader.length(2)));
    case 0xdb: return utf8(reader.take(reader.length(4)));
    case 0xdc: return array(reader.length(2));
    case 0xdd: return array(reader.length(4));
    case 0xde: return map(reader.length(2));
    case 0xdf: return map(reader.length(4));
    default: throw new Error(`Byte 0x${byte.toString(16)} at offset ${start} is not valid MessagePack.`);
  }
}

export const decodeMsgpack = (bytes: Uint8Array): unknown[] => readAll(bytes, readMsgpack);

// ---------------------------------------------------------------------------
// CBOR
// ---------------------------------------------------------------------------

const BREAK = Symbol("break");

function halfFloat(value: number): number {
  const exponent = (value >> 10) & 31;
  const fraction = value & 1023;
  const sign = value & 0x8000 ? -1 : 1;
  if (exponent === 0) return sign * fraction * 2 ** -24;
  if (exponent === 31) return fraction ? NaN : sign * Infinity;
  return sign * (1 + fraction / 1024) * 2 ** (exponent - 15);
}

function readCbor(reader: Reader, depth: number = 0): unknown {
  if (depth > MAX_DEPTH) throw new Error("The data is nested too deeply.");
  const start = reader.offset;
  const byte = reader.uint(1) as number;
  const major = byte >> 5;
  const info = byte & 31;
  if (info > 27 && info < 31) throw new Error(`Byte 0x${byte.toString(16)} at offset ${start} is not valid CBOR.`);

  if (major === 7) {
    if (info === 20) return false;
    if (info === 21) return true;
    if (info === 22) return null;
    if (info === 23) return undefined;
    if (info === 25) return halfFloat(reader.uint(2) as number);
    if (info === 26) return reader.view.getFloat32(reader.advance(4));
    if (info === 27) return reader.view.getFloat64(reader.advance(8));
    if (info === 31) return BREAK;
    return new SimpleValue(info === 24 ? (reader.uint(1) as number) : info);
  }

  const indefinite = info === 31;
  if (indefinite && (major < 2 || major === 6)) throw new Error(`Byte 0x${byte.toString(16)} at offset ${start} is not valid CBOR.`);
  const argument = indefinite ? 0 : info < 24 ? info : reader.uint((1 << (info - 24)) as 1 | 2 | 4 | 8);
  const item = (): unknown => {
    const value = readCbor(reader, depth + 1);
    if (value === BREAK) throw new Error(`Unexpected end marker at offset ${reader.offset - 1}.`);
    return value;
  };
  const untilBreak = (): unknown[] => {
    const values: unknown[] = [];
    for (;;) {
      const value = readCbor(reader, depth + 1);
      if (value === BREAK) return values;
      values.push(value);
    }
  };

  if (major === 0) return argument;
  if (major === 1) return shrink(-1n - BigInt(argument));
  if (major === 6) {
    const value = item();
    if (argument === 0 && typeof value === "string" && !Number.isNaN(Date.parse(value))) return new Date(value);
    if (argument === 1 && typeof value === "number" && Math.abs(value) < 8.64e12) return new Date(value * 1000);
    if ((argument === 2 || argument === 3) && value instanceof Uint8Array) {
      const number = BigInt(`0x${toHex(value) || "0"}`);
      return argument === 2 ? number : -1n - number;
    }
    return new Tagged("tag", argument, value);
  }
  if (typeof argument === "bigint") throw new Error("A length is too large.");
  if (major === 2) {
    if (!indefinite) return reader.take(argument);
    return Uint8Array.from(untilBreak().flatMap((chunk) => {
      if (!(chunk instanceof Uint8Array)) throw new Error("A byte string contains an invalid chunk.");
      return [...chunk];
    }));
  }
  if (major === 3) {
    if (!indefinite) return utf8(reader.take(argument));
    return untilBreak().map((chunk) => {
      if (typeof chunk !== "string") throw new Error("A text string contains an invalid chunk.");
      return chunk;
    }).join("");
  }
  if (major === 4) return indefinite ? untilBreak() : repeat(argument, reader, item);
  if (!indefinite) return new Map(repeat(argument, reader, () => [item(), item()]));
  const flat = untilBreak();
  if (flat.length % 2) throw new Error("A map has a key without a value.");
  return new Map(Array.from({ length: flat.length / 2 }, (_, index) => [flat[index * 2], flat[index * 2 + 1]]));
}

export const decodeCbor = (bytes: Uint8Array): unknown[] => readAll(bytes, (reader) => {
  const value = readCbor(reader);
  if (value === BREAK) throw new Error("Unexpected end marker.");
  return value;
});

// ---------------------------------------------------------------------------
// Protobuf without a schema
// ---------------------------------------------------------------------------

export interface ProtoField {
  number: number;
  wire: "varint" | "fixed64" | "length" | "fixed32" | "group";
  offset: number;
  /** Likely readings of the raw value, most likely first. */
  readings: { label: string; value: string }[];
  children?: ProtoField[];
}

function readVarint(reader: Reader): bigint {
  let result = 0n;
  for (let shift = 0n; shift < 70n; shift += 7n) {
    const byte = reader.uint(1) as number;
    result |= BigInt(byte & 127) << shift;
    if (byte < 128) return BigInt.asUintN(64, result);
  }
  throw new Error(`The varint ending at offset ${reader.offset} is too long.`);
}

const isPrintable = (text: string): boolean => !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(text);

function lengthReadings(data: Uint8Array, base: number, depth: number): Pick<ProtoField, "readings" | "children"> {
  const readings: ProtoField["readings"] = [];
  let text: string | null = null;
  try {
    text = utf8(data);
    if (!isPrintable(text)) text = null;
  } catch {
    text = null;
  }
  let children: ProtoField[] | undefined;
  if (data.length && depth < MAX_DEPTH) {
    try {
      children = readProtoFields(new Reader(data), base, depth + 1);
    } catch {
      children = undefined;
    }
  }
  if (text !== null) readings.push({ label: "string", value: JSON.stringify(text) });
  // Text such as "test" can also parse as a message, so prefer readable text.
  // Tabs and line breaks are the bytes of common field tags, so those suggest a message.
  if (children && text !== null && !/[\t\n\r]/.test(text)) children = undefined;
  if (!children && text === null) {
    try {
      const reader = new Reader(data);
      const values: bigint[] = [];
      while (!reader.done) values.push(readVarint(reader));
      if (values.length > 1) readings.push({ label: "packed varints", value: values.slice(0, 200).join(", ") });
    } catch {
      // Not packed varints
    }
  }
  readings.push({ label: `bytes (${data.length})`, value: toHex(data.subarray(0, 512), " ") + (data.length > 512 ? " …" : "") });
  return { readings, children };
}

function readProtoFields(reader: Reader, base: number, depth: number, group?: number): ProtoField[] {
  const fields: ProtoField[] = [];
  while (!reader.done) {
    const offset = base + reader.offset;
    const key = readVarint(reader);
    const number = Number(key >> 3n);
    const wire = Number(key & 7n);
    if (number < 1 || number > 536870911) throw new Error(`Invalid field number at offset ${offset}.`);
    if (wire === 4) {
      if (number === group) return fields;
      throw new Error(`Unexpected end of group at offset ${offset}.`);
    }
    if (wire === 0) {
      const value = readVarint(reader);
      const readings = [{ label: "uint", value: String(value) }];
      const signed = BigInt.asIntN(64, value);
      if (signed < 0n) readings.push({ label: "int", value: String(signed) });
      readings.push({ label: "sint", value: String((value >> 1n) ^ -(value & 1n)) });
      if (value <= 1n) readings.push({ label: "bool", value: String(value === 1n) });
      fields.push({ number, wire: "varint", offset, readings });
    } else if (wire === 1) {
      const start = reader.advance(8);
      fields.push({ number, wire: "fixed64", offset, readings: [
        { label: "double", value: String(reader.view.getFloat64(start, true)) },
        { label: "fixed64", value: String(reader.view.getBigUint64(start, true)) },
      ] });
    } else if (wire === 5) {
      const start = reader.advance(4);
      fields.push({ number, wire: "fixed32", offset, readings: [
        { label: "float", value: String(Number(reader.view.getFloat32(start, true).toPrecision(8))) },
        { label: "fixed32", value: String(reader.view.getUint32(start, true)) },
      ] });
    } else if (wire === 2) {
      const length = readVarint(reader);
      if (length > BigInt(reader.bytes.length)) throw new Error(`Field ${number} at offset ${offset} is longer than the data.`);
      const start = base + reader.offset;
      fields.push({ number, wire: "length", offset, ...lengthReadings(reader.take(Number(length)), start, depth) });
    } else if (wire === 3 && depth < MAX_DEPTH) {
      fields.push({ number, wire: "group", offset, readings: [], children: readProtoFields(reader, base, depth + 1, number) });
    } else throw new Error(`Invalid wire type ${wire} at offset ${offset}.`);
  }
  if (group !== undefined) throw new Error(`Group ${group} is not closed.`);
  return fields;
}

export function decodeProtobuf(bytes: Uint8Array): ProtoField[] {
  if (!bytes.length) throw new Error("There is no data to decode.");
  return readProtoFields(new Reader(bytes), 0, 0);
}

// ---------------------------------------------------------------------------
// Output
// ---------------------------------------------------------------------------

function jsonKey(value: unknown): string {
  if (typeof value === "string") return value;
  return formatValue(value, false).replace(/\s*\n\s*/g, " ");
}

/**
 * Pretty-prints a decoded value. As JSON, bytes become hex strings and large
 * integers become strings. Otherwise CBOR diagnostic notation keeps the types.
 */
export function formatValue(value: unknown, asJson: boolean, indent: string = ""): string {
  const inner = `${indent}  `;
  const list = (open: string, close: string, items: string[]): string => (items.length ? `${open}\n${items.map((item) => inner + item).join(",\n")}\n${indent}${close}` : open + close);
  if (value === null) return "null";
  if (value === undefined) return asJson ? "null" : "undefined";
  if (typeof value === "string") return JSON.stringify(value);
  if (typeof value === "number") return asJson && !Number.isFinite(value) ? "null" : String(value);
  if (typeof value === "bigint") return asJson ? `"${value}"` : String(value);
  if (value instanceof Date) return asJson ? JSON.stringify(value) : `${JSON.stringify(value.toISOString())} (time)`;
  if (value instanceof Uint8Array) return asJson ? `"${toHex(value)}"` : `h'${toHex(value)}'`;
  if (value instanceof SimpleValue) return asJson ? String(value.value) : `simple(${value.value})`;
  if (value instanceof Tagged) {
    return asJson
      ? list("{", "}", [`"${value.kind}": ${formatValue(value.tag, true)}`, `"value": ${formatValue(value.value, true, inner)}`])
      : `${value.kind === "ext" ? "ext " : ""}${value.tag}(${formatValue(value.value, false, indent)})`;
  }
  if (Array.isArray(value)) return list("[", "]", value.map((item) => formatValue(item, asJson, inner)));
  if (value instanceof Map) {
    return list("{", "}", [...value].map(([key, item]) => `${asJson ? JSON.stringify(jsonKey(key)) : jsonKeyDiagnostic(key)}: ${formatValue(item, asJson, inner)}`));
  }
  return String(value);
}

const jsonKeyDiagnostic = (key: unknown): string => (typeof key === "string" ? JSON.stringify(key) : jsonKey(key));
