<script lang="ts">
  import { ClipboardPaste, Download, Eraser } from "@lucide/svelte";
  import FileDropZone from "../ui/FileDropZone.svelte";
  import ToolWorkbench from "../ui/ToolWorkbench.svelte";
  import { LENGTH_LIMITS, analyzeText, formatDuration, phraseFrequency, readingEaseLabel, wordFrequency } from "../../lib/text-stats.ts";
  import { downloadBlob, errorMessage, formatBytes } from "../../lib/workbench.ts";

  const SAMPLE = `Open source tools save time. They let developers solve a focused problem without installing anything or creating an account.

A good tool explains what it does, keeps your data on your device, and gets out of the way. Short sentences help. So does plain language: readers skim, and dense paragraphs lose them.`;

  let text = $state<string>("");
  let hideStopWords = $state<boolean>(true);
  let minLength = $state<number>(3);
  let showAll = $state<boolean>(false);
  let error = $state<string>("");

  // Very long texts are analyzed after a short pause so typing stays smooth.
  let analyzed = $state<string>("");
  $effect(() => {
    const value = text;
    if (value.length < 50_000) {
      analyzed = value;
      return;
    }
    const timer = setTimeout(() => (analyzed = value), 250);
    return () => clearTimeout(timer);
  });

  const stats = $derived(analyzeText(analyzed));
  const frequency = $derived(wordFrequency(analyzed, { hideStopWords, minLength }));
  const phrases = $derived(phraseFrequency(analyzed).slice(0, 15));
  const visibleWords = $derived(showAll ? frequency.slice(0, 500) : frequency.slice(0, 25));
  const topCount = $derived(frequency[0]?.count ?? 1);

  const counters = $derived([
    { label: "Words", value: stats.words.toLocaleString() },
    { label: "Characters", value: stats.characters.toLocaleString() },
    { label: "Without spaces", value: stats.charactersNoSpaces.toLocaleString() },
    { label: "Sentences", value: stats.sentences.toLocaleString() },
    { label: "Paragraphs", value: stats.paragraphs.toLocaleString() },
    { label: "Lines", value: stats.lines.toLocaleString() },
    { label: "Reading time", value: formatDuration(stats.readingSeconds) },
    { label: "Speaking time", value: formatDuration(stats.speakingSeconds) },
  ]);

  async function openFiles(files: File[]): Promise<void> {
    const file = files[0];
    if (!file) return;
    try {
      if (file.size > 20 * 1024 * 1024) throw new Error("Choose a text file under 20 MB.");
      text = await file.text();
      error = "";
    } catch (issue) {
      error = errorMessage(issue);
    }
  }

  async function paste(): Promise<void> {
    try {
      text = await navigator.clipboard.readText();
      error = "";
    } catch {
      error = "Clipboard access was denied. Paste into the text box instead.";
    }
  }

  function exportCsv(): void {
    const rows = [["word", "count", "percent"], ...frequency.map((item) => [item.word, String(item.count), ((item.count / Math.max(1, stats.words)) * 100).toFixed(2)])];
    downloadBlob(rows.map((row) => row.map((cell) => (/[",\n]/.test(cell) ? `"${cell.replace(/"/g, '""')}"` : cell)).join(",")).join("\n"), "word-frequency.csv", "text/csv");
  }
</script>

<ToolWorkbench description="Count words, characters, sentences, and paragraphs, estimate reading and speaking time, check readability scores, and find your most repeated words and phrases. Text is analyzed in your browser and never uploaded.">
  <section class="wb-panel">
    <div class="wb-panel-heading">
      <span>Text</span>
      <span class="wb-spacer"></span>
      <button onclick={paste}><ClipboardPaste size={14} /> Paste</button>
      {#if text}
        <button onclick={() => (text = "")}><Eraser size={14} /> Clear</button>
      {:else}
        <button onclick={() => (text = SAMPLE)}>Load example</button>
      {/if}
    </div>
    <label class="visually-hidden" for="text-stats-input">Text to analyze</label>
    <textarea id="text-stats-input" class="wb-code text-input" bind:value={text} placeholder="Type or paste text here…"></textarea>
  </section>
  <FileDropZone compact title="Or open a text file" hint=".txt, .md, .csv, or any plain-text file. Files stay on your device." accept="text/*,.md,.markdown,.csv,.tsv,.json,.srt,.vtt,.log" onfiles={openFiles} />
  {#if error}<p class="wb-error" role="alert">{error}</p>{/if}

  <div class="counters" aria-live="polite">
    {#each counters as counter (counter.label)}
      <div class="counter">
        <span class="counter-value">{counter.value}</span>
        <span class="counter-label">{counter.label}</span>
      </div>
    {/each}
  </div>

  <div class="columns">
    <section class="wb-panel">
      <div class="wb-panel-heading">Readability</div>
      {#if stats.fleschReadingEase === null}
        <p class="wb-padded wb-muted wb-small">Add a few full sentences to see readability scores.</p>
      {:else}
        <dl class="wb-padded wb-detail-grid">
          <dt>Flesch reading ease</dt>
          <dd><strong>{stats.fleschReadingEase}</strong> <span class="wb-muted">· {readingEaseLabel(stats.fleschReadingEase)}</span></dd>
          <dt>Flesch–Kincaid grade</dt><dd>{stats.fleschKincaidGrade}</dd>
          <dt>Gunning fog</dt><dd>{stats.gunningFog}</dd>
          <dt>Coleman–Liau</dt><dd>{stats.colemanLiau}</dd>
          <dt>Words per sentence</dt><dd>{stats.averageSentenceLength}</dd>
          <dt>Letters per word</dt><dd>{stats.averageWordLength}</dd>
          <dt>Complex words</dt><dd>{(stats.complexWordRatio * 100).toFixed(1)}% <span class="wb-muted">(3+ syllables)</span></dd>
        </dl>
        <p class="wb-padded wb-small wb-muted note">Scores are designed for English. Grade levels approximate the US school years needed to follow the text.</p>
      {/if}
    </section>

    <section class="wb-panel">
      <div class="wb-panel-heading">Details</div>
      <dl class="wb-padded wb-detail-grid">
        <dt>Unique words</dt><dd>{stats.uniqueWords.toLocaleString()}{#if stats.words}<span class="wb-muted"> · {((stats.uniqueWords / stats.words) * 100).toFixed(0)}% of all words</span>{/if}</dd>
        <dt>Longest word</dt><dd class="wb-mono">{stats.longestWord || "—"}</dd>
        <dt>Syllables</dt><dd>{stats.syllables.toLocaleString()}</dd>
        <dt>Visible characters</dt><dd>{stats.graphemes.toLocaleString()} <span class="wb-muted">(emoji count as one)</span></dd>
        <dt>Size (UTF-8)</dt><dd>{formatBytes(stats.bytes)}</dd>
      </dl>
      <div class="limits">
        {#each LENGTH_LIMITS as limit (limit.label)}
          {@const used = limit.unit === "words" ? stats.words : stats.graphemes}
          {@const over = used > limit.limit}
          <div class="limit" class:over>
            <span>{limit.label}</span>
            <span class="wb-mono">{used.toLocaleString()} / {limit.limit.toLocaleString()}</span>
            <span class="bar" aria-hidden="true"><span style={`width: ${Math.min(100, (used / limit.limit) * 100)}%`}></span></span>
          </div>
        {/each}
      </div>
    </section>
  </div>

  <div class="columns">
    <section class="wb-panel">
      <div class="wb-panel-heading">
        <span>Word frequency</span>
        <span class="wb-small wb-muted">{frequency.length.toLocaleString()} words</span>
        <span class="wb-spacer"></span>
        <label class="wb-check wb-small"><input type="checkbox" bind:checked={hideStopWords} /> Hide common words</label>
        <label class="wb-check wb-small">Min length <input type="number" min="1" max="20" bind:value={minLength} class="min-length" /></label>
        <button onclick={exportCsv} disabled={!frequency.length}><Download size={14} /> CSV</button>
      </div>
      {#if visibleWords.length}
        <ol class="frequency">
          {#each visibleWords as item (item.word)}
            <li>
              <span class="word">{item.word}</span>
              <span class="bar" aria-hidden="true"><span style={`width: ${(item.count / topCount) * 100}%`}></span></span>
              <span class="count">{item.count}</span>
            </li>
          {/each}
        </ol>
        {#if frequency.length > 25}
          <button class="wb-link wb-small more" onclick={() => (showAll = !showAll)}>{showAll ? "Show top 25" : `Show more (${Math.min(frequency.length, 500)})`}</button>
        {/if}
      {:else}
        <p class="wb-padded wb-muted wb-small">No words yet.</p>
      {/if}
    </section>

    <section class="wb-panel">
      <div class="wb-panel-heading">Repeated phrases</div>
      {#if phrases.length}
        <ol class="frequency">
          {#each phrases as item (item.word)}
            <li><span class="word">{item.word}</span><span class="count">{item.count}×</span></li>
          {/each}
        </ol>
      {:else}
        <p class="wb-padded wb-muted wb-small">Two-word phrases that appear more than once show up here.</p>
      {/if}
    </section>
  </div>
</ToolWorkbench>

<style>
  .visually-hidden { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
  :global(.workbench) .text-input { border: 0; min-height: 14rem; display: block; font-family: var(--font-sans); font-size: .9rem; line-height: 1.7; }
  .counters { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 8.5rem), 1fr)); border: 1px solid var(--color-border); background: var(--color-border); gap: 1px; }
  .counter { display: flex; flex-direction: column; gap: .2rem; padding: .8rem 1rem; background: var(--color-bg-alt); }
  .counter-value { font-size: 1.35rem; font-weight: 600; font-variant-numeric: tabular-nums; }
  .counter-label { font-size: .75rem; color: var(--color-text-muted); }
  .columns { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 22rem), 1fr)); gap: 1rem; align-items: start; }
  .note { padding-top: 0; }
  .limits { display: flex; flex-direction: column; gap: .45rem; padding: .25rem 1rem 1rem; }
  .limit { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: .15rem .75rem; font-size: .8rem; color: var(--color-text-muted); }
  .limit .bar { grid-column: 1 / -1; }
  .limit.over { color: var(--color-error-text); }
  .bar { display: block; height: 4px; background: var(--color-bg); }
  .bar > span { display: block; height: 100%; background: var(--color-text-muted); }
  .limit.over .bar > span { background: var(--color-error-text); }
  .frequency { padding: .5rem 1rem; max-height: 28rem; overflow: auto; }
  .frequency li { display: grid; grid-template-columns: minmax(6rem, 10rem) minmax(0, 1fr) 3rem; align-items: center; gap: .75rem; padding: .25rem 0; font-size: .85rem; }
  .frequency .word { overflow-wrap: anywhere; }
  .frequency .count { text-align: right; font-variant-numeric: tabular-nums; color: var(--color-text-muted); }
  .frequency li:not(:has(.bar)) { grid-template-columns: minmax(0, 1fr) 3rem; }
  .min-length { width: 3.5rem !important; padding: .2rem .4rem !important; }
  .more { margin: 0 1rem 1rem; }
</style>
