/**
 * Helpers for the spreadsheet tool: cell addresses, display values for
 * ExcelJS cell values, and parsing user input back into cell values.
 */

export type FormulaValue = { formula?: string; sharedFormula?: string; result?: unknown };
export type CellValue =
  | null
  | undefined
  | string
  | number
  | boolean
  | Date
  | FormulaValue
  | { richText: { text: string }[] }
  | { text: string; hyperlink: string }
  | { error: string };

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

/** A → 1, AA → 27. */
export function columnIndex(name: string): number {
  return [...name.toUpperCase()].reduce((sum, char) => sum * 26 + char.charCodeAt(0) - 64, 0);
}

export function cellAddress(row: number, column: number): string {
  return `${columnName(column)}${row}`;
}

export function parseAddress(address: string): { row: number; column: number } | null {
  const match = /^\$?([A-Za-z]{1,3})\$?(\d+)$/.exec(address.trim());
  return match ? { column: columnIndex(match[1]!), row: Number(match[2]) } : null;
}

export function isFormula(value: CellValue): value is FormulaValue {
  return typeof value === "object" && value !== null && !(value instanceof Date) && ("formula" in value || "sharedFormula" in value);
}

function formatDate(date: Date): string {
  const iso = date.toISOString();
  return iso.endsWith("T00:00:00.000Z") ? iso.slice(0, 10) : iso.replace("T", " ").replace(/\.000Z$/, "").replace("Z", "");
}

/** Text shown in a grid cell. Formulas show their last calculated result. */
export function displayValue(value: CellValue): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number") return Number.isInteger(value) ? String(value) : String(Number(value.toPrecision(15)));
  if (typeof value === "boolean") return value ? "TRUE" : "FALSE";
  if (value instanceof Date) return formatDate(value);
  if ("richText" in value) return value.richText.map((part) => part.text).join("");
  if ("hyperlink" in value) return value.text;
  if ("error" in value) return value.error;
  if (isFormula(value)) return value.result === undefined || value.result === null ? "" : displayValue(value.result as CellValue);
  return "";
}

/** Text shown in the editor for a cell: formulas start with "=". */
export function editValue(value: CellValue): string {
  if (isFormula(value)) return `=${value.formula ?? value.sharedFormula ?? ""}`;
  return displayValue(value);
}

/** Turns what the user typed into an ExcelJS cell value. */
export function parseInput(input: string): CellValue {
  const text = input;
  if (text === "") return null;
  if (text.startsWith("=") && text.length > 1) return { formula: text.slice(1) };
  if (text.startsWith("'")) return text.slice(1);
  const trimmed = text.trim();
  if (/^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(trimmed) && !/^[+-]?0\d/.test(trimmed) && Number.isFinite(Number(trimmed))) return Number(trimmed);
  if (/^(true|false)$/i.test(trimmed)) return trimmed.toLowerCase() === "true";
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const date = new Date(`${trimmed}T00:00:00Z`);
    if (!Number.isNaN(date.getTime())) return date;
  }
  return text;
}

export function isNumeric(value: CellValue): boolean {
  if (typeof value === "number") return true;
  return isFormula(value) && typeof value.result === "number";
}

/** Values used for CSV and JSON export. */
export function plainValue(value: CellValue): string | number | boolean | null {
  if (value === null || value === undefined) return null;
  if (typeof value === "number" || typeof value === "boolean") return value;
  if (isFormula(value)) return value.result === undefined ? null : plainValue(value.result as CellValue);
  return displayValue(value);
}

export interface SelectionSummary {
  count: number;
  numbers: number;
  sum: number;
  average: number | null;
  min: number | null;
  max: number | null;
}

export function summarize(values: CellValue[]): SelectionSummary {
  const filled = values.filter((value) => displayValue(value) !== "");
  const numbers = filled.map((value) => (typeof value === "number" ? value : isFormula(value) && typeof value.result === "number" ? value.result : null)).filter((value): value is number => value !== null);
  const sum = numbers.reduce((total, value) => total + value, 0);
  return {
    count: filled.length,
    numbers: numbers.length,
    sum,
    average: numbers.length ? sum / numbers.length : null,
    min: numbers.length ? Math.min(...numbers) : null,
    max: numbers.length ? Math.max(...numbers) : null,
  };
}

/** Rows of a sheet as objects keyed by the header row, for JSON export. */
export function rowsToObjects(rows: (string | number | boolean | null)[][]): Record<string, string | number | boolean | null>[] {
  const [header, ...body] = rows;
  if (!header) return [];
  const keys = header.map((cell, index) => {
    const name = cell === null || cell === "" ? columnName(index + 1) : String(cell);
    return header.slice(0, index).some((other) => String(other) === name) ? `${name}_${index + 1}` : name;
  });
  return body.filter((row) => row.some((cell) => cell !== null && cell !== "")).map((row) => Object.fromEntries(keys.map((key, index) => [key, row[index] ?? null])));
}
