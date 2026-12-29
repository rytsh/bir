<script lang="ts">
  import { onMount } from "svelte";
  import { X } from "@lucide/svelte";
  import FileDropZone from "../ui/FileDropZone.svelte";
  import ToolWorkbench from "../ui/ToolWorkbench.svelte";
  import {
    DEFAULT_HASHES,
    HASH_ALGORITHMS,
    HASH_GROUPS,
    baseName,
    decodeBytes,
    formatHash,
    guessAlgorithms,
    hashData,
    matchesHash,
    parseChecksums,
    type BytesEncoding,
    type HashAlgorithm,
    type HashOutput,
  } from "../../lib/hashes.ts";
  import { downloadBlob, errorMessage, formatBytes } from "../../lib/workbench.ts";

  type Mode = "text" | "file" | "url";

  interface Entry {
    id: number;
    name: string;
    data: Blob;
    hashes: Record<string, string>;
    progress: number;
    error: string;
  }

  const STORAGE_KEY = "hash-algorithms";
  const SRI: string[] = ["sha256", "sha384", "sha512"];
  const MODES: { id: Mode; label: string }[] = [
    { id: "text", label: "Text" },
    { id: "file", label: "Files" },
    { id: "url", label: "URL" },
  ];

  let mode = $state<Mode>("text");
  let selected = $state<string[]>(DEFAULT_HASHES);
  let output = $state<HashOutput>("hex");
  let text = $state<string>("");
  let textEncoding = $state<BytesEncoding>("utf8");
  let hmac = $state<boolean>(false);
  let secret = $state<string>("");
  let secretEncoding = $state<BytesEncoding>("utf8");
  let expected = $state<string>("");
  let url = $state<string>("");
  let entries = $state.raw<Entry[]>([]);
  let textHashes = $state.raw<Record<string, string>>({});
  let busy = $state<boolean>(false);
  let error = $state<string>("");
  let copied = $state<string>("");
  let ready = $state<boolean>(false);
  let nextId = 0;
  let controller: AbortController | undefined;

  const checks = $derived(parseChecksums(expected));
  // A pasted hash also turns on the algorithms it could belong to.
  const guessed = $derived(checks.length ? guessAlgorithms(checks[0]!.hash) : []);
  const active = $derived(HASH_ALGORITHMS.filter((item) => (!hmac || item.hmac) && (selected.includes(item.id) || guessed.includes(item))));
  const bytes = $derived.by(() => {
    try {
      return { value: decodeBytes(text, textEncoding), error: "" };
    } catch (issue) {
      return { value: new Uint8Array(), error: errorMessage(issue) };
    }
  });
  const key = $derived.by(() => {
    if (!hmac) return { value: undefined, error: "" };
    try {
      const value = decodeBytes(secret, secretEncoding);
      return { value, error: value.length ? "" : "Enter a secret to compute HMACs." };
    } catch (issue) {
      return { value: undefined, error: `Secret: ${errorMessage(issue)}` };
    }
  });
  const list = $derived(entries.filter((entry) => (mode === "url") === entry.name.startsWith("http")));

  onMount(() => {
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null");
      if (Array.isArray(saved)) {
        const known = saved.filter((id): id is string => HASH_ALGORITHMS.some((item) => item.id === id));
        if (known.length) selected = known;
      }
    } catch {
      // A blocked or damaged store only means the default selection is used.
    }
    ready = true;
    return () => controller?.abort();
  });

  function toggle(id: string): void {
    selected = selected.includes(id) ? selected.filter((item) => item !== id) : [...selected, id];
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(selected));
    } catch {
      // The selection still works for this visit.
    }
  }

  let textRun = 0;
  $effect(() => {
    const run = ++textRun;
    const ids = active.map((item) => item.id);
    if (!ready || mode !== "text" || !text || bytes.error || key.error) {
      textHashes = {};
      return;
    }
    const timer = setTimeout(() => {
      hashData(bytes.value, ids, { hmacKey: key.value })
        .then((result) => {
          if (run === textRun) textHashes = result;
        })
        .catch((issue: unknown) => (error = errorMessage(issue)));
    }, 80);
    return () => clearTimeout(timer);
  });

  // Files are hashed again when the algorithms or the HMAC key change, reusing what is already known.
  let hashedKey = "";
  $effect(() => {
    const ids = active.map((item) => item.id);
    const signature = hmac ? `${secretEncoding}:${secret}` : "";
    if (!ready || key.error) return;
    const data = entries;
    const reset = signature !== hashedKey;
    if (!reset && data.every((entry) => entry.error || ids.every((id) => entry.hashes[id]))) return;
    const timer = setTimeout(() => {
      hashedKey = signature;
      if (reset) entries = entries.map((entry) => ({ ...entry, hashes: {} }));
      void hashEntries(ids);
    }, reset ? 250 : 0);
    return () => clearTimeout(timer);
  });

  function patch(id: number, changes: Partial<Entry>): void {
    entries = entries.map((entry) => (entry.id === id ? { ...entry, ...changes } : entry));
  }

  async function hashEntries(ids: string[]): Promise<void> {
    controller?.abort();
    const run = (controller = new AbortController());
    busy = true;
    for (const { id } of entries) {
      const entry = entries.find((item) => item.id === id);
      const missing = entry ? ids.filter((item) => !entry.hashes[item]) : [];
      if (!entry || entry.error || !missing.length) continue;
      try {
        const result = await hashData(entry.data, missing, {
          hmacKey: key.value,
          signal: run.signal,
          onprogress: (progress) => {
            if (entry.data.size > 32 * 1024 * 1024 && !run.signal.aborted) progressById = { ...progressById, [id]: progress };
          },
        });
        const current = entries.find((item) => item.id === id);
        if (current) patch(id, { hashes: { ...current.hashes, ...result }, progress: 1 });
      } catch (issue) {
        if (run.signal.aborted) return;
        patch(id, { error: errorMessage(issue) });
      }
    }
    if (run === controller) busy = false;
  }

  let progressById = $state.raw<Record<number, number>>({});

  function addFiles(files: File[]): void {
    error = "";
    entries = [...entries, ...files.map((file) => ({ id: nextId++, name: file.name, data: file, hashes: {}, progress: 0, error: "" }))];
  }

  async function addUrl(): Promise<void> {
    error = "";
    try {
      const address = new URL(url.trim());
      if (!/^https?:$/.test(address.protocol)) throw new Error("Enter an http or https address.");
      busy = true;
      const response = await fetch(address);
      if (!response.ok) throw new Error(`The server answered ${response.status} ${response.statusText}.`);
      const data = await response.blob();
      entries = [...entries, { id: nextId++, name: address.href, data, hashes: {}, progress: 0, error: "" }];
      url = "";
    } catch (issue) {
      error = issue instanceof TypeError ? "The address could not be fetched. Check it, or download the file and add it under Files if the site blocks cross-origin requests." : errorMessage(issue);
    } finally {
      busy = false;
    }
  }

  function remove(id: number): void {
    entries = entries.filter((entry) => entry.id !== id);
  }

  async function copy(value: string, id: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(value);
      copied = id;
      setTimeout(() => {
        if (copied === id) copied = "";
      }, 1400);
    } catch {
      error = "Clipboard access was denied. Select the text and copy it manually.";
    }
  }

  function verdict(hashes: Record<string, string>, name: string): { ok: boolean; label: string } | null {
    if (!checks.length || !Object.keys(hashes).length) return null;
    const named = checks.filter((check) => check.name);
    const candidates = named.length ? named.filter((check) => baseName(check.name) === baseName(name)) : checks;
    if (!candidates.length) return { ok: false, label: "Not in the checksum list" };
    const found = active.find((item) => candidates.some((check) => matchesHash(hashes[item.id] ?? "", check.hash)));
    return found ? { ok: true, label: `Matches ${hmac ? "HMAC " : ""}${found.label}` } : { ok: false, label: "Does not match" };
  }

  const isMatch = (hex: string | undefined): boolean => Boolean(hex && checks.some((check) => matchesHash(hex, check.hash)));

  function downloadSums(item: HashAlgorithm): void {
    const lines = list.filter((entry) => entry.hashes[item.id]).map((entry) => `${entry.hashes[item.id]}  ${entry.name}`);
    downloadBlob(`${lines.join("\n")}\n`, `${item.label.replace(/-/g, "").toUpperCase()}SUMS`);
  }
</script>

{#snippet copyButton(value: string, id: string, label = "Copy")}
  <button class="wb-plain wb-copy" onclick={() => copy(value, id)}>{copied === id ? "Copied!" : label}</button>
{/snippet}

{#snippet results(hashes: Record<string, string>, id: string)}
  <div class="results">
    {#each active as item (item.id)}
      {@const hex = hashes[item.id]}
      <div class="result" class:match={isMatch(hex)}>
        <span class="name" title={item.weak ? "Not safe against deliberate tampering" : undefined}>{item.label}{#if item.weak}<small>weak</small>{/if}</span>
        <code class="wb-mono">{hex ? formatHash(hex, output) : "—"}</code>
        {#if hex}
          <span class="actions">
            {#if SRI.includes(item.id) && !hmac}{@render copyButton(`${item.id}-${formatHash(hex, "base64")}`, `${id}-${item.id}-sri`, "SRI")}{/if}
            {@render copyButton(formatHash(hex, output), `${id}-${item.id}`)}
          </span>
        {/if}
      </div>
    {/each}
  </div>
{/snippet}

{#snippet badge(result: { ok: boolean; label: string } | null)}
  {#if result}<span class="badge" class:ok={result.ok}>{result.ok ? "✓" : "✗"} {result.label}</span>{/if}
{/snippet}

<ToolWorkbench>
  <div class="wb-tabs" role="group" aria-label="Input">
    {#each MODES as item (item.id)}
      <button class="wb-plain" aria-pressed={mode === item.id} onclick={() => { mode = item.id; error = ""; }}>{item.label}</button>
    {/each}
  </div>

  <div class="layout">
    <aside class="side">
      <label class="wb-field">Output format
        <select bind:value={output}>
          <option value="hex">Hex</option>
          <option value="hex-upper">Hex, uppercase</option>
          <option value="base64">Base64</option>
          <option value="base64url">Base64URL</option>
        </select>
      </label>

      <div class="group">
        <label class="wb-check"><input type="checkbox" bind:checked={hmac} /> HMAC</label>
        {#if hmac}
          <input type="text" bind:value={secret} placeholder="Secret" aria-label="HMAC secret" spellcheck="false" autocomplete="off" />
          <select bind:value={secretEncoding} aria-label="Secret encoding">
            <option value="utf8">Secret is text</option>
            <option value="hex">Secret is hex</option>
            <option value="base64">Secret is Base64</option>
          </select>
        {/if}
      </div>

      {#each HASH_GROUPS as group (group)}
        <div class="group">
          <span class="wb-label">{group}</span>
          <div class="checks">
            {#each HASH_ALGORITHMS.filter((item) => item.group === group) as item (item.id)}
              <label class="wb-check" class:off={hmac && !item.hmac}>
                <input type="checkbox" checked={selected.includes(item.id)} disabled={hmac && !item.hmac} onchange={() => toggle(item.id)} /> {item.label}
              </label>
            {/each}
          </div>
        </div>
      {/each}
    </aside>

    <div class="main">
      {#if mode === "text"}
        <section class="wb-panel wb-padded">
          <div class="row">
            <label class="wb-label" for="hash-text">Input</label>
            <span class="wb-small wb-muted">{bytes.value.length.toLocaleString()} bytes</span>
            <span class="wb-spacer"></span>
            <select class="small" bind:value={textEncoding} aria-label="Input encoding">
              <option value="utf8">Text (UTF-8)</option>
              <option value="hex">Hex bytes</option>
              <option value="base64">Base64 bytes</option>
            </select>
            <button class="wb-plain wb-copy" disabled={!text} onclick={() => (text = "")}>Clear</button>
          </div>
          <textarea id="hash-text" class="wb-code" bind:value={text} spellcheck="false" placeholder="Enter text to hash…"></textarea>
          {#if bytes.error}<p class="wb-small invalid">{bytes.error}</p>{/if}
        </section>
      {:else if mode === "file"}
        <FileDropZone compact multiple title="Drop files to hash" hint="Any size. Files are read in pieces and stay on your device." onfiles={addFiles} />
      {:else}
        <form class="url" onsubmit={(event) => { event.preventDefault(); void addUrl(); }}>
          <input type="text" inputmode="url" bind:value={url} placeholder="https://example.com/file.zip" aria-label="Address to hash" />
          <button class="primary" disabled={!url.trim() || busy}>{busy ? "Fetching…" : "Fetch and hash"}</button>
        </form>
      {/if}

      <section class="wb-panel wb-padded">
        <div class="row">
          <label class="wb-label" for="hash-expected">Verify</label>
          {#if mode === "text"}{@render badge(verdict(textHashes, ""))}{/if}
          <span class="wb-spacer"></span>
          {#if expected}<button class="wb-plain wb-copy" onclick={() => (expected = "")}>Clear</button>{/if}
        </div>
        <textarea id="hash-expected" class="wb-code expected" bind:value={expected} rows="1" spellcheck="false" placeholder="Paste an expected hash or the contents of a SHA256SUMS file"></textarea>
        {#if guessed.length}
          <p class="wb-small wb-muted">{checks.length > 1 ? `${checks.length} checksums. ` : ""}By length this could be {guessed.map((item) => item.label).join(", ")}.</p>
        {:else if checks.length}
          <p class="wb-small invalid">This does not look like a hash from a supported algorithm.</p>
        {/if}
      </section>

      {#if error}<p class="wb-error" role="alert">{error}</p>{/if}
      {#if key.error}<p class="wb-note">{key.error}</p>{/if}
      {#if !active.length}<p class="wb-note">Choose at least one algorithm.</p>{/if}

      {#if mode === "text"}
        {#if active.length}<section class="wb-panel">{@render results(textHashes, "text")}</section>{/if}
      {:else}
        {#if list.length > 1}
          <div class="row sums">
            <span class="wb-small wb-muted">Save a checksum file:</span>
            {#each active as item (item.id)}<button class="wb-plain wb-copy" disabled={busy} onclick={() => downloadSums(item)}>{item.label}</button>{/each}
            <span class="wb-spacer"></span>
            <button class="wb-plain wb-copy" onclick={() => (entries = entries.filter((entry) => !list.includes(entry)))}>Remove all</button>
          </div>
        {/if}
        {#each list as entry (entry.id)}
          <section class="wb-panel">
            <div class="row file">
              <strong>{entry.name}</strong>
              <span class="wb-small wb-muted">{formatBytes(entry.data.size)}</span>
              {@render badge(verdict(entry.hashes, entry.name))}
              <span class="wb-spacer"></span>
              <button class="wb-icon wb-plain wb-copy" aria-label={`Remove ${entry.name}`} onclick={() => remove(entry.id)}><X size={15} /></button>
            </div>
            {#if entry.error}<p class="wb-error">{entry.error}</p>
            {:else}
              {#if progressById[entry.id] !== undefined && active.some((item) => !entry.hashes[item.id])}<progress value={progressById[entry.id]} max="1"></progress>{/if}
              {@render results(entry.hashes, String(entry.id))}
            {/if}
          </section>
        {/each}
      {/if}
    </div>
  </div>
</ToolWorkbench>

<style>
  .layout { display: grid; grid-template-columns: 14rem minmax(0, 1fr); gap: 1.5rem; align-items: start; }
  .side, .main { display: flex; flex-direction: column; gap: 1rem; min-width: 0; }
  .group { display: flex; flex-direction: column; gap: .5rem; }
  .checks { display: grid; grid-template-columns: 1fr 1fr; gap: .4rem .5rem; font-size: .75rem; }
  .off { opacity: .4; }
  .row { display: flex; flex-wrap: wrap; align-items: center; gap: .25rem .75rem; margin-bottom: .5rem; }
  .row.sums { margin: 0; }
  .row.file { margin: 0; padding: .65rem 1rem; border-bottom: 1px solid var(--color-border); }
  .row.file strong { font-weight: 500; overflow-wrap: anywhere; }
  .wb-code { min-height: 8rem; display: block; }
  .expected { min-height: 2.4rem; field-sizing: content; max-height: 12rem; }
  .small { padding: .2rem .4rem; font-size: .75rem; }
  .invalid { margin-top: .4rem; color: var(--color-error-text); }
  .url { display: flex; flex-wrap: wrap; gap: .5rem; }
  .url input { flex: 1; min-width: min(100%, 14rem); }
  .result { display: grid; grid-template-columns: 7rem minmax(0, 1fr) auto; align-items: baseline; gap: .25rem 1rem; padding: .55rem 1rem; }
  .result + .result { border-top: 1px solid var(--color-border); }
  .result.match { background: var(--color-diff-added-bg); color: var(--color-diff-added-text); }
  .name { font-size: .75rem; font-weight: 500; }
  .name small { margin-left: .4rem; color: var(--color-text-light); font-weight: 400; }
  .result code { font-size: .8rem; }
  .actions { display: flex; gap: .75rem; }
  .badge { padding: .1rem .5rem; background: var(--color-diff-removed-bg); color: var(--color-diff-removed-text); font-size: .75rem; }
  .badge.ok { background: var(--color-diff-added-bg); color: var(--color-diff-added-text); }
  @media (max-width: 800px) {
    .layout { grid-template-columns: minmax(0, 1fr); }
    .side { order: 1; }
    .checks { grid-template-columns: repeat(auto-fill, minmax(7rem, 1fr)); }
    .result { grid-template-columns: minmax(0, 1fr) auto; }
    .result code { grid-column: 1 / -1; grid-row: 2; }
  }
</style>
