<script lang="ts">
  import { onMount } from "svelte";
  import { Mic, MicOff, Minus, Pause, Play, Plus } from "@lucide/svelte";
  import ToolWorkbench from "../ui/ToolWorkbench.svelte";
  import { centsBetween, clampBpm, detectPitch, frequencyToNote, MAX_BPM, midiName, midiToFrequency, MIN_BPM, nearestString, tapTempo, tempoName, TUNINGS } from "../../lib/music.ts";

  const IN_TUNE = 5;
  const SUBDIVISIONS = [
    { value: 1, label: "Quarter notes" },
    { value: 2, label: "Eighth notes" },
    { value: 3, label: "Triplets" },
    { value: 4, label: "Sixteenth notes" },
  ];

  let tab = $state<"tuner" | "metronome">("tuner");
  let context: AudioContext | undefined;

  async function audio(): Promise<AudioContext> {
    context ??= new AudioContext();
    if (context.state !== "running") await context.resume();
    return context;
  }

  // Tuner
  let tuningId = $state<string>("guitar");
  let a4 = $state<number>(440);
  let listening = $state<boolean>(false);
  let error = $state<string>("");
  let frequency = $state<number | null>(null);
  let lockedString = $state<number | null>(null);
  let stream: MediaStream | undefined;
  let source: MediaStreamAudioSourceNode | undefined;
  let tunerTimer: ReturnType<typeof setInterval> | undefined;
  let tunerRequest = 0;

  const tuning = $derived(TUNINGS.find((item) => item.id === tuningId) ?? TUNINGS[0]!);
  const reference = $derived(a4 >= 400 && a4 <= 480 ? a4 : 440);
  const reading = $derived.by(() => {
    if (frequency === null) return null;
    if (!tuning.strings.length) {
      const note = frequencyToNote(frequency, reference);
      return { midi: note.midi, cents: note.cents };
    }
    const midi = lockedString ?? nearestString(frequency, tuning.strings, reference);
    return { midi, cents: centsBetween(frequency, midiToFrequency(midi, reference)) };
  });
  const inTune = $derived(reading !== null && Math.abs(reading.cents) <= IN_TUNE);
  const advice = $derived(!reading ? (listening ? "Play a note" : "Start the tuner and play a note") : inTune ? "In tune" : reading.cents < 0 ? "Too low, tune up" : "Too high, tune down");

  async function startTuner(): Promise<void> {
    error = "";
    const request = ++tunerRequest;
    if (!navigator.mediaDevices?.getUserMedia) {
      error = "This browser cannot use the microphone here.";
      return;
    }
    try {
      const media = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
      if (request !== tunerRequest) {
        media.getTracks().forEach((track) => track.stop());
        return;
      }
      stream = media;
      const output = await audio();
      const analyser = output.createAnalyser();
      analyser.fftSize = 4096;
      source = output.createMediaStreamSource(media);
      source.connect(analyser);
      media.getAudioTracks()[0]?.addEventListener("ended", stopTuner);
      const samples = new Float32Array(analyser.fftSize);
      let recent: number[] = [];
      let misses = 0;
      tunerTimer = setInterval(() => {
        analyser.getFloatTimeDomainData(samples);
        const pitch = detectPitch(samples, output.sampleRate);
        if (!pitch) {
          if (++misses > 12) {
            recent = [];
            frequency = null;
          }
          return;
        }
        misses = 0;
        if (recent.length && Math.abs(centsBetween(pitch.frequency, recent.at(-1)!)) > 80) recent = [];
        recent = [...recent, pitch.frequency].slice(-5);
        frequency = recent.toSorted((a, b) => a - b)[Math.floor(recent.length / 2)]!;
      }, 70);
      listening = true;
    } catch (issue) {
      stopTuner();
      const name = issue instanceof DOMException ? issue.name : "";
      error = name === "NotAllowedError" ? "Microphone access was blocked. Allow it in the browser's site settings and try again." : name === "NotFoundError" ? "No microphone was found." : "The microphone could not be started.";
    }
  }

  function stopTuner(): void {
    tunerRequest++;
    clearInterval(tunerTimer);
    source?.disconnect();
    stream?.getTracks().forEach((track) => track.stop());
    stream = undefined;
    listening = false;
    frequency = null;
  }

  async function playNote(midi: number): Promise<void> {
    const output = await audio();
    const gain = output.createGain();
    const now = output.currentTime;
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(0.35, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 2);
    gain.connect(output.destination);
    const oscillator = output.createOscillator();
    oscillator.type = "triangle";
    oscillator.frequency.value = midiToFrequency(midi, reference);
    oscillator.connect(gain);
    oscillator.start(now);
    oscillator.stop(now + 2);
  }

  // Metronome
  let bpm = $state<number>(100);
  let beats = $state<number>(4);
  let subdivision = $state<number>(1);
  let accent = $state<boolean>(true);
  let volume = $state<number>(70);
  let playing = $state<boolean>(false);
  let currentBeat = $state<number>(-1);
  let taps: number[] = [];
  let beatTimer: ReturnType<typeof setTimeout> | undefined;
  let nextTime = 0;
  let step = 0;
  let queue: { time: number; beat: number }[] = [];
  let frame = 0;

  function click(output: AudioContext, time: number, kind: "accent" | "beat" | "sub"): void {
    const level = (volume / 100) * (kind === "sub" ? 0.35 : 0.8);
    if (level <= 0) return;
    const gain = output.createGain();
    gain.gain.setValueAtTime(level, time);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.05);
    gain.connect(output.destination);
    const oscillator = output.createOscillator();
    oscillator.frequency.value = kind === "accent" ? 1600 : kind === "beat" ? 1000 : 800;
    oscillator.connect(gain);
    oscillator.start(time);
    oscillator.stop(time + 0.06);
  }

  // Clicks are queued ahead on the audio clock. Hidden tabs run timers only
  // once a second, so they need a longer queue to stay on time.
  function schedule(): void {
    clearTimeout(beatTimer);
    if (!playing || !context) return;
    const ahead = document.hidden ? 2.5 : 0.15;
    if (nextTime < context.currentTime) nextTime = context.currentTime + 0.05;
    while (nextTime < context.currentTime + ahead) {
      const total = beats * subdivision;
      step %= total;
      const beat = Math.floor(step / subdivision);
      const onBeat = step % subdivision === 0;
      click(context, nextTime, !onBeat ? "sub" : accent && beat === 0 ? "accent" : "beat");
      if (onBeat) queue.push({ time: nextTime, beat });
      nextTime += 60 / clampBpm(bpm) / subdivision;
      step++;
    }
    beatTimer = setTimeout(schedule, 30);
  }

  function draw(): void {
    if (!playing || !context) return;
    while (queue.length && queue[0]!.time <= context.currentTime) currentBeat = queue.shift()!.beat;
    frame = requestAnimationFrame(draw);
  }

  async function toggleMetronome(): Promise<void> {
    if (playing) {
      stopMetronome();
      return;
    }
    const output = await audio();
    step = 0;
    queue = [];
    nextTime = output.currentTime + 0.06;
    playing = true;
    schedule();
    draw();
  }

  function stopMetronome(): void {
    playing = false;
    clearTimeout(beatTimer);
    cancelAnimationFrame(frame);
    currentBeat = -1;
  }

  const setBpm = (value: number): void => void (bpm = clampBpm(value));

  function tap(): void {
    taps = [...taps, performance.now()].slice(-9);
    const tempo = tapTempo(taps);
    if (tempo) bpm = tempo;
  }

  function selectTab(value: "tuner" | "metronome"): void {
    if (value === tab) return;
    stopTuner();
    stopMetronome();
    tab = value;
  }

  function onKeydown(event: KeyboardEvent): void {
    if (tab !== "metronome") return;
    if (event.target instanceof HTMLElement && event.target.closest("input, select, textarea, button, a, dialog")) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.code === "Space") {
      event.preventDefault();
      void toggleMetronome();
    } else if (event.key.toLowerCase() === "t") tap();
  }

  onMount(() => () => {
    stopTuner();
    stopMetronome();
    void context?.close();
  });
</script>

<svelte:window onkeydown={onKeydown} />
<svelte:document onvisibilitychange={schedule} />

<ToolWorkbench>
  <div class="wb-tabs">
    <button class="wb-plain" aria-pressed={tab === "tuner"} onclick={() => selectTab("tuner")}>Tuner</button>
    <button class="wb-plain" aria-pressed={tab === "metronome"} onclick={() => selectTab("metronome")}>Metronome</button>
  </div>

  {#if tab === "tuner"}
    <section class="wb-panel panel">
      <div class="wb-panel-heading">
        <span>Tuner</span>
        <span class="wb-spacer"></span>
        {#if listening}
          <button onclick={stopTuner}><MicOff size={14} /> Stop</button>
        {:else}
          <button class="primary" onclick={startTuner}><Mic size={14} /> Start</button>
        {/if}
      </div>
      <div class="wb-padded stack">
        {#if error}<p class="wb-error" role="alert">{error}</p>{/if}
        <div class="display" class:good={inTune}>
          <strong class="note">{reading ? midiName(reading.midi) : "–"}</strong>
          <div class="scale" aria-hidden="true">
            <span class="zone"></span>
            {#if reading}<span class="needle" style={`left: ${50 + Math.max(-50, Math.min(50, reading.cents))}%`}></span>{/if}
          </div>
          <div class="ends wb-small wb-muted" aria-hidden="true"><span>−50</span><span>0</span><span>+50</span></div>
          <p class="advice">{advice}</p>
          <p class="wb-small wb-muted wb-mono">{reading && frequency ? `${frequency.toFixed(1)} Hz · ${reading.cents > 0 ? "+" : ""}${reading.cents.toFixed(0)} cents` : " "}</p>
        </div>
        <div class="wb-toolbar">
          <label class="wb-field grow">Instrument
            <select bind:value={tuningId} onchange={() => (lockedString = null)}>
              {#each TUNINGS as item (item.id)}<option value={item.id}>{item.label}</option>{/each}
            </select>
          </label>
          <label class="wb-field">A4 (Hz)<input type="number" min="400" max="480" bind:value={a4} /></label>
        </div>
        {#if tuning.strings.length}
          <div class="wb-toolbar">
            {#each tuning.strings as midi, index (index)}
              <button aria-pressed={lockedString === midi} class:active={reading?.midi === midi} onclick={() => { lockedString = lockedString === midi ? null : midi; void playNote(midi); }}>{midiName(midi)}</button>
            {/each}
          </div>
          <p class="wb-small wb-muted">Select a string to hear it and tune only that string. Select it again for automatic detection.</p>
        {/if}
      </div>
    </section>
    <p class="wb-small wb-muted">Sound from the microphone is analyzed on this device and is not recorded.</p>
  {:else}
    <section class="wb-panel panel">
      <div class="wb-panel-heading">
        <span>Metronome</span>
        <span class="wb-spacer"></span>
        <button class="primary" onclick={toggleMetronome}>{#if playing}<Pause size={14} /> Stop{:else}<Play size={14} /> Start{/if}</button>
      </div>
      <div class="wb-padded stack">
        <div class="tempo">
          <button class="wb-icon" onclick={() => setBpm(bpm - 1)} aria-label="Slower"><Minus size={16} /></button>
          <div><strong class="note">{clampBpm(bpm)}</strong><p class="wb-muted">BPM · {tempoName(clampBpm(bpm))}</p></div>
          <button class="wb-icon" onclick={() => setBpm(bpm + 1)} aria-label="Faster"><Plus size={16} /></button>
        </div>
        <input type="range" min={MIN_BPM} max={MAX_BPM} bind:value={bpm} aria-label="Tempo" />
        <div class="lights" aria-hidden="true">
          {#each { length: beats } as _, index (index)}<span class:on={currentBeat === index} class:first={accent && index === 0}></span>{/each}
        </div>
        <button onclick={tap}>Tap tempo</button>
        <div class="wb-toolbar">
          <label class="wb-field">Beats per bar
            <select bind:value={beats}>{#each { length: 12 } as _, index (index)}<option value={index + 1}>{index + 1}</option>{/each}</select>
          </label>
          <label class="wb-field grow">Clicks
            <select bind:value={subdivision}>{#each SUBDIVISIONS as item (item.value)}<option value={item.value}>{item.label}</option>{/each}</select>
          </label>
        </div>
        <label class="wb-check"><input type="checkbox" bind:checked={accent} /> Accent the first beat</label>
        <label class="wb-field">Volume<input type="range" min="0" max="100" bind:value={volume} /></label>
        <p class="wb-shortcuts"><span><kbd>Space</kbd> start or stop</span><span><kbd>T</kbd> tap tempo</span></p>
      </div>
    </section>
  {/if}
</ToolWorkbench>

<style>
  .panel { width: 100%; max-width: 36rem; }
  .stack { display: flex; flex-direction: column; gap: 1rem; }
  .grow { flex: 1; min-width: 0; }
  .display { text-align: center; }
  .note { display: block; font-size: 4rem; line-height: 1.2; font-variant-numeric: tabular-nums; }
  .good .note, .good .advice { color: #16a34a; }
  .advice { font-weight: 600; min-height: 1.5em; }
  .scale { position: relative; height: 2rem; margin-top: .5rem; border: 1px solid var(--color-border); background: var(--color-bg); }
  .zone { position: absolute; inset: 0 45%; background: rgb(22 163 74 / .25); }
  .needle { position: absolute; top: 0; bottom: 0; width: 4px; margin-left: -2px; background: var(--color-text); transition: left .08s linear; }
  .good .needle { background: #16a34a; }
  .ends { display: flex; justify-content: space-between; }
  .active { border-color: #16a34a !important; }
  .tempo { display: flex; align-items: center; justify-content: space-between; text-align: center; }
  .lights { display: flex; flex-wrap: wrap; justify-content: center; gap: .6rem; min-height: 1.4rem; }
  .lights span { width: 1.4rem; height: 1.4rem; border: 2px solid var(--color-border); border-radius: 50%; }
  .lights .first { border-color: var(--color-text-muted); }
  .lights .on { background: var(--color-accent); border-color: var(--color-accent); }
</style>
