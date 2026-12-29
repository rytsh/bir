import { unzlibSync } from "fflate";

export type FontFormat = "ttf" | "otf" | "woff" | "woff2" | "ttc";

export interface CharacterSet {
  id: string;
  label: string;
  ranges: [number, number][];
}

export interface SubsetOptions {
  codePoints: number[];
  /** Keep every OpenType feature instead of the common ones. */
  allFeatures: boolean;
  /** Keep instructions that sharpen text on low-resolution Windows screens. */
  hinting: boolean;
}

interface HarfBuzz {
  memory: WebAssembly.Memory;
  _initialize(): void;
  malloc(size: number): number;
  free(pointer: number): void;
  hb_blob_create(data: number, length: number, mode: number, userData: number, destroy: number): number;
  hb_blob_destroy(blob: number): void;
  hb_blob_get_data(blob: number, length: number): number;
  hb_blob_get_length(blob: number): number;
  hb_face_create(blob: number, index: number): number;
  hb_face_destroy(face: number): void;
  hb_face_reference_blob(face: number): number;
  hb_set_add(set: number, value: number): void;
  hb_set_clear(set: number): void;
  hb_set_invert(set: number): void;
  hb_subset_input_create_or_fail(): number;
  hb_subset_input_destroy(input: number): void;
  hb_subset_input_unicode_set(input: number): number;
  hb_subset_input_set(input: number, type: number): number;
  hb_subset_input_set_flags(input: number, flags: number): void;
  hb_subset_or_fail(face: number, input: number): number;
}

const LAYOUT_FEATURE_TAG = 6;
const FLAG_NO_HINTING = 1;
const HB_MEMORY_MODE_WRITABLE = 2;

export const CHARACTER_SETS: CharacterSet[] = [
  { id: "basic", label: "Basic Latin", ranges: [[0x20, 0x7e], [0xa0, 0xa0]] },
  {
    id: "turkish",
    label: "Turkish",
    ranges: [0xc2, 0xc7, 0xce, 0xd6, 0xdb, 0xdc, 0xe2, 0xe7, 0xee, 0xf6, 0xfb, 0xfc, 0x11e, 0x11f, 0x130, 0x131, 0x15e, 0x15f, 0x20ba].map((code): [number, number] => [code, code]),
  },
  { id: "western", label: "Western European", ranges: [[0xa1, 0xff], [0x131, 0x131], [0x152, 0x153], [0x178, 0x178], [0x2c6, 0x2c6], [0x2da, 0x2da], [0x2dc, 0x2dc], [0x20ac, 0x20ac], [0x2122, 0x2122]] },
  { id: "extended", label: "Latin Extended", ranges: [[0x100, 0x24f], [0x1e00, 0x1eff]] },
  { id: "punctuation", label: "Punctuation & symbols", ranges: [[0x2010, 0x2027], [0x2030, 0x203a], [0x20a0, 0x20bf], [0x2190, 0x2193], [0x2212, 0x2212]] },
  { id: "greek", label: "Greek", ranges: [[0x370, 0x3ff]] },
  { id: "cyrillic", label: "Cyrillic", ranges: [[0x400, 0x4ff]] },
];

export function detectFont(bytes: Uint8Array): FontFormat | null {
  if (bytes.length < 12) return null;
  const magic = new DataView(bytes.buffer, bytes.byteOffset).getUint32(0);
  if (magic === 0x774f4632) return "woff2";
  if (magic === 0x774f4646) return "woff";
  if (magic === 0x4f54544f) return "otf";
  if (magic === 0x00010000 || magic === 0x74727565) return "ttf";
  if (magic === 0x74746366) return "ttc";
  return null;
}

/** Unpacks a WOFF 1.0 file into the TTF or OTF inside it. */
export function unpackWoff(bytes: Uint8Array): Uint8Array<ArrayBuffer> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const count = view.getUint16(12);
  const tables = Array.from({ length: count }, (_, index) => {
    const entry = 44 + index * 20;
    const offset = view.getUint32(entry + 4);
    const compressed = view.getUint32(entry + 8);
    const length = view.getUint32(entry + 12);
    const stored = bytes.subarray(offset, offset + compressed);
    if (stored.length !== compressed) throw new Error("The WOFF file ends early.");
    return { tag: view.getUint32(entry), checksum: view.getUint32(entry + 16), data: compressed < length ? unzlibSync(stored) : stored };
  });
  let offset = 12 + count * 16;
  const output = new Uint8Array(tables.reduce((size, table) => size + Math.ceil(table.data.length / 4) * 4, offset));
  const out = new DataView(output.buffer);
  const power = Math.floor(Math.log2(count));
  out.setUint32(0, view.getUint32(4));
  out.setUint16(4, count);
  out.setUint16(6, 2 ** power * 16);
  out.setUint16(8, power);
  out.setUint16(10, count * 16 - 2 ** power * 16);
  tables.forEach(({ tag, checksum, data }, index) => {
    const entry = 12 + index * 16;
    out.setUint32(entry, tag);
    out.setUint32(entry + 4, checksum);
    out.setUint32(entry + 8, offset);
    out.setUint32(entry + 12, data.length);
    output.set(data, offset);
    offset += Math.ceil(data.length / 4) * 4;
  });
  return output;
}

function findTable(font: Uint8Array, name: string): DataView | null {
  const view = new DataView(font.buffer, font.byteOffset, font.byteLength);
  const count = view.getUint16(4);
  for (let index = 0; index < count; index++) {
    const entry = 12 + index * 16;
    if (String.fromCharCode(...font.subarray(entry, entry + 4)) === name) {
      return new DataView(font.buffer, font.byteOffset + view.getUint32(entry + 8), view.getUint32(entry + 12));
    }
  }
  return null;
}

/** Characters that a TTF or OTF font supports. */
export function fontCodePoints(font: Uint8Array): number[] {
  const cmap = findTable(font, "cmap");
  if (!cmap) throw new Error("This font has no character map.");
  const found = new Set<number>();
  for (let index = 0; index < cmap.getUint16(2); index++) {
    const start = cmap.getUint32(4 + index * 8 + 4);
    const format = cmap.getUint16(start);
    if (format === 12 || format === 13) {
      for (let group = 0; group < cmap.getUint32(start + 12); group++) {
        const entry = start + 16 + group * 12;
        const last = Math.min(cmap.getUint32(entry + 4), 0x10ffff);
        for (let code = cmap.getUint32(entry); code <= last; code++) found.add(code);
      }
    } else if (format === 4) {
      const segments = cmap.getUint16(start + 6) / 2;
      const ends = start + 14;
      const starts = ends + segments * 2 + 2;
      const deltas = starts + segments * 2;
      const offsets = deltas + segments * 2;
      for (let segment = 0; segment < segments; segment++) {
        const last = cmap.getUint16(ends + segment * 2);
        const first = cmap.getUint16(starts + segment * 2);
        const rangeOffset = cmap.getUint16(offsets + segment * 2);
        for (let code = first; code <= last && code !== 0xffff; code++) {
          const position = offsets + segment * 2 + rangeOffset + (code - first) * 2;
          const glyph = rangeOffset === 0
            ? (code + cmap.getUint16(deltas + segment * 2)) & 0xffff
            : position + 2 <= cmap.byteLength ? cmap.getUint16(position) : 0;
          if (glyph) found.add(code);
        }
      }
    }
  }
  return [...found].sort((a, b) => a - b);
}

export function fontFamily(font: Uint8Array): string {
  const table = findTable(font, "name");
  if (!table) return "";
  const storage = table.getUint16(4);
  const names = new Map<number, string>();
  for (let index = 0; index < table.getUint16(2); index++) {
    const entry = 6 + index * 12;
    const platform = table.getUint16(entry);
    const id = table.getUint16(entry + 6);
    if (platform !== 3 || (id !== 1 && id !== 16)) continue;
    const bytes = new Uint8Array(table.buffer, table.byteOffset + storage + table.getUint16(entry + 10), table.getUint16(entry + 8));
    if (!names.has(id) || table.getUint16(entry + 4) === 0x409) names.set(id, new TextDecoder("utf-16be").decode(bytes));
  }
  return names.get(16) ?? names.get(1) ?? "";
}

/** Weight range of a variable font, or null. */
export function weightRange(font: Uint8Array): [number, number] | null {
  const table = findTable(font, "fvar");
  if (!table) return null;
  const start = table.getUint16(4);
  const size = table.getUint16(10);
  for (let index = 0; index < table.getUint16(8); index++) {
    const entry = start + index * size;
    if (table.getUint32(entry) === 0x77676874) return [table.getInt32(entry + 4) / 65536, table.getInt32(entry + 12) / 65536];
  }
  return null;
}

export const fontWeight = (font: Uint8Array): number => findTable(font, "OS/2")?.getUint16(4) || 400;

export const isItalic = (font: Uint8Array): boolean => ((findTable(font, "head")?.getUint16(44) ?? 0) & 2) !== 0;

export function selectCodePoints(sets: string[], text: string): number[] {
  const result = new Set<number>();
  for (const set of CHARACTER_SETS) {
    if (!sets.includes(set.id)) continue;
    for (const [first, last] of set.ranges) for (let code = first; code <= last; code++) result.add(code);
  }
  for (const char of text) {
    const code = char.codePointAt(0)!;
    if (code >= 0x20) result.add(code);
  }
  return [...result].sort((a, b) => a - b);
}

/** Parses CSS unicode-range syntax such as `U+0-7F, U+4??`. */
export function parseUnicodeRange(source: string): number[] {
  const result = new Set<number>();
  for (const part of source.split(/[\s,;]+/).filter(Boolean)) {
    const match = /^(?:U\+)?([0-9a-f]{1,6})(?:-(?:U\+)?([0-9a-f]{1,6}))?$/i.exec(part);
    const wildcard = /^U\+([0-9a-f]{0,5})(\?{1,5})$/i.exec(part);
    if (!match && !wildcard) throw new Error(`"${part}" is not a Unicode range. Use a form like U+0400-04FF.`);
    const first = Number.parseInt(match ? match[1] : wildcard![1] + "0".repeat(wildcard![2].length), 16);
    const last = Number.parseInt(match ? match[2] ?? match[1] : wildcard![1] + "F".repeat(wildcard![2].length), 16);
    if (last > 0x10ffff || first > last) throw new Error(`"${part}" is outside the Unicode range.`);
    for (let code = first; code <= last; code++) result.add(code);
  }
  return [...result];
}

export function formatUnicodeRange(codePoints: number[]): string {
  const hex = (code: number): string => code.toString(16).toUpperCase();
  const ranges: string[] = [];
  for (let index = 0; index < codePoints.length; index++) {
    const first = codePoints[index];
    while (codePoints[index + 1] === codePoints[index] + 1) index++;
    ranges.push(first === codePoints[index] ? `U+${hex(first)}` : `U+${hex(first)}-${hex(codePoints[index])}`);
  }
  return ranges.join(", ");
}

export async function createSubsetter(wasm: BufferSource): Promise<(font: Uint8Array, options: SubsetOptions) => Uint8Array<ArrayBuffer>> {
  const { instance } = await WebAssembly.instantiate(wasm);
  const hb = instance.exports as unknown as HarfBuzz;
  hb._initialize();

  return (font, { codePoints, allFeatures, hinting }) => {
    const pointer = hb.malloc(font.length);
    if (!pointer) throw new Error("This font is too large for the browser's memory.");
    new Uint8Array(hb.memory.buffer).set(font, pointer);
    const blob = hb.hb_blob_create(pointer, font.length, HB_MEMORY_MODE_WRITABLE, 0, 0);
    const face = hb.hb_face_create(blob, 0);
    hb.hb_blob_destroy(blob);
    const input = hb.hb_subset_input_create_or_fail();
    let subset = 0;
    let result = 0;
    try {
      const unicodes = hb.hb_subset_input_unicode_set(input);
      for (const code of codePoints) hb.hb_set_add(unicodes, code);
      if (allFeatures) {
        const features = hb.hb_subset_input_set(input, LAYOUT_FEATURE_TAG);
        hb.hb_set_clear(features);
        hb.hb_set_invert(features);
      }
      if (!hinting) hb.hb_subset_input_set_flags(input, FLAG_NO_HINTING);
      subset = hb.hb_subset_or_fail(face, input);
      if (!subset) throw new Error("This font could not be reduced. It may be damaged.");
      result = hb.hb_face_reference_blob(subset);
      const start = hb.hb_blob_get_data(result, 0);
      const length = hb.hb_blob_get_length(result);
      if (!length) throw new Error("The new font is empty.");
      return new Uint8Array(hb.memory.buffer).slice(start, start + length);
    } finally {
      if (result) hb.hb_blob_destroy(result);
      if (subset) hb.hb_face_destroy(subset);
      hb.hb_subset_input_destroy(input);
      hb.hb_face_destroy(face);
      hb.free(pointer);
    }
  };
}
