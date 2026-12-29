const ENCODED: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const NAMED: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: "\u00a0" };

/** Encodes the characters with a special meaning in HTML, and optionally everything outside ASCII. */
export function encodeEntities(text: string, nonAscii = false): string {
  const encoded = text.replace(/[&<>"']/g, (char) => ENCODED[char]);
  return nonAscii ? encoded.replace(/[^\0-\x7f]/gu, (char) => `&#${char.codePointAt(0)};`) : encoded;
}

/** Decodes each entity once, so `&amp;lt;` becomes `&lt;`. Other names are looked up with `lookup`. */
export function decodeEntities(text: string, lookup?: (entity: string) => string): string {
  return text.replace(/&(?:#(\d+)|#[xX]([0-9a-fA-F]+)|([a-zA-Z][a-zA-Z0-9]*));/g, (entity, decimal?: string, hex?: string, name?: string) => {
    if (name) return NAMED[name] ?? lookup?.(entity) ?? entity;
    const code = decimal ? Number.parseInt(decimal, 10) : Number.parseInt(hex!, 16);
    return code === 0 || code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff) ? "\ufffd" : String.fromCodePoint(code);
  });
}
