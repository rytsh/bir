<script lang="ts">
  import { tick } from "svelte";
  import { ChevronDown, Download, FilePlus2, FolderOpen, Pencil, Plus, Search, Table2, Trash2 } from "@lucide/svelte";
  import type ExcelJSType from "exceljs";
  import Papa from "papaparse";
  import FileDropZone from "../ui/FileDropZone.svelte";
  import ToolWorkbench from "../ui/ToolWorkbench.svelte";
  import { cellAddress, columnName, displayValue, editValue, isFormula, isNumeric, parseAddress, parseInput, plainValue, rowsToObjects, summarize, type CellValue } from "../../lib/spreadsheet.ts";
  import { downloadBlob, errorMessage, formatBytes } from "../../lib/workbench.ts";

  type Workbook = ExcelJSType.Workbook;
  type Worksheet = ExcelJSType.Worksheet;

  const ROW_HEIGHT = 28;
  const COLUMN_WIDTH = 120;
  const HEADER_WIDTH = 52;
  const MIN_ROWS = 50;
  const MIN_COLUMNS = 12;
  const MAX_FILE = 50 * 1024 * 1024;
  const MAX_ROWS = 1_048_576;
  const MAX_COLUMNS = 16_384;
  const FILE_TYPES = ".xlsx,.xlsm,.xls,.csv,.tsv,.txt,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv";

  let ExcelJS: typeof ExcelJSType | null = null;
  let workbook = $state.raw<Workbook | null>(null);
  let fileName = $state<string>("");
  let fileSize = $state<number>(0);
  let sheetIndex = $state<number>(0);
  let version = $state<number>(0);
  let loading = $state<boolean>(false);
  let error = $state<string>("");
  let status = $state<string>("");
  let dirty = $state<boolean>(false);
  let picker = $state<HTMLInputElement>();
  let exportMenu = $state<HTMLDetailsElement>();
  let saving = $state(false);
  let dragging = $state(false);

  let anchor = $state<{ row: number; column: number }>({ row: 1, column: 1 });
  let focus = $state<{ row: number; column: number }>({ row: 1, column: 1 });
  let editing = $state<boolean>(false);
  let draft = $state<string>("");
  let formulaBar = $state<string>("");
  let search = $state<string>("");
  let gotoAddress = $state<string>("");

  let viewport = $state<HTMLDivElement>();
  let scrollTop = $state<number>(0);
  let scrollLeft = $state<number>(0);
  let viewHeight = $state<number>(480);
  let viewWidth = $state<number>(900);
  let editor = $state<HTMLInputElement>();

  const sheetTabs = $derived.by(() => {
    void version;
    return workbook?.worksheets.map(({ id, name }) => ({ id, name })) ?? [];
  });
  const sheet = $derived.by((): Worksheet | null => {
    void version;
    return workbook?.worksheets[sheetIndex] ?? null;
  });
  const rowCount = $derived.by(() => {
    void version;
    return Math.min(MAX_ROWS, Math.max(MIN_ROWS, (sheet?.rowCount ?? 0) + 20, focus.row + 1));
  });
  const columnCount = $derived.by(() => {
    void version;
    return Math.min(MAX_COLUMNS, Math.max(MIN_COLUMNS, (sheet?.columnCount ?? 0) + 5, focus.column + 1));
  });
  const firstRow = $derived(Math.max(1, Math.floor(scrollTop / ROW_HEIGHT) - 4));
  const lastRow = $derived(Math.min(rowCount, Math.ceil((scrollTop + viewHeight) / ROW_HEIGHT) + 4));
  const firstColumn = $derived(Math.max(1, Math.floor(scrollLeft / COLUMN_WIDTH) - 2));
  const lastColumn = $derived(Math.min(columnCount, Math.ceil((scrollLeft + viewWidth) / COLUMN_WIDTH) + 2));
  const visibleRows = $derived(Array.from({ length: Math.max(0, lastRow - firstRow + 1) }, (_, index) => firstRow + index));
  const visibleColumns = $derived(Array.from({ length: Math.max(0, lastColumn - firstColumn + 1) }, (_, index) => firstColumn + index));

  const selection = $derived({
    top: Math.min(anchor.row, focus.row),
    bottom: Math.max(anchor.row, focus.row),
    left: Math.min(anchor.column, focus.column),
    right: Math.max(anchor.column, focus.column),
  });
  const summary = $derived.by(() => {
    void version;
    if (!sheet) return null;
    const values: CellValue[] = [];
    const cells = (selection.bottom - selection.top + 1) * (selection.right - selection.left + 1);
    if (cells > 200_000) return null;
    for (let row = selection.top; row <= selection.bottom; row++) {
      for (let column = selection.left; column <= selection.right; column++) values.push(value(row, column));
    }
    return summarize(values);
  });
  const matches = $derived.by(() => {
    void version;
    const query = search.trim().toLowerCase();
    if (!sheet || !query) return [];
    const found: { row: number; column: number }[] = [];
    sheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
      row.eachCell({ includeEmpty: false }, (cell, columnNumber) => {
        if (found.length < 1000 && displayValue(cell.value as CellValue).toLowerCase().includes(query)) found.push({ row: rowNumber, column: columnNumber });
      });
    });
    return found;
  });
  const matchSet = $derived(new Set(matches.map((match) => `${match.row}:${match.column}`)));

  function value(row: number, column: number): CellValue {
    return sheet?.findRow(row)?.findCell(column)?.value as CellValue;
  }

  function cellText(row: number, column: number): string {
    void version;
    return displayValue(value(row, column));
  }

  function cellAlignRight(row: number, column: number): boolean {
    void version;
    return isNumeric(value(row, column));
  }

  async function loadLibrary(): Promise<typeof ExcelJSType> {
    if (!ExcelJS) {
      const module = await import("exceljs");
      ExcelJS = (module.default ?? module) as typeof ExcelJSType;
    }
    return ExcelJS;
  }

  async function newWorkbook(): Promise<void> {
    if (loading || saving) return;
    if (dirty && !confirm("Discard unsaved changes?")) return;
    error = "";
    loading = true;
    try {
      const lib = await loadLibrary();
      const book = new lib.Workbook();
      book.addWorksheet("Sheet1");
      setWorkbook(book, "workbook.xlsx", 0);
      status = "New workbook.";
    } catch (issue) {
      error = errorMessage(issue);
    } finally {
      loading = false;
    }
  }

  function setWorkbook(book: Workbook, name: string, size: number): void {
    workbook = book;
    fileName = name;
    fileSize = size;
    sheetIndex = 0;
    dirty = false;
    editing = false;
    select(1, 1);
    version++;
  }

  async function openFiles(files: File[]): Promise<void> {
    const file = files[0];
    if (!file || loading || saving) return;
    if (dirty && !confirm("Discard unsaved changes?")) return;
    error = "";
    loading = true;
    try {
      if (file.size > MAX_FILE) throw new Error(`Choose a file under ${formatBytes(MAX_FILE)}.`);
      const lib = await loadLibrary();
      const book = new lib.Workbook();
      const lower = file.name.toLowerCase();
      if (lower.endsWith(".csv") || lower.endsWith(".tsv") || lower.endsWith(".txt")) {
        const parsed = Papa.parse<string[]>(await file.text(), { skipEmptyLines: false, delimiter: lower.endsWith(".tsv") ? "\t" : "" });
        const sheetName = file.name.replace(/\.[^.]+$/, "").replace(/[\\/?*\[\]:]/g, "_").slice(0, 31).replace(/^'+|'+$/g, "");
        const target = book.addWorksheet(sheetName && sheetName.toLowerCase() !== "history" ? sheetName : "Sheet1");
        for (const row of parsed.data) target.addRow(row.map((cell) => parseInput(cell)));
      } else if (lower.endsWith(".xls")) {
        throw new Error("Old .xls files (Excel 97–2003) are not supported. Save the file as .xlsx in Excel or LibreOffice first.");
      } else {
        await book.xlsx.load(await file.arrayBuffer());
      }
      if (!book.worksheets.length) book.addWorksheet("Sheet1");
      setWorkbook(book, file.name.replace(/\.(csv|tsv|txt)$/i, ".xlsx"), file.size);
      status = `Opened ${file.name}: ${book.worksheets.length} ${book.worksheets.length === 1 ? "sheet" : "sheets"}.`;
    } catch (issue) {
      error = /zip|central directory|end of data/i.test(errorMessage(issue)) ? "This file is not a valid .xlsx workbook. It may be damaged or password-protected." : errorMessage(issue);
    } finally {
      loading = false;
    }
  }

  function select(row: number, column: number, extend = false): void {
    focus = { row: Math.max(1, Math.min(row, MAX_ROWS)), column: Math.max(1, Math.min(column, MAX_COLUMNS)) };
    if (!extend) anchor = focus;
    formulaBar = editValue(value(focus.row, focus.column));
    void tick().then(scrollIntoView);
  }

  function scrollIntoView(): void {
    if (!viewport) return;
    const top = (focus.row - 1) * ROW_HEIGHT;
    const left = (focus.column - 1) * COLUMN_WIDTH;
    const height = viewport.clientHeight - ROW_HEIGHT;
    const width = viewport.clientWidth - HEADER_WIDTH;
    if (top < viewport.scrollTop) viewport.scrollTop = top;
    else if (top + ROW_HEIGHT > viewport.scrollTop + height) viewport.scrollTop = top + ROW_HEIGHT - height;
    if (left < viewport.scrollLeft) viewport.scrollLeft = left;
    else if (left + COLUMN_WIDTH > viewport.scrollLeft + width) viewport.scrollLeft = left + COLUMN_WIDTH - width;
  }

  function setCell(row: number, column: number, input: string): void {
    if (!sheet) return;
    const parsed = parseInput(input);
    const cell = sheet.getRow(row).getCell(column);
    const before = editValue(cell.value as CellValue);
    if (before === input) return;
    cell.value = parsed as ExcelJSType.CellValue;
    dirty = true;
    version++;
    if (isFormula(parsed)) status = "Formulas are saved to the file. Excel and LibreOffice calculate them when the file is opened.";
  }

  function startEdit(initial?: string): void {
    if (!sheet) return;
    editing = true;
    draft = initial ?? editValue(value(focus.row, focus.column));
    requestAnimationFrame(() => editor?.focus());
  }

  function commitEdit(move: "down" | "right" | "none" = "down", refocus = true): void {
    if (!editing) return;
    setCell(focus.row, focus.column, draft);
    editing = false;
    if (move === "down") select(focus.row + 1, focus.column);
    else if (move === "right") select(focus.row, focus.column + 1);
    else select(focus.row, focus.column);
    if (refocus) viewport?.focus();
  }

  function clearSelection(): void {
    if (!sheet) return;
    for (let row = selection.top; row <= selection.bottom; row++) {
      for (let column = selection.left; column <= selection.right; column++) {
        const cell = sheet.findRow(row)?.findCell(column);
        if (cell) cell.value = null;
      }
    }
    dirty = true;
    version++;
    formulaBar = "";
  }

  function onGridKey(event: KeyboardEvent): void {
    if (!sheet || editing) return;
    const extend = event.shiftKey;
    const moves: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
    if (moves[event.key]) {
      event.preventDefault();
      const [dr, dc] = moves[event.key]!;
      select(focus.row + dr, focus.column + dc, extend);
    } else if (event.key === "Tab") {
      if (event.shiftKey || focus.column >= MAX_COLUMNS) return;
      event.preventDefault();
      select(focus.row, focus.column + 1);
    } else if (event.key === "Enter" || event.key === "F2") {
      event.preventDefault();
      startEdit();
    } else if (event.key === "Delete" || event.key === "Backspace") {
      event.preventDefault();
      clearSelection();
    } else if (event.key === "PageDown" || event.key === "PageUp") {
      event.preventDefault();
      const page = Math.max(1, Math.floor(viewHeight / ROW_HEIGHT) - 2);
      select(focus.row + (event.key === "PageDown" ? page : -page), focus.column, extend);
    } else if (event.key === "Home") {
      event.preventDefault();
      select(event.ctrlKey || event.metaKey ? 1 : focus.row, 1, extend);
    } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "c") {
      event.preventDefault();
      copySelection();
    } else if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault();
      startEdit(event.key);
    }
  }

  function onEditorKey(event: KeyboardEvent): void {
    if (event.key === "Enter") {
      event.preventDefault();
      commitEdit(event.shiftKey ? "none" : "down");
    } else if (event.key === "Tab") {
      event.preventDefault();
      commitEdit("right");
    } else if (event.key === "Escape") {
      event.preventDefault();
      editing = false;
      viewport?.focus();
    }
  }

  function selectionRows(): string[][] {
    const rows: string[][] = [];
    for (let row = selection.top; row <= selection.bottom; row++) {
      const cells: string[] = [];
      for (let column = selection.left; column <= selection.right; column++) cells.push(displayValue(value(row, column)));
      rows.push(cells);
    }
    return rows;
  }

  async function copySelection(): Promise<void> {
    try {
      await navigator.clipboard.writeText(Papa.unparse(selectionRows(), { delimiter: "\t", newline: "\n" }));
      status = "Copied the selection as tab-separated text.";
    } catch {
      error = "Clipboard access was denied.";
    }
  }

  async function onPaste(event: ClipboardEvent): Promise<void> {
    if (!sheet || editing) return;
    const text = event.clipboardData?.getData("text/plain");
    if (!text) return;
    event.preventDefault();
    const rows = Papa.parse<string[]>(text.replace(/\r?\n$/, ""), { delimiter: "\t" }).data;
    const width = rows.reduce((max, row) => Math.max(max, row.length), 0);
    if (focus.row + rows.length - 1 > MAX_ROWS || focus.column + width - 1 > MAX_COLUMNS) {
      error = "The pasted range does not fit on this sheet.";
      return;
    }
    rows.forEach((cells, rowOffset) => cells.forEach((cell, columnOffset) => {
      sheet!.getRow(focus.row + rowOffset).getCell(focus.column + columnOffset).value = parseInput(cell) as ExcelJSType.CellValue;
    }));
    dirty = true;
    version++;
    anchor = focus;
    select(focus.row + rows.length - 1, focus.column + width - 1, true);
    status = `Pasted ${rows.length} ${rows.length === 1 ? "row" : "rows"}.`;
  }

  function sheetRows(target: Worksheet): (string | number | boolean | null)[][] {
    const rows: (string | number | boolean | null)[][] = [];
    for (let row = 1; row <= target.rowCount; row++) {
      const cells: (string | number | boolean | null)[] = [];
      for (let column = 1; column <= target.columnCount; column++) cells.push(plainValue(target.findRow(row)?.findCell(column)?.value as CellValue));
      rows.push(cells);
    }
    return rows;
  }

  async function exportAs(format: "xlsx" | "csv" | "json"): Promise<void> {
    if (!workbook || !sheet || saving || loading) return;
    if (exportMenu) exportMenu.open = false;
    exportMenu?.querySelector("summary")?.focus();
    saving = true;
    error = "";
    const revision = version;
    const base = fileName.replace(/\.[^.]+$/, "") || "workbook";
    try {
      if (format === "xlsx") {
        const buffer = await workbook.xlsx.writeBuffer();
        downloadBlob(new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), `${base}.xlsx`);
        if (revision === version) dirty = false;
      } else if (format === "csv") {
        downloadBlob(Papa.unparse(sheetRows(sheet).map((row) => row.map((cell) => cell ?? ""))), `${base}-${sheet.name}.csv`, "text/csv");
      } else {
        downloadBlob(JSON.stringify(rowsToObjects(sheetRows(sheet)), null, 2), `${base}-${sheet.name}.json`, "application/json");
      }
      status = `Exported ${format.toUpperCase()}.`;
    } catch (issue) {
      error = errorMessage(issue);
    } finally {
      saving = false;
    }
  }

  function addSheet(): void {
    if (!workbook) return;
    let number = workbook.worksheets.length + 1;
    while (workbook.getWorksheet(`Sheet${number}`)) number++;
    workbook.addWorksheet(`Sheet${number}`);
    sheetIndex = workbook.worksheets.length - 1;
    dirty = true;
    version++;
    select(1, 1);
  }

  function renameSheet(): void {
    if (!sheet) return;
    const name = prompt("Sheet name", sheet.name)?.trim();
    if (!name || name === sheet.name) return;
    if (name.length > 31 || /[\\/?*[\]:]/.test(name)) {
      error = "Sheet names must be 31 characters or fewer and cannot contain \\ / ? * [ ] :";
      return;
    }
    try { sheet.name = name; }
    catch (issue) { error = errorMessage(issue); return; }
    dirty = true;
    version++;
  }

  function deleteSheet(): void {
    if (!workbook || !sheet || workbook.worksheets.length < 2) return;
    if (!confirm(`Delete the sheet "${sheet.name}"?`)) return;
    workbook.removeWorksheet(sheet.id);
    sheetIndex = Math.max(0, sheetIndex - 1);
    dirty = true;
    version++;
    select(1, 1);
  }

  function goTo(): void {
    const target = parseAddress(gotoAddress);
    if (!target || target.row < 1 || target.row > MAX_ROWS || target.column > MAX_COLUMNS) {
      error = `"${gotoAddress}" is not a cell address like B12.`;
      return;
    }
    error = "";
    select(target.row, target.column);
    gotoAddress = "";
    viewport?.focus();
  }

  function findNext(event: SubmitEvent): void {
    event.preventDefault();
    const next = matches.find((match) => match.row > focus.row || (match.row === focus.row && match.column > focus.column)) ?? matches[0];
    if (next) select(next.row, next.column);
  }

  $effect(() => {
    if (!viewport) return;
    const observer = new ResizeObserver(() => {
      viewHeight = viewport!.clientHeight;
      viewWidth = viewport!.clientWidth;
    });
    observer.observe(viewport);
    return () => observer.disconnect();
  });

  $effect(() => {
    const warn = (event: BeforeUnloadEvent): void => {
      if (dirty) event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  });

  const inSelection = (row: number, column: number): boolean => row >= selection.top && row <= selection.bottom && column >= selection.left && column <= selection.right;
  const format = (number: number | null): string => (number === null ? "—" : Number(number.toPrecision(12)).toLocaleString(undefined, { maximumFractionDigits: 10 }));
</script>

<ToolWorkbench>
  <input type="file" accept={FILE_TYPES} hidden bind:this={picker} onchange={(event) => {
    const files = Array.from(event.currentTarget.files ?? []);
    event.currentTarget.value = "";
    void openFiles(files);
  }} />
  {#if !workbook}
    <div class="start wb-panel" aria-busy={loading}>
      <div class="start-actions wb-toolbar">
        <Table2 size={18} aria-hidden="true" />
        <button onclick={newWorkbook} disabled={loading}><FilePlus2 size={15} /> New workbook</button>
        {#if loading}<span class="wb-small wb-muted" role="status">Opening workbook…</span>{/if}
      </div>
      <FileDropZone title="Open a spreadsheet" hint="Drop an XLSX, CSV, or TSV file here. Files stay on your device." accept={FILE_TYPES} disabled={loading} onfiles={openFiles} />
    </div>
  {:else}
    <div class="workspace wb-panel" class:dragging aria-busy={loading || saving} role="region" aria-label="Workbook"
      ondragover={(event) => {
        if (!event.dataTransfer?.types.includes("Files")) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = loading || saving ? "none" : "copy";
        dragging = !loading && !saving;
      }}
      ondragleave={(event) => {
        if (!(event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget))) dragging = false;
      }}
      ondrop={(event) => {
        event.preventDefault();
        dragging = false;
        void openFiles(Array.from(event.dataTransfer?.files ?? []));
      }}>
    <div class="file-bar">
      <div class="file-identity">
        <Table2 size={18} aria-hidden="true" />
        <strong class="file-name" title={fileName}>{fileName}</strong>
        {#if dirty}<span class="wb-small dirty-mark">Unsaved</span>{:else if fileSize}<span class="wb-small wb-muted">{formatBytes(fileSize)}</span>{/if}
      </div>
      <div class="wb-toolbar file-actions">
        <button onclick={() => picker?.click()} disabled={loading || saving}><FolderOpen size={15} /> Open file</button>
        <button onclick={newWorkbook} disabled={loading || saving}><FilePlus2 size={15} /> New</button>
        <details class="export-menu" bind:this={exportMenu} onkeydown={(event) => {
          if (event.key === "Escape" && event.currentTarget.open) {
            event.currentTarget.open = false;
            event.currentTarget.querySelector("summary")?.focus();
          }
        }}>
          <summary class="wb-button"><Download size={15} /> Export <ChevronDown size={13} /></summary>
          <div class="export-options">
            <button onclick={() => exportAs("xlsx")} disabled={loading || saving}>XLSX <span>Workbook</span></button>
            <button onclick={() => exportAs("csv")} disabled={loading || saving}>CSV <span>Current sheet</span></button>
            <button onclick={() => exportAs("json")} disabled={loading || saving}>JSON <span>Current sheet</span></button>
          </div>
        </details>
      </div>
    </div>

    <div class="formula-row">
      <form class="goto" onsubmit={(event) => { event.preventDefault(); goTo(); }}>
        <label class="visually-hidden" for="goto">Go to cell</label>
        <input id="goto" class="wb-mono" bind:value={gotoAddress} placeholder={cellAddress(focus.row, focus.column)} spellcheck="false" />
      </form>
      <div class="formula-field">
      <span class="fx" aria-hidden="true">fx</span>
      <label class="visually-hidden" for="formula-bar">Cell contents</label>
      <input
        id="formula-bar"
        class="wb-mono formula-input"
        bind:value={formulaBar}
        onkeydown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            setCell(focus.row, focus.column, formulaBar);
            select(focus.row + 1, focus.column);
            viewport?.focus();
          } else if (event.key === "Escape") {
            formulaBar = editValue(value(focus.row, focus.column));
            viewport?.focus();
          }
        }}
        spellcheck="false"
      />
      </div>
      <form class="search" onsubmit={findNext}>
        <Search size={14} aria-hidden="true" />
        <label class="visually-hidden" for="sheet-search">Find in sheet</label>
        <input id="sheet-search" type="search" bind:value={search} placeholder="Find" />
        {#if search}<span class="wb-small wb-muted" aria-live="polite">{matches.length >= 1000 ? "1000+" : matches.length}</span>{/if}
        <button type="submit" class="wb-small" disabled={!matches.length}>Next</button>
      </form>
    </div>

    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <div
      class="grid-viewport"
      bind:this={viewport}
      tabindex="0"
      role="grid"
      aria-label={`Sheet ${sheet?.name ?? ""}`}
      aria-rowcount={rowCount}
      aria-colcount={columnCount}
      onscroll={(event) => { scrollTop = event.currentTarget.scrollTop; scrollLeft = event.currentTarget.scrollLeft; }}
      onkeydown={onGridKey}
      onpaste={onPaste}
    >
      <div class="grid-canvas" style={`width: ${HEADER_WIDTH + columnCount * COLUMN_WIDTH}px; height: ${ROW_HEIGHT + rowCount * ROW_HEIGHT}px;`}>
        <div class="corner" style={`top: ${scrollTop}px; left: ${scrollLeft}px; width: ${HEADER_WIDTH}px; height: ${ROW_HEIGHT}px;`}></div>
        {#each visibleColumns as column (column)}
          <div class="column-header" class:active={column >= selection.left && column <= selection.right} style={`top: ${scrollTop}px; left: ${HEADER_WIDTH + (column - 1) * COLUMN_WIDTH}px; width: ${COLUMN_WIDTH}px; height: ${ROW_HEIGHT}px;`}>{columnName(column)}</div>
        {/each}
        {#each visibleRows as row (row)}
          <div class="row-header" class:active={row >= selection.top && row <= selection.bottom} style={`top: ${ROW_HEIGHT + (row - 1) * ROW_HEIGHT}px; left: ${scrollLeft}px; width: ${HEADER_WIDTH}px; height: ${ROW_HEIGHT}px;`}>{row}</div>
          {#each visibleColumns as column (column)}
            {@const selected = inSelection(row, column)}
            {@const current = row === focus.row && column === focus.column}
            <div
              class="cell"
              class:selected
              class:current
              class:numeric={cellAlignRight(row, column)}
              class:match={matchSet.has(`${row}:${column}`)}
              role="gridcell"
              tabindex="-1"
              aria-selected={selected}
              style={`top: ${ROW_HEIGHT + (row - 1) * ROW_HEIGHT}px; left: ${HEADER_WIDTH + (column - 1) * COLUMN_WIDTH}px; width: ${COLUMN_WIDTH}px; height: ${ROW_HEIGHT}px;`}
              onmousedown={(event) => { if (event.button !== 0 || event.target === editor) return; if (editing) commitEdit("none"); select(row, column, event.shiftKey); viewport?.focus(); event.preventDefault(); }}
              onmouseenter={(event) => { if (event.buttons === 1) select(row, column, true); }}
              ondblclick={(event) => { if (event.target !== editor) startEdit(); }}
            >
              {#if current && editing}
                <input class="cell-editor wb-mono" aria-label={`Edit ${cellAddress(row, column)}`} bind:this={editor} bind:value={draft} onkeydown={onEditorKey} onblur={() => commitEdit("none", false)} spellcheck="false" />
              {:else}
                {cellText(row, column)}
              {/if}
            </div>
          {/each}
        {/each}
      </div>
    </div>

    <div class="sheet-bar">
      <div class="tabs" role="tablist" aria-label="Sheets">
        {#each sheetTabs as item, index (item.id)}
          <button role="tab" aria-selected={index === sheetIndex} class="tab" class:active-tab={index === sheetIndex} onclick={() => { sheetIndex = index; select(1, 1); }} ondblclick={renameSheet}>{item.name}</button>
        {/each}
      </div>
      <div class="sheet-actions">
        <button class="wb-icon" aria-label="Add sheet" title="Add sheet" onclick={addSheet}><Plus size={14} /></button>
        <button class="wb-icon" aria-label="Rename current sheet" title="Rename sheet" onclick={renameSheet}><Pencil size={14} /></button>
        {#if sheetTabs.length > 1}
          <button class="wb-icon" aria-label="Delete current sheet" title="Delete sheet" onclick={deleteSheet}><Trash2 size={14} /></button>
        {/if}
      </div>
    </div>
    <div class="sheet-status">
      <span class="wb-small wb-muted wb-mono">{cellAddress(selection.top, selection.left)}{selection.top !== selection.bottom || selection.left !== selection.right ? `:${cellAddress(selection.bottom, selection.right)}` : ""}</span>
      <span class="wb-spacer"></span>
      {#if summary && summary.count > 1}
        <span class="wb-small summary">
          Count <strong>{summary.count}</strong>
          {#if summary.numbers}
            · Sum <strong>{format(summary.sum)}</strong> · Average <strong>{format(summary.average)}</strong> · Min <strong>{format(summary.min)}</strong> · Max <strong>{format(summary.max)}</strong>
          {/if}
        </span>
      {/if}
    </div>
    </div>
  {/if}

  {#if error}<p class="wb-error" role="alert">{error}</p>{/if}
  {#if workbook && (loading || saving || status)}<p class="wb-small wb-muted" role="status">{loading ? "Opening workbook…" : saving ? "Exporting…" : status}</p>{/if}
</ToolWorkbench>

<style>
  .visually-hidden { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
  .start { width: min(100%, 42rem); margin-inline: auto; }
  .start-actions { padding: .75rem; }
  .start :global(.wb-drop) { border-inline: 0; border-bottom: 0; }
  .workspace { --sheet-selection: color-mix(in srgb, var(--color-accent) 9%, var(--color-bg-alt)); }
  .workspace.dragging { outline: 2px dashed var(--color-accent); outline-offset: -2px; }
  .file-bar, .file-identity, .file-actions { display: flex; align-items: center; gap: .5rem; min-width: 0; }
  .file-bar { flex-wrap: wrap; justify-content: space-between; padding: .625rem .75rem; border-bottom: 1px solid var(--color-border); }
  .file-identity { flex: 1 1 13rem; }
  .file-identity :global(svg), .file-identity > span { flex-shrink: 0; }
  .file-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .dirty-mark { color: var(--color-text-muted); border: 1px solid var(--color-border); padding: 0 .35rem; }
  .export-menu { position: relative; }
  .export-menu summary { list-style: none; }
  .export-menu summary::-webkit-details-marker { display: none; }
  .export-options { position: absolute; right: 0; top: calc(100% + .25rem); z-index: 4; width: 12rem; max-width: calc(100vw - 2rem); background: var(--color-bg-alt); border: 1px solid var(--color-border); box-shadow: 0 5px 16px #0002; }
  :global(.workbench) .export-options button { width: 100%; justify-content: space-between; border: 0; }
  .export-options span { font-size: .75rem; color: var(--color-text-muted); }
  .formula-row { display: grid; grid-template-columns: 5rem minmax(0, 1fr) max-content; align-items: center; gap: .5rem; padding: .5rem .75rem; background: var(--color-bg); }
  .goto input, .formula-input { width: 100%; }
  .formula-field { display: flex; align-items: center; gap: .5rem; min-width: 0; }
  .fx { font-style: italic; color: var(--color-text-muted); }
  .search { display: flex; align-items: center; gap: .4rem; min-width: 0; color: var(--color-text-muted); }
  .search input { width: 8rem; }
  :global(.workbench) .search button { min-height: 2.25rem; padding: .2rem .55rem; }
  .grid-viewport { position: relative; height: min(65dvh, 40rem); min-height: 18rem; overflow: auto; border-block: 1px solid var(--color-border); background: var(--color-bg-alt); outline: none; scrollbar-color: var(--color-text-muted) var(--color-bg); }
  .grid-viewport:focus-visible { outline: 2px solid var(--color-accent); outline-offset: -2px; }
  .grid-canvas { position: relative; }
  .corner, .column-header, .row-header, .cell { position: absolute; box-sizing: border-box; }
  .corner { z-index: 3; background: var(--color-bg); border-right: 1px solid var(--color-border); border-bottom: 1px solid var(--color-border); }
  .column-header, .row-header { z-index: 2; display: flex; align-items: center; justify-content: center; background: var(--color-bg); color: var(--color-text-muted); font-size: .72rem; border-right: 1px solid var(--color-border); border-bottom: 1px solid var(--color-border); user-select: none; }
  .column-header.active, .row-header.active { color: var(--color-text); background: var(--color-border); }
  .cell { padding: 0 .4rem; line-height: 27px; font-size: .8rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; border-right: 1px solid var(--color-border); border-bottom: 1px solid var(--color-border); cursor: cell; user-select: none; font-variant-numeric: tabular-nums; }
  .cell.numeric { text-align: right; }
  .cell.selected { background: var(--sheet-selection); }
  .cell.match { background: color-mix(in srgb, #eab308 30%, transparent); }
  .cell.current { box-shadow: inset 0 0 0 2px var(--color-accent); z-index: 1; overflow: visible; }
  :global(.workbench) .cell-editor { position: absolute; inset: 0; width: 100%; height: 100%; padding: 0 .4rem; border: 0; font-size: .8rem; background: var(--color-bg-alt); box-shadow: inset 0 0 0 2px var(--color-accent); min-width: 14rem; }
  .sheet-bar, .sheet-status { display: flex; align-items: center; gap: .5rem; padding: .4rem .75rem; min-width: 0; }
  .sheet-bar { background: var(--color-bg); }
  .sheet-status { flex-wrap: wrap; border-top: 1px solid var(--color-border); }
  .sheet-actions { display: flex; flex-shrink: 0; gap: .25rem; }
  .tabs { display: flex; gap: .25rem; align-items: center; overflow-x: auto; scrollbar-width: thin; }
  :global(.workbench) .tab { min-height: 2rem; padding: .2rem .75rem; font-size: .8rem; }
  .tab { flex-shrink: 0; white-space: nowrap; }
  :global(.workbench) .tab.active-tab { background: var(--color-accent); color: var(--color-btn-text); border-color: var(--color-accent); }
  .summary { color: var(--color-text-muted); font-variant-numeric: tabular-nums; }
  .summary strong { color: var(--color-text); font-weight: 600; }
  @media (max-width: 600px) {
    .formula-row { grid-template-columns: 4rem minmax(0, 1fr); }
    .search { grid-column: 1 / -1; }
    .search input { flex: 1; }
    .file-actions { width: 100%; }
    .export-menu { margin-left: auto; }
  }
</style>
