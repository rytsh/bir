<script lang="ts">
  import { Check, ClipboardPaste, Copy, Download, ScanText } from "@lucide/svelte";
  import FileDropZone from "../ui/FileDropZone.svelte";
  import ToolWorkbench from "../ui/ToolWorkbench.svelte";
  import { downloadBlob, errorMessage } from "../../lib/workbench.ts";

  interface Word { text: string; confidence: number; bbox: { x0: number; y0: number; x1: number; y1: number } }
  interface OcrResult { text: string; confidence: number; words: Word[]; width: number; height: number; seconds: number }

  const LANGUAGES = [
    { code: "eng", label: "English" },
    { code: "tur", label: "Turkish" },
    { code: "deu", label: "German" },
    { code: "fra", label: "French" },
    { code: "spa", label: "Spanish" },
    { code: "ita", label: "Italian" },
    { code: "nld", label: "Dutch" },
    { code: "por", label: "Portuguese" },
    { code: "pol", label: "Polish" },
    { code: "rus", label: "Russian" },
    { code: "ukr", label: "Ukrainian" },
    { code: "ara", label: "Arabic" },
    { code: "heb", label: "Hebrew" },
    { code: "hin", label: "Hindi" },
    { code: "chi_sim", label: "Chinese (Simplified)" },
    { code: "chi_tra", label: "Chinese (Traditional)" },
    { code: "jpn", label: "Japanese" },
    { code: "kor", label: "Korean" },
  ];

  let image = $state<{ url: string; name: string } | null>(null);
  let languages = $state<string[]>(["eng"]);
  let preprocess = $state<boolean>(true);
  let running = $state<boolean>(false);
  let progress = $state<{ status: string; value: number } | null>(null);
  let result = $state<OcrResult | null>(null);
  let text = $state<string>("");
  let showBoxes = $state<boolean>(true);
  let error = $state<string>("");
  let copied = $state<boolean>(false);

  $effect(() => {
    const onPaste = (event: ClipboardEvent): void => {
      const file = [...(event.clipboardData?.files ?? [])].find((item) => item.type.startsWith("image/"));
      if (file) {
        event.preventDefault();
        void load([file]);
      }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  });

  async function load(files: File[]): Promise<void> {
    const file = files[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      error = "Choose an image file such as PNG, JPEG, or WebP. For PDFs, use the OCR tab in the PDF tool.";
      return;
    }
    if (image) URL.revokeObjectURL(image.url);
    image = { url: URL.createObjectURL(file), name: file.name || "pasted image" };
    result = null;
    text = "";
    error = "";
    await recognize();
  }

  async function pasteImage(): Promise<void> {
    try {
      const items = await navigator.clipboard.read();
      for (const item of items) {
        const type = item.types.find((value) => value.startsWith("image/"));
        if (type) {
          await load([new File([await item.getType(type)], "clipboard.png", { type })]);
          return;
        }
      }
      error = "The clipboard does not contain an image. Copy a screenshot first, or press Ctrl+V on this page.";
    } catch {
      error = "Clipboard access was denied. Press Ctrl+V (⌘V) on this page instead.";
    }
  }

  /** Upscales small images and converts to grayscale, which helps Tesseract with screenshots. */
  async function prepared(url: string): Promise<{ source: HTMLCanvasElement | string; width: number; height: number }> {
    const element = new Image();
    element.src = url;
    await element.decode();
    if (!preprocess) return { source: url, width: element.naturalWidth, height: element.naturalHeight };
    const scale = element.naturalWidth < 1200 ? Math.min(3, 1600 / element.naturalWidth) : 1;
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(element.naturalWidth * scale);
    canvas.height = Math.round(element.naturalHeight * scale);
    const context = canvas.getContext("2d", { willReadFrequently: true })!;
    context.imageSmoothingQuality = "high";
    context.drawImage(element, 0, 0, canvas.width, canvas.height);
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
    let total = 0;
    for (let i = 0; i < pixels.data.length; i += 4) {
      const gray = 0.299 * pixels.data[i]! + 0.587 * pixels.data[i + 1]! + 0.114 * pixels.data[i + 2]!;
      pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = gray;
      total += gray;
    }
    // Dark-mode screenshots: light text on dark background reads better inverted.
    if (total / (pixels.data.length / 4) < 110) {
      for (let i = 0; i < pixels.data.length; i += 4) pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = 255 - pixels.data[i]!;
    }
    context.putImageData(pixels, 0, 0);
    return { source: canvas, width: element.naturalWidth, height: element.naturalHeight };
  }

  async function recognize(): Promise<void> {
    if (!image || !languages.length) return;
    running = true;
    error = "";
    progress = { status: "Loading the OCR engine", value: 0 };
    const started = performance.now();
    try {
      const { createWorker } = await import("tesseract.js");
      const worker = await createWorker(languages.join("+"), 1, {
        logger: (message: { status?: string; progress?: number }) => {
          if (message.status) progress = { status: message.status.replace(/^./, (char) => char.toUpperCase()), value: message.progress ?? 0 };
        },
      });
      const { source, width, height } = await prepared(image.url);
      const scale = typeof source === "string" ? 1 : width / source.width;
      const { data } = await worker.recognize(source, {}, { text: true, blocks: true });
      await worker.terminate();
      const words: Word[] = [];
      for (const block of (data as unknown as { blocks?: { paragraphs: { lines: { words: Word[] }[] }[] }[] }).blocks ?? []) {
        for (const paragraph of block.paragraphs) for (const line of paragraph.lines) for (const word of line.words) {
          words.push({ text: word.text, confidence: word.confidence, bbox: { x0: word.bbox.x0 * scale, y0: word.bbox.y0 * scale, x1: word.bbox.x1 * scale, y1: word.bbox.y1 * scale } });
        }
      }
      result = { text: data.text, confidence: data.confidence, words, width, height, seconds: (performance.now() - started) / 1000 };
      text = data.text.trim();
    } catch (issue) {
      error = `OCR failed: ${errorMessage(issue)}. The language data downloads on first use; check your connection.`;
    } finally {
      running = false;
      progress = null;
    }
  }

  function toggleLanguage(code: string): void {
    languages = languages.includes(code) ? languages.filter((item) => item !== code) : [...languages, code].slice(-3);
  }

  async function copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(text);
      copied = true;
      setTimeout(() => (copied = false), 1400);
    } catch {
      error = "Clipboard access was denied. Select the text and copy it manually.";
    }
  }

  const confidenceColor = (value: number): string => (value >= 85 ? "#16a34a" : value >= 60 ? "#ca8a04" : "#dc2626");
</script>

<ToolWorkbench description="Extract text from screenshots, photos, and scanned images with Tesseract OCR running in your browser. Paste an image with Ctrl+V, pick up to three languages, see which words were recognized with low confidence, and copy or download the text. Images are not uploaded; language data (2–15 MB) downloads once and is cached.">
  <FileDropZone title="Drop, choose, or paste an image" hint="PNG, JPEG, WebP, GIF, or BMP. Press Ctrl+V anywhere on this page to paste a screenshot." accept="image/*" disabled={running} onfiles={load} />

  <section class="wb-panel">
    <div class="wb-panel-heading">
      <span>Languages</span>
      <span class="wb-small wb-muted">up to 3 · {languages.length ? languages.map((code) => LANGUAGES.find((item) => item.code === code)?.label).join(" + ") : "choose at least one"}</span>
      <span class="wb-spacer"></span>
      <button class="wb-small" onclick={pasteImage} disabled={running}><ClipboardPaste size={13} /> Paste image</button>
    </div>
    <div class="wb-padded languages">
      {#each LANGUAGES as language (language.code)}
        <button class="wb-small" aria-pressed={languages.includes(language.code)} onclick={() => toggleLanguage(language.code)}>{language.label}</button>
      {/each}
    </div>
    <div class="wb-padded wb-toolbar options">
      <label class="wb-check wb-small"><input type="checkbox" bind:checked={preprocess} /> Enhance small or dark images</label>
      <span class="wb-spacer"></span>
      <button class="primary" onclick={recognize} disabled={!image || running || !languages.length}><ScanText size={15} /> {result ? "Run again" : "Extract text"}</button>
    </div>
  </section>

  {#if progress}
    <div class="wb-note" role="status">
      <div class="wb-small">{progress.status}…</div>
      <progress max="1" value={progress.value}></progress>
    </div>
  {/if}
  {#if error}<p class="wb-error" role="alert">{error}</p>{/if}

  {#if image}
    <div class="columns">
      <section class="wb-panel">
        <div class="wb-panel-heading">
          <span class="name">{image.name}</span>
          <span class="wb-spacer"></span>
          {#if result}<label class="wb-check wb-small"><input type="checkbox" bind:checked={showBoxes} /> Word boxes</label>{/if}
        </div>
        <div class="preview wb-checker">
          <img src={image.url} alt="Uploaded for text recognition" />
          {#if result && showBoxes}
            <svg viewBox={`0 0 ${result.width} ${result.height}`} preserveAspectRatio="none" aria-hidden="true">
              {#each result.words as word, index (index)}
                <rect x={word.bbox.x0} y={word.bbox.y0} width={word.bbox.x1 - word.bbox.x0} height={word.bbox.y1 - word.bbox.y0} fill="none" stroke={confidenceColor(word.confidence)} stroke-width={Math.max(1, result.width / 600)}><title>{word.text} ({Math.round(word.confidence)}%)</title></rect>
              {/each}
            </svg>
          {/if}
        </div>
        {#if result}
          <p class="wb-padded wb-small wb-muted legend">
            <span style="color:#16a34a">■</span> 85%+ <span style="color:#ca8a04">■</span> 60–85% <span style="color:#dc2626">■</span> under 60% confidence
          </p>
        {/if}
      </section>

      <section class="wb-panel">
        <div class="wb-panel-heading">
          <span>Text</span>
          {#if result}<span class="wb-small wb-muted">{Math.round(result.confidence)}% confidence · {result.words.length} words · {result.seconds.toFixed(1)} s</span>{/if}
          <span class="wb-spacer"></span>
          <button onclick={copy} disabled={!text}>{#if copied}<Check size={14} /> Copied{:else}<Copy size={14} /> Copy{/if}</button>
          <button onclick={() => downloadBlob(text, `${image!.name.replace(/\.[^.]+$/, "") || "ocr"}.txt`, "text/plain")} disabled={!text}><Download size={14} /> .txt</button>
        </div>
        <label class="visually-hidden" for="ocr-text">Recognized text</label>
        <textarea id="ocr-text" class="wb-code ocr-text" bind:value={text} placeholder={running ? "Recognizing…" : "Recognized text appears here. You can edit it before copying."}></textarea>
        {#if result && result.words.some((word) => word.confidence < 60)}
          <div class="wb-padded wb-small low">
            <span class="wb-muted">Check these words:</span>
            {#each result.words.filter((word) => word.confidence < 60).slice(0, 30) as word, index (index)}<code class="wb-mono">{word.text}</code>{/each}
          </div>
        {/if}
      </section>
    </div>
  {/if}

  <p class="wb-small wb-muted">
    Works best on sharp, high-contrast text. Handwriting is not supported. OCR for PDFs is in the <a class="wb-link" href="/pdf/">PDF tool</a>. Powered by <a class="wb-link" href="https://github.com/naptha/tesseract.js" target="_blank" rel="noopener noreferrer">tesseract.js</a> (Apache-2.0).
  </p>
</ToolWorkbench>

<style>
  .visually-hidden { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
  .languages { display: flex; flex-wrap: wrap; gap: .35rem; }
  :global(.workbench) .languages button { min-height: 2rem; padding: .2rem .6rem; }
  .options { padding-top: 0; }
  .columns { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 24rem), 1fr)); gap: 1rem; align-items: start; }
  .name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 18rem; }
  .preview { position: relative; line-height: 0; max-height: 36rem; overflow: auto; }
  .preview img { display: block; width: 100%; height: auto; }
  .preview svg { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
  .preview svg rect { pointer-events: all; }
  .legend { padding-top: .5rem; }
  :global(.workbench) .ocr-text { border: 0; display: block; min-height: 22rem; font-size: .85rem; }
  .low { display: flex; flex-wrap: wrap; gap: .35rem; align-items: center; border-top: 1px solid var(--color-border); }
  .low code { padding: 0 .3rem; background: var(--color-error-bg); color: var(--color-error-text); }
</style>
