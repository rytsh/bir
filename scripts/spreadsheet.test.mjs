import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import { strToU8, zipSync } from "fflate";
import { initSync, Model } from "@ironcalc/wasm-xlsx";
import { cellAddress, columnName, csvInput, exactCopy, fillFromCsv, rowsToObjects, safeSheetName, sheetRows, summarize, unsupportedParts } from "../src/lib/spreadsheet.ts";

initSync({ module: readFileSync(createRequire(import.meta.url).resolve("@ironcalc/wasm-xlsx/wasm_bg.wasm")) });

const create = () => new Model("Test", "en", "UTC", "en");
const rowsOf = (model, sheet = 0) => sheetRows(model, exactCopy(model, (bytes) => Model.fromBytes(bytes, "en")), sheet);

test("column names and addresses", () => {
  for (const [index, name] of [[1, "A"], [26, "Z"], [27, "AA"], [702, "ZZ"], [703, "AAA"], [16384, "XFD"]]) assert.equal(columnName(index), name);
  assert.equal(cellAddress(10, 28), "AB10");
});

test("CSV import keeps codes as text and calculates formulas", () => {
  const model = create();
  fillFromCsv(model, '\uFEFFzip,price,note\n007,12.5,"a, ""b"""\n12345678901234567890,=B2*2,\n', "my:file.csv");
  assert.equal(model.getWorksheetsProperties()[0].name, "my_file");
  assert.deepEqual(rowsOf(model), [["zip", "price", "note"], ["007", 12.5, 'a, "b"'], ["12345678901234567890", 25, null]]);
  assert.equal(csvInput("-5"), "-5");
  assert.equal(csvInput("0.5"), "0.5");
  assert.equal(csvInput("+31612345678"), "'+31612345678");
  assert.equal(safeSheetName("history.csv"), "Sheet1");
});

test("exported values are exact and typed", () => {
  const model = create();
  ["=1/3", "$5", "=A2/3", "TRUE", "2024-02-29", "=1/0"].forEach((input, index) => model.setUserInput(0, index + 1, 1, input));
  const values = rowsOf(model).map(([value]) => value);
  assert.ok(Math.abs(values[0] - 1 / 3) < 1e-14);
  assert.equal(values[1], 5);
  assert.ok(Math.abs(values[2] - 5 / 3) < 1e-13);
  assert.deepEqual(values.slice(3), [true, "2024-02-29", "#DIV/0!"]);
});

test("column width, formulas, and merged cells survive an XLSX round trip", () => {
  const model = create();
  model.setUserInput(0, 1, 1, "20");
  model.setUserInput(0, 1, 2, "=A1*2");
  model.setColumnsWidth(0, 1, 1, 300);
  model.mergeCells({ sheet: 0, row: 3, column: 1, width: 2, height: 1 });
  const bytes = model.toXlsx();
  const copy = Model.fromXlsx(bytes, "Test", "en", "UTC", "en");
  assert.equal(Math.round(copy.getColumnWidth(0, 1)), 300);
  assert.equal(copy.getCellContent(0, 1, 2), "=A1*2");
  assert.equal(copy.getFormattedCellValue(0, 1, 2), "40");
  assert.equal(copy.getMergedCells(0).length, 1);
  assert.deepEqual(unsupportedParts(bytes), []);
});

test("parts that would be lost are listed", () => {
  const bytes = zipSync({
    "xl/worksheets/sheet1.xml": strToU8('<worksheet><autoFilter ref="A1:B2"/><dataValidations count="1"/></worksheet>'),
    "xl/media/image1.png": strToU8("x"),
    "xl/comments1.xml": strToU8("<comments/>"),
  });
  assert.deepEqual(unsupportedParts(bytes), ["images", "comments", "drop-down lists and input rules", "filters"]);
});

test("summary and JSON rows", () => {
  assert.deepEqual(summarize([1, 2, "x", null, 3]), { count: 4, numbers: 3, sum: 6, average: 2, min: 1, max: 3 });
  assert.equal(summarize(["x"]).average, null);
  assert.deepEqual(rowsToObjects([["id", "id", null], [1, 2, 3], [null, null, null]]), [{ id: 1, id_2: 2, C: 3 }]);
});
