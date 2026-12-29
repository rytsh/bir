import type { AsyncDuckDB, AsyncDuckDBConnection } from "@duckdb/duckdb-wasm";

export interface DataTable {
  name: string;
  sqlName: string;
  columns: { name: string; type: string }[];
}

export interface QueryResult {
  columns: string[];
  rows: (string | null)[][];
  total: number;
  milliseconds: number;
}

export type ExportFormat = "csv" | "json" | "parquet";

export interface DuckSession {
  addFile: (file: File) => Promise<DataTable>;
  run: (sql: string) => Promise<QueryResult>;
  exportResult: (format: ExportFormat) => Promise<Uint8Array>;
  close: () => Promise<void>;
}

const MAX_SHOWN = 1000;
const RESULT = "temp.__result";

export const tableName = (fileName: string): string => {
  const name = fileName.replace(/\.[^.]+$/, "").replace(/[^\p{L}\p{N}_]+/gu, "_").replace(/^_+|_+$/g, "").toLowerCase();
  return name || "data";
};

export const quoteIdentifier = (name: string): string => `"${name.replaceAll('"', '""')}"`;
export const quoteText = (text: string): string => `'${text.replaceAll("'", "''")}'`;

export const readerFor = (fileName: string): string => {
  if (/\.parquet$/i.test(fileName)) return "read_parquet";
  if (/\.(json|jsonl|ndjson)$/i.test(fileName)) return "read_json_auto";
  return "read_csv_auto";
};

/** Statements that return rows can be stored as a table, so counting and exporting do not run them again. */
export const returnsRows = (sql: string): boolean =>
  /^(select|with|from|values|describe|summarize|show|pivot|unpivot|table)\b/i.test(sql.replace(/^(\s|--[^\n]*(\n|$)|\/\*[\s\S]*?\*\/|\()+/, ""));

export async function openDuckDb(): Promise<DuckSession> {
  const [duckdb, { default: wasmUrl }, { default: workerUrl }] = await Promise.all([
    import("@duckdb/duckdb-wasm"),
    import("@duckdb/duckdb-wasm/dist/duckdb-eh.wasm?url"),
    import("@duckdb/duckdb-wasm/dist/duckdb-browser-eh.worker.js?url"),
  ]);
  const worker = new Worker(workerUrl);
  const db: AsyncDuckDB = new duckdb.AsyncDuckDB(new duckdb.VoidLogger(), worker);
  let connection: AsyncDuckDBConnection;
  try {
    await db.instantiate(wasmUrl);
    connection = await db.connect();
  } catch (issue) {
    worker.terminate();
    throw issue;
  }

  const values = async (sql: string): Promise<{ columns: string[]; rows: (string | null)[][] }> => {
    const table = await connection.query(sql);
    const vectors = table.schema.fields.map((_, index) => table.getChildAt(index));
    return {
      columns: table.schema.fields.map((field) => field.name),
      rows: Array.from({ length: table.numRows }, (_, row) => vectors.map((vector) => {
        const value: unknown = vector?.get(row);
        return value === null || value === undefined ? null : String(value);
      })),
    };
  };

  return {
    async addFile(file) {
      const name = tableName(file.name);
      const sqlName = quoteIdentifier(name);
      const stored = `${name}/${file.name}`;
      await db.dropFile(stored).catch(() => null);
      await db.registerFileHandle(stored, file, duckdb.DuckDBDataProtocol.BROWSER_FILEREADER, true);
      await connection.query(`CREATE OR REPLACE VIEW ${sqlName} AS SELECT * FROM ${readerFor(file.name)}(${quoteText(stored)})`);
      const { rows } = await values(`SELECT column_name, column_type FROM (DESCRIBE ${sqlName})`);
      return { name, sqlName, columns: rows.map(([column, type]) => ({ name: column ?? "", type: type ?? "" })) };
    },
    async run(source) {
      const sql = source.trim().replace(/(;\s*)+$/, "");
      const start = performance.now();
      if (!returnsRows(sql)) {
        await connection.query(sql);
        return { columns: [], rows: [], total: 0, milliseconds: performance.now() - start };
      }
      await connection.query(`CREATE OR REPLACE TEMP TABLE __result AS SELECT * FROM (${sql}\n)`);
      const milliseconds = performance.now() - start;
      const { rows: [[total]] } = await values(`SELECT count(*) FROM ${RESULT}`);
      // Text keeps large integers, decimals, and dates exact.
      const shown = await values(`SELECT CAST(COLUMNS(*) AS VARCHAR) FROM ${RESULT} LIMIT ${MAX_SHOWN}`);
      return { ...shown, total: Number(total), milliseconds };
    },
    async exportResult(format) {
      const file = `export.${format}`;
      const options = { csv: "FORMAT csv, HEADER", json: "FORMAT json, ARRAY true", parquet: "FORMAT parquet" }[format];
      await connection.query(`COPY ${RESULT} TO ${quoteText(file)} (${options})`);
      const bytes = await db.copyFileToBuffer(file);
      await db.dropFile(file);
      return bytes;
    },
    async close() {
      await db.terminate();
    },
  };
}
