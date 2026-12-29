<script lang="ts">
  import {
    bytesToHex,
    decodeCiphertext,
    decryptAes,
    decryptOpenSsl,
    deriveFromPassword,
    encodeBytes,
    encryptAes,
    encryptOpenSsl,
    ivLength,
    parseHexField,
    randomBytes,
    type AesMode,
    type BytesFormat,
    type KeyAndIv,
  } from "../../lib/aes.ts";

  type Tab = "encrypt" | "decrypt";
  type KeyMode = "password" | "openssl" | "raw";

  let activeTab = $state<Tab>("encrypt");

  // Shared config
  let aesMode = $state<AesMode>("aes-256-cbc");
  let keyMode = $state<KeyMode>("password");
  let outputFormat = $state<BytesFormat>("base64");
  let inputFormat = $state<BytesFormat | "auto">("auto");
  let ctrPadding = $state(false);

  // Password-based key input
  let passphrase = $state("");
  let iterations = $state(10000);

  // Raw key input
  let rawKey = $state("");
  let rawIv = $state("");

  // GCM-specific
  let aad = $state("");

  // Encrypt tab state
  let encryptInput = $state("");
  let encryptOutput = $state("");
  let encryptIvDisplay = $state("");
  let encryptSaltDisplay = $state("");
  let encryptTagDisplay = $state("");
  let encrypting = $state(false);

  // Decrypt tab state
  let decryptInput = $state("");
  let decryptOutput = $state("");
  let decrypting = $state(false);
  let decryptIvInput = $state("");
  let decryptSaltInput = $state("");
  let decryptTagInput = $state("");

  // Shared state
  let error = $state("");
  let copiedField = $state("");

  const tabs: { id: Tab; label: string }[] = [
    { id: "encrypt", label: "Encrypt" },
    { id: "decrypt", label: "Decrypt" },
  ];

  const modes: { id: AesMode; label: string }[] = [
    { id: "aes-256-cbc", label: "AES-256-CBC" },
    { id: "aes-256-ctr", label: "AES-256-CTR" },
    { id: "aes-256-gcm", label: "AES-256-GCM" },
  ];

  const handleCopy = async (text: string, field: string) => {
    await navigator.clipboard.writeText(text);
    copiedField = field;
    setTimeout(() => {
      copiedField = "";
    }, 2000);
  };

  const handleTabSwitch = (tab: Tab) => {
    activeTab = tab;
    error = "";
  };

  const requirePassphrase = (): string => {
    if (!passphrase) throw new Error("Please enter a passphrase.");
    return passphrase;
  };

  const assertAvailable = (): void => {
    if (!crypto.subtle) throw new Error("Encryption needs a secure page. Open this site over HTTPS or on localhost.");
    if (keyMode === "openssl" && aesMode === "aes-256-gcm") {
      throw new Error("OpenSSL/CryptoJS password mode is not supported with GCM. Use PBKDF2 or Raw Key + IV instead.");
    }
  };

  const encrypt = async (): Promise<void> => {
    assertAvailable();
    if (keyMode === "openssl") {
      encryptOutput = encodeBytes(await encryptOpenSsl(encryptInput, requirePassphrase(), aesMode), outputFormat);
      return;
    }

    const size = ivLength(aesMode);
    let keyAndIv: KeyAndIv;
    let salt = "";
    if (keyMode === "password") {
      const saltBytes = randomBytes(16);
      keyAndIv = await deriveFromPassword(requirePassphrase(), saltBytes, iterations);
      if (aesMode === "aes-256-gcm") keyAndIv.iv = randomBytes(size);
      salt = bytesToHex(saltBytes);
    } else {
      keyAndIv = { key: parseHexField(rawKey, 32, "Key"), iv: rawIv.trim() ? parseHexField(rawIv, size, "IV") : randomBytes(size) };
    }

    const { ciphertext, tag } = await encryptAes(encryptInput, aesMode, { ...keyAndIv, aad: aad.trim() });
    encryptOutput = encodeBytes(ciphertext, outputFormat);
    encryptSaltDisplay = salt;
    encryptIvDisplay = bytesToHex(keyAndIv.iv);
    encryptTagDisplay = tag ? bytesToHex(tag) : "";
  };

  const decrypt = async (): Promise<void> => {
    assertAvailable();
    const ciphertext = decodeCiphertext(decryptInput, inputFormat);
    if (keyMode === "openssl") {
      decryptOutput = await decryptOpenSsl(ciphertext, requirePassphrase(), aesMode, ctrPadding);
      return;
    }

    const size = ivLength(aesMode);
    let keyAndIv: KeyAndIv;
    if (keyMode === "password") {
      keyAndIv = await deriveFromPassword(requirePassphrase(), parseHexField(decryptSaltInput, 16, "Salt"), iterations);
      if (aesMode === "aes-256-gcm") keyAndIv.iv = parseHexField(decryptIvInput, size, "IV");
    } else {
      keyAndIv = { key: parseHexField(rawKey, 32, "Key"), iv: parseHexField(decryptIvInput, size, "IV") };
    }
    const tag = aesMode === "aes-256-gcm" ? parseHexField(decryptTagInput, 16, "Auth tag") : undefined;
    decryptOutput = await decryptAes(ciphertext, aesMode, { ...keyAndIv, aad: aad.trim(), tag, ctrPadding });
  };

  const handleEncrypt = async () => {
    error = "";
    encryptOutput = "";
    encryptIvDisplay = "";
    encryptSaltDisplay = "";
    encryptTagDisplay = "";

    if (!encryptInput.trim()) {
      error = "Please enter text to encrypt.";
      return;
    }

    encrypting = true;
    try {
      await encrypt();
    } catch (e) {
      error = e instanceof Error ? e.message : "Encryption failed.";
    } finally {
      encrypting = false;
    }
  };

  const handleDecrypt = async () => {
    error = "";
    decryptOutput = "";

    if (!decryptInput.trim()) {
      error = "Please enter ciphertext to decrypt.";
      return;
    }

    decrypting = true;
    try {
      await decrypt();
    } catch (e) {
      error = e instanceof Error ? e.message : "Decryption failed. Check your inputs.";
    } finally {
      decrypting = false;
    }
  };

  const handleGenerateKey = () => {
    rawKey = bytesToHex(randomBytes(32));
  };

  const handleGenerateIv = () => {
    rawIv = bytesToHex(randomBytes(ivLength(aesMode)));
  };
</script>

<div class="h-full flex flex-col">
  <!-- Tabs -->
  <div class="mb-4 flex border-b border-(--color-border) overflow-x-auto">
    {#each tabs as tab}
      <button
        onclick={() => handleTabSwitch(tab.id)}
        class="px-4 py-2 text-sm font-medium whitespace-nowrap transition-colors {activeTab === tab.id
          ? 'text-(--color-text) border-b-2 border-(--color-accent)'
          : 'text-(--color-text-muted) hover:text-(--color-text)'}"
      >
        {tab.label}
      </button>
    {/each}
  </div>

  <!-- Config Bar -->
  <div class="mb-4 flex flex-wrap gap-3 items-end">
    <!-- AES Mode -->
    <div>
      <label for="aes-mode" class="block text-xs tracking-wider text-(--color-text-light) font-medium mb-1">
        Mode
      </label>
      <select
        id="aes-mode"
        bind:value={aesMode}
        class="px-3 py-2 border border-(--color-border) bg-(--color-bg-alt) text-(--color-text) text-sm focus:outline-none focus:border-(--color-accent) cursor-pointer"
      >
        {#each modes as mode}
          <option value={mode.id}>{mode.label}</option>
        {/each}
      </select>
    </div>

    <!-- Key Mode -->
    <div>
      <label for="key-mode" class="block text-xs tracking-wider text-(--color-text-light) font-medium mb-1">
        Key Input
      </label>
      <select
        id="key-mode"
        bind:value={keyMode}
        class="px-3 py-2 border border-(--color-border) bg-(--color-bg-alt) text-(--color-text) text-sm focus:outline-none focus:border-(--color-accent) cursor-pointer"
      >
        <option value="password">Password (PBKDF2)</option>
        <option value="openssl">Password (OpenSSL / CryptoJS)</option>
        <option value="raw">Raw Key + IV</option>
      </select>
    </div>

    <div class="ml-auto flex items-end gap-3">
      {#if activeTab === "encrypt"}
        <div>
          <label for="output-format" class="block text-xs tracking-wider text-(--color-text-light) font-medium mb-1">
            Output
          </label>
          <select
            id="output-format"
            bind:value={outputFormat}
            class="px-3 py-2 border border-(--color-border) bg-(--color-bg-alt) text-(--color-text) text-sm focus:outline-none focus:border-(--color-accent) cursor-pointer"
          >
            <option value="base64">Base64</option>
            <option value="hex">Hex</option>
          </select>
        </div>
      {:else}
        <div>
          <label for="input-format" class="block text-xs tracking-wider text-(--color-text-light) font-medium mb-1">
            Input
          </label>
          <select
            id="input-format"
            bind:value={inputFormat}
            class="px-3 py-2 border border-(--color-border) bg-(--color-bg-alt) text-(--color-text) text-sm focus:outline-none focus:border-(--color-accent) cursor-pointer"
          >
            <option value="auto">Detect</option>
            <option value="base64">Base64</option>
            <option value="hex">Hex</option>
          </select>
        </div>
      {/if}

      {#if activeTab === "encrypt"}
        <button
          onclick={handleEncrypt}
          disabled={encrypting}
          class="px-4 py-2 bg-(--color-accent) text-(--color-btn-text) text-sm font-medium hover:bg-(--color-accent-hover) transition-colors disabled:opacity-50"
        >
          {encrypting ? "Encrypting..." : "Encrypt"}
        </button>
      {:else}
        <button
          onclick={handleDecrypt}
          disabled={decrypting}
          class="px-4 py-2 bg-(--color-accent) text-(--color-btn-text) text-sm font-medium hover:bg-(--color-accent-hover) transition-colors disabled:opacity-50"
        >
          {decrypting ? "Decrypting..." : "Decrypt"}
        </button>
      {/if}
    </div>
  </div>

  <!-- Key Input Section -->
  <div class="mb-4 flex flex-col gap-3">
    {#if keyMode === "password"}
      <div class="flex flex-col sm:flex-row gap-3">
        <div class="flex-1">
          <label for="passphrase" class="block text-xs tracking-wider text-(--color-text-light) font-medium mb-1">
            Passphrase
          </label>
          <input
            id="passphrase"
            type="password"
            bind:value={passphrase}
            placeholder="Enter your passphrase"
            class="w-full px-3 py-2 border border-(--color-border) bg-(--color-bg-alt) text-(--color-text) text-sm focus:outline-none focus:border-(--color-accent)"
          />
        </div>
        <div class="sm:w-40">
          <label for="iterations" class="block text-xs tracking-wider text-(--color-text-light) font-medium mb-1">
            PBKDF2 Iterations
          </label>
          <input
            id="iterations"
            type="number"
            bind:value={iterations}
            min="1000"
            step="1000"
            class="w-full px-3 py-2 border border-(--color-border) bg-(--color-bg-alt) text-(--color-text) text-sm focus:outline-none focus:border-(--color-accent)"
          />
        </div>
      </div>
    {:else if keyMode === "openssl"}
      <div>
        <label for="passphrase-openssl" class="block text-xs tracking-wider text-(--color-text-light) font-medium mb-1">
          Passphrase
        </label>
        <input
          id="passphrase-openssl"
          type="password"
          bind:value={passphrase}
          placeholder="Enter your passphrase (e.g. ENCRYPTION_KEY)"
          class="w-full px-3 py-2 border border-(--color-border) bg-(--color-bg-alt) text-(--color-text) text-sm focus:outline-none focus:border-(--color-accent)"
        />
        <p class="mt-1 text-xs text-(--color-text-muted)">
          Uses EVP_BytesToKey (MD5-based) key derivation — works with CryptoJS and <code>openssl enc -md md5</code>.
          Salt and IV are embedded in the ciphertext automatically.
        </p>
      </div>
    {:else}
      <div class="flex flex-col sm:flex-row gap-3">
        <div class="flex-1">
          <div class="flex justify-between items-center mb-1">
            <label for="raw-key" class="text-xs tracking-wider text-(--color-text-light) font-medium">
              Key (64 hex chars = 256 bits)
            </label>
            <button
              onclick={handleGenerateKey}
              class="text-xs text-(--color-text-muted) hover:text-(--color-text) transition-colors"
            >
              Generate
            </button>
          </div>
          <input
            id="raw-key"
            type="text"
            bind:value={rawKey}
            placeholder="0123456789abcdef..."
            class="w-full px-3 py-2 border border-(--color-border) bg-(--color-bg-alt) text-(--color-text) font-mono text-sm focus:outline-none focus:border-(--color-accent)"
          />
        </div>
        <div class="flex-1">
          <div class="flex justify-between items-center mb-1">
            <label for="raw-iv" class="text-xs tracking-wider text-(--color-text-light) font-medium">
              IV ({aesMode === "aes-256-gcm" ? "24" : "32"} hex chars, optional for encrypt)
            </label>
            <button
              onclick={handleGenerateIv}
              class="text-xs text-(--color-text-muted) hover:text-(--color-text) transition-colors"
            >
              Generate
            </button>
          </div>
          <input
            id="raw-iv"
            type="text"
            bind:value={rawIv}
            placeholder={aesMode === "aes-256-gcm" ? "12 bytes (96 bits) hex" : "16 bytes (128 bits) hex"}
            class="w-full px-3 py-2 border border-(--color-border) bg-(--color-bg-alt) text-(--color-text) font-mono text-sm focus:outline-none focus:border-(--color-accent)"
          />
        </div>
      </div>
    {/if}

    {#if aesMode === "aes-256-gcm"}
      <div>
        <label for="aad" class="block text-xs tracking-wider text-(--color-text-light) font-medium mb-1">
          Additional Authenticated Data (optional)
        </label>
        <input
          id="aad"
          type="text"
          bind:value={aad}
          placeholder="AAD for authenticated encryption (must match for decrypt)"
          class="w-full px-3 py-2 border border-(--color-border) bg-(--color-bg-alt) text-(--color-text) text-sm focus:outline-none focus:border-(--color-accent)"
        />
      </div>
    {/if}
  </div>

  <!-- Error -->
  {#if error}
    <div class="mb-4 p-3 bg-(--color-error-bg) border border-(--color-error-border) text-(--color-error-text) text-sm">
      {error}
    </div>
  {/if}

  <!-- Encrypt Tab -->
  {#if activeTab === "encrypt"}
    <div class="flex-1 flex flex-col">
      <div class="flex-1 flex flex-col lg:flex-row gap-4 min-h-0">
        <!-- Left: Input -->
        <div class="flex-1 flex flex-col gap-3 min-h-[200px]">
          <div class="flex-1 flex flex-col min-h-[150px]">
            <div class="flex justify-between items-center mb-1">
              <span class="text-xs tracking-wider text-(--color-text-light) font-medium">Plaintext</span>
              <button
                onclick={async () => { encryptInput = await navigator.clipboard.readText(); }}
                class="text-xs text-(--color-text-muted) hover:text-(--color-text) transition-colors"
              >
                Paste
              </button>
            </div>
            <textarea
              bind:value={encryptInput}
              placeholder="Enter text to encrypt..."
              class="flex-1 w-full px-3 py-2 border border-(--color-border) bg-(--color-bg-alt) text-(--color-text) font-mono text-sm resize-none focus:outline-none focus:border-(--color-accent)"
            ></textarea>
          </div>
        </div>

        <!-- Right: Output -->
        <div class="flex-1 flex flex-col gap-3 min-h-[200px]">
          <div class="flex-1 flex flex-col min-h-[150px]">
            <div class="flex justify-between items-center mb-1">
              <span class="text-xs tracking-wider text-(--color-text-light) font-medium">Ciphertext</span>
              {#if encryptOutput}
                <button
                  onclick={() => handleCopy(encryptOutput, "enc-out")}
                  class="text-xs text-(--color-text-muted) hover:text-(--color-text) transition-colors"
                >
                  {copiedField === "enc-out" ? "Copied!" : "Copy"}
                </button>
              {/if}
            </div>
            <textarea
              readonly
              value={encryptOutput}
              placeholder="Encrypted output will appear here..."
              class="flex-1 w-full px-3 py-2 border border-(--color-border) bg-(--color-bg-alt) text-(--color-text) font-mono text-xs resize-none focus:outline-none"
            ></textarea>
          </div>

          <!-- Generated parameters -->
          {#if encryptIvDisplay || encryptSaltDisplay || encryptTagDisplay}
            <div class="flex flex-col gap-2 p-3 bg-(--color-bg-alt) border border-(--color-border) text-xs">
              <span class="text-(--color-text-light) font-medium tracking-wider">Generated Parameters (save these for decryption)</span>
              {#if encryptSaltDisplay}
                <div class="flex items-center justify-between gap-2">
                  <span class="text-(--color-text-muted)">Salt:</span>
                  <div class="flex items-center gap-2">
                    <code class="font-mono text-(--color-text) break-all">{encryptSaltDisplay}</code>
                    <button
                      onclick={() => handleCopy(encryptSaltDisplay, "enc-salt")}
                      class="text-(--color-text-muted) hover:text-(--color-text) transition-colors shrink-0"
                    >
                      {copiedField === "enc-salt" ? "Copied!" : "Copy"}
                    </button>
                  </div>
                </div>
              {/if}
              {#if encryptIvDisplay}
                <div class="flex items-center justify-between gap-2">
                  <span class="text-(--color-text-muted)">IV:</span>
                  <div class="flex items-center gap-2">
                    <code class="font-mono text-(--color-text) break-all">{encryptIvDisplay}</code>
                    <button
                      onclick={() => handleCopy(encryptIvDisplay, "enc-iv")}
                      class="text-(--color-text-muted) hover:text-(--color-text) transition-colors shrink-0"
                    >
                      {copiedField === "enc-iv" ? "Copied!" : "Copy"}
                    </button>
                  </div>
                </div>
              {/if}
              {#if encryptTagDisplay}
                <div class="flex items-center justify-between gap-2">
                  <span class="text-(--color-text-muted)">Auth Tag:</span>
                  <div class="flex items-center gap-2">
                    <code class="font-mono text-(--color-text) break-all">{encryptTagDisplay}</code>
                    <button
                      onclick={() => handleCopy(encryptTagDisplay, "enc-tag")}
                      class="text-(--color-text-muted) hover:text-(--color-text) transition-colors shrink-0"
                    >
                      {copiedField === "enc-tag" ? "Copied!" : "Copy"}
                    </button>
                  </div>
                </div>
              {/if}
            </div>
          {/if}
        </div>
      </div>
    </div>

  <!-- Decrypt Tab -->
  {:else if activeTab === "decrypt"}
    <div class="flex-1 flex flex-col">
      <div class="flex-1 flex flex-col lg:flex-row gap-4 min-h-0">
        <!-- Left: Input -->
        <div class="flex-1 flex flex-col gap-3 min-h-[200px]">
          <div class="flex-1 flex flex-col min-h-[150px]">
            <div class="flex justify-between items-center mb-1">
              <span class="text-xs tracking-wider text-(--color-text-light) font-medium">Ciphertext (Base64 or Hex)</span>
              <button
                onclick={async () => { decryptInput = await navigator.clipboard.readText(); }}
                class="text-xs text-(--color-text-muted) hover:text-(--color-text) transition-colors"
              >
                Paste
              </button>
            </div>
            <textarea
              bind:value={decryptInput}
              placeholder="Paste encrypted ciphertext (Base64 or Hex)..."
              class="flex-1 w-full px-3 py-2 border border-(--color-border) bg-(--color-bg-alt) text-(--color-text) font-mono text-xs resize-none focus:outline-none focus:border-(--color-accent)"
            ></textarea>
          </div>

          <!-- Decrypt parameters -->
          <div class="flex flex-col gap-2">
            {#if aesMode === "aes-256-ctr"}
              <label class="flex items-center gap-2 text-xs text-(--color-text-muted) cursor-pointer">
                <input type="checkbox" bind:checked={ctrPadding} class="accent-(--color-accent)" />
                Remove padding (for CryptoJS output, or text encrypted here before 2027)
              </label>
            {/if}
            {#if keyMode === "openssl"}
              <p class="text-xs text-(--color-text-muted)">
                No additional parameters needed — salt and IV are extracted from the ciphertext automatically.
              </p>
            {/if}
            {#if keyMode === "password"}
              <div>
                <label for="dec-salt" class="block text-xs tracking-wider text-(--color-text-light) font-medium mb-1">
                  Salt (from encryption)
                </label>
                <input
                  id="dec-salt"
                  type="text"
                  bind:value={decryptSaltInput}
                  placeholder="32 hex characters"
                  class="w-full px-3 py-2 border border-(--color-border) bg-(--color-bg-alt) text-(--color-text) font-mono text-sm focus:outline-none focus:border-(--color-accent)"
                />
              </div>
            {/if}
            {#if (keyMode === "raw" || aesMode === "aes-256-gcm") && keyMode !== "openssl"}
              <div>
                <label for="dec-iv" class="block text-xs tracking-wider text-(--color-text-light) font-medium mb-1">
                  IV (from encryption)
                </label>
                <input
                  id="dec-iv"
                  type="text"
                  bind:value={decryptIvInput}
                  placeholder={aesMode === "aes-256-gcm" ? "24 hex characters (96 bits)" : "32 hex characters (128 bits)"}
                  class="w-full px-3 py-2 border border-(--color-border) bg-(--color-bg-alt) text-(--color-text) font-mono text-sm focus:outline-none focus:border-(--color-accent)"
                />
              </div>
            {/if}
            {#if aesMode === "aes-256-gcm" && keyMode !== "openssl"}
              <div>
                <label for="dec-tag" class="block text-xs tracking-wider text-(--color-text-light) font-medium mb-1">
                  Auth Tag (from encryption)
                </label>
                <input
                  id="dec-tag"
                  type="text"
                  bind:value={decryptTagInput}
                  placeholder="32 hex characters (128 bits)"
                  class="w-full px-3 py-2 border border-(--color-border) bg-(--color-bg-alt) text-(--color-text) font-mono text-sm focus:outline-none focus:border-(--color-accent)"
                />
              </div>
            {/if}
          </div>
        </div>

        <!-- Right: Output -->
        <div class="flex-1 flex flex-col min-h-[200px]">
          <div class="flex justify-between items-center mb-1">
            <span class="text-xs tracking-wider text-(--color-text-light) font-medium">Decrypted Plaintext</span>
            {#if decryptOutput}
              <button
                onclick={() => handleCopy(decryptOutput, "dec-out")}
                class="text-xs text-(--color-text-muted) hover:text-(--color-text) transition-colors"
              >
                {copiedField === "dec-out" ? "Copied!" : "Copy"}
              </button>
            {/if}
          </div>
          <textarea
            readonly
            value={decryptOutput}
            placeholder="Decrypted plaintext will appear here..."
            class="flex-1 w-full px-3 py-2 border border-(--color-border) bg-(--color-bg-alt) text-(--color-text) font-mono text-sm resize-none focus:outline-none"
          ></textarea>
        </div>
      </div>
    </div>
  {/if}

  <!-- Info Section -->
  <div class="mt-4 p-3 bg-(--color-bg-alt) border border-(--color-border) text-sm text-(--color-text-muted)">
    <strong class="text-(--color-text)">About AES-256:</strong>
    AES (Advanced Encryption Standard) with a 256-bit key is a symmetric-key algorithm widely used for secure data encryption.
    <strong>CBC</strong> (Cipher Block Chaining) is the most common mode.
    <strong>CTR</strong> (Counter) mode turns AES into a stream cipher.
    <strong>GCM</strong> (Galois/Counter Mode) provides both encryption and authentication, ensuring data integrity.
    <strong>PBKDF2</strong> mode derives keys using PBKDF2 with SHA-256 and a configurable iteration count.
    <strong>OpenSSL/CryptoJS</strong> mode uses EVP_BytesToKey (MD5-based) key derivation, producing ciphertext in the standard OpenSSL "Salted__" format.
    It works with CryptoJS and with <code>openssl enc -md md5</code>.
  </div>
</div>
