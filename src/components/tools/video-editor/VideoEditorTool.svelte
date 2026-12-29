<script lang="ts">
  import { onMount } from "svelte";
  import { Download, FilePlus2, Image as ImageIcon, Mic, MonitorUp, Music, Pause, Play, Plus, Redo2, SkipBack, SkipForward, Square, Trash2, Type, Undo2, Upload, Video, X, ZoomIn } from "@lucide/svelte";
  import { formatBytes } from "../../../lib/workbench.ts";
  import Inspector from "./Inspector.svelte";
  import Preview from "./Preview.svelte";
  import Timeline from "./Timeline.svelte";
  import { SHAPES, TEXTS } from "./constants.ts";
  import { Editor } from "./editor.svelte.ts";
  import { clipEnd, formatTime, removeAsset } from "./project.ts";
  import type { ExportFormat, ExportQuality } from "./types.ts";

  const editor = new Editor();
  const FORMATS: { id: ExportFormat; label: string }[] = [
    { id: "mp4", label: "MP4 video" },
    { id: "webm", label: "WebM video" },
    { id: "gif", label: "Animated GIF" },
    { id: "wav", label: "Sound only (WAV)" },
    { id: "png", label: "Current frame (PNG)" },
    { id: "jpg", label: "Current frame (JPG)" },
  ];

  let ready = $state<boolean>(false);
  let tab = $state<"media" | "text" | "shapes">("media");
  let dropping = $state<boolean>(false);
  let fileInput = $state<HTMLInputElement>();
  let dialog = $state<HTMLDialogElement>();
  let format = $state<ExportFormat>("mp4");
  let quality = $state<ExportQuality>("high");
  let height = $state<number>(0);
  let result = $state.raw<{ url: string; name: string; size: number } | null>(null);
  let exportError = $state<string>("");

  const project = $derived(editor.project);
  const isStill = $derived(format === "png" || format === "jpg");
  const shortSide = $derived(Math.min(project.width, project.height));
  // Named by the shorter side, so a vertical 1080 × 1920 video is also 1080p.
  const heights = $derived([...new Set([shortSide, 2160, 1440, 1080, 720, 480, 360])].filter((value) => value <= Math.max(shortSide, 1080)).sort((a, b) => b - a));

  onMount(() => {
    void editor.restore().then(() => (ready = true));
    return () => {
      if (result) URL.revokeObjectURL(result.url);
      editor.destroy();
    };
  });

  $effect(() => {
    const current = editor.project;
    if (!ready || (!current.assets.length && !current.clips.length && !editor.past.length)) return;
    const timer = setTimeout(() => void editor.save(current), 800);
    return () => clearTimeout(timer);
  });

  function openExport(): void {
    editor.pause();
    height = shortSide;
    exportError = "";
    clearResult();
    dialog?.showModal();
  }

  function clearResult(): void {
    if (result) URL.revokeObjectURL(result.url);
    result = null;
  }

  async function runExport(): Promise<void> {
    clearResult();
    exportError = "";
    const blob = await editor.export({ format, quality, height: Math.round((height * project.height) / shortSide) });
    exportError = editor.message;
    if (!blob) return;
    const base = project.assets.find((asset) => asset.kind !== "image")?.name.replace(/\.[^.]+$/, "") ?? "video";
    result = { url: URL.createObjectURL(blob), name: `${base}-edited.${format}`, size: blob.size };
    save();
  }

  function save(): void {
    if (!result) return;
    const link = document.createElement("a");
    link.href = result.url;
    link.download = result.name;
    link.click();
  }

  function addShape(shape: (typeof SHAPES)[number]): void {
    const existing = project.assets.find((asset) => asset.name === `${shape.label}.svg`);
    if (existing) editor.addAsset(existing);
    else void editor.importFiles([new File([shape.svg], `${shape.label}.svg`, { type: "image/svg+xml" })], { time: editor.time });
  }

  function jump(direction: -1 | 1): void {
    const points = [0, ...project.clips.flatMap((clip) => [clip.start, clipEnd(clip)])].sort((a, b) => a - b);
    const next = direction > 0 ? points.find((point) => point > editor.time + 0.01) : points.findLast((point) => point < editor.time - 0.01);
    if (next !== undefined) editor.seek(next);
  }

  function onKeydown(event: KeyboardEvent): void {
    if (dialog?.open) return;
    const target = event.target instanceof HTMLElement ? event.target : null;
    if (target?.closest("textarea, select, input:not([type='range']):not([type='checkbox']), [contenteditable='true'], dialog")) return;
    const command = event.ctrlKey || event.metaKey;
    const key = event.key.toLowerCase();
    let handled = true;
    if (command && key === "z") event.shiftKey ? editor.redo() : editor.undo();
    else if (command && key === "y") editor.redo();
    else if (command && key === "d") editor.duplicate();
    else if (command || event.altKey) return;
    else if (event.code === "Space") {
      if (target?.closest("button, summary")) target.blur();
      editor.toggle();
    } else if (key === "s") editor.split();
    else if (key === "t") editor.addText({});
    else if (event.key === "Delete" || event.key === "Backspace") editor.remove(event.shiftKey);
    else if (event.key === "Escape") editor.selectedId = null;
    else if (event.key === "Home") editor.seek(0);
    else if (event.key === "End") editor.seek(editor.duration);
    else if ((event.key === "ArrowLeft" || event.key === "ArrowRight") && target?.getAttribute("type") !== "range") {
      editor.pause();
      editor.seek(editor.time + (event.key === "ArrowLeft" ? -1 : 1) * (event.shiftKey ? 1 : 1 / project.fps));
    } else handled = false;
    if (handled) event.preventDefault();
  }

  function onPaste(event: ClipboardEvent): void {
    if (event.target instanceof HTMLElement && event.target.closest("input, textarea")) return;
    const files = Array.from(event.clipboardData?.files ?? []);
    if (files.length) void editor.importFiles(files);
  }
</script>

<svelte:window onkeydown={onKeydown} onpaste={onPaste} />

<div
  class="editor"
  role="presentation"
  ondragover={(event) => { event.preventDefault(); if (event.dataTransfer?.types.includes("Files")) dropping = true; }}
  ondragleave={(event) => { if (!(event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget))) dropping = false; }}
  ondropcapture={() => (dropping = false)}
  ondrop={(event) => { event.preventDefault(); if (event.dataTransfer?.files.length) void editor.importFiles(Array.from(event.dataTransfer.files)); }}
>
  <input bind:this={fileInput} type="file" multiple hidden accept="video/*,audio/*,image/*,.mkv,.mov,.srt,.vtt" onchange={(event) => { void editor.importFiles(Array.from(event.currentTarget.files ?? [])); event.currentTarget.value = ""; }} />

  <div class="bar">
    <button class="primary" onclick={() => fileInput?.click()}><Upload size={14} /> Import</button>
    <button onclick={() => editor.undo()} disabled={!editor.past.length} title="Undo (Ctrl+Z)" aria-label="Undo"><Undo2 size={15} /></button>
    <button onclick={() => editor.redo()} disabled={!editor.future.length} title="Redo (Ctrl+Shift+Z)" aria-label="Redo"><Redo2 size={15} /></button>
    <button onclick={() => { if (!project.assets.length && !project.clips.length || confirm("Start a new project? The current one will be removed from this browser.")) void editor.reset(); }} title="New project" aria-label="New project"><FilePlus2 size={15} /></button>
    <span class="state">{editor.importing ? "Opening…" : editor.saveState === "saving" ? "Saving…" : editor.saveState === "saved" ? "Saved in this browser" : editor.saveState === "off" ? "Not saved: browser storage is full or blocked" : ""}</span>
    <span class="space"></span>
    <button class="primary" onclick={openExport} disabled={!editor.duration}><Download size={14} /> Export</button>
  </div>

  {#if editor.message && !dialog?.open}
    <div class="message" role="alert"><span>{editor.message}</span><button onclick={() => (editor.message = "")} aria-label="Dismiss"><X size={14} /></button></div>
  {/if}

  <div class="body">
    <aside class="library">
      <div class="tabs">
        <button class:on={tab === "media"} onclick={() => (tab = "media")}>Media</button>
        <button class:on={tab === "text"} onclick={() => (tab = "text")}>Text</button>
        <button class:on={tab === "shapes"} onclick={() => (tab = "shapes")}>Extras</button>
      </div>
      <div class="items">
        {#if tab === "media"}
          <div class="record">
            <button onclick={() => editor.record("screen")} disabled={editor.recording === "voice"}>{#if editor.recording === "screen"}<Square size={13} /> Stop{:else}<MonitorUp size={13} /> Screen{/if}</button>
            <button onclick={() => editor.record("voice")} disabled={editor.recording === "screen"} title="Records from the playhead while the project plays">{#if editor.recording === "voice"}<Square size={13} /> Stop{:else}<Mic size={13} /> Voice{/if}</button>
          </div>
          {#each project.assets as asset (asset.id)}
            <div class="asset" role="listitem" draggable="true" ondragstart={(event) => event.dataTransfer?.setData("text/asset", asset.id)}>
              <span class="thumb">
                {#if editor.previews[asset.id]?.thumbs?.length}<img src={editor.previews[asset.id]!.thumbs![0]!.url} alt="" draggable="false" />{:else if asset.kind === "image"}<ImageIcon size={14} />{:else if asset.kind === "video"}<Video size={14} />{:else}<Music size={14} />{/if}
              </span>
              <span class="about"><strong title={asset.name}>{asset.name}</strong><small>{asset.kind === "image" ? `${asset.width} × ${asset.height}` : formatTime(asset.duration)}</small></span>
              <button onclick={() => editor.addAsset(asset)} title="Add to the timeline" aria-label={`Add ${asset.name} to the timeline`}><Plus size={14} /></button>
              <button onclick={() => editor.change(removeAsset(project, asset.id))} title="Remove with its clips" aria-label={`Remove ${asset.name}`}><Trash2 size={13} /></button>
            </div>
          {:else}
            <button class="empty" onclick={() => fileInput?.click()}><Upload size={20} strokeWidth={1.5} /><span>Drop video, audio, images, or SRT subtitles here</span><small>Files stay on your device.</small></button>
          {/each}
        {:else if tab === "text"}
          {#each TEXTS as item (item.label)}<button class="row" onclick={() => editor.addText(item.style, item.transform)}><Type size={14} /> {item.label}</button>{/each}
          <p>Import an SRT or VTT file to add subtitles as editable text.</p>
        {:else}
          <button class="row" onclick={() => editor.addZoom()}><ZoomIn size={14} /> Zoom in on an area</button>
          <div class="shapes">{#each SHAPES as shape (shape.label)}<button onclick={() => addShape(shape)}><img src={`data:image/svg+xml,${encodeURIComponent(shape.svg)}`} alt="" />{shape.label}</button>{/each}</div>
        {/if}
      </div>
    </aside>

    <div class="center">
      <Preview {editor} />
      <div class="transport">
        <span class="time">{formatTime(editor.time, 2)} <small>/ {formatTime(editor.duration, 2)}</small></span>
        <button onclick={() => jump(-1)} disabled={!editor.duration} aria-label="Previous cut" title="Previous cut"><SkipBack size={15} /></button>
        <button class="play" onclick={() => editor.toggle()} disabled={!editor.duration} aria-label={editor.playing ? "Pause" : "Play"} title="Play or pause (Space)">{#if editor.playing}<Pause size={16} />{:else}<Play size={16} />{/if}</button>
        <button onclick={() => jump(1)} disabled={!editor.duration} aria-label="Next cut" title="Next cut"><SkipForward size={15} /></button>
        <span class="time right"><small>{project.width} × {project.height} · {project.fps} fps</small></span>
      </div>
    </div>

    <aside class="inspector"><Inspector {editor} /></aside>
  </div>

  <Timeline {editor} />

  {#if dropping}<div class="dropping">Drop to add to the project</div>{/if}

  <dialog bind:this={dialog} oncancel={(event) => { if (editor.exporting) event.preventDefault(); }} onclose={clearResult}>
    <h2>Export</h2>
    <fieldset disabled={Boolean(editor.exporting)}>
      <label>Format<select bind:value={format}>{#each FORMATS as item (item.id)}<option value={item.id}>{item.label}</option>{/each}</select></label>
      {#if format !== "wav"}
        <label>Resolution<select bind:value={height}>{#each heights as value (value)}{@const ratio = value / shortSide}<option {value}>{value}p ({Math.round(project.width * ratio)} × {Math.round(project.height * ratio)})</option>{/each}</select></label>
      {/if}
      {#if format === "mp4" || format === "webm"}
        <label>Quality<select bind:value={quality}><option value="low">Small file</option><option value="medium">Medium</option><option value="high">High</option><option value="very-high">Very high</option></select></label>
      {/if}
    </fieldset>
    {#if format === "gif"}<p>GIF files have no sound and grow quickly. Keep them short and at 480p or less.</p>{/if}
    {#if editor.exporting}
      <div class="progress"><progress value={editor.exporting.ratio} max="1"></progress><span>{editor.exporting.status}</span></div>
    {:else if exportError}
      <p class="error" role="alert">{exportError}</p>
    {:else if result}
      <p class="done">Ready: {result.name}, {formatBytes(result.size)}. <button class="link" onclick={save}>Download again</button></p>
    {/if}
    <div class="actions">
      {#if editor.exporting}<button onclick={() => editor.cancelExport()}>Cancel</button>
      {:else}<button onclick={() => dialog?.close()}>Close</button><button class="primary" onclick={runExport}>{isStill ? "Save frame" : "Export"}</button>{/if}
    </div>
  </dialog>
</div>

<style>
  .editor { position: relative; display: grid; grid-template-columns: minmax(0, 1fr); grid-template-rows: auto auto minmax(0, 1fr) minmax(11rem, 34%); min-width: 0; border: 1px solid var(--color-border); background: var(--color-bg-alt); color: var(--color-text); font-size: .8rem; }
  .bar { grid-row: 1; display: flex; align-items: center; gap: .25rem; padding: .4rem .5rem; border-bottom: 1px solid var(--color-border); }
  .message { grid-row: 2; display: flex; justify-content: space-between; align-items: center; padding: .25rem .25rem .25rem .75rem; background: var(--color-error-bg); color: var(--color-error-text); }
  .message button { color: inherit; }
  .body { grid-row: 3; display: grid; grid-template-columns: 13.5rem minmax(0, 1fr) 16.5rem; min-height: 0; }
  .editor > :global(.timeline) { grid-row: 4; }
  .space { flex: 1; }
  .state { margin-left: .5rem; color: var(--color-text-light); font-size: .7rem; }
  button { display: inline-flex; align-items: center; justify-content: center; gap: .35rem; padding: .4rem .55rem; }
  button:hover:not(:disabled) { background: var(--color-bg); }
  button:disabled { opacity: .35; cursor: not-allowed; }
  button:focus-visible { outline: 2px solid var(--color-accent); outline-offset: 1px; }
  .primary { background: var(--color-accent); color: var(--color-btn-text); font-weight: 500; padding-inline: .8rem; }
  .primary:hover:not(:disabled) { background: var(--color-accent-hover); }
  .library { display: flex; flex-direction: column; min-height: 0; border-right: 1px solid var(--color-border); }
  .inspector { min-height: 0; border-left: 1px solid var(--color-border); }
  .tabs { display: flex; border-bottom: 1px solid var(--color-border); }
  .tabs button { flex: 1; margin-bottom: -1px; border-bottom: 2px solid transparent; color: var(--color-text-muted); font-size: .75rem; }
  .tabs button:hover { background: none; color: var(--color-text); }
  .tabs .on { border-bottom-color: var(--color-accent); color: var(--color-text); }
  .items { flex: 1; min-height: 0; overflow-y: auto; display: flex; flex-direction: column; gap: .4rem; padding: .5rem; scrollbar-width: thin; }
  .items p { padding: .25rem; color: var(--color-text-muted); font-size: .7rem; line-height: 1.5; }
  .record { display: grid; grid-template-columns: 1fr 1fr; gap: .4rem; }
  .record button, .row, .shapes button { border: 1px solid var(--color-border); font-size: .75rem; }
  .row { justify-content: flex-start; padding: .55rem .6rem; }
  .shapes { display: grid; grid-template-columns: 1fr 1fr; gap: .4rem; }
  .shapes button { flex-direction: column; }
  .shapes img { height: 2.2rem; object-fit: contain; }
  .asset { display: flex; align-items: center; border: 1px solid var(--color-border); cursor: grab; }
  .asset:hover { border-color: var(--color-text-light); }
  .thumb { flex: none; display: grid; place-items: center; width: 3rem; height: 2.4rem; background: var(--color-bg); color: var(--color-text-muted); }
  .thumb img { width: 100%; height: 100%; object-fit: cover; }
  .about { flex: 1; min-width: 0; padding: 0 .4rem; font-size: .7rem; }
  .about strong { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 500; }
  .about small { color: var(--color-text-muted); }
  .asset button { padding: .3rem; color: var(--color-text-muted); }
  .empty { flex: 1; flex-direction: column; gap: .6rem; min-height: 9rem; border: 1px dashed var(--color-border); color: var(--color-text-muted); line-height: 1.5; }
  .center { display: flex; flex-direction: column; min-width: 0; min-height: 0; }
  .transport { display: flex; align-items: center; gap: .25rem; padding: .3rem .75rem; border-top: 1px solid var(--color-border); }
  .time { flex: 1; font: .75rem var(--font-mono); white-space: nowrap; }
  .time small { color: var(--color-text-muted); font-size: .7rem; }
  .right { text-align: right; }
  .play { background: var(--color-accent); color: var(--color-btn-text); padding: .45rem .8rem; }
  .play:hover:not(:disabled) { background: var(--color-accent-hover); }
  .dropping { position: absolute; inset: 0; z-index: 20; display: grid; place-items: center; border: 2px dashed var(--color-accent); background: color-mix(in srgb, var(--color-bg-alt) 85%, transparent); font-weight: 500; pointer-events: none; }
  dialog { width: min(26rem, calc(100vw - 2rem)); margin: auto; padding: 1.25rem; border: 1px solid var(--color-border); background: var(--color-bg-alt); color: var(--color-text); }
  dialog::backdrop { background: rgb(0 0 0 / .5); }
  dialog h2 { margin-bottom: 1rem; font-size: 1rem; font-weight: 600; }
  dialog fieldset { display: flex; flex-direction: column; gap: .75rem; }
  dialog label { display: flex; flex-direction: column; gap: .3rem; color: var(--color-text-muted); font-size: .75rem; }
  dialog select { padding: .5rem; border: 1px solid var(--color-border); background: var(--color-bg); color: var(--color-text); font-size: .8rem; }
  dialog p { margin-top: .9rem; color: var(--color-text-muted); font-size: .75rem; line-height: 1.5; overflow-wrap: anywhere; }
  dialog .error { padding: .6rem; background: var(--color-error-bg); color: var(--color-error-text); }
  .link { display: inline; padding: 0; text-decoration: underline; }
  .progress { margin-top: 1rem; font-size: .75rem; color: var(--color-text-muted); }
  progress { width: 100%; accent-color: var(--color-accent); }
  .actions { display: flex; justify-content: flex-end; gap: .5rem; margin-top: 1.25rem; }
  .actions button:not(.primary) { border: 1px solid var(--color-border); }
  @media (min-width: 1024px) { .editor { height: 100%; min-height: 36rem; } }
  @media (max-width: 1023px) {
    .editor { grid-template-rows: auto auto auto 20rem; }
    .body { grid-template-columns: minmax(0, 1fr); }
    .center { order: -1; height: 50vh; min-height: 16rem; }
    .library { max-height: 16rem; border-right: 0; border-top: 1px solid var(--color-border); }
    .inspector { max-height: 22rem; border-left: 0; border-top: 1px solid var(--color-border); overflow-y: auto; }
    .state, .right small { display: none; }
  }
</style>
