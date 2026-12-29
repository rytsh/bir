<script lang="ts">
  import { AudioLines, ChevronDown, ChevronUp, Copy, Eye, EyeOff, FoldHorizontal, Image, Lock, LockOpen, Magnet, Music, Plus, Scissors, Trash2, Type, Video, Volume2, VolumeX, ZoomIn, ZoomOut } from "@lucide/svelte";
  import type { Editor } from "./editor.svelte.ts";
  import { PEAKS_PER_SECOND } from "./media.ts";
  import { clamp, clipEnd, closeGaps, createTrack, formatTime, freeStart, isFree, rulerStep, snap, snapPoints, trackKindOf, trimClip, updateClip } from "./project.ts";
  import type { Clip, Track, TrackKind } from "./types.ts";

  let { editor }: { editor: Editor } = $props();

  const HEADER = 104;
  const RULER = 26;

  let scroller = $state<HTMLDivElement>();
  let viewWidth = $state<number>(800);
  let scrollLeft = $state<number>(0);
  let zoom = $state<number | null>(null);
  let snapping = $state<boolean>(true);
  let snapLine = $state<number | null>(null);

  const project = $derived(editor.project);
  const fitScale = $derived(clamp((viewWidth - HEADER - 80) / Math.max(editor.duration, 5), 0.5, 200));
  const pps = $derived(zoom ?? fitScale);
  const contentWidth = $derived(Math.max(viewWidth - HEADER, editor.duration * pps + 400));
  const step = $derived(rulerStep(pps));
  const ticks = $derived.by(() => {
    const first = Math.max(0, Math.floor(scrollLeft / pps / step));
    const count = Math.ceil(viewWidth / pps / step) + 2;
    return Array.from({ length: count }, (_, index) => (first + index) * step);
  });

  const heightOf = (track: Track): number => (track.kind === "audio" ? 46 : 54);
  const names = $derived.by(() => {
    const visual = project.tracks.filter((track) => track.kind === "visual").toReversed();
    const audio = project.tracks.filter((track) => track.kind === "audio");
    return new Map([...visual.map((track, index) => [track.id, `V${index + 1}`] as const), ...audio.map((track, index) => [track.id, `A${index + 1}`] as const)]);
  });

  // Keeps the playhead in view while playing.
  $effect(() => {
    if (!editor.playing || !scroller) return;
    const x = editor.time * pps;
    const visible = scroller.clientWidth - HEADER;
    if (x < scroller.scrollLeft || x > scroller.scrollLeft + visible - 40) scroller.scrollLeft = Math.max(0, x - 60);
  });

  function setZoom(value: number, anchor = editor.time): void {
    const next = clamp(value, 0.5, 400);
    const offset = scroller ? anchor * pps - scroller.scrollLeft : 0;
    zoom = next;
    requestAnimationFrame(() => {
      if (scroller) scroller.scrollLeft = Math.max(0, anchor * next - offset);
    });
  }

  function timeAt(event: { clientX: number }): number {
    const rect = scroller!.getBoundingClientRect();
    return Math.max(0, (event.clientX - rect.left - HEADER + scroller!.scrollLeft) / pps);
  }

  function track(move: (event: PointerEvent) => void): void {
    const stop = (): void => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", stop);
      window.removeEventListener("pointercancel", stop);
      snapLine = null;
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", stop);
    window.addEventListener("pointercancel", stop);
  }

  function snapTime(value: number, clipId: string, off: boolean): number {
    if (!snapping || off) return value;
    return snap(value, snapPoints(project, clipId, editor.time), 8 / pps);
  }

  function scrub(event: PointerEvent): void {
    if (event.button !== 0) return;
    event.preventDefault();
    editor.pause();
    editor.seek(timeAt(event));
    track((next) => editor.seek(timeAt(next)));
  }

  function dragClip(event: PointerEvent, clip: Clip, locked: boolean): void {
    if (event.button !== 0) return;
    event.stopPropagation();
    editor.selectedId = clip.id;
    if (locked) return;
    const grab = timeAt(event) - clip.start;
    const startX = event.clientX;
    const startY = event.clientY;
    const group = `drag-${event.timeStamp}`;
    let moving = false;
    track((next) => {
      if (!moving && Math.hypot(next.clientX - startX, next.clientY - startY) < 4) return;
      moving = true;
      const current = editor.project.clips.find((item) => item.id === clip.id);
      if (!current) return;
      const under = document.elementsFromPoint(next.clientX, next.clientY).find((element): element is HTMLElement => element instanceof HTMLElement && Boolean(element.dataset.track));
      const target = editor.project.tracks.find((item) => item.id === under?.dataset.track && !item.locked && item.kind === trackKindOf(clip.kind));
      const trackId = target?.id ?? current.trackId;
      const wanted = Math.max(0, timeAt(next) - grab);
      let start = snapTime(wanted, clip.id, next.altKey);
      if (start === wanted) start = snapTime(wanted + clip.duration, clip.id, next.altKey) - clip.duration;
      snapLine = start === wanted ? null : [start, start + clip.duration].find((edge) => snapPoints(editor.project, clip.id, editor.time).some((point) => Math.abs(point - edge) < 1e-6)) ?? null;
      start = isFree(editor.project.clips, trackId, start, clip.duration, clip.id) ? start : freeStart(editor.project.clips, trackId, start, clip.duration, clip.id);
      if (start === current.start && trackId === current.trackId) return;
      editor.change(updateClip(editor.project, clip.id, { start, trackId }), group);
    });
  }

  function dragEdge(event: PointerEvent, clip: Clip, edge: "start" | "end"): void {
    if (event.button !== 0) return;
    event.stopPropagation();
    event.preventDefault();
    editor.selectedId = clip.id;
    const group = `trim-${event.timeStamp}`;
    track((next) => {
      const wanted = timeAt(next);
      const time = snapTime(wanted, clip.id, next.altKey);
      snapLine = time === wanted ? null : time;
      editor.change(trimClip(editor.project, clip.id, edge, time), group);
    });
  }

  function drop(event: DragEvent, trackId?: string): void {
    event.preventDefault();
    event.stopPropagation();
    const place = { trackId, time: timeAt(event) };
    const asset = project.assets.find((item) => item.id === event.dataTransfer?.getData("text/asset"));
    if (asset) editor.addAsset(asset, place);
    else if (event.dataTransfer?.files.length) void editor.importFiles(Array.from(event.dataTransfer.files), place);
  }

  function updateTrack(id: string, change: Partial<Track>): void {
    editor.change({ ...project, tracks: project.tracks.map((item) => (item.id === id ? { ...item, ...change } : item)) });
  }

  function addTrack(kind: TrackKind): void {
    const added = createTrack(kind);
    editor.change({ ...project, tracks: kind === "visual" ? [added, ...project.tracks] : [...project.tracks, added] });
  }

  function moveTrack(index: number, by: number): void {
    const tracks = [...project.tracks];
    const other = tracks[index + by];
    if (!other || other.kind !== tracks[index]!.kind) return;
    [tracks[index], tracks[index + by]] = [other, tracks[index]!];
    editor.change({ ...project, tracks });
  }

  function removeTrack(item: Track): void {
    editor.change({ ...project, tracks: project.tracks.filter((other) => other.id !== item.id), clips: project.clips.filter((clip) => clip.trackId !== item.id) });
  }

  function onWheel(event: WheelEvent): void {
    if (!event.ctrlKey && !event.metaKey) return;
    event.preventDefault();
    setZoom(pps * Math.exp(-event.deltaY / 300), timeAt(event));
  }

  function wave(node: HTMLCanvasElement, values: { clip: Clip; peaks: number[]; width: number }) {
    const draw = ({ clip, peaks, width }: typeof values): void => {
      const pixels = Math.max(1, Math.min(4000, Math.round(width)));
      node.width = pixels;
      node.height = 32;
      const ctx = node.getContext("2d")!;
      ctx.fillStyle = "rgb(255 255 255 / .75)";
      for (let x = 0; x < pixels; x += 3) {
        const from = Math.floor((clip.offset + (x / pixels) * clip.duration * clip.speed) * PEAKS_PER_SECOND);
        const to = Math.max(from + 1, Math.floor((clip.offset + ((x + 3) / pixels) * clip.duration * clip.speed) * PEAKS_PER_SECOND));
        let peak = 0;
        for (let index = from; index < to; index++) peak = Math.max(peak, peaks[index] ?? 0);
        const size = Math.max(1, peak * Math.min(1, clip.volume) * 30);
        ctx.fillRect(x, 16 - size / 2, 2, size);
      }
    };
    draw(values);
    return { update: draw };
  }

  function thumbsFor(clip: Clip, width: number): { x: number; url: string }[] {
    const thumbs = editor.previews[clip.assetId ?? ""]?.thumbs;
    if (!thumbs?.length) return [];
    const asset = project.assets.find((item) => item.id === clip.assetId);
    const size = Math.max(30, 52 * ((asset?.width ?? 16) / (asset?.height || 9)));
    return Array.from({ length: Math.min(80, Math.ceil(width / size)) }, (_, index) => {
      const time = clip.offset + ((index * size) / width) * clip.duration * clip.speed;
      const best = thumbs.reduce((near, item) => (Math.abs(item.time - time) < Math.abs(near.time - time) ? item : near));
      return { x: index * size, url: best.url };
    });
  }
</script>

<section class="timeline" aria-label="Timeline">
  <div class="tools">
    <button onclick={() => editor.split()} disabled={!editor.duration} title="Split at the playhead (S)"><Scissors size={14} /> Split</button>
    <button onclick={() => editor.duplicate()} disabled={!editor.selected} title="Duplicate (Ctrl+D)" aria-label="Duplicate"><Copy size={14} /></button>
    <button onclick={() => editor.remove()} disabled={!editor.selected} title="Delete (Del)" aria-label="Delete"><Trash2 size={14} /></button>
    <button onclick={() => editor.remove(true)} disabled={!editor.selected} title="Delete and close the gap (Shift+Del)" aria-label="Delete and close the gap"><FoldHorizontal size={14} /></button>
    {#if editor.selected?.kind === "video" && project.assets.find((asset) => asset.id === editor.selected?.assetId)?.hasAudio}
      <button onclick={() => editor.detachAudio()} title="Move the sound to its own clip"><AudioLines size={14} /> Detach audio</button>
    {/if}
    <span class="space"></span>
    <button aria-pressed={snapping} class:on={snapping} onclick={() => (snapping = !snapping)} title="Snap to clips and the playhead. Hold Alt to turn off while dragging." aria-label="Snapping"><Magnet size={14} /></button>
    <button onclick={() => setZoom(pps / 1.4)} aria-label="Zoom out"><ZoomOut size={14} /></button>
    <button onclick={() => (zoom = null)} disabled={zoom === null} title="Show the whole project">Fit</button>
    <button onclick={() => setZoom(pps * 1.4)} aria-label="Zoom in" title="Zoom in (Ctrl+scroll)"><ZoomIn size={14} /></button>
  </div>

  <div class="scroller" bind:this={scroller} bind:clientWidth={viewWidth} onscroll={(event) => (scrollLeft = event.currentTarget.scrollLeft)} onwheel={onWheel} role="presentation" ondragover={(event) => event.preventDefault()} ondrop={(event) => drop(event)}>
    <div class="content" style:width="{HEADER + contentWidth}px">
      <div class="ruler" style:height="{RULER}px">
        <div class="corner" style:width="{HEADER}px"></div>
        <div class="ticks" role="presentation" onpointerdown={scrub}>
          {#each ticks as tick (tick)}<span style:left="{tick * pps}px">{formatTime(tick, step < 1 ? 1 : 0)}</span>{/each}
        </div>
      </div>

      {#each project.tracks as item, index (item.id)}
        <div class="track" class:dim={item.hidden || (item.kind === "audio" && item.muted)} style:height="{heightOf(item)}px">
          <div class="head" style:width="{HEADER}px">
            <strong>{names.get(item.id)}</strong>
            <span class="head-buttons">
              {#if item.kind === "visual"}
                <button onclick={() => updateTrack(item.id, { hidden: !item.hidden })} title={item.hidden ? "Show track" : "Hide track"} aria-label={item.hidden ? "Show track" : "Hide track"}>{#if item.hidden}<EyeOff size={13} />{:else}<Eye size={13} />{/if}</button>
              {/if}
              <button onclick={() => updateTrack(item.id, { muted: !item.muted })} title={item.muted ? "Unmute track" : "Mute track"} aria-label={item.muted ? "Unmute track" : "Mute track"}>{#if item.muted}<VolumeX size={13} />{:else}<Volume2 size={13} />{/if}</button>
              <button onclick={() => updateTrack(item.id, { locked: !item.locked })} title={item.locked ? "Unlock track" : "Lock track"} aria-label={item.locked ? "Unlock track" : "Lock track"}>{#if item.locked}<Lock size={13} />{:else}<LockOpen size={13} />{/if}</button>
              <button onclick={() => moveTrack(index, -1)} disabled={project.tracks[index - 1]?.kind !== item.kind} title="Move up" aria-label="Move track up"><ChevronUp size={13} /></button>
              <button onclick={() => moveTrack(index, 1)} disabled={project.tracks[index + 1]?.kind !== item.kind} title="Move down" aria-label="Move track down"><ChevronDown size={13} /></button>
              {#if project.clips.some((clip) => clip.trackId === item.id)}
                <button onclick={() => editor.change(closeGaps(project, item.id))} disabled={item.locked} title="Close all gaps" aria-label="Close all gaps"><FoldHorizontal size={13} /></button>
              {:else}
                <button onclick={() => removeTrack(item)} disabled={project.tracks.filter((other) => other.kind === item.kind).length < 2} title="Remove track" aria-label="Remove track"><Trash2 size={13} /></button>
              {/if}
            </span>
          </div>
          <div class="lane" class:locked={item.locked} data-track={item.id} role="presentation" onpointerdown={(event) => { editor.selectedId = null; scrub(event); }} ondragover={(event) => event.preventDefault()} ondrop={(event) => drop(event, item.id)}>
            {#each project.clips.filter((clip) => clip.trackId === item.id) as clip (clip.id)}
              {@const width = Math.max(4, clip.duration * pps)}
              {@const peaks = editor.previews[clip.assetId ?? ""]?.peaks}
              <div
                class="clip {clip.kind}"
                class:selected={editor.selectedId === clip.id}
                style:left="{clip.start * pps}px"
                style:width="{width}px"
                role="button"
                tabindex="0"
                aria-label="{clip.name}, {formatTime(clip.start)} to {formatTime(clipEnd(clip))}"
                onpointerdown={(event) => dragClip(event, clip, item.locked)}
                onkeydown={(event) => { if (event.key === "Enter") editor.selectedId = clip.id; }}
              >
                {#if clip.kind === "video"}
                  <span class="thumbs">{#each thumbsFor(clip, width) as thumb (thumb.x)}<img src={thumb.url} alt="" draggable="false" style:left="{thumb.x}px" />{/each}</span>
                {/if}
                {#if peaks?.length && (clip.kind === "audio" || clip.volume > 0)}<canvas class="wave" class:low={clip.kind === "video"} use:wave={{ clip, peaks, width }}></canvas>{/if}
                <span class="label">
                  {#if clip.kind === "video"}<Video size={11} />{:else if clip.kind === "audio"}<Music size={11} />{:else if clip.kind === "image"}<Image size={11} />{:else if clip.kind === "zoom"}<ZoomIn size={11} />{:else}<Type size={11} />{/if}
                  {clip.text ? clip.text.content.split("\n")[0] : clip.name}{clip.speed !== 1 ? ` · ${clip.speed}×` : ""}
                </span>
                {#if clip.fadeIn > 0}<span class="fade in" style:width="{clip.fadeIn * pps}px"></span>{/if}
                {#if clip.fadeOut > 0}<span class="fade out" style:width="{clip.fadeOut * pps}px"></span>{/if}
                {#each clip.keyframes as frame (frame.time)}<span class="key" style:left="{frame.time * pps}px"></span>{/each}
                {#if !item.locked}
                  <span class="edge start" role="presentation" onpointerdown={(event) => dragEdge(event, clip, "start")}></span>
                  <span class="edge end" role="presentation" onpointerdown={(event) => dragEdge(event, clip, "end")}></span>
                {/if}
              </div>
            {/each}
          </div>
        </div>
      {/each}

      <div class="add" style:width="{Math.min(viewWidth, 400)}px">
        <button onclick={() => addTrack("visual")}><Plus size={12} /> Video track</button>
        <button onclick={() => addTrack("audio")}><Plus size={12} /> Audio track</button>
      </div>

      <div class="overlay" style:left="{HEADER}px">
        {#if snapLine !== null}<span class="snap" style:left="{snapLine * pps}px"></span>{/if}
        <span class="playhead" style:left="{editor.time * pps}px"></span>
      </div>
    </div>
  </div>
</section>

<style>
  .timeline { display: flex; min-width: 0; flex-direction: column; min-height: 0; border-top: 1px solid var(--color-border); background: var(--color-bg-alt); font-size: .75rem; }
  .tools { display: flex; align-items: center; gap: .15rem; padding: .3rem .5rem; border-bottom: 1px solid var(--color-border); }
  .space { flex: 1; }
  button { display: inline-flex; align-items: center; gap: .35rem; padding: .35rem .5rem; color: var(--color-text); }
  button:hover:not(:disabled) { background: var(--color-bg); }
  button:disabled { opacity: .35; cursor: not-allowed; }
  button.on { background: var(--color-bg); box-shadow: inset 0 -2px var(--color-accent); }
  .scroller { flex: 1; min-height: 0; overflow: auto; overscroll-behavior: contain; background: var(--color-bg); scrollbar-width: thin; }
  .content { position: relative; min-height: 100%; }
  .ruler { position: sticky; top: 0; z-index: 6; display: flex; border-bottom: 1px solid var(--color-border); background: var(--color-bg-alt); }
  .corner { position: sticky; left: 0; z-index: 2; flex: none; border-right: 1px solid var(--color-border); background: var(--color-bg-alt); }
  .ticks { position: relative; flex: 1; cursor: ew-resize; touch-action: none; overflow: hidden; }
  .ticks span { position: absolute; bottom: 0; height: 100%; padding: .3rem 0 0 .3rem; border-left: 1px solid var(--color-border); color: var(--color-text-muted); font: .65rem var(--font-mono); user-select: none; pointer-events: none; }
  .track { display: flex; border-bottom: 1px solid var(--color-border); }
  .head { position: sticky; left: 0; z-index: 4; flex: none; display: flex; align-items: center; gap: .3rem; padding-left: .5rem; border-right: 1px solid var(--color-border); background: var(--color-bg-alt); }
  .head strong { width: 1.3rem; font-weight: 500; color: var(--color-text-muted); }
  .head-buttons { display: grid; grid-template-columns: repeat(3, 1fr); }
  .head-buttons button { padding: .2rem; color: var(--color-text-muted); }
  .head-buttons button:hover:not(:disabled) { color: var(--color-text); }
  .lane { position: relative; flex: 1; touch-action: none; }
  .lane.locked { background: repeating-linear-gradient(-45deg, transparent 0 6px, var(--color-border) 6px 7px); }
  .dim .clip { opacity: .4; }
  .clip { position: absolute; top: 2px; bottom: 2px; overflow: hidden; color: #fff; cursor: grab; touch-action: none; user-select: none; }
  .clip.selected { z-index: 2; box-shadow: 0 0 0 2px var(--color-accent); }
  .clip:focus-visible { outline: 2px solid var(--color-accent); outline-offset: 2px; }
  .video { background: #3f4a5a; }
  .audio { background: #1f7a5c; }
  .image { background: #8a5a1f; }
  .text { background: #6b4fa0; }
  .zoom { background: #2563a8; }
  .thumbs { position: absolute; inset: 0; opacity: .7; }
  .thumbs img { position: absolute; top: 0; height: 100%; max-width: none; pointer-events: none; }
  .wave { position: absolute; left: 0; bottom: 2px; width: 100%; height: 26px; pointer-events: none; }
  .wave.low { height: 18px; }
  .label { position: absolute; left: 0; top: 0; max-width: 100%; display: inline-flex; align-items: center; gap: .25rem; overflow: hidden; padding: .1rem .4rem .1rem .6rem; background: rgb(0 0 0 / .45); font-size: .65rem; white-space: nowrap; pointer-events: none; }
  .fade { position: absolute; top: 0; bottom: 0; max-width: 100%; pointer-events: none; }
  .fade.in { left: 0; background: linear-gradient(to bottom right, rgb(0 0 0 / .55) 50%, transparent 50%); }
  .fade.out { right: 0; background: linear-gradient(to bottom left, rgb(0 0 0 / .55) 50%, transparent 50%); }
  .key { position: absolute; bottom: 3px; width: 7px; height: 7px; margin-left: -3.5px; background: #fde047; transform: rotate(45deg); pointer-events: none; }
  .edge { position: absolute; top: 0; bottom: 0; width: 7px; max-width: 33%; cursor: ew-resize; touch-action: none; }
  .edge.start { left: 0; border-left: 3px solid rgb(255 255 255 / .55); }
  .edge.end { right: 0; border-right: 3px solid rgb(255 255 255 / .55); }
  .add { position: sticky; left: 0; display: flex; padding: .25rem; }
  .add button { color: var(--color-text-muted); }
  .overlay { position: absolute; top: 0; bottom: 0; right: 0; z-index: 3; pointer-events: none; overflow: hidden; }
  .playhead { position: absolute; top: 0; bottom: 0; width: 1.5px; background: #ef4444; }
  .snap { position: absolute; top: 0; bottom: 0; width: 1px; background: #3b82f6; }
</style>
