<script lang="ts">
  import { Copy, Crop, Download, Eye, EyeOff, FlipHorizontal2, FlipVertical2, Gem, Grid2x2, Highlighter, ImagePlus, Link2, Link2Off, Minus, MousePointer2, Pen, Plus, Redo2, RotateCw, Trash2, Type, Undo2 } from "@lucide/svelte";
  import type {
    BackgroundMode,
    CanvasResizeSnapshot,
    CropRect,
    DrawingSnapshot,
    DrawTool,
    EditorSnapshot,
    EffectKind,
    ImageLayer,
    LayerDragMode,
    LayerDragSnapshot,
    OutputFormat,
    ResizeHandle,
    ResizeMode,
  } from "./types.ts";
  import {
    MAX_HISTORY_LENGTH,
    MAX_LAYER_SCALE,
    MAX_OUTPUT_SIZE,
    MIN_LAYER_SCALE,
    clampInteger,
    clampNumber,
    cloneLayers,
    createEffectLayer,
    createImageLayer,
    createPathLayer,
    createTextLayer,
    formatFileSize,
    getDrawingPath,
    loadImageElement,
    normalizeRotation,
    readImageFile,
    refreshGeneratedLayerAsset,
  } from "./utils.ts";
  import { applyEffectLayer } from "./effects.ts";
  import { flipLayers, getLayerResizeUpdates, rotateLayers, scaleLayers } from "./layer-transform.ts";

  const SCALE_PRESETS: number[] = [25, 50, 75, 200];
  const SIZE_PRESETS: { label: string; width: number; height: number }[] = [
    { label: "Full HD 1920 × 1080", width: 1920, height: 1080 },
    { label: "HD 1280 × 720", width: 1280, height: 720 },
    { label: "Open Graph 1200 × 630", width: 1200, height: 630 },
    { label: "Square 1080 × 1080", width: 1080, height: 1080 },
    { label: "Portrait 1080 × 1350", width: 1080, height: 1350 },
    { label: "Story 1080 × 1920", width: 1080, height: 1920 },
    { label: "Icon 512 × 512", width: 512, height: 512 },
  ];
  const TOOLS: { id: DrawTool; label: string; icon: typeof Crop }[] = [
    { id: "select", label: "Select", icon: MousePointer2 },
    { id: "crop", label: "Crop", icon: Crop },
    { id: "pen", label: "Pen", icon: Pen },
    { id: "highlighter", label: "Highlighter", icon: Highlighter },
  ];
  const BUTTON = "inline-flex items-center justify-center gap-1.5 border border-(--color-border) px-2.5 py-1.5 text-xs font-medium text-(--color-text) transition-colors hover:bg-(--color-bg) disabled:cursor-not-allowed disabled:opacity-40";
  const FIELD = "w-full border border-(--color-border) bg-(--color-bg) px-2 py-1.5 text-sm text-(--color-text) focus:border-(--color-accent) focus:outline-none";
  const HEADING = "text-xs font-medium uppercase tracking-wider text-(--color-text-light)";
  const FRAME_HANDLES: ResizeHandle[] = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];
  const LAYER_SCALE_HANDLES: ResizeHandle[] = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];

  const FRAME_HANDLE_CLASSES: Record<ResizeHandle, string> = {
    nw: "-left-2 -top-2 w-4 h-4 cursor-nwse-resize",
    n: "left-1/2 -top-2 w-10 h-4 -translate-x-1/2 cursor-ns-resize",
    ne: "-right-2 -top-2 w-4 h-4 cursor-nesw-resize",
    e: "-right-2 top-1/2 w-4 h-10 -translate-y-1/2 cursor-ew-resize",
    se: "-right-2 -bottom-2 w-4 h-4 cursor-nwse-resize",
    s: "left-1/2 -bottom-2 w-10 h-4 -translate-x-1/2 cursor-ns-resize",
    sw: "-left-2 -bottom-2 w-4 h-4 cursor-nesw-resize",
    w: "-left-2 top-1/2 w-4 h-10 -translate-y-1/2 cursor-ew-resize",
  };

  const LAYER_HANDLE_CLASSES: Record<ResizeHandle, string> = {
    nw: "-left-2 -top-2 cursor-nwse-resize",
    n: "left-1/2 -top-2 -translate-x-1/2 cursor-ns-resize",
    ne: "-right-2 -top-2 cursor-nesw-resize",
    e: "-right-2 top-1/2 -translate-y-1/2 cursor-ew-resize",
    se: "-right-2 -bottom-2 cursor-nwse-resize",
    s: "left-1/2 -bottom-2 -translate-x-1/2 cursor-ns-resize",
    sw: "-left-2 -bottom-2 cursor-nesw-resize",
    w: "-left-2 top-1/2 -translate-y-1/2 cursor-ew-resize",
  };

  let fileInput = $state<HTMLInputElement | null>(null);
  let frameElement = $state<HTMLDivElement | null>(null);
  let layers = $state<ImageLayer[]>([]);
  let selectedLayerId = $state<string | null>(null);
  let canvasWidth = $state<number>(800);
  let canvasHeight = $state<number>(600);
  let lockCanvasAspect = $state<boolean>(true);
  let canvasAspectRatio = $state<number>(800 / 600);
  let outputFormat = $state<OutputFormat>("png");
  let quality = $state<number>(92);
  let backgroundMode = $state<BackgroundMode>("transparent");
  let backgroundColor = $state<string>("#ffffff");
  let drawTool = $state<DrawTool>("select");
  let penColor = $state<string>("#ef4444");
  let penWidth = $state<number>(6);
  let highlighterColor = $state<string>("#facc15");
  let highlighterWidth = $state<number>(30);
  let errorMessage = $state<string>("");
  let lastOutputSize = $state<string>("");
  let outputAction = $state<"download" | "copy" | null>(null);
  let layerDragSnapshot = $state<LayerDragSnapshot | null>(null);
  let canvasResizeSnapshot = $state<CanvasResizeSnapshot | null>(null);
  let activeDrawing = $state<DrawingSnapshot | null>(null);
  let layerListDragId = $state<string | null>(null);
  let layerListDropId = $state<string | null>(null);
  let layerListDropPosition = $state<"before" | "after">("before");
  let effectPreviews = $state<Record<string, string>>({});
  let effectPreviewTimer: ReturnType<typeof setTimeout> | null = null;
  let effectPreviewToken = 0;
  let lastPreviewSignature = "";
  let manualZoom = $state<number | null>(null);
  let viewportWidth = $state<number>(0);
  let viewportHeight = $state<number>(0);
  let resizeMode = $state<ResizeMode>("image");
  let cropRect = $state<CropRect | null>(null);
  let cropStart: { x: number; y: number } | null = null;
  let sourceName = $state<string>("");
  let estimate = $state<string>("");
  let estimateTimer: ReturnType<typeof setTimeout> | undefined;
  let estimateRun = 0;
  let lastHistoryGroup: string | null = null;
  let lastHistoryTime = 0;
  const HISTORY_GROUP_MS = 600;
  let undoStack = $state<EditorSnapshot[]>([]);
  let redoStack = $state<EditorSnapshot[]>([]);

  let selectedLayer = $derived(layers.find((layer) => layer.id === selectedLayerId) ?? null);
  let hasLayers = $derived(layers.length > 0);
  let canUndo = $derived(undoStack.length > 0);
  let canRedo = $derived(redoStack.length > 0);
  let autoFitScale = $derived(Math.min(1, Math.max(60, viewportWidth - 64) / Math.max(canvasWidth, 1), Math.max(60, viewportHeight - 64) / Math.max(canvasHeight, 1)));
  let previewScale = $derived(manualZoom ?? autoFitScale);
  let isDrawingMode = $derived(drawTool !== "select");
  let isExporting = $derived(outputAction !== null);

  function handleFileChange(e: Event): void {
    const target = e.target as HTMLInputElement;
    if (target.files && target.files.length > 0) {
      addFiles(Array.from(target.files));
      target.value = "";
    }
  }

  function handleDrop(e: DragEvent): void {
    e.preventDefault();
    if (e.dataTransfer?.files && e.dataTransfer.files.length > 0) {
      addFiles(Array.from(e.dataTransfer.files));
    }
  }

  function handleDragOver(e: DragEvent): void {
    e.preventDefault();
  }

  async function addFiles(files: File[]): Promise<void> {
    const imageFiles = files.filter((file) => file.type.startsWith("image/"));
    if (imageFiles.length === 0) {
      errorMessage = "Please choose image files only";
      return;
    }

    errorMessage = "";
    try {
      const loadedImages = await Promise.all(imageFiles.map((file) => readImageFile(file)));
      if (loadedImages.length === 0) return;

      const isFirst = layers.length === 0;
      if (!isFirst) saveHistorySnapshot();

      if (isFirst) {
        sourceName = loadedImages[0].file.name.replace(/\.[^.]+$/, "");
        manualZoom = null;
        canvasWidth = clampInteger(loadedImages[0].width, 1, MAX_OUTPUT_SIZE);
        canvasHeight = clampInteger(loadedImages[0].height, 1, MAX_OUTPUT_SIZE);
        updateCanvasAspectRatio();
      }

      const newLayers = loadedImages.map((loaded, index) => createImageLayer(loaded, canvasWidth, canvasHeight, layers.length + index));
      // The first image is the picture being resized, so it covers the canvas.
      if (isFirst) newLayers[0] = { ...newLayers[0], scale: canvasWidth / newLayers[0].naturalWidth, scaleY: canvasHeight / newLayers[0].naturalHeight };
      layers = [...layers, ...newLayers];
      selectedLayerId = isFirst && newLayers.length === 1 ? null : newLayers[newLayers.length - 1].id;
      lastOutputSize = "";
      redoStack = [];
    } catch {
      errorMessage = "Could not load one of these images";
    }
  }

  function getBackgroundFill(): string | null {
    if (outputFormat === "jpeg" && backgroundMode === "transparent") return "#ffffff";
    if (backgroundMode === "transparent") return null;
    return backgroundMode === "white" ? "#ffffff" : backgroundColor;
  }

  function getFrameStyle(): string {
    const backgroundFill = getBackgroundFill();
    const backgroundStyle = backgroundFill ? `background-color: ${backgroundFill};` : "";
    return `width: ${canvasWidth}px; height: ${canvasHeight}px; transform: scale(${previewScale}); --ui: ${1 / previewScale}; ${backgroundStyle}`;
  }

  function getFrameShellStyle(): string {
    return `width: ${Math.ceil(canvasWidth * previewScale)}px; height: ${Math.ceil(canvasHeight * previewScale)}px;`;
  }

  function getLayerDisplayWidth(layer: ImageLayer): number {
    return Math.round(layer.naturalWidth * layer.scale);
  }

  function getLayerScaleY(layer: ImageLayer): number {
    return layer.scaleY ?? layer.scale;
  }

  function getLayerDisplayHeight(layer: ImageLayer): number {
    return Math.round(layer.naturalHeight * getLayerScaleY(layer));
  }

  function getLayerStyle(layer: ImageLayer): string {
    return `left: ${layer.x}px; top: ${layer.y}px; width: ${getLayerDisplayWidth(layer)}px; height: ${getLayerDisplayHeight(layer)}px; opacity: ${layer.opacity}; transform: translate(-50%, -50%) rotate(${layer.rotation}deg);`;
  }

  function getEffectLayerStyle(layer: ImageLayer): string {
    const strength = clampInteger(layer.effectStrength ?? 12, 1, 80);
    const blur = clampNumber(layer.effectBlur ?? 2, 0, 16);

    if (layer.effectKind === "crystal") {
      const facetSize = clampInteger(strength, 10, 80);
      return `background-color: rgb(255 255 255 / 6%); backdrop-filter: blur(${blur}px) saturate(1.42) contrast(1.14); -webkit-backdrop-filter: blur(${blur}px) saturate(1.42) contrast(1.14); background-image: conic-gradient(from 35deg at 28% 34%, rgb(255 255 255 / 28%) 0 18deg, transparent 18deg 112deg, rgb(147 197 253 / 18%) 112deg 143deg, transparent 143deg 360deg), conic-gradient(from 218deg at 72% 66%, transparent 0 62deg, rgb(255 255 255 / 18%) 62deg 96deg, transparent 96deg 236deg, rgb(96 165 250 / 14%) 236deg 272deg, transparent 272deg 360deg), linear-gradient(135deg, rgb(255 255 255 / 46%) 0 1px, transparent 1px 100%), linear-gradient(45deg, transparent 0 48%, rgb(255 255 255 / 24%) 49% 50%, transparent 51% 100%); background-size: ${facetSize * 1.35}px ${facetSize * 1.35}px, ${facetSize * 1.7}px ${facetSize * 1.7}px, ${facetSize}px ${facetSize}px, ${facetSize * 1.4}px ${facetSize * 1.4}px; background-position: 0 0, ${facetSize / 2}px ${facetSize / 3}px, 0 0, ${facetSize / 2}px ${facetSize / 2}px; border: 1px solid rgb(255 255 255 / 78%); box-shadow: inset 0 0 0 1px rgb(96 165 250 / 24%), inset 0 0 22px rgb(255 255 255 / 20%), 0 0 0 1px rgb(15 23 42 / 10%);`;
    }

    return `background-color: rgb(255 255 255 / 2%); backdrop-filter: blur(${strength}px) saturate(1.08); -webkit-backdrop-filter: blur(${strength}px) saturate(1.08); border: 1px solid rgb(255 255 255 / 72%); box-shadow: inset 0 0 0 1px rgb(96 165 250 / 22%);`;
  }

  function getEffectPreviewStyle(layer: ImageLayer): string {
    const url = effectPreviews[layer.id];
    if (!url) return "";

    const displayWidth = getLayerDisplayWidth(layer);
    const displayHeight = getLayerDisplayHeight(layer);
    const offsetX = -(layer.x - displayWidth / 2);
    const offsetY = -(layer.y - displayHeight / 2);
    return `background-image: url("${url}"); background-repeat: no-repeat; background-size: ${canvasWidth}px ${canvasHeight}px; background-position: ${offsetX}px ${offsetY}px; box-shadow: inset 0 0 0 1px rgb(255 255 255 / 55%);`;
  }

  function getLayerTypeLabel(layer: ImageLayer): string {
    if (layer.kind === "effect") return layer.effectKind === "crystal" ? (layer.effectColorful ? "Stained Glass" : "Crystal Glass") : "Blur";
    if (layer.kind === "path") return "Drawing";
    if (layer.kind === "text") return "Text";
    return "Image";
  }

  function getLayerMeta(layer: ImageLayer): string {
    const size = `${getLayerDisplayWidth(layer)} x ${getLayerDisplayHeight(layer)}px`;
    return layer.fileSize > 0 ? `${size}, ${formatFileSize(layer.fileSize)}` : size;
  }

  function getCanvasAspectRatio(): number {
    if (Number.isFinite(canvasAspectRatio) && canvasAspectRatio > 0) return canvasAspectRatio;
    return canvasHeight > 0 ? canvasWidth / canvasHeight : 1;
  }

  function updateCanvasAspectRatio(): void {
    if (canvasWidth > 0 && canvasHeight > 0) {
      canvasAspectRatio = canvasWidth / canvasHeight;
    }
  }

  function captureSnapshot(): EditorSnapshot {
    return {
      layers: cloneLayers(layers),
      selectedLayerId,
      canvasWidth,
      canvasHeight,
      lockCanvasAspect,
      canvasAspectRatio,
      outputFormat,
      quality,
      backgroundMode,
      backgroundColor,
    };
  }

  function getSnapshotKey(snapshot: EditorSnapshot): string {
    return JSON.stringify({
      ...snapshot,
      layers: snapshot.layers.map(({ src, ...layer }) => ({
        ...layer,
        srcFingerprint: src ? `${src.length}:${src.slice(0, 32)}:${src.slice(-32)}` : "",
      })),
    });
  }

  function saveHistorySnapshot(group: string | null = null): void {
    if (layers.length === 0) return;

    const now = Date.now();

    // Coalesce rapid same-group edits (e.g. dragging a slider) into a single
    // history entry: the pre-edit state was already captured on the first call.
    if (group !== null && group === lastHistoryGroup && now - lastHistoryTime < HISTORY_GROUP_MS) {
      lastHistoryTime = now;
      return;
    }

    lastHistoryGroup = group;
    lastHistoryTime = now;

    const snapshot = captureSnapshot();
    const lastSnapshot = undoStack[undoStack.length - 1];
    if (lastSnapshot && getSnapshotKey(lastSnapshot) === getSnapshotKey(snapshot)) return;

    undoStack = [...undoStack.slice(-MAX_HISTORY_LENGTH + 1), snapshot];
    redoStack = [];
  }

  function applySnapshot(snapshot: EditorSnapshot): void {
    layers = cloneLayers(snapshot.layers);
    selectedLayerId = snapshot.selectedLayerId;
    canvasWidth = snapshot.canvasWidth;
    canvasHeight = snapshot.canvasHeight;
    lockCanvasAspect = snapshot.lockCanvasAspect;
    canvasAspectRatio = snapshot.canvasAspectRatio || (snapshot.canvasHeight > 0 ? snapshot.canvasWidth / snapshot.canvasHeight : 1);
    outputFormat = snapshot.outputFormat;
    quality = snapshot.quality;
    backgroundMode = snapshot.backgroundMode;
    backgroundColor = snapshot.backgroundColor;
    lastOutputSize = "";
  }

  function undo(): void {
    const snapshot = undoStack[undoStack.length - 1];
    if (!snapshot) return;

    redoStack = [...redoStack, captureSnapshot()];
    undoStack = undoStack.slice(0, -1);
    applySnapshot(snapshot);
  }

  function redo(): void {
    const snapshot = redoStack[redoStack.length - 1];
    if (!snapshot) return;

    undoStack = [...undoStack, captureSnapshot()];
    redoStack = redoStack.slice(0, -1);
    applySnapshot(snapshot);
  }

  function resizeCanvas(width: number, height: number): void {
    const nextWidth = clampInteger(width, 1, MAX_OUTPUT_SIZE);
    const nextHeight = clampInteger(height, 1, MAX_OUTPUT_SIZE);
    if (nextWidth === canvasWidth && nextHeight === canvasHeight) return;
    saveHistorySnapshot("canvas-size");
    layers = resizeMode === "image"
      ? scaleLayers(layers, nextWidth / canvasWidth, nextHeight / canvasHeight)
      : layers.map((layer) => ({ ...layer, x: layer.x + (nextWidth - canvasWidth) / 2, y: layer.y + (nextHeight - canvasHeight) / 2 }));
    canvasWidth = nextWidth;
    canvasHeight = nextHeight;
    cropRect = null;
    lastOutputSize = "";
  }

  function updateCanvasWidth(value: number): void {
    resizeCanvas(value, lockCanvasAspect ? value / getCanvasAspectRatio() : canvasHeight);
    if (!lockCanvasAspect) updateCanvasAspectRatio();
  }

  function updateCanvasHeight(value: number): void {
    resizeCanvas(lockCanvasAspect ? value * getCanvasAspectRatio() : canvasWidth, value);
    if (!lockCanvasAspect) updateCanvasAspectRatio();
  }

  /** Fills a fixed size without distortion, trimming what does not fit. */
  function applySizePreset(width: number, height: number): void {
    saveHistorySnapshot();
    const factor = Math.max(width / canvasWidth, height / canvasHeight);
    layers = scaleLayers(layers, factor, factor).map((layer) => ({
      ...layer,
      x: layer.x + (width - canvasWidth * factor) / 2,
      y: layer.y + (height - canvasHeight * factor) / 2,
    }));
    canvasWidth = width;
    canvasHeight = height;
    updateCanvasAspectRatio();
    lastOutputSize = "";
  }

  function rotateCanvas(): void {
    saveHistorySnapshot();
    layers = rotateLayers(layers, canvasHeight);
    [canvasWidth, canvasHeight] = [canvasHeight, canvasWidth];
    updateCanvasAspectRatio();
    lastOutputSize = "";
  }

  function flipCanvas(axis: "horizontal" | "vertical"): void {
    saveHistorySnapshot();
    layers = flipLayers(layers, canvasWidth, canvasHeight, axis);
    lastOutputSize = "";
  }

  function applyCrop(): void {
    if (!cropRect) return;
    const { x, y } = cropRect;
    const width = Math.max(1, Math.round(cropRect.width));
    const height = Math.max(1, Math.round(cropRect.height));
    saveHistorySnapshot();
    layers = layers.map((layer) => ({ ...layer, x: layer.x - Math.round(x), y: layer.y - Math.round(y) }));
    canvasWidth = width;
    canvasHeight = height;
    updateCanvasAspectRatio();
    manualZoom = null;
    setDrawTool("select");
    lastOutputSize = "";
  }

  function toggleCanvasAspect(): void {
    saveHistorySnapshot();
    if (!lockCanvasAspect) updateCanvasAspectRatio();
    lockCanvasAspect = !lockCanvasAspect;
    lastOutputSize = "";
  }

  function updateOutputFormat(value: OutputFormat): void {
    saveHistorySnapshot();
    outputFormat = value;
    lastOutputSize = "";
  }

  function updateQuality(value: number): void {
    saveHistorySnapshot("quality");
    quality = clampInteger(value, 1, 100);
    lastOutputSize = "";
  }

  function updateBackgroundMode(value: BackgroundMode): void {
    saveHistorySnapshot();
    backgroundMode = value;
    lastOutputSize = "";
  }

  function updateBackgroundColor(value: string): void {
    saveHistorySnapshot("bg-color");
    backgroundColor = value;
    lastOutputSize = "";
  }

  function setDrawTool(value: DrawTool): void {
    drawTool = value;
    selectedLayerId = null;
    cropRect = null;
  }

  function updateDrawColor(value: string): void {
    if (drawTool === "pen") {
      penColor = value;
      return;
    }

    highlighterColor = value;
  }

  function updateDrawWidth(value: number): void {
    const nextValue = clampInteger(value, 2, 64);
    if (drawTool === "pen") {
      penWidth = nextValue;
      return;
    }

    highlighterWidth = nextValue;
  }

  function addGeneratedLayer(layer: ImageLayer): void {
    if (layers.length > 0) saveHistorySnapshot();
    layers = [...layers, layer];
    selectedLayerId = layer.id;
    drawTool = "select";
    lastOutputSize = "";
    redoStack = [];
  }

  function addTextAnnotation(): void {
    addGeneratedLayer(createTextLayer(canvasWidth, canvasHeight, layers.length));
  }

  function addEffectPatch(effectKind: EffectKind): void {
    addGeneratedLayer(createEffectLayer(effectKind, canvasWidth, canvasHeight, layers.length));
  }

  function updateSelectedLayer(updates: Partial<ImageLayer>, recordHistory: boolean = true, group: string | null = null): void {
    if (!selectedLayerId) return;
    if (recordHistory) saveHistorySnapshot(group);

    layers = layers.map((layer) => layer.id === selectedLayerId ? { ...layer, ...updates } : layer);
    lastOutputSize = "";
  }

  function updateSelectedGeneratedLayer(updates: Partial<ImageLayer>, group: string | null = null): void {
    if (!selectedLayer) return;
    saveHistorySnapshot(group);

    const nextLayer = refreshGeneratedLayerAsset({ ...selectedLayer, ...updates });
    layers = layers.map((layer) => layer.id === selectedLayer.id ? nextLayer : layer);
    lastOutputSize = "";
  }

  function updateLayerById(layerId: string, updates: Partial<ImageLayer>, recordHistory: boolean = true, group: string | null = null): void {
    if (recordHistory) saveHistorySnapshot(group);

    layers = layers.map((layer) => layer.id === layerId ? { ...layer, ...updates } : layer);
    lastOutputSize = "";
  }

  function resetSelectedLayer(): void {
    if (!selectedLayer) return;
    saveHistorySnapshot();

    const fitScale = Math.min(1, (canvasWidth * 0.82) / selectedLayer.naturalWidth, (canvasHeight * 0.82) / selectedLayer.naturalHeight);
    updateSelectedLayer({ x: canvasWidth / 2, y: canvasHeight / 2, scale: fitScale, scaleY: fitScale, rotation: 0, opacity: 1 }, false);
  }

  function duplicateSelectedLayer(): void {
    if (!selectedLayer) return;
    saveHistorySnapshot();

    const duplicate: ImageLayer = {
      ...selectedLayer,
      id: typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}`,
      name: `${selectedLayer.name} copy`,
      x: selectedLayer.x + 32,
      y: selectedLayer.y + 32,
    };
    layers = [...layers, duplicate];
    selectedLayerId = duplicate.id;
    lastOutputSize = "";
  }

  function removeLayer(layerId: string): void {
    saveHistorySnapshot();

    const nextLayers = layers.filter((layer) => layer.id !== layerId);
    layers = nextLayers;
    if (selectedLayerId === layerId) {
      selectedLayerId = nextLayers[nextLayers.length - 1]?.id ?? null;
    }
    lastOutputSize = "";
  }

  function moveLayer(layerId: string, direction: "up" | "down"): void {
    const index = layers.findIndex((layer) => layer.id === layerId);
    if (index === -1) return;

    const targetIndex = direction === "up" ? index + 1 : index - 1;
    if (targetIndex < 0 || targetIndex >= layers.length) return;

    saveHistorySnapshot();
    const nextLayers = [...layers];
    [nextLayers[index], nextLayers[targetIndex]] = [nextLayers[targetIndex], nextLayers[index]];
    layers = nextLayers;
    lastOutputSize = "";
  }

  function clearLayerListDrag(): void {
    layerListDragId = null;
    layerListDropId = null;
    layerListDropPosition = "before";
  }

  function startLayerListDrag(e: DragEvent, layerId: string): void {
    selectedLayerId = layerId;
    layerListDragId = layerId;
    layerListDropId = null;

    if (e.dataTransfer) {
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData("text/plain", layerId);
    }
  }

  function handleLayerListDragOver(e: DragEvent, targetLayerId: string): void {
    if (!layerListDragId || layerListDragId === targetLayerId) return;

    e.preventDefault();
    e.stopPropagation();
    if (e.dataTransfer) e.dataTransfer.dropEffect = "move";

    const target = e.currentTarget as HTMLElement;
    const rect = target.getBoundingClientRect();
    layerListDropId = targetLayerId;
    layerListDropPosition = e.clientY < rect.top + rect.height / 2 ? "before" : "after";
  }

  function reorderLayerList(sourceLayerId: string, targetLayerId: string, dropPosition: "before" | "after"): void {
    if (sourceLayerId === targetLayerId) return;

    const sourceIndex = layers.findIndex((layer) => layer.id === sourceLayerId);
    if (sourceIndex === -1 || layers.every((layer) => layer.id !== targetLayerId)) return;

    saveHistorySnapshot();
    const nextLayers = [...layers];
    const [sourceLayer] = nextLayers.splice(sourceIndex, 1);
    const targetIndex = nextLayers.findIndex((layer) => layer.id === targetLayerId);
    if (!sourceLayer || targetIndex === -1) return;

    const insertIndex = dropPosition === "before" ? targetIndex + 1 : targetIndex;
    nextLayers.splice(insertIndex, 0, sourceLayer);
    layers = nextLayers;
    selectedLayerId = sourceLayerId;
    lastOutputSize = "";
  }

  function handleLayerListDrop(e: DragEvent, targetLayerId: string): void {
    e.preventDefault();
    e.stopPropagation();

    const sourceLayerId = layerListDragId || e.dataTransfer?.getData("text/plain") || "";
    reorderLayerList(sourceLayerId, targetLayerId, layerListDropPosition);
    clearLayerListDrag();
  }

  function getFrameScale(): number {
    if (!frameElement || canvasWidth <= 0) return previewScale;
    const rect = frameElement.getBoundingClientRect();
    return rect.width / canvasWidth || previewScale;
  }

  function getCanvasPoint(e: PointerEvent): { x: number; y: number } | null {
    if (!frameElement) return null;

    const rect = frameElement.getBoundingClientRect();
    const scale = getFrameScale();
    return {
      x: (e.clientX - rect.left) / scale,
      y: (e.clientY - rect.top) / scale,
    };
  }

  function startDrawing(e: PointerEvent): void {
    if (drawTool === "select") return;

    const point = getCanvasPoint(e);
    if (!point) return;

    e.preventDefault();
    e.stopPropagation();
    selectedLayerId = null;
    if (drawTool === "crop") {
      cropStart = point;
      cropRect = null;
      window.addEventListener("pointermove", handleCropMove);
      window.addEventListener("pointerup", stopCrop, { once: true });
      return;
    }
    activeDrawing = {
      tool: drawTool,
      points: [point],
      color: drawTool === "pen" ? penColor : highlighterColor,
      strokeWidth: drawTool === "pen" ? penWidth : highlighterWidth,
    };

    window.addEventListener("pointermove", handleDrawingMove);
    window.addEventListener("pointerup", stopDrawing, { once: true });
  }

  function handleCropMove(e: PointerEvent): void {
    const point = getCanvasPoint(e);
    if (!point || !cropStart) return;
    const x = clampNumber(point.x, 0, canvasWidth);
    const y = clampNumber(point.y, 0, canvasHeight);
    const startX = clampNumber(cropStart.x, 0, canvasWidth);
    const startY = clampNumber(cropStart.y, 0, canvasHeight);
    let width = Math.abs(x - startX);
    let height = Math.abs(y - startY);
    if (e.shiftKey) width = height = Math.min(width, height);
    cropRect = { x: x < startX ? startX - width : startX, y: y < startY ? startY - height : startY, width, height };
  }

  function stopCrop(): void {
    cropStart = null;
    window.removeEventListener("pointermove", handleCropMove);
    if (cropRect && (cropRect.width < 2 || cropRect.height < 2)) cropRect = null;
  }

  function handleDrawingMove(e: PointerEvent): void {
    if (!activeDrawing) return;

    const point = getCanvasPoint(e);
    if (!point) return;

    activeDrawing = {
      ...activeDrawing,
      points: [...activeDrawing.points, point],
    };
  }

  function stopDrawing(): void {
    if (activeDrawing) {
      const layer = createPathLayer(
        activeDrawing.points,
        activeDrawing.color,
        activeDrawing.strokeWidth,
        activeDrawing.tool === "highlighter",
        layers.length,
      );

      if (layer) {
        if (layers.length > 0) saveHistorySnapshot();
        layers = [...layers, layer];
        selectedLayerId = layer.id;
        lastOutputSize = "";
        redoStack = [];
      }
    }

    activeDrawing = null;
    window.removeEventListener("pointermove", handleDrawingMove);
  }

  function getDistanceAndAngle(e: PointerEvent, layer: ImageLayer): { distance: number; angle: number } {
    const point = getCanvasPoint(e) ?? { x: layer.x, y: layer.y };
    const dx = point.x - layer.x;
    const dy = point.y - layer.y;
    return {
      distance: Math.max(1, Math.hypot(dx, dy)),
      angle: Math.atan2(dy, dx) * 180 / Math.PI,
    };
  }

  function startLayerDrag(e: PointerEvent, layerId: string, mode: LayerDragMode, resizeHandle?: ResizeHandle): void {
    if (drawTool !== "select") return;

    const layer = layers.find((item) => item.id === layerId);
    if (!layer) return;

    e.preventDefault();
    e.stopPropagation();
    selectedLayerId = layerId;
    saveHistorySnapshot();

    const metrics = getDistanceAndAngle(e, layer);
    layerDragSnapshot = {
      mode,
      layerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      frameScale: getFrameScale(),
      startX: layer.x,
      startY: layer.y,
      startScale: layer.scale,
      startScaleY: getLayerScaleY(layer),
      startRotation: layer.rotation,
      startDistance: metrics.distance,
      startAngle: metrics.angle,
      resizeHandle,
    };

    window.addEventListener("pointermove", handleLayerDragMove);
    window.addEventListener("pointerup", stopLayerDrag, { once: true });
  }

  function handleLayerDragMove(e: PointerEvent): void {
    if (!layerDragSnapshot) return;

    const layer = layers.find((item) => item.id === layerDragSnapshot!.layerId);
    if (!layer) return;

    if (layerDragSnapshot.mode === "move") {
      const dx = (e.clientX - layerDragSnapshot.startClientX) / layerDragSnapshot.frameScale;
      const dy = (e.clientY - layerDragSnapshot.startClientY) / layerDragSnapshot.frameScale;
      updateLayerById(layer.id, { x: layerDragSnapshot.startX + dx, y: layerDragSnapshot.startY + dy }, false);
      return;
    }

    const metrics = getDistanceAndAngle(e, { ...layer, x: layerDragSnapshot.startX, y: layerDragSnapshot.startY });

    if (layerDragSnapshot.mode === "scale") {
      updateLayerById(layer.id, getLayerResizeUpdates(e, layer, layerDragSnapshot), false);
      return;
    }

    let nextRotation = layerDragSnapshot.startRotation + metrics.angle - layerDragSnapshot.startAngle;
    if (e.shiftKey) nextRotation = Math.round(nextRotation / 15) * 15;

    updateLayerById(layer.id, {
      rotation: normalizeRotation(nextRotation),
    }, false);
  }

  function stopLayerDrag(): void {
    layerDragSnapshot = null;
    window.removeEventListener("pointermove", handleLayerDragMove);
  }

  function setZoom(value: number): void {
    manualZoom = clampNumber(value, 0.05, 8);
  }

  function zoomBy(factor: number): void {
    setZoom((manualZoom ?? autoFitScale) * factor);
  }

  function fitZoom(): void {
    manualZoom = null;
  }

  function startCanvasResize(e: PointerEvent, handle: ResizeHandle): void {
    e.preventDefault();
    e.stopPropagation();
    saveHistorySnapshot();

    if (manualZoom === null) manualZoom = autoFitScale;

    canvasResizeSnapshot = {
      handle,
      startClientX: e.clientX,
      startClientY: e.clientY,
      frameScale: getFrameScale(),
      startCanvasWidth: canvasWidth,
      startCanvasHeight: canvasHeight,
      startLayers: cloneLayers(layers),
    };

    window.addEventListener("pointermove", handleCanvasResizeMove);
    window.addEventListener("pointerup", stopCanvasResize, { once: true });
  }

  function handleCanvasResizeMove(e: PointerEvent): void {
    if (!canvasResizeSnapshot) return;

    const dx = (e.clientX - canvasResizeSnapshot.startClientX) / canvasResizeSnapshot.frameScale;
    const dy = (e.clientY - canvasResizeSnapshot.startClientY) / canvasResizeSnapshot.frameScale;
    const handle = canvasResizeSnapshot.handle;
    let nextWidth = canvasResizeSnapshot.startCanvasWidth;
    let nextHeight = canvasResizeSnapshot.startCanvasHeight;

    if (handle.includes("e")) nextWidth = canvasResizeSnapshot.startCanvasWidth + dx;
    if (handle.includes("s")) nextHeight = canvasResizeSnapshot.startCanvasHeight + dy;
    if (handle.includes("w")) nextWidth = canvasResizeSnapshot.startCanvasWidth - dx;
    if (handle.includes("n")) nextHeight = canvasResizeSnapshot.startCanvasHeight - dy;

    nextWidth = clampInteger(nextWidth, 1, MAX_OUTPUT_SIZE);
    nextHeight = clampInteger(nextHeight, 1, MAX_OUTPUT_SIZE);

    if (lockCanvasAspect) {
      const ratio = getCanvasAspectRatio();
      const changedWidth = nextWidth / canvasResizeSnapshot.startCanvasWidth;
      const changedHeight = nextHeight / canvasResizeSnapshot.startCanvasHeight;
      const useWidth = (handle.includes("e") || handle.includes("w")) && (!handle.includes("n") && !handle.includes("s") || Math.abs(changedWidth - 1) >= Math.abs(changedHeight - 1));

      if (useWidth) {
        nextHeight = clampInteger(nextWidth / ratio, 1, MAX_OUTPUT_SIZE);
        nextWidth = clampInteger(nextHeight * ratio, 1, MAX_OUTPUT_SIZE);
      } else {
        nextWidth = clampInteger(nextHeight * ratio, 1, MAX_OUTPUT_SIZE);
        nextHeight = clampInteger(nextWidth / ratio, 1, MAX_OUTPUT_SIZE);
      }
    }

    const layerOffsetX = handle.includes("w") ? nextWidth - canvasResizeSnapshot.startCanvasWidth : 0;
    const layerOffsetY = handle.includes("n") ? nextHeight - canvasResizeSnapshot.startCanvasHeight : 0;

    canvasWidth = nextWidth;
    canvasHeight = nextHeight;
    if (!lockCanvasAspect) updateCanvasAspectRatio();
    layers = resizeMode === "image"
      ? scaleLayers(canvasResizeSnapshot.startLayers, nextWidth / canvasResizeSnapshot.startCanvasWidth, nextHeight / canvasResizeSnapshot.startCanvasHeight)
      : canvasResizeSnapshot.startLayers.map((layer) => ({ ...layer, x: layer.x + layerOffsetX, y: layer.y + layerOffsetY }));
    lastOutputSize = "";
  }

  function stopCanvasResize(): void {
    canvasResizeSnapshot = null;
    window.removeEventListener("pointermove", handleCanvasResizeMove);
  }

  async function buildCompositeCanvas(effectPreviewOut?: Record<string, string>): Promise<HTMLCanvasElement> {
    const canvas = document.createElement("canvas");
    canvas.width = canvasWidth;
    canvas.height = canvasHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Could not create export canvas");

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";

    const backgroundFill = getBackgroundFill();
    if (backgroundFill) {
      ctx.fillStyle = backgroundFill;
      ctx.fillRect(0, 0, canvasWidth, canvasHeight);
    }

    for (const layer of layers) {
      if (!layer.visible || layer.opacity <= 0) continue;

      if (layer.kind === "effect") {
        applyEffectLayer(ctx, canvas, layer, getLayerDisplayWidth(layer), getLayerDisplayHeight(layer));
        if (effectPreviewOut) {
          try {
            effectPreviewOut[layer.id] = canvas.toDataURL("image/png");
          } catch {
            // ignore preview capture failures
          }
        }
        continue;
      }

      const img = await loadImageElement(layer.src);
      ctx.save();
      ctx.globalAlpha = layer.opacity;
      ctx.translate(layer.x, layer.y);
      ctx.rotate((layer.rotation * Math.PI) / 180);
      ctx.scale(layer.flipX ? -layer.scale : layer.scale, getLayerScaleY(layer));
      ctx.drawImage(img, -layer.naturalWidth / 2, -layer.naturalHeight / 2, layer.naturalWidth, layer.naturalHeight);
      ctx.restore();
    }

    return canvas;
  }

  function renderImageCanvas(): Promise<HTMLCanvasElement> {
    return buildCompositeCanvas();
  }

  async function computeEffectPreviews(): Promise<void> {
    const token = ++effectPreviewToken;

    if (!layers.some((layer) => layer.kind === "effect" && layer.visible)) {
      effectPreviews = {};
      return;
    }

    const out: Record<string, string> = {};
    try {
      await buildCompositeCanvas(out);
    } catch {
      return;
    }

    if (token !== effectPreviewToken) return;
    effectPreviews = out;
  }

  function scheduleEffectPreview(): void {
    if (effectPreviewTimer !== null) clearTimeout(effectPreviewTimer);
    effectPreviewTimer = setTimeout(() => {
      effectPreviewTimer = null;
      computeEffectPreviews();
    }, 140);
  }

  function canvasToBlob(canvas: HTMLCanvasElement, mimeType: string, exportQuality?: number): Promise<Blob> {
    return new Promise((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob) {
          resolve(blob);
          return;
        }

        reject(new Error("Could not create image output"));
      }, mimeType, exportQuality);
    });
  }

  async function downloadImage(): Promise<void> {
    if (layers.length === 0 || isExporting) return;

    outputAction = "download";
    errorMessage = "";

    try {
      const canvas = await renderImageCanvas();
      const mimeType = `image/${outputFormat}`;
      const exportQuality = outputFormat === "png" ? undefined : quality / 100;
      const blob = await canvasToBlob(canvas, mimeType, exportQuality);
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");

      lastOutputSize = formatFileSize(blob.size);
      link.href = objectUrl;
      link.download = `${sourceName || "image"}-${canvasWidth}x${canvasHeight}.${outputFormat === "jpeg" ? "jpg" : outputFormat}`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    } catch {
      errorMessage = "Could not download this image. Try a smaller canvas or fewer layers.";
    } finally {
      outputAction = null;
    }
  }

  async function copyImageToClipboard(): Promise<void> {
    if (layers.length === 0 || isExporting) return;

    outputAction = "copy";
    errorMessage = "";

    try {
      if (!navigator.clipboard || typeof ClipboardItem === "undefined") {
        throw new Error("Clipboard image copy is not supported in this browser");
      }

      const canvas = await renderImageCanvas();
      const blob = await canvasToBlob(canvas, "image/png");
      await navigator.clipboard.write([new ClipboardItem({ [blob.type]: blob })]);
      lastOutputSize = formatFileSize(blob.size);
    } catch {
      errorMessage = "Could not copy this image to the clipboard. Try downloading it instead.";
    } finally {
      outputAction = null;
    }
  }

  function isEditableTarget(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) return false;
    const tagName = target.tagName.toLowerCase();
    return target.isContentEditable || tagName === "input" || tagName === "textarea" || tagName === "select";
  }

  function deselectLayer(): void {
    selectedLayerId = null;
  }

  function handleKeyDown(e: KeyboardEvent): void {
    if (isEditableTarget(e.target)) return;

    const modifier = e.metaKey || e.ctrlKey;
    if (modifier && (e.key === "z" || e.key === "Z")) {
      e.preventDefault();
      if (e.shiftKey) redo();
      else undo();
      return;
    }
    if (modifier && (e.key === "y" || e.key === "Y")) {
      e.preventDefault();
      redo();
      return;
    }

    if (e.key === "Enter" && cropRect) {
      e.preventDefault();
      applyCrop();
      return;
    }

    if (e.key === "Escape") {
      if (isDrawingMode) setDrawTool("select");
      deselectLayer();
      return;
    }

    if (!selectedLayer) return;

    if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault();
      removeLayer(selectedLayer.id);
      return;
    }

    if (e.key === "ArrowUp" || e.key === "ArrowDown" || e.key === "ArrowLeft" || e.key === "ArrowRight") {
      e.preventDefault();
      const step = e.shiftKey ? 10 : 1;
      const dx = e.key === "ArrowLeft" ? -step : e.key === "ArrowRight" ? step : 0;
      const dy = e.key === "ArrowUp" ? -step : e.key === "ArrowDown" ? step : 0;
      updateLayerById(selectedLayer.id, { x: selectedLayer.x + dx, y: selectedLayer.y + dy }, true, "nudge");
    }
  }

  function handlePaste(e: ClipboardEvent): void {
    if (isEditableTarget(e.target)) return;
    const files = Array.from(e.clipboardData?.files ?? []).filter((file) => file.type.startsWith("image/"));
    if (files.length === 0) return;
    e.preventDefault();
    addFiles(files);
  }

  async function updateEstimate(): Promise<void> {
    const run = ++estimateRun;
    try {
      const canvas = await renderImageCanvas();
      const blob = await canvasToBlob(canvas, `image/${outputFormat}`, outputFormat === "png" ? undefined : quality / 100);
      if (run === estimateRun) estimate = formatFileSize(blob.size);
    } catch {
      if (run === estimateRun) estimate = "";
    }
  }

  $effect(() => {
    void [layers, canvasWidth, canvasHeight, outputFormat, quality, backgroundMode, backgroundColor];
    estimate = "";
    estimateRun++;
    clearTimeout(estimateTimer);
    if (layers.length > 0 && canvasWidth * canvasHeight <= 25_000_000) estimateTimer = setTimeout(updateEstimate, 500);
    return () => clearTimeout(estimateTimer);
  });

  $effect(() => {
    const signature = layers
      .map((layer) =>
        [
          layer.id,
          layer.kind,
          Math.round(layer.x),
          Math.round(layer.y),
          layer.scale.toFixed(3),
          (layer.scaleY ?? layer.scale).toFixed(3),
          Math.round(layer.rotation),
          layer.visible ? 1 : 0,
          layer.opacity.toFixed(2),
          layer.effectStrength ?? 0,
          layer.effectBlur ?? 0,
          layer.effectColorful ? 1 : 0,
          layer.effectBorder ?? 1,
          layer.src.length,
        ].join(":"),
      )
      .join("|") + `#${canvasWidth}x${canvasHeight}#${backgroundMode}#${backgroundColor}`;

    if (signature === lastPreviewSignature) return;
    lastPreviewSignature = signature;
    scheduleEffectPreview();
  });

  function clearAll(): void {
    layers = [];
    selectedLayerId = null;
    lastOutputSize = "";
    errorMessage = "";
    undoStack = [];
    redoStack = [];
    canvasWidth = 800;
    canvasHeight = 600;
    canvasAspectRatio = 800 / 600;
    drawTool = "select";
    activeDrawing = null;
    effectPreviews = {};
    lastPreviewSignature = "";
    manualZoom = null;
    cropRect = null;
    sourceName = "";
    window.removeEventListener("pointermove", handleDrawingMove);
  }
</script>

<svelte:window onkeydown={handleKeyDown} onpaste={handlePaste} />

<div class="flex min-h-0 min-w-0 flex-col gap-3 lg:h-full" role="presentation" ondrop={handleDrop} ondragover={handleDragOver}>
  <input bind:this={fileInput} type="file" accept="image/*" multiple onchange={handleFileChange} class="hidden" />

  {#if errorMessage}
    <div class="border border-(--color-error-border) bg-(--color-error-bg) p-3 text-sm text-(--color-error-text)" role="alert">{errorMessage}</div>
  {/if}

  <div class="flex flex-wrap items-center gap-2 border border-(--color-border) bg-(--color-bg-alt) p-2">
    <button onclick={() => fileInput?.click()} class="inline-flex items-center gap-1.5 bg-(--color-accent) px-3 py-1.5 text-xs font-medium text-(--color-btn-text) transition-colors hover:bg-(--color-accent-hover)">
      <ImagePlus size={15} /> {hasLayers ? "Add image" : "Open image"}
    </button>
    <span class="h-6 w-px bg-(--color-border)"></span>
    <div class="flex" role="group" aria-label="Tool">
      {#each TOOLS as tool (tool.id)}
        <button
          onclick={() => setDrawTool(tool.id)}
          disabled={!hasLayers}
          aria-pressed={drawTool === tool.id}
          class="-ml-px inline-flex items-center gap-1.5 border border-(--color-border) px-2.5 py-1.5 text-xs font-medium transition-colors first:ml-0 disabled:cursor-not-allowed disabled:opacity-40 {drawTool === tool.id && hasLayers ? 'bg-(--color-accent) text-(--color-btn-text)' : 'text-(--color-text) hover:bg-(--color-bg)'}"
        >
          <tool.icon size={14} /> <span class="max-sm:hidden">{tool.label}</span>
        </button>
      {/each}
    </div>
    <button onclick={addTextAnnotation} disabled={!hasLayers} class={BUTTON}><Type size={14} /> Text</button>
    <button onclick={() => addEffectPatch("blur")} disabled={!hasLayers} class={BUTTON}><Grid2x2 size={14} /> Blur</button>
    <button onclick={() => addEffectPatch("crystal")} disabled={!hasLayers} class={BUTTON}><Gem size={14} /> Glass</button>
    <span class="flex-1"></span>
    <button onclick={undo} disabled={!canUndo} class={BUTTON} aria-label="Undo" title="Undo (Ctrl+Z)"><Undo2 size={15} /></button>
    <button onclick={redo} disabled={!canRedo} class={BUTTON} aria-label="Redo" title="Redo (Ctrl+Shift+Z)"><Redo2 size={15} /></button>
    <button onclick={clearAll} disabled={!hasLayers} class={BUTTON}>Clear</button>
  </div>

  {#if drawTool === "crop" && hasLayers}
    <div class="flex flex-wrap items-center gap-3 border border-(--color-border) bg-(--color-bg-alt) px-3 py-2 text-xs text-(--color-text-muted)">
      <span>{cropRect ? `${Math.round(cropRect.width)} × ${Math.round(cropRect.height)} px` : "Drag over the area to keep. Hold Shift for a square."}</span>
      <span class="flex-1"></span>
      <button onclick={() => setDrawTool("select")} class={BUTTON}>Cancel</button>
      <button onclick={applyCrop} disabled={!cropRect} class="bg-(--color-accent) px-3 py-1.5 font-medium text-(--color-btn-text) disabled:opacity-40">Apply crop</button>
    </div>
  {:else if isDrawingMode && hasLayers}
    <div class="flex flex-wrap items-center gap-3 border border-(--color-border) bg-(--color-bg-alt) px-3 py-2 text-xs text-(--color-text-muted)">
      <label class="flex items-center gap-2">Color
        <input type="color" value={drawTool === "pen" ? penColor : highlighterColor} oninput={(e) => updateDrawColor(e.currentTarget.value)} class="h-7 w-10 cursor-pointer border border-(--color-border) bg-(--color-bg)" />
      </label>
      <label class="flex items-center gap-2">Size {drawTool === "pen" ? penWidth : highlighterWidth}px
        <input type="range" min="2" max="64" value={drawTool === "pen" ? penWidth : highlighterWidth} oninput={(e) => updateDrawWidth(e.currentTarget.valueAsNumber)} class="w-32 accent-(--color-accent)" />
      </label>
    </div>
  {/if}

  <div class="flex min-h-0 min-w-0 flex-1 flex-col gap-3 lg:flex-row">
    <div class="flex min-w-0 flex-1 flex-col">
      <div class="checkerboard editor-viewport relative overflow-auto overscroll-contain border border-(--color-border)" bind:clientWidth={viewportWidth} bind:clientHeight={viewportHeight}>
        {#if !hasLayers}
          <button onclick={() => fileInput?.click()} class="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-(--color-bg-alt) p-6 text-center text-(--color-text-muted) hover:text-(--color-text)">
            <ImagePlus size={28} strokeWidth={1.5} />
            <span class="text-sm font-medium text-(--color-text)">Drop an image, paste it, or click to open</span>
            <span class="text-xs">Images stay on your device.</span>
          </button>
        {:else}
        <div class="flex min-h-full min-w-max items-center justify-center p-7">
          <div class="relative shrink-0" style={getFrameShellStyle()}>
            <div
              bind:this={frameElement}
              role="presentation"
              onpointerdown={startDrawing}
              class={`absolute left-0 top-0 shrink-0 shadow-xl origin-top-left overflow-visible ${getBackgroundFill() ? "" : "checkerboard"} ${isDrawingMode ? "cursor-crosshair touch-none" : ""} ${drawTool === "crop" ? "crop-frame" : ""}`}
              style={getFrameStyle()}
              onclick={() => {
                if (!isDrawingMode) selectedLayerId = null;
              }}
            >

            {#each layers as layer (layer.id)}
              {#if layer.visible}
                <div
                  role="presentation"
                  onpointerdown={(e) => startLayerDrag(e, layer.id, "move")}
                  onclick={(e) => e.stopPropagation()}
                  class={`absolute select-none touch-none ${selectedLayerId === layer.id ? "z-20" : "z-10"} ${isDrawingMode ? "pointer-events-none" : ""}`}
                  style={getLayerStyle(layer)}
                  title={layer.name}
                >
                  {#if layer.kind === "effect"}
                    {#if effectPreviews[layer.id]}
                      <div class="h-full w-full overflow-hidden pointer-events-none" style={getEffectPreviewStyle(layer)}></div>
                    {:else}
                      <div class="flex h-full w-full items-center justify-center overflow-hidden text-[11px] font-mono uppercase tracking-wider text-white/90 shadow-inner pointer-events-none" style={getEffectLayerStyle(layer)}>
                        {layer.effectKind === "crystal" ? "Crystal Glass" : "Blur"}
                      </div>
                    {/if}
                  {:else}
                    <img
                      src={layer.src}
                      alt={layer.name}
                      draggable="false"
                      class="block w-full h-full pointer-events-none"
                      style:transform={layer.flipX ? "scaleX(-1)" : null}
                    />
                  {/if}

                  {#if selectedLayerId === layer.id}
                    <div class="absolute inset-0 pointer-events-none" style="outline: calc(var(--ui) * 2px) solid #3b82f6"></div>
                    <span
                      role="presentation"
                      onpointerdown={(e) => startLayerDrag(e, layer.id, "rotate")}
                      class="absolute left-1/2 top-0 h-4 w-4 cursor-grab rounded-full border-2 border-white bg-blue-500 shadow"
                      style="transform: translate(-50%, calc(var(--ui) * 28px)) scale(var(--ui)); transform-origin: top;"
                      title="Rotate. Hold Shift for 15° steps."
                    ></span>
                    {#each LAYER_SCALE_HANDLES as handle}
                      <span
                        role="presentation"
                        onpointerdown={(e) => startLayerDrag(e, layer.id, "scale", handle)}
                        class={`absolute w-4 h-4 border-2 border-white bg-blue-500 shadow ${LAYER_HANDLE_CLASSES[handle]}`}
                        style="scale: var(--ui)"
                        title="Corners keep proportions, sides stretch. Hold Shift for the opposite."
                      ></span>
                    {/each}
                  {/if}
                </div>
              {/if}
            {/each}

              {#if activeDrawing}
                <svg class="absolute inset-0 z-30 pointer-events-none overflow-visible" viewBox={`0 0 ${canvasWidth} ${canvasHeight}`}>
                  <path
                    d={getDrawingPath(activeDrawing.points)}
                    fill="none"
                    stroke={activeDrawing.color}
                    stroke-width={activeDrawing.strokeWidth}
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    opacity={activeDrawing.tool === "highlighter" ? 0.58 : 1}
                  />
                </svg>
              {/if}

              {#if cropRect}
                <div
                  class="crop-box absolute z-40 pointer-events-none"
                  style={`left: ${cropRect.x}px; top: ${cropRect.y}px; width: ${cropRect.width}px; height: ${cropRect.height}px;`}
                ></div>
              {/if}
              <div class="absolute inset-0 z-40 pointer-events-none" style="outline: calc(var(--ui) * 1px) solid var(--color-text-light); box-shadow: 0 0 0 99999px color-mix(in srgb, var(--color-bg) 70%, transparent)"></div>

              {#if hasLayers && !selectedLayerId && !isDrawingMode}
              {#each FRAME_HANDLES as handle}
                <span
                  role="presentation"
                  onpointerdown={(e) => startCanvasResize(e, handle)}
                  class={`absolute z-50 border-2 border-white bg-(--color-text) shadow dark:border-black ${FRAME_HANDLE_CLASSES[handle]}`}
                  style="scale: var(--ui)"
                  title={resizeMode === "image" ? "Resize the image" : "Resize the canvas"}
                ></span>
              {/each}
              {/if}
            </div>
          </div>
        </div>
        {/if}
      </div>
      {#if hasLayers}
        <div class="mt-2 flex flex-wrap items-center justify-between gap-3 text-xs text-(--color-text-muted)">
          <span>{canvasWidth} × {canvasHeight} px</span>
          <span class="flex items-center gap-1">
            <button onclick={() => zoomBy(0.8)} class={BUTTON} aria-label="Zoom out"><Minus size={13} /></button>
            <span class="w-12 text-center font-mono">{Math.round(previewScale * 100)}%</span>
            <button onclick={() => zoomBy(1.25)} class={BUTTON} aria-label="Zoom in"><Plus size={13} /></button>
            <button onclick={fitZoom} disabled={manualZoom === null} class={BUTTON}>Fit</button>
            <button onclick={() => setZoom(1)} disabled={previewScale === 1} class={BUTTON}>100%</button>
          </span>
        </div>
      {/if}
    </div>

    <aside class="flex min-h-0 shrink-0 flex-col gap-3 lg:w-72 lg:overflow-y-auto">
      <section class="border border-(--color-border) bg-(--color-bg-alt) p-3">
        <h2 class="{HEADING} mb-2">Size</h2>
        <div class="flex items-end gap-1.5">
          <label class="min-w-0 flex-1 text-xs text-(--color-text-muted)">Width
            <input type="number" min="1" max={MAX_OUTPUT_SIZE} value={canvasWidth} disabled={!hasLayers} onchange={(e) => { updateCanvasWidth(e.currentTarget.valueAsNumber || canvasWidth); e.currentTarget.value = String(canvasWidth); }} class="{FIELD} mt-1" />
          </label>
          <button onclick={toggleCanvasAspect} aria-pressed={lockCanvasAspect} class="flex h-[2.125rem] w-8 items-center justify-center border border-(--color-border) {lockCanvasAspect ? 'text-(--color-text)' : 'text-(--color-text-light)'} hover:bg-(--color-bg)" title={lockCanvasAspect ? "Proportions are locked" : "Proportions are free"} aria-label="Lock proportions">
            {#if lockCanvasAspect}<Link2 size={15} />{:else}<Link2Off size={15} />{/if}
          </button>
          <label class="min-w-0 flex-1 text-xs text-(--color-text-muted)">Height
            <input type="number" min="1" max={MAX_OUTPUT_SIZE} value={canvasHeight} disabled={!hasLayers} onchange={(e) => { updateCanvasHeight(e.currentTarget.valueAsNumber || canvasHeight); e.currentTarget.value = String(canvasHeight); }} class="{FIELD} mt-1" />
          </label>
        </div>
        <div class="mt-2 grid grid-cols-4 gap-1">
          {#each SCALE_PRESETS as percent (percent)}
            <button disabled={!hasLayers} onclick={() => resizeCanvas((canvasWidth * percent) / 100, (canvasHeight * percent) / 100)} class={BUTTON}>{percent}%</button>
          {/each}
        </div>
        <select disabled={!hasLayers} aria-label="Common sizes" value="" onchange={(e) => { const preset = SIZE_PRESETS[Number(e.currentTarget.value)]; if (preset) applySizePreset(preset.width, preset.height); e.currentTarget.value = ""; }} class="{FIELD} mt-2 text-xs">
          <option value="" disabled>Common sizes…</option>
          {#each SIZE_PRESETS as preset, index (preset.label)}<option value={String(index)}>{preset.label}</option>{/each}
        </select>
        <div class="mt-3 flex flex-col gap-1.5 text-xs text-(--color-text)">
          <label class="flex items-center gap-2"><input type="radio" bind:group={resizeMode} value="image" class="accent-(--color-accent)" /> Resize the image</label>
          <label class="flex items-center gap-2"><input type="radio" bind:group={resizeMode} value="canvas" class="accent-(--color-accent)" /> Change only the canvas</label>
        </div>
        <div class="mt-3 grid grid-cols-3 gap-1">
          <button disabled={!hasLayers} onclick={rotateCanvas} class={BUTTON} title="Rotate 90° clockwise"><RotateCw size={14} /> 90°</button>
          <button disabled={!hasLayers} onclick={() => flipCanvas("horizontal")} class={BUTTON} title="Flip horizontally" aria-label="Flip horizontally"><FlipHorizontal2 size={15} /></button>
          <button disabled={!hasLayers} onclick={() => flipCanvas("vertical")} class={BUTTON} title="Flip vertically" aria-label="Flip vertically"><FlipVertical2 size={15} /></button>
        </div>
      </section>

      <section class="border border-(--color-border) bg-(--color-bg-alt) p-3">
        <div class="mb-2 flex items-baseline justify-between"><h2 class={HEADING}>Export</h2><span class="text-xs text-(--color-text-muted)">{estimate ? `about ${estimate}` : ""}</span></div>
        <div class="grid grid-cols-2 gap-2">
          <label class="text-xs text-(--color-text-muted)">Format
            <select value={outputFormat} onchange={(e) => updateOutputFormat(e.currentTarget.value as OutputFormat)} class="{FIELD} mt-1">
              <option value="png">PNG</option>
              <option value="jpeg">JPEG</option>
              <option value="webp">WebP</option>
            </select>
          </label>
          <label class="text-xs text-(--color-text-muted)">Background
            <select value={backgroundMode} onchange={(e) => updateBackgroundMode(e.currentTarget.value as BackgroundMode)} class="{FIELD} mt-1">
              <option value="transparent">None</option>
              <option value="white">White</option>
              <option value="custom">Color</option>
            </select>
          </label>
        </div>
        {#if backgroundMode === "custom"}
          <input type="color" aria-label="Background color" value={backgroundColor} oninput={(e) => updateBackgroundColor(e.currentTarget.value)} class="mt-2 h-8 w-full cursor-pointer border border-(--color-border) bg-(--color-bg)" />
        {/if}
        {#if outputFormat !== "png"}
          <label class="mt-2 block text-xs text-(--color-text-muted)">Quality {quality}%
            <input type="range" min="1" max="100" value={quality} oninput={(e) => updateQuality(e.currentTarget.valueAsNumber)} class="mt-1 w-full accent-(--color-accent)" />
          </label>
        {/if}
        {#if outputFormat === "jpeg" && backgroundMode === "transparent"}
          <p class="mt-2 text-xs text-(--color-text-muted)">JPEG has no transparency, so empty areas become white.</p>
        {/if}
        <div class="mt-3 grid grid-cols-2 gap-2">
          <button onclick={downloadImage} disabled={!hasLayers || isExporting} class="inline-flex items-center justify-center gap-1.5 bg-(--color-accent) px-3 py-2 text-xs font-medium text-(--color-btn-text) transition-colors hover:bg-(--color-accent-hover) disabled:cursor-not-allowed disabled:opacity-40"><Download size={14} /> {outputAction === "download" ? "Saving…" : "Download"}</button>
          <button onclick={copyImageToClipboard} disabled={!hasLayers || isExporting} class={BUTTON}><Copy size={14} /> {outputAction === "copy" ? "Copying…" : "Copy"}</button>
        </div>
      </section>

      {#if hasLayers}
        <section class="border border-(--color-border) bg-(--color-bg-alt) p-3">
          <div class="mb-2 flex items-center justify-between">
            <h2 class={HEADING}>Layers</h2>
            {#if selectedLayerId}<button onclick={deselectLayer} class="text-xs text-(--color-text-muted) hover:text-(--color-text)">Deselect</button>{/if}
          </div>
          <div class="flex flex-col gap-2 max-h-72 overflow-auto">
            {#each layers.slice().reverse() as layer (layer.id)}
                <button
                  type="button"
                  draggable="true"
                  onclick={() => selectedLayerId = layer.id}
                  ondragstart={(e) => startLayerListDrag(e, layer.id)}
                  ondragover={(e) => handleLayerListDragOver(e, layer.id)}
                  ondrop={(e) => handleLayerListDrop(e, layer.id)}
                  ondragend={clearLayerListDrag}
                  class={`relative flex items-center gap-2 p-2 border text-left transition-colors ${selectedLayerId === layer.id ? "border-(--color-accent) bg-(--color-bg)" : "border-(--color-border) hover:bg-(--color-bg)"} ${layerListDragId === layer.id ? "opacity-50" : ""}`}
                >
                {#if layerListDropId === layer.id && layerListDragId !== layer.id}
                  <span class={`absolute left-0 right-0 h-0.5 bg-(--color-accent) ${layerListDropPosition === "before" ? "-top-1" : "-bottom-1"}`}></span>
                {/if}
                <span class="text-[10px] leading-none text-(--color-text-muted) cursor-grab" title="Drag to reorder">
                  ::::
                </span>
                {#if layer.kind === "effect"}
                  <span class="flex w-9 h-9 items-center justify-center border border-(--color-border) bg-blue-500/20 text-[9px] text-(--color-text-muted)">
                    FX
                  </span>
                {:else}
                  <img src={layer.src} alt="" draggable="false" class="w-9 h-9 object-cover border border-(--color-border)" />
                {/if}
                <span class="min-w-0 flex-1">
                  <span class="block text-xs text-(--color-text) truncate">{layer.name}</span>
                  <span class="block text-[11px] text-(--color-text-muted)">{getLayerTypeLabel(layer)} · {getLayerMeta(layer)}</span>
                </span>
                {#if !layer.visible}<EyeOff size={14} class="text-(--color-text-muted)" />{/if}
              </button>
            {/each}
          </div>
        </section>
      {/if}

      {#if selectedLayer}
        <section class="border border-(--color-border) bg-(--color-bg-alt) p-3">
          <div class="mb-3 flex items-center gap-1">
            <h2 class="{HEADING} min-w-0 flex-1 truncate">{getLayerTypeLabel(selectedLayer)}</h2>
            <button onclick={() => updateSelectedLayer({ visible: !selectedLayer.visible })} class="p-1 text-(--color-text-muted) hover:text-(--color-text)" title={selectedLayer.visible ? "Hide" : "Show"} aria-label={selectedLayer.visible ? "Hide layer" : "Show layer"}>{#if selectedLayer.visible}<Eye size={15} />{:else}<EyeOff size={15} />{/if}</button>
            <button onclick={duplicateSelectedLayer} class="p-1 text-(--color-text-muted) hover:text-(--color-text)" title="Duplicate" aria-label="Duplicate layer"><Copy size={15} /></button>
            <button onclick={() => removeLayer(selectedLayer.id)} class="p-1 text-(--color-text-muted) hover:text-(--color-error-text)" title="Delete" aria-label="Delete layer"><Trash2 size={15} /></button>
          </div>
          {#if selectedLayer.kind === "text"}
            <div class="mb-3 p-3 border border-(--color-border) bg-(--color-bg)">
              <span class="text-xs uppercase tracking-wider text-(--color-text-light) font-medium mb-2 block">
                Annotation
              </span>
              <label class="text-xs text-(--color-text-muted) mb-1 block">Text</label>
              <textarea value={selectedLayer.text || ""} oninput={(e) => updateSelectedGeneratedLayer({ text: (e.target as HTMLTextAreaElement).value }, "text")} class="w-full min-h-20 px-3 py-2 border border-(--color-border) bg-(--color-bg-alt) text-(--color-text) text-sm resize-y focus:outline-none focus:border-(--color-accent)"></textarea>

              <div class="mt-3">
                <label class="text-xs text-(--color-text-muted) mb-1 block">Font Size: {selectedLayer.fontSize ?? 24}px</label>
                <input type="range" min="10" max="120" value={selectedLayer.fontSize ?? 24} oninput={(e) => updateSelectedGeneratedLayer({ fontSize: clampInteger(parseFloat((e.target as HTMLInputElement).value) || 10, 10, 120) }, "font-size")} class="w-full accent-(--color-accent)" />
              </div>

              <div class="grid grid-cols-2 gap-2 mt-3">
                <label class="text-xs text-(--color-text-muted)">
                  Text
                  <input type="color" value={selectedLayer.color || "#ffffff"} oninput={(e) => updateSelectedGeneratedLayer({ color: (e.target as HTMLInputElement).value }, "text-color")} class="mt-1 h-9 w-full border border-(--color-border) bg-(--color-bg) cursor-pointer" />
                </label>
                <label class="text-xs text-(--color-text-muted)">
                  Stroke
                  <input type="color" value={selectedLayer.strokeColor || "#111827"} oninput={(e) => updateSelectedGeneratedLayer({ strokeColor: (e.target as HTMLInputElement).value }, "text-stroke")} class="mt-1 h-9 w-full border border-(--color-border) bg-(--color-bg) cursor-pointer" />
                </label>
              </div>
            </div>
          {/if}

          {#if selectedLayer.kind === "effect"}
            <div class="mb-3 p-3 border border-(--color-border) bg-(--color-bg)">
              <span class="text-xs uppercase tracking-wider text-(--color-text-light) font-medium mb-2 block">
                {selectedLayer.effectKind === "crystal" ? (selectedLayer.effectColorful ? "Stained Glass Patch" : "Crystal Glass Patch") : "Blur Patch"}
              </span>
              <label class="text-xs text-(--color-text-muted) mb-1 block">
                {selectedLayer.effectKind === "crystal" ? "Facet Size" : "Blur Radius"}: {selectedLayer.effectStrength ?? 12}px
              </label>
              <input type="range" min="2" max="80" value={selectedLayer.effectStrength ?? 12} oninput={(e) => updateSelectedLayer({ effectStrength: clampInteger(parseFloat((e.target as HTMLInputElement).value) || 2, 2, 80) }, true, "effect-strength")} class="w-full accent-(--color-accent)" />
              {#if selectedLayer.effectKind === "crystal"}
                <label class="text-xs text-(--color-text-muted) mt-3 mb-1 block">
                  Glass Blur: {selectedLayer.effectBlur ?? 2}px
                </label>
                <input type="range" min="0" max="16" step="0.5" value={selectedLayer.effectBlur ?? 2} oninput={(e) => updateSelectedLayer({ effectBlur: clampNumber(parseFloat((e.target as HTMLInputElement).value) || 0, 0, 16) }, true, "effect-blur")} class="w-full accent-(--color-accent)" />
                <label class="text-xs text-(--color-text-muted) mt-3 mb-1 block">
                  {selectedLayer.effectColorful ? "Lead (border)" : "Border"}: {(selectedLayer.effectBorder ?? 1) === 0 ? "none" : `${selectedLayer.effectBorder ?? 1}px`}
                </label>
                <input type="range" min="0" max="6" step="1" value={selectedLayer.effectBorder ?? 1} oninput={(e) => updateSelectedLayer({ effectBorder: clampInteger(parseFloat((e.target as HTMLInputElement).value) || 0, 0, 6) }, true, "effect-border")} class="w-full accent-(--color-accent)" />
                <label class="mt-3 flex items-center gap-2 text-xs text-(--color-text)">
                  <input type="checkbox" checked={selectedLayer.effectColorful ?? false} onchange={(e) => updateSelectedLayer({ effectColorful: (e.target as HTMLInputElement).checked })} class="accent-(--color-accent)" />
                  Stained glass (colorful vitray)
                </label>
              {/if}
              <p class="mt-2 text-xs text-(--color-text-muted)">
                This patch masks everything below it during export, so it can hide faces, keys, emails, or UI secrets without changing the source image layer.
              </p>
            </div>
          {/if}

          <div class="grid grid-cols-2 gap-2 text-xs text-(--color-text-muted)">
            <label>X<input type="number" value={Math.round(selectedLayer.x)} onchange={(e) => updateSelectedLayer({ x: e.currentTarget.valueAsNumber || 0 }, true, "layer-x")} class="{FIELD} mt-1" /></label>
            <label>Y<input type="number" value={Math.round(selectedLayer.y)} onchange={(e) => updateSelectedLayer({ y: e.currentTarget.valueAsNumber || 0 }, true, "layer-y")} class="{FIELD} mt-1" /></label>
            <label>Scale %<input type="number" min="2" max="2000" value={Math.round(selectedLayer.scale * 100)} onchange={(e) => {
              const nextScale = clampNumber((e.currentTarget.valueAsNumber || 100) / 100, MIN_LAYER_SCALE, MAX_LAYER_SCALE);
              updateSelectedLayer({ scale: nextScale, scaleY: nextScale }, true, "scale");
            }} class="{FIELD} mt-1" /></label>
            <label>Rotation °<input type="number" value={Math.round(selectedLayer.rotation)} onchange={(e) => updateSelectedLayer({ rotation: normalizeRotation(e.currentTarget.valueAsNumber || 0) }, true, "rotation")} class="{FIELD} mt-1" /></label>
          </div>
          <label class="mt-3 block text-xs text-(--color-text-muted)">Opacity {Math.round(selectedLayer.opacity * 100)}%
            <input type="range" min="0" max="100" value={selectedLayer.opacity * 100} oninput={(e) => updateSelectedLayer({ opacity: clampNumber(e.currentTarget.valueAsNumber / 100, 0, 1) }, true, "opacity")} class="mt-1 w-full accent-(--color-accent)" />
          </label>
          <div class="mt-3 grid grid-cols-2 gap-1">
            <button onclick={resetSelectedLayer} class={BUTTON}>Fit center</button>
            <button onclick={() => updateSelectedLayer({ rotation: normalizeRotation(selectedLayer.rotation + 90) })} class={BUTTON}>Rotate 90°</button>
            <button onclick={() => moveLayer(selectedLayer.id, "up")} class={BUTTON}>Forward</button>
            <button onclick={() => moveLayer(selectedLayer.id, "down")} class={BUTTON}>Backward</button>
          </div>
        </section>
      {/if}
    </aside>
  </div>
</div>

<style>
  .editor-viewport {
    height: clamp(300px, 55vh, 720px);
  }

  @media (min-width: 1024px) {
    .editor-viewport {
      height: auto;
      min-height: 320px;
      flex: 1;
    }
  }

  .crop-box {
    outline: calc(var(--ui) * 2px) solid #3b82f6;
    box-shadow: 0 0 0 99999px rgb(0 0 0 / 50%);
  }

  .crop-frame {
    overflow: clip;
  }

  .checkerboard {
    background-color: var(--color-bg-alt);
    background-image:
      linear-gradient(45deg, rgb(128 128 128 / 16%) 25%, transparent 25%),
      linear-gradient(-45deg, rgb(128 128 128 / 16%) 25%, transparent 25%),
      linear-gradient(45deg, transparent 75%, rgb(128 128 128 / 16%) 75%),
      linear-gradient(-45deg, transparent 75%, rgb(128 128 128 / 16%) 75%);
    background-position: 0 0, 0 8px, 8px -8px, -8px 0;
    background-size: 16px 16px;
  }
</style>
