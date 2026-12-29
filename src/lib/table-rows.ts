/** Text for one cell. Nested values are written as JSON. */
export const cellValue = (value: unknown): unknown =>
  value !== null && typeof value === "object" && !(value instanceof Date) ? JSON.stringify(value) : value;

/** Flat rows with the columns of every row, not only the first one. Null when the rows are not objects. */
export function toTableRows(data: unknown[]): { columns: string[]; rows: Record<string, unknown>[] } | null {
  if (!data.every((row) => row !== null && typeof row === "object" && !Array.isArray(row))) return null;
  const rows = (data as Record<string, unknown>[]).map((row) => Object.fromEntries(Object.entries(row).map(([key, value]) => [key, cellValue(value)])));
  return { columns: [...new Set(rows.flatMap((row) => Object.keys(row)))], rows };
}
