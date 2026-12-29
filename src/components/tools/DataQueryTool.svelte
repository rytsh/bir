<script lang="ts">
  import { onDestroy } from "svelte";
  import CodeMirror from "svelte-codemirror-editor";
  import { sql } from "@codemirror/lang-sql";
  import { Prec } from "@codemirror/state";
  import { keymap } from "@codemirror/view";
  import { Play } from "@lucide/svelte";
  import FileDropZone from "../ui/FileDropZone.svelte";
  import ToolWorkbench from "../ui/ToolWorkbench.svelte";
  import { createDarkModeObserver, createTheme, getInitialDarkMode } from "../../lib/codemirror.js";
  import { openDuckDb, type DataTable, type DuckSession, type QueryResult } from "../../lib/duckdb.ts";
  import { downloadBlob, errorMessage } from "../../lib/workbench.ts";

  const SAMPLE = "city,country,population\nIstanbul,Türkiye,15655924\nAnkara,Türkiye,5803482\nAmsterdam,Netherlands,931298\nRotterdam,Netherlands,670610\nBerlin,Germany,3782202\n";

  let session: DuckSession | null = null;
  let tables = $state.raw<DataTable[]>([]);
  let query = $state<string>("");
  let result = $state.raw<QueryResult | null>(null);
  let busy = $state<string>("");
  let error = $state<string>("");
  let isDark = $state<boolean>(getInitialDarkMode());

  const extensions = $derived([
    ...createTheme(isDark),
    sql(),
    Prec.highest(keymap.of([{ key: "Mod-Enter", run: () => { void run(); return true; } }])),
  ]);

  $effect(() => createDarkModeObserver((dark: boolean) => { isDark = dark; }));
  onDestroy(() => void session?.close());

  async function work(label: string, action: (current: DuckSession) => Promise<void>): Promise<void> {
    if (busy) return;
    error = "";
    busy = session ? label : "Loading DuckDB (about 36 MB, first time only)…";
    try {
      session ??= await openDuckDb();
      busy = label;
      await action(session);
    } catch (issue) {
      error = errorMessage(issue);
    } finally {
      busy = "";
    }
  }

  const addFiles = (files: File[]): Promise<void> => work("Reading files…", async (current) => {
    for (const file of files) {
      const table = await current.addFile(file);
      tables = [...tables.filter((item) => item.name !== table.name), table];
      query = `SELECT *\nFROM ${table.sqlName}\nLIMIT 100`;
    }
    result = await current.run(query);
  });

  const run = (): Promise<void> => work("Running…", async (current) => {
    result = null;
    result = await current.run(query);
  });

  const exportAs = (format: "csv" | "json" | "parquet"): Promise<void> => work("Exporting…", async (current) => {
    downloadBlob(await current.exportResult(format), `result.${format}`);
  });
</script>

<ToolWorkbench>
  <FileDropZone multiple compact={tables.length > 0} title="Open data files" hint="Parquet, CSV, TSV, JSON, or JSON Lines. Files stay on your device." accept=".parquet,.csv,.tsv,.txt,.json,.jsonl,.ndjson" disabled={!!busy} onfiles={addFiles} />
  {#if !tables.length}<div><button disabled={!!busy} onclick={() => addFiles([new File([SAMPLE], "cities.csv")])}>Try with sample data</button></div>{/if}

  {#each tables as table (table.name)}
    <details class="wb-panel">
      <summary class="wb-padded"><strong class="wb-mono">{table.sqlName}</strong> <span class="wb-small wb-muted">{table.columns.length} columns</span></summary>
      <div class="wb-scroll"><table><tbody>{#each table.columns as column (column.name)}<tr><td class="wb-mono">{column.name}</td><td class="wb-mono wb-muted">{column.type}</td></tr>{/each}</tbody></table></div>
    </details>
  {/each}

  {#if tables.length}
    <section class="wb-panel">
      <div class="wb-panel-heading">SQL<span class="wb-spacer"></span><span class="wb-small wb-muted">Ctrl/⌘ + Enter</span><button onclick={run} disabled={!!busy || !query.trim()}><Play size={14} /> Run</button></div>
      <div class="sql"><CodeMirror bind:value={query} {extensions} /></div>
    </section>
  {/if}
  {#if busy}<p class="wb-muted" role="status">{busy}</p>{/if}
  {#if error}<p class="wb-error message" role="alert">{error}</p>{/if}

  {#if result}
    <section class="wb-panel">
      <div class="wb-panel-heading">
        {#if result.columns.length}{result.total.toLocaleString()} {result.total === 1 ? "row" : "rows"}{:else}Done{/if}
        <span class="wb-small wb-muted">{Math.round(result.milliseconds).toLocaleString()} ms{result.rows.length < result.total ? `, showing the first ${result.rows.length.toLocaleString()}` : ""}</span>
        <span class="wb-spacer"></span>
        {#if result.columns.length}<button onclick={() => exportAs("csv")} disabled={!!busy}>CSV</button><button onclick={() => exportAs("json")} disabled={!!busy}>JSON</button><button onclick={() => exportAs("parquet")} disabled={!!busy}>Parquet</button>{/if}
      </div>
      {#if result.columns.length}
        <div class="wb-scroll results"><table>
          <thead><tr>{#each result.columns as column, index (index)}<th>{column}</th>{/each}</tr></thead>
          <tbody>{#each result.rows as row, index (index)}<tr>{#each row as cell, position (position)}<td class="wb-mono">{#if cell === null}<span class="wb-muted">NULL</span>{:else}{cell}{/if}</td>{/each}</tr>{/each}</tbody>
        </table></div>
      {/if}
    </section>
  {/if}
  <p class="wb-small wb-muted">Queries run in your browser with DuckDB. For Parquet and JSON it downloads a reader from extensions.duckdb.org. Your data is not sent.</p>
</ToolWorkbench>

<style>
  summary { cursor: pointer; }
  .sql { min-height: 8rem; }
  .results { max-height: 36rem; }
  .results td { white-space: nowrap; max-width: 30rem; overflow: hidden; text-overflow: ellipsis; }
  .message { white-space: pre-wrap; }
</style>
