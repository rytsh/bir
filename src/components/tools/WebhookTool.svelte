<script lang="ts">
  import CopyButton from "../ui/CopyButton.svelte";
  import ToolWorkbench from "../ui/ToolWorkbench.svelte";
  import { PROVIDERS, verifyWebhook, type HashName, type WebhookProvider, type WebhookResult } from "../../lib/webhook.ts";
  import { errorMessage } from "../../lib/workbench.ts";

  let provider = $state<WebhookProvider>("github");
  let secret = $state<string>("");
  let body = $state<string>("");
  let signature = $state<string>("");
  let timestamp = $state<string>("");
  let id = $state<string>("");
  let hash = $state<HashName>("SHA-256");
  let result = $state<WebhookResult | null>(null);
  let error = $state<string>("");

  const info = $derived(PROVIDERS[provider]);

  $effect(() => {
    const input = { provider, secret, body, signature, timestamp, id, hash };
    let active = true;
    result = null;
    error = "";
    if (!secret || !signature.trim()) return;
    verifyWebhook(input).then(
      (value) => { if (active) result = value; },
      (issue: unknown) => { if (active) error = errorMessage(issue); },
    );
    return () => { active = false; };
  });

  // Example from the GitHub documentation.
  function sample(): void {
    provider = "github";
    secret = "It's a Secret to Everybody";
    body = "Hello, World!";
    signature = "sha256=757107ea0eb2509fc211221cce984b8a37570b6d7586c22c46f4379c8b043e17";
  }

  function clear(): void {
    secret = body = signature = timestamp = id = "";
  }
</script>

<ToolWorkbench>
  <div class="wb-toolbar">
    <label class="wb-field">Sent by<select bind:value={provider}>{#each Object.entries(PROVIDERS) as [value, item] (value)}<option {value}>{item.label}</option>{/each}</select></label>
    {#if provider === "custom"}<label class="wb-field">Hash<select bind:value={hash}><option>SHA-256</option><option>SHA-512</option><option>SHA-1</option></select></label>{/if}
    <span class="wb-spacer"></span>
    <button onclick={sample}>Sample</button><button onclick={clear}>Clear</button>
  </div>
  <div class="fields">
    <label class="wb-field">Secret<input class="wb-mono" bind:value={secret} spellcheck="false" autocomplete="off" placeholder={info.secretHint} /></label>
    <label class="wb-field">{info.signatureHeader}<input class="wb-mono" bind:value={signature} spellcheck="false" /></label>
    {#if info.timestampHeader}<label class="wb-field">{info.timestampHeader}<input class="wb-mono" bind:value={timestamp} spellcheck="false" /></label>{/if}
    {#if info.idHeader}<label class="wb-field">{info.idHeader}<input class="wb-mono" bind:value={id} spellcheck="false" /></label>{/if}
  </div>
  <label class="wb-field">Raw request body<textarea class="wb-code" rows="10" bind:value={body} spellcheck="false" placeholder="Paste the body exactly as it was received"></textarea></label>

  <div aria-live="polite">
    {#if error}<p class="wb-error">{error}</p>{/if}
    {#if result}
      <section class="wb-panel">
        <div class="wb-panel-heading"><strong class={result.valid ? "ok" : "bad"}>{result.valid ? "The signature is valid" : "The signature does not match"}</strong></div>
        <div class="wb-padded details">
          {#each result.notes as note (note)}<p>{note}</p>{/each}
          <dl class="wb-detail-grid">
            {#if result.timestamp !== null}<dt>Signed at</dt><dd>{new Date(result.timestamp * 1000).toLocaleString()}</dd>{/if}
            <dt>Expected signature</dt><dd class="wb-mono">{result.expected}</dd>
          </dl>
          <div><CopyButton text={result.expected} label="Copy expected signature" /></div>
        </div>
      </section>
    {/if}
  </div>
  <p class="wb-small wb-muted">The check runs in your browser. The secret and the body are not sent anywhere.</p>
</ToolWorkbench>

<style>
  .fields { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 18rem), 1fr)); gap: 1rem; }
  .details { display: flex; flex-direction: column; gap: .75rem; }
  .details p { margin: 0; }
  dd { overflow-wrap: anywhere; }
  .ok { color: #16a34a; } .bad { color: #dc2626; }
</style>
