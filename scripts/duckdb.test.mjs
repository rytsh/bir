import assert from "node:assert/strict";
import test from "node:test";
import { quoteIdentifier, quoteText, readerFor, returnsRows, tableName } from "../src/lib/duckdb.ts";

test("file names become table names and readers", () => {
  assert.deepEqual(["My Data (1).csv", "şehir.parquet", "---.json"].map(tableName), ["my_data_1", "şehir", "data"]);
  assert.deepEqual(["a.PARQUET", "a.jsonl", "a.tsv"].map(readerFor), ["read_parquet", "read_json_auto", "read_csv_auto"]);
  assert.equal(quoteIdentifier('a"b'), '"a""b"');
  assert.equal(quoteText("it's"), "'it''s'");
});

test("statements that return rows", () => {
  for (const sql of ["select 1", "-- note\nWITH a AS (SELECT 1) FROM a", "/* x */ (SELECT 1)", "FROM t"]) assert.ok(returnsRows(sql), sql);
  for (const sql of ["CREATE TABLE a (b int)", "selection", ""]) assert.ok(!returnsRows(sql), sql);
});
