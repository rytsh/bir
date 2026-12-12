<script lang="ts">
  import { Box, Camera, Download, FolderOpen, Grid3x3, Maximize, Pause, Play, RotateCcw, Scan, Sun } from "@lucide/svelte";
  import type * as THREEType from "three";
  import ToolWorkbench from "../ui/ToolWorkbench.svelte";
  import { ACCEPT, MODEL_FORMATS, formatCount, formatForFile, pickMainFile, type ModelStats } from "../../lib/model-formats.ts";
  import { downloadBlob, errorMessage, formatBytes } from "../../lib/workbench.ts";

  type Shading = "standard" | "wireframe" | "normals" | "clay";
  type Background = "studio" | "light" | "dark" | "transparent";
  interface Outline { id: number; name: string; type: string; depth: number; visible: boolean }

  let container = $state<HTMLDivElement>();
  let fileInput = $state<HTMLInputElement>();
  let dragging = $state(false);
  let error = $state<string>("");
  let status = $state<string>("");
  let loading = $state<boolean>(false);
  let fileInfo = $state<{ name: string; size: number; format: string } | null>(null);
  let stats = $state<ModelStats | null>(null);
  let size = $state<{ x: number; y: number; z: number } | null>(null);
  let missing = $state<string[]>([]);
  let warnings = $state<string[]>([]);
  let outline = $state<Outline[]>([]);
  let animations = $state<string[]>([]);
  let animationIndex = $state<number>(0);
  let playing = $state<boolean>(true);
  let shading = $state<Shading>("standard");
  let background = $state<Background>("studio");
  let showGrid = $state<boolean>(true);
  let showAxes = $state<boolean>(false);
  let showBounds = $state<boolean>(false);
  let autoRotate = $state<boolean>(false);
  let upAxis = $state<"Y" | "Z">("Y");
  let exposure = $state<number>(1);
  let pointSize = $state<number>(1);
  let hasPoints = $state<boolean>(false);
  let supported = $state<boolean>(true);
  let ready = $state(false);
  let showFormats = $state<boolean>(false);
  let exporting = $state(false);
  const canOpenFile = $derived(ready && !loading && !exporting);
  let disposed = false;

  let THREE: typeof THREEType;
  let renderer: THREEType.WebGLRenderer | null = null;
  let scene: THREEType.Scene;
  let camera: THREEType.PerspectiveCamera;
  let controls: import("three/examples/jsm/controls/OrbitControls.js").OrbitControls;
  let root: THREEType.Group;
  let model = $state.raw<THREEType.Object3D | null>(null);
  let grid: THREEType.GridHelper | null = null;
  let axes: THREEType.AxesHelper | null = null;
  let bounds: THREEType.Box3Helper | null = null;
  let mixer: THREEType.AnimationMixer | null = null;
  let clips: THREEType.AnimationClip[] = [];
  let timer: THREEType.Timer;
  let originalMaterials = new Map<THREEType.Object3D, THREEType.Material | THREEType.Material[]>();
  let outlineObjects = new Map<number, THREEType.Object3D>();
  let frame = 0;
  let needsRender = true;

  const BACKGROUNDS: Record<Background, number | null> = { studio: 0x2b2f36, light: 0xf2f3f5, dark: 0x0d0e10, transparent: null };

  async function init(target: HTMLDivElement, signal: AbortSignal): Promise<void> {
    THREE = await import("three");
    const { OrbitControls } = await import("three/examples/jsm/controls/OrbitControls.js");
    const { RoomEnvironment } = await import("three/examples/jsm/environments/RoomEnvironment.js");
    if (signal.aborted) return;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    } catch {
      supported = false;
      error = "WebGL is not available, so 3D models cannot be shown. Enable hardware acceleration in your browser settings.";
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    target.append(renderer.domElement);
    scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    const environmentTarget = pmrem.fromScene(room, 0.04);
    signal.addEventListener("abort", () => environmentTarget.dispose(), { once: true });
    room.dispose();
    pmrem.dispose();
    scene.environment = environmentTarget.texture;
    const hemisphere = new THREE.HemisphereLight(0xffffff, 0x444444, 0.6);
    const sun = new THREE.DirectionalLight(0xffffff, 1.2);
    sun.position.set(3, 6, 4);
    scene.add(hemisphere, sun);
    camera = new THREE.PerspectiveCamera(45, 1, 0.01, 1000);
    camera.position.set(3, 2, 4);
    controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.addEventListener("change", () => (needsRender = true));
    root = new THREE.Group();
    scene.add(root);
    timer = new THREE.Timer();
    resize();
    applyBackground();
    const loop = (): void => {
      frame = requestAnimationFrame(loop);
      timer.update();
      const delta = timer.getDelta();
      const moving = controls.update();
      if (mixer && playing) {
        mixer.update(delta);
        needsRender = true;
      }
      if (moving || autoRotate || needsRender) {
        renderer!.render(scene, camera);
        needsRender = false;
      }
    };
    loop();
    ready = true;
  }

  function resize(): void {
    if (!renderer || !container) return;
    const width = container.clientWidth;
    const height = container.clientHeight;
    renderer.setSize(width, height, false);
    camera.aspect = width / Math.max(height, 1);
    camera.updateProjectionMatrix();
    needsRender = true;
  }

  $effect(() => {
    const target = container;
    if (!target) return;
    const controller = new AbortController();
    void init(target, controller.signal).catch((issue: unknown) => {
      if (!controller.signal.aborted) error = `Could not start the viewer: ${errorMessage(issue)}`;
    });
    const observer = new ResizeObserver(resize);
    observer.observe(target);
    return () => {
      disposed = true;
      controller.abort();
      observer.disconnect();
      cancelAnimationFrame(frame);
      clearModel();
      clearHelpers();
      controls?.dispose();
      renderer?.dispose();
      renderer?.forceContextLoss();
    };
  });

  function applyBackground(): void {
    if (!renderer || !scene) return;
    const color = BACKGROUNDS[background];
    scene.background = color === null ? null : new THREE.Color(color);
    needsRender = true;
    updateHelpers();
  }

  $effect(() => {
    void background;
    applyBackground();
  });

  $effect(() => {
    if (!renderer) return;
    renderer.toneMappingExposure = exposure;
    needsRender = true;
  });

  $effect(() => {
    if (!controls) return;
    controls.autoRotate = autoRotate;
    controls.autoRotateSpeed = 1.5;
  });

  $effect(() => {
    void [showGrid, showAxes, showBounds];
    updateHelpers();
  });

  $effect(() => {
    void shading;
    applyShading();
  });

  $effect(() => {
    void pointSize;
    model?.traverse((object) => {
      const material = (object as THREEType.Points).material as THREEType.PointsMaterial | undefined;
      if ((object as THREEType.Points).isPoints && material) {
        material.size = (material.userData.baseSize ?? material.size) * pointSize;
        material.needsUpdate = true;
      }
    });
    needsRender = true;
  });

  $effect(() => {
    void upAxis;
    applyUpAxis();
  });

  $effect(() => {
    void [animationIndex, animations];
    playClip();
  });

  function modelBox(): THREEType.Box3 {
    return new THREE.Box3().setFromObject(root, true);
  }

  function updateHelpers(): void {
    if (!scene) return;
    clearHelpers();
    const box = model ? modelBox() : new THREE.Box3(new THREE.Vector3(-1, 0, -1), new THREE.Vector3(1, 1, 1));
    const sizeVector = box.getSize(new THREE.Vector3());
    const span = Math.max(sizeVector.x, sizeVector.z, 0.001);
    if (showGrid) {
      const step = 10 ** Math.floor(Math.log10(span / 2));
      const gridSize = Math.ceil((span * 2.5) / step) * step;
      const dark = background !== "light";
      grid = new THREE.GridHelper(gridSize, Math.round(gridSize / step), dark ? 0x5c6370 : 0x9aa0a6, dark ? 0x3a3f47 : 0xd5d8dc);
      grid.position.y = box.min.y;
      grid.position.x = (box.min.x + box.max.x) / 2;
      grid.position.z = (box.min.z + box.max.z) / 2;
      scene.add(grid);
    }
    if (showAxes) {
      axes = new THREE.AxesHelper(Math.max(sizeVector.length() * 0.6, 0.1));
      axes.position.copy(box.min);
      scene.add(axes);
    }
    if (showBounds && model) {
      bounds = new THREE.Box3Helper(box, 0xf5a524);
      scene.add(bounds);
    }
    needsRender = true;
  }

  function clearHelpers(): void {
    for (const helper of [grid, axes, bounds]) {
      if (!helper) continue;
      helper.removeFromParent();
      helper.geometry.dispose();
      (helper.material as THREEType.Material).dispose();
    }
    grid = axes = bounds = null;
  }

  function frameModel(): void {
    if (!model || !camera) return;
    const box = modelBox();
    if (box.isEmpty()) return;
    const center = box.getCenter(new THREE.Vector3());
    const radius = box.getBoundingSphere(new THREE.Sphere()).radius || 1;
    const vertical = THREE.MathUtils.degToRad(camera.fov / 2);
    const angle = Math.min(vertical, Math.atan(Math.tan(vertical) * camera.aspect));
    const distance = radius / Math.sin(angle);
    const direction = new THREE.Vector3(0.9, 0.6, 1.1).normalize();
    camera.position.copy(center).addScaledVector(direction, distance * 1.05);
    camera.near = Math.max(distance / 1000, 1e-4);
    camera.far = distance * 100;
    camera.updateProjectionMatrix();
    controls.target.copy(center);
    controls.maxDistance = distance * 20;
    controls.update();
    needsRender = true;
  }

  function setView(view: "front" | "top" | "right" | "iso"): void {
    if (!model) return;
    const box = modelBox();
    const center = box.getCenter(new THREE.Vector3());
    const distance = camera.position.distanceTo(controls.target);
    const directions = { front: [0, 0, 1], top: [0, 1, 0.0001], right: [1, 0, 0], iso: [0.9, 0.6, 1.1] } as const;
    camera.position.copy(center).addScaledVector(new THREE.Vector3(...directions[view]).normalize(), distance);
    controls.target.copy(center);
    controls.update();
    needsRender = true;
  }

  function applyUpAxis(): void {
    if (!root) return;
    root.rotation.set(upAxis === "Z" ? -Math.PI / 2 : 0, 0, 0);
    root.updateMatrixWorld(true);
    if (model) {
      measure();
      updateHelpers();
      frameModel();
    }
  }

  function applyShading(): void {
    if (!model) return;
    model.traverse((object) => {
      const mesh = object as THREEType.Mesh;
      if (!mesh.isMesh) return;
      const original = originalMaterials.get(mesh) ?? mesh.material;
      originalMaterials.set(mesh, original);
      const disposeCurrent = (): void => {
        const current = mesh.material;
        if (current !== original) (Array.isArray(current) ? current : [current]).forEach((material) => material.dispose());
      };
      disposeCurrent();
      if (shading === "standard") mesh.material = original;
      else {
        const make = (source: THREEType.Material): THREEType.Material => {
          if (shading === "normals") return new THREE.MeshNormalMaterial({ side: THREE.DoubleSide });
          if (shading === "clay") return new THREE.MeshStandardMaterial({ color: 0xc9c2b8, roughness: 0.9, side: THREE.DoubleSide });
          void source;
          return new THREE.MeshBasicMaterial({ color: background === "light" ? 0x1a1a1a : 0xe6e6e6, wireframe: true });
        };
        mesh.material = Array.isArray(original) ? original.map(make) : make(original);
      }
    });
    needsRender = true;
  }

  function measure(): void {
    if (!model) return;
    const box = modelBox();
    const vector = box.getSize(new THREE.Vector3());
    size = { x: vector.x, y: vector.y, z: vector.z };
  }

  function collectStats(object: THREEType.Object3D, clipCount: number): ModelStats {
    const materials = new Set<THREEType.Material>();
    const textures = new Set<THREEType.Texture>();
    const result: ModelStats = { meshes: 0, triangles: 0, vertices: 0, points: 0, lines: 0, materials: 0, textures: 0, animations: clipCount };
    object.traverse((child) => {
      const geometry = (child as THREEType.Mesh).geometry as THREEType.BufferGeometry | undefined;
      const count = geometry?.getAttribute("position")?.count ?? 0;
      const instances = (child as THREEType.InstancedMesh).isInstancedMesh ? (child as THREEType.InstancedMesh).count : 1;
      if ((child as THREEType.Mesh).isMesh) {
        result.meshes++;
        result.vertices += count * instances;
        result.triangles += ((geometry?.index ? geometry.index.count : count) / 3) * instances;
      } else if ((child as THREEType.Points).isPoints) {
        result.points += count;
      } else if ((child as THREEType.Line).isLine) {
        result.lines += count;
      }
      const material = (child as THREEType.Mesh).material;
      for (const item of Array.isArray(material) ? material : material ? [material] : []) {
        materials.add(item);
        for (const value of Object.values(item)) if ((value as THREEType.Texture)?.isTexture) textures.add(value as THREEType.Texture);
      }
    });
    result.materials = materials.size;
    result.textures = textures.size;
    result.triangles = Math.round(result.triangles);
    return result;
  }

  function buildOutline(object: THREEType.Object3D): Outline[] {
    const items: Outline[] = [];
    outlineObjects = new Map();
    const walk = (node: THREEType.Object3D, depth: number): void => {
      if (items.length >= 500) return;
      if (depth > 0) {
        items.push({ id: node.id, name: node.name || "(unnamed)", type: node.type, depth: depth - 1, visible: node.visible });
        outlineObjects.set(node.id, node);
      }
      node.children.forEach((child) => walk(child, depth + 1));
    };
    walk(object, 0);
    return items;
  }

  function toggleVisible(id: number): void {
    const node = outlineObjects.get(id);
    if (!node) return;
    node.visible = !node.visible;
    outline = outline.map((item) => (item.id === id ? { ...item, visible: node.visible } : item));
    needsRender = true;
  }

  function clearModel(): void {
    mixer?.stopAllAction();
    mixer = null;
    if (!model) return;
    disposeModel(model, originalMaterials);
    root.remove(model);
    model = null;
    originalMaterials.clear();
  }

  function disposeModel(object: THREEType.Object3D, originals = new Map<THREEType.Object3D, THREEType.Material | THREEType.Material[]>()): void {
    object.traverse((object) => {
      const mesh = object as THREEType.Mesh;
      mesh.geometry?.dispose();
      const original = originals.get(mesh);
      const materials = [mesh.material, original].flat().filter(Boolean) as THREEType.Material[];
      for (const material of new Set(materials)) {
        for (const value of Object.values(material)) if ((value as THREEType.Texture)?.isTexture) (value as THREEType.Texture).dispose();
        material.dispose?.();
      }
    });
  }

  function playClip(): void {
    if (!mixer || !clips.length) return;
    mixer.stopAllAction();
    const clip = clips[animationIndex];
    if (clip) mixer.clipAction(clip).reset().play();
    needsRender = true;
  }

  async function open(files: File[]): Promise<void> {
    if (loading || exporting) return;
    if (!renderer) {
      error = supported ? "The viewer is still starting. Try again in a moment." : error;
      return;
    }
    const { main, companions } = pickMainFile(files);
    if (!main) {
      error = files.length ? `None of these files is a supported 3D model. Supported: ${MODEL_FORMATS.map((format) => format.extensions[0]).join(", ")}.` : "";
      return;
    }
    error = "";
    loading = true;
    status = "";
    try {
      const { loadModel } = await import("../../lib/model-loaders.ts");
      const loaded = await loadModel({
        file: main,
        companions,
        renderer,
        onProgress: (message) => (status = message),
        onResourcesChanged: () => (needsRender = true),
      });
      const loadedStats = collectStats(loaded.object, loaded.animations.length);
      if (disposed || !(loadedStats.vertices || loadedStats.points || loadedStats.lines)) {
        disposeModel(loaded.object);
        if (disposed) return;
        throw new Error("No displayable geometry was found in the file.");
      }
      clearModel();
      model = loaded.object;
      root.add(model);
      clips = loaded.animations;
      animations = clips.map((clip, index) => clip.name || `Animation ${index + 1}`);
      animationIndex = 0;
      if (clips.length) {
        mixer = new THREE.AnimationMixer(model);
        playClip();
      }
      upAxis = loaded.upAxis ?? "Y";
      root.rotation.set(upAxis === "Z" ? -Math.PI / 2 : 0, 0, 0);
      root.updateMatrixWorld(true);
      hasPoints = false;
      model.traverse((object) => {
        const material = (object as THREEType.Points).material as THREEType.PointsMaterial;
        if ((object as THREEType.Points).isPoints && material) {
          hasPoints = true;
          material.userData.baseSize = material.size;
        }
      });
      pointSize = 1;
      fileInfo = { name: main.name, size: main.size, format: formatForFile(main.name)?.label ?? "" };
      stats = loadedStats;
      missing = loaded.missing;
      warnings = loaded.warnings;
      outline = buildOutline(model);
      shading = "standard";
      measure();
      updateHelpers();
      frameModel();
      status = companions.length ? `Loaded with ${companions.length} extra ${companions.length === 1 ? "file" : "files"}.` : "";
    } catch (issue) {
      error = `Could not open ${main.name}: ${errorMessage(issue)}`;
    } finally {
      loading = false;
    }
  }

  function chooseFiles(event: Event): void {
    const input = event.currentTarget as HTMLInputElement;
    const files = Array.from(input.files ?? []);
    input.value = "";
    if (canOpenFile && files.length) void open(files);
  }

  function dragFiles(event: DragEvent): void {
    if (!event.dataTransfer?.types.includes("Files")) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = canOpenFile ? "copy" : "none";
    dragging = canOpenFile;
  }

  function dropFiles(event: DragEvent): void {
    event.preventDefault();
    dragging = false;
    const files = Array.from(event.dataTransfer?.files ?? []);
    if (canOpenFile && files.length) void open(files);
  }

  function screenshot(): void {
    if (!renderer) return;
    renderer.render(scene, camera);
    renderer.domElement.toBlob((blob) => blob && downloadBlob(blob, `${fileInfo?.name.replace(/\.[^.]+$/, "") || "model"}.png`, "image/png"), "image/png");
  }

  async function exportModel(format: "glb" | "stl" | "obj" | "ply"): Promise<void> {
    if (!model || loading || exporting) return;
    exporting = true;
    error = "";
    const base = fileInfo?.name.replace(/\.[^.]+$/, "") || "model";
    status = `Exporting ${format.toUpperCase()}`;
    const previous = shading;
    shading = "standard";
    applyShading();
    try {
      const exportRoot = format === "glb" ? root : (await import("../../lib/model-export.ts")).staticExportScene(root, format);
      if (disposed) return;
      if (!exportRoot.children.length) throw new Error("This format has no visible compatible geometry to export.");
      if (format === "glb") {
        const { GLTFExporter } = await import("three/examples/jsm/exporters/GLTFExporter.js");
        const result = await new GLTFExporter().parseAsync(root, { binary: true, animations: clips, onlyVisible: true });
        downloadBlob(new Blob([result as ArrayBuffer], { type: "model/gltf-binary" }), `${base}.glb`);
      } else if (format === "stl") {
        const { STLExporter } = await import("three/examples/jsm/exporters/STLExporter.js");
        const view = new STLExporter().parse(exportRoot, { binary: true }) as DataView;
        downloadBlob(new Blob([new Uint8Array(view.buffer as ArrayBuffer, view.byteOffset, view.byteLength)]), `${base}.stl`, "model/stl");
      } else if (format === "obj") {
        const { OBJExporter } = await import("three/examples/jsm/exporters/OBJExporter.js");
        downloadBlob(new OBJExporter().parse(exportRoot), `${base}.obj`, "text/plain");
      } else {
        const { PLYExporter } = await import("three/examples/jsm/exporters/PLYExporter.js");
        const result = new PLYExporter().parse(exportRoot, () => {}, { binary: true });
        if (!(result instanceof ArrayBuffer)) throw new Error("The model could not be written as binary PLY.");
        downloadBlob(new Blob([result]), `${base}.ply`);
      }
      status = `Exported ${base}.${format}`;
    } catch (issue) {
      error = `Export failed: ${errorMessage(issue)}`;
      status = "";
    } finally {
      shading = previous;
      exporting = false;
    }
  }

  function toggleFullscreen(): void {
    const element = container?.parentElement;
    if (!element) return;
    const operation = document.fullscreenElement ? document.exitFullscreen() : element.requestFullscreen?.();
    if (!operation) error = "Fullscreen is unavailable in this browser.";
    else void operation.catch((issue: unknown) => (error = errorMessage(issue)));
  }

  const unit = (value: number): string => (value >= 100 ? value.toFixed(0) : value >= 10 ? value.toFixed(1) : value >= 1 ? value.toFixed(2) : value.toPrecision(3));
</script>

<ToolWorkbench>
  <div class="viewer-shell">
    <div class="toolbar wb-toolbar">
      <button type="button" class="wb-small file-picker" disabled={!canOpenFile} onclick={() => fileInput?.click()} title="Open model files">
        <FolderOpen size={15} aria-hidden="true" /> File
      </button>
      <input type="file" bind:this={fileInput} accept={ACCEPT} multiple hidden onchange={chooseFiles} />
      <div class="group" role="group" aria-label="Shading">
        {#each [["standard", "Shaded"], ["clay", "Clay"], ["wireframe", "Wire"], ["normals", "Normals"]] as [value, label] (value)}
          <button class="wb-small" aria-pressed={shading === value} onclick={() => (shading = value as Shading)} disabled={!model || exporting}>{label}</button>
        {/each}
      </div>
      <div class="group" role="group" aria-label="View">
        {#each [["front", "Front"], ["right", "Side"], ["top", "Top"], ["iso", "3D"]] as [value, label] (value)}
          <button class="wb-small" onclick={() => setView(value as "front")} disabled={!model}>{label}</button>
        {/each}
        <button class="wb-small wb-icon" onclick={frameModel} disabled={!model} aria-label="Fit to view" title="Fit to view"><Scan size={14} /></button>
      </div>
      <span class="wb-spacer"></span>
      <button class="wb-small wb-icon" aria-pressed={showGrid} onclick={() => (showGrid = !showGrid)} aria-label="Grid" title="Grid"><Grid3x3 size={14} /></button>
      <button class="wb-small wb-icon" aria-pressed={showBounds} onclick={() => (showBounds = !showBounds)} aria-label="Bounding box" title="Bounding box"><Box size={14} /></button>
      <button class="wb-small wb-icon" aria-pressed={autoRotate} onclick={() => (autoRotate = !autoRotate)} aria-label="Auto-rotate" title="Auto-rotate"><RotateCcw size={14} /></button>
      <button class="wb-small wb-icon" onclick={screenshot} disabled={!model} aria-label="Save screenshot" title="Save screenshot (PNG)"><Camera size={14} /></button>
      <button class="wb-small wb-icon" onclick={toggleFullscreen} aria-label="Fullscreen" title="Fullscreen"><Maximize size={14} /></button>
    </div>
    <div class="canvas" class:checker={background === "transparent"} bind:this={container}
      ondragover={dragFiles} ondrop={dropFiles}
      ondragleave={(event) => {
        if (!(event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget))) dragging = false;
      }}>
      {#if dragging || loading || !model}
        <div class="viewport-message" class:dragging role="status">
          {#if dragging}
            <strong>Release to open files</strong>
          {:else if loading}
            <strong>{status || "Loading"}…</strong>
          {:else if ready}
            <FolderOpen size={24} strokeWidth={1.5} aria-hidden="true" />
            <strong>Drop a 3D model here</strong>
            <span>Or choose File above. Add textures and other linked files together.</span>
          {:else if !error}
            <strong>Starting viewer…</strong>
          {/if}
        </div>
      {/if}
    </div>
  </div>

  {#if error}<p class="wb-error" role="alert">{error}</p>{/if}
  {#if missing.length}
    <p class="wb-note wb-small">Missing referenced files: <span class="wb-mono">{missing.slice(0, 8).join(", ")}{missing.length > 8 ? ` and ${missing.length - 8} more` : ""}</span>. Drop them together with the model to show textures and materials.</p>
  {/if}
  {#each warnings as warning (warning)}<p class="wb-note wb-small">{warning}</p>{/each}

  {#if model && stats && fileInfo}
    <div class="columns">
      <section class="wb-panel">
        <div class="wb-panel-heading">
          <span class="file-name" title={fileInfo.name}>{fileInfo.name}</span>
          <span class="wb-small wb-muted">{fileInfo.format} · {formatBytes(fileInfo.size)}</span>
        </div>
        <dl class="wb-padded wb-detail-grid">
          {#if stats.triangles}<dt>Triangles</dt><dd>{formatCount(stats.triangles)}</dd>{/if}
          {#if stats.vertices}<dt>Vertices</dt><dd>{formatCount(stats.vertices)}</dd>{/if}
          {#if stats.points}<dt>Points</dt><dd>{formatCount(stats.points)}</dd>{/if}
          {#if stats.lines}<dt>Line vertices</dt><dd>{formatCount(stats.lines)}</dd>{/if}
          <dt>Meshes</dt><dd>{stats.meshes}</dd>
          <dt>Materials / textures</dt><dd>{stats.materials} / {stats.textures}</dd>
          {#if size}<dt>Size (X × Y × Z)</dt><dd class="wb-mono">{unit(size.x)} × {unit(size.y)} × {unit(size.z)}</dd>{/if}
        </dl>
      </section>

      <section class="wb-panel">
        <div class="wb-panel-heading">Display</div>
        <div class="wb-padded controls">
          <label class="wb-field">Background
            <select bind:value={background}>
              <option value="studio">Studio gray</option><option value="dark">Dark</option><option value="light">Light</option><option value="transparent">Transparent</option>
            </select>
          </label>
          <label class="wb-field">Up axis
            <select bind:value={upAxis}><option value="Y">Y up</option><option value="Z">Z up (CAD)</option></select>
          </label>
          <label class="wb-field"><span><Sun size={12} /> Exposure {exposure.toFixed(1)}</span><input type="range" min="0.2" max="3" step="0.1" bind:value={exposure} /></label>
          {#if hasPoints}<label class="wb-field">Point size {pointSize.toFixed(1)}× <input type="range" min="0.2" max="6" step="0.1" bind:value={pointSize} /></label>{/if}
          <label class="wb-check wb-small"><input type="checkbox" bind:checked={showAxes} /> Axes</label>
        </div>
        {#if animations.length}
          <div class="wb-padded animation">
            <button class="wb-small" onclick={() => (playing = !playing)}>{#if playing}<Pause size={13} /> Pause{:else}<Play size={13} /> Play{/if}</button>
            <select bind:value={animationIndex} aria-label="Animation">
              {#each animations as name, index (index)}<option value={index}>{name}</option>{/each}
            </select>
          </div>
        {/if}
        <div class="wb-padded export">
          <span class="wb-small wb-muted">Export</span>
          {#each ["glb", "stl", "obj", "ply"] as format (format)}
            <button class="wb-small" disabled={exporting || loading || (format === "stl" && !stats.triangles)} onclick={() => exportModel(format as "glb")}><Download size={13} /> {format.toUpperCase()}</button>
          {/each}
        </div>
      </section>
    </div>

    {#if outline.length > 1}
      <section class="wb-panel">
        <div class="wb-panel-heading">
          <span>Scene tree</span>
          <span class="wb-small wb-muted">{outline.length >= 500 ? "first 500 objects" : `${outline.length} objects`} · click to show or hide</span>
        </div>
        <ul class="tree">
          {#each outline as item (item.id)}
            <li style={`padding-left: ${0.75 + Math.min(item.depth, 12) * 1}rem`}>
              <button class="wb-plain node" class:hidden-node={!item.visible} aria-pressed={item.visible} onclick={() => toggleVisible(item.id)}>
                <span class="visibility-mark" aria-hidden="true">{item.visible ? "✓" : "–"}</span>
                <span>{item.name}</span><span class="wb-muted wb-small">{item.type}</span>
              </button>
            </li>
          {/each}
        </ul>
      </section>
    {/if}
  {/if}

  {#if status && !loading}<p class="wb-small wb-muted" role="status">{status}</p>{/if}

  <section class="wb-panel">
    <button class="wb-plain formats-toggle" onclick={() => (showFormats = !showFormats)} aria-expanded={showFormats}>
      <span>Supported formats ({MODEL_FORMATS.length})</span><span class="wb-muted">{showFormats ? "Hide" : "Show"}</span>
    </button>
    {#if showFormats}
      <div class="wb-scroll">
        <table>
          <thead><tr><th>Format</th><th>Extensions</th><th>Notes</th></tr></thead>
          <tbody>
            {#each MODEL_FORMATS as format (format.id)}
              <tr>
                <td>{format.label}</td>
                <td class="wb-mono wb-small">{format.extensions.map((extension) => `.${extension}`).join(" ")}</td>
                <td class="wb-small wb-muted">{[format.note, format.wasm ? `Downloads ${format.wasm} on first use` : "", format.companions ? "Add textures together with the file" : ""].filter(Boolean).join(". ")}</td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    {/if}
  </section>
  <p class="wb-small wb-muted">
    Built on <a class="wb-link" href="https://threejs.org" target="_blank" rel="noopener noreferrer">three.js</a>. CAD formats use <a class="wb-link" href="https://github.com/kovacsv/occt-import-js" target="_blank" rel="noopener noreferrer">OpenCascade</a> (LGPL-2.1, <a class="wb-link" href="/wasm/3d/occt/license.occt.txt">license</a>), Rhino files use rhino3dm (MIT), and IFC uses web-ifc (MPL-2.0).
  </p>
</ToolWorkbench>

<style>
  .viewer-shell { display: flex; flex-direction: column; border: 1px solid var(--color-border); background: var(--color-bg-alt); }
  .viewer-shell:fullscreen { background: #000; }
  .viewer-shell:fullscreen .canvas { flex: 1; min-height: 0; height: auto; }
  .toolbar { padding: .45rem .6rem; border-bottom: 1px solid var(--color-border); gap: .5rem; }
  .group { display: inline-flex; gap: 2px; }
  :global(.workbench) .toolbar button { min-height: 2rem; padding: .2rem .55rem; }
  :global(.workbench) .toolbar button.wb-icon { min-width: 2rem; padding: .2rem; }
  :global(.workbench) .toolbar .file-picker { padding-inline: .75rem; }
  .canvas { position: relative; height: min(70vh, 42rem); min-height: 20rem; background-color: #2b2f36; touch-action: none; }
  .canvas :global(canvas) { display: block; width: 100%; height: 100%; outline: none; }
  .checker { background-color: #fff; background-image: repeating-conic-gradient(#d9dbe0 0% 25%, transparent 0% 50%); background-size: 20px 20px; }
  .viewport-message { position: absolute; inset: 0; z-index: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: .5rem; color: #f0f3f8; background: rgb(25 30 39 / .82); pointer-events: none; text-align: center; padding: 1rem; }
  .viewport-message span { max-width: 34ch; font-size: .8rem; color: #d3dae5; }
  .viewport-message.dragging { outline: 2px dashed #d3dae5; outline-offset: -8px; }
  .columns { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 22rem), 1fr)); gap: 1rem; align-items: start; }
  .file-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 18rem; }
  .controls { display: grid; grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr)); gap: .75rem 1rem; align-items: end; }
  .animation, .export { display: flex; flex-wrap: wrap; align-items: center; gap: .4rem; padding-top: 0; }
  :global(.workbench) .animation button, :global(.workbench) .export button { min-height: 2rem; padding: .2rem .55rem; }
  .tree { max-height: 20rem; overflow: auto; padding: .35rem 0; }
  .node { display: flex; align-items: center; gap: .5rem; width: 100%; padding: .2rem .75rem .2rem 0; border: 0; background: none; color: var(--color-text); cursor: pointer; font: inherit; font-size: .8rem; text-align: left; }
  .node:hover { background: var(--color-bg); }
  .visibility-mark { width: 1rem; text-align: center; flex-shrink: 0; }
  .node > span:nth-child(2) { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .hidden-node { opacity: .5; }
  .formats-toggle { display: flex; justify-content: space-between; width: 100%; padding: .8rem 1rem; border: 0; background: none; color: var(--color-text); font: inherit; font-weight: 600; cursor: pointer; }
</style>
