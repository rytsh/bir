<script lang="ts">
  import { RefreshCw } from "@lucide/svelte";
  import FileDropZone from "../ui/FileDropZone.svelte";
  import ToolWorkbench from "../ui/ToolWorkbench.svelte";
  import {
    SSH_KEY_ALGORITHMS,
    defaultFileName,
    encodeOpenSshPrivateKey,
    generateKey,
    importKeyText,
    keyDetails,
    sshKeygenCommand,
    type SshKeyAlgorithm,
    type SshKeyDetails,
    type SshPrivateKey,
  } from "../../lib/ssh-keys.ts";
  import { downloadBlob, errorMessage } from "../../lib/workbench.ts";

  type Mode = "generate" | "inspect";

  // Chromium appends the extension of the MIME type (.txt for text/plain) when a download name has none, so key files without an extension are saved as octet-stream.
  const KEY_FILE_TYPE = "application/octet-stream";

  let mode = $state<Mode>("generate");
  let algorithm = $state<SshKeyAlgorithm>("ed25519");
  let comment = $state<string>("");
  let generating = $state<boolean>(false);
  let generated = $state<{ key: SshPrivateKey; details: SshKeyDetails; privateKey: string } | null>(null);
  let inspectText = $state<string>("");
  let inspected = $state<{ details: SshKeyDetails; hasPrivate: boolean; key: SshPrivateKey }[]>([]);
  let error = $state<string>("");
  let copied = $state<string>("");

  async function generate(): Promise<void> {
    generating = true;
    error = "";
    try {
      const key = await generateKey(algorithm, comment.trim());
      generated = { key, details: keyDetails(key), privateKey: encodeOpenSshPrivateKey(key) };
    } catch (issue) {
      error = errorMessage(issue);
    } finally {
      generating = false;
    }
  }

  let inspectRun = 0;
  $effect(() => {
    const text = inspectText;
    const run = ++inspectRun;
    if (!text.trim()) {
      inspected = [];
      error = "";
      return;
    }
    importKeyText(text)
      .then((keys) => {
        if (run !== inspectRun) return;
        inspected = keys.map((key) => ({ key, details: keyDetails(key), hasPrivate: Boolean(key.d || key.seed || key.scalar) }));
        error = "";
      })
      .catch((issue: unknown) => {
        if (run !== inspectRun) return;
        inspected = [];
        error = errorMessage(issue);
      });
  });

  async function openFiles(files: File[]): Promise<void> {
    const file = files[0];
    if (!file) return;
    if (file.size > 64 * 1024) {
      error = "Key files are small. Choose a file under 64 KB.";
      return;
    }
    inspectText = await file.text();
  }

  async function copy(value: string, label: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(value);
      copied = label;
      setTimeout(() => {
        if (copied === label) copied = "";
      }, 1400);
    } catch {
      error = "Clipboard access was denied. Select the text and copy it manually.";
    }
  }
</script>

{#snippet copyButton(value: string, id: string, label = "Copy")}
  <button class="wb-plain wb-copy" onclick={() => copy(value, id)}>{copied === id ? "Copied!" : label}</button>
{/snippet}

{#snippet field(label: string, value: string, id: string)}
  <div>
    <div class="row"><span class="wb-label">{label}</span>{@render copyButton(value, id)}</div>
    <div class="wb-value">{value}</div>
  </div>
{/snippet}

<ToolWorkbench>
  <div class="wb-tabs" role="group" aria-label="Mode">
    <button class="wb-plain" aria-pressed={mode === "generate"} onclick={() => { mode = "generate"; error = ""; }}>Generate</button>
    <button class="wb-plain" aria-pressed={mode === "inspect"} onclick={() => { mode = "inspect"; error = ""; }}>Inspect &amp; convert</button>
  </div>

  {#if mode === "generate"}
    <div class="layout">
      <div class="side">
        <div class="algorithms" role="group" aria-label="Key type">
          {#each SSH_KEY_ALGORITHMS as option (option.id)}
            <button class="wb-plain algorithm" aria-pressed={algorithm === option.id} onclick={() => (algorithm = option.id)}>
              <strong>{option.label}</strong>
              <span>{option.note}</span>
            </button>
          {/each}
        </div>
        <label class="wb-field">
          Comment
          <input bind:value={comment} placeholder="you@laptop" spellcheck="false" autocomplete="off" />
        </label>
        <button class="primary" onclick={generate} disabled={generating}>
          <RefreshCw size={15} class={generating ? "spin" : ""} />
          {generating ? "Generating…" : generated ? "Generate again" : "Generate key"}
        </button>
        <p class="wb-small wb-muted">
          Same as <code class="wb-mono">{sshKeygenCommand(algorithm, comment.trim())}</code> without a passphrase.
        </p>
      </div>

      <div class="results">
        {#if generated}
          {@const name = defaultFileName(generated.key)}
          <section class="wb-panel wb-padded">
            <div class="row">
              <span class="wb-label">Public key</span>
              <span class="wb-small wb-muted">{name}.pub</span>
              <span class="wb-spacer"></span>
              {@render copyButton(generated.details.publicKey, "public")}
              <button class="wb-plain wb-copy" onclick={() => downloadBlob(`${generated!.details.publicKey}\n`, `${name}.pub`, KEY_FILE_TYPE)}>Download</button>
            </div>
            <div class="wb-value">{generated.details.publicKey}</div>
          </section>

          <section class="wb-panel wb-padded">
            <div class="row">
              <span class="wb-label">Private key</span>
              <span class="wb-small wb-muted">{name}</span>
              <span class="wb-spacer"></span>
              {@render copyButton(generated.privateKey, "private")}
              <button class="wb-plain wb-copy" onclick={() => downloadBlob(generated!.privateKey, name, KEY_FILE_TYPE)}>Download</button>
            </div>
            <pre class="wb-value private">{generated.privateKey}</pre>
            <p class="wb-small wb-muted note">
              The private key is not protected by a passphrase. After saving it, run
              <code class="wb-mono">chmod 600 ~/.ssh/{name}</code> and add a passphrase with
              <code class="wb-mono">ssh-keygen -p -f ~/.ssh/{name}</code>.
            </p>
          </section>

          <section class="wb-panel wb-padded fields">
            {@render field("SHA256 fingerprint", generated.details.sha256, "sha256")}
            {@render field("MD5 fingerprint", generated.details.md5, "md5")}
          </section>
        {:else}
          <div class="wb-panel wb-empty">Choose a key type and generate a key pair. It will appear here.</div>
        {/if}
      </div>
    </div>
  {:else}
    <FileDropZone compact title="Open a key file" hint="id_ed25519, id_rsa.pub, authorized_keys, or a PEM key. Files stay on your device." onfiles={openFiles} />
    <section class="wb-panel wb-padded">
      <div class="row">
        <label class="wb-label" for="ssh-inspect">Key text</label>
        <button class="wb-plain wb-copy" disabled={!inspectText} onclick={() => (inspectText = "")}>Clear</button>
      </div>
      <textarea
        id="ssh-inspect"
        class="wb-code inspect-input"
        bind:value={inspectText}
        spellcheck="false"
        placeholder={"Paste an OpenSSH public key (ssh-ed25519 AAAA…), several authorized_keys lines,\nan OpenSSH private key, or a PEM key (BEGIN PUBLIC KEY / PRIVATE KEY / RSA PRIVATE KEY / EC PRIVATE KEY)."}
      ></textarea>
    </section>

    {#each inspected as item, index (index)}
      {@const name = defaultFileName(item.key)}
      <section class="wb-panel wb-padded fields">
        <div class="row">
          <strong>{item.details.label}</strong>
          {#if item.details.comment}<span class="wb-small wb-muted">{item.details.comment}</span>{/if}
          <span class="wb-small wb-muted">{item.hasPrivate ? "Private and public key" : "Public key only"}{item.details.bits ? ` · ${item.details.bits} bits` : ""}</span>
          <span class="wb-spacer"></span>
          {#if item.hasPrivate}
            <button class="wb-plain wb-copy" onclick={() => downloadBlob(encodeOpenSshPrivateKey(item.key), name, KEY_FILE_TYPE)}>Download OpenSSH private key</button>
          {/if}
        </div>
        {@render field("Public key", item.details.publicKey, `pub${index}`)}
        {@render field("SHA256 fingerprint", item.details.sha256, `sha${index}`)}
        {@render field("MD5 fingerprint", item.details.md5, `md5${index}`)}
        {#if item.key.type === "ssh-rsa" && item.details.bits < 2048}
          <p class="wb-error wb-small">RSA keys under 2048 bits are considered weak. Generate a new Ed25519 key instead.</p>
        {:else if item.key.type === "ssh-dss"}
          <p class="wb-error wb-small">DSA keys are disabled by default since OpenSSH 7.0. Replace this key.</p>
        {/if}
      </section>
    {/each}
  {/if}

  {#if error}<p class="wb-error" role="alert">{error}</p>{/if}
  <p class="wb-small wb-muted">Keys are generated and read locally. Nothing is uploaded or stored.</p>
</ToolWorkbench>

<style>
  .layout { display: grid; grid-template-columns: 16rem minmax(0, 1fr); gap: 1.5rem; align-items: start; }
  .side, .results { display: flex; flex-direction: column; gap: 1rem; min-width: 0; }
  .algorithms { border: 1px solid var(--color-border); background: var(--color-bg-alt); }
  .algorithm { display: flex; justify-content: space-between; align-items: baseline; gap: .75rem; width: 100%; padding: .6rem .75rem; border-left: 2px solid transparent; text-align: left; cursor: pointer; }
  .algorithm + .algorithm { border-top: 1px solid var(--color-border); }
  .algorithm:hover { background: var(--color-bg); }
  .algorithm[aria-pressed="true"] { border-left-color: var(--color-accent); background: var(--color-bg); }
  .algorithm strong { font-weight: 500; white-space: nowrap; }
  .algorithm span { font-size: .7rem; color: var(--color-text-muted); text-align: right; }
  .row { display: flex; flex-wrap: wrap; align-items: center; gap: .25rem .75rem; margin-bottom: .5rem; }
  .row > .wb-label:first-child:nth-last-child(2) { flex: 1; }
  .fields { display: flex; flex-direction: column; gap: 1rem; }
  .fields > .row { margin: 0; }
  .private { margin: 0; max-height: 22rem; overflow: auto; font-size: .75rem; }
  .note { margin-top: .75rem; }
  .inspect-input { min-height: 10rem; display: block; }
  :global(.spin) { animation: spin 1s linear infinite; }
  @keyframes spin { to { transform: rotate(360deg); } }
  @media (max-width: 800px) { .layout { grid-template-columns: minmax(0, 1fr); } }
  @media (prefers-reduced-motion: reduce) { :global(.spin) { animation: none; } }
</style>
