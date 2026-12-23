import assert from "node:assert/strict";
import test from "node:test";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildGitignore, checkIgnore, parseIgnore, TEMPLATES } from "../src/lib/gitignore.ts";

/** Folders are created on disk, because git reads "a/" differently when it does not exist. */
function gitCheck(source, paths, folders) {
  const directory = mkdtempSync(join(tmpdir(), "gitignore-"));
  try {
    spawnSync("git", ["init", "-q", directory]);
    writeFileSync(join(directory, ".gitignore"), source);
    if (folders) for (const path of paths) mkdirSync(join(directory, path), { recursive: true });
    const input = paths.map((path) => path.replace(/\/$/, "")).join("\0") + "\0";
    const { stdout } = spawnSync("git", ["-c", "core.excludesFile=/dev/null", "check-ignore", "--no-index", "-v", "-n", "--stdin", "-z"], { cwd: directory, input });
    const fields = stdout.toString().split("\0");
    return paths.map((_, index) => ({ line: Number(fields[index * 4 + 1]) || undefined, pattern: fields[index * 4 + 2] }));
  } finally {
    rmSync(directory, { recursive: true });
  }
}

function compare(source, all) {
  const rules = parseIgnore(source);
  for (const folders of [false, true]) {
    const paths = all.filter((path) => path.endsWith("/") === folders);
    if (!paths.length) continue;
    gitCheck(source, paths, folders).forEach((expected, index) => {
      const actual = checkIgnore(rules, paths[index]);
      assert.equal(actual.ignored, Boolean(expected.line) && !expected.pattern.startsWith("!"), `${paths[index]} with ${JSON.stringify(source)}`);
      if (actual.ignored) assert.equal(actual.rule.line, expected.line, paths[index]);
    });
  }
}

test("matching agrees with git", () => {
  const paths = ["a", "a/", "a/b", "a/b/", "a/b/c", "x/a", "x/a/b", "x/y/a", "foo.log", "x/foo.log", "keep.log", "a/keep.log", "b1", "b9", "bz", "b-", "b]", "#x", "!x", "sp ", "sp", "A", "x/b", "a.b/c.d", "foo/x/y/bar", "foo/bar", "abc", "a^c", "é", "a+b", "(x)"];
  for (const source of ["a", "a/", "/a", "a/b", "/a/b/", "**/a", "a/**", "x/**/a", "**/b", "*.log\n!keep.log", "a/\n!a/keep.log", "a/*\n!a/keep.log", "b[0-9]", "b[!0-9]", "b[^a-z]", "b[]-]", "b[[:digit:]]", "\\#x", "\\!x", "sp\\ ", "sp ", "?", "*", "*\n!*/\n!*.log", "foo/**/bar", "a**", "[", "a?c", "a\\", "# c\n\n!a", "a+b", "(x)", "a/**/", "**", "/*\n!/a", "*/a", "x/*/a"]) compare(source, paths);
});

test("every template agrees with git", () => {
  const paths = ["node_modules/a.js", ".yarn/patches/x", ".yarn/cache/x", ".env", ".env.local", ".env.example", "Debug/a", "bin/x", ".vscode/settings.json", ".vscode/x.json", "gradle/wrapper/gradle-wrapper.jar", "lib/x.jar", "src/main.go", "a.tfstate", "m/.terraform/x", ".a.swp", "#a#", ".#a", "x~", "Library/x", "log/.keep", "log/a", "Desktop.ini", "$RECYCLE.BIN/x", "vite.config.ts.timestamp-1", "src/build/x", "README.md"];
  for (const { rules } of TEMPLATES) compare(`${rules}\n`, paths);
  compare(buildGitignore(TEMPLATES.map(({ id }) => id), "custom/"), [...paths, "custom/x"]);
});

test("combining skips repeated rules", () => {
  const output = buildGitignore(["gradle", "android"]);
  assert.equal(output.match(/^build\/$/gm).length, 1);
  assert.equal(new Set(TEMPLATES.map(({ id }) => id)).size, TEMPLATES.length);
});
