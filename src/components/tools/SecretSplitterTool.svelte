<script lang="ts">
  import { Download, Eye, EyeOff } from "@lucide/svelte";
  import CopyButton from "../ui/CopyButton.svelte";
  import ToolWorkbench from "../ui/ToolWorkbench.svelte";
  import { combineShares, MAX_SHARES, splitSecret } from "../../lib/shamir.ts";
  import { downloadBlob, errorMessage } from "../../lib/workbench.ts";

  let mode = $state<"split" | "combine">("split");
  let secret = $state<string>("");
  let count = $state<number>(5);
  let threshold = $state<number>(3);
  let shares = $state<string[]>([]);
  let madeWith = $state<number>(0);
  let input = $state<string>("");
  let restored = $state<string | null>(null);
  let visible = $state<boolean>(false);
  let error = $state<string>("");

  async function split(): Promise<void> {
    error = "";
    shares = [];
    try {
      shares = await splitSecret(secret, count, threshold);
      madeWith = threshold;
    } catch (issue) {
      error = errorMessage(issue);
    }
  }

  async function combine(): Promise<void> {
    error = "";
    restored = null;
    try {
      restored = await combineShares(input.split(/\s+/).filter(Boolean));
      visible = false;
    } catch (issue) {
      error = errorMessage(issue);
    }
  }

  function download(share: string, index: number): void {
    downloadBlob(`Share ${index + 1} of ${shares.length}. Any ${madeWith} shares restore the secret.\nRestore it at https://1.tools/generators/secret-splitter/\n\n${share}\n`, `share-${index + 1}-of-${shares.length}.txt`, "text/plain");
  }
</script>

<ToolWorkbench>
  <div class="wb-tabs">
    <button class="wb-plain" aria-pressed={mode === "split"} onclick={() => { mode = "split"; error = ""; }}>Split a secret</button>
    <button class="wb-plain" aria-pressed={mode === "combine"} onclick={() => { mode = "combine"; error = ""; }}>Restore a secret</button>
  </div>

  {#if mode === "split"}
    <section class="wb-panel wb-padded stack">
      <label class="wb-field">Secret<textarea class="wb-mono" rows="4" bind:value={secret} oninput={() => (shares = [])} spellcheck="false" autocomplete="off" placeholder="A password, recovery phrase, or private key"></textarea></label>
      <div class="wb-toolbar">
        <label class="wb-field">Shares to make<input type="number" min="2" max={MAX_SHARES} bind:value={count} /></label>
        <label class="wb-field">Needed to restore<input type="number" min="2" max={count} bind:value={threshold} /></label>
        <button class="primary action" onclick={split} disabled={!secret}>Split</button>
      </div>
      <p class="wb-small wb-muted">Any {threshold || "…"} of the {count || "…"} shares restore the secret. Fewer shares reveal nothing except its length.</p>
    </section>
    {#if error}<p class="wb-error" role="alert">{error}</p>{/if}
    {#if shares.length}
      <section class="wb-panel">
        <div class="wb-panel-heading">{shares.length} shares, {madeWith} needed</div>
        {#each shares as share, index (share)}
          <div class="share">
            <strong>{index + 1}</strong><code class="wb-mono">{share}</code>
            <CopyButton text={share} /><button onclick={() => download(share, index)} aria-label={`Download share ${index + 1}`}><Download size={14} /></button>
          </div>
        {/each}
      </section>
      <p class="wb-note">Keep each share in a different place or with a different person. Test that they restore the secret before you delete the original. The shares are lost when you leave this page.</p>
    {/if}
  {:else}
    <section class="wb-panel wb-padded stack">
      <label class="wb-field">Shares, one per line<textarea class="wb-mono" rows="7" bind:value={input} oninput={() => (restored = null)} spellcheck="false" autocomplete="off" placeholder="sss1-…"></textarea></label>
      <div><button class="primary" onclick={combine} disabled={!input.trim()}>Restore</button></div>
    </section>
    {#if error}<p class="wb-error" role="alert">{error}</p>{/if}
    {#if restored !== null}
      <section class="wb-panel">
        <div class="wb-panel-heading"><span>Restored secret</span><span class="wb-spacer"></span><button onclick={() => (visible = !visible)}>{#if visible}<EyeOff size={14} /> Hide{:else}<Eye size={14} /> Show{/if}</button><CopyButton text={restored} /></div>
        <pre class="wb-padded">{visible ? restored : "•".repeat(12)}</pre>
      </section>
    {/if}
  {/if}
  <p class="wb-small wb-muted">Uses Shamir's secret sharing. Everything runs in your browser. Shares work only with this tool, not with other Shamir programs.</p>
</ToolWorkbench>

<style>
  .stack { display: flex; flex-direction: column; gap: 1rem; }
  .action { align-self: flex-end; }
  .share { display: flex; align-items: center; gap: .7rem; padding: .7rem 1rem; border-bottom: 1px solid var(--color-border); }
  .share:last-child { border-bottom: 0; }
  .share code { flex: 1; min-width: 0; font-size: .8rem; max-height: 6rem; overflow: auto; }
  pre { margin: 0; }
</style>
