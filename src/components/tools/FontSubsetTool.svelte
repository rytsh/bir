<script lang="ts">
  import wasmUrl from "harfbuzzjs/dist/harfbuzz-subset.wasm?url";
  import CopyButton from "../ui/CopyButton.svelte";
  import FileDropZone from "../ui/FileDropZone.svelte";
  import ToolWorkbench from "../ui/ToolWorkbench.svelte";
  import {
    CHARACTER_SETS,
    createSubsetter,
    detectFont,
    fontCodePoints,
    fontFamily,
    fontWeight,
    formatUnicodeRange,
    isItalic,
    parseUnicodeRange,
    selectCodePoints,
    unpackWoff,
    weightRange,
  } from "../../lib/font-subset.ts";
  import { downloadBlob, errorMessage, formatBytes } from "../../lib/workbench.ts";

  type OutputFormat = "woff2" | "ttf";

  interface LoadedFont {
    fileName: string;
    fileSize: number;
    bytes: Uint8Array;
    extension: "ttf" | "otf";
    family: string;
    weight: string;
    italic: boolean;
    codePoints: number[];
  }

  interface Output {
    bytes: Uint8Array;
    name: string;
    kept: number;
    css: string;
  }

  let font = $state.raw<LoadedFont | null>(null);
  let sets = $state<string[]>(["basic"]);
  let text = $state("");
  let range = $state("");
  let format = $state<OutputFormat>("woff2");
  let allFeatures = $state(false);
  let hinting = $state(false);
  let output = $state.raw<Output | null>(null);
  let previewFamily = $state("");
  let previewText = $state("The quick brown fox 0123456789 ğüşiöç");
  let busy = $state(false);
  let error = $state("");
  let previewFace: FontFace | undefined;
  let subsetter: ReturnType<typeof createSubsetter> | undefined;

  const selection = $derived.by((): { codes: number[]; missing: number; error: string } => {
    try {
      const wanted = new Set([...selectCodePoints(sets, text), ...parseUnicodeRange(range)]);
      if (!font) return { codes: [...wanted], missing: 0, error: "" };
      const codes = font.codePoints.filter((code) => wanted.has(code));
      return { codes, missing: wanted.size - codes.length, error: "" };
    } catch (issue) {
      return { codes: [], missing: 0, error: errorMessage(issue) };
    }
  });

  function clearOutput(): void {
    output = null;
    previewFamily = "";
    if (previewFace) document.fonts.delete(previewFace);
    previewFace = undefined;
  }

  $effect(() => clearOutput);

  $effect(() => {
    void [font, sets.length, text, range, format, allFeatures, hinting];
    clearOutput();
  });

  async function open([file]: File[]): Promise<void> {
    if (!file) return;
    busy = true;
    error = "";
    font = null;
    try {
      const source = new Uint8Array(await file.arrayBuffer());
      const kind = detectFont(source);
      if (!kind) throw new Error("This is not a font file. Open a TTF, OTF, WOFF, or WOFF2 file.");
      if (kind === "ttc") throw new Error("Font collections (.ttc) are not supported. Extract one font from it first.");
      const bytes = kind === "woff2" ? await (await import("woff2-encoder")).decompress(source) : kind === "woff" ? unpackWoff(source) : source;
      const weights = weightRange(bytes);
      font = {
        fileName: file.name.replace(/\.[^.]+$/, ""),
        fileSize: file.size,
        bytes,
        extension: detectFont(bytes) === "otf" ? "otf" : "ttf",
        family: fontFamily(bytes) || file.name.replace(/\.[^.]+$/, ""),
        weight: weights ? `${weights[0]} ${weights[1]}` : String(fontWeight(bytes)),
        italic: isItalic(bytes),
        codePoints: fontCodePoints(bytes),
      };
    } catch (issue) {
      error = errorMessage(issue);
    } finally {
      busy = false;
    }
  }

  async function loadSubsetter(): ReturnType<typeof createSubsetter> {
    const response = await fetch(wasmUrl);
    if (!response.ok) throw new Error("The font engine could not be loaded. Check your connection and try again.");
    return createSubsetter(await response.arrayBuffer());
  }

  async function build(): Promise<void> {
    if (!font) return;
    const source = font;
    const { codes } = selection;
    busy = true;
    error = "";
    clearOutput();
    try {
      subsetter ??= loadSubsetter();
      const subset = (await subsetter)(source.bytes, { codePoints: codes, allFeatures, hinting });
      const bytes = format === "woff2" ? await (await import("woff2-encoder")).compress(subset) : subset;
      const name = `${source.fileName}-subset.${format === "woff2" ? "woff2" : source.extension}`;
      const cssFormat = format === "woff2" ? "woff2" : source.extension === "otf" ? "opentype" : "truetype";
      const css = `@font-face {
  font-family: ${JSON.stringify(source.family)};
  src: url(${JSON.stringify(name)}) format("${cssFormat}");
  font-weight: ${source.weight};
  font-style: ${source.italic ? "italic" : "normal"};
  font-display: swap;
  unicode-range: ${formatUnicodeRange(codes)};
}`;
      const face = new FontFace(`Subset ${Date.now()}`, new Uint8Array(bytes));
      await face.load();
      document.fonts.add(face);
      previewFace = face;
      previewFamily = face.family;
      output = { bytes, name, kept: codes.length, css };
    } catch (issue) {
      subsetter = undefined;
      error = errorMessage(issue);
    } finally {
      busy = false;
    }
  }
</script>

<ToolWorkbench>
  <FileDropZone compact={!!font} title={font ? "Open another font" : "Open a font"} hint="TTF, OTF, WOFF, or WOFF2. The file stays on your device." accept=".ttf,.otf,.woff,.woff2" disabled={busy} onfiles={open} />
  {#if error}<p class="wb-error" role="alert">{error}</p>{/if}

  {#if font}
    <div class="wb-stats"><strong>{font.family}</strong><span>{formatBytes(font.fileSize)}</span><span>{font.codePoints.length.toLocaleString()} characters</span><span>Weight {font.weight.replace(" ", " to ")}</span></div>

    <section class="wb-panel">
      <div class="wb-panel-heading">Characters to keep</div>
      <div class="wb-padded choices">
        <div class="checks">{#each CHARACTER_SETS as set (set.id)}<label class="wb-check"><input type="checkbox" value={set.id} bind:group={sets} /> {set.label}</label>{/each}</div>
        <label class="wb-field">Characters used in this text<textarea rows="3" bind:value={text} placeholder="Paste the text that will use this font"></textarea></label>
        <label class="wb-field">Unicode ranges<input class="wb-mono" bind:value={range} placeholder="U+0400-04FF, U+20BA" spellcheck="false" /></label>
        {#if selection.error}<p class="wb-error">{selection.error}</p>
        {:else}<p class="wb-small wb-muted">{selection.codes.length.toLocaleString()} characters selected.{selection.missing ? ` ${selection.missing.toLocaleString()} more are not in this font.` : ""}</p>{/if}
      </div>
    </section>

    <div class="wb-toolbar">
      <label class="wb-check">Format <select bind:value={format}><option value="woff2">WOFF2 (smallest, for the web)</option><option value="ttf">{font.extension.toUpperCase()}</option></select></label>
      <label class="wb-check"><input type="checkbox" bind:checked={allFeatures} /> Keep all OpenType features</label>
      <label class="wb-check"><input type="checkbox" bind:checked={hinting} /> Keep hinting</label>
      <span class="wb-spacer"></span>
      <button class="primary" onclick={build} disabled={busy || !selection.codes.length}>{busy ? "Working…" : "Make font"}</button>
    </div>
  {/if}

  {#if output && font}
    {@const saved = Math.round((1 - output.bytes.length / font.fileSize) * 100)}
    <section class="wb-panel" aria-live="polite">
      <div class="wb-panel-heading"><strong>{formatBytes(output.bytes.length)}</strong><span>{saved > 0 ? `${saved}% smaller than the original` : "Not smaller than the original"}</span><span class="wb-spacer"></span><button onclick={() => output && downloadBlob(output.bytes, output.name, format === "woff2" ? "font/woff2" : `font/${font?.extension}`)}>Download {output.name}</button></div>
      <div class="wb-padded choices">
        <label class="wb-field">Preview text<input bind:value={previewText} /></label>
        <p class="preview" style:font-family={`"${previewFamily}", monospace`}>{previewText}</p>
        <p class="wb-small wb-muted">Characters that are not in the new font appear in a monospace font.</p>
      </div>
    </section>
    <section class="wb-panel"><div class="wb-panel-heading">CSS<span class="wb-spacer"></span><CopyButton text={output.css} /></div><pre class="wb-padded css">{output.css}</pre></section>
  {/if}
  <p class="wb-small wb-muted">Check that the font's license allows changes. To see every character in a font first, use <a class="underline" href="/text/glyphs/">Font Glyphs</a>.</p>
</ToolWorkbench>

<style>
  .choices { display: flex; flex-direction: column; gap: 1rem; }
  .choices p { margin: 0; }
  .checks { display: flex; flex-wrap: wrap; gap: .5rem 1.25rem; }
  .preview { font-size: 1.75rem; line-height: 1.4; overflow-wrap: anywhere; }
  .css { margin: 0; max-height: 20rem; overflow: auto; }
</style>
