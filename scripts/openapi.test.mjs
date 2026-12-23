import assert from "node:assert/strict";
import test from "node:test";
import { buildRequest, exampleFromSchema, parseOpenApi, resolveRef, schemaType } from "../src/lib/openapi.ts";

const V3 = `
openapi: 3.1.0
info: { title: Shop, version: 1.0.0 }
servers: [{ url: "/{v}", variables: { v: { default: v1 } } }]
security: [{ key: [] }]
paths:
  /pets/{id}:
    parameters: [{ name: id, in: path, required: true, schema: { type: integer, minimum: 7 } }]
    put:
      tags: [pets]
      parameters:
        - { name: dry, in: query, required: true, schema: { type: boolean } }
        - { name: skip, in: query, schema: { type: string } }
      requestBody: { required: true, content: { application/json: { schema: { $ref: "#/components/schemas/Pet" } } } }
      responses: { "200": { description: ok, content: { application/json: { schema: { type: array, items: { $ref: "#/components/schemas/Pet" } } } } } }
    get: { security: [], responses: {} }
components:
  securitySchemes: { key: { type: apiKey, in: header, name: X-Key } }
  schemas:
    Base: { type: object, required: [id], properties: { id: { type: integer, readOnly: true } } }
    Pet:
      allOf:
        - $ref: "#/components/schemas/Base"
        - { type: object, properties: { name: { type: string }, born: { type: string, format: date }, parent: { $ref: "#/components/schemas/Pet" } } }
`;

test("OpenAPI 3 operations and requests", () => {
  const document = parseOpenApi(V3, "https://api.example.com/docs/openapi.yaml");
  assert.deepEqual(document.servers, ["https://api.example.com/v1"]);
  const put = document.operations.find((item) => item.method === "PUT");
  const request = buildRequest(document, put);
  assert.equal(request.url, "https://api.example.com/v1/pets/7?dry=true");
  assert.deepEqual(JSON.parse(request.bodyText), { name: "string", born: "2026-01-31" });
  assert.ok(request.headers.some(({ key }) => key === "X-Key"));
  assert.ok(!buildRequest(document, document.operations.find((item) => item.method === "GET")).headers.length);
  assert.equal(schemaType(document.raw, put.responses[0].bodies[0].schema), "Pet[]");
  assert.deepEqual(exampleFromSchema(document.raw, { $ref: "#/components/schemas/Pet" }, false), { id: 0, name: "string", born: "2026-01-31" });
});

test("Swagger 2 bodies, forms, and servers", () => {
  const document = parseOpenApi(JSON.stringify({ swagger: "2.0", info: {}, host: "a.io", basePath: "/x/", schemes: ["https"], securityDefinitions: { b: { type: "basic" } }, paths: {
    "/f": { post: { security: [{ b: [] }], parameters: [{ in: "formData", name: "file", type: "file", required: true }, { in: "formData", name: "n", type: "integer" }], responses: {} } },
    "/j": { post: { parameters: [{ in: "body", name: "b", schema: { $ref: "#/definitions/T" } }], responses: { 200: { description: "", schema: { $ref: "#/definitions/T" } } } } },
  }, definitions: { T: { type: "object", properties: { a: { type: "string", enum: ["z"] } } } } }));
  const [form, json] = document.operations.map((operation) => buildRequest(document, operation));
  assert.equal(form.url, "https://a.io/x/f");
  assert.equal(form.bodyKind, "form-data");
  assert.equal(form.bodyText, "file=\nn=0");
  assert.deepEqual(JSON.parse(json.bodyText), { a: "z" });
});

test("broken and circular references are safe", () => {
  const root = { a: { $ref: "#/b" }, b: { $ref: "#/a" } };
  assert.ok(resolveRef(root, root.a));
  assert.deepEqual(resolveRef(root, { $ref: "#/missing" }), { $ref: "#/missing" });
  assert.throws(() => parseOpenApi("hello: 1"), /openapi/);
  assert.throws(() => parseOpenApi("{"), /parsed/);
});
