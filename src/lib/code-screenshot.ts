export type WindowStyle = "macos" | "windows" | "none";
export type LineKind = "normal" | "added" | "removed" | "meta";

export interface CodeTheme {
  name: string;
  bg: string;
  text: string;
  styles: Record<string, string>;
}

export interface ScreenshotSettings {
  language: string;
  theme: string;
  background: string;
  transparent: boolean;
  customFrom: string;
  customTo: string;
  customAngle: number;
  windowStyle: WindowStyle;
  font: string;
  fontSize: number;
  lineHeight: number;
  padding: number;
  borderRadius: number;
  shadow: number;
  showLineNumbers: boolean;
  wrap: boolean;
  size: string;
  width: number;
  dimOthers: boolean;
  diff: boolean;
  pixelRatio: number;
}

export interface ScreenshotProfile {
  name: string;
  settings: ScreenshotSettings;
}

export interface CodeLine {
  text: string;
  kind: LineKind;
}

interface Palette {
  keyword: string;
  string: string;
  number: string;
  comment: string;
  title: string;
  type: string;
  attr: string;
  tag: string;
  variable: string;
  punctuation: string;
}

function paletteStyles(palette: Palette): Record<string, string> {
  return {
    "hljs-keyword": palette.keyword,
    "hljs-string": palette.string,
    "hljs-number": palette.number,
    "hljs-comment": palette.comment,
    "hljs-function": palette.title,
    "hljs-title": palette.title,
    "hljs-params": palette.variable,
    "hljs-built_in": palette.type,
    "hljs-type": palette.type,
    "hljs-attr": palette.attr,
    "hljs-variable": palette.variable,
    "hljs-literal": palette.number,
    "hljs-meta": palette.keyword,
    "hljs-selector-class": palette.attr,
    "hljs-selector-tag": palette.tag,
    "hljs-property": palette.attr,
    "hljs-punctuation": palette.punctuation,
  };
}

export const THEMES: Record<string, CodeTheme> = {
  "dark-modern": {
    name: "Dark Modern",
    bg: "#1e1e1e",
    text: "#d4d4d4",
    styles: {
      "hljs-keyword": "#569cd6",
      "hljs-string": "#ce9178",
      "hljs-number": "#b5cea8",
      "hljs-comment": "#6a9955",
      "hljs-function": "#dcdcaa",
      "hljs-title": "#dcdcaa",
      "hljs-params": "#9cdcfe",
      "hljs-built_in": "#4ec9b0",
      "hljs-type": "#4ec9b0",
      "hljs-attr": "#9cdcfe",
      "hljs-variable": "#9cdcfe",
      "hljs-literal": "#569cd6",
      "hljs-meta": "#c586c0",
      "hljs-selector-class": "#d7ba7d",
      "hljs-selector-tag": "#569cd6",
      "hljs-property": "#9cdcfe",
      "hljs-punctuation": "#d4d4d4",
    },
  },
  monokai: {
    name: "Monokai",
    bg: "#272822",
    text: "#f8f8f2",
    styles: {
      "hljs-keyword": "#f92672",
      "hljs-string": "#e6db74",
      "hljs-number": "#ae81ff",
      "hljs-comment": "#75715e",
      "hljs-function": "#a6e22e",
      "hljs-title": "#a6e22e",
      "hljs-params": "#fd971f",
      "hljs-built_in": "#66d9ef",
      "hljs-type": "#66d9ef",
      "hljs-attr": "#a6e22e",
      "hljs-variable": "#f8f8f2",
      "hljs-literal": "#ae81ff",
      "hljs-meta": "#f92672",
      "hljs-selector-class": "#a6e22e",
      "hljs-selector-tag": "#f92672",
      "hljs-property": "#66d9ef",
      "hljs-punctuation": "#f8f8f2",
    },
  },
  github: {
    name: "GitHub Light",
    bg: "#ffffff",
    text: "#24292e",
    styles: {
      "hljs-keyword": "#d73a49",
      "hljs-string": "#032f62",
      "hljs-number": "#005cc5",
      "hljs-comment": "#6a737d",
      "hljs-function": "#6f42c1",
      "hljs-title": "#6f42c1",
      "hljs-params": "#24292e",
      "hljs-built_in": "#005cc5",
      "hljs-type": "#005cc5",
      "hljs-attr": "#e36209",
      "hljs-variable": "#005cc5",
      "hljs-literal": "#005cc5",
      "hljs-meta": "#d73a49",
      "hljs-selector-class": "#6f42c1",
      "hljs-selector-tag": "#22863a",
      "hljs-property": "#005cc5",
      "hljs-punctuation": "#24292e",
    },
  },
  nord: {
    name: "Nord",
    bg: "#2e3440",
    text: "#d8dee9",
    styles: {
      "hljs-keyword": "#81a1c1",
      "hljs-string": "#a3be8c",
      "hljs-number": "#b48ead",
      "hljs-comment": "#616e88",
      "hljs-function": "#88c0d0",
      "hljs-title": "#88c0d0",
      "hljs-params": "#d8dee9",
      "hljs-built_in": "#88c0d0",
      "hljs-type": "#8fbcbb",
      "hljs-attr": "#8fbcbb",
      "hljs-variable": "#d8dee9",
      "hljs-literal": "#81a1c1",
      "hljs-meta": "#5e81ac",
      "hljs-selector-class": "#8fbcbb",
      "hljs-selector-tag": "#81a1c1",
      "hljs-property": "#88c0d0",
      "hljs-punctuation": "#eceff4",
    },
  },
  dracula: {
    name: "Dracula",
    bg: "#282a36",
    text: "#f8f8f2",
    styles: {
      "hljs-keyword": "#ff79c6",
      "hljs-string": "#f1fa8c",
      "hljs-number": "#bd93f9",
      "hljs-comment": "#6272a4",
      "hljs-function": "#50fa7b",
      "hljs-title": "#50fa7b",
      "hljs-params": "#ffb86c",
      "hljs-built_in": "#8be9fd",
      "hljs-type": "#8be9fd",
      "hljs-attr": "#50fa7b",
      "hljs-variable": "#f8f8f2",
      "hljs-literal": "#bd93f9",
      "hljs-meta": "#ff79c6",
      "hljs-selector-class": "#50fa7b",
      "hljs-selector-tag": "#ff79c6",
      "hljs-property": "#66d9ef",
      "hljs-punctuation": "#f8f8f2",
    },
  },
  "one-dark": {
    name: "One Dark",
    bg: "#282c34",
    text: "#abb2bf",
    styles: paletteStyles({ keyword: "#c678dd", string: "#98c379", number: "#d19a66", comment: "#7f848e", title: "#61afef", type: "#e5c07b", attr: "#d19a66", tag: "#e06c75", variable: "#e06c75", punctuation: "#abb2bf" }),
  },
  "tokyo-night": {
    name: "Tokyo Night",
    bg: "#1a1b26",
    text: "#c0caf5",
    styles: paletteStyles({ keyword: "#bb9af7", string: "#9ece6a", number: "#ff9e64", comment: "#565f89", title: "#7aa2f7", type: "#2ac3de", attr: "#73daca", tag: "#f7768e", variable: "#e0af68", punctuation: "#89ddff" }),
  },
  catppuccin: {
    name: "Catppuccin Mocha",
    bg: "#1e1e2e",
    text: "#cdd6f4",
    styles: paletteStyles({ keyword: "#cba6f7", string: "#a6e3a1", number: "#fab387", comment: "#9399b2", title: "#89b4fa", type: "#f9e2af", attr: "#89dceb", tag: "#f38ba8", variable: "#eba0ac", punctuation: "#9399b2" }),
  },
  "solarized-dark": {
    name: "Solarized Dark",
    bg: "#002b36",
    text: "#93a1a1",
    styles: paletteStyles({ keyword: "#859900", string: "#2aa198", number: "#d33682", comment: "#657b83", title: "#268bd2", type: "#b58900", attr: "#268bd2", tag: "#cb4b16", variable: "#93a1a1", punctuation: "#839496" }),
  },
  "solarized-light": {
    name: "Solarized Light",
    bg: "#fdf6e3",
    text: "#586e75",
    styles: paletteStyles({ keyword: "#859900", string: "#2aa198", number: "#d33682", comment: "#93a1a1", title: "#268bd2", type: "#b58900", attr: "#268bd2", tag: "#cb4b16", variable: "#586e75", punctuation: "#657b83" }),
  },
};

export const BACKGROUNDS = [
  { name: "Midnight", value: "linear-gradient(135deg, #0c0c1d 0%, #1a1a2e 50%, #16213e 100%)" },
  { name: "Ocean", value: "linear-gradient(135deg, #667eea 0%, #764ba2 100%)" },
  { name: "Sunset", value: "linear-gradient(135deg, #f093fb 0%, #f5576c 100%)" },
  { name: "Forest", value: "linear-gradient(135deg, #11998e 0%, #38ef7d 100%)" },
  { name: "Fire", value: "linear-gradient(135deg, #f12711 0%, #f5af19 100%)" },
  { name: "Sky", value: "linear-gradient(135deg, #a8edea 0%, #fed6e3 100%)" },
  { name: "Charcoal", value: "linear-gradient(135deg, #232526 0%, #414345 100%)" },
];

export const BACKGROUND_NAMES = [...BACKGROUNDS.map(({ name }) => name), "custom", "image"];

export const FONTS = ["IBM Plex Mono", "JetBrains Mono", "Fira Code", "Source Code Pro", "Roboto Mono", "System"];

export const SIZES: Record<string, { name: string; width: number; height: number }> = {
  x: { name: "X (1200 × 675)", width: 1200, height: 675 },
  linkedin: { name: "LinkedIn (1200 × 627)", width: 1200, height: 627 },
  "instagram-square": { name: "Instagram square (1080 × 1080)", width: 1080, height: 1080 },
  "instagram-portrait": { name: "Instagram portrait (1080 × 1350)", width: 1080, height: 1350 },
  widescreen: { name: "16:9 (1920 × 1080)", width: 1920, height: 1080 },
};

export const WINDOW_STYLES: WindowStyle[] = ["macos", "windows", "none"];

export const LANGUAGES = [
  "javascript", "typescript", "python", "java", "c", "cpp", "csharp", "go",
  "rust", "ruby", "php", "swift", "kotlin", "scala", "html", "css", "sql",
  "bash", "json", "yaml", "xml", "markdown", "dockerfile", "plaintext",
];

export const RANGES = {
  customAngle: { min: 0, max: 360 },
  fontSize: { min: 10, max: 24 },
  lineHeight: { min: 1.2, max: 2.2 },
  padding: { min: 0, max: 128 },
  borderRadius: { min: 0, max: 24 },
  shadow: { min: 0, max: 100 },
  width: { min: 320, max: 1920 },
  pixelRatio: { min: 1, max: 4 },
};

const EXTENSIONS: Record<string, string> = {
  js: "javascript", mjs: "javascript", cjs: "javascript", jsx: "javascript",
  ts: "typescript", mts: "typescript", cts: "typescript", tsx: "typescript",
  py: "python", java: "java", c: "c", h: "c", cpp: "cpp", cc: "cpp", cxx: "cpp", hpp: "cpp",
  cs: "csharp", go: "go", rs: "rust", rb: "ruby", php: "php", swift: "swift",
  kt: "kotlin", kts: "kotlin", scala: "scala", html: "html", htm: "html", svelte: "html", vue: "html",
  css: "css", sql: "sql", sh: "bash", bash: "bash", zsh: "bash", json: "json",
  yml: "yaml", yaml: "yaml", xml: "xml", svg: "xml", md: "markdown", dockerfile: "dockerfile", txt: "plaintext",
};

export function defaultSettings(): ScreenshotSettings {
  return {
    language: "auto",
    theme: "dark-modern",
    background: "Midnight",
    transparent: false,
    customFrom: "#4f46e5",
    customTo: "#06b6d4",
    customAngle: 135,
    windowStyle: "macos",
    font: "IBM Plex Mono",
    fontSize: 14,
    lineHeight: 1.6,
    padding: 32,
    borderRadius: 12,
    shadow: 55,
    showLineNumbers: true,
    wrap: false,
    size: "auto",
    width: 800,
    dimOthers: false,
    diff: false,
    pixelRatio: 2,
  };
}

function isValidSetting(name: keyof ScreenshotSettings, value: unknown): boolean {
  if (name in RANGES) {
    const { min, max } = RANGES[name as keyof typeof RANGES];
    return typeof value === "number" && value >= min && value <= max;
  }
  switch (name) {
    case "language": return value === "auto" || LANGUAGES.includes(value as string);
    case "theme": return typeof value === "string" && Object.hasOwn(THEMES, value);
    case "background": return BACKGROUND_NAMES.includes(value as string);
    case "windowStyle": return WINDOW_STYLES.includes(value as WindowStyle);
    case "font": return FONTS.includes(value as string);
    case "size": return value === "auto" || value === "custom" || (typeof value === "string" && Object.hasOwn(SIZES, value));
    case "customFrom":
    case "customTo": return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);
    default: return typeof value === "boolean";
  }
}

/** Applies the given values on top of `base`; throws on an invalid value. */
export function mergeSettings(base: ScreenshotSettings, values: Record<string, unknown>): ScreenshotSettings {
  const next: Record<string, unknown> = { ...base };
  for (const name of Object.keys(base) as (keyof ScreenshotSettings)[]) {
    const value = values[name];
    if (value == null) continue;
    if (name === "background" && value === "transparent") {
      next.transparent = true;
      continue;
    }
    if (!isValidSetting(name, value)) throw new Error(`Invalid ${name}: ${String(value)}`);
    if (name === "background") next.transparent = false;
    next[name] = value;
  }
  return next as unknown as ScreenshotSettings;
}

/** Reads saved settings; missing or invalid values fall back to the defaults. */
export function parseSettings(saved: unknown): ScreenshotSettings {
  let settings = defaultSettings();
  if (!saved || typeof saved !== "object") return settings;
  for (const [name, value] of Object.entries(saved)) {
    try {
      settings = mergeSettings(settings, { [name]: value });
    } catch {
      // Keep the default for this value.
    }
  }
  return settings;
}

export function parseProfiles(saved: unknown): ScreenshotProfile[] {
  if (!Array.isArray(saved)) return [];
  return saved
    .filter((item) => item && typeof item.name === "string" && item.name)
    .map((item) => ({ name: item.name, settings: parseSettings(item.settings) }));
}

/** Parses "3,5-8" into line numbers from 1 to `max`; null when the text is not valid. */
export function parseLineRanges(text: string, max: number): Set<number> | null {
  const lines = new Set<number>();
  for (const part of text.split(",").map((item) => item.trim()).filter(Boolean)) {
    const match = part.match(/^(\d+)(?:\s*-\s*(\d+))?$/);
    if (!match) return null;
    const first = Number(match[1]);
    const last = Number(match[2] ?? match[1]);
    for (let line = Math.max(1, Math.min(first, last)); line <= Math.min(max, Math.max(first, last)); line++) lines.add(line);
  }
  return lines;
}

/** Splits highlight.js markup into lines, reopening spans that cross a line break. */
export function splitHighlightedLines(html: string): string[] {
  const lines: string[] = [];
  const open: string[] = [];
  let line = "";
  for (const [token] of html.matchAll(/<span[^>]*>|<\/span>|\n|[^<\n]+/g)) {
    if (token === "\n") {
      lines.push(line + "</span>".repeat(open.length));
      line = open.join("");
      continue;
    }
    if (token === "</span>") open.pop();
    else if (token.startsWith("<span")) open.push(token);
    line += token;
  }
  lines.push(line);
  return lines;
}

/** Removes the +, - and context markers of a diff and reports what each line is. */
export function parseDiffLines(code: string): CodeLine[] {
  const lines = code.split("\n").map((text): CodeLine => {
    if (/^(@@|diff --git |index [0-9a-f]+\.\.|\+\+\+ |--- )/.test(text)) return { text, kind: "meta" };
    if (text.startsWith("+")) return { text: text.slice(1), kind: "added" };
    if (text.startsWith("-")) return { text: text.slice(1), kind: "removed" };
    return { text, kind: "normal" };
  });
  const context = lines.filter(({ kind, text }) => kind === "normal" && text);
  if (!context.every(({ text }) => text.startsWith(" "))) return lines;
  return lines.map((line) => (line.kind === "normal" ? { ...line, text: line.text.slice(1) } : line));
}

export function languageFromFilename(filename: string): string | null {
  const name = filename.trim().toLowerCase().split(/[\\/]/).pop() ?? "";
  if (name.startsWith("dockerfile")) return "dockerfile";
  const extension = name.includes(".") ? name.split(".").pop()! : "";
  return Object.hasOwn(EXTENSIONS, extension) ? EXTENSIONS[extension] : null;
}

/** Turns the window title into a download name: "src/app.js" becomes "app". */
export function exportName(title: string): string {
  const name = (title.trim().split(/[\\/]/).pop() ?? "").replace(/[<>:"|?*\u0000-\u001f]/g, "").trim();
  return name.replace(/(.)\.[^.]+$/, "$1") || "code-screenshot";
}

export function isLightColor(hex: string): boolean {
  const [red, green, blue] = [1, 3, 5].map((index) => parseInt(hex.slice(index, index + 2), 16));
  return red * 0.299 + green * 0.587 + blue * 0.114 > 150;
}
