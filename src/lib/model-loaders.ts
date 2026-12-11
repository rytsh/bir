/**
 * Loads 3D files into three.js objects. Each format's loader is imported only
 * when needed, and WebAssembly decoders are served from /wasm/3d/.
 */

import * as THREE from "three";
import { extensionOf, formatForFile, resourceKey } from "./model-formats.ts";

export interface LoadedModel {
  object: THREE.Object3D;
  animations: THREE.AnimationClip[];
  /** Files the model referenced that were not provided. */
  missing: string[];
  /** Name of the model's up axis if it was converted, for display. */
  upAxis?: "Z";
  warnings: string[];
}

export interface LoadOptions {
  file: File;
  companions: File[];
  /** Needed to choose a supported compressed texture format for KTX2 textures. */
  renderer?: THREE.WebGLRenderer;
  onProgress?: (message: string) => void;
  onResourcesChanged?: () => void;
}

const WASM_BASE = "/wasm/3d";
const decoderAssets = new Set([
  `${WASM_BASE}/basis/basis_transcoder.js`,
  `${WASM_BASE}/basis/basis_transcoder.wasm`,
  `${WASM_BASE}/rhino3dm/rhino3dm.js`,
  `${WASM_BASE}/rhino3dm/rhino3dm.wasm`,
]);

/** Maps file names referenced by a model (textures, .mtl, .bin) to blob URLs of dropped files. */
function createManager(companions: File[], missing: Set<string>, onResourcesChanged?: () => void): { manager: THREE.LoadingManager; addFile: (file: File) => void; cleanup: () => void } {
  const urls = new Map<string, string>();
  function addFile(file: File): void {
    const key = resourceKey(file.name, true);
    if (!urls.has(key)) urls.set(key, URL.createObjectURL(file));
  }
  companions.forEach(addFile);
  const manager = new THREE.LoadingManager();
  if (onResourcesChanged) manager.onProgress = onResourcesChanged;
  manager.setURLModifier((url) => {
    if (/^(blob:|data:)/.test(url) || decoderAssets.has(url)) return url;
    const match = urls.get(resourceKey(url));
    if (match) return match;
    missing.add(resourceKey(url) || "unnamed resource");
    // Fail missing resources without contacting a remote or same-origin URL.
    return "data:application/octet-stream;base64,AA==#missing-local-resource";
  });
  return {
    manager,
    addFile,
    cleanup: () => {
      // Some loaders return before their texture requests finish.
      if (urls.size) setTimeout(() => urls.forEach((url) => URL.revokeObjectURL(url)), 60_000);
    },
  };
}

function pointsMaterial(geometry: THREE.BufferGeometry, size = 0): THREE.PointsMaterial {
  const hasColor = !!geometry.getAttribute("color");
  return new THREE.PointsMaterial({ size, sizeAttenuation: size > 0, vertexColors: hasColor, color: hasColor ? 0xffffff : 0x4f8fd8 });
}

/** Points get a size relative to the cloud, so dense and sparse clouds both look solid. */
export function pointsFromGeometry(geometry: THREE.BufferGeometry): THREE.Points {
  geometry.computeBoundingSphere();
  const radius = geometry.boundingSphere?.radius || 1;
  const count = geometry.getAttribute("position")?.count || 1;
  const size = (radius * 2) / Math.cbrt(count) / 3;
  return new THREE.Points(geometry, pointsMaterial(geometry, Math.max(size, radius / 2000)));
}

function meshFromGeometry(geometry: THREE.BufferGeometry): THREE.Mesh {
  if (!geometry.getAttribute("normal")) geometry.computeVertexNormals();
  const hasColor = !!geometry.getAttribute("color");
  return new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: hasColor ? 0xffffff : 0xb8bcc4, vertexColors: hasColor, metalness: 0.1, roughness: 0.7, side: THREE.DoubleSide }));
}

function readTextPoints(text: string, isPts: boolean): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const color = new THREE.Color();
  let hasColor = false;
  for (const raw of text.split(/\r\n?|\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const fields = line.split(/[\s,]+/).map(Number);
    // PTS may include a point count on its own line and an intensity in column four.
    const validLength = fields.length === 3 || fields.length === 6 || (isPts && (fields.length === 4 || fields.length === 7));
    if (!validLength || !fields.every(Number.isFinite) || !fields.slice(0, 3).every((value) => Number.isFinite(Math.fround(value)))) continue;
    positions.push(...fields.slice(0, 3));
    if (fields.length >= 6) {
      const [red, green, blue] = fields.slice(-3).map((value) => THREE.MathUtils.clamp(value, 0, 255) / 255);
      color.setRGB(red, green, blue, THREE.SRGBColorSpace);
      colors.push(color.r, color.g, color.b);
      hasColor = true;
    } else {
      colors.push(1, 1, 1);
    }
  }
  if (!positions.length) throw new Error("No valid points were found. Each line should contain x y z, optionally followed by color or PTS intensity values.");
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  if (hasColor) geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  return geometry;
}

function isGaussianSplatPly(buffer: ArrayBuffer): boolean {
  const header = new TextDecoder().decode(new Uint8Array(buffer, 0, Math.min(buffer.byteLength, 8192)));
  return /end_header/.test(header) && /property\s+\w+\s+f_dc_0/.test(header) && /property\s+\w+\s+scale_0/.test(header);
}

/** Splat geometries store RGBA colors; show them as a colored point cloud. */
function splatPoints(geometry: THREE.BufferGeometry): THREE.Points {
  const color = geometry.getAttribute("color");
  if (color && color.itemSize === 4) {
    const rgb = new Float32Array(color.count * 3);
    for (let index = 0; index < color.count; index++) {
      rgb[index * 3] = color.getX(index);
      rgb[index * 3 + 1] = color.getY(index);
      rgb[index * 3 + 2] = color.getZ(index);
    }
    geometry.setAttribute("color", new THREE.BufferAttribute(rgb, 3));
  }
  for (const name of Object.keys(geometry.attributes)) if (name !== "position" && name !== "color") geometry.deleteAttribute(name);
  return pointsFromGeometry(geometry);
}

// ---------------------------------------------------------------------------
// WebAssembly-backed CAD and BIM formats
// ---------------------------------------------------------------------------

interface OcctMesh {
  name?: string;
  color?: [number, number, number];
  attributes: { position: { array: number[] }; normal?: { array: number[] } };
  index: { array: number[] };
  brep_faces?: { first: number; last: number; color: [number, number, number] | null }[];
}
interface OcctNode { name?: string; meshes: number[]; children: OcctNode[] }
interface OcctResult { success: boolean; root: OcctNode; meshes: OcctMesh[] }

let occtPromise: Promise<{ ReadFile(format: string, content: Uint8Array, params: unknown): OcctResult }> | null = null;

function loadScript(url: string, globalName: string): Promise<unknown> {
  const existing = (globalThis as Record<string, unknown>)[globalName];
  if (existing) return Promise.resolve(existing);
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = url;
    script.onload = () => resolve((globalThis as Record<string, unknown>)[globalName]);
    script.onerror = () => reject(new Error(`Could not load ${url}. Check your connection and try again.`));
    document.head.append(script);
  });
}

async function occt(): Promise<{ ReadFile(format: string, content: Uint8Array, params: unknown): OcctResult }> {
  occtPromise ??= loadScript(`${WASM_BASE}/occt/occt-import-js.js`, "occtimportjs").then((factory) =>
    (factory as (options: unknown) => Promise<{ ReadFile(format: string, content: Uint8Array, params: unknown): OcctResult }>)({ locateFile: (path: string) => `${WASM_BASE}/occt/${path}` }),
  );
  try {
    return await occtPromise;
  } catch (error) {
    occtPromise = null;
    throw error;
  }
}

function occtToThree(result: OcctResult): THREE.Group {
  const group = new THREE.Group();
  const meshes = result.meshes.map((source) => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(source.attributes.position.array, 3));
    if (source.attributes.normal) geometry.setAttribute("normal", new THREE.Float32BufferAttribute(source.attributes.normal.array, 3));
    geometry.setIndex(source.index.array);
    if (!source.attributes.normal) geometry.computeVertexNormals();
    const base = source.color ? new THREE.Color(...source.color) : new THREE.Color(0xb8bcc4);
    const faceColors = source.brep_faces?.some((face) => face.color);
    let material: THREE.Material | THREE.Material[];
    if (faceColors && source.brep_faces) {
      const materials: THREE.Material[] = [];
      for (const face of source.brep_faces) {
        geometry.addGroup(face.first * 3, (face.last - face.first + 1) * 3, materials.length);
        materials.push(new THREE.MeshStandardMaterial({ color: face.color ? new THREE.Color(...face.color) : base, metalness: 0.2, roughness: 0.5, side: THREE.DoubleSide }));
      }
      material = materials;
    } else {
      material = new THREE.MeshStandardMaterial({ color: base, metalness: 0.2, roughness: 0.5, side: THREE.DoubleSide });
    }
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = source.name ?? "";
    return mesh;
  });
  const build = (node: OcctNode, parent: THREE.Object3D): void => {
    const object = new THREE.Group();
    object.name = node.name ?? "";
    node.meshes.forEach((index) => meshes[index] && object.add(meshes[index]!.clone()));
    node.children.forEach((child) => build(child, object));
    parent.add(object);
  };
  if (result.root) build(result.root, group);
  else meshes.forEach((mesh) => group.add(mesh));
  return group;
}

interface IfcApiLike {
  SetWasmPath(path: string, absolute?: boolean): void;
  Init(handler?: unknown, forceSingleThread?: boolean): Promise<void>;
  OpenModel(data: Uint8Array, settings?: unknown): number;
  StreamAllMeshes(modelID: number, callback: (mesh: { expressID: number; geometries: { size(): number; get(index: number): { color: { x: number; y: number; z: number; w: number }; geometryExpressID: number; flatTransformation: number[] } } }) => void): void;
  GetGeometry(modelID: number, id: number): { GetVertexData(): number; GetVertexDataSize(): number; GetIndexData(): number; GetIndexDataSize(): number; delete(): void };
  GetVertexArray(pointer: number, size: number): Float32Array;
  GetIndexArray(pointer: number, size: number): Uint32Array;
  CloseModel(modelID: number): void;
}

let ifcPromise: Promise<IfcApiLike> | null = null;

async function ifcApi(): Promise<IfcApiLike> {
  ifcPromise ??= (async () => {
    const { IfcAPI } = await import("web-ifc");
    const api = new IfcAPI() as unknown as IfcApiLike;
    api.SetWasmPath(`${WASM_BASE}/web-ifc/`, true);
    await api.Init(undefined, true);
    return api;
  })();
  try {
    return await ifcPromise;
  } catch (error) {
    ifcPromise = null;
    throw error;
  }
}

async function loadIfc(buffer: ArrayBuffer, onProgress?: (message: string) => void): Promise<THREE.Group> {
  const api = await ifcApi();
  onProgress?.("Building IFC geometry");
  const modelID = api.OpenModel(new Uint8Array(buffer), { COORDINATE_TO_ORIGIN: true });
  const group = new THREE.Group();
  const materials = new Map<string, THREE.Material>();
  try {
    api.StreamAllMeshes(modelID, (flat) => {
      const placed = flat.geometries;
      for (let index = 0; index < placed.size(); index++) {
        const item = placed.get(index);
        const geometryData = api.GetGeometry(modelID, item.geometryExpressID);
        const vertices = api.GetVertexArray(geometryData.GetVertexData(), geometryData.GetVertexDataSize());
        const indices = api.GetIndexArray(geometryData.GetIndexData(), geometryData.GetIndexDataSize());
        geometryData.delete();
        // Interleaved: x, y, z, nx, ny, nz
        const positions = new Float32Array(vertices.length / 2);
        const normals = new Float32Array(vertices.length / 2);
        for (let vertex = 0; vertex < vertices.length / 6; vertex++) {
          positions.set(vertices.subarray(vertex * 6, vertex * 6 + 3), vertex * 3);
          normals.set(vertices.subarray(vertex * 6 + 3, vertex * 6 + 6), vertex * 3);
        }
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
        geometry.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
        geometry.setIndex(new THREE.BufferAttribute(new Uint32Array(indices), 1));
        const { x, y, z, w } = item.color;
        const key = `${x},${y},${z},${w}`;
        if (!materials.has(key)) {
          materials.set(key, new THREE.MeshStandardMaterial({ color: new THREE.Color(x, y, z), opacity: w, transparent: w < 1, depthWrite: w >= 1, side: THREE.DoubleSide, roughness: 0.8 }));
        }
        const mesh = new THREE.Mesh(geometry, materials.get(key));
        mesh.matrix.fromArray(item.flatTransformation);
        mesh.matrixAutoUpdate = false;
        mesh.userData.expressID = flat.expressID;
        group.add(mesh);
      }
    });
  } finally {
    api.CloseModel(modelID);
  }
  return group;
}

// ---------------------------------------------------------------------------
// Main entry point
// ---------------------------------------------------------------------------

export async function loadModel({ file, companions, renderer, onProgress, onResourcesChanged }: LoadOptions): Promise<LoadedModel> {
  const format = formatForFile(file.name);
  if (!format) throw new Error(`"${file.name}" is not a supported 3D format.`);
  const extension = extensionOf(file.name);
  const missing = new Set<string>();
  const warnings: string[] = [];
  const buffer = await file.arrayBuffer();
  const { manager, addFile, cleanup } = createManager(companions, missing, onResourcesChanged);
  const text = (): string => new TextDecoder().decode(buffer);
  const result = (object: THREE.Object3D, animations: THREE.AnimationClip[] = [], upAxis?: "Z"): LoadedModel => ({ object, animations, missing: [...missing], warnings, upAxis });
  onProgress?.(`Reading ${format.label}`);

  try {
    switch (format.id) {
      case "gltf": {
        const { GLTFLoader } = await import("three/examples/jsm/loaders/GLTFLoader.js");
        const { DRACOLoader } = await import("three/examples/jsm/loaders/DRACOLoader.js");
        const { KTX2Loader } = await import("three/examples/jsm/loaders/KTX2Loader.js");
        const { MeshoptDecoder } = await import("three/examples/jsm/libs/meshopt_decoder.module.js");
        const loader = new GLTFLoader(manager);
        const draco = new DRACOLoader().setDecoderPath(`${WASM_BASE}/draco/`);
        loader.setDRACOLoader(draco);
        const ktx2 = new KTX2Loader(manager).setTranscoderPath(`${WASM_BASE}/basis/`);
        if (renderer) ktx2.detectSupport(renderer);
        loader.setKTX2Loader(ktx2);
        loader.setMeshoptDecoder(MeshoptDecoder);
        try {
          const gltf = await loader.parseAsync(extension === "glb" ? buffer : text(), "");
          return result(gltf.scene, gltf.animations);
        } finally {
          draco.dispose();
          ktx2.dispose();
        }
      }
      case "fbx": {
        const { FBXLoader } = await import("three/examples/jsm/loaders/FBXLoader.js");
        const object = new FBXLoader(manager).parse(buffer, "");
        return result(object, object.animations);
      }
      case "obj": {
        const { OBJLoader } = await import("three/examples/jsm/loaders/OBJLoader.js");
        const loader = new OBJLoader(manager);
        const source = text();
        const mtlName = /^mtllib\s+(.+)$/m.exec(source)?.[1]?.trim();
        const mtlFile = companions.find((item) => extensionOf(item.name) === "mtl" && (!mtlName || resourceKey(item.name, true) === resourceKey(mtlName))) ?? companions.find((item) => extensionOf(item.name) === "mtl");
        if (mtlFile) {
          const { MTLLoader } = await import("three/examples/jsm/loaders/MTLLoader.js");
          const materials = new MTLLoader(manager).parse(await mtlFile.text(), "");
          materials.preload();
          loader.setMaterials(materials);
        } else if (mtlName) {
          missing.add(resourceKey(mtlName));
        }
        return result(loader.parse(source));
      }
      case "stl": {
        const { STLLoader } = await import("three/examples/jsm/loaders/STLLoader.js");
        return result(meshFromGeometry(new STLLoader(manager).parse(buffer)));
      }
      case "drc": {
        const { DRACOLoader } = await import("three/examples/jsm/loaders/DRACOLoader.js");
        const loader = new DRACOLoader().setDecoderPath(`${WASM_BASE}/draco/`);
        try {
          const geometry = await new Promise<THREE.BufferGeometry>((resolve, reject) => loader.parse(buffer, resolve, reject));
          return result(geometry.index ? meshFromGeometry(geometry) : pointsFromGeometry(geometry));
        } finally {
          loader.dispose();
        }
      }
      case "ply": {
        if (isGaussianSplatPly(buffer)) {
          const { GaussianSplatPLYLoader } = await import("three/examples/jsm/loaders/GaussianSplatPLYLoader.js");
          warnings.push("Gaussian splat shown as a point cloud.");
          return result(splatPoints(new GaussianSplatPLYLoader(manager).parse(buffer)));
        }
        const { PLYLoader } = await import("three/examples/jsm/loaders/PLYLoader.js");
        const geometry = new PLYLoader(manager).parse(buffer);
        return result(geometry.index || /element\s+face\s+[1-9]/.test(new TextDecoder().decode(new Uint8Array(buffer, 0, Math.min(4096, buffer.byteLength)))) ? meshFromGeometry(geometry) : pointsFromGeometry(geometry));
      }
      case "3mf": {
        const { ThreeMFLoader } = await import("three/examples/jsm/loaders/3MFLoader.js");
        return result(new ThreeMFLoader(manager).parse(buffer), [], "Z");
      }
      case "amf": {
        const { AMFLoader } = await import("three/examples/jsm/loaders/AMFLoader.js");
        return result(new AMFLoader(manager).parse(buffer), [], "Z");
      }
      case "dae": {
        const { ColladaLoader } = await import("three/examples/jsm/loaders/ColladaLoader.js");
        const collada = new ColladaLoader(manager).parse(text(), "");
        if (!collada) throw new Error("The Collada file could not be read.");
        return result(collada.scene, collada.scene.animations ?? []);
      }
      case "usd": {
        const { USDLoader } = await import("three/examples/jsm/loaders/USDLoader.js");
        const group = await new Promise<THREE.Object3D>((resolve, reject) => new USDLoader(manager).parse(buffer, "", resolve, reject));
        return result(group, group.animations ?? []);
      }
      case "3ds": {
        const { TDSLoader } = await import("three/examples/jsm/loaders/TDSLoader.js");
        return result(new TDSLoader(manager).parse(buffer, ""), [], "Z");
      }
      case "lwo": {
        const { LWOLoader } = await import("three/examples/jsm/loaders/LWOLoader.js");
        const parsed = new LWOLoader(manager).parse(buffer, "", file.name);
        const group = new THREE.Group();
        parsed.meshes.forEach((mesh) => group.add(mesh));
        return result(group);
      }
      case "vrml": {
        const { VRMLLoader } = await import("three/examples/jsm/loaders/VRMLLoader.js");
        return result(new VRMLLoader(manager).parse(text(), ""));
      }
      case "kmz": {
        // Use the same local-only texture resolver as standalone Collada files.
        const { unzipSync } = await import("fflate");
        const { ColladaLoader } = await import("three/examples/jsm/loaders/ColladaLoader.js");
        const entries = unzipSync(new Uint8Array(buffer));
        const document = entries["doc.kml"];
        const href = document && new DOMParser().parseFromString(new TextDecoder().decode(document), "application/xml")
          .querySelector("Placemark Model Link href")?.textContent?.trim();
        const path = href && Object.hasOwn(entries, href) ? href : Object.keys(entries).find((name) => extensionOf(name) === "dae");
        if (!path) throw new Error("This KMZ archive has no Collada (.dae) model.");
        for (const [name, data] of Object.entries(entries)) {
          if (name !== path) addFile(new File([new Uint8Array(data)], name));
        }
        const collada = new ColladaLoader(manager).parse(new TextDecoder().decode(entries[path]), "");
        if (!collada) throw new Error("The Collada model inside the KMZ archive could not be read.");
        return result(collada.scene, collada.scene.animations);
      }
      case "md2": {
        const { MD2Loader } = await import("three/examples/jsm/loaders/MD2Loader.js");
        const geometry = new MD2Loader(manager).parse(buffer);
        const mesh = meshFromGeometry(geometry);
        return result(mesh, (geometry as THREE.BufferGeometry & { animations?: THREE.AnimationClip[] }).animations ?? [], "Z");
      }
      case "vox": {
        const { VOXLoader, buildMesh } = await import("three/examples/jsm/loaders/VOXLoader.js");
        const parsed = new VOXLoader(manager).parse(buffer);
        if (parsed?.scene) return result(parsed.scene);
        if (!parsed?.chunks.length) throw new Error("This MagicaVoxel file has no voxel models.");
        const group = new THREE.Group();
        parsed.chunks.forEach((chunk) => group.add(buildMesh(chunk)));
        return result(group);
      }
      case "ldraw": {
        const { LDrawLoader } = await import("three/examples/jsm/loaders/LDrawLoader.js");
        const loader = new LDrawLoader(manager);
        const group = await new Promise<THREE.Group>((resolve, reject) => loader.parse(text(), resolve, reject));
        group.rotation.x = Math.PI;
        warnings.push("Parts not embedded in the file are skipped. Export a packed .mpd from your LDraw editor for a complete model.");
        return result(group);
      }
      case "vtk": {
        const { VTKLoader } = await import("three/examples/jsm/loaders/VTKLoader.js");
        // VTKLoader reads a fixed 250-byte header probe, even for small files.
        let data = buffer;
        if (data.byteLength < 250) {
          const padded = new Uint8Array(250).fill(32);
          padded.set(new Uint8Array(data));
          data = padded.buffer;
        }
        const geometry = new VTKLoader(manager).parse(data, "");
        if (!geometry.getAttribute("position")?.count) throw new Error("The VTK file contains no points.");
        return result(geometry.index ? meshFromGeometry(geometry) : pointsFromGeometry(geometry));
      }
      case "step":
      case "iges":
      case "brep": {
        onProgress?.("Loading OpenCascade (about 7 MB, first time only)");
        const engine = await occt();
        onProgress?.(`Triangulating ${format.label}`);
        const parsed = engine.ReadFile(format.id, new Uint8Array(buffer), { linearUnit: "millimeter", linearDeflectionType: "bounding_box_ratio", linearDeflection: 0.001, angularDeflection: 0.5 });
        if (!parsed.success) throw new Error(`The ${format.label} file could not be read. It may be damaged or use features OpenCascade cannot import.`);
        if (!parsed.meshes.length) throw new Error(`The ${format.label} file contains no solid or surface geometry.`);
        return result(occtToThree(parsed), [], "Z");
      }
      case "3dm": {
        onProgress?.("Loading rhino3dm (about 2.6 MB, first time only)");
        const { Rhino3dmLoader } = await import("three/examples/jsm/loaders/3DMLoader.js");
        const loader = new Rhino3dmLoader(manager).setLibraryPath(`${WASM_BASE}/rhino3dm/`);
        try {
          const object = await new Promise<THREE.Object3D>((resolve, reject) => loader.parse(buffer, resolve, reject));
          const objectWarnings = (object.userData as { warnings?: { message: string }[] }).warnings ?? [];
          if (objectWarnings.length) warnings.push(`${objectWarnings.length} Rhino objects could not be shown (for example, NURBS without a render mesh).`);
          return result(object, [], "Z");
        } finally {
          loader.dispose();
        }
      }
      case "ifc": {
        onProgress?.("Loading web-ifc (about 1.7 MB, first time only)");
        return result(await loadIfc(buffer, onProgress));
      }
      case "pcd": {
        const { PCDLoader } = await import("three/examples/jsm/loaders/PCDLoader.js");
        const points = new PCDLoader(manager).parse(buffer);
        return result(pointsFromGeometry(points.geometry));
      }
      case "xyz": {
        return result(pointsFromGeometry(readTextPoints(text(), extension === "pts")), [], "Z");
      }
      case "splat": {
        warnings.push("Gaussian splat shown as a point cloud.");
        if (extension === "spz") {
          const { SPZLoader } = await import("three/examples/jsm/loaders/SPZLoader.js");
          const geometry = await new Promise<THREE.BufferGeometry>((resolve, reject) => new SPZLoader(manager).parse(buffer, resolve, reject));
          return result(splatPoints(geometry));
        }
        if (extension === "ksplat") {
          const { KSPLATLoader } = await import("three/examples/jsm/loaders/KSPLATLoader.js");
          return result(splatPoints(new KSPLATLoader(manager).parse(buffer)));
        }
        const { SPLATLoader } = await import("three/examples/jsm/loaders/SPLATLoader.js");
        return result(splatPoints(new SPLATLoader(manager).parse(buffer)));
      }
      case "pdb": {
        const { PDBLoader } = await import("three/examples/jsm/loaders/PDBLoader.js");
        const pdb = new PDBLoader(manager).parse(text());
        const group = new THREE.Group();
        const atoms = pdb.geometryAtoms;
        const positions = atoms.getAttribute("position");
        const colors = atoms.getAttribute("color");
        const sphere = new THREE.IcosahedronGeometry(0.35, 2);
        const atomMesh = new THREE.InstancedMesh(sphere, new THREE.MeshStandardMaterial({ roughness: 0.4 }), positions.count);
        const matrix = new THREE.Matrix4();
        const color = new THREE.Color();
        for (let index = 0; index < positions.count; index++) {
          atomMesh.setMatrixAt(index, matrix.makeTranslation(positions.getX(index), positions.getY(index), positions.getZ(index)));
          atomMesh.setColorAt(index, color.setRGB(colors.getX(index), colors.getY(index), colors.getZ(index)));
        }
        group.add(atomMesh);
        group.add(new THREE.LineSegments(pdb.geometryBonds, new THREE.LineBasicMaterial({ color: 0x9aa0a6 })));
        return result(group);
      }
      case "gcode": {
        const { GCodeLoader } = await import("three/examples/jsm/loaders/GCodeLoader.js");
        const loader = new GCodeLoader(manager);
        loader.splitLayer = false;
        return result(loader.parse(text()));
      }
      case "bvh": {
        const { BVHLoader } = await import("three/examples/jsm/loaders/BVHLoader.js");
        const bvh = new BVHLoader(manager).parse(text());
        const root = new THREE.Group();
        root.add(bvh.skeleton.bones[0]!);
        const helper = new THREE.SkeletonHelper(bvh.skeleton.bones[0]!);
        (helper.material as THREE.LineBasicMaterial).linewidth = 2;
        root.add(helper);
        bvh.clip.name = file.name.replace(/\.bvh$/i, "");
        return result(root, [bvh.clip]);
      }
      default:
        throw new Error(`"${file.name}" is not a supported 3D format.`);
    }
  } catch (issue) {
    if (!missing.size) throw issue;
    throw new Error(`Missing referenced files: ${[...missing].slice(0, 8).join(", ")}. Add them alongside the model.`, { cause: issue });
  } finally {
    cleanup();
  }
}
