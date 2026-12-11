/**
 * Shared helpers for hardware tester tools (WebUSB, WebHID, Web NFC):
 * byte parsing and formatting, and names for USB classes and HID usage pages.
 */

export type ByteFormat = "hex" | "text" | "decimal" | "base64";

/** Parses user input into bytes. Hex accepts "0a ff", "0x0a,0xff", or "0aff". */
export function parseBytes(input: string, format: ByteFormat): Uint8Array {
  const text = input.trim();
  if (!text) return new Uint8Array();
  switch (format) {
    case "text":
      return new TextEncoder().encode(input);
    case "base64": {
      const binary = atob(text.replace(/\s+/g, ""));
      return Uint8Array.from(binary, (char) => char.charCodeAt(0));
    }
    case "decimal": {
      const values = text.split(/[\s,]+/).filter(Boolean).map(Number);
      const bad = values.find((value) => !Number.isInteger(value) || value < 0 || value > 255);
      if (bad !== undefined) throw new Error(`"${bad}" is not a byte. Use whole numbers from 0 to 255.`);
      return Uint8Array.from(values);
    }
    case "hex": {
      const tokens = text.split(/[\s,;:]+/).filter(Boolean).map((token) => token.replace(/^0x/i, ""));
      const joined = tokens.length === 1 ? tokens[0]! : tokens.map((token) => (token.length === 1 ? `0${token}` : token)).join("");
      if (!/^[0-9a-f]*$/i.test(joined)) throw new Error("Hex input may only contain 0-9 and a-f, optionally with spaces or 0x prefixes.");
      if (joined.length % 2) throw new Error("Hex input has an odd number of digits.");
      return Uint8Array.from(joined.match(/../g) ?? [], (pair) => parseInt(pair, 16));
    }
  }
}

export function toHex(bytes: Uint8Array | DataView, separator = " "): string {
  const view = bytes instanceof DataView ? new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength) : bytes;
  return Array.from(view, (byte) => byte.toString(16).padStart(2, "0")).join(separator);
}

/** Printable ASCII with dots for everything else, like a hex dump's right column. */
export function toAscii(bytes: Uint8Array | DataView): string {
  const view = bytes instanceof DataView ? new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength) : bytes;
  return Array.from(view, (byte) => (byte >= 0x20 && byte < 0x7f ? String.fromCharCode(byte) : ".")).join("");
}

export function hex16(value: number): string {
  return `0x${value.toString(16).padStart(4, "0")}`;
}

const USB_CLASSES: Record<number, string> = {
  0x00: "Defined by interface",
  0x01: "Audio",
  0x02: "Communications (CDC)",
  0x03: "Human Interface Device (HID)",
  0x05: "Physical",
  0x06: "Image",
  0x07: "Printer",
  0x08: "Mass Storage",
  0x09: "Hub",
  0x0a: "CDC Data",
  0x0b: "Smart Card",
  0x0d: "Content Security",
  0x0e: "Video",
  0x0f: "Personal Healthcare",
  0x10: "Audio/Video",
  0x11: "Billboard",
  0x12: "USB Type-C Bridge",
  0xdc: "Diagnostic",
  0xe0: "Wireless Controller",
  0xef: "Miscellaneous",
  0xfe: "Application Specific (DFU, IrDA, Test)",
  0xff: "Vendor Specific",
};

export function usbClassName(code: number): string {
  return USB_CLASSES[code] ?? `Unknown (0x${code.toString(16).padStart(2, "0")})`;
}

/** USB classes that browsers block for WebUSB because a system driver owns them. */
export const PROTECTED_USB_CLASSES = new Set([0x01, 0x03, 0x08, 0x0b, 0x0e, 0x10, 0xe0]);

const HID_USAGE_PAGES: Record<number, string> = {
  0x01: "Generic Desktop",
  0x02: "Simulation Controls",
  0x03: "VR Controls",
  0x04: "Sport Controls",
  0x05: "Game Controls",
  0x06: "Generic Device Controls",
  0x07: "Keyboard/Keypad",
  0x08: "LED",
  0x09: "Button",
  0x0a: "Ordinal",
  0x0b: "Telephony",
  0x0c: "Consumer",
  0x0d: "Digitizers",
  0x0e: "Haptics",
  0x0f: "Physical Input Device",
  0x10: "Unicode",
  0x12: "Eye and Head Trackers",
  0x14: "Auxiliary Display",
  0x20: "Sensors",
  0x40: "Medical Instrument",
  0x41: "Braille Display",
  0x59: "Lighting and Illumination",
  0x80: "Monitor",
  0x84: "Power Device",
  0x85: "Battery System",
  0x8c: "Bar Code Scanner",
  0x8d: "Scales",
  0x8e: "Magnetic Stripe Reader",
  0x90: "Camera Control",
  0x91: "Arcade",
  0xf1d0: "FIDO Alliance",
};

const GENERIC_DESKTOP_USAGES: Record<number, string> = {
  0x01: "Pointer",
  0x02: "Mouse",
  0x04: "Joystick",
  0x05: "Gamepad",
  0x06: "Keyboard",
  0x07: "Keypad",
  0x08: "Multi-axis Controller",
  0x80: "System Control",
};

export function hidUsageName(usagePage: number, usage: number): string {
  if (usagePage >= 0xff00) return `Vendor defined (page ${hex16(usagePage)}, usage ${hex16(usage)})`;
  const page = HID_USAGE_PAGES[usagePage] ?? `Page ${hex16(usagePage)}`;
  if (usagePage === 0x01 && GENERIC_DESKTOP_USAGES[usage]) return `${page} · ${GENERIC_DESKTOP_USAGES[usage]}`;
  if (usagePage === 0x0c && usage === 0x01) return "Consumer Control";
  if (usagePage === 0xf1d0 && usage === 0x01) return "FIDO U2F / Security key";
  return `${page} · usage ${hex16(usage)}`;
}

/** Web NFC reports TNF-style record types; give them readable names. */
export function ndefRecordLabel(recordType: string): string {
  const names: Record<string, string> = {
    text: "Text",
    url: "URL",
    "absolute-url": "Absolute URL",
    "smart-poster": "Smart poster",
    mime: "MIME data",
    empty: "Empty",
    unknown: "Unknown",
  };
  if (names[recordType]) return names[recordType]!;
  if (recordType.startsWith(":")) return `Local type ${recordType}`;
  return `External type ${recordType}`;
}
