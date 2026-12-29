export interface OpenItem {
  files: File[];
  text: string;
}

export interface OpenTarget {
  toolId: string;
  /** Lowercase file extensions with a dot, or MIME prefixes such as `image/`. */
  files?: string[];
  /** Input that receives the files. Defaults to the first file input of the tool. */
  fileInput?: string;
  /** Tells if the tool can read this text. */
  text?: (text: string) => boolean;
  textInput?: string;
  /** Switches the tool to the mode that shows the input. */
  prepare?: (root: ParentNode) => void;
}

const isJson = (text: string): boolean => {
  if (!/^\s*[[{]/.test(text)) return false;
  try {
    JSON.parse(text);
    return true;
  } catch {
    return false;
  }
};
const isUrl = (text: string): boolean => /^https?:\/\/\S+$/i.test(text.trim());
const any = (): boolean => true;

const pressButton = (label: string) => (root: ParentNode): void => {
  [...root.querySelectorAll("button")].find((button) => button.textContent?.trim() === label)?.click();
};

/** Best match first. */
export const OPEN_TARGETS: OpenTarget[] = [
  { toolId: "jwt", text: (text) => /^\s*(Bearer\s+)?eyJ[\w-]+\.[\w-]+\.[\w-]*\s*$/.test(text), textInput: "textarea[placeholder^='Paste your JWT']" },
  { toolId: "curl-converter", text: (text) => /^\s*curl\s/.test(text), textInput: "#curl-input" },
  { toolId: "docker-compose", text: (text) => /^\s*(sudo\s+)?(docker|podman)\s+(container\s+)?run\s/.test(text), textInput: "#docker-input" },
  { toolId: "x509-decoder", files: [".pem", ".crt", ".cer", ".der", ".csr"], text: (text) => /-----BEGIN (CERTIFICATE|NEW CERTIFICATE|PUBLIC KEY)/.test(text), textInput: "#x509-input" },
  { toolId: "asn1-viewer", files: [".der", ".pem", ".cer", ".crt", ".csr", ".crl", ".p7b", ".p7s", ".p12", ".pfx", ".key"], text: (text) => text.includes("-----BEGIN"), textInput: "#asn1-input" },
  { toolId: "mail-headers", text: (text) => /^(Received|Return-Path|Delivered-To|Authentication-Results):/im.test(text), textInput: "#mail-input" },
  { toolId: "query-plan", text: (text) => /\(cost=\d/.test(text), textInput: "#plan-input" },
  { toolId: "url-inspector", text: isUrl, textInput: "#url-input" },
  { toolId: "git-patch-viewer", files: [".patch", ".diff"] },
  { toolId: "har-analyzer", files: [".har"] },
  { toolId: "openapi-viewer", files: [".yaml", ".yml", ".json"] },
  { toolId: "data-query", files: [".parquet", ".csv", ".tsv", ".json", ".jsonl", ".ndjson"] },
  { toolId: "spreadsheet", files: [".xlsx", ".xlsm", ".csv", ".tsv"] },
  { toolId: "sqlite-studio", files: [".sqlite", ".sqlite3", ".db"] },
  { toolId: "docx-viewer", files: [".docx"] },
  { toolId: "docx-editor", files: [".docx"] },
  { toolId: "archive-manager", files: [".zip", ".tar", ".gz", ".tgz", ".7z", ".rar"] },
  { toolId: "geo-viewer", files: [".gpx", ".geojson"] },
  { toolId: "model-viewer", files: [".glb", ".gltf", ".stl", ".obj", ".fbx", ".3mf", ".step", ".stp", ".ply", ".ifc"] },
  { toolId: "font-glyphs", files: [".ttf", ".otf", ".ttc", ".woff", ".woff2"] },
  { toolId: "font-subset", files: [".ttf", ".otf", ".woff", ".woff2"] },
  { toolId: "subtitle-editor", files: [".srt", ".vtt", ".ass", ".ssa"] },
  { toolId: "svg-viewer", files: [".svg"] },
  { toolId: "image-resizer", files: ["image/"] },
  { toolId: "image-metadata", files: ["image/"] },
  { toolId: "image-ocr", files: ["image/"] },
  { toolId: "image-diff", files: ["image/"] },
  { toolId: "media-viewer", files: ["image/", "video/", "audio/"] },
  { toolId: "video-editor", files: ["video/", "audio/"] },
  { toolId: "text-stats", files: [".txt", ".md", ".log"], text: (text) => !isJson(text) && !isUrl(text), textInput: "#text-stats-input" },
  { toolId: "string-inspector", text: any, textInput: "#string-input" },
  { toolId: "token-counter", files: [".txt", ".md"] },
  { toolId: "notepad", files: [".md", ".txt"] },
  { toolId: "hash-generator", files: ["*"], text: any, textInput: "#hash-text", prepare: pressButton("Files") },
];

function matchesFile(patterns: string[], file: File): boolean {
  const name = file.name.toLowerCase();
  return patterns.some((pattern) => pattern === "*" || (pattern.startsWith(".") ? name.endsWith(pattern) : file.type.startsWith(pattern)));
}

export function findTargets({ files, text }: OpenItem): OpenTarget[] {
  return OPEN_TARGETS.filter((target) =>
    files.length ? target.files !== undefined && files.every((file) => matchesFile(target.files!, file)) : text.trim() !== "" && target.text?.(text) === true,
  );
}

let pending: { toolId: string; item: OpenItem } | undefined;

/** Keeps the item in memory until the tool page is open. */
export function setPendingItem(toolId: string, item: OpenItem): void {
  pending = { toolId, item };
}

async function waitFor<T>(find: () => T | null | undefined, timeout: number): Promise<T | null> {
  const end = performance.now() + timeout;
  for (;;) {
    const found = find();
    if (found) return found;
    if (performance.now() > end) return null;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
}

/** Puts the pending item into the tool on the current page. Returns false when that fails. */
export async function deliverPendingItem(toolId: string | undefined): Promise<boolean> {
  const current = pending;
  pending = undefined;
  if (!current || current.toolId !== toolId) return true;
  const target = OPEN_TARGETS.find((item) => item.toolId === toolId);
  const main = document.querySelector("main");
  if (!target || !main) return false;
  // An island loses its ssr attribute once its component runs.
  if (!(await waitFor(() => main.querySelector("astro-island:not([ssr])"), 20_000))) return false;

  const { files, text } = current.item;
  if (files.length) {
    target.prepare?.(main);
    const input = await waitFor(() => main.querySelector<HTMLInputElement>(target.fileInput ?? "input[type='file']:not(:disabled):not([webkitdirectory])"), 20_000);
    if (!input) return false;
    const transfer = new DataTransfer();
    for (const file of input.multiple ? files : files.slice(0, 1)) transfer.items.add(file);
    input.files = transfer.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
    return true;
  }
  const field = await waitFor(() => (target.textInput ? main.querySelector<HTMLTextAreaElement>(target.textInput) : null), 5000);
  if (!field) return false;
  field.value = text;
  field.dispatchEvent(new Event("input", { bubbles: true }));
  return true;
}
