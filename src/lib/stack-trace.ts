import { AnyMap, originalPositionFor, sourceContentFor, type TraceMap } from "@jridgewell/trace-mapping";

export interface StackFrame {
  raw: string;
  fn: string;
  file: string;
  line: number;
  column: number;
}

export interface StackLine {
  raw: string;
  frame: StackFrame | null;
}

export interface LoadedMap {
  name: string;
  file: string;
  trace: TraceMap;
}

export interface SnippetLine {
  number: number;
  text: string;
  current: boolean;
}

export interface ResolvedFrame {
  source: string;
  line: number;
  column: number;
  name: string;
  snippet: SnippetLine[];
}

const LOCATION = /^(.*?):(\d+):(\d+)$/;

export const parseStackLine = (raw: string): StackLine => {
  const text = raw.trim();
  const chrome = /^at\s+(?:(.*?)\s+\()?(.+?:\d+:\d+)\)?$/.exec(text);
  const firefox = chrome ? null : /^([^@]*)@(.+:\d+:\d+)$/.exec(text);
  const match = chrome ?? firefox;
  // Chrome puts the outer eval position first, the useful one is the last.
  const location = match ? LOCATION.exec(match[2].replace(/^async\s+/, "").replace(/^.*\s\((?=\S+:\d+:\d+$)/, "")) : LOCATION.exec(text);
  if (!location || (!match && !/^\S+\.\w+(\?\S*)?$/.test(location[1]))) return { raw, frame: null };
  return {
    raw,
    frame: { raw, fn: match?.[1]?.trim() ?? "", file: location[1], line: Number(location[2]), column: Number(location[3]) },
  };
};

export const parseStack = (text: string): StackLine[] => text.split(/\r?\n/).filter((line) => line.trim()).map(parseStackLine);

export const baseName = (path: string): string => path.replace(/[?#].*$/, "").split(/[\\/]/).pop() ?? "";

export const loadSourceMap = (name: string, text: string): LoadedMap => {
  let source = text.replace(/^\)\]\}'[^\n]*\n/, "");
  const inline = [...source.matchAll(/sourceMappingURL=data:application\/json[^,\s]*?(;base64)?,(\S+)/g)].at(-1);
  if (inline) {
    source = inline[1]
      ? new TextDecoder().decode(Uint8Array.from(atob(inline[2]), (char) => char.charCodeAt(0)))
      : decodeURIComponent(inline[2]);
  }
  let map: { version?: number; file?: string; mappings?: string; sections?: unknown[] };
  try {
    map = JSON.parse(source);
  } catch {
    throw new Error(`${name} is not a source map`);
  }
  if (map?.version !== 3 || (typeof map.mappings !== "string" && !Array.isArray(map.sections))) throw new Error(`${name} is not a version 3 source map`);
  return { name, file: inline ? baseName(name) : baseName(name).replace(/\.map$/, "") || baseName(map.file ?? ""), trace: new AnyMap(map as ConstructorParameters<typeof AnyMap>[0]) };
};

export const findMap = (frame: StackFrame, maps: LoadedMap[]): LoadedMap | null => {
  const file = baseName(frame.file);
  return maps.find((map) => map.file === file) ?? maps.find((map) => map.trace.file && baseName(map.trace.file) === file) ?? null;
};

export const resolveFrame = (frame: StackFrame, map: LoadedMap, context = 3): ResolvedFrame | null => {
  if (frame.line < 1 || frame.column < 1) return null;
  const position = originalPositionFor(map.trace, { line: frame.line, column: frame.column - 1 });
  if (position.source === null) return null;
  const content = sourceContentFor(map.trace, position.source);
  const lines = content?.split(/\r?\n/) ?? [];
  const start = Math.max(1, position.line - context);
  const snippet = content === null ? [] : lines.slice(start - 1, position.line + context).map((text, index) => ({
    number: start + index,
    text,
    current: start + index === position.line,
  }));
  return { source: position.source, line: position.line, column: position.column + 1, name: position.name ?? "", snippet };
};

export const formatResolved = (lines: StackLine[], maps: LoadedMap[]): string =>
  lines.map(({ raw, frame }) => {
    const map = frame && findMap(frame, maps);
    const resolved = frame && map ? resolveFrame(frame, map) : null;
    if (!frame || !resolved) return raw;
    const location = `${resolved.source}:${resolved.line}:${resolved.column}`;
    return `    at ${frame.fn ? `${frame.fn} (${location})` : location}`;
  }).join("\n");
