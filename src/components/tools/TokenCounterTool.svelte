<script lang="ts">
  import { ClipboardPaste, Eraser } from "@lucide/svelte";
  import FileDropZone from "../ui/FileDropZone.svelte";
  import ToolWorkbench from "../ui/ToolWorkbench.svelte";
  import { errorMessage } from "../../lib/workbench.ts";

  type EncodingName = "o200k_base" | "cl100k_base";
  interface Encoding {
    encode: (text: string, options?: { disallowedSpecial?: Set<string>; allowedSpecial?: Set<string> }) => number[];
    decode: (tokens: Iterable<number>) => string;
    decodeGenerator: (tokens: Iterable<number>) => Generator<string, void, void>;
  }
  interface ModelLimit {
    id: string;
    contextWindow: number;
    maxOutput: number;
  }

  const ENCODINGS: { id: EncodingName; label: string; models: string }[] = [
    { id: "o200k_base", label: "o200k_base", models: "GPT-5, GPT-4.1, GPT-4o, o3, o4-mini, gpt-oss" },
    { id: "cl100k_base", label: "cl100k_base", models: "GPT-4, GPT-3.5 Turbo, text-embedding-3" },
  ];
  const MODEL_IDS = ["gpt-5.5", "gpt-5.4", "gpt-5.4-mini", "gpt-5", "gpt-5-mini", "gpt-4.1", "gpt-4.1-mini", "gpt-4o", "gpt-4o-mini", "o3", "o4-mini", "gpt-oss-120b", "gpt-4-turbo", "gpt-3.5-turbo"];
  const PREVIEW_LIMIT = 4000;
  const COLORS = ["#fde68a", "#bbf7d0", "#bfdbfe", "#fbcfe8", "#ddd6fe", "#fed7aa"];
  const DARK_COLORS = ["#713f12", "#14532d", "#1e3a8a", "#831843", "#4c1d95", "#7c2d12"];

  let text = $state<string>("");
  let encodingName = $state<EncodingName>("o200k_base");
  let encoding = $state<Encoding | null>(null);
  let loading = $state<boolean>(true);
  let error = $state<string>("");
  let showIds = $state<boolean>(false);
  let inputPrice = $state<number | null>(null);
  let outputPrice = $state<number | null>(null);
  let expectedOutput = $state<number>(500);
  let models = $state<ModelLimit[]>([]);
  let isDark = $state<boolean>(false);

  const cache = new Map<EncodingName, Encoding>();

  $effect(() => {
    const name = encodingName;
    loading = true;
    const load = cache.has(name)
      ? Promise.resolve(cache.get(name)!)
      : (name === "o200k_base" ? import("gpt-tokenizer/encoding/o200k_base") : import("gpt-tokenizer/encoding/cl100k_base")).then((module) => {
          const loaded = module as unknown as Encoding;
          cache.set(name, loaded);
          return loaded;
        });
    load
      .then((loaded) => {
        if (encodingName === name) encoding = loaded;
      })
      .catch((issue: unknown) => (error = `Could not load the tokenizer: ${errorMessage(issue)}`))
      .finally(() => (loading = false));
  });

  $effect(() => {
    import("gpt-tokenizer/models").then((specs) => {
      const table = specs as unknown as Record<string, { context_window?: number; max_output_tokens?: number } | undefined>;
      models = MODEL_IDS.flatMap((id) => {
        const spec = table[id];
        return spec?.context_window ? [{ id, contextWindow: spec.context_window, maxOutput: spec.max_output_tokens ?? 0 }] : [];
      });
    });
    isDark = document.documentElement.classList.contains("dark");
    const observer = new MutationObserver(() => (isDark = document.documentElement.classList.contains("dark")));
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  });

  // Tokenizing very long input on every keystroke is slow; wait for a pause.
  let source = $state<string>("");
  $effect(() => {
    const value = text;
    if (value.length < 20_000) {
      source = value;
      return;
    }
    const timer = setTimeout(() => (source = value), 300);
    return () => clearTimeout(timer);
  });

  const tokens = $derived.by((): number[] => {
    if (!encoding || !source) return [];
    // Count special-token strings such as <|endoftext|> as plain text, the way APIs treat user input.
    return encoding.encode(source, { disallowedSpecial: new Set() });
  });
  const pieces = $derived.by(() => {
    if (!encoding || !tokens.length) return [];
    const preview = tokens.slice(0, PREVIEW_LIMIT);
    return [...encoding.decodeGenerator(preview)].map((piece, index) => ({ piece, id: preview[index]! }));
  });
  const characters = $derived([...source].length);
  const words = $derived(source.trim() ? source.trim().split(/\s+/).length : 0);
  const inputCost = $derived(inputPrice ? (tokens.length / 1_000_000) * inputPrice : null);
  const outputCost = $derived(outputPrice ? (expectedOutput / 1_000_000) * outputPrice : null);

  function visible(piece: string): string {
    return piece.replace(/ /g, "·").replace(/\n/g, "↵\n").replace(/\t/g, "→");
  }

  function money(value: number): string {
    return value < 0.01 ? `$${value.toFixed(6)}` : `$${value.toFixed(4)}`;
  }

  async function openFiles(files: File[]): Promise<void> {
    const file = files[0];
    if (!file) return;
    try {
      if (file.size > 10 * 1024 * 1024) throw new Error("Choose a text file under 10 MB.");
      text = await file.text();
      error = "";
    } catch (issue) {
      error = errorMessage(issue);
    }
  }

  async function paste(): Promise<void> {
    try {
      text = await navigator.clipboard.readText();
    } catch {
      error = "Clipboard access was denied. Paste into the text box instead.";
    }
  }
</script>

<ToolWorkbench description="Count the tokens in a prompt with the same tokenizers OpenAI models use, see how the text is split, check whether it fits a model's context window, and estimate the cost. Tokenizing runs in your browser; your text is not sent to any API.">
  <section class="wb-panel">
    <div class="wb-panel-heading">
      <label for="encoding">Tokenizer</label>
      <select id="encoding" bind:value={encodingName}>
        {#each ENCODINGS as option (option.id)}<option value={option.id}>{option.label}</option>{/each}
      </select>
      <span class="wb-small wb-muted">{ENCODINGS.find((option) => option.id === encodingName)?.models}</span>
      <span class="wb-spacer"></span>
      <button onclick={paste}><ClipboardPaste size={14} /> Paste</button>
      <button onclick={() => (text = "")} disabled={!text}><Eraser size={14} /> Clear</button>
    </div>
    <label class="visually-hidden" for="token-input">Text to tokenize</label>
    <textarea id="token-input" class="wb-code token-input" bind:value={text} placeholder="Paste a prompt, document, or code…"></textarea>
  </section>
  <FileDropZone compact title="Or open a text file" hint="Prompts, code, Markdown, JSON, or logs. Files stay on your device." onfiles={openFiles} />
  {#if error}<p class="wb-error" role="alert">{error}</p>{/if}

  <div class="wb-stats" aria-live="polite">
    <span><strong>{loading ? "…" : tokens.length.toLocaleString()}</strong> tokens</span>
    <span><strong>{characters.toLocaleString()}</strong> characters</span>
    <span><strong>{words.toLocaleString()}</strong> words</span>
    {#if tokens.length}<span><strong>{(characters / tokens.length).toFixed(2)}</strong> characters per token</span>{/if}
  </div>

  <section class="wb-panel">
    <div class="wb-panel-heading">
      <span>Tokens</span>
      {#if tokens.length > PREVIEW_LIMIT}<span class="wb-small wb-muted">showing the first {PREVIEW_LIMIT.toLocaleString()}</span>{/if}
      <span class="wb-spacer"></span>
      <label class="wb-check wb-small"><input type="checkbox" bind:checked={showIds} /> Show token IDs</label>
    </div>
    {#if !pieces.length}
      <p class="wb-padded wb-muted wb-small">Tokens appear here as you type. Spaces are shown as · and line breaks as ↵.</p>
    {:else if showIds}
      <p class="wb-padded wb-mono ids">{tokens.slice(0, PREVIEW_LIMIT).join(", ")}</p>
    {:else}
      <p class="wb-padded tokens wb-mono">
        {#each pieces as item, index (index)}<span class="token" style={`background: ${(isDark ? DARK_COLORS : COLORS)[index % COLORS.length]}`} title={`Token ${item.id}`}>{visible(item.piece)}</span>{/each}
      </p>
    {/if}
  </section>

  <div class="columns">
    <section class="wb-panel">
      <div class="wb-panel-heading">Context window</div>
      <div class="wb-scroll">
        <table>
          <thead><tr><th>Model</th><th>Context</th><th>Used</th></tr></thead>
          <tbody>
            {#each models as model (model.id)}
              {@const used = model.contextWindow ? tokens.length / model.contextWindow : 0}
              <tr class:over={used > 1}>
                <td class="wb-mono">{model.id}</td>
                <td>{model.contextWindow.toLocaleString()}</td>
                <td class="usage">
                  <span class="bar" aria-hidden="true"><span style={`width: ${Math.min(100, used * 100)}%`}></span></span>
                  <span class="percent">{used > 0 && used < 0.001 ? "<0.1" : (used * 100).toFixed(1)}%</span>
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
      <p class="wb-padded wb-small wb-muted">Chat requests add a few tokens per message for roles and formatting. Leave room for the reply too.</p>
    </section>

    <section class="wb-panel">
      <div class="wb-panel-heading">Cost estimate</div>
      <div class="wb-padded cost">
        <label class="wb-field">Input price, $ per 1M tokens <input type="number" min="0" step="0.01" bind:value={inputPrice} placeholder="e.g. 1.25" /></label>
        <label class="wb-field">Output price, $ per 1M tokens <input type="number" min="0" step="0.01" bind:value={outputPrice} placeholder="e.g. 10" /></label>
        <label class="wb-field">Expected reply, tokens <input type="number" min="0" step="100" bind:value={expectedOutput} /></label>
      </div>
      <dl class="wb-padded wb-detail-grid">
        <dt>Input</dt><dd>{inputCost === null ? "—" : money(inputCost)}</dd>
        <dt>Output</dt><dd>{outputCost === null ? "—" : money(outputCost)}</dd>
        <dt>Per request</dt><dd><strong>{inputCost === null && outputCost === null ? "—" : money((inputCost ?? 0) + (outputCost ?? 0))}</strong></dd>
        <dt>Per 1,000 requests</dt><dd>{inputCost === null && outputCost === null ? "—" : `$${(((inputCost ?? 0) + (outputCost ?? 0)) * 1000).toFixed(2)}`}</dd>
      </dl>
      <p class="wb-padded wb-small wb-muted">Prices change often, so enter the current price from your provider's pricing page.</p>
    </section>
  </div>

  <p class="wb-small wb-muted">
    Counts are exact for OpenAI models. Claude, Gemini, Llama, and Mistral use their own tokenizers, so treat the count as an estimate for them; it is usually within 10–20%.
    Tokenizer by <a class="wb-link" href="https://github.com/niieani/gpt-tokenizer" target="_blank" rel="noopener noreferrer">gpt-tokenizer</a> (MIT).
  </p>
</ToolWorkbench>

<style>
  .visually-hidden { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
  :global(.workbench) .token-input { border: 0; min-height: 12rem; display: block; }
  .tokens { white-space: pre-wrap; line-height: 1.9; max-height: 28rem; overflow: auto; font-size: .8rem; }
  .token { color: var(--color-text); padding: .1rem 0; box-shadow: inset -1px 0 0 rgb(0 0 0 / .15); }
  .ids { font-size: .75rem; max-height: 28rem; overflow: auto; color: var(--color-text-muted); }
  .columns { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 22rem), 1fr)); gap: 1rem; align-items: start; }
  .usage { display: flex; align-items: center; gap: .6rem; min-width: 9rem; }
  .bar { flex: 1; height: 6px; background: var(--color-bg); }
  .bar > span { display: block; height: 100%; background: var(--color-text-muted); }
  tr.over .bar > span { background: var(--color-error-text); }
  tr.over .percent { color: var(--color-error-text); }
  .percent { width: 3.5rem; text-align: right; font-variant-numeric: tabular-nums; }
  .cost { display: grid; grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr)); gap: .75rem; }
  .cost input { width: 100%; }
</style>
