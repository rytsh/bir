export type PatchFormat = "patch" | "merge";

export interface PatchOperation {
  op: string;
  path: string;
  from?: string;
  value?: unknown;
}

type JsonObject = Record<string, unknown>;

const isObject = (value: unknown): value is JsonObject => value !== null && typeof value === "object" && !Array.isArray(value);
const escapeToken = (token: string): string => token.replaceAll("~", "~0").replaceAll("/", "~1");

// Plain assignment to "__proto__" would change the prototype instead of adding a key.
const setKey = (target: JsonObject, key: string, value: unknown): void => {
  Object.defineProperty(target, key, { value, writable: true, enumerable: true, configurable: true });
};

export const parsePointer = (pointer: string): string[] => {
  if (pointer === "") return [];
  if (!pointer.startsWith("/")) throw new Error(`Path "${pointer}" must be empty or start with /`);
  if (/~(?![01])/.test(pointer)) throw new Error(`Path "${pointer}" has an invalid ~ escape`);
  return pointer.slice(1).split("/").map((token) => token.replaceAll("~1", "/").replaceAll("~0", "~"));
};

export const jsonEqual = (a: unknown, b: unknown): boolean => {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((item, index) => jsonEqual(item, b[index]));
  if (!isObject(a) || !isObject(b)) return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((key) => Object.hasOwn(b, key) && jsonEqual(a[key], b[key]));
};

const arrayIndex = (token: string, max: number, path: string): number => {
  if (!/^(0|[1-9]\d*)$/.test(token) || Number(token) > max) throw new Error(`"${path}" is not a position in the array`);
  return Number(token);
};

const getValue = (root: unknown, path: string): unknown => {
  let current = root;
  for (const token of parsePointer(path)) {
    if (Array.isArray(current)) current = current[arrayIndex(token, current.length - 1, path)];
    else if (isObject(current) && Object.hasOwn(current, token)) current = current[token];
    else throw new Error(`"${path}" does not exist`);
  }
  return current;
};

const parentOf = (root: unknown, path: string): { parent: unknown; key: string } => {
  const tokens = parsePointer(path);
  const key = tokens.pop() ?? "";
  return { parent: getValue(root, tokens.map((token) => `/${escapeToken(token)}`).join("")), key };
};

const addValue = (root: unknown, path: string, value: unknown): unknown => {
  if (path === "") return value;
  const { parent, key } = parentOf(root, path);
  if (Array.isArray(parent)) parent.splice(key === "-" ? parent.length : arrayIndex(key, parent.length, path), 0, value);
  else if (isObject(parent)) setKey(parent, key, value);
  else throw new Error(`The parent of "${path}" is not an object or array`);
  return root;
};

const removeValue = (root: unknown, path: string): unknown => {
  getValue(root, path);
  if (path === "") return null;
  const { parent, key } = parentOf(root, path);
  if (Array.isArray(parent)) parent.splice(Number(key), 1);
  else delete (parent as JsonObject)[key];
  return root;
};

export const applyPatch = (document: unknown, patch: unknown): unknown => {
  if (!Array.isArray(patch)) throw new Error("A JSON Patch must be an array of operations");
  let root = structuredClone(document);
  patch.forEach((operation: PatchOperation, index) => {
    try {
      if (!isObject(operation) || typeof operation.path !== "string") throw new Error('needs a "path"');
      const { op, path, from } = operation;
      if (["add", "replace", "test"].includes(op) && !Object.hasOwn(operation, "value")) throw new Error(`"${op}" needs a "value"`);
      if (["move", "copy"].includes(op) && typeof from !== "string") throw new Error(`"${op}" needs a "from"`);
      if (op === "add") root = addValue(root, path, structuredClone(operation.value));
      else if (op === "remove") root = removeValue(root, path);
      else if (op === "replace") root = path === "" ? structuredClone(operation.value) : addValue(removeValue(root, path), path, structuredClone(operation.value));
      else if (op === "copy") root = addValue(root, path, structuredClone(getValue(root, from as string)));
      else if (op === "move") {
        if (path.startsWith(`${from}/`)) throw new Error("cannot move a value into itself");
        const value = getValue(root, from as string);
        if (path !== from) root = addValue(removeValue(root, from as string), path, value);
      } else if (op === "test") {
        if (!jsonEqual(getValue(root, path), operation.value)) throw new Error(`test failed at "${path}"`);
      } else throw new Error(`unknown operation "${op}"`);
    } catch (issue) {
      throw new Error(`Operation ${index + 1}: ${issue instanceof Error ? issue.message : issue}`);
    }
  });
  return root;
};

export const createPatch = (before: unknown, after: unknown, path = ""): PatchOperation[] => {
  if (jsonEqual(before, after)) return [];
  if (isObject(before) && isObject(after)) {
    return [
      ...Object.keys(before).filter((key) => !Object.hasOwn(after, key)).map((key) => ({ op: "remove", path: `${path}/${escapeToken(key)}` })),
      ...Object.keys(after).flatMap((key): PatchOperation[] => {
        const child = `${path}/${escapeToken(key)}`;
        return Object.hasOwn(before, key) ? createPatch(before[key], after[key], child) : [{ op: "add", path: child, value: after[key] }];
      }),
    ];
  }
  if (Array.isArray(before) && Array.isArray(after)) {
    let start = 0;
    while (start < Math.min(before.length, after.length) && jsonEqual(before[start], after[start])) start++;
    let end = 0;
    while (end < Math.min(before.length, after.length) - start && jsonEqual(before[before.length - 1 - end], after[after.length - 1 - end])) end++;
    const removed = before.length - start - end;
    const added = after.length - start - end;
    const shared = Math.min(removed, added);
    return [
      ...Array.from({ length: shared }, (_, index) => createPatch(before[start + index], after[start + index], `${path}/${start + index}`)).flat(),
      ...Array.from({ length: removed - shared }, () => ({ op: "remove", path: `${path}/${start + shared}` })),
      ...Array.from({ length: added - shared }, (_, index) => ({ op: "add", path: `${path}/${start + shared + index}`, value: after[start + shared + index] })),
    ];
  }
  return [{ op: "replace", path, value: after }];
};

export const applyMergePatch = (target: unknown, patch: unknown): unknown => {
  if (!isObject(patch)) return structuredClone(patch);
  const result: JsonObject = isObject(target) ? structuredClone(target) : {};
  for (const [key, value] of Object.entries(patch)) {
    if (value === null) delete result[key];
    else setKey(result, key, applyMergePatch(Object.hasOwn(result, key) ? result[key] : undefined, value));
  }
  return result;
};

const containsNull = (value: unknown): boolean =>
  value === null || (isObject(value) && Object.values(value).some(containsNull));

export const createMergePatch = (before: unknown, after: unknown): unknown => {
  if (!isObject(before) || !isObject(after)) {
    if (isObject(after) && containsNull(after)) throw new Error("Merge Patch cannot set a value to null. Use JSON Patch instead");
    return after;
  }
  const patch: JsonObject = {};
  for (const key of Object.keys(before)) if (!Object.hasOwn(after, key)) setKey(patch, key, null);
  for (const [key, value] of Object.entries(after)) {
    if (Object.hasOwn(before, key) && jsonEqual(before[key], value)) continue;
    if (value === null) throw new Error(`Merge Patch cannot set "${key}" to null. Use JSON Patch instead`);
    setKey(patch, key, createMergePatch(Object.hasOwn(before, key) ? before[key] : undefined, value));
  }
  return patch;
};

export const parseJsonLines = (text: string): unknown[] =>
  text.split(/\r?\n/).flatMap((line, index) => {
    if (!line.trim()) return [];
    try {
      return [JSON.parse(line) as unknown];
    } catch (issue) {
      throw new Error(`Line ${index + 1}: ${issue instanceof Error ? issue.message : "invalid JSON"}`);
    }
  });

export const stringifyJsonLines = (value: unknown): string =>
  (Array.isArray(value) ? value : [value]).map((item) => JSON.stringify(item)).join("\n");
