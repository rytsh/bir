<script lang="ts">
  import { Check, ClipboardPaste, Copy, Download, Eraser } from "@lucide/svelte";
  import ToolWorkbench from "../ui/ToolWorkbench.svelte";
  import { downloadBlob, errorMessage } from "../../lib/workbench.ts";
  import { CURL_TARGETS, DEFAULT_CURL, type CurlTarget } from "../../lib/curl-targets.ts";

  type Converter = (command: string) => [string, [string, string][]];

  const params = typeof location === "undefined" ? null : new URLSearchParams(location.search);
  let command = $state<string>(params?.get("curl") ?? DEFAULT_CURL);
  let targetId = $state<string>(params?.get("to") ?? "python");
  let output = $state<string>("");
  let warnings = $state<string[]>([]);
  let error = $state<string>("");
  let loading = $state<boolean>(true);
  let copied = $state<boolean>(false);
  let converters: Record<string, Converter> | null = null;

  const target = $derived<CurlTarget>(CURL_TARGETS.find((item) => item.id === targetId) ?? CURL_TARGETS[0]!);
  const groups = $derived([...new Set(CURL_TARGETS.map((item) => item.group))]);

  async function loadConverters(): Promise<Record<string, Converter>> {
    if (!converters) converters = (await import("curlconverter")) as unknown as Record<string, Converter>;
    return converters;
  }

  $effect(() => {
    const text = command.trim();
    const fn = target.fn;
    if (!text) {
      output = "";
      warnings = [];
      error = "";
      loading = false;
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const lib = await loadConverters();
        if (cancelled) return;
        const [code, notes] = lib[`${fn}Warn`]!(text);
        output = code;
        warnings = notes.map(([, message]) => message);
        error = "";
      } catch (issue) {
        if (cancelled) return;
        output = "";
        warnings = [];
        error = errorMessage(issue).replace(/^Error: /, "");
      } finally {
        if (!cancelled) loading = false;
      }
    }, 150);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  });

  async function copyOutput(): Promise<void> {
    try {
      await navigator.clipboard.writeText(output);
      copied = true;
      setTimeout(() => (copied = false), 1400);
    } catch {
      error = "Clipboard access was denied. Select the code and copy it manually.";
    }
  }

  async function paste(): Promise<void> {
    try {
      const text = (await navigator.clipboard.readText()).trim();
      if (text) command = text;
    } catch {
      error = "Clipboard access was denied. Paste into the text box instead.";
    }
  }
</script>

<ToolWorkbench description="Convert a cURL command into code for fetch, axios, Python requests, Go, Rust, PHP, Java, C#, PowerShell, and more. Copy a request from your browser's DevTools with Copy as cURL, paste it here, and pick a language. Conversion runs in your browser and no request is sent.">
  <section class="wb-panel">
    <div class="wb-panel-heading">
      <span>cURL command</span>
      <span class="wb-spacer"></span>
      <button onclick={paste}><ClipboardPaste size={14} /> Paste</button>
      <button onclick={() => (command = "")} disabled={!command}><Eraser size={14} /> Clear</button>
    </div>
    <label class="visually-hidden" for="curl-input">cURL command</label>
    <textarea id="curl-input" class="wb-code curl-input" bind:value={command} spellcheck="false" placeholder="curl 'https://api.example.com' -H 'Accept: application/json'"></textarea>
  </section>

  <section class="wb-panel">
    <div class="wb-panel-heading">
      <label class="target-label" for="curl-target">Language</label>
      <select id="curl-target" bind:value={targetId}>
        {#each groups as group (group)}
          <optgroup label={group}>
            {#each CURL_TARGETS.filter((item) => item.group === group) as item (item.id)}
              <option value={item.id}>{item.label}</option>
            {/each}
          </optgroup>
        {/each}
      </select>
      <span class="wb-spacer"></span>
      <button onclick={copyOutput} disabled={!output}>{#if copied}<Check size={14} /> Copied{:else}<Copy size={14} /> Copy{/if}</button>
      <button onclick={() => downloadBlob(output, `request.${target.extension}`, "text/plain")} disabled={!output}><Download size={14} /> Download</button>
    </div>
    {#if error}
      <p class="wb-error output-message" role="alert">{error}</p>
    {:else if loading && !output}
      <p class="wb-padded wb-muted">Loading the converter…</p>
    {:else if output}
      <pre class="wb-padded output">{output}</pre>
    {:else}
      <p class="wb-padded wb-muted">Paste a cURL command to see the code.</p>
    {/if}
    {#if warnings.length}
      <ul class="warnings wb-small">
        {#each warnings as warning, index (index)}<li>{warning}</li>{/each}
      </ul>
    {/if}
  </section>

  <p class="wb-small wb-muted">
    Want to send the request first? Build it in the <a class="wb-link" href="/network/http-client/">HTTP Client</a> and use Copy cURL. Conversion uses
    <a class="wb-link" href="https://github.com/curlconverter/curlconverter" target="_blank" rel="noopener noreferrer">curlconverter</a> (MIT).
  </p>
</ToolWorkbench>

<style>
  .visually-hidden { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
  :global(.workbench) .curl-input { border: 0; min-height: 9rem; display: block; }
  .target-label { font-weight: 600; }
  .output { margin: 0; max-height: 36rem; overflow: auto; white-space: pre; overflow-wrap: normal; }
  .output-message { margin: 1rem; }
  .warnings { list-style: disc; padding: .75rem 1rem .75rem 2rem; border-top: 1px solid var(--color-border); color: var(--color-text-muted); }
</style>
