<script lang="ts">
  import { Eraser, Play, RotateCcw, Square } from "@lucide/svelte";
  import CodeMirror from "svelte-codemirror-editor";
  import { javascript } from "@codemirror/lang-javascript";
  import { Prec } from "@codemirror/state";
  import { EditorView, keymap } from "@codemirror/view";
  import ToolWorkbench from "../ui/ToolWorkbench.svelte";
  import { createDarkModeObserver, createTheme, editorHeightExtension, getInitialDarkMode } from "../../lib/codemirror.js";
  import { EXAMPLES, buildSandboxDocument, prepareCode, type LogLevel, type PlaygroundMessage } from "../../lib/js-playground.ts";

  interface LogEntry {
    id: number;
    level: LogLevel | "system";
    text: string;
  }

  const STORAGE_KEY = "js-playground-code";
  const TIMEOUT_MS = 10_000;

  let code = $state<string>(EXAMPLES[0]!.code);
  let logs = $state<LogEntry[]>([]);
  let running = $state<boolean>(false);
  let autoRun = $state<boolean>(false);
  let showPreview = $state<boolean>(false);
  let isDark = $state<boolean>(getInitialDarkMode());
  let frame = $state<HTMLIFrameElement>();
  let editorView: EditorView | undefined;
  let runId = "";
  let nextLogId = 0;
  let timeout: ReturnType<typeof setTimeout> | undefined;

  const extensions = $derived([
    javascript(),
    ...createTheme(isDark),
    editorHeightExtension,
    Prec.highest(keymap.of([{ key: "Mod-Enter", run: () => { run(); return true; } }])),
    EditorView.updateListener.of((update) => (editorView = update.view)),
  ]);

  function log(level: LogEntry["level"], text: string): void {
    logs = [...logs, { id: nextLogId++, level, text }];
  }

  function run(): void {
    if (!frame) return;
    // The editor binding is debounced; read the latest text directly.
    if (editorView) code = editorView.state.doc.toString();
    const prepared = prepareCode(code);
    logs = [];
    if (prepared.syntaxError) {
      log("error", prepared.syntaxError);
      return;
    }
    runId = crypto.randomUUID();
    running = true;
    clearTimeout(timeout);
    timeout = setTimeout(() => {
      if (!running) return;
      stop();
      log("system", `Stopped after ${TIMEOUT_MS / 1000} seconds. Long or endless loops are stopped automatically.`);
    }, TIMEOUT_MS);
    frame.srcdoc = buildSandboxDocument(prepared, runId);
  }

  function stop(): void {
    running = false;
    clearTimeout(timeout);
    runId = "";
    if (frame) frame.srcdoc = "<!doctype html><title>stopped</title>";
  }

  $effect(() => {
    const onMessage = (event: MessageEvent): void => {
      const data = event.data as PlaygroundMessage;
      if (event.source !== frame?.contentWindow || data?.source !== "js-playground" || data.runId !== runId) return;
      if (data.type === "log") log(data.level ?? "log", (data.parts ?? []).join(" "));
      else if (data.type === "done") {
        running = false;
        clearTimeout(timeout);
        log("system", `Finished in ${(data.durationMs ?? 0).toFixed(1)} ms`);
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  });

  $effect(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) code = saved;
    return createDarkModeObserver((value) => (isDark = value));
  });

  $effect(() => {
    const value = code;
    const timer = setTimeout(() => localStorage.setItem(STORAGE_KEY, value), 400);
    return () => clearTimeout(timer);
  });

  $effect(() => {
    void code;
    if (!autoRun) return;
    const timer = setTimeout(run, 700);
    return () => clearTimeout(timer);
  });

  function loadExample(id: string): void {
    const example = EXAMPLES.find((item) => item.id === id);
    if (!example) return;
    code = example.code;
    showPreview = id === "dom" || showPreview;
    run();
  }
</script>

<ToolWorkbench description="Write and run JavaScript in the browser with a console that shows logs, tables, errors, and the value of the last expression. Top-level await and imports from esm.sh work. Code runs in an isolated sandbox that cannot access this site or your data.">
  <div class="wb-toolbar">
    <button class="primary" onclick={run} title="Run (Ctrl+Enter)"><Play size={15} /> Run</button>
    {#if running}<button onclick={() => { stop(); log("system", "Stopped."); }}><Square size={14} /> Stop</button>{/if}
    <label class="wb-check"><input type="checkbox" bind:checked={autoRun} /> Run as I type</label>
    <label class="wb-check"><input type="checkbox" bind:checked={showPreview} /> Show page preview</label>
    <span class="wb-spacer"></span>
    <label class="visually-hidden" for="example">Example</label>
    <select id="example" onchange={(event) => { loadExample(event.currentTarget.value); event.currentTarget.value = ""; }}>
      <option value="">Load an example…</option>
      {#each EXAMPLES as example (example.id)}<option value={example.id}>{example.label}</option>{/each}
    </select>
    <button onclick={() => { if (confirm("Replace your code with the starter example?")) { code = EXAMPLES[0]!.code; logs = []; } }} title="Reset code"><RotateCcw size={14} /></button>
  </div>

  <div class="layout">
    <section class="wb-panel editor-panel">
      <div class="wb-panel-heading"><span>Code</span><span class="wb-small wb-muted">Ctrl/⌘ + Enter to run · saved in this browser</span></div>
      <div class="editor"><CodeMirror bind:value={code} {extensions} /></div>
    </section>

    <section class="wb-panel console-panel">
      <div class="wb-panel-heading">
        <span>Console</span>
        {#if running}<span class="wb-small wb-muted">running…</span>{/if}
        <span class="wb-spacer"></span>
        <button class="wb-small" onclick={() => (logs = [])} disabled={!logs.length}><Eraser size={13} /> Clear</button>
      </div>
      <ol class="console wb-mono" aria-live="polite">
        {#each logs as entry (entry.id)}
          <li class="entry {entry.level}">
            {#if entry.level === "result"}<span class="marker" aria-hidden="true">←</span>{/if}
            <pre>{entry.text}</pre>
          </li>
        {:else}
          <li class="entry system"><pre>Press Run to execute your code.</pre></li>
        {/each}
      </ol>
      <div class="preview" class:hidden={!showPreview}>
        <div class="wb-small wb-muted preview-label">Page preview</div>
        <iframe bind:this={frame} title="JavaScript sandbox" sandbox="allow-scripts allow-modals" referrerpolicy="no-referrer"></iframe>
      </div>
    </section>
  </div>

  <p class="wb-small wb-muted">
    The sandbox has its own origin, so code cannot read this site's storage or cookies. HTTPS requests are allowed and are sent from your browser.
    Runs are stopped after {TIMEOUT_MS / 1000} seconds.
  </p>
</ToolWorkbench>

<style>
  .visually-hidden { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
  .layout { display: grid; grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr); gap: 1rem; min-height: 32rem; }
  .editor-panel, .console-panel { display: flex; flex-direction: column; min-height: 0; }
  .editor { flex: 1; min-height: 28rem; overflow: hidden; }
  .editor :global(.cm-editor) { height: 100%; font-size: .85rem; }
  .console { flex: 1; min-height: 12rem; max-height: 34rem; overflow: auto; font-size: .78rem; }
  .entry { display: flex; gap: .5rem; padding: .3rem .75rem; border-bottom: 1px solid var(--color-border); }
  .entry pre { margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; font: inherit; line-height: 1.55; }
  .entry.warn { background: color-mix(in srgb, #eab308 12%, transparent); color: #a16207; }
  :global(.dark) .entry.warn { color: #facc15; }
  .entry.error { background: var(--color-error-bg); color: var(--color-error-text); }
  .entry.info, .entry.debug { color: var(--color-text-muted); }
  .entry.result { color: var(--color-text); }
  .entry.table pre { white-space: pre; overflow-x: auto; }
  .entry.system { color: var(--color-text-muted); font-style: italic; font-family: var(--font-sans); }
  .marker { color: var(--color-text-muted); }
  .preview { border-top: 1px solid var(--color-border); }
  .preview.hidden { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
  .preview-label { padding: .4rem .75rem; }
  .preview iframe { display: block; width: 100%; height: 14rem; border: 0; background: #fff; }
  @media (max-width: 900px) { .layout { grid-template-columns: minmax(0, 1fr); } .editor { min-height: 18rem; } }
</style>
