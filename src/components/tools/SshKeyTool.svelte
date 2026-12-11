<script lang="ts">
  import { Check, Copy, Download, KeyRound, RefreshCw, ScanSearch } from "@lucide/svelte";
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

<ToolWorkbench description="Generate Ed25519, ECDSA, or RSA SSH keys in the OpenSSH format, or inspect an existing public or private key to see its type, size, and SHA256 and MD5 fingerprints. Keys are created with your browser's Web Crypto and never leave this page.">
  <div class="wb-toolbar" role="group" aria-label="Mode">
    <button aria-pressed={mode === "generate"} onclick={() => { mode = "generate"; error = ""; }}><KeyRound size={15} /> Generate</button>
    <button aria-pressed={mode === "inspect"} onclick={() => { mode = "inspect"; error = ""; }}><ScanSearch size={15} /> Inspect &amp; convert</button>
  </div>

  {#if mode === "generate"}
    <section class="wb-panel">
      <div class="wb-panel-heading">Key type</div>
      <div class="wb-padded algorithms">
        {#each SSH_KEY_ALGORITHMS as option (option.id)}
          <button class="algorithm" aria-pressed={algorithm === option.id} onclick={() => (algorithm = option.id)}>
            <strong>{option.label}</strong>
            <span>{option.note}</span>
          </button>
        {/each}
      </div>
      <div class="wb-padded generate-row">
        <label class="wb-field comment-field">
          Comment
          <input bind:value={comment} placeholder="you@laptop" spellcheck="false" autocomplete="off" />
        </label>
        <button class="primary" onclick={generate} disabled={generating}>
          <RefreshCw size={15} class={generating ? "spin" : ""} />
          {generating ? "Generating…" : generated ? "Generate again" : "Generate key"}
        </button>
      </div>
      <p class="wb-padded wb-small wb-muted command">
        Same as <code class="wb-mono">{sshKeygenCommand(algorithm, comment.trim())}</code> without a passphrase.
      </p>
    </section>

    {#if generated}
      {@const name = defaultFileName(generated.key)}
      <section class="wb-panel">
        <div class="wb-panel-heading">
          <span>Public key</span>
          <span class="wb-small wb-muted">{name}.pub</span>
          <span class="wb-spacer"></span>
          <button onclick={() => copy(generated!.details.publicKey, "public")}>{#if copied === "public"}<Check size={14} /> Copied{:else}<Copy size={14} /> Copy{/if}</button>
          <button onclick={() => downloadBlob(`${generated!.details.publicKey}\n`, `${name}.pub`, "text/plain")}><Download size={14} /> Download</button>
        </div>
        <pre class="wb-padded key-text">{generated.details.publicKey}</pre>
        <dl class="wb-padded wb-detail-grid details">
          <dt>Type</dt><dd>{generated.details.label}</dd>
          <dt>SHA256</dt><dd class="wb-mono">{generated.details.sha256}</dd>
          <dt>MD5</dt><dd class="wb-mono">{generated.details.md5}</dd>
        </dl>
      </section>

      <section class="wb-panel">
        <div class="wb-panel-heading">
          <span>Private key</span>
          <span class="wb-small wb-muted">{name}</span>
          <span class="wb-spacer"></span>
          <button onclick={() => copy(generated!.privateKey, "private")}>{#if copied === "private"}<Check size={14} /> Copied{:else}<Copy size={14} /> Copy{/if}</button>
          <button class="primary" onclick={() => downloadBlob(generated!.privateKey, name, "text/plain")}><Download size={14} /> Download</button>
        </div>
        <pre class="wb-padded key-text private">{generated.privateKey}</pre>
        <p class="wb-note wb-small note">
          The private key is not protected by a passphrase. After saving it, run
          <code class="wb-mono">chmod 600 ~/.ssh/{name}</code> and add a passphrase with
          <code class="wb-mono">ssh-keygen -p -f ~/.ssh/{name}</code>.
        </p>
      </section>
    {/if}
  {:else}
    <FileDropZone compact title="Open a key file" hint="id_ed25519, id_rsa.pub, authorized_keys, or a PEM key. Files stay on your device." onfiles={openFiles} />
    <section class="wb-panel">
      <label class="visually-hidden" for="ssh-inspect">Key text</label>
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
      <section class="wb-panel">
        <div class="wb-panel-heading">
          <span>{item.details.label}</span>
          {#if item.details.comment}<span class="wb-small wb-muted">{item.details.comment}</span>{/if}
          <span class="wb-spacer"></span>
          <button onclick={() => copy(item.details.publicKey, `pub${index}`)}>{#if copied === `pub${index}`}<Check size={14} /> Copied{:else}<Copy size={14} /> Copy public key{/if}</button>
          {#if item.hasPrivate}
            <button onclick={() => downloadBlob(encodeOpenSshPrivateKey(item.key), name, "text/plain")}><Download size={14} /> OpenSSH private key</button>
          {/if}
        </div>
        <dl class="wb-padded wb-detail-grid details">
          <dt>Contains</dt><dd>{item.hasPrivate ? "Private and public key" : "Public key only"}</dd>
          <dt>Size</dt><dd>{item.details.bits ? `${item.details.bits} bits` : "Unknown"}</dd>
          <dt>SHA256</dt>
          <dd class="wb-mono fingerprint">
            {item.details.sha256}
            <button class="wb-icon" aria-label="Copy SHA256 fingerprint" onclick={() => copy(item.details.sha256, `sha${index}`)}>{#if copied === `sha${index}`}<Check size={13} />{:else}<Copy size={13} />{/if}</button>
          </dd>
          <dt>MD5</dt><dd class="wb-mono">{item.details.md5}</dd>
          <dt>OpenSSH</dt><dd class="wb-mono">{item.details.publicKey}</dd>
        </dl>
        {#if item.key.type === "ssh-rsa" && item.details.bits < 2048}
          <p class="wb-error wb-small warn">RSA keys under 2048 bits are considered weak. Generate a new Ed25519 key instead.</p>
        {:else if item.key.type === "ssh-dss"}
          <p class="wb-error wb-small warn">DSA keys are disabled by default since OpenSSH 7.0. Replace this key.</p>
        {/if}
      </section>
    {/each}
  {/if}

  {#if error}<p class="wb-error" role="alert">{error}</p>{/if}
  <p class="wb-small wb-muted">Keys are generated and read locally. Nothing is uploaded or stored.</p>
</ToolWorkbench>

<style>
  .visually-hidden { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
  .algorithms { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 10rem), 1fr)); gap: .5rem; }
  :global(.workbench) .algorithm { flex-direction: column; align-items: flex-start; gap: .1rem; text-align: left; padding: .6rem .8rem; }
  .algorithm span { font-size: .75rem; font-weight: 400; opacity: .75; }
  .generate-row { display: flex; flex-wrap: wrap; align-items: flex-end; gap: .75rem; padding-top: 0; }
  .comment-field { flex: 1; min-width: min(100%, 16rem); }
  .command { padding-top: 0; }
  .key-text { margin: 0; border-bottom: 1px solid var(--color-border); max-height: 22rem; overflow: auto; }
  .key-text.private { font-size: .75rem; }
  .details dd { overflow-wrap: anywhere; }
  .fingerprint { display: flex; align-items: center; gap: .5rem; }
  .note, .warn { margin: 0 1rem 1rem; }
  .inspect-input { border: 0; min-height: 10rem; display: block; }
  :global(.spin) { animation: spin 1s linear infinite; }
  @keyframes spin { to { transform: rotate(360deg); } }
  @media (prefers-reduced-motion: reduce) { :global(.spin) { animation: none; } }
</style>
