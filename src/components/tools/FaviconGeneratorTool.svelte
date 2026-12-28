<script lang="ts">
  // ── Types ──────────────────────────────────────────────────────────
  interface IconEntry {
    name: string;
    displayName: string;
    nameLower: string;
    library: Library;
    svg: string;
    svgDataUrl: string;
    keywords: string[];
    source?: string;
    keepColors?: boolean;
  }

  interface StoredCustomIcon {
    name: string;
    displayName: string;
    svg: string;
    source?: string;
    keepColors?: boolean;
  }

  type Library = "lucide" | "simple-icons" | "custom";
  type Shape = "square" | "rounded" | "circle" | "squircle" | "hexagon" | "shield";
  type ColorField = "icon" | "bg";
  type ExportFormat = "png" | "ico";
  type ExportSize = 16 | 32 | 48 | 64 | 128 | 192 | 256 | 512;

  // ── State ──────────────────────────────────────────────────────────
  let activeLibrary = $state<Library>("lucide");
  let searchQuery = $state("");
  let debouncedQuery = $state("");
  let debounceTimer: ReturnType<typeof setTimeout> | undefined;
  let iconColor = $state("#ffffff");
  let bgColor = $state("#3b82f6");
  let bgTransparent = $state(false);
  let colorDraft = $state<{ field: ColorField; text: string } | null>(null);
  let iconSize = $state(65);
  let shape = $state<Shape>("rounded");
  let cornerRadius = $state(20);
  let selectedIcon = $state<IconEntry | null>(null);
  let exportSize = $state<ExportSize>(512);
  let copied = $state<string | null>(null);
  let previewCanvas: HTMLCanvasElement | undefined = $state();
  let visibleCount = $state(150);

  // Icon data loaded from packages
  let lucideIcons = $state<IconEntry[]>([]);
  let simpleIcons = $state<IconEntry[]>([]);
  let iconsLoaded = $state(false);
  let loadingLibrary = $state<string | null>(null);
  let lucideLoaded = $state(false);
  let simpleIconsLoaded = $state(false);

  // Custom SVG icons
  const CUSTOM_STORAGE_KEY = "favicon-custom-icons";
  let customIcons = $state<IconEntry[]>([]);
  let customSvgInput = $state("");
  let customNameInput = $state("");
  let customError = $state<string | null>(null);
  let customDragOver = $state(false);
  let customFileInput: HTMLInputElement | undefined = $state();
  let editingIcon = $derived(selectedIcon?.library === "custom" ? selectedIcon : null);

  // ── Debounced search ──────────────────────────────────────────────
  function handleSearchInput(e: Event) {
    const value = (e.target as HTMLInputElement).value;
    searchQuery = value;
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      debouncedQuery = value;
      visibleCount = 150;
    }, 120);
  }

  // ── Color input ───────────────────────────────────────────────────
  function parseColor(raw: string): string | null {
    let value = raw.trim().replace(/^["']|["';,\s]+$/g, "");
    if (/^([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(value)) value = `#${value}`;
    const ctx = document.createElement("canvas").getContext("2d");
    if (!value || !ctx) return null;
    // Canvas ignores invalid colors, so the result then depends on the previous value
    ctx.fillStyle = "#000000";
    ctx.fillStyle = value;
    const parsed = ctx.fillStyle;
    ctx.fillStyle = "#ffffff";
    ctx.fillStyle = value;
    return ctx.fillStyle === parsed ? parsed : null;
  }

  function setColor(field: ColorField, raw: string) {
    const color = parseColor(raw);
    if (!color) return;
    if (field === "icon") iconColor = color;
    else bgColor = color;
  }

  function handleColorInput(field: ColorField, text: string) {
    colorDraft = { field, text };
    setColor(field, text);
  }

  function handleSwatchPaste(field: ColorField, e: ClipboardEvent) {
    e.preventDefault();
    setColor(field, e.clipboardData?.getData("text") ?? "");
  }

  // ── SVG to data URL helper ────────────────────────────────────────
  function svgToDataUrl(svg: string): string {
    return "data:image/svg+xml," + encodeURIComponent(svg);
  }

  function colorizeSvg(icon: IconEntry, color: string): string {
    // Custom icons are normalized to currentColor on import
    if (icon.library === "custom") return icon.svg.replace(/currentColor/g, color);
    return icon.svg
      .replace(/currentColor/g, color)
      .replace(/stroke="[^"]*"/g, `stroke="${color}"`)
      .replace(/fill="currentColor"/g, `fill="${color}"`);
  }

  // ── Custom SVG ────────────────────────────────────────────────────
  const COLOR_PROPS = ["fill", "stroke"];
  const SHAPE_SELECTOR = "path, rect, circle, ellipse, line, polyline, polygon, text, tspan";

  function isPaintable(value: string | null): boolean {
    if (!value) return false;
    const v = value.trim().toLowerCase();
    return v !== "none" && v !== "transparent";
  }

  function recolorCss(css: string): string {
    return css.replace(/(^|[;{\s])(fill|stroke)\s*:\s*([^;}]+)/gi, (m, sep, prop, value) =>
      isPaintable(value) ? `${sep}${prop}:currentColor` : m
    );
  }

  function parseCustomSvg(raw: string): SVGSVGElement {
    // Inline SVG copied from HTML often lacks the namespaces XML parsing needs
    const markup = raw.trim().replace(/<svg\b[^>]*>/i, (tag) => {
      let attrs = "";
      if (!/\sxmlns\s*=/.test(tag)) attrs += ' xmlns="http://www.w3.org/2000/svg"';
      if (!/\sxmlns:xlink\s*=/.test(tag)) attrs += ' xmlns:xlink="http://www.w3.org/1999/xlink"';
      return tag.replace(/^<svg/i, (open) => open + attrs);
    });
    const doc = new DOMParser().parseFromString(markup, "image/svg+xml");
    if (doc.querySelector("parsererror") || !(doc.documentElement instanceof SVGSVGElement)) {
      throw new Error("Invalid SVG markup");
    }
    const root = doc.documentElement;

    // Strip scripts, external content and event handlers
    root.querySelectorAll("script, foreignObject").forEach((el) => el.remove());
    for (const el of [root, ...Array.from(root.querySelectorAll("*"))]) {
      for (const attr of Array.from(el.attributes)) {
        const name = attr.name.toLowerCase();
        const isHref = name === "href" || name === "xlink:href";
        if (name.startsWith("on") || (isHref && !/^(#|data:image\/)/i.test(attr.value.trim()))) {
          el.removeAttribute(attr.name);
        }
      }
    }
    return root;
  }

  // Resolves real paints (attributes, classes, inheritance) in an isolated shadow root
  function hasMultipleColors(root: SVGSVGElement): boolean {
    if (root.querySelector("image")) return true;
    const host = document.createElement("div");
    host.style.cssText = "position:absolute;visibility:hidden;width:0;height:0;overflow:hidden;color:#000;fill:#000;stroke:none";
    const svg = document.importNode(root, true);
    host.attachShadow({ mode: "open" }).appendChild(svg);
    document.body.appendChild(host);
    try {
      const colors = new Set<string>();
      for (const el of Array.from(svg.querySelectorAll(SHAPE_SELECTOR))) {
        if (el.closest("mask, clipPath, pattern, marker")) continue;
        const style = getComputedStyle(el);
        const paints = el.localName === "line" ? [style.stroke] : [style.fill, style.stroke];
        for (const paint of paints) {
          if (!isPaintable(paint) || paint === "rgba(0, 0, 0, 0)") continue;
          if (paint.startsWith("url(")) return true;
          colors.add(paint);
        }
      }
      return colors.size > 1;
    } finally {
      host.remove();
    }
  }

  function normalizeCustomSvg(root: SVGSVGElement, keepColors: boolean): string {
    if (!keepColors) {
      for (const el of [root, ...Array.from(root.querySelectorAll("*"))]) {
        // Mask colors control visibility, not appearance
        if (el.closest("mask")) {
          if (el.localName === "mask" && !el.hasAttribute("fill")) el.setAttribute("fill", "#000");
          continue;
        }
        for (const prop of COLOR_PROPS) {
          if (isPaintable(el.getAttribute(prop))) el.setAttribute(prop, "currentColor");
        }
        const style = el.getAttribute("style");
        if (style) el.setAttribute("style", recolorCss(style));
        if (el.localName === "style") el.textContent = recolorCss(el.textContent ?? "");
      }
      if (!root.hasAttribute("fill")) root.setAttribute("fill", "currentColor");
    }

    // Ensure a viewBox so the icon scales correctly
    if (!root.getAttribute("viewBox")) {
      const width = root.getAttribute("width") || "";
      const height = root.getAttribute("height") || "";
      const w = parseFloat(width);
      const h = parseFloat(height);
      if (!w || !h || width.includes("%") || height.includes("%")) {
        throw new Error("SVG needs a viewBox or width/height");
      }
      root.setAttribute("viewBox", `0 0 ${w} ${h}`);
    }
    for (const attr of ["x", "y", "preserveAspectRatio"]) root.removeAttribute(attr);
    for (const prop of ["width", "height", "max-width", "max-height"]) root.style.removeProperty(prop);
    root.setAttribute("width", "24");
    root.setAttribute("height", "24");

    return new XMLSerializer().serializeToString(root);
  }

  function createCustomEntry(stored: StoredCustomIcon): IconEntry {
    return {
      name: stored.name,
      displayName: stored.displayName,
      nameLower: stored.displayName.toLowerCase(),
      library: "custom",
      svg: stored.svg,
      svgDataUrl: svgToDataUrl(stored.svg),
      keywords: [],
      source: stored.source ?? stored.svg,
      keepColors: stored.keepColors ?? !stored.svg.includes("currentColor"),
    };
  }

  function saveCustomIcons() {
    const stored: StoredCustomIcon[] = customIcons.map((i) => ({
      name: i.name,
      displayName: i.displayName,
      svg: i.svg,
      source: i.source,
      keepColors: i.keepColors,
    }));
    try {
      localStorage.setItem(CUSTOM_STORAGE_KEY, JSON.stringify(stored));
    } catch (e) {
      console.error("Failed to save custom icons:", e);
    }
  }

  function loadCustomIcons() {
    try {
      const raw = localStorage.getItem(CUSTOM_STORAGE_KEY);
      if (!raw) return;
      const stored = JSON.parse(raw) as StoredCustomIcon[];
      customIcons = stored.filter((s) => s?.name && s?.svg).map(createCustomEntry);
    } catch (e) {
      console.error("Failed to load custom icons:", e);
    }
  }

  function selectIcon(icon: IconEntry | null) {
    if (icon?.library === "custom") {
      customSvgInput = icon.source ?? icon.svg;
      customNameInput = icon.displayName;
      customError = null;
    } else if (editingIcon) {
      customSvgInput = "";
      customNameInput = "";
    }
    selectedIcon = icon;
  }

  function buildCustomIcon(raw: string, displayName: string, name: string, keepColors?: boolean): IconEntry | null {
    try {
      const root = parseCustomSvg(raw);
      const keep = keepColors ?? hasMultipleColors(root);
      const svg = normalizeCustomSvg(root, keep);
      return createCustomEntry({
        name,
        displayName: displayName.trim() || "Custom Icon",
        svg,
        source: raw,
        keepColors: keep,
      });
    } catch (e) {
      customError = e instanceof Error ? e.message : "Invalid SVG";
      return null;
    }
  }

  function addCustomIcon(raw: string, displayName: string) {
    const name = `custom-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const entry = buildCustomIcon(raw, displayName, name);
    if (!entry) return;
    customIcons = [entry, ...customIcons];
    selectIcon(entry);
    saveCustomIcons();
  }

  function updateCustomIcon(keepColors?: boolean) {
    if (!editingIcon) return;
    const { name } = editingIcon;
    const entry = buildCustomIcon(customSvgInput, customNameInput, name, keepColors);
    if (!entry) return;
    customIcons = customIcons.map((i) => (i.name === name ? entry : i));
    selectIcon(entry);
    saveCustomIcons();
  }

  async function handleCustomFiles(files: FileList | null) {
    if (!files) return;
    for (const file of Array.from(files)) {
      if (!file.name.toLowerCase().endsWith(".svg") && file.type !== "image/svg+xml") {
        customError = `${file.name} is not an SVG file`;
        continue;
      }
      addCustomIcon(await file.text(), file.name.replace(/\.svg$/i, ""));
    }
    if (customFileInput) customFileInput.value = "";
  }

  function handleCustomDrop(e: DragEvent) {
    e.preventDefault();
    customDragOver = false;
    handleCustomFiles(e.dataTransfer?.files ?? null);
  }

  function removeCustomIcon(icon: IconEntry) {
    customIcons = customIcons.filter((i) => i.name !== icon.name);
    if (selectedIcon?.name === icon.name && selectedIcon.library === "custom") {
      selectIcon(customIcons[0] ?? lucideIcons.find((i) => i.name === "heart") ?? null);
    }
    saveCustomIcons();
  }

  // ── Shapes config ─────────────────────────────────────────────────
  const shapes: { id: Shape; label: string; icon: string }[] = [
    { id: "square", label: "Square", icon: "■" },
    { id: "rounded", label: "Rounded", icon: "▢" },
    { id: "circle", label: "Circle", icon: "●" },
    { id: "squircle", label: "Squircle", icon: "◼" },
    { id: "hexagon", label: "Hexagon", icon: "⬡" },
    { id: "shield", label: "Shield", icon: "🛡" },
  ];

  const exportSizes: ExportSize[] = [16, 32, 48, 64, 128, 192, 256, 512];

  // ── Icon Loading ──────────────────────────────────────────────────

  async function loadLucideIcons() {
    if (lucideLoaded) return;
    loadingLibrary = "lucide";
    try {
      const [tagsModule, iconNodesModule] = await Promise.all([
        import("lucide-static/tags.json"),
        import("lucide-static/icon-nodes.json"),
      ]);
      const tags: Record<string, string[]> = tagsModule.default;
      const iconNodes = iconNodesModule.default as Record<string, [string, Record<string, string>][]>;

      const entries: IconEntry[] = [];
      for (const [name, nodes] of Object.entries(iconNodes)) {
        const innerSvg = nodes
          .map(([tag, attrs]) => {
            const attrStr = Object.entries(attrs)
              .map(([k, v]) => `${k}="${v}"`)
              .join(" ");
            return `<${tag} ${attrStr}/>`;
          })
          .join("");

        const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${innerSvg}</svg>`;

        const displayName = name
          .split("-")
          .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
          .join(" ");

        entries.push({
          name,
          displayName,
          nameLower: name,
          library: "lucide",
          svg,
          svgDataUrl: svgToDataUrl(svg),
          keywords: tags[name] || [],
        });
      }

      lucideIcons = entries;
      lucideLoaded = true;

      // Auto-select first icon if none selected
      if (!selectedIcon && entries.length > 0) {
        const heart = entries.find((i) => i.name === "heart");
        selectedIcon = heart || entries[0];
      }
    } catch (e) {
      console.error("Failed to load Lucide icons:", e);
    }
    loadingLibrary = null;
  }

  async function loadSimpleIcons() {
    if (simpleIconsLoaded) return;
    loadingLibrary = "simple-icons";
    try {
      const module = await import("simple-icons");
      const entries: IconEntry[] = [];

      for (const [key, icon] of Object.entries(module)) {
        if (key === "default" || typeof icon !== "object" || !icon) continue;
        const si = icon as { title: string; slug: string; path: string; hex: string };
        if (!si.path || !si.title) continue;

        const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24"><path d="${si.path}" fill="currentColor"/></svg>`;

        entries.push({
          name: si.slug,
          displayName: si.title,
          nameLower: si.slug,
          library: "simple-icons",
          svg,
          svgDataUrl: svgToDataUrl(svg),
          keywords: [si.title.toLowerCase()],
        });
      }

      simpleIcons = entries;
      simpleIconsLoaded = true;
    } catch (e) {
      console.error("Failed to load Simple Icons:", e);
    }
    loadingLibrary = null;
  }

  // Load initial library
  $effect(() => {
    loadLucideIcons();
    loadCustomIcons();
  });

  // Load library when tab switches
  $effect(() => {
    if (activeLibrary === "simple-icons" && !simpleIconsLoaded) {
      loadSimpleIcons();
    }
  });

  // ── Derived ───────────────────────────────────────────────────────

  let currentIcons = $derived(
    activeLibrary === "lucide" ? lucideIcons : activeLibrary === "simple-icons" ? simpleIcons : customIcons
  );

  let filteredIcons = $derived.by(() => {
    const query = debouncedQuery.toLowerCase().trim();
    if (!query) return currentIcons;
    return currentIcons.filter(
      (icon) =>
        icon.nameLower.includes(query) ||
        icon.keywords.some((k) => k.includes(query))
    );
  });

  let showCornerRadius = $derived(shape === "rounded");

  // ── Canvas Drawing ────────────────────────────────────────────────

  function applyShapeMask(
    ctx: CanvasRenderingContext2D,
    size: number,
    currentShape: Shape,
    radius: number
  ) {
    const s = size;
    ctx.beginPath();

    switch (currentShape) {
      case "square":
        ctx.rect(0, 0, s, s);
        break;

      case "rounded": {
        const r = (radius / 100) * (s / 2);
        ctx.moveTo(r, 0);
        ctx.lineTo(s - r, 0);
        ctx.quadraticCurveTo(s, 0, s, r);
        ctx.lineTo(s, s - r);
        ctx.quadraticCurveTo(s, s, s - r, s);
        ctx.lineTo(r, s);
        ctx.quadraticCurveTo(0, s, 0, s - r);
        ctx.lineTo(0, r);
        ctx.quadraticCurveTo(0, 0, r, 0);
        break;
      }

      case "circle":
        ctx.arc(s / 2, s / 2, s / 2, 0, Math.PI * 2);
        break;

      case "squircle": {
        // iOS-style superellipse
        const n = 5;
        const half = s / 2;
        const steps = 200;
        for (let i = 0; i <= steps; i++) {
          const t = (i / steps) * Math.PI * 2;
          const cosT = Math.cos(t);
          const sinT = Math.sin(t);
          const x = half + half * Math.sign(cosT) * Math.pow(Math.abs(cosT), 2 / n);
          const y = half + half * Math.sign(sinT) * Math.pow(Math.abs(sinT), 2 / n);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        break;
      }

      case "hexagon": {
        const cx = s / 2;
        const cy = s / 2;
        const r2 = s / 2;
        for (let i = 0; i < 6; i++) {
          const angle = (Math.PI / 3) * i - Math.PI / 6;
          const x = cx + r2 * Math.cos(angle);
          const y = cy + r2 * Math.sin(angle);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        break;
      }

      case "shield": {
        const w = s;
        const h = s;
        ctx.moveTo(w * 0.5, 0);
        ctx.bezierCurveTo(w * 0.75, 0, w, h * 0.05, w, h * 0.15);
        ctx.lineTo(w, h * 0.45);
        ctx.bezierCurveTo(w, h * 0.75, w * 0.75, h * 0.95, w * 0.5, h);
        ctx.bezierCurveTo(w * 0.25, h * 0.95, 0, h * 0.75, 0, h * 0.45);
        ctx.lineTo(0, h * 0.15);
        ctx.bezierCurveTo(0, h * 0.05, w * 0.25, 0, w * 0.5, 0);
        break;
      }
    }

    ctx.closePath();
  }

  // Reactive canvas rendering
  $effect(() => {
    if (!previewCanvas || !selectedIcon) return;
    // Track all dependencies
    const _ = [iconColor, bgColor, bgTransparent, iconSize, shape, cornerRadius, selectedIcon];
    const target = previewCanvas;
    let stale = false;
    renderForExport(512).then((rendered) => {
      const ctx = target.getContext("2d");
      if (stale || !ctx) return;
      ctx.clearRect(0, 0, target.width, target.height);
      ctx.drawImage(rendered, 0, 0);
    });
    return () => {
      stale = true;
    };
  });

  // Update favicon in browser
  $effect(() => {
    if (!selectedIcon) return;
    const _ = [iconColor, bgColor, bgTransparent, iconSize, shape, cornerRadius];

    const canvas = document.createElement("canvas");
    renderFaviconAsync(canvas);
  });

  async function renderFaviconAsync(canvas: HTMLCanvasElement) {
    if (!selectedIcon) return;
    canvas.width = 32;
    canvas.height = 32;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.clearRect(0, 0, 32, 32);

    ctx.save();
    applyShapeMask(ctx, 32, shape, cornerRadius);
    if (!bgTransparent) {
      ctx.fillStyle = bgColor;
      ctx.fill();
    }
    ctx.clip();

    const svgWithColor = colorizeSvg(selectedIcon, iconColor);

    const img = new Image();
    const blob = new Blob([svgWithColor], { type: "image/svg+xml" });
    const url = URL.createObjectURL(blob);

    await new Promise<void>((resolve) => {
      img.onload = () => {
        const iconPixelSize = (iconSize / 100) * 32;
        const offset = (32 - iconPixelSize) / 2;
        ctx.drawImage(img, offset, offset, iconPixelSize, iconPixelSize);
        URL.revokeObjectURL(url);
        resolve();
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        resolve();
      };
      img.src = url;
    });

    ctx.restore();

    // Update favicon link
    const dataUrl = canvas.toDataURL("image/png");
    let link = document.querySelector('link[rel="icon"][data-favicon-gen]') as HTMLLinkElement | null;
    if (!link) {
      link = document.createElement("link");
      link.rel = "icon";
      link.setAttribute("data-favicon-gen", "true");
      document.head.appendChild(link);
    }
    link.href = dataUrl;
  }

  // ── Export Functions ──────────────────────────────────────────────

  async function renderForExport(size: number): Promise<HTMLCanvasElement> {
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d")!;

    ctx.clearRect(0, 0, size, size);

    ctx.save();
    applyShapeMask(ctx, size, shape, cornerRadius);
    if (!bgTransparent) {
      ctx.fillStyle = bgColor;
      ctx.fill();
    }
    ctx.clip();

    if (selectedIcon) {
      const svgWithColor = colorizeSvg(selectedIcon, iconColor);

      const img = new Image();
      const blob = new Blob([svgWithColor], { type: "image/svg+xml" });
      const url = URL.createObjectURL(blob);

      await new Promise<void>((resolve) => {
        img.onload = () => {
          const iconPixelSize = (iconSize / 100) * size;
          const offset = (size - iconPixelSize) / 2;
          ctx.drawImage(img, offset, offset, iconPixelSize, iconPixelSize);
          URL.revokeObjectURL(url);
          resolve();
        };
        img.onerror = () => {
          URL.revokeObjectURL(url);
          resolve();
        };
        img.src = url;
      });
    }

    ctx.restore();
    return canvas;
  }

  async function downloadPng() {
    if (!selectedIcon) return;
    const canvas = await renderForExport(exportSize);
    const dataUrl = canvas.toDataURL("image/png");
    const link = document.createElement("a");
    link.href = dataUrl;
    link.download = `favicon-${exportSize}x${exportSize}.png`;
    link.click();
  }

  async function downloadIco() {
    if (!selectedIcon) return;
    // Generate ICO with 16, 32, 48 sizes
    const sizes = [16, 32, 48];
    const pngDataArrays: Uint8Array[] = [];

    for (const s of sizes) {
      const canvas = await renderForExport(s);
      const blob = await new Promise<Blob>((resolve) =>
        canvas.toBlob((b) => resolve(b!), "image/png")
      );
      const arrayBuf = await blob.arrayBuffer();
      pngDataArrays.push(new Uint8Array(arrayBuf));
    }

    // Build ICO file (PNG-encoded variant)
    const numImages = sizes.length;
    const headerSize = 6;
    const dirEntrySize = 16;
    const dirSize = dirEntrySize * numImages;
    let dataOffset = headerSize + dirSize;

    const totalSize =
      headerSize +
      dirSize +
      pngDataArrays.reduce((sum, d) => sum + d.length, 0);
    const ico = new ArrayBuffer(totalSize);
    const view = new DataView(ico);

    // ICO Header
    view.setUint16(0, 0, true); // reserved
    view.setUint16(2, 1, true); // type: 1 = ICO
    view.setUint16(4, numImages, true); // count

    // Directory entries
    for (let i = 0; i < numImages; i++) {
      const offset2 = headerSize + i * dirEntrySize;
      const s = sizes[i];
      view.setUint8(offset2, s === 256 ? 0 : s); // width
      view.setUint8(offset2 + 1, s === 256 ? 0 : s); // height
      view.setUint8(offset2 + 2, 0); // color palette
      view.setUint8(offset2 + 3, 0); // reserved
      view.setUint16(offset2 + 4, 1, true); // color planes
      view.setUint16(offset2 + 6, 32, true); // bits per pixel
      view.setUint32(offset2 + 8, pngDataArrays[i].length, true); // size
      view.setUint32(offset2 + 12, dataOffset, true); // offset
      dataOffset += pngDataArrays[i].length;
    }

    // Image data
    let currentOffset = headerSize + dirSize;
    for (const data of pngDataArrays) {
      new Uint8Array(ico).set(data, currentOffset);
      currentOffset += data.length;
    }

    const blob = new Blob([ico], { type: "image/x-icon" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "favicon.ico";
    link.click();
    URL.revokeObjectURL(url);
  }

  async function downloadAll() {
    if (!selectedIcon) return;
    // Dynamic import JSZip-like minimal zip builder, or use manual approach
    // For simplicity, use a simple zip implementation
    const files: { name: string; data: Blob }[] = [];

    // Generate PNGs at multiple sizes
    for (const s of [16, 32, 48, 64, 128, 192, 256, 512] as ExportSize[]) {
      const canvas = await renderForExport(s);
      const blob = await new Promise<Blob>((resolve) =>
        canvas.toBlob((b) => resolve(b!), "image/png")
      );
      files.push({ name: `favicon-${s}x${s}.png`, data: blob });
    }

    // Generate ICO
    const icoSizes = [16, 32, 48];
    const pngDataArrays: Uint8Array[] = [];
    for (const s of icoSizes) {
      const canvas = await renderForExport(s);
      const blob = await new Promise<Blob>((resolve) =>
        canvas.toBlob((b) => resolve(b!), "image/png")
      );
      pngDataArrays.push(new Uint8Array(await blob.arrayBuffer()));
    }

    const numImages = icoSizes.length;
    const headerSize = 6;
    const dirEntrySize = 16;
    let dataOffset = headerSize + dirEntrySize * numImages;
    const totalSize = dataOffset + pngDataArrays.reduce((sum, d) => sum + d.length, 0);
    const ico = new ArrayBuffer(totalSize);
    const view = new DataView(ico);
    view.setUint16(0, 0, true);
    view.setUint16(2, 1, true);
    view.setUint16(4, numImages, true);
    for (let i = 0; i < numImages; i++) {
      const off = headerSize + i * dirEntrySize;
      const s = icoSizes[i];
      view.setUint8(off, s === 256 ? 0 : s);
      view.setUint8(off + 1, s === 256 ? 0 : s);
      view.setUint8(off + 2, 0);
      view.setUint8(off + 3, 0);
      view.setUint16(off + 4, 1, true);
      view.setUint16(off + 6, 32, true);
      view.setUint32(off + 8, pngDataArrays[i].length, true);
      view.setUint32(off + 12, dataOffset, true);
      dataOffset += pngDataArrays[i].length;
    }
    let currentOffset = headerSize + dirEntrySize * numImages;
    for (const data of pngDataArrays) {
      new Uint8Array(ico).set(data, currentOffset);
      currentOffset += data.length;
    }
    files.push({ name: "favicon.ico", data: new Blob([ico], { type: "image/x-icon" }) });

    // Generate SVG
    const svgMarkup = generateSvgMarkup();
    files.push({ name: "favicon.svg", data: new Blob([svgMarkup], { type: "image/svg+xml" }) });

    // Generate HTML snippet
    const html = `<!-- Favicon Setup -->
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="icon" href="/favicon.ico" sizes="48x48">
<link rel="apple-touch-icon" href="/favicon-192x192.png">
<link rel="manifest" href="/manifest.webmanifest">

<!-- manifest.webmanifest -->
<!--
{
  "icons": [
    { "src": "/favicon-192x192.png", "type": "image/png", "sizes": "192x192" },
    { "src": "/favicon-512x512.png", "type": "image/png", "sizes": "512x512" }
  ]
}
-->`;
    files.push({ name: "usage.html", data: new Blob([html], { type: "text/html" }) });

    // Build ZIP file manually (minimal implementation)
    const zipBlob = await buildZip(files);
    const url = URL.createObjectURL(zipBlob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "favicon-package.zip";
    link.click();
    URL.revokeObjectURL(url);
  }

  async function buildZip(files: { name: string; data: Blob }[]): Promise<Blob> {
    const parts: Uint8Array[] = [];
    const centralDir: Uint8Array[] = [];
    let offset = 0;

    for (const file of files) {
      const nameBytes = new TextEncoder().encode(file.name);
      const fileData = new Uint8Array(await file.data.arrayBuffer());

      // Local file header
      const header = new ArrayBuffer(30 + nameBytes.length);
      const hv = new DataView(header);
      hv.setUint32(0, 0x04034b50, true); // signature
      hv.setUint16(4, 20, true); // version needed
      hv.setUint16(6, 0, true); // flags
      hv.setUint16(8, 0, true); // compression: stored
      hv.setUint16(10, 0, true); // mod time
      hv.setUint16(12, 0, true); // mod date
      hv.setUint32(14, crc32(fileData), true); // crc32
      hv.setUint32(18, fileData.length, true); // compressed size
      hv.setUint32(22, fileData.length, true); // uncompressed size
      hv.setUint16(26, nameBytes.length, true); // name length
      hv.setUint16(28, 0, true); // extra field length
      new Uint8Array(header).set(nameBytes, 30);

      // Central directory entry
      const cdEntry = new ArrayBuffer(46 + nameBytes.length);
      const cv = new DataView(cdEntry);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0, true);
      cv.setUint16(10, 0, true);
      cv.setUint16(12, 0, true);
      cv.setUint16(14, 0, true);
      cv.setUint32(16, crc32(fileData), true);
      cv.setUint32(20, fileData.length, true);
      cv.setUint32(24, fileData.length, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint16(30, 0, true);
      cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true);
      cv.setUint16(36, 0, true);
      cv.setUint32(38, 0, true);
      cv.setUint32(42, offset, true);
      new Uint8Array(cdEntry).set(nameBytes, 46);

      parts.push(new Uint8Array(header));
      parts.push(fileData);
      centralDir.push(new Uint8Array(cdEntry));

      offset += header.byteLength + fileData.length;
    }

    const cdOffset = offset;
    let cdSize = 0;
    for (const cd of centralDir) {
      parts.push(cd);
      cdSize += cd.length;
    }

    // End of central directory
    const eocd = new ArrayBuffer(22);
    const ev = new DataView(eocd);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(4, 0, true);
    ev.setUint16(6, 0, true);
    ev.setUint16(8, files.length, true);
    ev.setUint16(10, files.length, true);
    ev.setUint32(12, cdSize, true);
    ev.setUint32(16, cdOffset, true);
    ev.setUint16(20, 0, true);
    parts.push(new Uint8Array(eocd));

    return new Blob(parts as BlobPart[], { type: "application/zip" });
  }

  function crc32(data: Uint8Array): number {
    let crc = 0xffffffff;
    for (let i = 0; i < data.length; i++) {
      crc ^= data[i];
      for (let j = 0; j < 8; j++) {
        crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
      }
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  function generateSvgMarkup(): string {
    if (!selectedIcon) return "";

    // Apply colors to the icon's own SVG
    const iconSvg = colorizeSvg(selectedIcon, iconColor);

    // Remove xmlns and existing width/height from nested icon SVG, then set position and size
    const iconPixelSize = (iconSize / 100) * 24;
    const offset = (24 - iconPixelSize) / 2;
    const nestedSvg = iconSvg.replace(/<svg\b[^>]*>/, (openTag) =>
      openTag
        .replace(/\s+xmlns="[^"]*"/, "")
        .replace(/\s+width="[^"]*"/, "")
        .replace(/\s+height="[^"]*"/, "")
        .replace(/<svg/, `<svg x="${offset}" y="${offset}" width="${iconPixelSize}" height="${iconPixelSize}"`)
    );

    // Build background shape in viewBox 0 0 24 24
    let bg = "";
    if (!bgTransparent) {
      switch (shape) {
        case "square":
          bg = `<rect width="24" height="24" fill="${bgColor}"/>`;
          break;
        case "rounded": {
          const r = (cornerRadius / 100) * 12;
          bg = `<rect width="24" height="24" rx="${r}" ry="${r}" fill="${bgColor}"/>`;
          break;
        }
        case "circle":
          bg = `<circle cx="12" cy="12" r="12" fill="${bgColor}"/>`;
          break;
        case "squircle": {
          const n = 5;
          let d = "";
          for (let i = 0; i <= 200; i++) {
            const t = (i / 200) * Math.PI * 2;
            const x = 12 + 12 * Math.sign(Math.cos(t)) * Math.pow(Math.abs(Math.cos(t)), 2 / n);
            const y = 12 + 12 * Math.sign(Math.sin(t)) * Math.pow(Math.abs(Math.sin(t)), 2 / n);
            d += (i === 0 ? "M" : "L") + `${x.toFixed(2)},${y.toFixed(2)}`;
          }
          bg = `<path d="${d}Z" fill="${bgColor}"/>`;
          break;
        }
        case "hexagon": {
          let points = "";
          for (let i = 0; i < 6; i++) {
            const angle = (Math.PI / 3) * i - Math.PI / 6;
            points += `${(12 + 12 * Math.cos(angle)).toFixed(2)},${(12 + 12 * Math.sin(angle)).toFixed(2)} `;
          }
          bg = `<polygon points="${points.trim()}" fill="${bgColor}"/>`;
          break;
        }
        case "shield":
          bg = `<path d="M12,0 C18,0 24,1.2 24,3.6 L24,10.8 C24,18 18,22.8 12,24 C6,22.8 0,18 0,10.8 L0,3.6 C0,1.2 6,0 12,0Z" fill="${bgColor}"/>`;
          break;
      }
    }

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">\n  ${bg}\n  ${nestedSvg}\n</svg>`;
  }

  function downloadSvg() {
    if (!selectedIcon) return;
    const svgMarkup = generateSvgMarkup();
    const blob = new Blob([svgMarkup], { type: "image/svg+xml" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "favicon.svg";
    link.click();
    URL.revokeObjectURL(url);
  }

  function copySvg() {
    if (!selectedIcon) return;
    const svgMarkup = generateSvgMarkup();
    navigator.clipboard.writeText(svgMarkup);
    copied = "svg";
    setTimeout(() => {
      copied = null;
    }, 2000);
  }

  function copyDataUri() {
    if (!selectedIcon) return;
    const svgMarkup = generateSvgMarkup();
    const dataUri = "data:image/svg+xml," + encodeURIComponent(svgMarkup);
    navigator.clipboard.writeText(dataUri);
    copied = "datauri";
    setTimeout(() => {
      copied = null;
    }, 2000);
  }

  function copyHtmlSnippet() {
    const html = `<link rel="icon" href="/favicon.ico" sizes="48x48">
<link rel="apple-touch-icon" href="/favicon-192x192.png">`;
    navigator.clipboard.writeText(html);
    copied = "html";
    setTimeout(() => {
      copied = null;
    }, 2000);
  }

  // Cleanup favicon on unmount
  $effect(() => {
    return () => {
      const link = document.querySelector('link[rel="icon"][data-favicon-gen]');
      if (link) link.remove();
    };
  });
</script>

<div class="h-full flex flex-col">
  <div class="flex flex-col lg:flex-row gap-6 flex-1 min-h-0">
    <!-- Left Panel: Controls -->
    <div class="lg:w-80 flex flex-col gap-4 shrink-0">
      <!-- Canvas Preview -->
      <div class="flex flex-col items-center gap-2">
        <div
          class="w-40 h-40 border border-(--color-border) relative overflow-hidden"
          style="background: repeating-conic-gradient(#80808020 0% 25%, transparent 0% 50%) 50% / 16px 16px"
        >
          <canvas
            bind:this={previewCanvas}
            width="512"
            height="512"
            class="w-full h-full"
          ></canvas>
        </div>
        {#if selectedIcon}
          <span class="text-xs text-(--color-text-muted) font-mono">
            {selectedIcon.displayName}
            <span class="opacity-60">({selectedIcon.library})</span>
          </span>
        {:else}
          <span class="text-xs text-(--color-text-muted)">Select an icon</span>
        {/if}
      </div>

      <!-- Colors -->
      <div class="p-4 border border-(--color-border) bg-(--color-bg-alt)">
        <span class="text-xs uppercase tracking-wider text-(--color-text-light) font-medium mb-3 block">
          Colors
        </span>
        <div class="flex flex-col gap-3">
          <div>
            <label class="text-xs text-(--color-text-muted) mb-1 block">Icon Color</label>
            <div class="flex items-center gap-2">
              <div
                class="w-8 h-8 border border-(--color-border) relative cursor-pointer shrink-0"
                style="background-color: {iconColor}"
              >
                <input
                  type="color"
                  bind:value={iconColor}
                  onpaste={(e) => handleSwatchPaste("icon", e)}
                  class="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                />
              </div>
              <input
                type="text"
                value={colorDraft?.field === "icon" ? colorDraft.text : iconColor}
                oninput={(e) => handleColorInput("icon", e.currentTarget.value)}
                onblur={() => colorDraft = null}
                spellcheck="false"
                class="w-full px-2 py-1 border border-(--color-border) bg-(--color-bg) text-(--color-text) font-mono text-xs focus:outline-none focus:border-(--color-accent)"
              />
            </div>
            {#if editingIcon?.keepColors}
              <p class="mt-2 text-xs text-(--color-text-muted)">
                This SVG keeps its original colors.
                <button onclick={() => updateCustomIcon(false)} class="text-(--color-accent) hover:underline">
                  Use Icon Color
                </button>
              </p>
            {/if}
          </div>

          <div>
            <label class="text-xs text-(--color-text-muted) mb-1 block">Background Color</label>
            <div class="flex items-center gap-2">
              <div
                class="w-8 h-8 border border-(--color-border) relative cursor-pointer shrink-0"
                style="background-color: {bgTransparent ? 'transparent' : bgColor}; {bgTransparent ? 'background-image: repeating-conic-gradient(#80808040 0% 25%, transparent 0% 50%); background-size: 8px 8px;' : ''}"
              >
                {#if !bgTransparent}
                  <input
                    type="color"
                    bind:value={bgColor}
                    onpaste={(e) => handleSwatchPaste("bg", e)}
                    class="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                  />
                {/if}
              </div>
              <input
                type="text"
                value={colorDraft?.field === "bg" ? colorDraft.text : bgColor}
                oninput={(e) => handleColorInput("bg", e.currentTarget.value)}
                onblur={() => colorDraft = null}
                spellcheck="false"
                disabled={bgTransparent}
                class="w-full px-2 py-1 border border-(--color-border) bg-(--color-bg) text-(--color-text) font-mono text-xs focus:outline-none focus:border-(--color-accent) disabled:opacity-50"
              />
            </div>
            <label class="flex items-center gap-2 mt-2 cursor-pointer">
              <input
                type="checkbox"
                bind:checked={bgTransparent}
                class="accent-(--color-accent)"
              />
              <span class="text-xs text-(--color-text-muted)">Transparent</span>
            </label>
          </div>
        </div>
      </div>

      <!-- Shape -->
      <div class="p-4 border border-(--color-border) bg-(--color-bg-alt)">
        <span class="text-xs uppercase tracking-wider text-(--color-text-light) font-medium mb-3 block">
          Shape
        </span>
        <div class="grid grid-cols-3 gap-2">
          {#each shapes as s}
            <button
              onclick={() => shape = s.id}
              class="flex flex-col items-center gap-1 px-2 py-2 text-sm transition-colors {shape === s.id
                ? 'bg-(--color-accent) text-(--color-btn-text)'
                : 'border border-(--color-border) text-(--color-text) hover:bg-(--color-bg)'}"
              title={s.label}
            >
              <span class="text-base">{s.icon}</span>
              <span class="text-[10px]">{s.label}</span>
            </button>
          {/each}
        </div>

        {#if showCornerRadius}
          <div class="mt-3">
            <label class="text-xs text-(--color-text-muted) mb-1 block">
              Corner Radius: {cornerRadius}%
            </label>
            <input
              type="range"
              min="0"
              max="50"
              bind:value={cornerRadius}
              class="w-full accent-(--color-accent)"
            />
          </div>
        {/if}
      </div>

      <!-- Icon Size -->
      <div class="p-4 border border-(--color-border) bg-(--color-bg-alt)">
        <span class="text-xs uppercase tracking-wider text-(--color-text-light) font-medium mb-3 block">
          Icon Size
        </span>
        <label class="text-xs text-(--color-text-muted) mb-1 block">
          Size: {iconSize}%
        </label>
        <input
          type="range"
          min="10"
          max="100"
          bind:value={iconSize}
          class="w-full accent-(--color-accent)"
        />
      </div>

      <!-- Export -->
      <div class="p-4 border border-(--color-border) bg-(--color-bg-alt)">
        <span class="text-xs uppercase tracking-wider text-(--color-text-light) font-medium mb-3 block">
          Export
        </span>

        <div class="mb-3">
          <label class="text-xs text-(--color-text-muted) mb-1 block">PNG Size</label>
          <select
            bind:value={exportSize}
            class="w-full px-3 py-2 border border-(--color-border) bg-(--color-bg) text-(--color-text) text-sm focus:outline-none focus:border-(--color-accent) cursor-pointer"
          >
            {#each exportSizes as s}
              <option value={s}>{s}x{s}</option>
            {/each}
          </select>
        </div>

        <div class="flex flex-col gap-2">
          <button
            onclick={downloadPng}
            disabled={!selectedIcon}
            class="w-full px-4 py-2 bg-(--color-accent) text-(--color-btn-text) text-sm font-medium hover:bg-(--color-accent-hover) transition-colors disabled:opacity-50"
          >
            Download PNG ({exportSize}x{exportSize})
          </button>
          <button
            onclick={downloadIco}
            disabled={!selectedIcon}
            class="w-full px-4 py-2 border border-(--color-border) text-(--color-text) text-sm font-medium hover:bg-(--color-bg) transition-colors disabled:opacity-50"
          >
            Download ICO (16, 32, 48)
          </button>
          <button
            onclick={downloadSvg}
            disabled={!selectedIcon}
            class="w-full px-4 py-2 border border-(--color-border) text-(--color-text) text-sm font-medium hover:bg-(--color-bg) transition-colors disabled:opacity-50"
          >
            Download SVG
          </button>
          <button
            onclick={downloadAll}
            disabled={!selectedIcon}
            class="w-full px-4 py-2 border border-(--color-border) text-(--color-text) text-sm font-medium hover:bg-(--color-bg) transition-colors disabled:opacity-50"
          >
            Download All (ZIP)
          </button>
        </div>

        <div class="flex flex-wrap gap-2 mt-3">
          <button
            onclick={copySvg}
            disabled={!selectedIcon}
            class="flex-1 px-3 py-1.5 border border-(--color-border) text-(--color-text) text-xs hover:bg-(--color-bg) transition-colors disabled:opacity-50"
          >
            {copied === "svg" ? "Copied!" : "Copy SVG"}
          </button>
          <button
            onclick={copyDataUri}
            disabled={!selectedIcon}
            class="flex-1 px-3 py-1.5 border border-(--color-border) text-(--color-text) text-xs hover:bg-(--color-bg) transition-colors disabled:opacity-50"
          >
            {copied === "datauri" ? "Copied!" : "Copy Data URI"}
          </button>
          <button
            onclick={copyHtmlSnippet}
            class="flex-1 px-3 py-1.5 border border-(--color-border) text-(--color-text) text-xs hover:bg-(--color-bg) transition-colors"
          >
            {copied === "html" ? "Copied!" : "Copy HTML"}
          </button>
        </div>
      </div>

      <!-- Attribution -->
      <div class="text-xs text-(--color-text-muted) text-center py-2 border-t border-(--color-border)">
        Inspired by
        <a
          href="https://github.com/devgg/fonticon"
          target="_blank"
          rel="noopener noreferrer"
          class="text-(--color-accent) hover:underline"
        >fonticon</a>
      </div>
    </div>

    <!-- Right Panel: Icon Browser -->
    <div class="flex-1 flex flex-col min-h-0 border border-(--color-border) bg-(--color-bg-alt)">
      <!-- Search -->
      <div class="p-3 border-b border-(--color-border)">
        <input
          type="text"
          value={searchQuery}
          oninput={handleSearchInput}
          placeholder="Search icons..."
          class="w-full px-3 py-2 border border-(--color-border) bg-(--color-bg) text-(--color-text) text-sm focus:outline-none focus:border-(--color-accent)"
        />
      </div>

      <!-- Library Tabs -->
      <div class="flex border-b border-(--color-border)">
        <button
          onclick={() => { activeLibrary = "lucide"; visibleCount = 150; }}
          class="flex-1 px-4 py-2 text-sm font-medium transition-colors {activeLibrary === 'lucide'
            ? 'text-(--color-accent) border-b-2 border-(--color-accent) -mb-px'
            : 'text-(--color-text-muted) hover:text-(--color-text)'}"
        >
          Lucide
          {#if lucideLoaded}
            <span class="text-xs opacity-60">({lucideIcons.length})</span>
          {/if}
        </button>
        <button
          onclick={() => { activeLibrary = "simple-icons"; visibleCount = 150; }}
          class="flex-1 px-4 py-2 text-sm font-medium transition-colors {activeLibrary === 'simple-icons'
            ? 'text-(--color-accent) border-b-2 border-(--color-accent) -mb-px'
            : 'text-(--color-text-muted) hover:text-(--color-text)'}"
        >
          Simple Icons
          {#if simpleIconsLoaded}
            <span class="text-xs opacity-60">({simpleIcons.length})</span>
          {/if}
        </button>
        <button
          onclick={() => { activeLibrary = "custom"; visibleCount = 150; }}
          class="flex-1 px-4 py-2 text-sm font-medium transition-colors {activeLibrary === 'custom'
            ? 'text-(--color-accent) border-b-2 border-(--color-accent) -mb-px'
            : 'text-(--color-text-muted) hover:text-(--color-text)'}"
        >
          Custom SVG
          {#if customIcons.length > 0}
            <span class="text-xs opacity-60">({customIcons.length})</span>
          {/if}
        </button>
      </div>

      {#if activeLibrary === "custom"}
        <div class="p-3 border-b border-(--color-border) flex flex-col gap-2">
          <div
            role="button"
            tabindex="0"
            onclick={() => customFileInput?.click()}
            onkeydown={(e) => { if (e.key === "Enter" || e.key === " ") customFileInput?.click(); }}
            ondragover={(e) => { e.preventDefault(); customDragOver = true; }}
            ondragleave={() => customDragOver = false}
            ondrop={handleCustomDrop}
            class="px-3 py-4 border border-dashed text-center text-xs cursor-pointer transition-colors {customDragOver
              ? 'border-(--color-accent) text-(--color-accent) bg-(--color-bg)'
              : 'border-(--color-border) text-(--color-text-muted) hover:bg-(--color-bg)'}"
          >
            Drop .svg files here or click to upload
          </div>
          <input
            bind:this={customFileInput}
            type="file"
            accept=".svg,image/svg+xml"
            multiple
            class="hidden"
            onchange={(e) => handleCustomFiles((e.target as HTMLInputElement).files)}
          />
          <textarea
            bind:value={customSvgInput}
            rows="6"
            spellcheck="false"
            aria-label="SVG markup"
            placeholder={'Or paste SVG markup: <svg viewBox="0 0 24 24">...</svg>'}
            class="w-full px-3 py-2 border border-(--color-border) bg-(--color-bg) text-(--color-text) font-mono text-xs focus:outline-none focus:border-(--color-accent) resize-y"
          ></textarea>
          <div class="flex gap-2">
            <input
              type="text"
              bind:value={customNameInput}
              placeholder="Name (optional)"
              class="flex-1 min-w-0 px-3 py-1.5 border border-(--color-border) bg-(--color-bg) text-(--color-text) text-xs focus:outline-none focus:border-(--color-accent)"
            />
            {#if editingIcon}
              <button
                onclick={() => updateCustomIcon()}
                disabled={!customSvgInput.trim()}
                class="px-4 py-1.5 border border-(--color-border) text-(--color-text) text-xs font-medium hover:bg-(--color-bg) transition-colors disabled:opacity-50"
              >
                Update
              </button>
            {/if}
            <button
              onclick={() => addCustomIcon(customSvgInput, customNameInput)}
              disabled={!customSvgInput.trim()}
              class="px-4 py-1.5 bg-(--color-accent) text-(--color-btn-text) text-xs font-medium hover:bg-(--color-accent-hover) transition-colors disabled:opacity-50"
            >
              {editingIcon ? "Add as new" : "Add"}
            </button>
          </div>
          {#if editingIcon}
            <label class="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                bind:checked={() => editingIcon?.keepColors ?? false, (checked) => updateCustomIcon(checked)}
                class="accent-(--color-accent)"
              />
              <span class="text-xs text-(--color-text-muted)">Keep original colors (ignore Icon Color)</span>
            </label>
          {/if}
          {#if customError}
            <p class="text-xs text-red-500">{customError}</p>
          {/if}
        </div>
      {/if}

      <!-- Icon Count -->
      <div class="px-3 py-1.5 text-xs text-(--color-text-muted) border-b border-(--color-border)">
        {#if loadingLibrary}
          Loading {loadingLibrary} icons...
        {:else if searchQuery}
          {filteredIcons.length} result{filteredIcons.length !== 1 ? "s" : ""}
        {:else}
          {currentIcons.length} icons
        {/if}
      </div>

      <!-- Icon Grid -->
      <div class="flex-1 overflow-y-auto p-2">
        {#if loadingLibrary}
          <div class="flex items-center justify-center h-32 text-(--color-text-muted)">
            <svg class="animate-spin h-5 w-5 mr-2" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
              <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
              <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
            </svg>
            Loading...
          </div>
        {:else}
          <div class="grid grid-cols-4 sm:grid-cols-5 md:grid-cols-6 lg:grid-cols-5 xl:grid-cols-6 gap-1">
            {#each filteredIcons.slice(0, visibleCount) as icon (icon.name + icon.library)}
              <div class="relative group">
              <button
                onclick={() => selectIcon(icon)}
                class="w-full flex flex-col items-center gap-1 p-2 transition-colors {selectedIcon?.name === icon.name && selectedIcon?.library === icon.library
                  ? 'bg-(--color-accent) text-(--color-btn-text)'
                  : 'hover:bg-(--color-bg) text-(--color-text)'}"
                title={icon.displayName}
              >
                <img
                  src={icon.svgDataUrl}
                  alt={icon.displayName}
                  width="20"
                  height="20"
                  loading="lazy"
                  class="w-5 h-5 {!icon.keepColors && selectedIcon?.name === icon.name && selectedIcon?.library === icon.library ? 'invert' : ''}"
                  style="{icon.keepColors || (selectedIcon?.name === icon.name && selectedIcon?.library === icon.library) ? '' : 'filter: var(--icon-filter, none);'}"
                />
                <span class="text-[9px] leading-tight text-center truncate w-full">
                  {icon.displayName}
                </span>
              </button>
              {#if icon.library === "custom"}
                <button
                  onclick={() => removeCustomIcon(icon)}
                  class="absolute top-0 right-0 w-4 h-4 flex items-center justify-center text-[10px] leading-none bg-(--color-bg) border border-(--color-border) text-(--color-text-muted) hover:text-red-500 opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity"
                  title="Remove {icon.displayName}"
                  aria-label="Remove {icon.displayName}"
                >
                  ×
                </button>
              {/if}
              </div>
            {/each}
          </div>
          {#if filteredIcons.length > visibleCount}
            <div class="text-center py-3">
              <button
                onclick={() => visibleCount += 150}
                class="px-4 py-1.5 text-xs border border-(--color-border) text-(--color-text) hover:bg-(--color-bg) transition-colors"
              >
                Show More ({filteredIcons.length - visibleCount} remaining)
              </button>
            </div>
          {/if}
          {#if filteredIcons.length === 0 && !loadingLibrary}
            <div class="flex items-center justify-center h-32 text-(--color-text-muted) text-sm">
              {#if activeLibrary === "custom" && customIcons.length === 0}
                No custom icons yet. Upload or paste an SVG above.
              {:else}
                No icons found matching "{debouncedQuery}"
              {/if}
            </div>
          {/if}
        {/if}
      </div>
    </div>
  </div>
</div>

<style>
  :global(:root.dark) {
    --icon-filter: invert(1);
  }
</style>
