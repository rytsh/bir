<script lang="ts">
  import { onMount, tick } from "svelte";
  import { toPng, toSvg } from "html-to-image";
  import hljs from "highlight.js";
  import { get, set } from "idb-keyval";
  import {
    BACKGROUND_NAMES,
    BACKGROUNDS,
    defaultSettings,
    exportName,
    FONTS,
    isLightColor,
    languageFromFilename,
    LANGUAGES,
    mergeSettings,
    parseDiffLines,
    parseLineRanges,
    parseProfiles,
    parseSettings,
    RANGES,
    SIZES,
    splitHighlightedLines,
    THEMES,
    WINDOW_STYLES,
    type CodeLine,
    type ScreenshotProfile,
    type ScreenshotSettings,
  } from "../../lib/code-screenshot.ts";
  import { registerPageMcp, type PageTool } from "../../lib/pageMcp.js";
  import { errorMessage, loadLocalImage } from "../../lib/workbench.ts";

  type SliderKey = keyof typeof RANGES;

  const SETTINGS_KEY = "code-screenshot-settings";
  const PROFILES_KEY = "code-screenshot-profiles";
  const IMAGE_KEY = "code-screenshot-background";
  const MAX_FILE_SIZE = 1024 * 1024;
  const MAX_IMAGE_SIDE = 2000;
  const FONT_FALLBACK = "'SF Mono', Menlo, Consolas, monospace";

  const labelClass = "text-xs font-medium text-(--color-text-muted) uppercase tracking-wide";
  const inputClass = "w-full min-w-0 px-2 py-1.5 bg-(--color-bg) border border-(--color-border) text-(--color-text) text-sm focus:border-(--color-text-light) outline-none";
  const buttonClass = "px-3 py-1.5 bg-(--color-bg-alt) border border-(--color-border) text-(--color-text-muted) text-sm font-medium hover:text-(--color-text) transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed";
  const checkClass = "flex items-center gap-2 text-sm text-(--color-text-muted) cursor-pointer";

  const defaultCode = `function fibonacci(n) {
  if (n <= 1) return n;
  return fibonacci(n - 1) + fibonacci(n - 2);
}

// Calculate the 10th Fibonacci number
const result = fibonacci(10);
console.log(\`Fibonacci(10) = \${result}\`);`;

  let code = $state(defaultCode);
  let title = $state("");
  let highlightSpec = $state("");
  let settings = $state<ScreenshotSettings>(defaultSettings());
  let settingsLoaded = $state(false);
  let profiles = $state<ScreenshotProfile[]>([]);
  let selectedProfile = $state("");
  let profileName = $state("");
  let backgroundImage = $state("");
  let exporting = $state(false);
  let copiedNotice = $state(false);
  let dragging = $state(false);
  let error = $state("");
  let tabLeavesEditor = false;

  let captureRef = $state<HTMLDivElement | null>(null);
  let windowRef = $state<HTMLDivElement | null>(null);
  let fileInput = $state<HTMLInputElement | null>(null);
  let imageInput = $state<HTMLInputElement | null>(null);
  let previewWidth = $state(0);
  let captureWidth = $state(0);
  let captureHeight = $state(0);
  let windowWidth = $state(0);
  let windowHeight = $state(0);

  const theme = $derived(THEMES[settings.theme]);
  const fontFamily = $derived(settings.font === "System" ? `ui-monospace, ${FONT_FALLBACK}` : `'${settings.font}', ${FONT_FALLBACK}`);
  const customGradient = $derived(`linear-gradient(${settings.customAngle}deg, ${settings.customFrom} 0%, ${settings.customTo} 100%)`);
  const background = $derived.by(() => {
    if (settings.transparent) return "transparent";
    if (settings.background === "custom") return customGradient;
    if (settings.background === "image" && backgroundImage) return `url("${backgroundImage}") center / cover no-repeat`;
    return (BACKGROUNDS.find(({ name }) => name === settings.background) ?? BACKGROUNDS[0]).value;
  });

  const lines = $derived<CodeLine[]>(settings.diff ? parseDiffLines(code) : code.split("\n").map((text) => ({ text, kind: "normal" })));
  const source = $derived(lines.map(({ text }) => text).join("\n"));
  const language = $derived.by(() => {
    if (settings.language !== "auto") return settings.language;
    const fromTitle = languageFromFilename(title);
    if (fromTitle) return fromTitle;
    const detected = hljs.highlightAuto(source.slice(0, 3000), LANGUAGES.filter((item) => item !== "plaintext"));
    return detected.language && detected.relevance > 1 ? detected.language : "plaintext";
  });
  const highlightedLines = $derived(splitHighlightedLines(hljs.highlight(source, { language, ignoreIllegals: true }).value));
  const parsedRanges = $derived(parseLineRanges(highlightSpec, lines.length));
  const markedLines = $derived(parsedRanges ?? new Set<number>());
  const markColor = $derived(isLightColor(theme.bg) ? "rgba(0, 0, 0, 0.07)" : "rgba(255, 255, 255, 0.1)");

  const canvasSize = $derived(SIZES[settings.size]);
  // A fixed canvas cannot grow, so a larger code window is scaled down to fit inside the padding.
  const windowScale = $derived(
    canvasSize && windowWidth && windowHeight
      ? Math.min(1, (canvasSize.width - settings.padding * 2) / windowWidth, (canvasSize.height - settings.padding * 2) / windowHeight)
      : 1,
  );
  const captureStyle = $derived.by(() => {
    if (canvasSize) return `position: relative; overflow: hidden; width: ${canvasSize.width}px; height: ${canvasSize.height}px;`;
    const width = settings.size === "custom" ? `${settings.width}px` : "100%";
    return settings.wrap
      ? `width: ${width}; padding: ${settings.padding}px;`
      : `width: max-content; min-width: ${width}; padding: ${settings.padding}px;`;
  });
  const windowPlacement = $derived(
    canvasSize
      ? `position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%) scale(${windowScale}); width: ${settings.wrap ? `${canvasSize.width - settings.padding * 2}px` : "max-content"};`
      : "",
  );
  const previewScale = $derived(previewWidth && captureWidth ? Math.min(1, previewWidth / captureWidth) : 1);

  const themeCss = $derived(
    Object.entries(theme.styles)
      .map(([name, color]) => `.${name} { color: ${color} !important; }`)
      .join("\n"),
  );

  $effect(() => {
    const json = JSON.stringify(settings);
    if (!settingsLoaded) return;
    try {
      localStorage.setItem(SETTINGS_KEY, json);
    } catch {
      // Storage can be blocked or full; the tool still works without it.
    }
  });

  $effect(() => {
    if (settingsLoaded) loadFont(settings.font);
  });

  function loadFont(font: string): void {
    if (font === "System") return;
    const id = `code-screenshot-font-${font.replaceAll(" ", "-")}`;
    if (document.getElementById(id)) return;
    const link = document.createElement("link");
    link.id = id;
    link.rel = "stylesheet";
    // Without CORS the export cannot read the stylesheet to embed the font.
    link.crossOrigin = "anonymous";
    link.href = `https://fonts.googleapis.com/css2?family=${font.replaceAll(" ", "+")}&display=swap`;
    link.onerror = () => link.remove();
    document.head.append(link);
  }

  async function fontReady(): Promise<void> {
    if (settings.font === "System") return;
    loadFont(settings.font);
    const link = document.getElementById(`code-screenshot-font-${settings.font.replaceAll(" ", "-")}`) as HTMLLinkElement | null;
    const loading = (async () => {
      if (link && !link.sheet) {
        await new Promise((resolve) => {
          link.addEventListener("load", resolve, { once: true });
          link.addEventListener("error", resolve, { once: true });
        });
      }
      await document.fonts.load(`${settings.fontSize}px "${settings.font}"`, code);
    })().catch(() => undefined);
    await Promise.race([loading, new Promise((resolve) => setTimeout(resolve, 4000))]);
  }

  async function imageDataUrl(format: "png" | "svg", pixelRatio: number): Promise<string> {
    await tick();
    await fontReady();
    if (!captureRef || !windowRef) throw new Error("Screenshot preview is not ready.");
    windowWidth = windowRef.offsetWidth;
    windowHeight = windowRef.offsetHeight;
    await tick();
    return format === "svg" ? toSvg(captureRef) : toPng(captureRef, { pixelRatio });
  }

  function downloadDataUrl(dataUrl: string, filename: string): void {
    const link = document.createElement("a");
    link.download = filename;
    link.href = dataUrl;
    link.click();
  }

  async function exportImage(format: "png" | "svg"): Promise<void> {
    exporting = true;
    error = "";
    try {
      downloadDataUrl(await imageDataUrl(format, settings.pixelRatio), `${exportName(title)}.${format}`);
    } catch (err) {
      console.error("Export failed:", err);
      error = `Could not export the ${format.toUpperCase()}. ${errorMessage(err)}`;
    } finally {
      exporting = false;
    }
  }

  async function copyToClipboard(): Promise<void> {
    exporting = true;
    error = "";
    try {
      if (!navigator.clipboard?.write || typeof ClipboardItem === "undefined") {
        throw new Error("This browser cannot copy images. Export a PNG instead.");
      }
      // Safari only allows the write while handling the click, so it gets a promise.
      const blob = imageDataUrl("png", settings.pixelRatio).then(async (url) => (await fetch(url)).blob());
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
      copiedNotice = true;
      setTimeout(() => (copiedNotice = false), 2000);
    } catch (err) {
      console.error("Copy to clipboard failed:", err);
      error = `Could not copy the image. ${errorMessage(err)}`;
    } finally {
      exporting = false;
    }
  }

  async function openFile(file: File | undefined): Promise<void> {
    if (!file) return;
    if (file.type.startsWith("image/") && file.type !== "image/svg+xml") return openBackgroundImage(file);
    error = "";
    try {
      if (file.size > MAX_FILE_SIZE) throw new Error("Files must be smaller than 1 MB.");
      const text = await file.text();
      if (text.includes("\0")) throw new Error("This is not a text file.");
      code = text.replace(/\r\n?/g, "\n").replace(/\n+$/, "");
      title = file.name;
      highlightSpec = "";
      settings.language = "auto";
    } catch (err) {
      error = `Could not open ${file.name}. ${errorMessage(err)}`;
    }
  }

  async function openBackgroundImage(file: File | undefined): Promise<void> {
    if (!file) return;
    error = "";
    try {
      const image = await loadLocalImage(file);
      const scale = Math.min(1, MAX_IMAGE_SIDE / Math.max(image.naturalWidth, image.naturalHeight));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height);
      backgroundImage = canvas.toDataURL("image/webp", 0.9);
      settings.background = "image";
      settings.transparent = false;
    } catch (err) {
      error = `Could not open ${file.name}. ${errorMessage(err)}`;
      return;
    }
    await set(IMAGE_KEY, backgroundImage).catch(() => undefined);
  }

  function handleDrop(event: DragEvent): void {
    dragging = false;
    if (!event.dataTransfer?.files.length) return;
    event.preventDefault();
    void openFile(event.dataTransfer.files[0]);
  }

  function handleDragOver(event: DragEvent): void {
    if (!event.dataTransfer?.types.includes("Files")) return;
    event.preventDefault();
    dragging = true;
  }

  function handleDragLeave(event: DragEvent & { currentTarget: HTMLElement }): void {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) dragging = false;
  }

  function handleEditorKeydown(event: KeyboardEvent & { currentTarget: HTMLTextAreaElement }): void {
    if (event.key === "Escape") {
      tabLeavesEditor = true;
      return;
    }
    if (event.key !== "Tab" || event.ctrlKey || event.metaKey || event.altKey) {
      if (event.key !== "Shift") tabLeavesEditor = false;
      return;
    }
    if (tabLeavesEditor) {
      tabLeavesEditor = false;
      return;
    }
    event.preventDefault();
    const editor = event.currentTarget;
    const { selectionStart, selectionEnd, value } = editor;
    // execCommand keeps the browser's undo history, unlike assigning the value.
    if (!event.shiftKey && !value.slice(selectionStart, selectionEnd).includes("\n")) {
      document.execCommand("insertText", false, "  ");
      return;
    }
    const start = value.lastIndexOf("\n", selectionStart - 1) + 1;
    const block = value.slice(start, selectionEnd);
    const next = event.shiftKey ? block.replace(/^( {1,2}|\t)/gm, "") : block.replace(/^(?=.)/gm, "  ");
    if (next === block) return;
    editor.setSelectionRange(start, selectionEnd);
    document.execCommand(next ? "insertText" : "delete", false, next);
    if (selectionStart === selectionEnd) editor.setSelectionRange(start + next.length, start + next.length);
    else editor.setSelectionRange(start, start + next.length);
  }

  function handleShortcut(event: KeyboardEvent): void {
    if (event.key !== "Enter" || !(event.ctrlKey || event.metaKey) || event.repeat || exporting) return;
    event.preventDefault();
    void copyToClipboard();
  }

  function storeProfiles(): void {
    try {
      localStorage.setItem(PROFILES_KEY, JSON.stringify(profiles));
    } catch (err) {
      error = `Could not save the profile. ${errorMessage(err)}`;
    }
  }

  function applyProfile(): void {
    const profile = profiles.find(({ name }) => name === selectedProfile);
    if (profile) settings = { ...profile.settings };
  }

  function saveProfile(event: SubmitEvent): void {
    event.preventDefault();
    const name = profileName.trim();
    if (!name) return;
    const profile: ScreenshotProfile = { name, settings: { ...settings } };
    profiles = profiles.some((item) => item.name === name)
      ? profiles.map((item) => (item.name === name ? profile : item))
      : [...profiles, profile];
    selectedProfile = name;
    profileName = "";
    storeProfiles();
  }

  function deleteProfile(): void {
    profiles = profiles.filter(({ name }) => name !== selectedProfile);
    selectedProfile = "";
    storeProfiles();
  }

  function resetSettings(): void {
    settings = defaultSettings();
    selectedProfile = "";
  }

  function readStorage(key: string): unknown {
    try {
      return JSON.parse(localStorage.getItem(key) ?? "null");
    } catch {
      return null;
    }
  }

  function screenshotState(): Record<string, unknown> {
    return {
      code,
      title,
      highlightLines: highlightSpec,
      ...settings,
      background: settings.transparent ? "transparent" : settings.background,
      detectedLanguage: language,
      previewSize: captureRef ? { width: captureRef.offsetWidth, height: captureRef.offsetHeight } : null,
    };
  }

  function configureScreenshot(args: Record<string, any>): void {
    if (args.highlightLines != null && !parseLineRanges(String(args.highlightLines), lines.length)) {
      throw new Error("highlightLines must look like 3,5-8.");
    }
    settings = mergeSettings(settings, args);
    if (args.title != null) title = String(args.title);
    if (args.highlightLines != null) highlightSpec = String(args.highlightLines);
  }

  onMount(() => {
    settings = parseSettings(readStorage(SETTINGS_KEY));
    profiles = parseProfiles(readStorage(PROFILES_KEY));
    settingsLoaded = true;
    void get<string>(IMAGE_KEY)
      .then((saved) => {
        if (typeof saved === "string" && !backgroundImage) backgroundImage = saved;
      })
      .catch(() => undefined);

    const backgroundNames = ["transparent", ...BACKGROUND_NAMES];
    const sizeIds = ["auto", "custom", ...Object.keys(SIZES)];
    const rangeSchemas = Object.fromEntries(
      Object.entries(RANGES).map(([name, { min, max }]) => [name, { type: "number", minimum: min, maximum: max }]),
    );
    const tools: PageTool[] = [
      {
        name: "listOptions",
        description: "List supported languages, themes, backgrounds, fonts, sizes, window styles, and numeric setting ranges.",
        execute: () => ({
          languages: ["auto", ...LANGUAGES],
          themes: Object.entries(THEMES).map(([id, item]) => ({ id, name: item.name })),
          backgrounds: backgroundNames,
          fonts: FONTS,
          sizes: sizeIds,
          windowStyles: WINDOW_STYLES,
          ranges: RANGES,
        }),
      },
      {
        name: "getState",
        description: "Return the current code and all Code Screenshot preview settings.",
        execute: () => screenshotState(),
      },
      {
        name: "setCode",
        description: "Set the source code and optionally its syntax-highlighting language.",
        inputSchema: {
          type: "object",
          properties: {
            code: { type: "string", description: "Source code to display" },
            language: { type: "string", enum: ["auto", ...LANGUAGES] },
          },
          required: ["code"],
        },
        execute: async (args) => {
          if (args.language != null) settings = mergeSettings(settings, { language: args.language });
          code = String(args.code ?? "");
          await tick();
          return screenshotState();
        },
      },
      {
        name: "configure",
        description: "Configure the screenshot theme, background, window chrome and title, size, spacing, font, highlighted lines, diff view, and line numbers.",
        inputSchema: {
          type: "object",
          properties: {
            theme: { type: "string", enum: Object.keys(THEMES) },
            background: { type: "string", enum: backgroundNames },
            customFrom: { type: "string", description: "First color of the custom background, as #rrggbb" },
            customTo: { type: "string", description: "Second color of the custom background, as #rrggbb" },
            windowStyle: { type: "string", enum: WINDOW_STYLES },
            title: { type: "string", description: "Window title, usually a file name" },
            highlightLines: { type: "string", description: "Lines to highlight, for example 3,5-8" },
            dimOthers: { type: "boolean", description: "Dim the lines that are not highlighted" },
            diff: { type: "boolean", description: "Show lines starting with + and - as a diff" },
            font: { type: "string", enum: FONTS },
            size: { type: "string", enum: sizeIds },
            wrap: { type: "boolean" },
            showLineNumbers: { type: "boolean" },
            ...rangeSchemas,
          },
        },
        execute: async (args) => {
          configureScreenshot(args);
          await tick();
          return screenshotState();
        },
      },
      {
        name: "exportScreenshot",
        description: "Render the current preview and download it as a PNG or SVG file in the browser.",
        inputSchema: {
          type: "object",
          properties: {
            format: { type: "string", enum: ["png", "svg"] },
            filename: { type: "string", description: "Download filename without or with the matching extension" },
            pixelRatio: { type: "number", minimum: 1, maximum: 4, description: "PNG scale (defaults to the current setting)" },
          },
          required: ["format"],
        },
        execute: async (args) => {
          const format = String(args.format) as "png" | "svg";
          if (format !== "png" && format !== "svg") throw new Error(`Unknown format: ${format}`);
          const { pixelRatio } = mergeSettings(settings, { pixelRatio: args.pixelRatio });
          const requestedName = String(args.filename ?? exportName(title));
          const filename = requestedName.toLowerCase().endsWith(`.${format}`)
            ? requestedName
            : `${requestedName}.${format}`;

          exporting = true;
          try {
            downloadDataUrl(await imageDataUrl(format, pixelRatio), filename);
            return { format, filename, pixelRatio: format === "png" ? pixelRatio : undefined };
          } finally {
            exporting = false;
          }
        },
      },
    ];

    return registerPageMcp("code-screenshot", tools);
  });
</script>

<svelte:window onkeydown={handleShortcut} />

{#snippet slider(label: string, key: SliderKey, step: number, unit: string)}
  <label class="flex flex-col gap-1">
    <span class="flex items-center justify-between">
      <span class={labelClass}>{label}</span>
      <span class="text-xs font-mono text-(--color-text)">{settings[key]}{unit}</span>
    </span>
    <input type="range" min={RANGES[key].min} max={RANGES[key].max} {step} bind:value={settings[key]} class="w-full accent-(--color-accent)" />
  </label>
{/snippet}

<div
  class="relative h-full min-w-0 flex flex-col"
  role="region"
  aria-label="Code Screenshot"
  ondragover={handleDragOver}
  ondragleave={handleDragLeave}
  ondrop={handleDrop}
>
  {#if dragging}
    <div class="pointer-events-none absolute inset-0 z-10 flex items-center justify-center border-2 border-dashed border-(--color-accent) bg-(--color-bg)/90 text-sm font-medium text-(--color-text)">
      Drop a code file, or an image to use as the background
    </div>
  {/if}

  <div class="flex-1 flex flex-col lg:flex-row gap-4 min-h-0">
    <!-- Settings panel -->
    <div class="order-2 lg:order-1 lg:w-72 flex-none flex flex-col gap-4 lg:overflow-y-auto lg:pr-2" style="scrollbar-width: thin;">
      <!-- Profiles -->
      <div class="flex flex-col gap-1.5">
        <span class={labelClass}>Profile</span>
        {#if profiles.length}
          <div class="flex gap-1.5">
            <select bind:value={selectedProfile} onchange={applyProfile} aria-label="Saved profile" class="{inputClass} cursor-pointer">
              <option value="">Choose a profile</option>
              {#each profiles as profile (profile.name)}
                <option value={profile.name}>{profile.name}</option>
              {/each}
            </select>
            <button onclick={deleteProfile} disabled={!selectedProfile} class={buttonClass}>Delete</button>
          </div>
        {/if}
        <form class="flex gap-1.5" onsubmit={saveProfile}>
          <input bind:value={profileName} aria-label="Profile name" placeholder="Name, e.g. Blog" maxlength="40" class={inputClass} />
          <button type="submit" disabled={!profileName.trim()} class={buttonClass}>Save</button>
        </form>
        <button onclick={resetSettings} class={buttonClass}>Reset to defaults</button>
      </div>

      <label class="flex flex-col gap-1">
        <span class={labelClass}>Language</span>
        <select bind:value={settings.language} class="{inputClass} cursor-pointer">
          <option value="auto">Auto-detect{settings.language === "auto" ? ` (${language})` : ""}</option>
          {#each LANGUAGES as lang (lang)}
            <option value={lang}>{lang}</option>
          {/each}
        </select>
      </label>

      <label class="flex flex-col gap-1">
        <span class={labelClass}>Theme</span>
        <select bind:value={settings.theme} class="{inputClass} cursor-pointer">
          {#each Object.entries(THEMES) as [id, item] (id)}
            <option value={id}>{item.name}</option>
          {/each}
        </select>
      </label>

      <!-- Background -->
      <div class="flex flex-col gap-1.5">
        <span class={labelClass}>Background</span>
        <label class={checkClass}>
          <input type="checkbox" bind:checked={settings.transparent} class="accent-(--color-accent)" />
          Transparent
        </label>
        {#if !settings.transparent}
          <div class="flex flex-wrap gap-1.5">
            {#each [...BACKGROUNDS, { name: "custom", value: customGradient }] as bg (bg.name)}
              <button
                onclick={() => (settings.background = bg.name)}
                class="w-7 h-7 border-2 transition-all cursor-pointer {settings.background === bg.name ? 'border-(--color-accent) scale-110' : 'border-(--color-border)'}"
                style="background: {bg.value}"
                title={bg.name === "custom" ? "Custom colors" : bg.name}
                aria-label={bg.name === "custom" ? "Custom colors" : bg.name}
                aria-pressed={settings.background === bg.name}
              ></button>
            {/each}
            {#if backgroundImage}
              <button
                onclick={() => (settings.background = "image")}
                class="w-7 h-7 border-2 transition-all cursor-pointer {settings.background === 'image' ? 'border-(--color-accent) scale-110' : 'border-(--color-border)'}"
                style="background: url({backgroundImage}) center / cover"
                title="Your image"
                aria-label="Your image"
                aria-pressed={settings.background === "image"}
              ></button>
            {/if}
          </div>
          {#if settings.background === "custom"}
            <div class="flex gap-1.5">
              <input type="color" bind:value={settings.customFrom} aria-label="First color" class="h-8 flex-1 cursor-pointer border border-(--color-border) bg-(--color-bg)" />
              <input type="color" bind:value={settings.customTo} aria-label="Second color" class="h-8 flex-1 cursor-pointer border border-(--color-border) bg-(--color-bg)" />
            </div>
            {@render slider("Angle", "customAngle", 5, "°")}
          {/if}
          <button onclick={() => imageInput?.click()} class={buttonClass}>{backgroundImage ? "Change image" : "Use an image"}</button>
        {/if}
        <input
          bind:this={imageInput}
          type="file"
          accept="image/*"
          class="hidden"
          onchange={(event) => { void openBackgroundImage(event.currentTarget.files?.[0]); event.currentTarget.value = ""; }}
        />
      </div>

      <!-- Window style -->
      <div class="flex flex-col gap-1">
        <span class={labelClass}>Window Style</span>
        <div class="flex gap-1.5">
          {#each [["macos", "macOS"], ["windows", "Windows"], ["none", "None"]] as const as [value, label] (value)}
            <button
              onclick={() => (settings.windowStyle = value)}
              aria-pressed={settings.windowStyle === value}
              class="flex-1 px-2 py-1 text-xs font-medium transition-colors border cursor-pointer {settings.windowStyle === value
                ? 'bg-(--color-accent) text-(--color-btn-text) border-(--color-accent)'
                : 'bg-(--color-bg-alt) text-(--color-text-muted) border-(--color-border) hover:text-(--color-text)'}"
            >
              {label}
            </button>
          {/each}
        </div>
      </div>

      <!-- Size -->
      <div class="flex flex-col gap-1.5">
        <label class="flex flex-col gap-1">
          <span class={labelClass}>Size</span>
          <select bind:value={settings.size} class="{inputClass} cursor-pointer">
            <option value="auto">Auto</option>
            <option value="custom">Custom width</option>
            {#each Object.entries(SIZES) as [id, item] (id)}
              <option value={id}>{item.name}</option>
            {/each}
          </select>
        </label>
        {#if settings.size === "custom"}
          {@render slider("Width", "width", 20, "px")}
        {/if}
        <label class={checkClass}>
          <input type="checkbox" bind:checked={settings.wrap} class="accent-(--color-accent)" />
          Wrap long lines
        </label>
      </div>

      <label class="flex flex-col gap-1">
        <span class={labelClass}>Font</span>
        <select bind:value={settings.font} class="{inputClass} cursor-pointer">
          {#each FONTS as font (font)}
            <option value={font}>{font}</option>
          {/each}
        </select>
      </label>

      {@render slider("Font Size", "fontSize", 1, "px")}
      {@render slider("Line Height", "lineHeight", 0.1, "")}
      {@render slider("Padding", "padding", 4, "px")}
      {@render slider("Border Radius", "borderRadius", 2, "px")}
      {@render slider("Shadow", "shadow", 5, "%")}

      <label class={checkClass}>
        <input type="checkbox" bind:checked={settings.showLineNumbers} class="accent-(--color-accent)" />
        Show line numbers
      </label>
      <label class={checkClass}>
        <input type="checkbox" bind:checked={settings.diff} class="accent-(--color-accent)" />
        Diff view (lines starting with + and -)
      </label>
    </div>

    <!-- Main area: code editor + preview -->
    <div class="order-1 lg:order-2 flex-1 flex flex-col gap-4 min-w-0 lg:overflow-y-auto" style="scrollbar-width: thin;">
      <!-- Code input -->
      <div class="flex flex-col gap-1.5">
        <div class="flex items-center justify-between">
          <label for="code-screenshot-code" class={labelClass}>Code</label>
          <button onclick={() => fileInput?.click()} class="text-xs text-(--color-text-muted) hover:text-(--color-text) cursor-pointer">Open file</button>
          <input
            bind:this={fileInput}
            type="file"
            class="hidden"
            onchange={(event) => { void openFile(event.currentTarget.files?.[0]); event.currentTarget.value = ""; }}
          />
        </div>
        <textarea
          id="code-screenshot-code"
          bind:value={code}
          onkeydown={handleEditorKeydown}
          class="h-40 px-3 py-2 bg-(--color-bg) border border-(--color-border) text-(--color-text) font-mono text-sm resize-y focus:border-(--color-text-light) outline-none"
          spellcheck="false"
          placeholder="Paste your code or drop a file here..."
          aria-describedby="code-screenshot-hint"
        ></textarea>
        <p id="code-screenshot-hint" class="text-xs text-(--color-text-muted)">Tab indents. Press Esc, then Tab to leave the editor. Ctrl/⌘ + Enter copies the image.</p>
      </div>

      <div class="grid gap-3 sm:grid-cols-2">
        <label class="flex flex-col gap-1">
          <span class={labelClass}>Window title</span>
          <input bind:value={title} placeholder="fibonacci.js" class={inputClass} />
        </label>
        <div class="flex flex-col gap-1">
          <label for="code-screenshot-lines" class={labelClass}>Highlight lines</label>
          <div class="flex items-center gap-3">
            <input
              id="code-screenshot-lines"
              bind:value={highlightSpec}
              placeholder="3,5-8"
              aria-invalid={!parsedRanges}
              class="{inputClass} {parsedRanges ? '' : 'border-(--color-error-border)'}"
            />
            <label class="{checkClass} shrink-0">
              <input type="checkbox" bind:checked={settings.dimOthers} class="accent-(--color-accent)" />
              Dim others
            </label>
          </div>
          {#if !parsedRanges}
            <p class="text-xs text-(--color-error-text)">Use line numbers and ranges, like 3,5-8.</p>
          {/if}
        </div>
      </div>

      <!-- Export -->
      <div class="flex flex-wrap items-center gap-2">
        <button
          onclick={copyToClipboard}
          disabled={exporting}
          class="px-3 py-1.5 border border-(--color-accent) bg-(--color-accent) text-(--color-btn-text) text-sm font-medium hover:bg-(--color-accent-hover) transition-colors cursor-pointer disabled:opacity-50"
        >
          {copiedNotice ? "Copied!" : "Copy image"}
        </button>
        <button onclick={() => exportImage("png")} disabled={exporting} class={buttonClass}>Export PNG</button>
        <button onclick={() => exportImage("svg")} disabled={exporting} class={buttonClass}>Export SVG</button>
        <select bind:value={settings.pixelRatio} aria-label="PNG scale" class="px-2 py-1.5 bg-(--color-bg) border border-(--color-border) text-(--color-text) text-sm outline-none cursor-pointer">
          {#each [1, 2, 3, 4] as ratio (ratio)}
            <option value={ratio}>{ratio}x</option>
          {/each}
        </select>
        <span class="text-xs font-mono text-(--color-text-muted)">{captureWidth * settings.pixelRatio} × {captureHeight * settings.pixelRatio} px</span>
      </div>

      {#if error}
        <div role="alert" class="border border-(--color-error-border) bg-(--color-error-bg) px-3 py-2 text-sm text-(--color-error-text)">{error}</div>
      {/if}

      <!-- Preview -->
      <div class="flex flex-col gap-1">
        <span class={labelClass}>Preview</span>
        {@html `<style>${themeCss}</style>`}
        <div class="shrink-0 border border-(--color-border) bg-(--color-bg-alt)" style={settings.transparent ? "background-image: repeating-conic-gradient(#d0d0d0 0% 25%, #f0f0f0 0% 50%); background-size: 16px 16px;" : ""}>
          <div bind:clientWidth={previewWidth} class="overflow-hidden" style:height={captureHeight ? `${captureHeight * previewScale}px` : undefined}>
            <div style="transform: scale({previewScale}); transform-origin: 0 0;">
              <!-- Capture area -->
              <div
                bind:this={captureRef}
                bind:offsetWidth={captureWidth}
                bind:offsetHeight={captureHeight}
                style="box-sizing: border-box; background: {background}; {captureStyle}"
              >
                <!-- Code window -->
                <div
                  bind:this={windowRef}
                  bind:offsetWidth={windowWidth}
                  bind:offsetHeight={windowHeight}
                  style="background: {theme.bg}; color: {theme.text}; font-family: {fontFamily}; border-radius: {settings.borderRadius}px; overflow: hidden; box-shadow: {settings.shadow ? `0 20px 68px rgba(0, 0, 0, ${settings.shadow / 100})` : 'none'}; {windowPlacement}"
                >
                  {#if settings.windowStyle === "macos"}
                    <div style="padding: 12px 16px; display: flex; gap: 8px; align-items: center;">
                      <div style="flex: none; width: 12px; height: 12px; border-radius: 50%; background: #ff5f57;"></div>
                      <div style="flex: none; width: 12px; height: 12px; border-radius: 50%; background: #febc2e;"></div>
                      <div style="flex: none; width: 12px; height: 12px; border-radius: 50%; background: #28c840;"></div>
                      {#if title}
                        <div style="flex: 1; padding-right: 60px; text-align: center; font-size: 12px; line-height: 12px; white-space: pre; opacity: 0.65;">{title}</div>
                      {/if}
                    </div>
                  {:else if settings.windowStyle === "windows"}
                    <div style="padding: 8px 12px 8px 16px; display: flex; justify-content: flex-end; gap: 12px; align-items: center;">
                      {#if title}
                        <div style="flex: 1; font-size: 12px; line-height: 16px; white-space: pre; opacity: 0.65;">{title}</div>
                      {/if}
                      <svg width="10" height="1" viewBox="0 0 10 1"><rect width="10" height="1" fill={theme.text} opacity="0.5" /></svg>
                      <svg width="10" height="10" viewBox="0 0 10 10"><rect width="10" height="10" fill="none" stroke={theme.text} stroke-width="1" opacity="0.5" /></svg>
                      <svg width="10" height="10" viewBox="0 0 10 10"><line x1="0" y1="0" x2="10" y2="10" stroke={theme.text} stroke-width="1.2" opacity="0.5" /><line x1="10" y1="0" x2="0" y2="10" stroke={theme.text} stroke-width="1.2" opacity="0.5" /></svg>
                    </div>
                  {/if}

                  <div style="padding: {settings.windowStyle === 'none' ? '16px' : '0'} 0 16px; font-size: {settings.fontSize}px; line-height: {settings.lineHeight}; tab-size: 4;">
                    {#each lines as line, index (index)}
                      {@const marked = markedLines.has(index + 1)}
                      {@const lineBackground = line.kind === "added" ? "rgba(46, 160, 67, 0.22)" : line.kind === "removed" ? "rgba(248, 81, 73, 0.22)" : marked ? markColor : "transparent"}
                      <div style="display: flex; gap: 16px; padding: 0 16px; min-height: {settings.lineHeight}em; background: {lineBackground}; box-shadow: {marked ? `inset 3px 0 0 ${theme.styles['hljs-keyword']}` : 'none'}; opacity: {(settings.dimOthers && markedLines.size && !marked) || line.kind === 'meta' ? 0.4 : 1};">
                        {#if settings.showLineNumbers}
                          <span style="flex: none; min-width: {Math.max(2, String(lines.length).length)}ch; text-align: right; opacity: 0.35;">{index + 1}</span>
                        {/if}
                        {#if settings.diff}
                          <span style="flex: none; width: 1ch; color: {line.kind === 'added' ? '#3fb950' : '#f85149'};">{line.kind === "added" ? "+" : line.kind === "removed" ? "-" : ""}</span>
                        {/if}
                        <span style="flex: 1; min-width: 0; {settings.wrap ? 'white-space: pre-wrap; overflow-wrap: anywhere;' : 'flex-basis: auto; white-space: pre;'}">{@html highlightedLines[index] ?? ""}</span>
                      </div>
                    {/each}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</div>
