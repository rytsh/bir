/**
 * Builds the HTML document for the JavaScript playground sandbox.
 *
 * The document runs inside an iframe with sandbox="allow-scripts" and no
 * allow-same-origin, so user code gets an opaque origin: it cannot read this
 * site's storage or cookies, or touch the parent page. Console calls and
 * errors are forwarded to the parent with postMessage.
 */

export type LogLevel = "log" | "info" | "warn" | "error" | "debug" | "result" | "table";

export interface PlaygroundMessage {
  source: "js-playground";
  runId: string;
  type: "log" | "done";
  level?: LogLevel;
  parts?: string[];
  durationMs?: number;
}

/** Formats a value like a compact browser console. Runs inside the sandbox. */
const FORMAT_SOURCE = String.raw`
function formatValue(value, depth, seen) {
  depth = depth || 0;
  seen = seen || new WeakSet();
  if (value === null) return "null";
  if (value === undefined) return "undefined";
  var type = typeof value;
  if (type === "string") return depth === 0 ? value : JSON.stringify(value);
  if (type === "number" || type === "boolean") return Object.is(value, -0) ? "-0" : String(value);
  if (type === "bigint") return value + "n";
  if (type === "symbol") return value.toString();
  if (type === "function") return "ƒ " + (value.name || "anonymous") + "()";
  if (value instanceof Error) return (value.name || "Error") + ": " + value.message + (value.stack && depth === 0 ? "\n" + String(value.stack).split("\n").filter(function (line) { return /^\s+at /.test(line) || /@/.test(line); }).slice(0, 6).join("\n") : "");
  if (value instanceof Date) return isNaN(value) ? "Invalid Date" : value.toISOString();
  if (value instanceof RegExp) return String(value);
  if (typeof Promise !== "undefined" && value instanceof Promise) return "Promise {…}";
  if (seen.has(value)) return "[Circular]";
  if (depth > 4) return Array.isArray(value) ? "[…]" : "{…}";
  seen.add(value);
  try {
    if (value instanceof Map) return "Map(" + value.size + ") {" + Array.from(value).slice(0, 50).map(function (entry) { return formatValue(entry[0], depth + 1, seen) + " => " + formatValue(entry[1], depth + 1, seen); }).join(", ") + "}";
    if (value instanceof Set) return "Set(" + value.size + ") {" + Array.from(value).slice(0, 50).map(function (item) { return formatValue(item, depth + 1, seen); }).join(", ") + "}";
    if (ArrayBuffer.isView(value) && !(value instanceof DataView)) return value.constructor.name + "(" + value.length + ") [" + Array.from(value.slice(0, 50)).join(", ") + (value.length > 50 ? ", …" : "") + "]";
    if (Array.isArray(value)) {
      var items = value.slice(0, 100).map(function (item) { return formatValue(item, depth + 1, seen); });
      if (value.length > 100) items.push("… " + (value.length - 100) + " more");
      return "[" + items.join(", ") + "]";
    }
    var keys = Object.keys(value);
    var name = value.constructor && value.constructor !== Object ? value.constructor.name + " " : "";
    var body = keys.slice(0, 50).map(function (key) { return (/^[A-Za-z_$][\w$]*$/.test(key) ? key : JSON.stringify(key)) + ": " + formatValue(value[key], depth + 1, seen); });
    if (keys.length > 50) body.push("…");
    return name + "{" + body.join(", ") + "}";
  } finally {
    seen.delete(value);
  }
}
function formatTable(data) {
  if (!data || typeof data !== "object") return formatValue(data);
  var rows = Array.isArray(data) ? data.map(function (row, index) { return [String(index), row]; }) : Object.keys(data).map(function (key) { return [key, data[key]]; });
  var columns = [];
  rows.forEach(function (row) { if (row[1] && typeof row[1] === "object") Object.keys(row[1]).forEach(function (key) { if (columns.indexOf(key) < 0) columns.push(key); }); });
  var header = ["(index)"].concat(columns.length ? columns : ["Value"]);
  var body = rows.map(function (row) {
    var value = row[1];
    return [row[0]].concat(columns.length ? columns.map(function (key) { return value && typeof value === "object" && key in value ? formatValue(value[key], 1) : ""; }) : [formatValue(value, 1)]);
  });
  var widths = header.map(function (cell, index) { return Math.min(40, Math.max.apply(null, [cell.length].concat(body.map(function (row) { return String(row[index]).length; })))); });
  var line = function (cells) { return "│ " + cells.map(function (cell, index) { cell = String(cell); return (cell.length > widths[index] ? cell.slice(0, widths[index] - 1) + "…" : cell).padEnd(widths[index]); }).join(" │ ") + " │"; };
  var rule = function (left, middle, right) { return left + widths.map(function (width) { return "─".repeat(width + 2); }).join(middle) + right; };
  return [rule("┌", "┬", "┐"), line(header), rule("├", "┼", "┤")].concat(body.map(line), [rule("└", "┴", "┘")]).join("\n");
}
`;

/** Prelude that runs before the user's code inside the sandbox. */
function prelude(runId: string): string {
  return String.raw`
(function () {
  var RUN = ${JSON.stringify(runId)};
  var started = performance.now();
  var sent = 0;
  ${FORMAT_SOURCE}
  function send(level, parts) {
    if (sent++ > 2000) { if (sent === 2002) parent.postMessage({ source: "js-playground", runId: RUN, type: "log", level: "warn", parts: ["Output limit reached (2,000 messages). Further output is hidden."] }, "*"); return; }
    parent.postMessage({ source: "js-playground", runId: RUN, type: "log", level: level, parts: parts }, "*");
  }
  var counters = {};
  var timers = {};
  ["log", "info", "warn", "error", "debug"].forEach(function (level) {
    console[level] = function () { send(level, Array.prototype.map.call(arguments, function (item) { return formatValue(item); })); };
  });
  console.table = function (data) { send("table", [formatTable(data)]); };
  console.dir = function (value) { send("log", [formatValue(value, 1)]); };
  console.assert = function (condition) { if (!condition) send("error", ["Assertion failed" + (arguments.length > 1 ? ": " + Array.prototype.slice.call(arguments, 1).map(function (item) { return formatValue(item); }).join(" ") : "")]); };
  console.count = function (label) { label = label === undefined ? "default" : String(label); counters[label] = (counters[label] || 0) + 1; send("log", [label + ": " + counters[label]]); };
  console.time = function (label) { timers[label === undefined ? "default" : String(label)] = performance.now(); };
  console.timeEnd = function (label) { label = label === undefined ? "default" : String(label); if (label in timers) { send("log", [label + ": " + (performance.now() - timers[label]).toFixed(3) + " ms"]); delete timers[label]; } };
  console.clear = function () { send("info", ["Console was cleared"]); };
  window.addEventListener("error", function (event) { send("error", [formatValue(event.error || event.message)]); });
  window.addEventListener("unhandledrejection", function (event) { send("error", ["Uncaught (in promise) " + formatValue(event.reason)]); });
  window.__playgroundResult = function (value) { if (value !== undefined) send("result", [formatValue(value, 1)]); };
  window.__playgroundDone = function () { parent.postMessage({ source: "js-playground", runId: RUN, type: "done", durationMs: performance.now() - started }, "*"); };
})();
`;
}

const IMPORT_PATTERN = /^[ \t]*import\s+(?:[\w*{}\s,$]+\s+from\s+)?["'][^"']+["'];?[ \t]*$/gm;

const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor as new (...args: string[]) => unknown;

/** Compiles code without running it, to check whether it is valid. */
function compiles(body: string): boolean {
  try {
    new AsyncFunction(body);
    return true;
  } catch {
    return false;
  }
}

/** Turns the last statement into a returned expression when that is still valid code. */
export function withImplicitReturn(code: string): string {
  const lines = code.replace(/\s+$/, "").split("\n");
  for (let index = lines.length - 1; index >= 0; index--) {
    const line = lines[index]!.trim();
    if (!line || line.startsWith("//")) continue;
    const expression = line.replace(/;$/, "");
    if (/^(const|let|var|function|class|if|for|while|do|switch|try|return|throw|async\s+function)\b/.test(expression) || expression.startsWith("console.")) break;
    const candidate = [...lines.slice(0, index), lines[index]!.replace(line, `return (${expression});`), ...lines.slice(index + 1)].join("\n");
    if (compiles(candidate)) return candidate;
    break;
  }
  return code;
}

export interface PreparedCode {
  imports: string;
  body: string;
  module: boolean;
  syntaxError: string | null;
}

/** Splits static imports from the body and checks the body for syntax errors. */
export function prepareCode(code: string, implicitReturn = true): PreparedCode {
  const imports = code.match(IMPORT_PATTERN) ?? [];
  const rest = code.replace(IMPORT_PATTERN, "");
  let syntaxError: string | null = null;
  try {
    new AsyncFunction(rest);
  } catch (error) {
    syntaxError = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
  }
  return {
    imports: imports.map((line) => line.trim()).join("\n"),
    body: implicitReturn && !syntaxError ? withImplicitReturn(rest) : rest,
    module: imports.length > 0,
    syntaxError,
  };
}

export function buildSandboxDocument(prepared: PreparedCode, runId: string, html = ""): string {
  const script = `${prepared.imports}\n(async () => {\n${prepared.body}\n})().then(window.__playgroundResult, (error) => { console.error(error); }).finally(() => setTimeout(window.__playgroundDone, 0));`;
  const escape = (text: string): string => text.replace(/<\/script/gi, "<\\/script");
  // A CSP inside the sandbox keeps user code to HTTPS requests and a few module CDNs.
  return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' https://esm.sh https://cdn.jsdelivr.net https://unpkg.com; style-src 'unsafe-inline'; img-src data: blob: https:; font-src data:; connect-src https:; worker-src blob:"><style>body{font:14px system-ui,sans-serif;margin:12px;color:#1a1a1a;background:#fff}</style></head><body>${html}<script>${escape(prelude(runId))}</script><script type="${prepared.module ? "module" : "text/javascript"}">${escape(script)}</script></body></html>`;
}

export const EXAMPLES: { id: string; label: string; code: string }[] = [
  {
    id: "basics",
    label: "Basics",
    code: `// The last expression is shown as the result, like a REPL.
const users = [
  { name: "Ada", role: "admin", age: 36 },
  { name: "Linus", role: "dev", age: 28 },
  { name: "Grace", role: "dev", age: 45 },
];

console.table(users);
console.log("Developers:", users.filter((user) => user.role === "dev").map((user) => user.name));

users.reduce((sum, user) => sum + user.age, 0) / users.length`,
  },
  {
    id: "async",
    label: "Async / await",
    code: `// Top-level await works.
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

console.time("wait");
await wait(300);
console.timeEnd("wait");

const results = await Promise.allSettled([
  Promise.resolve("ok"),
  Promise.reject(new Error("failed")),
]);
results`,
  },
  {
    id: "fetch",
    label: "Fetch JSON",
    code: `// Network requests are allowed over HTTPS (the site must allow CORS).
const response = await fetch("https://api.github.com/repos/rytsh/bir");
const repo = await response.json();
({ name: repo.full_name, stars: repo.stargazers_count, language: repo.language })`,
  },
  {
    id: "esm",
    label: "Import from npm",
    code: `// Static imports from esm.sh, jsDelivr, or unpkg are supported.
import { format, addDays } from "https://esm.sh/date-fns@4";

const today = new Date();
console.log("Today:", format(today, "yyyy-MM-dd"));
console.log("In 30 days:", format(addDays(today, 30), "EEEE, d MMMM"));`,
  },
  {
    id: "dom",
    label: "DOM preview",
    code: `// The preview pane is a real page. Build UI with plain DOM APIs.
document.body.innerHTML = "";
const button = document.createElement("button");
let clicks = 0;
button.textContent = "Click me";
button.style.cssText = "font-size:16px;padding:8px 16px;cursor:pointer";
button.onclick = () => {
  clicks++;
  button.textContent = \`Clicked \${clicks} time\${clicks === 1 ? "" : "s"}\`;
  console.log("click", clicks);
};
document.body.append(button);`,
  },
];
