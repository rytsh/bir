<script lang="ts">
  import { onMount } from "svelte";
  import {
    CHARACTER_TYPES,
    defaultSettings,
    FORMATS,
    generatePasswords,
    getEntropy,
    MAX_COUNT,
    MAX_LENGTH,
    MAX_WORDS,
    MIN_WORDS,
    parseSettings,
    toCsv,
    WORD_CASES,
    type PasswordSettings,
  } from "../../lib/password-generator.ts";
  import { downloadBlob } from "../../lib/workbench.ts";

  interface Preset {
    name: string;
    settings: Partial<PasswordSettings>;
  }

  interface GeneratedPassword {
    id: number;
    value: string;
    copied: boolean;
  }

  const STORAGE_KEY = "password-generator-settings";

  const presets: Preset[] = [
    { name: "Memorable", settings: { format: "passphrase", words: 5 } },
    { name: "Strong", settings: { length: 15 } },
    { name: "Fort Knox", settings: { length: 30 } },
    {
      name: "Encryption",
      settings: {
        length: 32,
        types: { lower: true, upper: true, digits: true, special: false, custom: false },
      },
    },
    { name: "Hex 32", settings: { format: "hex", length: 32 } },
    { name: "Hex 64", settings: { format: "hex", length: 64 } },
  ];

  let settings = $state<PasswordSettings>(defaultSettings());
  let settingsLoaded = $state(false);
  let selectedPreset = $state("");
  let error = $state("");
  let nextId = $state(0);

  // Array of generated passwords
  let passwords = $state<GeneratedPassword[]>([]);

  onMount(() => {
    try {
      settings = parseSettings(localStorage.getItem(STORAGE_KEY));
    } catch {
      // Storage can be unavailable; the defaults still work
    }
    settingsLoaded = true;
  });

  $effect(() => {
    const json = JSON.stringify(settings);
    if (!settingsLoaded) return;
    try {
      localStorage.setItem(STORAGE_KEY, json);
    } catch {
      // Storage can be unavailable; the settings just are not remembered
    }
  });

  const handlePresetChange = (e: Event) => {
    selectedPreset = (e.target as HTMLSelectElement).value;
    const preset = presets.find((p) => p.name === selectedPreset);
    if (preset) {
      const { format, types, min } = defaultSettings();
      settings = { ...settings, format, types, min, ...preset.settings };
    }
  };

  const estimate = $derived.by((): { bits: number; error: string } => {
    try {
      return { bits: getEntropy(settings), error: "" };
    } catch (e) {
      return { bits: 0, error: e instanceof Error ? e.message : "Invalid settings" };
    }
  });

  const strength = $derived(
    estimate.bits < 40
      ? { label: "Weak", color: "#dc2626", level: 1 }
      : estimate.bits < 60
        ? { label: "Fair", color: "#ca8a04", level: 2 }
        : estimate.bits < 80
          ? { label: "Strong", color: "#16a34a", level: 3 }
          : { label: "Very strong", color: "#15803d", level: 4 },
  );

  const sizeField = $derived(
    settings.format === "passphrase"
      ? { key: "words" as const, label: "Words", min: MIN_WORDS, max: MAX_WORDS }
      : settings.format === "base64" || settings.format === "base64url"
        ? { key: "bytes" as const, label: "Bytes", min: 1, max: MAX_LENGTH }
        : settings.format === "pattern"
          ? null
          : { key: "length" as const, label: "Length", min: 1, max: MAX_LENGTH },
  );

  const handleGenerate = async () => {
    error = "";
    try {
      const values = await generatePasswords(settings);
      // Add new passwords to the beginning of the list
      passwords = [
        ...values.map((value) => ({ id: nextId++, value, copied: false })),
        ...passwords,
      ];
    } catch (e) {
      error = e instanceof Error ? e.message : "Generation failed";
    }
  };

  const handleDownload = (type: "txt" | "csv") => {
    const values = passwords.map((p) => p.value);
    if (type === "csv") downloadBlob(toCsv(values), "passwords.csv", "text/csv;charset=utf-8");
    else downloadBlob(values.join("\n") + "\n", "passwords.txt", "text/plain;charset=utf-8");
  };

  const handleCopyOne = (id: number) => {
    const pw = passwords.find((p) => p.id === id);
    if (pw) {
      navigator.clipboard.writeText(pw.value);
      passwords = passwords.map((p) =>
        p.id === id ? { ...p, copied: true } : p
      );
      setTimeout(() => {
        passwords = passwords.map((p) =>
          p.id === id ? { ...p, copied: false } : p
        );
      }, 2000);
    }
  };

  const handleRemoveOne = (id: number) => {
    passwords = passwords.filter((p) => p.id !== id);
  };

  const handleCopyAll = () => {
    if (passwords.length > 0) {
      const allPasswords = passwords.map((p) => p.value).join("\n");
      navigator.clipboard.writeText(allPasswords);
      // Flash all as copied
      passwords = passwords.map((p) => ({ ...p, copied: true }));
      setTimeout(() => {
        passwords = passwords.map((p) => ({ ...p, copied: false }));
      }, 2000);
    }
  };

  const handleClear = () => {
    passwords = [];
    error = "";
  };
</script>

<div class="h-full flex flex-col">
  <!-- Controls -->
  <div class="mb-4 flex flex-col gap-4">
    <!-- Format Selector -->
    <div class="flex flex-wrap gap-x-4 gap-y-2 items-center">
      <span class="text-xs tracking-wider text-(--color-text-light) font-medium">Format</span>
      {#each FORMATS as format (format.value)}
        <label class="flex items-center gap-2 cursor-pointer">
          <input
            type="radio"
            name="format"
            value={format.value}
            bind:group={settings.format}
            class="w-4 h-4 accent-(--color-accent)"
          />
          <span class="text-sm text-(--color-text)">{format.label}</span>
        </label>
      {/each}
      {#if settings.format === "hex" && settings.length > 0}
        <span class="text-xs text-(--color-text-muted)">
          ({Math.ceil(settings.length / 2)} bytes)
        </span>
      {/if}
    </div>

    <!-- Basic Settings Row -->
    <div class="flex flex-row flex-wrap gap-4 items-end">
      {#if sizeField}
        <div>
          <label for="size-input" class="block text-xs tracking-wider text-(--color-text-light) font-medium mb-2">
            {sizeField.label}
          </label>
          <input
            id="size-input"
            type="number"
            min={sizeField.min}
            max={sizeField.max}
            bind:value={settings[sizeField.key]}
            class="w-24 px-3 py-2 border border-(--color-border) bg-(--color-bg-alt) text-(--color-text) text-sm focus:outline-none focus:border-(--color-accent)"
          />
        </div>
      {/if}

      <!-- Count Input -->
      <div>
        <label for="count-input" class="block text-xs tracking-wider text-(--color-text-light) font-medium mb-2">
          Count
        </label>
        <input
          id="count-input"
          type="number"
          min="1"
          max={MAX_COUNT}
          bind:value={settings.count}
          class="w-24 px-3 py-2 border border-(--color-border) bg-(--color-bg-alt) text-(--color-text) text-sm focus:outline-none focus:border-(--color-accent)"
        />
      </div>

      <!-- Generate Button -->
      <button
        onclick={handleGenerate}
        disabled={estimate.error !== ""}
        class="px-6 py-2 bg-(--color-accent) text-(--color-btn-text) text-sm font-medium hover:bg-(--color-accent-hover) transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
      >
        Generate
      </button>
      <!-- Preset Selector -->
      <select
        onchange={handlePresetChange}
        value={selectedPreset}
        aria-label="Preset"
        class="w-full lg:max-w-md px-3 py-2 border border-(--color-border) bg-(--color-bg) text-(--color-text) text-sm focus:outline-none focus:border-(--color-accent) cursor-pointer"
      >
        <option value="">Custom Settings</option>
        {#each presets as preset (preset.name)}
          <option value={preset.name}>
            {preset.name}
          </option>
        {/each}
      </select>
    </div>

    <!-- Entropy -->
    <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
      <div class="flex gap-1 w-32" aria-hidden="true">
        {#each [1, 2, 3, 4] as step (step)}
          <span
            class="h-1.5 flex-1 bg-(--color-border)"
            style={!estimate.error && step <= strength.level ? `background: ${strength.color}` : ""}
          ></span>
        {/each}
      </div>
      {#if estimate.error}
        <span class="text-xs text-red-500">{estimate.error}</span>
      {:else}
        <span class="font-medium text-(--color-text)">{strength.label}</span>
        <span class="text-xs text-(--color-text-muted)">about {Math.floor(estimate.bits)} bits of entropy</span>
      {/if}
    </div>

    {#if settings.format === "passphrase"}
      <!-- Passphrase Options -->
      <div class="px-4 py-2 border border-(--color-border) bg-(--color-bg-alt)">
        <div class="block text-xs tracking-wider text-(--color-text-light) font-medium mb-3">
          Passphrase Options
        </div>
        <div class="flex flex-wrap items-center gap-x-6 gap-y-3">
          <label class="flex items-center gap-2">
            <span class="text-sm text-(--color-text)">Separator</span>
            <select
              bind:value={settings.separator}
              class="px-2 py-1 border border-(--color-border) bg-(--color-bg) text-(--color-text) text-sm focus:outline-none focus:border-(--color-accent) cursor-pointer"
            >
              <option value="-">Hyphen (-)</option>
              <option value=" ">Space</option>
              <option value=".">Period (.)</option>
              <option value="_">Underscore (_)</option>
              <option value="">None</option>
            </select>
          </label>
          <label class="flex items-center gap-2">
            <span class="text-sm text-(--color-text)">Case</span>
            <select
              bind:value={settings.wordCase}
              class="px-2 py-1 border border-(--color-border) bg-(--color-bg) text-(--color-text) text-sm focus:outline-none focus:border-(--color-accent) cursor-pointer"
            >
              {#each WORD_CASES as wordCase (wordCase.value)}
                <option value={wordCase.value}>{wordCase.label}</option>
              {/each}
            </select>
          </label>
          <label class="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              bind:checked={settings.addNumber}
              class="w-4 h-4 accent-(--color-accent)"
            />
            <span class="text-sm text-(--color-text)">Add a digit</span>
          </label>
        </div>
        <p class="mt-3 text-xs text-(--color-text-muted)">
          Words are picked at random from the 7,776-word list by the
          <a class="underline" href="https://www.eff.org/dice" target="_blank" rel="noopener noreferrer">EFF</a> (CC BY 3.0).
        </p>
      </div>
    {/if}

    {#if settings.format === "pattern"}
      <!-- Pattern -->
      <div class="px-4 py-2 border border-(--color-border) bg-(--color-bg-alt)">
        <label for="pattern-input" class="block text-xs tracking-wider text-(--color-text-light) font-medium mb-2">
          Pattern
        </label>
        <input
          id="pattern-input"
          type="text"
          bind:value={settings.pattern}
          placeholder="e.g., AAAA-9999-aaaa"
          autocomplete="off"
          autocapitalize="off"
          spellcheck="false"
          class="w-full max-w-md px-3 py-2 border border-(--color-border) bg-(--color-bg) text-(--color-text) text-sm focus:outline-none focus:border-(--color-accent) font-mono"
        />
        <p class="mt-1 text-xs text-(--color-text-muted)">
          <code>A</code> uppercase, <code>a</code> lowercase, <code>9</code> digit, <code>*</code> letter or digit, <code>#</code> special.
          Anything else is kept as is. Put <code>\</code> before a character to keep it literally.
        </p>
      </div>
    {/if}

    {#if settings.format === "characters"}
      <!-- Character Types -->
      <div class="px-4 py-2 border border-(--color-border) bg-(--color-bg-alt)">
        <div class="block text-xs tracking-wider text-(--color-text-light) font-medium mb-3">
          Character Types
        </div>
        <div class="flex flex-wrap gap-x-6 gap-y-3">
          {#each CHARACTER_TYPES as type (type.key)}
            <div class="flex items-center gap-2">
              <label class="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  bind:checked={settings.types[type.key]}
                  class="w-4 h-4 accent-(--color-accent)"
                />
                <span class="text-sm text-(--color-text)">{type.label}</span>
              </label>
              {#if type.key === "custom"}
                <input
                  type="text"
                  bind:value={settings.customChars}
                  disabled={!settings.types.custom}
                  placeholder="e.g., äöü€"
                  aria-label="Custom characters"
                  autocomplete="off"
                  spellcheck="false"
                  class="w-40 px-2 py-1 border border-(--color-border) bg-(--color-bg) text-(--color-text) text-sm focus:outline-none focus:border-(--color-accent) font-mono disabled:opacity-50 disabled:cursor-not-allowed"
                />
              {/if}
            </div>
          {/each}
        </div>
      </div>
    {/if}

    {#if settings.format === "characters" || settings.format === "pattern"}
      <div class="flex flex-col lg:flex-row gap-2">
        {#if settings.format === "characters"}
          <!-- Minimum Requirements -->
          <div class="px-4 py-2 border border-(--color-border) bg-(--color-bg-alt)">
            <div class="block text-xs tracking-wider text-(--color-text-light) font-medium mb-3">
              Minimum Requirements
            </div>
            <div class="flex flex-wrap gap-4">
              {#each CHARACTER_TYPES as type (type.key)}
                <div>
                  <label
                    for={`min-${type.key}`}
                    class="block text-xs text-(--color-text-light) mb-1"
                  >
                    {type.name}
                  </label>
                  <input
                    id={`min-${type.key}`}
                    type="number"
                    min="0"
                    max={settings.length}
                    bind:value={settings.min[type.key]}
                    disabled={!settings.types[type.key]}
                    class="w-20 px-3 py-2 border border-(--color-border) bg-(--color-bg) text-(--color-text) text-sm focus:outline-none focus:border-(--color-accent) disabled:opacity-50 disabled:cursor-not-allowed"
                  />
                </div>
              {/each}
            </div>
          </div>
        {/if}

        <!-- Exclude Characters -->
        <div class="flex-1 px-4 py-2 border border-(--color-border) bg-(--color-bg-alt)">
          <label for="exclude-chars" class="block text-xs tracking-wider text-(--color-text-light) font-medium mb-2">
            Exclude Characters
          </label>
          <input
            id="exclude-chars"
            type="text"
            bind:value={settings.excludeChars}
            placeholder={"e.g., {}[]"}
            autocomplete="off"
            spellcheck="false"
            class="w-full max-w-md px-3 py-2 border border-(--color-border) bg-(--color-bg) text-(--color-text) text-sm focus:outline-none focus:border-(--color-accent) font-mono"
          />
          <p class="mt-1 text-xs text-(--color-text-muted)">
            Characters entered here will not be picked for generated passwords.
          </p>
          <label class="mt-2 flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              bind:checked={settings.excludeSimilar}
              class="w-4 h-4 accent-(--color-accent)"
            />
            <span class="text-sm text-(--color-text)">Exclude similar (0 O 1 l I)</span>
          </label>
        </div>
      </div>
    {/if}
  </div>

  <!-- Error Message -->
  {#if error}
    <div
      class="mb-4 p-3 border border-red-500 bg-red-500/10 text-red-500 text-sm"
    >
      {error}
    </div>
  {/if}

  <!-- Output -->
  <div class="flex-1 flex flex-col min-h-[200px]">
    <div class="flex justify-between items-center mb-2">
      <span
        class="text-xs uppercase tracking-wider text-(--color-text-light) font-medium"
      >
        Generated Passwords {#if passwords.length > 0}({passwords.length}){/if}
      </span>
      <div class="flex gap-3">
        <button
          onclick={handleCopyAll}
          disabled={passwords.length === 0}
          class="text-xs text-(--color-text-muted) hover:text-(--color-text) transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          Copy All
        </button>
        <button
          onclick={() => handleDownload("txt")}
          title="Download as TXT"
          disabled={passwords.length === 0}
          class="text-xs text-(--color-text-muted) hover:text-(--color-text) transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          TXT
        </button>
        <button
          onclick={() => handleDownload("csv")}
          title="Download as CSV"
          disabled={passwords.length === 0}
          class="text-xs text-(--color-text-muted) hover:text-(--color-text) transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          CSV
        </button>
        <button
          onclick={handleClear}
          disabled={passwords.length === 0}
          class="text-xs text-(--color-text-muted) hover:text-(--color-text) transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          Clear
        </button>
      </div>
    </div>
    <div
      class="flex-1 border border-(--color-border) overflow-auto bg-(--color-bg) p-2"
    >
      {#if passwords.length === 0}
        <div class="h-full flex items-center justify-center text-(--color-text-muted) text-sm">
          Click "Generate" to create passwords...
        </div>
      {:else}
        <div class="flex flex-col gap-2">
          {#each passwords as pw (pw.id)}
            <div class="flex items-center gap-2 group">
              <input
                type="text"
                readonly
                value={pw.value}
                class="flex-1 px-3 py-2 border border-(--color-border) bg-(--color-bg-alt) text-(--color-text) text-sm font-mono focus:outline-none focus:border-(--color-accent) select-all"
                onclick={(e) => (e.target as HTMLInputElement).select()}
              />
              <button
                onclick={() => handleCopyOne(pw.id)}
                class="p-2 border border-(--color-border) text-(--color-text-muted) hover:text-(--color-text) hover:bg-(--color-bg-alt) transition-colors shrink-0 {pw.copied ? 'text-(--color-accent) border-(--color-accent)' : ''}"
                title={pw.copied ? "Copied!" : "Copy"}
              >
                {#if pw.copied}
                  <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>
                {:else}
                  <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="14" height="14" x="8" y="8" rx="2" ry="2"></rect><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"></path></svg>
                {/if}
              </button>
              <button
                onclick={() => handleRemoveOne(pw.id)}
                class="px-2 py-2 text-xs text-(--color-text-muted) hover:text-red-500 transition-colors opacity-0 group-hover:opacity-100"
                title="Remove"
              >
                ✕
              </button>
            </div>
          {/each}
        </div>
      {/if}
    </div>
  </div>
</div>
