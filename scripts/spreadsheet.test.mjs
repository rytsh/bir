import assert from "node:assert/strict";
import test from "node:test";
import ExcelJS from "exceljs";
import { cellAddress, columnIndex, columnName, displayValue, editValue, parseAddress, parseInput, plainValue, rowsToObjects, summarize } from "../src/lib/spreadsheet.ts";

test("column names and indexes round-trip", () => {
  for (const [index, name] of [[1, "A"], [26, "Z"], [27, "AA"], [52, "AZ"], [53, "BA"], [702, "ZZ"], [703, "AAA"], [16384, "XFD"]]) {
    assert.equal(columnName(index), name);
    assert.equal(columnIndex(name), index);
  }
  assert.equal(cellAddress(10, 28), "AB10");
  assert.deepEqual(parseAddress("$c$7"), { column: 3, row: 7 });
  assert.equal(parseAddress("7C"), null);
});

test("input is parsed into typed cell values", () => {
  assert.equal(parseInput(""), null);
  assert.equal(parseInput("42"), 42);
  assert.equal(parseInput("-3.5e2"), -350);
  assert.equal(parseInput("007"), "007", "leading zeros stay text, like ZIP codes");
  assert.equal(parseInput("'123"), "123", "an apostrophe forces text");
  assert.equal(parseInput("TRUE"), true);
  assert.deepEqual(parseInput("=SUM(A1:A3)"), { formula: "SUM(A1:A3)" });
  assert.equal(parseInput("="), "=");
  assert.ok(parseInput("2024-02-29") instanceof Date);
  assert.equal(parseInput("2024-13-45"), "2024-13-45");
  assert.equal(parseInput("hello world"), "hello world");
  assert.equal(parseInput("1e400"), "1e400", "numbers that overflow stay text");
});

test("cell values display like a spreadsheet", () => {
  assert.equal(displayValue(0.1 + 0.2), "0.3");
  assert.equal(displayValue(new Date("2024-05-01T00:00:00Z")), "2024-05-01");
  assert.equal(displayValue(new Date("2024-05-01T13:45:00Z")), "2024-05-01 13:45:00");
  assert.equal(displayValue({ richText: [{ text: "Bold" }, { text: " text" }] }), "Bold text");
  assert.equal(displayValue({ text: "Site", hyperlink: "https://example.com" }), "Site");
  assert.equal(displayValue({ formula: "1+1", result: 2 }), "2");
  assert.equal(displayValue({ error: "#DIV/0!" }), "#DIV/0!");
  assert.equal(editValue({ formula: "A1*2", result: 4 }), "=A1*2");
  assert.equal(editValue({ sharedFormula: "B1", result: 1 }), "=B1");
  assert.equal(plainValue({ formula: "1", result: 1 }), 1);
});

test("selection summary counts numbers and formula results", () => {
  const summary = summarize([1, 2, "x", null, { formula: "A1", result: 3 }]);
  assert.equal(summary.count, 4);
  assert.equal(summary.numbers, 3);
  assert.equal(summary.sum, 6);
  assert.equal(summary.average, 2);
  assert.equal(summary.min, 1);
  assert.equal(summary.max, 3);
  assert.equal(summarize(["a"]).average, null);
});

test("rows become objects keyed by a unique header", () => {
  assert.deepEqual(rowsToObjects([["name", "age", "name", null], ["Ada", 36, "x", 1], [null, null, null, null]]), [{ name: "Ada", age: 36, name_3: "x", D: 1 }]);
  assert.deepEqual(rowsToObjects([]), []);
});

test("ExcelJS workbooks round-trip formulas, dates, and sheets", async () => {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Data");
  sheet.getCell("A1").value = parseInput("Item");
  sheet.getCell("A2").value = parseInput("12.5");
  sheet.getCell("A3").value = parseInput("=A2*2");
  sheet.getCell("B2").value = parseInput("2024-01-15");
  workbook.addWorksheet("Empty");
  const buffer = await workbook.xlsx.writeBuffer();
  const copy = new ExcelJS.Workbook();
  await copy.xlsx.load(buffer);
  const data = copy.getWorksheet("Data");
  assert.deepEqual(copy.worksheets.map((item) => item.name), ["Data", "Empty"]);
  assert.equal(displayValue(data.getCell("A1").value), "Item");
  assert.equal(data.getCell("A2").value, 12.5);
  assert.equal(editValue(data.getCell("A3").value), "=A2*2");
  assert.equal(displayValue(data.getCell("B2").value), "2024-01-15");
});
