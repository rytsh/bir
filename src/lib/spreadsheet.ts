/** Helpers around the IronCalc workbook model. Rows and columns start at 1. */
import { strFromU8, unzipSync } from "fflate";
import Papa from "papaparse";
import type { Model } from "@ironcalc/wasm-xlsx";

export type PlainValue = string | number | boolean | null;

export const MAX_ROWS = 1_048_576;
export const MAX_COLUMNS = 16_384;

const TYPE_NUMBER = 1;
const TYPE_BOOLEAN = 4;

/** 1 → A, 27 → AA. */
export function columnName(index: number): string {
  let name = "";
  let value = index;
  while (value > 0) {
    const remainder = (value - 1) % 26;
    name = String.fromCharCode(65 + remainder) + name;
    value = Math.floor((value - 1) / 26);
  }
  return name;
}

export function cellAddress(row: number, column: number): string {
  return `${columnName(column)}${row}`;
}

/** Keeps ZIP codes, phone numbers, and long IDs as text when a CSV is opened. */
export function csvInput(cell: string): string {
  const text = cell.trim();
  const exact = /^[+-]?0\d/.test(text) || /^\+\d/.test(text) || (/^-?\d+$/.test(text) && text.replace("-", "").length > 15);
  return exact || cell.startsWith("'") ? `'${cell}` : cell;
}

export function safeSheetName(fileName: string): string {
  const name = fileName.replace(/\.[^.]+$/, "").replace(/[\\/?*[\]:]/g, "_").slice(0, 31).replace(/^'+|'+$/g, "").trim();
  return name && name.toLowerCase() !== "history" ? name : "Sheet1";
}

export function fillFromCsv(model: Model, text: string, fileName: string): void {
  const { data } = Papa.parse<string[]>(text.replace(/^\uFEFF/, ""), { skipEmptyLines: false, delimiter: /\.tsv$/i.test(fileName) ? "\t" : "" });
  if (data.length > MAX_ROWS || data.some((row) => row.length > MAX_COLUMNS)) throw new Error("This file has more rows or columns than a sheet can hold.");
  model.pauseEvaluation();
  data.forEach((row, rowIndex) => row.forEach((cell, columnIndex) => {
    if (cell !== "") model.setUserInput(0, rowIndex + 1, columnIndex + 1, csvInput(cell));
  }));
  model.resumeEvaluation();
  model.evaluate();
  const name = safeSheetName(fileName);
  if (name !== model.getWorksheetsProperties()[0].name) model.renameSheet(0, name);
}

/** Calls back for every filled cell, row by row. Stops when the callback returns false. */
export function eachCell(model: Model, sheet: number, visit: (row: number, column: number) => boolean | void, range?: [number, number, number, number]): void {
  const [top, left, bottom, right] = range ?? [1, 1, MAX_ROWS, MAX_COLUMNS];
  for (let row = top; row <= bottom; row++) {
    for (const column of model.getColumnsWithData(sheet, row)) {
      if (column >= left && column <= right && visit(row, column) === false) return;
    }
  }
}

const isDateFormat = (format: string): boolean => !/^general$/i.test(format) && /[dmyhs]/i.test(format.replace(/"[^"]*"|\[[^\]]*\]|\\./g, ""));

/** Typed values of a sheet, for CSV and JSON export. */
export function sheetRows(model: Model, exact: Model, sheet: number): PlainValue[][] {
  const rows: PlainValue[][] = [];
  let width = 0;
  eachCell(model, sheet, (row, column) => {
    while (rows.length < row) rows.push([]);
    const cells = rows[row - 1];
    while (cells.length < column) cells.push(null);
    cells[column - 1] = plainValue(model, exact, sheet, row, column);
    width = Math.max(width, column);
  });
  for (const cells of rows) while (cells.length < width) cells.push(null);
  return rows;
}

/** A copy whose numbers print with 15 digits, because the model only returns formatted results. */
export function exactCopy(model: Model, create: (bytes: Uint8Array) => Model): Model {
  const copy = create(model.toBytes());
  model.getWorksheetsProperties().forEach((_, sheet) => {
    eachCell(model, sheet, (row, column) => {
      if (model.getCellType(sheet, row, column) === TYPE_NUMBER && model.getCellContent(sheet, row, column).startsWith("=")) {
        copy.updateRangeStyle({ sheet, row, column, width: 1, height: 1 }, "num_fmt", "0.00000000000000E+00");
      }
    });
  });
  return copy;
}

export function plainValue(model: Model, exact: Model, sheet: number, row: number, column: number): PlainValue {
  const type = model.getCellType(sheet, row, column);
  const shown = model.getFormattedCellValue(sheet, row, column);
  if (type === TYPE_BOOLEAN) return shown.toUpperCase() === "TRUE";
  if (type !== TYPE_NUMBER) return shown === "" ? null : shown;
  if (isDateFormat(model.getCellStyle(sheet, row, column).style.num_fmt)) return shown;
  const content = model.getCellContent(sheet, row, column);
  const value = Number(content.startsWith("=") ? exact.getFormattedCellValue(sheet, row, column) : content);
  return Number.isFinite(value) ? value : shown;
}

export interface SelectionSummary {
  count: number;
  numbers: number;
  sum: number;
  average: number | null;
  min: number | null;
  max: number | null;
}

export function summarize(values: PlainValue[]): SelectionSummary {
  const filled = values.filter((value) => value !== null && value !== "");
  const numbers = filled.filter((value): value is number => typeof value === "number");
  const sum = numbers.reduce((total, value) => total + value, 0);
  return {
    count: filled.length,
    numbers: numbers.length,
    sum,
    average: numbers.length ? sum / numbers.length : null,
    min: numbers.length ? numbers.reduce((a, b) => Math.min(a, b)) : null,
    max: numbers.length ? numbers.reduce((a, b) => Math.max(a, b)) : null,
  };
}

/** Rows of a sheet as objects keyed by the header row, for JSON export. */
export function rowsToObjects(rows: PlainValue[][]): Record<string, PlainValue>[] {
  const [header, ...body] = rows;
  if (!header) return [];
  const keys = header.map((cell, index) => {
    const name = cell === null || cell === "" ? columnName(index + 1) : String(cell);
    return header.slice(0, index).some((other) => String(other) === name) ? `${name}_${index + 1}` : name;
  });
  return body.filter((row) => row.some((cell) => cell !== null && cell !== "")).map((row) => Object.fromEntries(keys.map((key, index) => [key, row[index] ?? null])));
}

/** Parts of an .xlsx file that the engine drops when the workbook is saved again. */
export function unsupportedParts(bytes: Uint8Array): string[] {
  const names: string[] = [];
  const sheets = unzipSync(bytes, {
    filter: ({ name }) => {
      names.push(name);
      return /^xl\/worksheets\/[^/]+\.xml$/.test(name);
    },
  });
  const has = (pattern: RegExp): boolean => names.some((name) => pattern.test(name));
  const xml = Object.values(sheets).map((sheet) => strFromU8(sheet));
  const inSheet = (tag: string): boolean => xml.some((text) => text.includes(`<${tag}`));
  const found: [string, boolean][] = [
    ["images", has(/^xl\/media\//)],
    ["charts", has(/^xl\/charts\//)],
    ["comments", has(/^xl\/(threaded)?comments/i)],
    ["pivot tables", has(/^xl\/pivotTables\//)],
    ["macros", has(/vbaProject\.bin$/)],
    ["drop-down lists and input rules", inSheet("dataValidation")],
    ["filters", inSheet("autoFilter")],
    ["sheet protection", inSheet("sheetProtection")],
  ];
  return found.filter(([, present]) => present).map(([label]) => label);
}
