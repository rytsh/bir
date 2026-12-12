<script lang="ts">
  import { tick } from "svelte";
  import { Check, ClipboardPaste, Copy, Download, FolderOpen, ScanText } from "@lucide/svelte";
  import type { Worker } from "tesseract.js";
  import ToolWorkbench from "../ui/ToolWorkbench.svelte";
  import { downloadBlob, errorMessage } from "../../lib/workbench.ts";

  interface Word { text: string; confidence: number; bbox: { x0: number; y0: number; x1: number; y1: number } }
  interface OcrResult { text: string; confidence: number; words: Word[]; width: number; height: number; seconds: number }
  interface Point { x: number; y: number }
  interface Region { left: number; top: number; width: number; height: number }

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
  let selecting = $state(false);
  let fileInput = $state<HTMLInputElement>();
  let dropping = $state(false);
  let region = $state<Region | null>(null);
  let selectionSurface = $state<HTMLDivElement>();
  let drag: { id: number; start: Point; previous: Region | null } | null = null;

  $effect(() => {
    const onPaste = (event: ClipboardEvent): void => {
      const file = [...(event.clipboardData?.files ?? [])].find((item) => item.type.startsWith("image/"));
      if (file) {
        event.preventDefault();
        void load([file]);
      }
    };
    window.addEventListener("paste", onPaste);
    return () => {
      window.removeEventListener("paste", onPaste);
      if (image) URL.revokeObjectURL(image.url);
    };
  });

  async function load(files: File[]): Promise<void> {
    const file = files[0];
    if (!file || running) return;
    if (!file.type.startsWith("image/")) {
      error = "Choose an image file such as PNG, JPEG, or WebP. For PDFs, use the OCR tab in the PDF tool.";
      return;
    }
    if (image) URL.revokeObjectURL(image.url);
    image = { url: URL.createObjectURL(file), name: file.name || "pasted image" };
    result = null;
    clearRegion();
    text = "";
    error = "";
    await recognize();
  }

  function clearRegion(): void {
    region = null;
    selecting = false;
    drag = null;
  }

  async function selectRegion(): Promise<void> {
    selecting = !selecting;
    if (selecting) {
      await tick();
      selectionSurface?.focus({ preventScroll: true });
    }
  }

  const clamp = (value: number, max = 1): number => Math.max(0, Math.min(max, value));

  function pointerPoint(event: PointerEvent): Point {
    const bounds = (event.currentTarget as HTMLDivElement).getBoundingClientRect();
    return { x: clamp((event.clientX - bounds.left) / bounds.width), y: clamp((event.clientY - bounds.top) / bounds.height) };
  }

  function startSelection(event: PointerEvent): void {
    if (drag || event.button !== 0) return;
    const start = pointerPoint(event);
    drag = { id: event.pointerId, start, previous: region };
    (event.currentTarget as HTMLDivElement).setPointerCapture(event.pointerId);
  }

  function moveSelection(event: PointerEvent): void {
    if (drag?.id !== event.pointerId) return;
    const end = pointerPoint(event);
    const { start } = drag;
    region = { left: Math.min(start.x, end.x), top: Math.min(start.y, end.y), width: Math.abs(end.x - start.x), height: Math.abs(end.y - start.y) };
  }

  function endSelection(event: PointerEvent, cancelled = false): void {
    if (drag?.id !== event.pointerId) return;
    if (!cancelled) moveSelection(event);
    if (cancelled || !region || region.width < 0.005 || region.height < 0.005) region = drag.previous;
    drag = null;
  }

  function moveSelectionWithKeys(event: KeyboardEvent): void {
    if (event.key === "Escape") {
      selecting = false;
      return;
    }
    const directions: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    const direction = directions[event.key];
    if (!direction) return;
    event.preventDefault();
    const [x, y] = direction.map((axis) => axis * 0.02);
    const current = region ?? { left: 0.25, top: 0.25, width: 0.5, height: 0.5 };
    region = event.shiftKey
      ? { ...current, width: clamp(Math.max(0.005, current.width + x), 1 - current.left), height: clamp(Math.max(0.005, current.height + y), 1 - current.top) }
      : { ...current, left: clamp(current.left + x, 1 - current.width), top: clamp(current.top + y, 1 - current.height) };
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
  async function prepared(url: string, area: Region | null, enhance: boolean) {
    const element = new Image();
    element.src = url;
    await element.decode();
    const { naturalWidth: width, naturalHeight: height } = element;
    const left = area ? Math.min(width - 1, Math.floor(area.left * width)) : 0;
    const top = area ? Math.min(height - 1, Math.floor(area.top * height)) : 0;
    const cropWidth = area ? Math.max(1, Math.min(width, Math.ceil((area.left + area.width) * width)) - left) : width;
    const cropHeight = area ? Math.max(1, Math.min(height, Math.ceil((area.top + area.height) * height)) - top) : height;
    if (!enhance && !area) return { source: url, width, height, left, top, scaleX: 1, scaleY: 1 };
    const scale = enhance && cropWidth < 1200 ? Math.min(3, 1600 / cropWidth) : 1;
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(cropWidth * scale);
    canvas.height = Math.round(cropHeight * scale);
    const context = canvas.getContext("2d", { willReadFrequently: true })!;
    context.imageSmoothingQuality = "high";
    context.drawImage(element, left, top, cropWidth, cropHeight, 0, 0, canvas.width, canvas.height);
    const preparedImage = { source: canvas, width, height, left, top, scaleX: cropWidth / canvas.width, scaleY: cropHeight / canvas.height };
    if (!enhance) return preparedImage;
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
    return preparedImage;
  }

  async function recognize(): Promise<void> {
    if (!image || running || drag || !languages.length) return;
    const { url } = image;
    const area = region;
    const enhance = preprocess;
    selecting = false;
    let worker: Worker | undefined;
    running = true;
    error = "";
    progress = { status: "Loading the OCR engine", value: 0 };
    const started = performance.now();
    try {
      const { createWorker } = await import("tesseract.js");
      worker = await createWorker(languages.join("+"), 1, {
        logger: (message: { status?: string; progress?: number }) => {
          if (message.status) progress = { status: message.status.replace(/^./, (char) => char.toUpperCase()), value: message.progress ?? 0 };
        },
      });
      const { source, width, height, left, top, scaleX, scaleY } = await prepared(url, area, enhance);
      const { data } = await worker.recognize(source, {}, { text: true, blocks: true });
      const words: Word[] = [];
      for (const block of (data as unknown as { blocks?: { paragraphs: { lines: { words: Word[] }[] }[] }[] }).blocks ?? []) {
        for (const paragraph of block.paragraphs) for (const line of paragraph.lines) for (const word of line.words) {
          words.push({ text: word.text, confidence: word.confidence, bbox: { x0: left + word.bbox.x0 * scaleX, y0: top + word.bbox.y0 * scaleY, x1: left + word.bbox.x1 * scaleX, y1: top + word.bbox.y1 * scaleY } });
        }
      }
      result = { text: data.text, confidence: data.confidence, words, width, height, seconds: (performance.now() - started) / 1000 };
      text = data.text.trim();
    } catch (issue) {
      error = `OCR failed: ${errorMessage(issue)}. The language data downloads on first use; check your connection.`;
    } finally {
      await worker?.terminate().catch(() => {});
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

<ToolWorkbench>
  <section class="wb-panel image-settings" class:dropping aria-label="Image and languages"
    ondragover={(event) => {
      if (!event.dataTransfer?.types.includes("Files")) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = running ? "none" : "copy";
      dropping = !running;
    }}
    ondragleave={(event) => {
      if (!(event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget))) dropping = false;
    }}
    ondrop={(event) => {
      event.preventDefault();
      dropping = false;
      void load(Array.from(event.dataTransfer?.files ?? []));
    }}>
    <div class="wb-panel-heading">
      <span>Languages</span>
      <span class="wb-small wb-muted">up to 3 · {languages.length ? languages.map((code) => LANGUAGES.find((item) => item.code === code)?.label).join(" + ") : "choose at least one"}</span>
      <span class="wb-spacer"></span>
      <button class="wb-small" onclick={() => fileInput?.click()} disabled={running}><FolderOpen size={13} /> Choose file</button>
      <input type="file" accept="image/*" hidden bind:this={fileInput} onchange={(event) => {
        const files = Array.from(event.currentTarget.files ?? []);
        event.currentTarget.value = "";
        void load(files);
      }} />
      <button class="wb-small" onclick={pasteImage} disabled={running}><ClipboardPaste size={13} /> Paste image</button>
    </div>
    <div class="wb-padded languages">
      {#each LANGUAGES as language (language.code)}
        <button class="wb-small" aria-pressed={languages.includes(language.code)} onclick={() => toggleLanguage(language.code)}>{language.label}</button>
      {/each}
    </div>
    <div class="wb-padded wb-toolbar options">
      <label class="wb-check wb-small"><input type="checkbox" bind:checked={preprocess} /> Enhance small or dark images</label>
      <span class="wb-small wb-muted">{dropping ? "Release to open image" : "Drop an image here"}</span>
      <span class="wb-spacer"></span>
      <button class="primary" onclick={recognize} disabled={!image || running || !languages.length}><ScanText size={15} /> {region ? "Extract selection" : result ? "Run again" : "Extract text"}</button>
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
          <button class="wb-small" aria-pressed={selecting} onclick={selectRegion} disabled={running}>{selecting ? "Done selecting" : "Select area"}</button>
          {#if region}<button class="wb-small" onclick={clearRegion} disabled={running}>Clear selection</button>{/if}
          {#if result}<label class="wb-check wb-small"><input type="checkbox" bind:checked={showBoxes} /> Word boxes</label>{/if}
        </div>
        <div class="preview wb-checker">
          <div class="image-stage">
          <img src={image.url} alt="Uploaded for text recognition" draggable="false" />
          {#if result && showBoxes && !selecting}
            <svg viewBox={`0 0 ${result.width} ${result.height}`} preserveAspectRatio="none" aria-hidden="true">
              {#each result.words as word, index (index)}
                <rect x={word.bbox.x0} y={word.bbox.y0} width={word.bbox.x1 - word.bbox.x0} height={word.bbox.y1 - word.bbox.y0} fill="none" stroke={confidenceColor(word.confidence)} stroke-width={Math.max(1, result.width / 600)}><title>{word.text} ({Math.round(word.confidence)}%)</title></rect>
              {/each}
            </svg>
          {/if}
          {#if region}
            <div class="selection" aria-hidden="true" style:left={`${region.left * 100}%`} style:top={`${region.top * 100}%`} style:width={`${region.width * 100}%`} style:height={`${region.height * 100}%`}></div>
          {/if}
          {#if selecting}
            <div class="selection-surface" bind:this={selectionSurface} role="group" tabindex="0" aria-label="Image area selection" aria-describedby="ocr-selection-hint"
              onpointerdown={startSelection} onpointermove={moveSelection} onpointerup={endSelection}
              onpointercancel={(event) => endSelection(event, true)} onlostpointercapture={(event) => endSelection(event, true)}
              onkeydown={moveSelectionWithKeys}></div>
          {/if}
          </div>
        </div>
        {#if selecting}<p id="ocr-selection-hint" class="wb-padded wb-small wb-muted">Drag to select an area. Use arrow keys to move it, or Shift + arrow keys to resize.</p>{/if}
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
  .image-settings.dropping { outline: 2px dashed var(--color-accent); outline-offset: -3px; }
  .columns { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 24rem), 1fr)); gap: 1rem; align-items: start; }
  .name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 18rem; }
  .preview { position: relative; line-height: 0; max-height: 36rem; overflow: auto; }
  .image-stage { position: relative; overflow: hidden; }
  .preview img { display: block; width: 100%; height: auto; }
  .preview svg { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
  .preview svg rect { pointer-events: all; }
  .selection { position: absolute; outline: 2px solid #fff; outline-offset: -2px; box-shadow: inset 0 0 0 3px #162538, 0 0 0 350vmax rgb(15 23 42 / .36); pointer-events: none; }
  .selection-surface { position: absolute; inset: 0; cursor: crosshair; touch-action: none; }
  .selection-surface:focus-visible { outline: 2px solid #fff; outline-offset: -4px; }
  .legend { padding-top: .5rem; }
  :global(.workbench) .ocr-text { border: 0; display: block; min-height: 22rem; font-size: .85rem; }
  .low { display: flex; flex-wrap: wrap; gap: .35rem; align-items: center; border-top: 1px solid var(--color-border); }
  .low code { padding: 0 .3rem; background: var(--color-error-bg); color: var(--color-error-text); }
</style>
