import * as YAML from "yaml";

export type Dict = Record<string, unknown>;

export interface Parameter {
  name: string;
  in: "query" | "header" | "path" | "cookie";
  required: boolean;
  deprecated: boolean;
  description: string;
  schema: unknown;
  example?: unknown;
}

export interface MediaBody {
  type: string;
  schema: unknown;
  example?: unknown;
}

export interface ApiResponse {
  status: string;
  description: string;
  bodies: MediaBody[];
}

export interface Operation {
  id: string;
  method: string;
  path: string;
  summary: string;
  description: string;
  tag: string;
  deprecated: boolean;
  parameters: Parameter[];
  requestBodies: MediaBody[];
  bodyRequired: boolean;
  responses: ApiResponse[];
  servers: string[];
  /** Alternatives; each one lists the schemes that are needed together. */
  security: string[][];
}

export interface SecurityScheme {
  name: string;
  type: string;
  description: string;
  detail: string;
  in?: string;
  parameter?: string;
  scheme?: string;
}

export interface ApiDocument {
  raw: Dict;
  title: string;
  version: string;
  specVersion: string;
  description: string;
  servers: string[];
  operations: Operation[];
  schemas: [string, unknown][];
  security: SecurityScheme[];
}

export interface HttpRequest {
  method: string;
  url: string;
  headers: { key: string; value: string }[];
  bodyKind: "none" | "json" | "text" | "form-urlencoded" | "form-data";
  bodyText: string;
}

/** sessionStorage key used to hand a request to the HTTP Client. */
export const HTTP_CLIENT_REQUEST_KEY = "http-client-request";

const METHODS = ["get", "post", "put", "patch", "delete", "head", "options", "trace", "query"];

export const isDict = (value: unknown): value is Dict => typeof value === "object" && value !== null && !Array.isArray(value);
const text = (value: unknown): string => (typeof value === "string" ? value : value === undefined || value === null ? "" : String(value));
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const entries = (value: unknown): [string, unknown][] => (isDict(value) ? Object.entries(value) : []);

/** Follows local $ref pointers. External files stay as they are. */
export function resolveRef(root: Dict, value: unknown): unknown {
  let current = value;
  const seen = new Set<string>();
  while (isDict(current) && typeof current.$ref === "string") {
    const reference = current.$ref;
    if (!reference.startsWith("#") || seen.has(reference)) return current;
    seen.add(reference);
    let target: unknown = root;
    for (const part of reference.slice(1).split("/").filter(Boolean)) {
      let key = part;
      try {
        key = decodeURIComponent(part);
      } catch {
        // Keep a literal percent sign
      }
      key = key.replaceAll("~1", "/").replaceAll("~0", "~");
      target = (isDict(target) || Array.isArray(target)) && Object.hasOwn(target, key) ? (target as Dict)[key] : undefined;
    }
    if (target === undefined) return current;
    const { $ref: _, ...siblings } = current;
    current = Object.keys(siblings).length && isDict(target) ? { ...target, ...siblings } : target;
  }
  return current;
}

export function refName(value: unknown): string {
  if (!isDict(value) || typeof value.$ref !== "string") return "";
  const name = value.$ref.split("/").pop()!;
  try {
    return decodeURIComponent(name);
  } catch {
    return name;
  }
}

function resolved(root: Dict, value: unknown): Dict {
  const result = resolveRef(root, value);
  return isDict(result) ? result : {};
}

function firstExample(root: Dict, holder: Dict): unknown {
  if (holder.example !== undefined) return holder.example;
  const [first] = isDict(holder.examples) ? Object.values(holder.examples) : list(holder.examples);
  const example = resolveRef(root, first);
  return isDict(example) && "value" in example ? example.value : example;
}

const mediaBodies = (root: Dict, content: unknown): MediaBody[] =>
  entries(content).map(([type, media]) => {
    const item = resolved(root, media);
    return { type, schema: item.schema, example: firstExample(root, item) };
  });

function serverUrls(value: unknown): string[] {
  return list(value).filter(isDict).map((server) =>
    text(server.url).replace(/\{([^}]+)\}/g, (match, name: string) => {
      const variable = isDict(server.variables) ? server.variables[name] : undefined;
      return isDict(variable) && variable.default !== undefined ? text(variable.default) : match;
    }),
  );
}

function describeScheme(name: string, scheme: Dict): SecurityScheme {
  const type = text(scheme.type);
  const base = { name, type, description: text(scheme.description) };
  if (type === "apiKey") return { ...base, in: text(scheme.in), parameter: text(scheme.name), detail: `${text(scheme.name)} in ${text(scheme.in)}` };
  if (type === "http" || type === "basic") {
    const kind = type === "basic" ? "basic" : text(scheme.scheme).toLowerCase();
    return { ...base, scheme: kind, detail: `${kind}${scheme.bearerFormat ? ` (${text(scheme.bearerFormat)})` : ""}` };
  }
  if (type === "oauth2") return { ...base, scheme: "bearer", detail: isDict(scheme.flows) ? Object.keys(scheme.flows).join(", ") : text(scheme.flow) };
  if (type === "openIdConnect") return { ...base, scheme: "bearer", detail: text(scheme.openIdConnectUrl) };
  return { ...base, detail: "" };
}

export function parseOpenApi(source: string, sourceUrl?: string): ApiDocument {
  let raw: unknown;
  try {
    raw = source.trimStart().startsWith("{") ? JSON.parse(source) : YAML.parse(source, { maxAliasCount: 1000 });
  } catch (error) {
    throw new Error(`The document could not be parsed: ${error instanceof Error ? error.message : "invalid syntax"}`);
  }
  if (!isDict(raw)) throw new Error("This is not an OpenAPI document.");
  const root = raw;
  const isSwagger = text(root.swagger).startsWith("2");
  if (!isSwagger && !text(root.openapi).startsWith("3")) throw new Error("The document needs an openapi: 3.x or swagger: \"2.0\" field.");

  const base = sourceUrl && URL.canParse(sourceUrl) ? new URL(sourceUrl) : undefined;
  const absolute = (url: string): string => (base && URL.canParse(url, base) ? new URL(url, base).href : url).replace(/\/$/, "");
  let servers: string[];
  if (isSwagger) {
    const host = text(root.host) || base?.host || "";
    const schemes = list(root.schemes).map(text);
    servers = host ? (schemes.length ? schemes : [base?.protocol.replace(":", "") ?? "https"]).map((scheme) => `${scheme}://${host}${text(root.basePath)}`.replace(/\/$/, "")) : [text(root.basePath).replace(/\/$/, "")];
  } else {
    const urls = serverUrls(root.servers);
    servers = (urls.length ? urls : ["/"]).map(absolute);
  }

  const securityNames = (value: unknown): string[][] => list(value).filter(isDict).map((item) => Object.keys(item));
  const operations: Operation[] = [];

  const swaggerSchema = (parameter: Dict): Dict => {
    const { name: _name, in: _in, required: _required, description: _description, collectionFormat: _format, ...schema } = parameter;
    return schema.type === "file" ? { type: "string", format: "binary" } : schema;
  };

  for (const [path, pathValue] of entries(root.paths)) {
    const item = resolved(root, pathValue);
    for (const method of METHODS) {
      if (!isDict(item[method])) continue;
      const operation = item[method];
      const merged = new Map<string, Dict>();
      for (const parameter of [...list(item.parameters), ...list(operation.parameters)].map((value) => resolved(root, value))) {
        merged.set(`${text(parameter.in)}:${text(parameter.name)}`, parameter);
      }
      const all = [...merged.values()];
      const parameters = all.filter((parameter) => ["query", "header", "path", "cookie"].includes(text(parameter.in))).map((parameter): Parameter => {
        const media = parameter.content ? mediaBodies(root, parameter.content)[0] : undefined;
        return {
          name: text(parameter.name),
          in: parameter.in as Parameter["in"],
          required: parameter.required === true || parameter.in === "path",
          deprecated: parameter.deprecated === true,
          description: text(parameter.description),
          schema: isSwagger ? swaggerSchema(parameter) : (parameter.schema ?? media?.schema),
          example: firstExample(root, parameter) ?? media?.example,
        };
      });

      let requestBodies: MediaBody[] = [];
      let bodyRequired = false;
      if (isSwagger) {
        const consumes = list(operation.consumes ?? root.consumes).map(text);
        const body = all.find((parameter) => parameter.in === "body");
        const form = all.filter((parameter) => parameter.in === "formData");
        if (body) {
          requestBodies = (consumes.length ? consumes : ["application/json"]).map((type) => ({ type, schema: body.schema }));
          bodyRequired = body.required === true;
        } else if (form.length) {
          const type = consumes.find((value) => value.includes("form")) ?? (form.some((field) => field.type === "file") ? "multipart/form-data" : "application/x-www-form-urlencoded");
          requestBodies = [{ type, schema: {
            type: "object",
            properties: Object.fromEntries(form.map((field) => [text(field.name), { ...swaggerSchema(field), description: field.description }])),
            required: form.filter((field) => field.required).map((field) => text(field.name)),
          } }];
          bodyRequired = form.some((field) => field.required === true);
        }
      } else if (operation.requestBody) {
        const body = resolved(root, operation.requestBody);
        requestBodies = mediaBodies(root, body.content);
        bodyRequired = body.required === true;
      }

      const produces = list(operation.produces ?? root.produces).map(text);
      const responses = entries(operation.responses).map(([status, value]): ApiResponse => {
        const response = resolved(root, value);
        const bodies = isSwagger
          ? response.schema ? (produces.length ? produces : ["application/json"]).map((type) => ({ type, schema: response.schema, example: isDict(response.examples) ? response.examples[type] : undefined })) : []
          : mediaBodies(root, response.content);
        return { status, description: text(response.description), bodies };
      });

      const ownServers = serverUrls(operation.servers ?? item.servers).map(absolute);
      operations.push({
        id: `${method} ${path}`,
        method: method.toUpperCase(),
        path,
        summary: text(operation.summary),
        description: text(operation.description ?? item.description),
        tag: text(list(operation.tags)[0]) || "Other",
        deprecated: operation.deprecated === true,
        parameters,
        requestBodies,
        bodyRequired,
        responses,
        servers: ownServers.length ? ownServers : servers,
        security: securityNames(operation.security ?? root.security),
      });
    }
  }

  const components = isDict(root.components) ? root.components : {};
  const info = isDict(root.info) ? root.info : {};
  return {
    raw: root,
    title: text(info.title) || "Untitled API",
    version: text(info.version),
    specVersion: isSwagger ? `Swagger ${text(root.swagger)}` : `OpenAPI ${text(root.openapi)}`,
    description: text(info.description),
    servers,
    operations,
    schemas: entries(isSwagger ? root.definitions : components.schemas),
    security: entries(isSwagger ? root.securityDefinitions : components.securitySchemes).map(([name, value]) => describeScheme(name, resolved(root, value))),
  };
}

/** Combines allOf parts so an object can be shown as one list of properties. */
export function flattenSchema(root: Dict, value: unknown, depth: number = 0): Dict {
  const schema = resolved(root, value);
  if (!Array.isArray(schema.allOf) || depth > 12) return schema;
  const { allOf, ...rest } = schema;
  let result: Dict = {};
  for (const part of [...(allOf as unknown[]), rest]) {
    const flat = part === rest ? rest : flattenSchema(root, part, depth + 1);
    result = {
      ...result,
      ...flat,
      ...(result.properties || flat.properties ? { properties: { ...(result.properties as Dict), ...(flat.properties as Dict) } } : {}),
      ...(result.required || flat.required ? { required: [...new Set([...list(result.required), ...list(flat.required)])] } : {}),
    };
  }
  return result;
}

export function schemaType(root: Dict, value: unknown): string {
  if (value === true || value === undefined) return "any";
  const reference = refName(value);
  const schema = flattenSchema(root, value);
  if (reference && (schema.properties || schema.oneOf || schema.anyOf || schema.enum)) return reference;
  const variants = list(schema.oneOf ?? schema.anyOf);
  if (variants.length) return variants.map((variant) => (refName(variant) || schemaType(root, variant))).join(" | ");
  const types = (Array.isArray(schema.type) ? schema.type : [schema.type]).filter(Boolean).map(text);
  let type = types.join(" | ") || (schema.properties || schema.additionalProperties ? "object" : schema.items ? "array" : "any");
  if (type.includes("array")) type = type.replace("array", `${refName(schema.items) || (schema.items ? schemaType(root, schema.items) : "any")}[]`);
  if (schema.format) type += ` (${text(schema.format)})`;
  return schema.nullable === true ? `${type} | null` : type;
}

export function schemaLimits(schema: Dict): string {
  const labels: [string, string][] = [["minimum", "≥ "], ["exclusiveMinimum", "> "], ["maximum", "≤ "], ["exclusiveMaximum", "< "], ["minLength", "min length "], ["maxLength", "max length "], ["minItems", "min items "], ["maxItems", "max items "], ["pattern", "pattern "], ["multipleOf", "multiple of "]];
  const parts = labels.filter(([key]) => schema[key] !== undefined && typeof schema[key] !== "boolean").map(([key, label]) => label + text(schema[key]));
  if (schema.default !== undefined) parts.push(`default ${JSON.stringify(schema.default)}`);
  if (schema.uniqueItems === true) parts.push("unique items");
  if (schema.readOnly === true) parts.push("read only");
  if (schema.writeOnly === true) parts.push("write only");
  return parts.join(", ");
}

const FORMAT_EXAMPLES: Record<string, string> = {
  date: "2026-01-31", "date-time": "2026-01-31T12:00:00Z", time: "12:00:00Z", email: "user@example.com", uuid: "3fa85f64-5717-4562-b3fc-2c963f66afa6",
  uri: "https://example.com", url: "https://example.com", hostname: "example.com", ipv4: "192.0.2.1", ipv6: "2001:db8::1", byte: "c3RyaW5n", binary: "", password: "password",
};

/** Builds an example value. `forRequest` leaves out read-only properties. */
export function exampleFromSchema(root: Dict, value: unknown, forRequest: boolean = true, stack: string[] = []): unknown {
  const reference = refName(value);
  if ((reference && stack.includes(reference)) || stack.length > 12) return undefined;
  const next = [...stack, reference || "·"];
  const schema = flattenSchema(root, value);
  for (const candidate of [schema.example, list(schema.examples)[0], schema.default, schema.const, list(schema.enum)[0]]) if (candidate !== undefined) return candidate;
  const [variant] = list(schema.oneOf ?? schema.anyOf);
  if (variant !== undefined && !schema.properties) return exampleFromSchema(root, variant, forRequest, next);
  const type = list(schema.type).find((item) => item !== "null") ?? schema.type ?? (schema.properties || schema.additionalProperties ? "object" : schema.items ? "array" : undefined);
  switch (type) {
    case "object": {
      const result: Dict = {};
      for (const [name, property] of entries(schema.properties)) {
        const flat = resolved(root, property);
        if (forRequest ? flat.readOnly : flat.writeOnly) continue;
        const example = exampleFromSchema(root, property, forRequest, next);
        if (example !== undefined) result[name] = example;
      }
      if (!Object.keys(result).length && isDict(schema.additionalProperties)) {
        const example = exampleFromSchema(root, schema.additionalProperties, forRequest, next);
        if (example !== undefined) result.key = example;
      }
      return result;
    }
    case "array": {
      const item = exampleFromSchema(root, schema.items, forRequest, next);
      return item === undefined ? [] : [item];
    }
    case "integer":
    case "number":
      return typeof schema.minimum === "number" ? schema.minimum : 0;
    case "boolean":
      return true;
    case "string":
      return FORMAT_EXAMPLES[text(schema.format)] ?? "string";
    default:
      return undefined;
  }
}

const asText = (value: unknown): string => (value === undefined || value === null ? "" : typeof value === "object" ? JSON.stringify(value) : String(value));

/** Fills in the required parameters and an example body for the HTTP Client. */
export function buildRequest(document: ApiDocument, operation: Operation, server: string = operation.servers[0] ?? ""): HttpRequest {
  const root = document.raw;
  const headers: HttpRequest["headers"] = [];
  const query = new URLSearchParams();
  let path = operation.path;
  for (const parameter of operation.parameters) {
    const value = parameter.example ?? exampleFromSchema(root, parameter.schema);
    if (parameter.in === "path") path = path.replaceAll(`{${parameter.name}}`, encodeURIComponent(asText(value) || parameter.name));
    else if (!parameter.required) continue;
    else if (parameter.in === "query") (Array.isArray(value) ? value : [value]).forEach((item) => query.append(parameter.name, asText(item)));
    else if (parameter.in === "header") headers.push({ key: parameter.name, value: asText(value) });
  }
  for (const name of operation.security[0] ?? []) {
    const scheme = document.security.find((item) => item.name === name);
    if (!scheme) continue;
    if (scheme.type === "apiKey" && scheme.in === "query") query.append(scheme.parameter ?? "", "YOUR_API_KEY");
    else if (scheme.type === "apiKey" && scheme.in === "header") headers.push({ key: scheme.parameter ?? "", value: "YOUR_API_KEY" });
    else if (scheme.scheme === "basic") headers.push({ key: "Authorization", value: "Basic BASE64_USER_PASSWORD" });
    else if (scheme.scheme === "bearer") headers.push({ key: "Authorization", value: "Bearer YOUR_TOKEN" });
  }
  const accept = operation.responses.find((response) => response.status.startsWith("2"))?.bodies[0]?.type;
  if (accept) headers.push({ key: "Accept", value: accept });

  const body = operation.requestBodies.find((item) => /json/.test(item.type)) ?? operation.requestBodies[0];
  let bodyKind: HttpRequest["bodyKind"] = "none";
  let bodyText = "";
  if (body) {
    const example = body.example ?? exampleFromSchema(root, body.schema);
    if (/json/.test(body.type)) {
      bodyKind = "json";
      bodyText = typeof example === "string" && body.example !== undefined ? example : JSON.stringify(example ?? {}, null, 2);
    } else if (/form/.test(body.type)) {
      bodyKind = body.type.includes("urlencoded") ? "form-urlencoded" : "form-data";
      bodyText = isDict(example) ? Object.entries(example).map(([key, value]) => `${key}=${asText(value)}`).join("\n") : "";
    } else {
      bodyKind = "text";
      bodyText = asText(example);
    }
    if (bodyKind === "json" || bodyKind === "text") headers.push({ key: "Content-Type", value: body.type });
  }
  const search = query.toString();
  return { method: operation.method, url: `${server}${path}${search ? `?${search}` : ""}`, headers, bodyKind, bodyText };
}
