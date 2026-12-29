<script lang="ts">
  import CodeMirror from "svelte-codemirror-editor";
  import { EditorView } from "@codemirror/view";
  import {
    createDarkModeObserver,
    getInitialDarkMode,
    createTheme,
    editorHeightExtension,
  } from "../../lib/codemirror.js";
  import { generateRsaPem } from "../../lib/rsa-keys.ts";

  type BitSize = 1024 | 2048 | 3072 | 4096;

  let bitSize = $state<BitSize>(2048);
  let passphrase = $state("");
  let generating = $state(false);
  let error = $state("");
  let copiedPublic = $state(false);
  let copiedPrivate = $state(false);
  let isDark = $state(getInitialDarkMode());
  let hasKeys = $state(false);

  let publicKeyValue = $state("");
  let privateKeyValue = $state("");

  const bitSizes: BitSize[] = [1024, 2048, 3072, 4096];

  const generateKeys = async () => {
    generating = true;
    error = "";
    hasKeys = false;
    publicKeyValue = "";
    privateKeyValue = "";

    try {
      const keys = await generateRsaPem(bitSize, passphrase);
      publicKeyValue = keys.publicKey;
      privateKeyValue = keys.privateKey;
      hasKeys = true;
    } catch (e) {
      error = e instanceof Error ? e.message : "Key generation failed";
    } finally {
      generating = false;
    }
  };

  // Extensions for output editors (read-only)
  let outputExtensions = $derived([
    ...createTheme(isDark),
    editorHeightExtension,
    EditorView.lineWrapping,
    EditorView.editable.of(false),
    EditorView.contentAttributes.of({ "aria-readonly": "true" }),
  ]);

  $effect(() => {
    isDark = getInitialDarkMode();

    const cleanup = createDarkModeObserver((newIsDark) => {
      if (newIsDark !== isDark) isDark = newIsDark;
    });

    return cleanup;
  });

  const handleCopyPublic = () => {
    if (publicKeyValue) {
      navigator.clipboard.writeText(publicKeyValue);
      copiedPublic = true;
      setTimeout(() => { copiedPublic = false; }, 2000);
    }
  };

  const handleCopyPrivate = () => {
    if (privateKeyValue) {
      navigator.clipboard.writeText(privateKeyValue);
      copiedPrivate = true;
      setTimeout(() => { copiedPrivate = false; }, 2000);
    }
  };

  const downloadFile = (content: string, filename: string) => {
    const blob = new Blob([content], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleDownloadPublic = () => {
    if (publicKeyValue) {
      downloadFile(publicKeyValue, "rsa_public.pem");
    }
  };

  const handleDownloadPrivate = () => {
    if (privateKeyValue) {
      downloadFile(privateKeyValue, "rsa_private.pem");
    }
  };

  const handleClear = () => {
    publicKeyValue = "";
    privateKeyValue = "";
    hasKeys = false;
    error = "";
  };
</script>

<div class="h-full flex flex-col">
  <!-- Controls -->
  <div class="mb-4 flex flex-wrap items-center gap-4">
    <div class="flex items-center gap-2">
      <span class="text-sm text-(--color-text-muted)">Key Size:</span>
      <div class="p-1 bg-(--color-border) inline-flex gap-1">
        {#each bitSizes as size}
          <button
            class="px-3 py-1 text-sm font-medium transition-colors {bitSize === size
              ? 'bg-(--color-text) text-(--color-btn-text)'
              : 'text-(--color-text-muted) hover:text-(--color-text)'}"
            onclick={() => (bitSize = size)}
            disabled={generating}
          >
            {size}
          </button>
        {/each}
      </div>
    </div>

    <div class="flex items-center gap-2">
      <label for="passphrase" class="text-sm text-(--color-text-muted)">Passphrase:</label>
      <input
        id="passphrase"
        type="password"
        bind:value={passphrase}
        placeholder="Optional"
        disabled={generating}
        class="px-3 py-1 text-sm bg-(--color-bg) border border-(--color-border) text-(--color-text) focus:border-(--color-text-light) outline-none w-40"
      />
    </div>

    <button
      onclick={generateKeys}
      disabled={generating}
      class="px-6 py-2 bg-(--color-accent) text-(--color-btn-text) text-sm font-medium hover:bg-(--color-accent-hover) transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
    >
      {generating ? "Generating..." : "Generate"}
    </button>

    <button
      onclick={handleClear}
      class="text-sm text-(--color-text-muted) hover:text-(--color-text) transition-colors"
    >
      Clear
    </button>
  </div>

  <!-- Error -->
  {#if error}
    <div class="mb-4 p-3 bg-(--color-error-bg) border border-(--color-error-border) text-(--color-error-text) text-sm">
      {error}
    </div>
  {/if}

  <!-- Key Editors - Side by Side -->
  <div class="flex-1 flex flex-col lg:flex-row gap-4">
    <!-- Public Key -->
    <div class="flex-1 flex flex-col min-h-[200px]">
      <div class="flex justify-between items-center mb-2">
        <span class="text-xs tracking-wider text-(--color-text-light) font-medium">
          Public Key (SPKI)
        </span>
        <div class="flex gap-3">
          <button
            onclick={handleDownloadPublic}
            disabled={!hasKeys}
            class="text-xs text-(--color-text-muted) hover:text-(--color-text) transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Download
          </button>
          <button
            onclick={handleCopyPublic}
            disabled={!hasKeys}
            class="text-xs text-(--color-text-muted) hover:text-(--color-text) transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {copiedPublic ? "Copied!" : "Copy"}
          </button>
        </div>
      </div>
      <div class="flex-1 border border-(--color-border) overflow-hidden bg-(--color-bg)">
        <CodeMirror
          bind:value={publicKeyValue}
          placeholder="Public key will appear here..."
          extensions={outputExtensions}
        />
      </div>
    </div>

    <!-- Private Key -->
    <div class="flex-1 flex flex-col min-h-[200px]">
      <div class="flex justify-between items-center mb-2">
        <span class="text-xs tracking-wider text-(--color-text-light) font-medium">
          Private Key (PKCS#8)
        </span>
        <div class="flex gap-3">
          <button
            onclick={handleDownloadPrivate}
            disabled={!hasKeys}
            class="text-xs text-(--color-text-muted) hover:text-(--color-text) transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Download
          </button>
          <button
            onclick={handleCopyPrivate}
            disabled={!hasKeys}
            class="text-xs text-(--color-text-muted) hover:text-(--color-text) transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {copiedPrivate ? "Copied!" : "Copy"}
          </button>
        </div>
      </div>
      <div class="flex-1 border border-(--color-border) overflow-hidden bg-(--color-bg)">
        <CodeMirror
          bind:value={privateKeyValue}
          placeholder="Private key will appear here..."
          extensions={outputExtensions}
        />
      </div>
    </div>
  </div>

  <!-- Info -->
  <div class="mt-4 p-3 border border-(--color-border) bg-(--color-bg-alt) text-xs text-(--color-text-muted)">
    <p><strong>Note:</strong> Keys are generated locally in your browser using the Web Crypto API. They are never sent to any server.</p>
    <p class="mt-1">Use 2048 bits or more. 1024-bit keys are weak and only suitable for tests.</p>
    <p class="mt-1">With a passphrase, the private key is saved as standard encrypted PKCS#8 (PBKDF2 with SHA-256, AES-256-CBC), which OpenSSL and most programming languages can open.</p>
  </div>
</div>
