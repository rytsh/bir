<script lang="ts">
  import type { Editor } from "./editor.svelte.ts";
  import { clamp, isActive, transformAt } from "./project.ts";
  import { clipBox, visibleClips } from "./render.ts";

  let { editor }: { editor: Editor } = $props();

  let canvas = $state<HTMLCanvasElement>();
  let areaWidth = $state<number>(0);
  let areaHeight = $state<number>(0);
  let guides = $state<{ x: boolean; y: boolean }>({ x: false, y: false });

  const project = $derived(editor.project);
  const scale = $derived(Math.max(0.01, Math.min(areaWidth / project.width, areaHeight / project.height)));
  const width = $derived(Math.floor(project.width * scale));
  const height = $derived(Math.floor(project.height * scale));
  const selected = $derived(editor.selected && !editor.playing && isActive(editor.selected, editor.time) ? editor.selected : null);
  const box = $derived(selected ? clipBox(project, selected, editor.time) : null);

  $effect(() => {
    void [editor.revision, editor.time, project];
    if (!canvas || !width || !height) return;
    const density = Math.min(2, window.devicePixelRatio || 1);
    const pixelWidth = Math.min(project.width, Math.round(width * density));
    const pixelHeight = Math.min(project.height, Math.round(height * density));
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
    }
    editor.draw(canvas.getContext("2d")!);
  });

  function toProject(event: PointerEvent): { x: number; y: number } {
    const rect = canvas!.getBoundingClientRect();
    return { x: ((event.clientX - rect.left) / rect.width) * project.width, y: ((event.clientY - rect.top) / rect.height) * project.height };
  }

  function track(move: (event: PointerEvent) => void): void {
    const stop = (): void => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", stop);
      window.removeEventListener("pointercancel", stop);
      guides = { x: false, y: false };
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", stop);
    window.addEventListener("pointercancel", stop);
  }

  function press(event: PointerEvent): void {
    if (event.button !== 0) return;
    if (editor.playing) editor.pause();
    const point = toProject(event);
    const hit = visibleClips(project, editor.time).toReversed().find((clip) => {
      const area = clipBox(project, clip, editor.time);
      if (!area) return false;
      const angle = (-area.rotation * Math.PI) / 180;
      const dx = point.x - area.x;
      const dy = point.y - area.y;
      return Math.abs(dx * Math.cos(angle) - dy * Math.sin(angle)) <= area.width / 2 && Math.abs(dx * Math.sin(angle) + dy * Math.cos(angle)) <= area.height / 2;
    });
    editor.selectedId = hit?.id ?? null;
    if (!hit) return;
    event.preventDefault();
    const start = transformAt(hit, editor.time);
    const zoom = clipBox(project, hit, editor.time)?.zoom ?? 1;
    const group = `move-${event.timeStamp}`;
    track((next) => {
      const now = toProject(next);
      let x = start.x + (now.x - point.x) / project.width / zoom;
      let y = start.y + (now.y - point.y) / project.height / zoom;
      const near = 8 / scale;
      guides = { x: Math.abs(x - 0.5) * project.width < near, y: Math.abs(y - 0.5) * project.height < near };
      if (guides.x) x = 0.5;
      if (guides.y) y = 0.5;
      editor.moveSelected({ x, y }, group);
    });
  }

  function resize(event: PointerEvent): void {
    if (!box || !selected) return;
    event.preventDefault();
    event.stopPropagation();
    const center = { x: box.x, y: box.y };
    const from = toProject(event);
    const distance = Math.max(1, Math.hypot(from.x - center.x, from.y - center.y));
    const start = transformAt(selected, editor.time).scale;
    const group = `scale-${event.timeStamp}`;
    track((next) => {
      const now = toProject(next);
      editor.moveSelected({ scale: clamp((start * Math.hypot(now.x - center.x, now.y - center.y)) / distance, 0.02, 20) }, group);
    });
  }

  function rotate(event: PointerEvent): void {
    if (!box || !selected) return;
    event.preventDefault();
    event.stopPropagation();
    const center = { x: box.x, y: box.y };
    const angle = (point: { x: number; y: number }): number => (Math.atan2(point.y - center.y, point.x - center.x) * 180) / Math.PI;
    const from = angle(toProject(event));
    const start = transformAt(selected, editor.time).rotation;
    const group = `rotate-${event.timeStamp}`;
    track((next) => {
      let value = start + angle(toProject(next)) - from;
      value = ((((value + 180) % 360) + 360) % 360) - 180;
      const step = next.shiftKey ? 15 : 90;
      const nearest = Math.round(value / step) * step;
      if (next.shiftKey || Math.abs(value - nearest) < 3) value = nearest;
      editor.moveSelected({ rotation: value }, group);
    });
  }
</script>

<div class="area">
  <div class="fit" bind:clientWidth={areaWidth} bind:clientHeight={areaHeight}>
    <!-- svelte-ignore a11y_no_static_element_interactions (Clips can also be selected in the timeline and moved in the properties panel.) -->
    <div class="stage" style:width="{width}px" style:height="{height}px" onpointerdown={press}>
      <canvas bind:this={canvas}></canvas>
      {#if guides.x}<span class="guide vertical"></span>{/if}
      {#if guides.y}<span class="guide horizontal"></span>{/if}
      {#if box && !editor.selectedLocked}
        <div
          class="box"
          style:left="{box.x * scale}px"
          style:top="{box.y * scale}px"
          style:width="{box.width * scale}px"
          style:height="{box.height * scale}px"
          style:transform="translate(-50%, -50%) rotate({box.rotation}deg)"
        >
          {#each ["nw", "ne", "sw", "se"] as corner (corner)}<span class="handle {corner}" role="presentation" onpointerdown={resize}></span>{/each}
          <span class="handle turn" role="presentation" title="Rotate. Hold Shift for 15° steps." onpointerdown={rotate}></span>
        </div>
      {/if}
    </div>
  </div>
</div>

<style>
  .area { position: relative; flex: 1; min-height: 0; min-width: 0; overflow: hidden; background: #0b0b0c; }
  .fit { position: absolute; inset: 1rem; display: flex; align-items: center; justify-content: center; }
  .stage { position: relative; flex: none; touch-action: none; }
  canvas { display: block; width: 100%; height: 100%; }
  .box { position: absolute; outline: 1.5px solid #3b82f6; pointer-events: none; }
  .handle { position: absolute; width: 12px; height: 12px; border: 2px solid #3b82f6; background: #fff; pointer-events: auto; touch-action: none; }
  .nw { left: -6px; top: -6px; cursor: nwse-resize; }
  .ne { right: -6px; top: -6px; cursor: nesw-resize; }
  .sw { left: -6px; bottom: -6px; cursor: nesw-resize; }
  .se { right: -6px; bottom: -6px; cursor: nwse-resize; }
  .turn { left: calc(50% - 6px); top: 12px; border-radius: 50%; cursor: grab; }
  .guide { position: absolute; background: #f43f5e; pointer-events: none; }
  .vertical { top: 0; bottom: 0; left: 50%; width: 1px; }
  .horizontal { left: 0; right: 0; top: 50%; height: 1px; }
</style>
