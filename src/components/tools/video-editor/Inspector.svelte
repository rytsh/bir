<script lang="ts">
  import { AlignCenter, AlignLeft, AlignRight, ChevronLeft, ChevronRight, Diamond, FlipHorizontal2, Italic } from "@lucide/svelte";
  import { BACKGROUNDS, BLENDS, FONTS, FRAMES, LOOKS, SIZES, TRANSITIONS } from "./constants.ts";
  import type { Editor } from "./editor.svelte.ts";
  import { DEFAULT_TRANSFORM, clamp, clipEnd, formatTime, getAsset, isActive, setKeyframe, setSpeed, transformAt } from "./project.ts";
  import type { Background, Clip, Crop, FrameStyle, Look, TextAnimation, TextStyle, Transition } from "./types.ts";

  let { editor }: { editor: Editor } = $props();

  const project = $derived(editor.project);
  const clip = $derived(editor.selected);
  const asset = $derived(getAsset(project, clip?.assetId ?? null));
  const transform = $derived(clip ? transformAt(clip, editor.time) : DEFAULT_TRANSFORM);
  const local = $derived(clip ? editor.time - clip.start : 0);
  const currentKey = $derived(clip?.keyframes.find((frame) => Math.abs(frame.time - local) < 0.03));
  const isMedia = $derived(clip?.kind === "video" || clip?.kind === "image");
  const sizeIndex = $derived(SIZES.findIndex((size) => size.width === project.width && size.height === project.height));
  const images = $derived(project.assets.filter((item) => item.kind === "image"));

  const setText = (change: Partial<TextStyle>, group = "text"): void => editor.updateSelected((item) => ({ ...item, text: item.text && { ...item.text, ...change } }), group);
  const setLook = (change: Partial<Look>): void => editor.updateSelected((item) => ({ ...item, look: { ...item.look, ...change } }), "look");
  const setCrop = (side: keyof Crop, value: number): void =>
    editor.updateSelected((item) => {
      const opposite = { left: "right", right: "left", top: "bottom", bottom: "top" } as const;
      return { ...item, crop: { ...item.crop, [side]: clamp(value, 0, 0.95 - item.crop[opposite[side]]) } };
    }, `crop-${side}`);
  const setBackground = (change: Partial<Background>): void => editor.change({ ...project, background: { ...project.background, ...change } }, "background");

  function setSize(width: number, height: number): void {
    if (!width || !height) return;
    const even = (value: number): number => clamp(Math.round(value / 2) * 2, 64, 4096);
    editor.change({ ...project, width: even(width), height: even(height) }, "size");
  }

  function toggleKey(): void {
    if (!clip) return;
    if (currentKey) editor.updateSelected({ keyframes: clip.keyframes.filter((frame) => frame !== currentKey), transform: clip.keyframes.length === 1 ? { ...transform } : clip.transform });
    else editor.updateSelected((item) => setKeyframe(item, editor.time, transformAt(item, editor.time)));
  }

  function jumpKey(direction: -1 | 1): void {
    if (!clip) return;
    const next = direction > 0 ? clip.keyframes.find((frame) => frame.time > local + 0.03) : clip.keyframes.findLast((frame) => frame.time < local - 0.03);
    if (next) editor.seek(Math.min(clip.start + next.time, clipEnd(clip) - 0.001));
  }
</script>

{#snippet slider(label: string, value: number, min: number, max: number, step: number, show: string, change: (value: number) => void)}
  <label class="slider"><span>{label}</span><output>{show}</output>
    <input type="range" {min} {max} {step} {value} oninput={(event) => change(event.currentTarget.valueAsNumber)} />
  </label>
{/snippet}

<div class="panel">
  {#if clip}
    <fieldset disabled={editor.selectedLocked}>
      <header>
        <input class="title" value={clip.name} aria-label="Clip name" onchange={(event) => editor.updateSelected({ name: event.currentTarget.value || clip.name })} />
        <span>{formatTime(clip.start)} – {formatTime(clipEnd(clip))}</span>
      </header>
      {#if editor.selectedLocked}<p class="hint">This track is locked. Unlock it in the timeline to edit.</p>{/if}

      {#if clip.text}
        {@const text = clip.text}
        <section>
          <h3>Text</h3>
          <textarea rows="3" value={text.content} aria-label="Text" oninput={(event) => setText({ content: event.currentTarget.value }, "content")}></textarea>
          <div class="two">
            <label>Font<select value={text.font} onchange={(event) => setText({ font: event.currentTarget.value })}>{#each FONTS as font (font)}<option>{font}</option>{/each}</select></label>
            <label>Weight<select value={String(text.weight)} onchange={(event) => setText({ weight: Number(event.currentTarget.value) })}><option value="400">Regular</option><option value="500">Medium</option><option value="600">Semibold</option><option value="700">Bold</option><option value="800">Heavy</option></select></label>
          </div>
          {@render slider("Size", text.size, 16, 400, 1, `${text.size}`, (size) => setText({ size }, "size"))}
          <div class="buttons">
            <button class:on={text.align === "left"} onclick={() => setText({ align: "left" })} aria-label="Align left"><AlignLeft size={14} /></button>
            <button class:on={text.align === "center"} onclick={() => setText({ align: "center" })} aria-label="Align center"><AlignCenter size={14} /></button>
            <button class:on={text.align === "right"} onclick={() => setText({ align: "right" })} aria-label="Align right"><AlignRight size={14} /></button>
            <button class:on={text.italic} onclick={() => setText({ italic: !text.italic })} aria-label="Italic"><Italic size={14} /></button>
          </div>
          <div class="three">
            <label>Color<input type="color" value={text.color} oninput={(event) => setText({ color: event.currentTarget.value }, "color")} /></label>
            <label>Outline<input type="color" value={text.stroke} oninput={(event) => setText({ stroke: event.currentTarget.value, strokeWidth: text.strokeWidth || 4 }, "stroke")} /></label>
            <label>Box<input type="color" value={text.background} oninput={(event) => setText({ background: event.currentTarget.value, backgroundOpacity: text.backgroundOpacity || 0.7 }, "box")} /></label>
          </div>
          {@render slider("Outline width", text.strokeWidth, 0, 12, 0.5, String(text.strokeWidth), (strokeWidth) => setText({ strokeWidth }, "stroke-width"))}
          {@render slider("Box opacity", text.backgroundOpacity, 0, 1, 0.05, `${Math.round(text.backgroundOpacity * 100)}%`, (backgroundOpacity) => setText({ backgroundOpacity }, "box-opacity"))}
          {@render slider("Wrap width", text.width, 0.1, 1, 0.01, `${Math.round(text.width * 100)}%`, (width) => setText({ width }, "wrap"))}
          <label>Animation<select value={text.animation} onchange={(event) => setText({ animation: event.currentTarget.value as TextAnimation })}><option value="none">None</option><option value="typewriter">Letter by letter</option><option value="words">Word by word</option></select></label>
          <label class="check"><input type="checkbox" checked={text.shadow} onchange={(event) => setText({ shadow: event.currentTarget.checked })} /> Shadow</label>
        </section>
      {/if}

      {#if clip.zoom}
        {@const zoom = clip.zoom}
        <section>
          <h3>Zoom</h3>
          {@render slider("Amount", zoom.scale, 1, 5, 0.05, `${zoom.scale.toFixed(2)}×`, (scale) => editor.updateSelected({ zoom: { ...zoom, scale } }, "zoom"))}
          {@render slider("Focus, across", zoom.x, 0, 1, 0.01, `${Math.round(zoom.x * 100)}%`, (x) => editor.updateSelected({ zoom: { ...zoom, x } }, "zoom-x"))}
          {@render slider("Focus, down", zoom.y, 0, 1, 0.01, `${Math.round(zoom.y * 100)}%`, (y) => editor.updateSelected({ zoom: { ...zoom, y } }, "zoom-y"))}
          <p class="hint">Enlarges the video and images under this clip, then eases back. Text keeps its size.</p>
        </section>
      {/if}

      {#if clip.kind === "video" || clip.kind === "audio"}
        <section>
          <h3>{asset?.hasAudio ? "Speed and sound" : "Speed"}</h3>
          {@render slider("Speed", clip.speed, 0.25, 4, 0.05, `${clip.speed.toFixed(2)}×`, (speed) => editor.change(setSpeed(project, clip.id, speed), `${clip.id}:speed`))}
          <div class="buttons">{#each [0.5, 1, 1.5, 2] as speed (speed)}<button class:on={clip.speed === speed} onclick={() => editor.change(setSpeed(project, clip.id, speed))}>{speed}×</button>{/each}</div>
          {#if asset?.hasAudio}
            {@render slider("Volume", clip.volume, 0, 2, 0.01, `${Math.round(clip.volume * 100)}%`, (volume) => editor.updateSelected({ volume }, "volume"))}
            {@render slider("Fade in", clip.fadeIn, 0, Math.min(10, clip.duration), 0.1, `${clip.fadeIn.toFixed(1)}s`, (fadeIn) => editor.updateSelected({ fadeIn }, "fade-in"))}
            {@render slider("Fade out", clip.fadeOut, 0, Math.min(10, clip.duration), 0.1, `${clip.fadeOut.toFixed(1)}s`, (fadeOut) => editor.updateSelected({ fadeOut }, "fade-out"))}
          {/if}
        </section>
      {/if}

      {#if isMedia || clip.text}
        <section>
          <div class="heading">
            <h3>Position</h3>
            <span class="keys">
              <button onclick={() => jumpKey(-1)} disabled={!clip.keyframes.length} aria-label="Previous keyframe"><ChevronLeft size={14} /></button>
              <button class:keyed={currentKey} onclick={toggleKey} disabled={!isActive(clip, editor.time)} title={currentKey ? "Remove this keyframe" : "Add a keyframe at the playhead to animate the position"} aria-label={currentKey ? "Remove keyframe" : "Add keyframe"}><Diamond size={13} fill={currentKey ? "currentColor" : "none"} /></button>
              <button onclick={() => jumpKey(1)} disabled={!clip.keyframes.length} aria-label="Next keyframe"><ChevronRight size={14} /></button>
            </span>
          </div>
          {#if clip.keyframes.length}<p class="hint">Animated. Move the playhead and change a value to add a keyframe.</p>{/if}
          {@render slider("Across", transform.x, -0.5, 1.5, 0.005, `${Math.round(transform.x * 100)}%`, (x) => editor.moveSelected({ x }, "x"))}
          {@render slider("Down", transform.y, -0.5, 1.5, 0.005, `${Math.round(transform.y * 100)}%`, (y) => editor.moveSelected({ y }, "y"))}
          {@render slider("Scale", transform.scale, 0.05, 4, 0.01, `${Math.round(transform.scale * 100)}%`, (scale) => editor.moveSelected({ scale }, "scale"))}
          {@render slider("Rotation", transform.rotation, -180, 180, 1, `${Math.round(transform.rotation)}°`, (rotation) => editor.moveSelected({ rotation }, "rotation"))}
          {@render slider("Opacity", transform.opacity, 0, 1, 0.01, `${Math.round(transform.opacity * 100)}%`, (opacity) => editor.moveSelected({ opacity }, "opacity"))}
          <div class="buttons">
            <button onclick={() => editor.moveSelected({ x: 0.5, y: 0.5 }, "")}>Center</button>
            {#if isMedia && asset}
              <button onclick={() => editor.moveSelected({ x: 0.5, y: 0.5, scale: 1, rotation: 0 }, "")}>Fit</button>
              <button onclick={() => {
                const ratio = (asset.width * (1 - clip.crop.left - clip.crop.right)) / (asset.height * (1 - clip.crop.top - clip.crop.bottom)) / (project.width / project.height);
                editor.moveSelected({ x: 0.5, y: 0.5, scale: Math.max(ratio, 1 / ratio), rotation: 0 }, "");
              }}>Fill</button>
              <button class:on={clip.flipX} onclick={() => editor.updateSelected({ flipX: !clip.flipX })} aria-label="Flip horizontally" title="Flip horizontally"><FlipHorizontal2 size={14} /></button>
            {/if}
          </div>
        </section>

        <section>
          <h3>Transitions</h3>
          <div class="two">
            <label>In<select value={clip.enter} onchange={(event) => editor.updateSelected({ enter: event.currentTarget.value as Transition })}>{#each TRANSITIONS as item (item.id)}<option value={item.id}>{item.label}</option>{/each}</select></label>
            <label>Out<select value={clip.leave} onchange={(event) => editor.updateSelected({ leave: event.currentTarget.value as Transition })}>{#each TRANSITIONS as item (item.id)}<option value={item.id}>{item.label}</option>{/each}</select></label>
          </div>
          {#if clip.enter !== "none" || clip.leave !== "none"}{@render slider("Length", clip.transitionDuration, 0.1, 3, 0.1, `${clip.transitionDuration.toFixed(1)}s`, (transitionDuration) => editor.updateSelected({ transitionDuration }, "transition"))}{/if}
        </section>
      {/if}

      {#if isMedia}
        <section>
          <h3>Color</h3>
          <div class="chips">{#each LOOKS as item (item.label)}<button class:on={JSON.stringify(item.look) === JSON.stringify(clip.look)} onclick={() => editor.updateSelected({ look: { ...item.look } })}>{item.label}</button>{/each}</div>
          <details>
            <summary>Adjust</summary>
            {@render slider("Brightness", clip.look.brightness, 0, 2, 0.01, `${Math.round(clip.look.brightness * 100)}%`, (brightness) => setLook({ brightness }))}
            {@render slider("Contrast", clip.look.contrast, 0, 2, 0.01, `${Math.round(clip.look.contrast * 100)}%`, (contrast) => setLook({ contrast }))}
            {@render slider("Saturation", clip.look.saturation, 0, 3, 0.01, `${Math.round(clip.look.saturation * 100)}%`, (saturation) => setLook({ saturation }))}
            {@render slider("Hue", clip.look.hue, -180, 180, 1, `${clip.look.hue}°`, (hue) => setLook({ hue }))}
            {@render slider("Sepia", clip.look.sepia, 0, 1, 0.01, `${Math.round(clip.look.sepia * 100)}%`, (sepia) => setLook({ sepia }))}
            {@render slider("Black and white", clip.look.grayscale, 0, 1, 0.01, `${Math.round(clip.look.grayscale * 100)}%`, (grayscale) => setLook({ grayscale }))}
            {@render slider("Blur", clip.look.blur, 0, 60, 1, `${clip.look.blur}px`, (blur) => setLook({ blur }))}
          </details>
        </section>

        <section>
          <details>
            <summary>Crop</summary>
            {#each ["left", "right", "top", "bottom"] as const as side (side)}
              {@render slider(side[0]!.toUpperCase() + side.slice(1), clip.crop[side], 0, 0.9, 0.01, `${Math.round(clip.crop[side] * 100)}%`, (value) => setCrop(side, value))}
            {/each}
          </details>
        </section>

        <section>
          <details>
            <summary>Frame and blending</summary>
            <div class="two">
              <label>Frame<select value={clip.frame} onchange={(event) => {
                const frame = event.currentTarget.value as FrameStyle;
                editor.updateSelected((item) => ({ ...item, frame, shadow: frame !== "none" && !item.shadow ? 40 : item.shadow, transform: frame !== "none" && item.transform.scale === 1 ? { ...item.transform, scale: 0.8 } : item.transform }));
              }}>{#each FRAMES as item (item.id)}<option value={item.id}>{item.label}</option>{/each}</select></label>
              <label>Blend<select value={clip.blend} onchange={(event) => editor.updateSelected({ blend: event.currentTarget.value as Clip["blend"] })}>{#each BLENDS as item (item.id)}<option value={item.id}>{item.label}</option>{/each}</select></label>
            </div>
            {@render slider("Round corners", clip.radius, 0, 50, 1, `${clip.radius}%`, (radius) => editor.updateSelected({ radius }, "radius"))}
            {@render slider("Shadow", clip.shadow, 0, 100, 1, `${clip.shadow}%`, (shadow) => editor.updateSelected({ shadow }, "shadow"))}
          </details>
        </section>
      {/if}
    </fieldset>
  {:else}
    <section>
      <h3>Canvas</h3>
      <label>Size<select value={String(sizeIndex)} onchange={(event) => { const size = SIZES[Number(event.currentTarget.value)]; if (size) setSize(size.width, size.height); }}>
        {#if sizeIndex < 0}<option value="-1">Custom</option>{/if}
        {#each SIZES as size, index (size.label)}<option value={String(index)}>{size.label}</option>{/each}
      </select></label>
      <div class="three">
        <label>Width<input type="number" min="64" max="4096" step="2" value={project.width} onchange={(event) => { setSize(event.currentTarget.valueAsNumber, project.height); event.currentTarget.value = String(project.width); }} /></label>
        <label>Height<input type="number" min="64" max="4096" step="2" value={project.height} onchange={(event) => { setSize(project.width, event.currentTarget.valueAsNumber); event.currentTarget.value = String(project.height); }} /></label>
        <label>FPS<select value={String(project.fps)} onchange={(event) => editor.change({ ...project, fps: Number(event.currentTarget.value) })}>{#each [24, 25, 30, 50, 60] as fps (fps)}<option>{fps}</option>{/each}</select></label>
      </div>
    </section>
    <section>
      <h3>Background</h3>
      <div class="chips">{#each BACKGROUNDS as item (item.label)}<button onclick={() => setBackground(item.value)}><span class="swatch" style:background={item.value.kind === "gradient" ? `linear-gradient(${item.value.angle}deg, ${item.value.color}, ${item.value.color2})` : item.value.color}></span>{item.label}</button>{/each}</div>
      <label>Type<select value={project.background.kind} onchange={(event) => { const kind = event.currentTarget.value as Background["kind"]; setBackground({ kind, assetId: kind === "image" ? (project.background.assetId ?? images[0]?.id ?? null) : project.background.assetId }); }}>
        <option value="solid">Color</option><option value="gradient">Gradient</option><option value="image" disabled={!images.length}>Image from your media</option>
      </select></label>
      {#if project.background.kind === "image"}
        <label>Image<select value={project.background.assetId} onchange={(event) => setBackground({ assetId: event.currentTarget.value })}>{#each images as image (image.id)}<option value={image.id}>{image.name}</option>{/each}</select></label>
        {@render slider("Blur", project.background.blur, 0, 80, 1, `${project.background.blur}px`, (blur) => setBackground({ blur }))}
      {:else}
        <div class="two">
          <label>Color<input type="color" value={project.background.color} oninput={(event) => setBackground({ color: event.currentTarget.value })} /></label>
          {#if project.background.kind === "gradient"}<label>To<input type="color" value={project.background.color2} oninput={(event) => setBackground({ color2: event.currentTarget.value })} /></label>{/if}
        </div>
        {#if project.background.kind === "gradient"}{@render slider("Angle", project.background.angle, 0, 360, 5, `${project.background.angle}°`, (angle) => setBackground({ angle }))}{/if}
      {/if}
      <p class="hint">The background shows wherever clips do not cover the canvas.</p>
    </section>
    <p class="hint end">Select a clip to edit it.</p>
  {/if}
</div>

<style>
  .panel { height: 100%; overflow-y: auto; font-size: .75rem; color: var(--color-text-muted); scrollbar-width: thin; }
  fieldset { min-width: 0; margin: 0; padding: 0; border: 0; }
  header { display: flex; align-items: center; gap: .5rem; padding: .5rem .75rem; border-bottom: 1px solid var(--color-border); font-family: var(--font-mono); font-size: .65rem; white-space: nowrap; }
  .title { flex: 1; min-width: 0; border-color: transparent; background: none; padding: .2rem; font: 500 .8rem var(--font-sans); text-overflow: ellipsis; }
  section { display: flex; flex-direction: column; gap: .6rem; padding: .75rem; border-bottom: 1px solid var(--color-border); }
  h3, summary { font-size: .7rem; font-weight: 500; letter-spacing: .05em; text-transform: uppercase; color: var(--color-text-light); }
  summary { cursor: pointer; }
  summary:hover { color: var(--color-text); }
  details[open] { display: flex; flex-direction: column; }
  details > :global(*:not(summary)) { margin-top: .6rem; }
  .heading { display: flex; justify-content: space-between; align-items: center; }
  .keys { display: flex; }
  .keys button { border: 0; padding: .2rem .3rem; }
  .keys .keyed { color: #ca8a04; }
  label { display: flex; flex-direction: column; gap: .25rem; min-width: 0; }
  .slider { display: grid; grid-template-columns: 1fr auto; gap: .1rem .5rem; }
  .slider input { grid-column: 1 / -1; width: 100%; accent-color: var(--color-accent); }
  output { font-family: var(--font-mono); color: var(--color-text); }
  .check { flex-direction: row; align-items: center; gap: .5rem; }
  .check input { accent-color: var(--color-accent); }
  .two, .three { display: grid; grid-template-columns: 1fr 1fr; gap: .5rem; }
  .three { grid-template-columns: 1fr 1fr 1fr; }
  select, textarea, input:not([type="range"]):not([type="checkbox"]) { width: 100%; min-width: 0; padding: .35rem .45rem; border: 1px solid var(--color-border); background: var(--color-bg); color: var(--color-text); font-size: .75rem; }
  .title:not(:focus) { border-color: transparent !important; background: none !important; }
  select:focus, textarea:focus, input:focus { outline: none; border-color: var(--color-accent); }
  textarea { resize: vertical; font-family: inherit; }
  input[type="color"] { height: 1.9rem; padding: .15rem !important; cursor: pointer; }
  button { display: inline-flex; align-items: center; justify-content: center; gap: .3rem; padding: .35rem .5rem; border: 1px solid var(--color-border); color: var(--color-text); }
  button:hover:not(:disabled) { background: var(--color-bg); }
  button:disabled { opacity: .35; cursor: not-allowed; }
  button.on, button.on:hover:not(:disabled) { background: var(--color-accent); border-color: var(--color-accent); color: var(--color-btn-text); }
  .buttons { display: flex; gap: .25rem; }
  .buttons button { flex: 1; }
  .chips { display: grid; grid-template-columns: repeat(3, 1fr); gap: .25rem; }
  .swatch { width: .75rem; height: .75rem; border: 1px solid var(--color-border); }
  .hint { line-height: 1.5; }
  .end, fieldset > .hint { padding: .75rem; }
</style>
