<script lang="ts">
  import { Check, Copy, Eye, EyeOff, RefreshCw } from "@lucide/svelte";
  import ToolWorkbench from "../ui/ToolWorkbench.svelte";
  import { checkPassword, formatCrackTime, generatePassphrase, type PatternKind } from "../../lib/password-strength.ts";

  let password = $state<string>("");
  let visible = $state<boolean>(false);
  let personal = $state<string>("");
  let copied = $state<string>("");

  let words = $state<number>(5);
  let separator = $state<string>("-");
  let capitalize = $state<boolean>(true);
  let addNumber = $state<boolean>(false);
  let phrase = $state<{ passphrase: string; bits: number }>({ passphrase: "", bits: 0 });

  const result = $derived(password ? checkPassword(password, personal.split(/[\s,@.]+/)) : null);
  const SCORE_COLORS = ["#dc2626", "#ea580c", "#ca8a04", "#16a34a", "#15803d"];
  const KIND_LABELS: Record<PatternKind, string> = {
    common: "Common",
    word: "Word",
    keyboard: "Keyboard",
    sequence: "Sequence",
    repeat: "Repeat",
    date: "Date",
    separator: "Separator",
    brute: "Random",
  };

  function regenerate(): void {
    phrase = generatePassphrase({ words, separator, capitalize, addNumber });
  }

  $effect(() => {
    void [words, separator, capitalize, addNumber];
    regenerate();
  });

  async function copy(value: string, label: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(value);
      copied = label;
      setTimeout(() => {
        if (copied === label) copied = "";
      }, 1400);
    } catch {
      copied = "";
    }
  }
</script>

<ToolWorkbench description="Check how long a password would take to crack. The estimate looks for common passwords, dictionary words, keyboard patterns, sequences, repeats, and dates the way real cracking tools do, instead of only counting character types. Your password is checked in this page and never sent anywhere.">
  <section class="wb-panel">
    <div class="wb-panel-heading">Check a password</div>
    <div class="wb-padded check">
      <div class="password-row">
        <label class="visually-hidden" for="password-input">Password</label>
        <input id="password-input" class="wb-mono password-input" type={visible ? "text" : "password"} bind:value={password} placeholder="Type a password to test" autocomplete="off" spellcheck="false" />
        <button class="wb-icon" onclick={() => (visible = !visible)} aria-label={visible ? "Hide password" : "Show password"} title={visible ? "Hide" : "Show"}>
          {#if visible}<EyeOff size={16} />{:else}<Eye size={16} />{/if}
        </button>
      </div>
      <label class="wb-field">
        Your name, email, or the site (optional)
        <input bind:value={personal} placeholder="jane doe, jane@example.com, example" autocomplete="off" spellcheck="false" />
      </label>
    </div>

    {#if result}
      <div class="wb-padded verdict">
        <div class="meter" role="meter" aria-valuemin="0" aria-valuemax="4" aria-valuenow={result.score} aria-label="Password strength">
          {#each [0, 1, 2, 3, 4] as step (step)}
            <span style={step <= result.score ? `background: ${SCORE_COLORS[result.score]}` : ""}></span>
          {/each}
        </div>
        <div class="verdict-text">
          <strong style={`color: ${SCORE_COLORS[result.score]}`}>{result.label}</strong>
          <span class="wb-muted">about 10<sup>{result.log10Guesses.toFixed(1)}</sup> guesses · {Math.round(result.bits)} bits</span>
        </div>
      </div>

      <div class="wb-scroll">
        <table>
          <thead><tr><th>Attack</th><th>Time to crack (average)</th></tr></thead>
          <tbody>
            {#each result.crackTimes as attack (attack.label)}
              <tr><td>{attack.label}</td><td class="wb-mono">{formatCrackTime(attack.seconds)}</td></tr>
            {/each}
          </tbody>
        </table>
      </div>

      <div class="wb-padded">
        <div class="wb-small wb-muted heading">How an attacker would see it</div>
        <div class="parts">
          {#each result.matches as match, index (index)}
            <span class="part kind-{match.kind}" title={match.note}>
              <code class="wb-mono">{visible ? match.token : "•".repeat(match.token.length)}</code>
              <small>{KIND_LABELS[match.kind]}</small>
            </span>
          {/each}
        </div>
        <ul class="notes wb-small">
          {#each result.matches.filter((match) => match.kind !== "brute" && match.kind !== "separator") as match, index (index)}
            <li><code class="wb-mono">{visible ? match.token : "•".repeat(match.token.length)}</code>: {match.note}</li>
          {/each}
        </ul>
      </div>

      {#if result.warnings.length || result.suggestions.length}
        <div class="wb-padded advice">
          {#each result.warnings as warning (warning)}<p class="warning">{warning}</p>{/each}
          {#each result.suggestions as suggestion (suggestion)}<p class="wb-muted">{suggestion}</p>{/each}
        </div>
      {/if}
    {/if}
  </section>

  <section class="wb-panel">
    <div class="wb-panel-heading">
      <span>Passphrase generator</span>
      <span class="wb-small wb-muted">EFF wordlist, 7,776 words</span>
    </div>
    <div class="wb-padded phrase-options">
      <label class="wb-field">Words <input type="number" min="3" max="12" bind:value={words} /></label>
      <label class="wb-field">
        Separator
        <select bind:value={separator}>
          <option value="-">Hyphen (-)</option>
          <option value=" ">Space</option>
          <option value=".">Period (.)</option>
          <option value="_">Underscore (_)</option>
          <option value="">None</option>
        </select>
      </label>
      <label class="wb-check"><input type="checkbox" bind:checked={capitalize} /> Capitalize</label>
      <label class="wb-check"><input type="checkbox" bind:checked={addNumber} /> Add a digit</label>
    </div>
    <div class="wb-padded phrase-row">
      <code class="wb-mono phrase">{phrase.passphrase}</code>
      <button onclick={regenerate}><RefreshCw size={14} /> New</button>
      <button class="primary" onclick={() => copy(phrase.passphrase, "phrase")}>{#if copied === "phrase"}<Check size={14} /> Copied{:else}<Copy size={14} /> Copy{/if}</button>
      <button onclick={() => { password = phrase.passphrase; visible = true; }}>Test it</button>
    </div>
    <p class="wb-padded wb-small wb-muted entropy">
      {Math.round(phrase.bits)} bits of entropy. An attacker who knows exactly how it was made still needs about 2<sup>{Math.round(phrase.bits - 1)}</sup> guesses on average.
      For a fully random password, use the <a class="wb-link" href="/generators/password/">Password generator</a>.
    </p>
  </section>

  <p class="wb-small wb-muted">
    Estimates are approximate. Common passwords from <a class="wb-link" href="https://github.com/danielmiessler/SecLists" target="_blank" rel="noopener noreferrer">SecLists</a> (MIT);
    wordlist by the <a class="wb-link" href="https://www.eff.org/dice" target="_blank" rel="noopener noreferrer">EFF</a> (CC BY 3.0).
  </p>
</ToolWorkbench>

<style>
  .visually-hidden { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
  .check { display: flex; flex-direction: column; gap: .75rem; }
  .password-row { display: flex; gap: .5rem; }
  .password-input { flex: 1; font-size: 1.05rem; }
  .verdict { display: flex; flex-direction: column; gap: .6rem; padding-top: 0; }
  .meter { display: grid; grid-template-columns: repeat(5, 1fr); gap: 4px; }
  .meter span { height: 6px; background: var(--color-border); }
  .verdict-text { display: flex; flex-wrap: wrap; align-items: baseline; gap: .5rem 1rem; }
  .verdict-text strong { font-size: 1.1rem; }
  .heading { margin-bottom: .5rem; }
  .parts { display: flex; flex-wrap: wrap; gap: .35rem; }
  .part { display: inline-flex; flex-direction: column; padding: .3rem .5rem; border: 1px solid var(--color-border); background: var(--color-bg); border-bottom-width: 3px; }
  .part small { font-size: .65rem; color: var(--color-text-muted); }
  .part.kind-common { border-bottom-color: #dc2626; }
  .part.kind-word { border-bottom-color: #ca8a04; }
  .part.kind-keyboard, .part.kind-sequence, .part.kind-repeat, .part.kind-date { border-bottom-color: #ea580c; }
  .part.kind-brute { border-bottom-color: #16a34a; }
  .part.kind-separator { border-bottom-color: var(--color-border); }
  .notes { margin-top: .6rem; display: flex; flex-direction: column; gap: .2rem; color: var(--color-text-muted); }
  .advice { display: flex; flex-direction: column; gap: .35rem; border-top: 1px solid var(--color-border); line-height: 1.6; }
  .warning { color: var(--color-error-text); }
  .phrase-options { display: flex; flex-wrap: wrap; align-items: flex-end; gap: .75rem 1.25rem; }
  .phrase-row { display: flex; flex-wrap: wrap; align-items: center; gap: .5rem; padding-top: 0; }
  .phrase { flex: 1; min-width: min(100%, 16rem); font-size: 1.05rem; padding: .55rem .7rem; border: 1px solid var(--color-border); background: var(--color-bg); overflow-wrap: anywhere; }
  .entropy { padding-top: 0; line-height: 1.6; }
</style>
