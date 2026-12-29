import assert from "node:assert/strict";
import test from "node:test";
import { getAllTools } from "../src/data/tools.ts";
import { findTargets, OPEN_TARGETS } from "../src/lib/open-with.ts";

const ids = (files, text = "") => findTargets({ files, text }).map((target) => target.toolId);
const file = (name, type = "") => new File(["x"], name, { type });

test("every target is a real tool", () => {
  const known = new Set(getAllTools().map((tool) => tool.id));
  for (const { toolId } of OPEN_TARGETS) assert.ok(known.has(toolId), toolId);
});

test("text goes to the matching tool first", () => {
  assert.equal(ids([], "curl https://example.com")[0], "curl-converter");
  assert.equal(ids([], "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.abc")[0], "jwt");
  assert.equal(ids([], "https://example.com/?a=1")[0], "url-inspector");
  assert.equal(ids([], "docker run -p 80:80 nginx")[0], "docker-compose");
  assert.equal(ids([], "Just a sentence.")[0], "text-stats");
  assert.deepEqual(ids([], "  "), []);
});

test("files are matched by name and type", () => {
  assert.equal(ids([file("session.HAR")])[0], "har-analyzer");
  assert.ok(ids([file("photo", "image/jpeg")]).includes("image-metadata"));
  assert.ok(!ids([file("a.png", "image/png"), file("b.zip")]).includes("image-diff"));
  assert.deepEqual(ids([file("unknown.xyz")]), ["hash-generator"]);
});
