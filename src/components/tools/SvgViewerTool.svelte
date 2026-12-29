<script lang="ts">
  import CodeMirror from "svelte-codemirror-editor";
  import { xml } from "@codemirror/lang-xml";
  import { EditorView } from "@codemirror/view";
  import {
    createDarkModeObserver,
    getInitialDarkMode,
    createTheme,
    editorHeightExtension,
  } from "../../lib/codemirror.ts";
  import { svgImageUrl } from "../../lib/sanitize.ts";

  type ExportTab = "preview" | "colors" | "react-native" | "png" | "jpg" | "ico" | "data-uri";
  type BgPattern = "checkered" | "white" | "black" | "custom";
  type ExportSize = 16 | 32 | 48 | 64 | 128 | 192 | 256 | 512;
  type RasterSizeMode = "original" | "scale-2" | "scale-4" | "custom" | `size-${ExportSize}`;

  interface SvgColorGroup {
    key: string;
    label: string;
    hex: string;
    raws: string[];
    count: number;
  }

  const SAMPLE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-feather-icon lucide-feather">
  <path d="M12.67 19a2 2 0 0 0 1.416-.588l6.154-6.172a6 6 0 0 0-8.49-8.49L5.586 9.914A2 2 0 0 0 5 11.328V18a1 1 0 0 0 1 1z"/>
  <path d="M16 8 2 22"/>
  <path d="M17.5 15H9"/>
</svg>`;

  // ── State ──────────────────────────────────────────────────────────
  let svgCode = $state(SAMPLE_SVG);
  let originalSize = $state(new TextEncoder().encode(SAMPLE_SVG).length);
  let exportTab = $state<ExportTab>("preview");
  let zoom = $state(100);
  let rotation = $state(0);
  let flipX = $state(false);
  let flipY = $state(false);
  let bgPattern = $state<BgPattern>("checkered");
  let customBg = $state("#ffffff");
  let rasterSizeMode = $state<RasterSizeMode>("scale-2");
  let pngWidth = $state(400);
  let pngHeight = $state(400);
  let pngTransparent = $state(true);
  let pngBgColor = $state("#ffffff");
  let selectedIcoSizes = $state<ExportSize[]>([16, 32, 48]);
  let icoTransparent = $state(true);
  let icoBgColor = $state("#ffffff");
  let jpgQuality = $state(0.92);
  let jpgBgColor = $state("#ffffff");
  let dataUriFormat = $state<"encoded" | "base64">("encoded");
  let copied = $state<string | null>(null);
  let error = $state("");
  let dimensionWidth = $state("");
  let dimensionHeight = $state("");
  let lockAspect = $state(true);
  let isDark = $state(getInitialDarkMode());
  let dragging = $state(false);
  let optimizing = $state(false);
  let prettifying = $state(false);
  let fileInput = $state<HTMLInputElement | undefined>(undefined);

  const exportSizes: ExportSize[] = [16, 32, 48, 64, 128, 192, 256, 512];
  const icoSizes: ExportSize[] = [16, 32, 48, 64, 128, 256];
  const rasterModes: { id: RasterSizeMode; label: string }[] = [
    { id: "original", label: "Original" },
    { id: "scale-2", label: "2x" },
    { id: "scale-4", label: "4x" },
    { id: "custom", label: "Custom" },
  ];
  const colorProperties = ["fill", "stroke", "stop-color", "flood-color", "lighting-color"];
  const skippedColorValues = new Set(["none", "transparent", "inherit", "initial", "unset"]);
  const namedColors: Record<string, string> = {
    black: "#000000",
    blue: "#0000ff",
    cyan: "#00ffff",
    fuchsia: "#ff00ff",
    gray: "#808080",
    green: "#008000",
    grey: "#808080",
    lime: "#00ff00",
    magenta: "#ff00ff",
    maroon: "#800000",
    navy: "#000080",
    olive: "#808000",
    orange: "#ffa500",
    purple: "#800080",
    red: "#ff0000",
    silver: "#c0c0c0",
    teal: "#008080",
    white: "#ffffff",
    yellow: "#ffff00",
  };

  // ── SVGO lazy load ────────────────────────────────────────────────
  type SvgoModule = typeof import("svgo/browser");
  let svgoMod: SvgoModule | null = null;

  async function loadSvgo(): Promise<SvgoModule> {
    if (svgoMod) return svgoMod;
    svgoMod = await import("svgo/browser");
    return svgoMod;
  }

  // ── Dark mode observer ────────────────────────────────────────────
  $effect(() => {
    isDark = getInitialDarkMode();
    const cleanup = createDarkModeObserver((d) => {
      if (d !== isDark) isDark = d;
    });
    return cleanup;
  });

  // ── Derived values ────────────────────────────────────────────────
  const currentSize = $derived(new TextEncoder().encode(svgCode).length);
  const sizeChangePct = $derived(
    originalSize === 0 || originalSize === currentSize
      ? null
      : Math.round(((currentSize - originalSize) / originalSize) * 100)
  );

  function getSvgInfo(): { width: number; height: number; viewBox?: string } | null {
    if (!svgCode.trim()) return null;
    try {
      const parser = new DOMParser();
      const doc = parser.parseFromString(svgCode, "image/svg+xml");
      const errNode = doc.querySelector("parsererror");
      if (errNode) return null;
      const svgEl = doc.querySelector("svg");
      if (!svgEl) return null;
      const wAttr = svgEl.getAttribute("width") || "";
      const hAttr = svgEl.getAttribute("height") || "";
      const vb = svgEl.getAttribute("viewBox") || undefined;
      const w = parseFloat(wAttr);
      const h = parseFloat(hAttr);
      let width = isFinite(w) && w > 0 ? w : 0;
      let height = isFinite(h) && h > 0 ? h : 0;
      if ((!width || !height) && vb) {
        const parts = vb.trim().split(/[\s,]+/);
        if (parts.length === 4) {
          const vbW = parseFloat(parts[2]);
          const vbH = parseFloat(parts[3]);
          if (!width && isFinite(vbW)) width = vbW;
          if (!height && isFinite(vbH)) height = vbH;
        }
      }
      return { width, height, viewBox: vb };
    } catch {
      return null;
    }
  }

  const svgInfo = $derived.by(() => getSvgInfo());
  const isValid = $derived(svgCode.trim() === "" || svgInfo !== null);
  const previewUrl = $derived(svgCode.trim() && isValid ? svgImageUrl(svgCode) : "");

  function normalizeHexColor(value: string): string | null {
    const trimmed = value.trim().toLowerCase();
    const shortHex = trimmed.match(/^#([0-9a-f]{3})$/i);
    if (shortHex) {
      return `#${shortHex[1].split("").map((ch) => ch + ch).join("")}`;
    }
    const longHex = trimmed.match(/^#([0-9a-f]{6})$/i);
    if (longHex) {
      return `#${longHex[1]}`;
    }
    const rgb = trimmed.match(/^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})(?:\s*,\s*(?:0|1|0?\.\d+))?\s*\)$/i);
    if (rgb) {
      const channels = rgb.slice(1, 4).map((part) => Math.max(0, Math.min(255, parseInt(part, 10))));
      return `#${channels.map((channel) => channel.toString(16).padStart(2, "0")).join("")}`;
    }
    return namedColors[trimmed] ?? null;
  }

  function stripImportant(value: string): { value: string; important: string } {
    const match = value.match(/\s*!important\s*$/i);
    return {
      value: value.replace(/\s*!important\s*$/i, "").trim(),
      important: match ? " !important" : "",
    };
  }

  function getEditableColor(rawValue: string): { key: string; label: string; hex: string } | null {
    const { value } = stripImportant(rawValue);
    const normalized = value.trim();
    const lower = normalized.toLowerCase();
    if (!normalized || skippedColorValues.has(lower) || lower.startsWith("url(") || lower.startsWith("var(")) {
      return null;
    }
    if (lower === "currentcolor") {
      return { key: "token:currentColor", label: "currentColor", hex: "#000000" };
    }
    const hex = normalizeHexColor(normalized);
    if (!hex) return null;
    return { key: `hex:${hex}`, label: hex, hex };
  }

  function collectRawSvgColors(source: string): string[] {
    const values: string[] = [];
    const propPattern = colorProperties.join("|");
    const attrRegex = new RegExp(`\\b(${propPattern})\\s*=\\s*(["'])(.*?)\\2`, "gi");
    const styleRegex = new RegExp(`(^|[;{]\\s*)(${propPattern})\\s*:\\s*([^;}]+)`, "gi");
    let match: RegExpExecArray | null;

    while ((match = attrRegex.exec(source)) !== null) {
      values.push(match[3]);
    }
    while ((match = styleRegex.exec(source)) !== null) {
      values.push(match[3]);
    }
    return values;
  }

  function getSvgColors(): SvgColorGroup[] {
    const groups = new Map<string, SvgColorGroup>();
    for (const raw of collectRawSvgColors(svgCode)) {
      const color = getEditableColor(raw);
      if (!color) continue;
      const group = groups.get(color.key) ?? {
        key: color.key,
        label: color.label,
        hex: color.hex,
        raws: [],
        count: 0,
      };
      const stripped = stripImportant(raw).value;
      if (!group.raws.includes(stripped)) {
        group.raws.push(stripped);
      }
      group.count += 1;
      groups.set(color.key, group);
    }
    return Array.from(groups.values()).sort((a, b) => a.label.localeCompare(b.label));
  }

  const svgColors = $derived.by(() => getSvgColors());

  const previewTransform = $derived(
    `rotate(${rotation}deg) scaleX(${flipX ? -1 : 1}) scaleY(${flipY ? -1 : 1})`
  );

  // Sync dimensions inputs with current SVG when user clears them
  $effect(() => {
    if (svgInfo && dimensionWidth === "" && dimensionHeight === "") {
      dimensionWidth = String(Math.round(svgInfo.width));
      dimensionHeight = String(Math.round(svgInfo.height));
    }
  });

  // ── Actions ───────────────────────────────────────────────────────
  async function prettify() {
    if (!svgCode.trim()) return;
    error = "";
    prettifying = true;
    try {
      const mod = await loadSvgo();
      const result = mod.optimize(svgCode, {
        js2svg: { pretty: true, indent: 2 },
        plugins: [
          {
            name: "preset-default",
            params: {
              overrides: {
                removeViewBox: false,
                removeDimensions: false,
                cleanupIds: false,
                removeUnknownsAndDefaults: false,
                convertShapeToPath: false,
                mergePaths: false,
                collapseGroups: false,
                convertPathData: false,
                convertColors: false,
              },
            },
          },
        ],
      });
      if ("data" in result) {
        svgCode = result.data;
      }
    } catch (e) {
      error = e instanceof Error ? e.message : "Prettify failed";
    } finally {
      prettifying = false;
    }
  }

  async function optimize() {
    if (!svgCode.trim()) return;
    error = "";
    optimizing = true;
    try {
      const mod = await loadSvgo();
      const result = mod.optimize(svgCode, {
        multipass: true,
        plugins: ["preset-default"],
      });
      if ("data" in result) {
        svgCode = result.data;
      }
    } catch (e) {
      error = e instanceof Error ? e.message : "Optimization failed";
    } finally {
      optimizing = false;
    }
  }

  function rotate90() {
    rotation = (rotation + 90) % 360;
  }

  function resetTransforms() {
    rotation = 0;
    flipX = false;
    flipY = false;
  }

  function applyDimensions() {
    const w = parseFloat(dimensionWidth);
    const h = parseFloat(dimensionHeight);
    if (!isFinite(w) || !isFinite(h) || w <= 0 || h <= 0) {
      error = "Invalid dimensions";
      return;
    }
    error = "";
    try {
      const parser = new DOMParser();
      const doc = parser.parseFromString(svgCode, "image/svg+xml");
      const errNode = doc.querySelector("parsererror");
      if (errNode) {
        error = "Cannot parse SVG";
        return;
      }
      const svgEl = doc.querySelector("svg");
      if (!svgEl) {
        error = "No <svg> element found";
        return;
      }
      svgEl.setAttribute("width", String(w));
      svgEl.setAttribute("height", String(h));
      // Preserve or add viewBox if missing
      if (!svgEl.getAttribute("viewBox") && svgInfo) {
        svgEl.setAttribute("viewBox", `0 0 ${svgInfo.width} ${svgInfo.height}`);
      }
      const serialized = new XMLSerializer().serializeToString(svgEl);
      svgCode = serialized;
    } catch (e) {
      error = e instanceof Error ? e.message : "Failed to update dimensions";
    }
  }

  function onDimensionWidthChange(e: Event) {
    const target = e.target as HTMLInputElement;
    dimensionWidth = target.value;
    if (lockAspect && svgInfo && svgInfo.width > 0 && svgInfo.height > 0) {
      const w = parseFloat(target.value);
      if (isFinite(w) && w > 0) {
        const ratio = svgInfo.height / svgInfo.width;
        dimensionHeight = String(Math.round(w * ratio));
      }
    }
  }

  function onDimensionHeightChange(e: Event) {
    const target = e.target as HTMLInputElement;
    dimensionHeight = target.value;
    if (lockAspect && svgInfo && svgInfo.width > 0 && svgInfo.height > 0) {
      const h = parseFloat(target.value);
      if (isFinite(h) && h > 0) {
        const ratio = svgInfo.width / svgInfo.height;
        dimensionWidth = String(Math.round(h * ratio));
      }
    }
  }

  function clearAll() {
    svgCode = "";
    originalSize = 0;
    error = "";
    resetTransforms();
    dimensionWidth = "";
    dimensionHeight = "";
  }

  function loadSample() {
    svgCode = SAMPLE_SVG;
    originalSize = new TextEncoder().encode(SAMPLE_SVG).length;
    error = "";
    dimensionWidth = "";
    dimensionHeight = "";
  }

  // ── File handling ─────────────────────────────────────────────────
  function handleFileChange(e: Event) {
    const target = e.target as HTMLInputElement;
    if (target.files && target.files.length > 0) {
      readFile(target.files[0]);
    }
  }

  function readFile(file: File) {
    if (!file.type.includes("svg") && !file.name.toLowerCase().endsWith(".svg")) {
      error = "Please upload an SVG file";
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const text = reader.result as string;
      svgCode = text;
      originalSize = new TextEncoder().encode(text).length;
      error = "";
      dimensionWidth = "";
      dimensionHeight = "";
    };
    reader.onerror = () => {
      error = "Failed to read file";
    };
    reader.readAsText(file);
  }

  function handleDrop(e: DragEvent) {
    e.preventDefault();
    dragging = false;
    if (e.dataTransfer?.files && e.dataTransfer.files.length > 0) {
      readFile(e.dataTransfer.files[0]);
    }
  }

  function handleDragOver(e: DragEvent) {
    e.preventDefault();
    dragging = true;
  }

  function handleDragLeave(e: DragEvent) {
    e.preventDefault();
    dragging = false;
  }

  // ── Exports ───────────────────────────────────────────────────────
  function formatSize(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(2)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }

  function copy(text: string, label: string) {
    if (!text) return;
    navigator.clipboard.writeText(text).then(() => {
      copied = label;
      setTimeout(() => {
        copied = null;
      }, 1500);
    });
  }

  function replaceSvgColorValues(source: string, raws: string[], nextColor: string): string {
    const rawSet = new Set(raws.map((raw) => raw.trim()));
    const propPattern = colorProperties.join("|");
    const attrRegex = new RegExp(`\\b(${propPattern})\\s*=\\s*(["'])(.*?)\\2`, "gi");
    const styleRegex = new RegExp(`(^|[;{]\\s*)(${propPattern})\\s*:\\s*([^;}]+)`, "gi");

    return source
      .replace(attrRegex, (match: string, prop: string, quote: string, raw: string) => {
        const { value } = stripImportant(raw);
        if (!rawSet.has(value)) return match;
        return `${prop}=${quote}${nextColor}${quote}`;
      })
      .replace(styleRegex, (match: string, prefix: string, prop: string, raw: string) => {
        const { value, important } = stripImportant(raw);
        if (!rawSet.has(value)) return match;
        return `${prefix}${prop}: ${nextColor}${important}`;
      });
  }

  function applySvgColor(color: SvgColorGroup, nextColor: string) {
    if (!/^#[0-9a-f]{6}$/i.test(nextColor)) return;
    svgCode = replaceSvgColorValues(svgCode, color.raws, nextColor.toLowerCase());
  }

  function downloadSvg() {
    if (!svgCode) return;
    const blob = new Blob([svgCode], { type: "image/svg+xml" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "image.svg";
    link.click();
    URL.revokeObjectURL(url);
  }

  async function renderToCanvas(
    width: number,
    height: number,
    bg?: string,
    fit: "stretch" | "contain" = "stretch"
  ): Promise<HTMLCanvasElement> {
    return new Promise((resolve, reject) => {
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(width));
      canvas.height = Math.max(1, Math.round(height));
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        reject(new Error("Cannot get canvas context"));
        return;
      }
      if (bg) {
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
      const img = new Image();
      const blob = new Blob([svgCode], { type: "image/svg+xml;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      img.onload = () => {
        if (fit === "contain" && svgInfo && svgInfo.width > 0 && svgInfo.height > 0) {
          const scale = Math.min(canvas.width / svgInfo.width, canvas.height / svgInfo.height);
          const drawWidth = svgInfo.width * scale;
          const drawHeight = svgInfo.height * scale;
          ctx.drawImage(
            img,
            (canvas.width - drawWidth) / 2,
            (canvas.height - drawHeight) / 2,
            drawWidth,
            drawHeight
          );
        } else {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        }
        URL.revokeObjectURL(url);
        resolve(canvas);
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error("Failed to render SVG"));
      };
      img.src = url;
    });
  }

  const pngBaseWidth = $derived(svgInfo && svgInfo.width > 0 ? svgInfo.width : 400);
  const pngBaseHeight = $derived(svgInfo && svgInfo.height > 0 ? svgInfo.height : 400);
  const rasterPresetSize = $derived.by(() => {
    if (!rasterSizeMode.startsWith("size-")) return null;
    return parseInt(rasterSizeMode.slice(5), 10) as ExportSize;
  });
  const pngOutputWidth = $derived(
    rasterSizeMode === "custom"
      ? pngWidth
      : rasterPresetSize
        ? rasterPresetSize
        : rasterSizeMode === "original"
          ? Math.round(pngBaseWidth)
          : Math.round(pngBaseWidth * parseInt(rasterSizeMode.replace("scale-", "")))
  );
  const pngOutputHeight = $derived(
    rasterSizeMode === "custom"
      ? pngHeight
      : rasterPresetSize
        ? rasterPresetSize
        : rasterSizeMode === "original"
          ? Math.round(pngBaseHeight)
          : Math.round(pngBaseHeight * parseInt(rasterSizeMode.replace("scale-", "")))
  );
  const rasterFit = $derived(rasterPresetSize ? "contain" as const : "stretch" as const);

  async function downloadPng() {
    error = "";
    try {
      const canvas = await renderToCanvas(
        pngOutputWidth,
        pngOutputHeight,
        pngTransparent ? undefined : pngBgColor,
        rasterFit
      );
      canvas.toBlob((blob) => {
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = `image-${pngOutputWidth}x${pngOutputHeight}.png`;
        link.click();
        URL.revokeObjectURL(url);
      }, "image/png");
    } catch (e) {
      error = e instanceof Error ? e.message : "PNG export failed";
    }
  }

  async function downloadJpg() {
    error = "";
    try {
      const canvas = await renderToCanvas(pngOutputWidth, pngOutputHeight, jpgBgColor, rasterFit);
      canvas.toBlob(
        (blob) => {
          if (!blob) return;
          const url = URL.createObjectURL(blob);
          const link = document.createElement("a");
          link.href = url;
          link.download = `image-${pngOutputWidth}x${pngOutputHeight}.jpg`;
          link.click();
          URL.revokeObjectURL(url);
        },
        "image/jpeg",
        jpgQuality
      );
    } catch (e) {
      error = e instanceof Error ? e.message : "JPG export failed";
    }
  }

  function setRasterPresetSize(size: ExportSize) {
    rasterSizeMode = `size-${size}`;
  }

  function toggleIcoSize(size: ExportSize) {
    if (selectedIcoSizes.includes(size)) {
      selectedIcoSizes = selectedIcoSizes.filter((s) => s !== size);
    } else {
      selectedIcoSizes = [...selectedIcoSizes, size].sort((a, b) => a - b);
    }
  }

  async function canvasToBlob(canvas: HTMLCanvasElement, type = "image/png", quality?: number): Promise<Blob> {
    return new Promise((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error("Failed to export canvas"));
      }, type, quality);
    });
  }

  async function buildIco(sizes: ExportSize[]): Promise<Blob> {
    const pngDataArrays: Uint8Array[] = [];
    for (const size of sizes) {
      const canvas = await renderToCanvas(
        size,
        size,
        icoTransparent ? undefined : icoBgColor,
        "contain"
      );
      const blob = await canvasToBlob(canvas);
      pngDataArrays.push(new Uint8Array(await blob.arrayBuffer()));
    }

    const numImages = sizes.length;
    const headerSize = 6;
    const dirEntrySize = 16;
    const dirSize = dirEntrySize * numImages;
    let dataOffset = headerSize + dirSize;
    const totalSize = dataOffset + pngDataArrays.reduce((sum, data) => sum + data.length, 0);
    const ico = new ArrayBuffer(totalSize);
    const view = new DataView(ico);

    view.setUint16(0, 0, true);
    view.setUint16(2, 1, true);
    view.setUint16(4, numImages, true);

    for (let i = 0; i < numImages; i++) {
      const offset = headerSize + i * dirEntrySize;
      const size = sizes[i];
      view.setUint8(offset, size === 256 ? 0 : size);
      view.setUint8(offset + 1, size === 256 ? 0 : size);
      view.setUint8(offset + 2, 0);
      view.setUint8(offset + 3, 0);
      view.setUint16(offset + 4, 1, true);
      view.setUint16(offset + 6, 32, true);
      view.setUint32(offset + 8, pngDataArrays[i].length, true);
      view.setUint32(offset + 12, dataOffset, true);
      dataOffset += pngDataArrays[i].length;
    }

    let currentOffset = headerSize + dirSize;
    for (const data of pngDataArrays) {
      new Uint8Array(ico).set(data, currentOffset);
      currentOffset += data.length;
    }

    return new Blob([ico], { type: "image/x-icon" });
  }

  async function downloadIco() {
    error = "";
    if (selectedIcoSizes.length === 0) {
      error = "Select at least one ICO size";
      return;
    }
    try {
      const blob = await buildIco(selectedIcoSizes);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "image.ico";
      link.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      error = e instanceof Error ? e.message : "ICO export failed";
    }
  }

  // ── Data URI ──────────────────────────────────────────────────────
  function svgToBase64(svg: string): string {
    // Use unescape/encodeURIComponent dance for UTF-8 safe base64
    try {
      return btoa(unescape(encodeURIComponent(svg)));
    } catch {
      return btoa(svg);
    }
  }

  const dataUriEncoded = $derived(
    svgCode ? "data:image/svg+xml," + encodeURIComponent(svgCode) : ""
  );
  const dataUriBase64 = $derived(
    svgCode ? "data:image/svg+xml;base64," + svgToBase64(svgCode) : ""
  );
  const currentDataUri = $derived(
    dataUriFormat === "encoded" ? dataUriEncoded : dataUriBase64
  );

  // ── React JSX ─────────────────────────────────────────────────────
  function attrToCamel(name: string): string {
    if (name === "class") return "className";
    if (name === "for") return "htmlFor";
    if (name === "xmlns") return "xmlns"; // valid in JSX
    // Convert prefixed attrs like xlink:href -> xlinkHref
    if (name.includes(":")) {
      const [prefix, rest] = name.split(":");
      if (!rest) return name;
      return prefix + rest.charAt(0).toUpperCase() + rest.slice(1);
    }
    // SVG attributes that should remain unchanged (already lowercase or special)
    const keep = new Set([
      "viewBox",
      "preserveAspectRatio",
      "x",
      "y",
      "width",
      "height",
      "cx",
      "cy",
      "r",
      "rx",
      "ry",
      "d",
      "x1",
      "y1",
      "x2",
      "y2",
      "fill",
      "stroke",
      "opacity",
      "transform",
      "id",
      "points",
      "offset",
      "in",
      "in2",
      "result",
      "type",
      "values",
      "from",
      "to",
      "begin",
      "end",
      "dur",
      "href",
    ]);
    if (keep.has(name)) return name;
    if (!name.includes("-")) return name;
    return name.replace(/-([a-z])/g, (_, ch: string) => ch.toUpperCase());
  }

  function parseStyleString(style: string): Record<string, string> {
    const result: Record<string, string> = {};
    for (const decl of style.split(";")) {
      const trimmed = decl.trim();
      if (!trimmed) continue;
      const idx = trimmed.indexOf(":");
      if (idx === -1) continue;
      const prop = trimmed.slice(0, idx).trim();
      const value = trimmed.slice(idx + 1).trim();
      if (!prop) continue;
      const camel = prop.replace(/-([a-z])/g, (_, ch: string) => ch.toUpperCase());
      result[camel] = value;
    }
    return result;
  }

  function svgToJsx(node: Element, indent: number, nativeTagMap?: Record<string, string>): string {
    const pad = "  ".repeat(indent);
    const tagName = nativeTagMap
      ? nativeTagMap[node.tagName] ?? capitalize(node.tagName)
      : node.tagName;

    const parts: string[] = [`${pad}<${tagName}`];
    const skipAttrs = nativeTagMap ? new Set(["xmlns", "xmlns:xlink"]) : new Set<string>();

    for (const attr of Array.from(node.attributes)) {
      if (skipAttrs.has(attr.name)) continue;
      const name = attrToCamel(attr.name);
      if (attr.name === "style") {
        const styleObj = parseStyleString(attr.value);
        const styleStr = Object.entries(styleObj)
          .map(([k, v]) => `${k}: ${JSON.stringify(v)}`)
          .join(", ");
        parts.push(` style={{ ${styleStr} }}`);
      } else {
        parts.push(` ${name}="${attr.value.replace(/"/g, "&quot;")}"`);
      }
    }

    const childrenElements: Element[] = Array.from(node.children);
    const textContent = childrenElements.length === 0 ? node.textContent?.trim() ?? "" : "";

    if (childrenElements.length === 0 && !textContent) {
      parts.push(" />");
      return parts.join("");
    }

    parts.push(">");
    if (childrenElements.length > 0) {
      parts.push("\n");
      for (const child of childrenElements) {
        parts.push(svgToJsx(child, indent + 1, nativeTagMap));
        parts.push("\n");
      }
      parts.push(pad);
    } else if (textContent) {
      // Wrap in JSX expression to safely escape any { } < > characters
      if (/[{}<>]/.test(textContent)) {
        parts.push("{" + JSON.stringify(textContent) + "}");
      } else {
        parts.push(textContent);
      }
    }
    parts.push(`</${tagName}>`);
    return parts.join("");
  }

  function capitalize(s: string): string {
    if (!s) return s;
    return s.charAt(0).toUpperCase() + s.slice(1);
  }

  function tryParseSvg(): Element | null {
    if (!svgCode.trim()) return null;
    try {
      const parser = new DOMParser();
      const doc = parser.parseFromString(svgCode, "image/svg+xml");
      if (doc.querySelector("parsererror")) return null;
      return doc.querySelector("svg");
    } catch {
      return null;
    }
  }

  // React Native: map SVG tags to react-native-svg components
  const nativeTagMap: Record<string, string> = {
    svg: "Svg",
    g: "G",
    path: "Path",
    circle: "Circle",
    rect: "Rect",
    line: "Line",
    polyline: "Polyline",
    polygon: "Polygon",
    ellipse: "Ellipse",
    text: "Text",
    tspan: "TSpan",
    textpath: "TextPath",
    defs: "Defs",
    use: "Use",
    symbol: "Symbol",
    image: "Image",
    clippath: "ClipPath",
    lineargradient: "LinearGradient",
    radialgradient: "RadialGradient",
    stop: "Stop",
    mask: "Mask",
    pattern: "Pattern",
    foreignobject: "ForeignObject",
    marker: "Marker",
    style: "Style",
  };

  const reactNativeJsxCode = $derived.by(() => {
    const svgEl = tryParseSvg();
    if (!svgEl) return "";
    const body = svgToJsx(svgEl, 2, nativeTagMap);

    // Determine which components are used
    const used = new Set<string>();
    function collect(el: Element) {
      const mapped = nativeTagMap[el.tagName] ?? capitalize(el.tagName);
      used.add(mapped);
      for (const child of Array.from(el.children)) collect(child);
    }
    collect(svgEl);
    const importsArr = Array.from(used).sort();
    const svgIdx = importsArr.indexOf("Svg");
    if (svgIdx > 0) {
      importsArr.splice(svgIdx, 1);
      importsArr.unshift("Svg");
    }
    // Svg is default import, the rest are named imports from react-native-svg
    const named = importsArr.filter((n) => n !== "Svg");
    const importLine = named.length
      ? `import Svg, { ${named.join(", ")} } from "react-native-svg";`
      : `import Svg from "react-native-svg";`;

    return `import * as React from "react";
${importLine}

const SvgComponent = (props) => (
${body.replace(/^  <Svg/, "  <Svg {...props}")}
);

export default SvgComponent;`;
  });

  // ── Editor extensions ─────────────────────────────────────────────
  const extensions = $derived([
    ...createTheme(isDark),
    editorHeightExtension,
    EditorView.lineWrapping,
    xml(),
  ]);

  // Background pattern CSS for preview
  const checkeredBg = `
    background-image:
      linear-gradient(45deg, #ccc 25%, transparent 25%),
      linear-gradient(-45deg, #ccc 25%, transparent 25%),
      linear-gradient(45deg, transparent 75%, #ccc 75%),
      linear-gradient(-45deg, transparent 75%, #ccc 75%);
    background-size: 20px 20px;
    background-position: 0 0, 0 10px, 10px -10px, -10px 0;
    background-color: #fff;
  `;

  const previewBgStyle = $derived.by(() => {
    switch (bgPattern) {
      case "checkered":
        return checkeredBg;
      case "white":
        return "background: #ffffff;";
      case "black":
        return "background: #000000;";
      case "custom":
        return `background: ${customBg};`;
    }
  });

</script>

<div class="h-full flex flex-col">
  <!-- Toolbar -->
  <div class="mb-3 py-1.5 px-2 bg-(--color-bg-alt) border border-(--color-border)">
    <div class="flex flex-wrap items-center gap-1.5">
      <!-- Upload -->
      <input
        bind:this={fileInput}
        type="file"
        accept=".svg,image/svg+xml"
        onchange={handleFileChange}
        class="hidden"
      />
      <button
        onclick={() => fileInput?.click()}
        class="px-2.5 py-1 text-xs font-medium bg-(--color-accent) text-(--color-btn-text) hover:bg-(--color-accent-hover) transition-colors"
        title="Upload SVG file"
      >
        Upload
      </button>

      <button
        onclick={loadSample}
        class="px-2.5 py-1 text-xs font-medium border border-(--color-border) text-(--color-text) hover:bg-(--color-bg) transition-colors"
        title="Load sample SVG"
      >
        Sample
      </button>

      <div class="w-px h-5 bg-(--color-border)"></div>

      <!-- Transforms -->
      <button
        onclick={rotate90}
        disabled={!isValid || !svgCode.trim()}
        class="px-2.5 py-1 text-xs font-medium border border-(--color-border) text-(--color-text) hover:bg-(--color-bg) transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
        title="Rotate 90°"
      >
        ↻ Rotate
      </button>
      <button
        onclick={() => (flipX = !flipX)}
        disabled={!isValid || !svgCode.trim()}
        class="px-2.5 py-1 text-xs font-medium border text-(--color-text) hover:bg-(--color-bg) transition-colors disabled:opacity-40 disabled:cursor-not-allowed {flipX
          ? 'border-(--color-accent) bg-(--color-bg)'
          : 'border-(--color-border)'}"
        title="Flip horizontally (X)"
      >
        ⇆ Flip X
      </button>
      <button
        onclick={() => (flipY = !flipY)}
        disabled={!isValid || !svgCode.trim()}
        class="px-2.5 py-1 text-xs font-medium border text-(--color-text) hover:bg-(--color-bg) transition-colors disabled:opacity-40 disabled:cursor-not-allowed {flipY
          ? 'border-(--color-accent) bg-(--color-bg)'
          : 'border-(--color-border)'}"
        title="Flip vertically (Y)"
      >
        ⇅ Flip Y
      </button>
      {#if rotation !== 0 || flipX || flipY}
        <button
          onclick={resetTransforms}
          class="px-2.5 py-1 text-xs font-medium border border-(--color-border) text-(--color-text-muted) hover:text-(--color-text) hover:bg-(--color-bg) transition-colors"
          title="Reset preview transforms"
        >
          Reset view
        </button>
      {/if}

      <div class="w-px h-5 bg-(--color-border)"></div>

      <!-- Dimensions -->
      <div class="flex items-center gap-1">
        <span class="text-xs uppercase tracking-wider text-(--color-text-light) font-medium">Size</span>
        <input
          type="number"
          value={dimensionWidth}
          oninput={onDimensionWidthChange}
          placeholder={svgInfo ? String(Math.round(svgInfo.width)) : "W"}
          class="w-16 px-1.5 py-0.5 text-xs bg-(--color-bg) border border-(--color-border) text-(--color-text) focus:border-(--color-text-light) outline-none"
          min="1"
        />
        <span class="text-xs text-(--color-text-light)">×</span>
        <input
          type="number"
          value={dimensionHeight}
          oninput={onDimensionHeightChange}
          placeholder={svgInfo ? String(Math.round(svgInfo.height)) : "H"}
          class="w-16 px-1.5 py-0.5 text-xs bg-(--color-bg) border border-(--color-border) text-(--color-text) focus:border-(--color-text-light) outline-none"
          min="1"
        />
        <label class="flex items-center gap-1 ml-1 cursor-pointer" title="Lock aspect ratio">
          <input type="checkbox" bind:checked={lockAspect} class="w-3 h-3 accent-(--color-text) cursor-pointer" />
          <span class="text-xs text-(--color-text-muted)">Lock</span>
        </label>
        <button
          onclick={applyDimensions}
          disabled={!isValid || !svgCode.trim()}
          class="px-2 py-0.5 text-xs font-medium border border-(--color-border) text-(--color-text) hover:bg-(--color-bg) transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          title="Apply dimensions to SVG"
        >
          Apply
        </button>
      </div>

      <div class="w-px h-5 bg-(--color-border)"></div>

      <!-- Prettify / Optimize -->
      <button
        onclick={prettify}
        disabled={prettifying || !svgCode.trim()}
        class="px-2.5 py-1 text-xs font-medium border border-(--color-border) text-(--color-text) hover:bg-(--color-bg) transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
        title="Format SVG with indentation"
      >
        {prettifying ? "..." : "Prettify"}
      </button>
      <button
        onclick={optimize}
        disabled={optimizing || !svgCode.trim()}
        class="px-2.5 py-1 text-xs font-medium border border-(--color-border) text-(--color-text) hover:bg-(--color-bg) transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
        title="Optimize SVG with SVGO"
      >
        {optimizing ? "..." : "Optimize"}
      </button>

      <div class="flex-1"></div>

      <button
        onclick={clearAll}
        class="px-2.5 py-1 text-xs font-medium text-(--color-text-muted) hover:text-(--color-text) hover:bg-(--color-bg) transition-colors"
      >
        Clear
      </button>
    </div>
  </div>

  <!-- Error -->
  {#if error}
    <div class="mb-3 p-2 bg-(--color-error-bg) border border-(--color-error-border) text-(--color-error-text) text-xs">
      {error}
    </div>
  {/if}

  <!-- Main split -->
  <div class="flex flex-col lg:flex-row gap-3 flex-1 min-h-[500px]">
    <!-- Editor pane -->
    <div class="flex-1 flex flex-col min-w-0">
      <div class="flex items-center justify-between mb-1.5">
        <div class="flex items-center gap-2">
          <span class="text-xs uppercase tracking-wider text-(--color-text-light) font-medium">SVG Code</span>
          {#if svgCode.trim()}
            <span
              class="text-xs px-1.5 py-0.5 rounded-sm font-medium {isValid
                ? 'bg-green-500/20 text-green-600 dark:text-green-400'
                : 'bg-red-500/20 text-red-600 dark:text-red-400'}"
            >
              {isValid ? "Valid" : "Invalid"}
            </span>
          {/if}
          <span class="text-xs text-(--color-text-muted)">
            {formatSize(currentSize)}
            {#if sizeChangePct !== null}
              <span class={sizeChangePct < 0 ? "text-green-600 dark:text-green-400" : "text-(--color-error-text)"}>
                {sizeChangePct > 0 ? "+" : ""}{sizeChangePct}%
              </span>
            {/if}
          </span>
        </div>
        <div class="flex gap-3">
          <button
            onclick={() => copy(svgCode, "code")}
            class="text-xs text-(--color-text-muted) hover:text-(--color-text) transition-colors"
          >
            {copied === "code" ? "Copied!" : "Copy"}
          </button>
          <button
            onclick={downloadSvg}
            class="text-xs text-(--color-text-muted) hover:text-(--color-text) transition-colors"
          >
            Download
          </button>
        </div>
      </div>
      <div
        class="flex-1 border border-(--color-border) overflow-hidden relative {dragging ? 'border-(--color-accent)' : ''}"
        ondrop={handleDrop}
        ondragover={handleDragOver}
        ondragleave={handleDragLeave}
        role="region"
        aria-label="SVG code editor with drop zone"
      >
        <CodeMirror
          bind:value={svgCode}
          placeholder="Paste SVG code, drop an SVG file, or click Upload..."
          {extensions}
        />
        {#if dragging}
          <div class="absolute inset-0 bg-(--color-accent)/10 border-2 border-dashed border-(--color-accent) flex items-center justify-center pointer-events-none z-10">
            <span class="text-sm font-medium text-(--color-accent)">Drop SVG file</span>
          </div>
        {/if}
      </div>
    </div>

    <!-- Preview / Export pane -->
    <div class="flex-1 flex flex-col min-w-0">
      <!-- Tabs -->
      <div class="flex flex-wrap gap-x-1 mb-1.5 border-b border-(--color-border)">
        {#each [
          { id: "preview", label: "Preview" },
          { id: "colors", label: "Colors" },
          { id: "react-native", label: "React Native" },
          { id: "png", label: "PNG" },
          { id: "jpg", label: "JPG" },
          { id: "ico", label: "ICO" },
          { id: "data-uri", label: "Data URI" },
        ] as tab (tab.id)}
          <button
            onclick={() => (exportTab = tab.id as ExportTab)}
            class="px-3 py-1.5 text-xs font-medium transition-colors border-b-2 -mb-px whitespace-nowrap {exportTab === tab.id
              ? 'border-(--color-accent) text-(--color-text)'
              : 'border-transparent text-(--color-text-muted) hover:text-(--color-text)'}"
          >
            {tab.label}
          </button>
        {/each}
      </div>

      <!-- Tab content -->
      {#if exportTab === "preview"}
        <div class="flex flex-col flex-1 min-h-0">
          <!-- Preview controls -->
          <div class="flex flex-wrap items-center gap-2 mb-2 px-1">
            <div class="flex items-center gap-1.5">
              <span class="text-xs uppercase tracking-wider text-(--color-text-light) font-medium">BG</span>
              {#each [
                { id: "checkered", label: "▦" },
                { id: "white", label: "○" },
                { id: "black", label: "●" },
                { id: "custom", label: "🎨" },
              ] as bg (bg.id)}
                <button
                  onclick={() => (bgPattern = bg.id as BgPattern)}
                  class="px-2 py-0.5 text-xs border transition-colors {bgPattern === bg.id
                    ? 'border-(--color-accent) bg-(--color-bg-alt)'
                    : 'border-(--color-border)'}"
                  title={bg.id}
                >
                  {bg.label}
                </button>
              {/each}
              {#if bgPattern === "custom"}
                <input
                  type="color"
                  bind:value={customBg}
                  class="w-7 h-6 border border-(--color-border) cursor-pointer"
                />
              {/if}
            </div>
            <div class="flex-1"></div>
            <div class="flex items-center gap-2">
              <span class="text-xs text-(--color-text-muted) tabular-nums w-10 text-right">{zoom}%</span>
              <input
                type="range"
                min="10"
                max="400"
                step="10"
                bind:value={zoom}
                class="w-32 accent-(--color-text)"
              />
              <button
                onclick={() => (zoom = 100)}
                class="text-xs text-(--color-text-muted) hover:text-(--color-text) transition-colors"
                title="Reset zoom"
              >
                1:1
              </button>
            </div>
          </div>

          <!-- Preview area -->
          <div
            class="flex-1 border border-(--color-border) overflow-auto flex items-center justify-center p-4 min-h-[300px]"
            style={previewBgStyle}
          >
            {#if svgCode.trim() && isValid}
              <div
                style="transform: scale({zoom / 100}); transform-origin: center; transition: transform 0.15s ease;"
                class="flex items-center justify-center"
              >
                <div
                  style="transform: {previewTransform}; transition: transform 0.2s ease; display: inline-block;"
                >
                  <img src={previewUrl} alt="SVG preview" class="max-w-none" />
                </div>
              </div>
            {:else if !svgCode.trim()}
              <div class="text-center text-(--color-text-muted) text-sm">
                <div class="text-4xl mb-2">🖼️</div>
                <p>Paste SVG code or upload an SVG file</p>
              </div>
            {:else}
              <div class="text-center text-(--color-error-text) text-sm">
                <div class="text-4xl mb-2">⚠️</div>
                <p>Invalid SVG markup</p>
              </div>
            {/if}
          </div>

          {#if svgInfo}
            <div class="mt-1.5 text-xs text-(--color-text-muted) text-center">
              {Math.round(svgInfo.width)} × {Math.round(svgInfo.height)}
              {#if svgInfo.viewBox}<span class="ml-2">viewBox: {svgInfo.viewBox}</span>{/if}
            </div>
          {/if}
        </div>
      {:else if exportTab === "colors"}
        <div class="flex flex-col flex-1 min-h-0">
          <div class="flex items-center justify-between mb-2 px-1">
            <span class="text-xs uppercase tracking-wider text-(--color-text-light) font-medium">Detected Colors</span>
            <span class="text-xs text-(--color-text-muted)">{svgColors.length} editable</span>
          </div>

          {#if !svgCode.trim()}
            <div class="flex-1 border border-(--color-border) flex items-center justify-center p-4 text-sm text-(--color-text-muted)">
              Paste or upload an SVG to detect colors.
            </div>
          {:else if !isValid}
            <div class="flex-1 border border-(--color-border) flex items-center justify-center p-4 text-sm text-(--color-error-text)">
              Fix invalid SVG markup before editing colors.
            </div>
          {:else if svgColors.length === 0}
            <div class="flex-1 border border-(--color-border) flex items-center justify-center p-4 text-sm text-(--color-text-muted)">
              No editable fill, stroke, or gradient colors found.
            </div>
          {:else}
            <div class="flex-1 overflow-auto space-y-2 pr-1">
              {#each svgColors as color (color.key)}
                <div class="flex items-center gap-3 p-2 border border-(--color-border) bg-(--color-bg-alt)">
                  <div
                    class="w-9 h-9 border border-(--color-border) shrink-0"
                    style="background: {color.hex};"
                    title={color.label}
                  ></div>
                  <div class="min-w-0 flex-1">
                    <div class="text-sm font-mono text-(--color-text)">{color.label}</div>
                    <div class="text-xs text-(--color-text-muted) truncate">
                      {color.count} occurrence{color.count === 1 ? "" : "s"}
                      {#if color.raws.length > 1}
                        · {color.raws.join(", ")}
                      {/if}
                    </div>
                  </div>
                  <input
                    type="color"
                    value={color.hex}
                    onchange={(e) => applySvgColor(color, (e.currentTarget as HTMLInputElement).value)}
                    class="w-10 h-8 border border-(--color-border) cursor-pointer bg-(--color-bg)"
                    aria-label="Change {color.label}"
                  />
                </div>
              {/each}
            </div>
            <p class="mt-2 px-1 text-xs text-(--color-text-muted)">
              Skips non-direct colors such as none, transparent, url(...), and CSS variables.
            </p>
          {/if}
        </div>
      {:else if exportTab === "react-native"}
        <div class="flex flex-col flex-1 min-h-0">
          <div class="flex items-center justify-between mb-1.5 px-1">
            <span class="text-xs text-(--color-text-muted)">React Native (requires <code class="bg-(--color-bg-alt) px-1">react-native-svg</code>)</span>
            <button
              onclick={() => copy(reactNativeJsxCode, "rn")}
              class="text-xs text-(--color-text-muted) hover:text-(--color-text) transition-colors"
            >
              {copied === "rn" ? "Copied!" : "Copy"}
            </button>
          </div>
          <textarea
            readonly
            value={reactNativeJsxCode}
            placeholder="Valid SVG required"
            class="flex-1 p-3 border border-(--color-border) bg-(--color-bg-alt) text-(--color-text) font-mono text-xs resize-none focus:outline-none min-h-[300px]"
          ></textarea>
        </div>
      {:else if exportTab === "png"}
        <div class="flex flex-col flex-1 min-h-0">
          <div class="mb-2 px-1 space-y-2">
            <div class="flex items-center gap-2 flex-wrap">
              <span class="text-xs uppercase tracking-wider text-(--color-text-light) font-medium">Scale</span>
              {#each rasterModes as mode (mode.id)}
                <button
                  onclick={() => (rasterSizeMode = mode.id)}
                  class="px-2.5 py-1 text-xs font-medium border transition-colors {rasterSizeMode === mode.id
                    ? 'border-(--color-accent) bg-(--color-bg-alt)'
                    : 'border-(--color-border)'}"
                >
                  {mode.label}
                </button>
              {/each}
            </div>
            <div class="flex items-center gap-2 flex-wrap">
              <span class="text-xs uppercase tracking-wider text-(--color-text-light) font-medium">PNG Size</span>
              {#each exportSizes as size (size)}
                <button
                  onclick={() => setRasterPresetSize(size)}
                  class="px-2 py-0.5 text-xs font-medium border transition-colors {rasterSizeMode === `size-${size}`
                    ? 'border-(--color-accent) bg-(--color-bg-alt)'
                    : 'border-(--color-border)'}"
                >
                  {size}
                </button>
              {/each}
            </div>
            {#if rasterSizeMode === "custom"}
              <div class="flex items-center gap-2">
                <input
                  type="number"
                  bind:value={pngWidth}
                  min="1"
                  class="w-20 px-2 py-1 text-xs bg-(--color-bg) border border-(--color-border) text-(--color-text) focus:border-(--color-text-light) outline-none"
                />
                <span class="text-xs text-(--color-text-light)">×</span>
                <input
                  type="number"
                  bind:value={pngHeight}
                  min="1"
                  class="w-20 px-2 py-1 text-xs bg-(--color-bg) border border-(--color-border) text-(--color-text) focus:border-(--color-text-light) outline-none"
                />
              </div>
            {/if}
            <div class="flex items-center gap-3">
              <label class="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  bind:checked={pngTransparent}
                  class="w-4 h-4 accent-(--color-text) cursor-pointer"
                />
                <span class="text-xs text-(--color-text-muted)">Transparent background</span>
              </label>
              {#if !pngTransparent}
                <input
                  type="color"
                  bind:value={pngBgColor}
                  class="w-8 h-6 border border-(--color-border) cursor-pointer"
                />
              {/if}
            </div>
            <div class="text-xs text-(--color-text-muted)">
              Output: <span class="font-mono">{pngOutputWidth} × {pngOutputHeight}</span> px
            </div>
            <button
              onclick={downloadPng}
              disabled={!isValid || !svgCode.trim()}
              class="px-4 py-1.5 text-sm font-medium bg-(--color-accent) text-(--color-btn-text) hover:bg-(--color-accent-hover) transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Download PNG
            </button>
          </div>
          <!-- Preview -->
          <div
            class="flex-1 border border-(--color-border) overflow-auto flex items-center justify-center p-4 min-h-[200px]"
            style={pngTransparent ? checkeredBg : `background: ${pngBgColor};`}
          >
            {#if svgCode.trim() && isValid}
              <img src={previewUrl} alt="SVG preview" class="max-w-full max-h-full" />
            {/if}
          </div>
        </div>
      {:else if exportTab === "jpg"}
        <div class="flex flex-col flex-1 min-h-0">
          <div class="mb-2 px-1 space-y-2">
            <div class="flex items-center gap-2 flex-wrap">
              <span class="text-xs uppercase tracking-wider text-(--color-text-light) font-medium">Scale</span>
              {#each rasterModes as mode (mode.id)}
                <button
                  onclick={() => (rasterSizeMode = mode.id)}
                  class="px-2.5 py-1 text-xs font-medium border transition-colors {rasterSizeMode === mode.id
                    ? 'border-(--color-accent) bg-(--color-bg-alt)'
                    : 'border-(--color-border)'}"
                >
                  {mode.label}
                </button>
              {/each}
            </div>
            <div class="flex items-center gap-2 flex-wrap">
              <span class="text-xs uppercase tracking-wider text-(--color-text-light) font-medium">Size</span>
              {#each exportSizes as size (size)}
                <button
                  onclick={() => setRasterPresetSize(size)}
                  class="px-2 py-0.5 text-xs font-medium border transition-colors {rasterSizeMode === `size-${size}`
                    ? 'border-(--color-accent) bg-(--color-bg-alt)'
                    : 'border-(--color-border)'}"
                >
                  {size}
                </button>
              {/each}
            </div>
            {#if rasterSizeMode === "custom"}
              <div class="flex items-center gap-2">
                <input
                  type="number"
                  bind:value={pngWidth}
                  min="1"
                  class="w-20 px-2 py-1 text-xs bg-(--color-bg) border border-(--color-border) text-(--color-text) focus:border-(--color-text-light) outline-none"
                />
                <span class="text-xs text-(--color-text-light)">×</span>
                <input
                  type="number"
                  bind:value={pngHeight}
                  min="1"
                  class="w-20 px-2 py-1 text-xs bg-(--color-bg) border border-(--color-border) text-(--color-text) focus:border-(--color-text-light) outline-none"
                />
              </div>
            {/if}
            <div class="flex items-center gap-2">
              <span class="text-xs text-(--color-text-muted) w-16">Background</span>
              <input
                type="color"
                bind:value={jpgBgColor}
                class="w-8 h-6 border border-(--color-border) cursor-pointer"
              />
              <span class="text-xs text-(--color-text-light)">JPG has no transparency</span>
            </div>
            <div class="flex items-center gap-2">
              <span class="text-xs text-(--color-text-muted) w-16">Quality</span>
              <input
                type="range"
                min="0.1"
                max="1"
                step="0.01"
                bind:value={jpgQuality}
                class="flex-1 max-w-xs accent-(--color-text)"
              />
              <span class="text-xs text-(--color-text-muted) tabular-nums w-10">{Math.round(jpgQuality * 100)}%</span>
            </div>
            <div class="text-xs text-(--color-text-muted)">
              Output: <span class="font-mono">{pngOutputWidth} × {pngOutputHeight}</span> px
            </div>
            <button
              onclick={downloadJpg}
              disabled={!isValid || !svgCode.trim()}
              class="px-4 py-1.5 text-sm font-medium bg-(--color-accent) text-(--color-btn-text) hover:bg-(--color-accent-hover) transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Download JPG
            </button>
          </div>
          <div
            class="flex-1 border border-(--color-border) overflow-auto flex items-center justify-center p-4 min-h-[200px]"
            style="background: {jpgBgColor};"
          >
            {#if svgCode.trim() && isValid}
              <img src={previewUrl} alt="SVG preview" class="max-w-full max-h-full" />
            {/if}
          </div>
        </div>
      {:else if exportTab === "ico"}
        <div class="flex flex-col flex-1 min-h-0">
          <div class="mb-2 px-1 space-y-2">
            <div class="flex items-center gap-2 flex-wrap">
              <span class="text-xs uppercase tracking-wider text-(--color-text-light) font-medium">ICO Sizes</span>
              {#each icoSizes as size (size)}
                <button
                  onclick={() => toggleIcoSize(size)}
                  class="px-2.5 py-1 text-xs font-medium border transition-colors {selectedIcoSizes.includes(size)
                    ? 'border-(--color-accent) bg-(--color-bg-alt)'
                    : 'border-(--color-border)'}"
                >
                  {size}
                </button>
              {/each}
            </div>
            <div class="flex items-center gap-3">
              <label class="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  bind:checked={icoTransparent}
                  class="w-4 h-4 accent-(--color-text) cursor-pointer"
                />
                <span class="text-xs text-(--color-text-muted)">Transparent background</span>
              </label>
              {#if !icoTransparent}
                <input
                  type="color"
                  bind:value={icoBgColor}
                  class="w-8 h-6 border border-(--color-border) cursor-pointer"
                />
              {/if}
            </div>
            <div class="text-xs text-(--color-text-muted)">
              Includes: <span class="font-mono">{selectedIcoSizes.length ? selectedIcoSizes.join(", ") : "none"}</span> px
            </div>
            <button
              onclick={downloadIco}
              disabled={!isValid || !svgCode.trim() || selectedIcoSizes.length === 0}
              class="px-4 py-1.5 text-sm font-medium bg-(--color-accent) text-(--color-btn-text) hover:bg-(--color-accent-hover) transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Download ICO
            </button>
          </div>
          <div
            class="flex-1 border border-(--color-border) overflow-auto flex items-center justify-center p-4 min-h-[200px]"
            style={icoTransparent ? checkeredBg : `background: ${icoBgColor};`}
          >
            {#if svgCode.trim() && isValid}
              <img src={previewUrl} alt="SVG preview" class="max-w-full max-h-full" />
            {/if}
          </div>
        </div>
      {:else if exportTab === "data-uri"}
        <div class="flex flex-col flex-1 min-h-0">
          <div class="mb-2 px-1 flex items-center gap-2">
            <span class="text-xs uppercase tracking-wider text-(--color-text-light) font-medium">Format</span>
            <button
              onclick={() => (dataUriFormat = "encoded")}
              class="px-2.5 py-1 text-xs font-medium border transition-colors {dataUriFormat === 'encoded'
                ? 'border-(--color-accent) bg-(--color-bg-alt)'
                : 'border-(--color-border)'}"
            >
              URL Encoded
            </button>
            <button
              onclick={() => (dataUriFormat = "base64")}
              class="px-2.5 py-1 text-xs font-medium border transition-colors {dataUriFormat === 'base64'
                ? 'border-(--color-accent) bg-(--color-bg-alt)'
                : 'border-(--color-border)'}"
            >
              Base64
            </button>
            <div class="flex-1"></div>
            <span class="text-xs text-(--color-text-muted)">
              {formatSize(currentDataUri.length)}
            </span>
            <button
              onclick={() => copy(currentDataUri, "uri")}
              class="text-xs text-(--color-text-muted) hover:text-(--color-text) transition-colors"
            >
              {copied === "uri" ? "Copied!" : "Copy"}
            </button>
          </div>
          <textarea
            readonly
            value={currentDataUri}
            placeholder="Enter SVG to generate data URI"
            class="flex-1 p-3 border border-(--color-border) bg-(--color-bg-alt) text-(--color-text) font-mono text-xs resize-none focus:outline-none min-h-[200px] break-all"
          ></textarea>
          {#if currentDataUri}
            <div class="mt-2 text-xs text-(--color-text-muted) px-1">
              <div class="mb-1">CSS:</div>
              <code
                class="block p-2 bg-(--color-bg-alt) border border-(--color-border) break-all"
                >background-image: url("{currentDataUri.length > 100
                  ? currentDataUri.slice(0, 100) + "..."
                  : currentDataUri}");</code
              >
            </div>
          {/if}
        </div>
      {/if}
    </div>
  </div>
</div>
