<script lang="ts">
  import { RotateCcw } from "@lucide/svelte";
  import ToolWorkbench from "../ui/ToolWorkbench.svelte";
  import { reactionRating, reactionStats } from "../../lib/benchmark.ts";

  type Phase = "idle" | "waiting" | "go" | "early" | "result" | "done";
  type Mode = "visual" | "audio";

  const ROUNDS = 5;
  const BEST_KEY = "reaction-best";

  let phase = $state<Phase>("idle");
  let mode = $state<Mode>("visual");
  let times = $state<number[]>([]);
  let last = $state<number | null>(null);
  let best = $state<number | null>(null);
  let shownAt = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let audio: AudioContext | null = null;

  const stats = $derived(reactionStats(times));

  $effect(() => {
    const saved = Number(localStorage.getItem(BEST_KEY));
    best = saved > 0 ? saved : null;
    return () => clearTimeout(timer);
  });

  function beep(): void {
    audio ??= new AudioContext();
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    oscillator.frequency.value = 880;
    gain.gain.setValueAtTime(0.25, audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.25);
    oscillator.connect(gain).connect(audio.destination);
    oscillator.start();
    oscillator.stop(audio.currentTime + 0.25);
  }

  function arm(): void {
    phase = "waiting";
    // Unpredictable delay so the signal cannot be anticipated.
    timer = setTimeout(() => {
      phase = "go";
      if (mode === "audio") beep();
      // Measure from the frame that shows the change, not from when the timer fired.
      requestAnimationFrame(() => (shownAt = performance.now()));
      if (mode === "audio") shownAt = performance.now();
    }, 1500 + Math.random() * 3500);
  }

  function press(event?: Event): void {
    event?.preventDefault();
    const now = performance.now();
    if (phase === "idle" || phase === "result" || phase === "early") {
      if (mode === "audio") audio ??= new AudioContext();
      arm();
    } else if (phase === "waiting") {
      clearTimeout(timer);
      phase = "early";
    } else if (phase === "go") {
      const reaction = Math.round(now - shownAt);
      last = reaction;
      times = [...times, reaction];
      if (best === null || reaction < best) {
        best = reaction;
        localStorage.setItem(BEST_KEY, String(reaction));
      }
      phase = times.length >= ROUNDS ? "done" : "result";
    } else if (phase === "done") {
      reset();
      arm();
    }
  }

  function reset(): void {
    clearTimeout(timer);
    times = [];
    last = null;
    phase = "idle";
  }

  function onKey(event: KeyboardEvent): void {
    if (event.repeat) return;
    if ((event.key === " " || event.key === "Enter") && (event.target as HTMLElement).closest?.("input, select, textarea") === null) press(event);
  }

  const message = $derived.by(() => {
    switch (phase) {
      case "idle": return { title: "Click to start", detail: mode === "visual" ? "When the box turns green, click as fast as you can." : "When you hear the beep, click as fast as you can." };
      case "waiting": return { title: mode === "visual" ? "Wait for green…" : "Wait for the beep…", detail: "" };
      case "go": return mode === "visual" ? { title: "Click!", detail: "" } : { title: "Wait for the beep…", detail: "" };
      case "early": return { title: "Too soon", detail: "Click to try this round again." };
      case "result": return { title: `${last} ms`, detail: `${reactionRating(last!)} · round ${times.length} of ${ROUNDS}. Click to continue.` };
      case "done": return { title: `${Math.round(stats!.average)} ms average`, detail: `${reactionRating(stats!.average)}. Click to play again.` };
    }
  });
</script>

<svelte:window onkeydown={onKey} />

<ToolWorkbench description="Test your reaction time: wait for the box to turn green, or for a beep, then click or press Space as fast as you can. Five rounds give an average, median, and best time. Displays, mice, and Bluetooth audio add their own delay, so compare results on the same setup.">
  <div class="wb-toolbar" role="group" aria-label="Signal">
    <button aria-pressed={mode === "visual"} onclick={() => { mode = "visual"; reset(); }}>Visual</button>
    <button aria-pressed={mode === "audio"} onclick={() => { mode = "audio"; reset(); }}>Sound</button>
    <span class="wb-spacer"></span>
    <button onclick={reset} disabled={phase === "idle" && !times.length}><RotateCcw size={14} /> Reset</button>
  </div>

  <button class="wb-plain arena {phase}" class:audio={mode === "audio"} onpointerdown={press} aria-live="assertive">
    <span class="title">{message.title}</span>
    {#if message.detail}<span class="detail">{message.detail}</span>{/if}
    <span class="hint">Click, tap, or press Space</span>
  </button>

  <div class="wb-stats">
    <span>Rounds <strong>{times.length}/{ROUNDS}</strong></span>
    <span>Average <strong>{stats ? `${Math.round(stats.average)} ms` : "—"}</strong></span>
    <span>Median <strong>{stats ? `${Math.round(stats.median)} ms` : "—"}</strong></span>
    <span>Best this session <strong>{stats ? `${stats.best} ms` : "—"}</strong></span>
    <span>Spread <strong>{stats && stats.count > 1 ? `±${Math.round(stats.standardDeviation)} ms` : "—"}</strong></span>
    <span>All-time best <strong>{best ? `${best} ms` : "—"}</strong></span>
  </div>

  {#if times.length}
    <ol class="rounds">
      {#each times as time, index (index)}
        <li><span class="wb-muted">#{index + 1}</span><span class="bar" style={`width: ${Math.min(100, (time / 600) * 100)}%`}></span><span class="wb-mono">{time} ms</span></li>
      {/each}
    </ol>
  {/if}
  <p class="wb-small wb-muted">Typical visual reaction time is 200–300 ms; sound is usually 20–40 ms faster. A 60 Hz display can add up to 16 ms.</p>
</ToolWorkbench>

<style>
  .arena { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: .6rem; min-height: 22rem; width: 100%; border: 0; padding: 2rem 1rem; cursor: pointer; color: #fff; user-select: none; touch-action: manipulation; text-align: center; font: inherit; }
  .arena.idle, .arena.done, .arena.result { background: #2563eb; }
  .arena.waiting { background: #b91c1c; }
  .arena.go { background: #16a34a; }
  .arena.audio.go { background: #b91c1c; }
  .arena.early { background: #ca8a04; }
  .arena:focus-visible { outline: 3px solid var(--color-accent); outline-offset: 3px; }
  .title { font-size: clamp(2rem, 7vw, 3.5rem); font-weight: 700; font-variant-numeric: tabular-nums; }
  .detail { font-size: 1rem; opacity: .9; }
  .hint { font-size: .75rem; opacity: .7; }
  .rounds { display: flex; flex-direction: column; gap: .35rem; }
  .rounds li { display: grid; grid-template-columns: 2.5rem minmax(0, 1fr) 5rem; align-items: center; gap: .75rem; font-size: .85rem; }
  .rounds .bar { height: 6px; background: var(--color-text-muted); }
  .rounds .wb-mono { text-align: right; }
</style>
