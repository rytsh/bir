import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent, type FormEvent } from "react";
import { darkThemeVariables, init, IronCalc, Model } from "@ironcalc/workbook";
import type { Model as XlsxModel } from "@ironcalc/wasm-xlsx";
import "@ironcalc/workbook/style.css";
import Papa from "papaparse";
import { cellAddress, eachCell, exactCopy, fillFromCsv, plainValue, rowsToObjects, sheetRows, summarize, unsupportedParts, type PlainValue, type SelectionSummary } from "../../lib/spreadsheet.ts";
import { downloadBlob, errorMessage, formatBytes } from "../../lib/workbench.ts";

// astro.config.mjs points @ironcalc/wasm to the build with XLSX support.
const Workbook = Model as unknown as typeof XlsxModel;

const MAX_FILE = 50 * 1024 * 1024;
const MAX_SUMMARY_CELLS = 20_000;
const FILE_TYPES = ".xlsx,.xlsm,.csv,.tsv,.txt,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv";
const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const BUTTON = "h-8 whitespace-nowrap border border-(--color-border) bg-(--color-bg) px-3 text-xs font-medium text-(--color-text) hover:border-(--color-text-light) disabled:opacity-60";

type ExportFormat = "xlsx" | "csv" | "json";

const timeZone = (): string => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";

const createModel = (): XlsxModel => {
  try {
    return new Workbook("Workbook", "en", timeZone(), "en");
  } catch {
    return new Workbook("Workbook", "en", "UTC", "en");
  }
};

const importXlsx = (bytes: Uint8Array, name: string): XlsxModel => {
  try {
    return Workbook.fromXlsx(bytes, name, "en", timeZone(), "en");
  } catch {
    return Workbook.fromXlsx(bytes, name, "en", "UTC", "en");
  }
};

const isDark = (): boolean => document.documentElement.classList.contains("dark");
const formatNumber = (value: number | null): string => (value === null ? "—" : value.toLocaleString(undefined, { maximumFractionDigits: 10 }));

const summarizeSelection = (model: XlsxModel): { address: string; summary: SelectionSummary | null } => {
  const { sheet, range } = model.getSelectedView();
  const [top, left, bottom, right] = [Math.min(range[0], range[2]), Math.min(range[1], range[3]), Math.max(range[0], range[2]), Math.max(range[1], range[3])];
  const start = cellAddress(top, left);
  if (top === bottom && left === right) return { address: start, summary: null };
  const address = `${start}:${cellAddress(bottom, right)}`;
  const cells: [number, number][] = [];
  eachCell(model, sheet, (row, column) => {
    cells.push([row, column]);
    return cells.length <= MAX_SUMMARY_CELLS;
  }, [top, left, bottom, right]);
  if (cells.length > MAX_SUMMARY_CELLS) return { address, summary: null };
  const formulas = cells.filter(([row, column]) => model.getCellContent(sheet, row, column).startsWith("="));
  const exact = formulas.length ? exactCopy(model, (bytes) => Workbook.fromBytes(bytes, "en")) : model;
  const values: PlainValue[] = cells.map(([row, column]) => plainValue(model, exact, sheet, row, column));
  if (exact !== model) exact.free();
  return { address, summary: summarize(values) };
};

export default function SpreadsheetTool() {
  const [model, setModel] = useState<XlsxModel | null>(null);
  const [fileName, setFileName] = useState("workbook.xlsx");
  const [busy, setBusy] = useState(true);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState("");
  const [lost, setLost] = useState<string[]>([]);
  const [dark, setDark] = useState(isDark);
  const [dragging, setDragging] = useState(false);
  const [search, setSearch] = useState("");
  const [searchStatus, setSearchStatus] = useState("");
  const [selection, setSelection] = useState<{ address: string; summary: SelectionSummary | null }>({ address: "A1", summary: null });
  const [redraw, setRedraw] = useState(0);
  const [root, setRoot] = useState<HTMLDivElement | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const dirtyRef = useRef(false);

  const markDirty = useCallback((value: boolean): void => {
    dirtyRef.current = value;
    setDirty(value);
  }, []);

  /** The model queues every edit for syncing. A queue with content means the user changed something. */
  const collectEdits = useCallback((current: XlsxModel): boolean => {
    const edited = current.flushSendQueue().length > 1;
    if (edited && !dirtyRef.current) markDirty(true);
    return edited;
  }, [markDirty]);

  const show = useCallback((next: XlsxModel, name: string): void => {
    // The grid assumes it fills the window. Give it the real size, so the selected cell stays visible.
    const { setWindowWidth, setWindowHeight } = Workbook.prototype;
    const canvas = (): HTMLElement | null => document.querySelector<HTMLElement>(".spreadsheet-root canvas")?.parentElement ?? null;
    next.setWindowWidth = (width) => setWindowWidth.call(next, canvas()?.clientWidth || width);
    next.setWindowHeight = (height) => setWindowHeight.call(next, canvas()?.clientHeight || height);
    // Excel stores automatic text as black, which cannot be read on the dark grid.
    const { getCellStyle } = Workbook.prototype;
    next.getCellStyle = (sheet, row, column) => {
      const result = getCellStyle.call(next, sheet, row, column);
      const { fill, font } = result.style;
      if (isDark() && !fill.color && font.color && next.resolveColor(font.color) === "#000000") delete font.color;
      return result;
    };
    next.flushSendQueue();
    setModel(next);
    setFileName(name);
    setError("");
    setSearchStatus("");
    markDirty(false);
  }, [markDirty]);

  useEffect(() => {
    let active = true;
    init()
      .then(() => {
        if (active) show(createModel(), "workbook.xlsx");
      })
      .catch((issue: unknown) => active && setError(errorMessage(issue)))
      .finally(() => active && setBusy(false));
    const observer = new MutationObserver(() => setDark(isDark()));
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => {
      active = false;
      observer.disconnect();
    };
  }, [show]);

  useEffect(() => {
    if (!model) return;
    let previous = "";
    const timer = setInterval(() => {
      const edited = collectEdits(model);
      const key = JSON.stringify([model.getSelectedSheet(), model.getSelectedView().range]);
      if (!edited && key === previous) return;
      previous = key;
      setSelection(summarizeSelection(model));
    }, 300);
    const warn = (event: BeforeUnloadEvent): void => {
      collectEdits(model);
      if (dirtyRef.current) event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => {
      clearInterval(timer);
      window.removeEventListener("beforeunload", warn);
    };
  }, [model, collectEdits]);

  useEffect(() => {
    if (!root) return;
    const observer = new ResizeObserver(() => window.dispatchEvent(new Event("resize")));
    observer.observe(root);
    return () => observer.disconnect();
  }, [root]);

  const canDiscard = (): boolean => {
    if (model) collectEdits(model);
    return !dirtyRef.current || confirm("Discard unsaved changes?");
  };

  const newWorkbook = (): void => {
    if (!canDiscard()) return;
    setLost([]);
    show(createModel(), "workbook.xlsx");
  };

  const openFile = async (file: File | undefined): Promise<void> => {
    if (!file || busy || !canDiscard()) return;
    setBusy(true);
    setError("");
    try {
      if (file.size > MAX_FILE) throw new Error(`Choose a file under ${formatBytes(MAX_FILE)}.`);
      if (/\.xls$/i.test(file.name)) throw new Error("Old .xls files (Excel 97–2003) are not supported. Save the file as .xlsx in Excel or LibreOffice first.");
      if (/\.(csv|tsv|txt)$/i.test(file.name)) {
        const draft = createModel();
        fillFromCsv(draft, await file.text(), file.name);
        // Reloading clears the undo history, so undo cannot remove the imported data.
        show(Workbook.fromBytes(draft.toBytes(), "en"), file.name.replace(/\.[^.]+$/, ".xlsx"));
        draft.free();
        setLost([]);
      } else {
        const bytes = new Uint8Array(await file.arrayBuffer());
        const next = importXlsx(bytes, file.name.replace(/\.[^.]+$/, ""));
        show(next, file.name.replace(/\.xlsm$/i, ".xlsx"));
        setLost(unsupportedParts(bytes));
      }
    } catch (issue) {
      const message = errorMessage(issue);
      setError(/zip|EOCD/i.test(message) ? "This file is not a valid .xlsx workbook. It may be damaged or password-protected." : message);
    } finally {
      setBusy(false);
    }
  };

  const exportAs = (format: ExportFormat): void => {
    if (!model) return;
    setError("");
    try {
      const base = fileName.replace(/\.[^.]+$/, "") || "workbook";
      if (format === "xlsx") {
        downloadBlob(model.toXlsx(), `${base}.xlsx`, XLSX_MIME);
        model.flushSendQueue();
        markDirty(false);
        return;
      }
      const sheet = model.getSelectedSheet();
      const exact = exactCopy(model, (bytes) => Workbook.fromBytes(bytes, "en"));
      const rows = sheetRows(model, exact, sheet);
      exact.free();
      const name = `${base}-${model.getWorksheetsProperties()[sheet].name}.${format}`;
      if (format === "csv") downloadBlob(Papa.unparse(rows.map((row) => row.map((cell) => cell ?? ""))), name, "text/csv");
      else downloadBlob(JSON.stringify(rowsToObjects(rows), null, 2), name, "application/json");
    } catch (issue) {
      setError(errorMessage(issue));
    }
  };

  const findNext = (event: FormEvent): void => {
    event.preventDefault();
    const query = search.trim().toLowerCase();
    if (!model || !query) return;
    const { sheet, row: currentRow, column: currentColumn } = model.getSelectedView();
    let first: [number, number] | null = null;
    let next: [number, number] | null = null;
    eachCell(model, sheet, (row, column) => {
      if (!model.getFormattedCellValue(sheet, row, column).toLowerCase().includes(query)) return true;
      first ??= [row, column];
      if (row > currentRow || (row === currentRow && column > currentColumn)) next = [row, column];
      return next === null;
    });
    const target = (next ?? first) as [number, number] | null;
    if (!target) {
      setSearchStatus("Not found");
      return;
    }
    setSearchStatus("");
    model.setSelectedCell(target[0], target[1]);
    model.setTopLeftVisibleCell(Math.max(1, target[0] - 5), Math.max(1, target[1] - 2));
    setRedraw((value) => value + 1);
  };

  // IronCalc drops the cell being edited when it renders again, so only render it when needed.
  const grid = useMemo(
    () => (model && root ? <IronCalc model={model as unknown as Model} rootContainer={root} themeVariables={dark ? darkThemeVariables : undefined} /> : null),
    [model, root, dark, redraw],
  );

  const onDrag = (event: DragEvent<HTMLDivElement>): void => {
    if (!Array.from(event.dataTransfer.types).includes("Files")) return;
    event.preventDefault();
    setDragging(event.type === "dragover");
    if (event.type === "drop") void openFile(event.dataTransfer.files[0]);
  };

  const { address, summary } = selection;

  return (
    <div
      className="relative flex h-[calc(100dvh-2.25rem)] min-h-96 flex-col overflow-hidden bg-(--color-bg-alt) text-(--color-text) lg:h-full"
      aria-busy={busy}
      onDragOver={onDrag}
      onDrop={onDrag}
      onDragLeave={(event) => {
        if (!(event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget))) setDragging(false);
      }}
    >
      <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-(--color-border) px-3 py-2">
        <strong className="min-w-0 max-w-64 truncate text-sm" title={fileName}>{fileName}</strong>
        {dirty && <span className="border border-(--color-border) px-1.5 text-xs text-(--color-text-muted)">Unsaved</span>}
        <span className="flex-1" />
        <form className="flex items-center gap-2" onSubmit={findNext}>
          <span className="text-xs text-(--color-text-muted)" role="status">{searchStatus}</span>
          <input
            type="search"
            aria-label="Find in sheet"
            placeholder="Find"
            value={search}
            onChange={(event) => {
              setSearch(event.currentTarget.value);
              setSearchStatus("");
            }}
            className="h-8 w-32 border border-(--color-border) bg-(--color-bg) px-2 text-xs outline-none focus:border-(--color-text-light)"
          />
          <button type="submit" className={BUTTON} disabled={!search.trim()}>Next</button>
        </form>
        <input
          ref={picker}
          type="file"
          accept={FILE_TYPES}
          className="hidden"
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = "";
            void openFile(file);
          }}
        />
        <button type="button" className={BUTTON} disabled={busy} onClick={() => picker.current?.click()}>Open file</button>
        <button type="button" className={BUTTON} disabled={busy || !model} onClick={newWorkbook}>New</button>
        <select
          aria-label="Export"
          value=""
          disabled={busy || !model}
          onChange={(event) => exportAs(event.currentTarget.value as ExportFormat)}
          className={BUTTON}
        >
          <option value="" disabled>Export</option>
          <option value="xlsx">XLSX workbook</option>
          <option value="csv">CSV, current sheet</option>
          <option value="json">JSON, current sheet</option>
        </select>
      </div>

      {error && <p className="shrink-0 border-b border-(--color-error-border) bg-(--color-error-bg) px-3 py-2 text-sm text-(--color-error-text)" role="alert">{error}</p>}
      {lost.length > 0 && (
        <div className="flex shrink-0 items-start gap-3 border-b border-(--color-border) bg-(--color-bg) px-3 py-2 text-sm" role="status">
          <p className="flex-1">This file has {lost.join(", ")}. They are not shown here and will be missing from the exported file, so keep the original.</p>
          <button type="button" className="text-xs text-(--color-text-muted) hover:text-(--color-text)" onClick={() => setLost([])}>Dismiss</button>
        </div>
      )}

      <div ref={setRoot} className="spreadsheet-root relative min-h-0 flex-1">
        {grid ?? <p className="p-4 text-sm text-(--color-text-muted)" role="status">{busy ? "Loading the spreadsheet…" : ""}</p>}
      </div>

      <div className="flex shrink-0 flex-wrap gap-x-4 border-t border-(--color-border) px-3 py-1 text-xs tabular-nums text-(--color-text-muted)">
        <span className="font-mono">{address}</span>
        <span className="flex-1" />
        {summary && summary.count > 0 && <span>Count {summary.count}</span>}
        {summary && summary.numbers > 0 && (
          <>
            <span>Sum {formatNumber(summary.sum)}</span>
            <span>Average {formatNumber(summary.average)}</span>
            <span>Min {formatNumber(summary.min)}</span>
            <span>Max {formatNumber(summary.max)}</span>
          </>
        )}
      </div>

      {dragging && <div className="pointer-events-none absolute inset-3 z-20 grid place-items-center border-2 border-dashed border-(--color-accent) bg-(--color-bg)/80 text-sm font-medium">Drop an XLSX, CSV, or TSV file to open it</div>}
    </div>
  );
}
