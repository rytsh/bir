<script lang="ts">
  import { Play } from "@lucide/svelte";
  import CopyButton from "../ui/CopyButton.svelte";
  import ToolWorkbench from "../ui/ToolWorkbench.svelte";
  import { bezierAt, BEZIER_PRESETS, bezierToCss, parseBezier, round, SPRING_PRESETS, springAt, springDuration, springToCss, type Bezier, type Spring } from "../../lib/easing.ts";

  const UNIT = 160;
  const LEFT = 40;
  const ONE = 130;
  const SLIDERS: { key: keyof Spring; label: string; min: number; max: number; step: number }[] = [
    { key: "stiffness", label: "Stiffness", min: 10, max: 600, step: 1 },
    { key: "damping", label: "Damping", min: 1, max: 80, step: 0.5 },
    { key: "mass", label: "Mass", min: 0.1, max: 5, step: 0.1 },
    { key: "velocity", label: "Start speed", min: -20, max: 20, step: 1 },
  ];
  const FIELDS = ["x1", "y1", "x2", "y2"];

  let mode = $state<"bezier" | "spring">("bezier");
  let bezier = $state<Bezier>([0.34, 1.56, 0.64, 1]);
  let spring = $state<Spring>({ ...SPRING_PRESETS[2]!.value });
  let bezierMs = $state<number>(800);
  let pasted = $state<string>("");
  let svg = $state<SVGSVGElement>();
  let dragging = $state<0 | 1 | null>(null);
  let ball = $state<HTMLElement>();
  let box = $state<HTMLElement>();
  let track = $state<HTMLElement>();

  const duration = $derived(mode === "bezier" ? Math.max(50, Math.min(10000, bezierMs || 800)) : Math.round(springDuration(spring) * 1000));
  const easing = $derived(mode === "bezier" ? bezierToCss(bezier) : springToCss(spring, duration / 1000));
  const css = $derived(`transition: transform ${duration}ms ${easing};`);
  const toX = (value: number): number => LEFT + value * UNIT;
  const toY = (value: number): number => ONE + (1 - value) * UNIT;
  const curve = $derived(Array.from({ length: 201 }, (_, index) => {
    const x = index / 200;
    const y = mode === "bezier" ? bezierAt(bezier, x) : springAt(spring, (x * duration) / 1000);
    return `${index ? "L" : "M"}${toX(x).toFixed(2)} ${toY(y).toFixed(2)}`;
  }).join(""));
  const handles = $derived<[number, number][]>([[bezier[0], bezier[1]], [bezier[2], bezier[3]]]);
  const pasteError = $derived(pasted.trim() !== "" && !parseBezier(pasted));

  function play(): void {
    if (!ball || !track || !box) return;
    const options: KeyframeAnimationOptions = { duration, easing, fill: "forwards" };
    // Leaves room for curves that overshoot
    const distance = (track.clientWidth - ball.offsetWidth) * 0.6;
    ball.animate([{ transform: "translateX(0)" }, { transform: `translateX(${distance}px)` }], options);
    box.animate([{ transform: "scale(.4)" }, { transform: "scale(1)" }], options);
  }

  // Replays after each change, unless the visitor prefers less motion
  $effect(() => {
    void [easing, duration];
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = setTimeout(play, 200);
    return () => clearTimeout(timer);
  });

  function move(event: PointerEvent): void {
    const matrix = svg?.getScreenCTM();
    if (dragging === null || !matrix) return;
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    setHandle(dragging, (point.x - LEFT) / UNIT, 1 - (point.y - ONE) / UNIT);
  }

  function setHandle(index: number, x: number, y: number): void {
    bezier[index * 2] = round(Math.min(1, Math.max(0, x)), 2);
    bezier[index * 2 + 1] = round(Math.min(1.75, Math.max(-0.75, y)), 2);
  }

  function nudge(event: KeyboardEvent, index: number): void {
    const amount = event.shiftKey ? 0.1 : 0.01;
    const moves: Record<string, [number, number]> = { ArrowLeft: [-amount, 0], ArrowRight: [amount, 0], ArrowUp: [0, amount], ArrowDown: [0, -amount] };
    const change = moves[event.key];
    if (!change) return;
    event.preventDefault();
    setHandle(index, bezier[index * 2]! + change[0], bezier[index * 2 + 1]! + change[1]);
  }

  function setField(index: number, value: number): void {
    if (Number.isFinite(value)) bezier[index] = index % 2 ? value : Math.min(1, Math.max(0, value));
  }
</script>

<ToolWorkbench>
  <div class="wb-tabs">
    <button class="wb-plain" aria-pressed={mode === "bezier"} onclick={() => (mode = "bezier")}>cubic-bezier</button>
    <button class="wb-plain" aria-pressed={mode === "spring"} onclick={() => (mode = "spring")}>Spring</button>
  </div>
  <div class="columns">
    <section class="wb-panel wb-padded">
      <!-- svelte-ignore a11y_no_static_element_interactions (The two handles inside take focus and keyboard input.) -->
      <svg bind:this={svg} viewBox="0 0 240 420" onpointermove={move} onpointerup={() => (dragging = null)} onpointercancel={() => (dragging = null)}>
        <rect x={LEFT} y={ONE} width={UNIT} height={UNIT} class="frame" />
        <text x={LEFT} y={ONE + UNIT + 14}>0</text><text x={LEFT + UNIT} y={ONE + UNIT + 14} text-anchor="end">time</text><text x={LEFT - 6} y={ONE + 4} text-anchor="end">1</text>
        {#if mode === "bezier"}
          <line x1={toX(0)} y1={toY(0)} x2={toX(bezier[0])} y2={toY(bezier[1])} class="arm" />
          <line x1={toX(1)} y1={toY(1)} x2={toX(bezier[2])} y2={toY(bezier[3])} class="arm" />
        {/if}
        <path d={curve} class="curve" />
        {#if mode === "bezier"}
          {#each handles as [x, y], index (index)}
            <circle cx={toX(x)} cy={toY(y)} r="8" class="handle" role="slider" tabindex="0" aria-label={`Control point ${index + 1}`} aria-valuenow={x} aria-valuetext={`x ${x}, y ${y}`}
              onpointerdown={(event) => { event.preventDefault(); event.currentTarget.focus(); svg?.setPointerCapture(event.pointerId); dragging = index as 0 | 1; }} onkeydown={(event) => nudge(event, index)} />
          {/each}
        {/if}
      </svg>
    </section>

    <div class="stack">
      <section class="wb-panel">
        <div class="wb-panel-heading"><span>Preview</span><span class="wb-spacer"></span><button class="primary" onclick={play}><Play size={14} /> Play</button></div>
        <div class="wb-padded preview"><div class="track" bind:this={track}><span class="ball" bind:this={ball}></span></div><span class="box" bind:this={box}></span></div>
      </section>
      <section class="wb-panel wb-padded stack">
        {#if mode === "bezier"}
          <div class="wb-toolbar">
            {#each FIELDS as label, index (label)}<label class="wb-field">{label}<input type="number" step="0.01" min={index % 2 ? undefined : 0} max={index % 2 ? undefined : 1} value={bezier[index]} onchange={(event) => setField(index, event.currentTarget.valueAsNumber)} /></label>{/each}
            <label class="wb-field">Time (ms)<input type="number" min="50" max="10000" step="50" bind:value={bezierMs} /></label>
          </div>
          <label class="wb-field">Load from CSS<input class="wb-mono" bind:value={pasted} spellcheck="false" placeholder="cubic-bezier(0.4, 0, 0.2, 1)" oninput={() => { const value = parseBezier(pasted); if (value) bezier = value; }} /></label>
          {#if pasteError}<p class="wb-small invalid">Enter four numbers. The first and third must be from 0 to 1.</p>{/if}
          <div class="chips">{#each BEZIER_PRESETS as preset (preset.name)}<button aria-pressed={preset.value.join() === bezier.join()} onclick={() => (bezier = [...preset.value])}>{preset.name}</button>{/each}</div>
        {:else}
          {#each SLIDERS as slider (slider.key)}
            <label class="wb-field"><span>{slider.label}: <strong>{spring[slider.key]}</strong></span><input type="range" min={slider.min} max={slider.max} step={slider.step} bind:value={spring[slider.key]} /></label>
          {/each}
          <div class="chips">{#each SPRING_PRESETS as preset (preset.name)}<button aria-pressed={JSON.stringify(preset.value) === JSON.stringify(spring)} onclick={() => (spring = { ...preset.value })}>{preset.name}</button>{/each}</div>
          <p class="wb-small wb-muted">The spring settles in {duration} ms. A different duration changes how it feels.</p>
        {/if}
      </section>
      <section class="wb-panel">
        <div class="wb-panel-heading"><span>CSS</span><span class="wb-spacer"></span><CopyButton text={easing} label="Copy easing" /><CopyButton text={css} label="Copy transition" /></div>
        <pre class="wb-padded">{css}</pre>
      </section>
    </div>
  </div>
  {#if mode === "spring"}<p class="wb-small wb-muted">Springs use the CSS <code>linear()</code> function, which works in Chrome 113, Firefox 112, Safari 17.2, and newer.</p>{/if}
</ToolWorkbench>

<style>
  .columns { display: grid; grid-template-columns: minmax(0, 22rem) minmax(0, 1fr); gap: 1rem; align-items: start; }
  .stack { display: flex; flex-direction: column; gap: 1rem; min-width: 0; }
  svg { display: block; width: 100%; max-width: 20rem; margin: 0 auto; overflow: hidden; }
  .frame { fill: var(--color-bg); stroke: var(--color-border); }
  text { fill: var(--color-text-muted); font-size: 10px; }
  .curve { fill: none; stroke: var(--color-text); stroke-width: 2.5; }
  .arm { stroke: var(--color-text-muted); stroke-width: 1.5; }
  .handle { fill: #dc2626; cursor: grab; touch-action: none; }
  .handle:focus-visible { outline: none; stroke: var(--color-text); stroke-width: 3; }
  .preview { display: flex; align-items: center; gap: 2rem; padding: 1.5rem 2.5rem; overflow: hidden; }
  .track { flex: 1; min-width: 0; border-bottom: 1px solid var(--color-border); }
  .ball { display: block; width: 2rem; height: 2rem; border-radius: 50%; background: #dc2626; }
  .box { flex: none; width: 3.5rem; height: 3.5rem; background: var(--color-accent); }
  .chips { display: flex; flex-wrap: wrap; gap: .4rem; }
  :global(.workbench) .chips button { min-height: 2rem; padding: .25rem .6rem; font-size: .8rem; }
  .invalid { color: #dc2626; }
  pre { margin: 0; }
  @media (max-width: 800px) { .columns { grid-template-columns: minmax(0, 1fr); } }
</style>
