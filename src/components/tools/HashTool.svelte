<script lang="ts">
  import CodeMirror from "svelte-codemirror-editor";
  import { EditorView } from "@codemirror/view";
  import { createDarkModeObserver, getInitialDarkMode, createTheme, editorHeightExtension } from "../../lib/codemirror.js";
  import CryptoJS from "crypto-js";
  import { createBLAKE3, createCRC32, createSHA3, createXXHash3, createXXHash64, type IHasher } from "hash-wasm";

  type InputMode = "text" | "file" | "url";
  type OutputFormat = "hex" | "base64";

  let inputMode = $state<InputMode>("text");
  let textInput = $state("");
  let fileInput = $state<File | null>(null);
  let urlInput = $state("");
  let hmacEnabled = $state(false);
  let hmacSecret = $state("");
  let outputFormat = $state<OutputFormat>("hex");
  let isProcessing = $state(false);
  let copied = $state<string | null>(null);
  let isDark = $state(getInitialDarkMode());
  let errorMessage = $state("");

  // CodeMirror extensions based on dark mode
  let editorExtensions = $derived([
    ...createTheme(isDark),
    editorHeightExtension,
    EditorView.lineWrapping,
  ]);

  interface HashResult {
    md5: string;
    sha1: string;
    sha256: string;
    sha512: string;
    sha3_256: string;
    sha3_512: string;
    blake3: string;
    crc32: string;
    xxh64: string;
    xxh3: string;
  }

  const emptyResults = (): HashResult => ({ md5: "", sha1: "", sha256: "", sha512: "", sha3_256: "", sha3_512: "", blake3: "", crc32: "", xxh64: "", xxh3: "" });

  let hashResults = $state<HashResult>(emptyResults());
  let expected = $state("");

  const wasmHashers: { key: keyof HashResult; create: () => Promise<IHasher> }[] = [
    { key: "sha3_256", create: () => createSHA3(256) },
    { key: "sha3_512", create: () => createSHA3(512) },
    { key: "blake3", create: () => createBLAKE3() },
    { key: "crc32", create: () => createCRC32() },
    { key: "xxh64", create: () => createXXHash64() },
    { key: "xxh3", create: () => createXXHash3() },
  ];

  const hexToBase64 = (hex: string): string => btoa(String.fromCharCode(...(hex.match(/.{2}/g) ?? []).map((byte) => parseInt(byte, 16))));

  const wasmHashes = async (bytes: Uint8Array): Promise<Partial<HashResult>> => {
    const results: Partial<HashResult> = {};
    for (const { key, create } of wasmHashers) {
      const hex = (await create()).init().update(bytes).digest("hex");
      results[key] = outputFormat === "hex" ? hex : hexToBase64(hex);
    }
    return results;
  };

  const normalizeHash = (value: string): string => value.trim().replace(/^[a-z0-9-]+[:=]\s*/i, "").replace(/[\s:]/g, "").toLowerCase();
  let match = $derived.by((): { key: keyof HashResult; label: string } | null | undefined => {
    const target = normalizeHash(expected);
    if (!target) return undefined;
    const found = hashTypes.find(({ key }) => hashResults[key] && (outputFormat === "hex" ? hashResults[key].toLowerCase() === target : hashResults[key].replace(/=+$/, "").toLowerCase() === target.replace(/=+$/, "")));
    return found ?? null;
  });

  const arrayBufferToWordArray = (
    arrayBuffer: ArrayBuffer,
  ): CryptoJS.lib.WordArray => {
    const uint8Array = new Uint8Array(arrayBuffer);
    const words: number[] = [];
    for (let i = 0; i < uint8Array.length; i += 4) {
      words.push(
        (uint8Array[i] << 24) |
          (uint8Array[i + 1] << 16) |
          (uint8Array[i + 2] << 8) |
          uint8Array[i + 3],
      );
    }
    return CryptoJS.lib.WordArray.create(words, uint8Array.length);
  };

  const formatHash = (hash: CryptoJS.lib.WordArray): string => {
    return outputFormat === "hex"
      ? hash.toString(CryptoJS.enc.Hex)
      : hash.toString(CryptoJS.enc.Base64);
  };

  const getDataFromInput = async (): Promise<
    { data: string | CryptoJS.lib.WordArray; bytes: Uint8Array }
  > => {
    if (inputMode === "text") {
      return { data: textInput, bytes: new TextEncoder().encode(textInput) };
    } else if (inputMode === "file") {
      if (!fileInput) {
        throw new Error("No file selected");
      }
      const buffer = await fileInput.arrayBuffer();
      return { data: arrayBufferToWordArray(buffer), bytes: new Uint8Array(buffer) };
    } else if (inputMode === "url") {
      if (!urlInput.trim()) {
        throw new Error("No URL provided");
      }
      const response = await fetch(urlInput.trim());
      if (!response.ok) {
        throw new Error(
          `Failed to fetch URL: ${response.status} ${response.statusText}`,
        );
      }
      const buffer = await response.arrayBuffer();
      return { data: arrayBufferToWordArray(buffer), bytes: new Uint8Array(buffer) };
    }

    throw new Error("Invalid input mode");
  };

  const handleHash = async () => {
    isProcessing = true;
    errorMessage = "";
    hashResults = emptyResults();

    try {
      const { data, bytes } = await getDataFromInput();

      if (hmacEnabled) {
        if (!hmacSecret) {
          throw new Error("HMAC secret is required");
        }
        hashResults = {
          ...emptyResults(),
          md5: formatHash(CryptoJS.HmacMD5(data, hmacSecret)),
          sha1: formatHash(CryptoJS.HmacSHA1(data, hmacSecret)),
          sha256: formatHash(CryptoJS.HmacSHA256(data, hmacSecret)),
          sha512: formatHash(CryptoJS.HmacSHA512(data, hmacSecret)),
        };
      } else {
        hashResults = {
          ...emptyResults(),
          md5: formatHash(CryptoJS.MD5(data)),
          sha1: formatHash(CryptoJS.SHA1(data)),
          sha256: formatHash(CryptoJS.SHA256(data)),
          sha512: formatHash(CryptoJS.SHA512(data)),
          ...(await wasmHashes(bytes)),
        };
      }
    } catch (e) {
      errorMessage = e instanceof Error ? e.message : "Hashing failed";
    } finally {
      isProcessing = false;
    }
  };

  const handleCopy = (type: keyof HashResult) => {
    const value = hashResults[type];
    if (value) {
      navigator.clipboard.writeText(value);
      copied = type;
      setTimeout(() => { copied = null; }, 2000);
    }
  };

  const handleFileChange = (e: Event) => {
    const target = e.target as HTMLInputElement;
    if (target.files && target.files.length > 0) {
      fileInput = target.files[0];
    }
  };

  const handleClear = () => {
    textInput = "";
    fileInput = null;
    urlInput = "";
    hashResults = emptyResults();
    expected = "";
    errorMessage = "";
  };

  $effect(() => {
    isDark = getInitialDarkMode();

    const cleanup = createDarkModeObserver((newIsDark) => {
      if (newIsDark !== isDark) {
        isDark = newIsDark;
      }
    });

    return cleanup;
  });

  const hashTypes: { key: keyof HashResult; label: string; hmac: boolean }[] = [
    { key: "md5", label: "MD5", hmac: true },
    { key: "sha1", label: "SHA-1", hmac: true },
    { key: "sha256", label: "SHA-256", hmac: true },
    { key: "sha512", label: "SHA-512", hmac: true },
    { key: "sha3_256", label: "SHA3-256", hmac: false },
    { key: "sha3_512", label: "SHA3-512", hmac: false },
    { key: "blake3", label: "BLAKE3", hmac: false },
    { key: "crc32", label: "CRC32", hmac: false },
    { key: "xxh64", label: "xxHash64", hmac: false },
    { key: "xxh3", label: "XXH3", hmac: false },
  ];
  let visibleHashTypes = $derived(hmacEnabled ? hashTypes.filter((type) => type.hmac) : hashTypes);

  // Auto-hash with debouncing
  let debounceTimer: ReturnType<typeof setTimeout>;
  let lastTextInput = "";
  let lastFile: File | null = null;
  let lastOutputFormat: OutputFormat = "hex";
  let lastHmacEnabled = false;
  let lastHmacSecret = "";

  const triggerAutoHash = (immediate = false) => {
    clearTimeout(debounceTimer);
    if (immediate) {
      handleHash();
    } else {
      debounceTimer = setTimeout(() => {
        handleHash();
      }, 300);
    }
  };

  // Watch text input changes
  $effect(() => {
    const currentText = textInput;
    if (inputMode === "text" && currentText !== lastTextInput) {
      lastTextInput = currentText;
      if (currentText === "") {
        hashResults = emptyResults();
        errorMessage = "";
      } else if (!hmacEnabled || hmacSecret) {
        triggerAutoHash();
      }
    }
  });

  // Watch file changes
  $effect(() => {
    const currentFile = fileInput;
    if (inputMode === "file" && currentFile && currentFile !== lastFile) {
      lastFile = currentFile;
      triggerAutoHash(true);
    }
  });

  // Watch output format changes
  $effect(() => {
    const currentFormat = outputFormat;
    if (currentFormat !== lastOutputFormat) {
      const hadResults = hashResults.sha256 !== "";
      lastOutputFormat = currentFormat;
      if (hadResults) {
        if (
          (inputMode === "text" && textInput) ||
          (inputMode === "file" && fileInput)
        ) {
          triggerAutoHash(true);
        }
      }
    }
  });

  // Watch HMAC changes
  $effect(() => {
    const currentHmacEnabled = hmacEnabled;
    const currentHmacSecret = hmacSecret;
    if (
      currentHmacEnabled !== lastHmacEnabled ||
      currentHmacSecret !== lastHmacSecret
    ) {
      lastHmacEnabled = currentHmacEnabled;
      lastHmacSecret = currentHmacSecret;
      if (
        (inputMode === "text" && textInput) ||
        (inputMode === "file" && fileInput)
      ) {
        if (!currentHmacEnabled || currentHmacSecret) {
          triggerAutoHash();
        }
      }
    }
  });
</script>

<div class="h-full flex flex-col">
  <header class="mb-4">
    <p class="text-sm text-(--color-text-muted)">
      Generate MD5, SHA-1, SHA-2, SHA-3, BLAKE3, CRC32, and xxHash checksums
      from text, files, or URLs, and verify a file against an expected hash.
      HMAC mode supports MD5 and SHA-1/2.
    </p>
  </header>

  <!-- Controls -->
  <div class="mb-4 flex flex-col gap-4">
    <div class="flex flex-wrap gap-4 items-end">
      <!-- Input Mode Selection -->
      <div>
        <label
          for="input-mode"
          class="block text-xs tracking-wider text-(--color-text-light) font-medium mb-2"
        >
          Input
        </label>
        <select
          id="input-mode"
          bind:value={inputMode}
          class="w-32 px-3 py-2 border border-(--color-border) bg-(--color-bg-alt) text-(--color-text) text-sm focus:outline-none focus:border-(--color-accent) cursor-pointer"
        >
          <option value="text">Text</option>
          <option value="file">File</option>
          <option value="url">URL</option>
        </select>
      </div>

      <!-- Output Format Selection -->
      <div>
        <label
          for="output-format"
          class="block text-xs tracking-wider text-(--color-text-light) font-medium mb-2"
        >
          Output
        </label>
        <select
          id="output-format"
          bind:value={outputFormat}
          class="w-28 px-3 py-2 border border-(--color-border) bg-(--color-bg-alt) text-(--color-text) text-sm focus:outline-none focus:border-(--color-accent) cursor-pointer"
        >
          <option value="hex">Hex</option>
          <option value="base64">Base64</option>
        </select>
      </div>

      <!-- Generate Button -->
      <button
        onclick={handleHash}
        disabled={isProcessing}
        class="px-6 py-2 bg-(--color-accent) text-(--color-btn-text) text-sm font-medium hover:bg-(--color-accent-hover) transition-colors disabled:opacity-50"
      >
        {isProcessing ? "Processing..." : "Hash"}
      </button>

      <!-- Clear Button -->
      <button
        onclick={handleClear}
        class="px-4 py-2 border border-(--color-border) text-(--color-text) text-sm font-medium hover:bg-(--color-bg-alt) transition-colors"
      >
        Clear
      </button>
    </div>
  </div>

  <div class="flex flex-row mb-1 bg-(--color-border)">
    <!-- HMAC Toggle -->
    <div class="flex items-center gap-2">
      <input
        type="checkbox"
        id="hmac-toggle"
        bind:checked={hmacEnabled}
        class="w-4 h-4 cursor-pointer accent-(--color-accent)"
      />
      <label
        for="hmac-toggle"
        class="text-sm text-(--color-text) cursor-pointer"
      >
        HMAC
      </label>
    </div>

    <!-- HMAC Secret -->
    <div class={`flex-1 min-w-48 ml-1 ${hmacEnabled ? "" : "invisible"}`}>
      <input
        id="hmac-secret"
        type="text"
        bind:value={hmacSecret}
        placeholder="Enter HMAC secret..."
        class="w-full px-3 py-2 border border-(--color-border) bg-(--color-bg-alt) text-(--color-text) text-sm focus:outline-none focus:border-(--color-accent)"
      />
    </div>
  </div>

  <!-- Input Area -->
  <div class="mb-4 min-h-[150px] flex flex-col">
    <span
      class="text-xs uppercase tracking-wider text-(--color-text-light) font-medium mb-2"
    >
      {inputMode === "text"
        ? "Text Input"
        : inputMode === "file"
          ? "File Input"
          : "URL Input"}
    </span>

    {#if inputMode === "text"}
      <div class="flex-1 border border-(--color-border) overflow-hidden bg-(--color-bg)">
        <CodeMirror
          bind:value={textInput}
          placeholder="Enter text to hash..."
          extensions={editorExtensions}
        />
      </div>
    {:else if inputMode === "file"}
      <div class="flex items-center border border-(--color-border) bg-(--color-bg) py-2 px-4">
        <input
          type="file"
          id="file-input"
          onchange={handleFileChange}
          class="hidden"
        />
        <label
          for="file-input"
          class="px-6 py-3 bg-(--color-bg-alt) border border-(--color-border) text-(--color-text) text-sm cursor-pointer hover:bg-(--color-border) transition-colors"
        >
          {fileInput ? fileInput.name : "Choose a file..."}
        </label>
        {#if fileInput}
          <p class="ml-2 text-xs text-(--color-text-muted)">
            Size: {(fileInput.size / 1024).toFixed(2)} KB
          </p>
        {/if}
      </div>
    {:else if inputMode === "url"}
      <div class="border border-(--color-border) bg-(--color-bg) p-4">
        <input
          type="text"
          bind:value={urlInput}
          placeholder="Enter URL to fetch and hash..."
          class="w-full px-3 py-2 border border-(--color-border) bg-(--color-bg-alt) text-(--color-text) text-sm focus:outline-none focus:border-(--color-accent)"
        />
        <p class="mt-2 text-xs text-(--color-text-muted)">
          Enter a URL to fetch its content and compute hashes. Note: CORS
          restrictions may apply.
        </p>
      </div>
    {/if}
  </div>

  <!-- Error Message -->
  {#if errorMessage}
    <div
      class="mb-4 p-3 border border-red-500 bg-red-500/10 text-red-500 text-sm"
    >
      {errorMessage}
    </div>
  {/if}

  <!-- Verify -->
  <div class="mb-4 flex flex-col gap-2">
    <label for="expected-hash" class="text-xs uppercase tracking-wider text-(--color-text-light) font-medium">
      Verify against expected hash
    </label>
    <input
      id="expected-hash"
      type="text"
      bind:value={expected}
      placeholder="Paste a checksum from a download page, e.g. sha256:3a7bd3e2…"
      spellcheck="false"
      class="w-full px-3 py-2 border border-(--color-border) bg-(--color-bg-alt) text-(--color-text) text-sm font-mono focus:outline-none focus:border-(--color-accent)"
    />
    {#if match}
      <p class="text-sm text-(--color-diff-added-text)">✓ Matches the {match.label} hash.</p>
    {:else if match === null && hashResults.sha256}
      <p class="text-sm text-(--color-error-text)">✗ Does not match any computed hash. The file may be different or corrupted.</p>
    {/if}
  </div>

  <!-- Hash Results -->
  <div class="flex flex-col gap-2">
    <span
      class="text-xs uppercase tracking-wider text-(--color-text-light) font-medium"
    >
      Hash Results
    </span>
    <div class="grid gap-2">
      {#each visibleHashTypes as { key, label }}
        <div
          class="flex items-center gap-2 p-2 border bg-(--color-bg-alt) {match?.key === key ? 'border-(--color-diff-added-text)' : 'border-(--color-border)'}"
        >
          <span class="w-20 text-xs font-medium text-(--color-text-light)"
            >{label}</span
          >
          <input
            type="text"
            readonly
            value={hashResults[key]}
            placeholder="—"
            class="flex-1 px-2 py-1 bg-transparent text-(--color-text) text-sm font-mono focus:outline-none"
          />
          <button
            onclick={() => handleCopy(key)}
            disabled={!hashResults[key]}
            class="px-3 py-1 text-xs text-(--color-text-muted) hover:text-(--color-text) transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
          >
            {copied === key ? "Copied!" : "Copy"}
          </button>
        </div>
      {/each}
    </div>
  </div>
</div>
