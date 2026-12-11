<script lang="ts">
  import { untrack } from "svelte";
  import { Download, Pause, Play, Square } from "@lucide/svelte";
  import ToolWorkbench from "../ui/ToolWorkbench.svelte";
  import { splitForSpeech } from "../../lib/speech.ts";

  interface VoiceOption { name: string; lang: string; local: boolean; default: boolean; voice: SpeechSynthesisVoice }

  const SAMPLE = "Text to speech turns written words into audio. Paste an article, choose a voice, and listen while you do something else. Adjust the speed and pitch until it sounds right.";

  let supported = $state<boolean | null>(null);
  let text = $state<string>("");
  let voices = $state.raw<VoiceOption[]>([]);
  let voiceName = $state<string>("");
  let languageFilter = $state<string>("");
  let rate = $state<number>(1);
  let pitch = $state<number>(1);
  let volume = $state<number>(1);
  let speaking = $state<boolean>(false);
  let paused = $state<boolean>(false);
  let highlight = $state<{ start: number; end: number } | null>(null);
  let chunkIndex = $state<number>(0);
  let chunkCount = $state<number>(0);
  let error = $state<string>("");
  let runId = 0;

  const languages = $derived([...new Set(voices.map((voice) => voice.lang.split("-")[0]!.toLowerCase()))].sort());
  const filtered = $derived(voices.filter((voice) => !languageFilter || voice.lang.toLowerCase().startsWith(languageFilter)));
  const words = $derived(text.trim() ? text.trim().split(/\s+/).length : 0);
  const minutes = $derived(words / (160 * rate));
  const displayNames = typeof Intl !== "undefined" && "DisplayNames" in Intl ? new Intl.DisplayNames(undefined, { type: "language" }) : null;

  function languageName(code: string): string {
    try {
      return displayNames?.of(code) ?? code;
    } catch {
      return code;
    }
  }

  $effect(() => {
    supported = "speechSynthesis" in window;
    if (!supported) return;
    const load = (): void => untrack(() => {
      voices = speechSynthesis.getVoices()
        .map((voice) => ({ name: voice.name, lang: voice.lang, local: voice.localService, default: voice.default, voice }))
        .sort((a, b) => a.lang.localeCompare(b.lang) || a.name.localeCompare(b.name));
      if (!voiceName || !voices.some((voice) => voice.name === voiceName)) {
        const preferred = voices.find((voice) => voice.lang.startsWith(navigator.language)) ?? voices.find((voice) => voice.default) ?? voices[0];
        voiceName = preferred?.name ?? "";
        languageFilter = preferred ? preferred.lang.split("-")[0]!.toLowerCase() : "";
      }
    });
    load();
    speechSynthesis.addEventListener("voiceschanged", load);
    return () => {
      speechSynthesis.removeEventListener("voiceschanged", load);
      speechSynthesis.cancel();
    };
  });

  function speak(): void {
    if (!supported || !text.trim()) return;
    error = "";
    speechSynthesis.cancel();
    const id = ++runId;
    // Long utterances stop silently in some browsers, so speak sentence-sized chunks.
    const chunks = splitForSpeech(text);
    chunkCount = chunks.length;
    const voice = voices.find((item) => item.name === voiceName)?.voice;
    const speakChunk = (index: number): void => {
      if (id !== runId) return;
      if (index >= chunks.length) {
        speaking = false;
        paused = false;
        highlight = null;
        return;
      }
      chunkIndex = index;
      const chunk = chunks[index]!;
      const utterance = new SpeechSynthesisUtterance(chunk.text);
      if (voice) {
        utterance.voice = voice;
        utterance.lang = voice.lang;
      }
      utterance.rate = rate;
      utterance.pitch = pitch;
      utterance.volume = volume;
      utterance.onboundary = (event) => {
        if (event.name !== "word") return;
        const start = chunk.start + event.charIndex;
        const length = event.charLength || (/^\S+/.exec(chunk.text.slice(event.charIndex))?.[0].length ?? 0);
        highlight = { start, end: start + length };
      };
      utterance.onend = () => speakChunk(index + 1);
      utterance.onerror = (event) => {
        if (event.error === "interrupted" || event.error === "canceled") return;
        error = `Speech stopped: ${event.error}. Try another voice.`;
        speaking = false;
      };
      speechSynthesis.speak(utterance);
    };
    speaking = true;
    paused = false;
    speakChunk(0);
  }

  function togglePause(): void {
    if (paused) speechSynthesis.resume();
    else speechSynthesis.pause();
    paused = !paused;
  }

  function stop(): void {
    runId++;
    speechSynthesis.cancel();
    speaking = false;
    paused = false;
    highlight = null;
  }

  async function openFile(event: Event): Promise<void> {
    const file = (event.currentTarget as HTMLInputElement).files?.[0];
    if (file) text = await file.text();
  }
</script>

<ToolWorkbench description="Read text aloud with the voices built into your device and browser. Choose a language and voice, change speed and pitch, and follow along as each word is highlighted. No account or upload is needed; voices marked online may be processed by your browser vendor's speech service.">
  {#if supported === false}
    <p class="wb-error">Speech synthesis is not available in this browser.</p>
  {/if}

  <section class="wb-panel">
    <div class="wb-panel-heading">
      <span>Text</span>
      <span class="wb-small wb-muted">{words.toLocaleString()} words · about {minutes < 1 ? `${Math.max(1, Math.round(minutes * 60))} sec` : `${Math.round(minutes)} min`}</span>
      <span class="wb-spacer"></span>
      {#if !text}<button class="wb-small" onclick={() => (text = SAMPLE)}>Load example</button>{/if}
      <label class="wb-button wb-small">Open .txt<input class="wb-file-input" type="file" accept=".txt,.md,text/plain" onchange={openFile} /></label>
    </div>
    {#if speaking}
      <div class="wb-padded reading" aria-live="off">
        {#if highlight}{text.slice(0, highlight.start)}<mark>{text.slice(highlight.start, highlight.end)}</mark>{text.slice(highlight.end)}{:else}{text}{/if}
      </div>
    {:else}
      <label class="visually-hidden" for="tts-input">Text to read aloud</label>
      <textarea id="tts-input" class="tts-input" bind:value={text} placeholder="Type or paste text to read aloud…"></textarea>
    {/if}
  </section>

  <section class="wb-panel">
    <div class="wb-padded controls">
      <label class="wb-field">Language
        <select bind:value={languageFilter}>
          <option value="">All ({voices.length} voices)</option>
          {#each languages as code (code)}<option value={code}>{languageName(code)}</option>{/each}
        </select>
      </label>
      <label class="wb-field voice">Voice
        <select bind:value={voiceName}>
          {#each filtered as voice (voice.name)}<option value={voice.name}>{voice.name} ({voice.lang}){voice.local ? "" : " · online"}</option>{/each}
        </select>
      </label>
      <label class="wb-field">Speed {rate.toFixed(1)}× <input type="range" min="0.5" max="2" step="0.1" bind:value={rate} /></label>
      <label class="wb-field">Pitch {pitch.toFixed(1)} <input type="range" min="0" max="2" step="0.1" bind:value={pitch} /></label>
      <label class="wb-field">Volume {Math.round(volume * 100)}% <input type="range" min="0" max="1" step="0.05" bind:value={volume} /></label>
    </div>
    <div class="wb-padded wb-toolbar actions">
      {#if !speaking}
        <button class="primary" onclick={speak} disabled={!supported || !text.trim()}><Play size={15} /> Read aloud</button>
      {:else}
        <button onclick={togglePause}>{#if paused}<Play size={15} /> Resume{:else}<Pause size={15} /> Pause{/if}</button>
        <button onclick={stop}><Square size={14} /> Stop</button>
        <span class="wb-small wb-muted">Part {chunkIndex + 1} of {chunkCount}</span>
      {/if}
    </div>
  </section>

  {#if error}<p class="wb-error" role="alert">{error}</p>{/if}
  <p class="wb-small wb-muted">
    <Download size={12} /> Browsers do not let pages record their built-in voices, so audio download is not available. To get an audio file, use your operating system's speech feature, for example <code class="wb-mono">say -o out.aiff</code> on macOS. For transcription in the other direction, use <a class="wb-link" href="/ai/whisper/">Whisper STT</a>.
  </p>
</ToolWorkbench>

<style>
  .visually-hidden { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
  :global(.workbench) .tts-input { border: 0; width: 100%; min-height: 14rem; display: block; font-size: 1rem; line-height: 1.7; resize: vertical; }
  .reading { min-height: 14rem; max-height: 28rem; overflow: auto; font-size: 1rem; line-height: 1.7; white-space: pre-wrap; }
  .reading mark { background: color-mix(in srgb, #eab308 45%, transparent); color: inherit; }
  .controls { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 12rem), 1fr)); gap: .75rem 1rem; }
  .voice { grid-column: span 2; }
  @media (max-width: 640px) { .voice { grid-column: auto; } }
  .actions { padding-top: 0; }
</style>
