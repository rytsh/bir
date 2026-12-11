/**
 * Format registry for the 3D viewer. Kept free of three.js imports so it can
 * be tested in Node and used to build the file picker's accept list.
 */

export type FormatFamily = "mesh" | "scene" | "cad" | "bim" | "points" | "splat" | "other";

export interface ModelFormat {
  id: string;
  label: string;
  extensions: string[];
  family: FormatFamily;
  /** Files the main file can reference (textures, materials, buffers). */
  companions?: boolean;
  /** Needs a WebAssembly decoder that is downloaded on first use. */
  wasm?: string;
  note?: string;
}

export const MODEL_FORMATS: ModelFormat[] = [
  { id: "gltf", label: "glTF / GLB", extensions: ["gltf", "glb"], family: "scene", companions: true, note: "Draco, Meshopt, and KTX2 compression supported" },
  { id: "fbx", label: "Autodesk FBX", extensions: ["fbx"], family: "scene", companions: true },
  { id: "obj", label: "Wavefront OBJ", extensions: ["obj"], family: "mesh", companions: true, note: "Loads the .mtl file and textures when added together" },
  { id: "stl", label: "STL", extensions: ["stl"], family: "mesh" },
  { id: "ply", label: "PLY", extensions: ["ply"], family: "mesh", note: "Meshes and point clouds; Gaussian splat PLY files are detected automatically" },
  { id: "drc", label: "Google Draco", extensions: ["drc"], family: "mesh", wasm: "Draco decoder" },
  { id: "3mf", label: "3MF", extensions: ["3mf"], family: "mesh" },
  { id: "amf", label: "AMF", extensions: ["amf"], family: "mesh" },
  { id: "dae", label: "Collada", extensions: ["dae"], family: "scene", companions: true },
  { id: "usd", label: "USD / USDZ", extensions: ["usdz", "usd", "usda", "usdc"], family: "scene" },
  { id: "3ds", label: "3D Studio", extensions: ["3ds"], family: "scene", companions: true },
  { id: "lwo", label: "LightWave", extensions: ["lwo"], family: "scene", companions: true },
  { id: "vrml", label: "VRML", extensions: ["wrl", "vrml"], family: "scene" },
  { id: "kmz", label: "KMZ (SketchUp / Google Earth)", extensions: ["kmz"], family: "scene" },
  { id: "md2", label: "Quake MD2", extensions: ["md2"], family: "mesh" },
  { id: "vox", label: "MagicaVoxel", extensions: ["vox"], family: "mesh" },
  { id: "ldraw", label: "LDraw (LEGO)", extensions: ["ldr", "mpd"], family: "scene", note: "Uses the parts embedded in the file; packed .mpd files work best" },
  { id: "vtk", label: "VTK", extensions: ["vtk", "vtp"], family: "mesh" },
  { id: "step", label: "STEP", extensions: ["step", "stp"], family: "cad", wasm: "OpenCascade (7 MB)" },
  { id: "iges", label: "IGES", extensions: ["iges", "igs"], family: "cad", wasm: "OpenCascade (7 MB)" },
  { id: "brep", label: "OpenCascade BREP", extensions: ["brep", "brp"], family: "cad", wasm: "OpenCascade (7 MB)" },
  { id: "3dm", label: "Rhino 3DM", extensions: ["3dm"], family: "cad", wasm: "rhino3dm (2.6 MB)" },
  { id: "ifc", label: "IFC (BIM)", extensions: ["ifc"], family: "bim", wasm: "web-ifc (1.7 MB)" },
  { id: "pcd", label: "Point Cloud Data", extensions: ["pcd"], family: "points" },
  { id: "xyz", label: "XYZ point cloud", extensions: ["xyz", "pts", "txt"], family: "points" },
  { id: "splat", label: "Gaussian splat", extensions: ["splat", "ksplat", "spz"], family: "splat", note: "Shown as a colored point cloud" },
  { id: "pdb", label: "Protein Data Bank", extensions: ["pdb"], family: "other", note: "Atoms and bonds as a ball-and-stick model" },
  { id: "gcode", label: "G-code", extensions: ["gcode", "gco", "nc"], family: "other", note: "3D printer and CNC tool paths" },
  { id: "bvh", label: "BVH motion capture", extensions: ["bvh"], family: "other", note: "Skeleton with animation" },
];

export const TEXTURE_EXTENSIONS = ["png", "jpg", "jpeg", "webp", "gif", "bmp", "tga", "ktx2", "dds", "exr", "hdr", "avif"];
export const COMPANION_EXTENSIONS = [...TEXTURE_EXTENSIONS, "mtl", "bin"];

export function extensionOf(name: string): string {
  const match = /\.([^./\\]+)$/.exec(name.toLowerCase());
  return match ? match[1]! : "";
}

export function formatForFile(name: string): ModelFormat | null {
  const extension = extensionOf(name);
  return MODEL_FORMATS.find((format) => format.extensions.includes(extension)) ?? null;
}

/** Picks the model to show from a set of dropped files; the rest are companions. */
export function pickMainFile<T extends { name: string }>(files: T[]): { main: T | null; companions: T[] } {
  const priority = ["gltf", "glb", "fbx", "obj", "dae", "3ds", "lwo", "usdz", "usd", "usda", "usdc"];
  const models = files.filter((file) => formatForFile(file.name) && !(extensionOf(file.name) === "txt" && files.length > 1));
  const main = models.sort((a, b) => {
    const rank = (file: T): number => {
      const index = priority.indexOf(extensionOf(file.name));
      return index < 0 ? priority.length : index;
    };
    return rank(a) - rank(b);
  })[0] ?? null;
  return { main, companions: files.filter((file) => file !== main) };
}

export const ACCEPT = [...new Set([...MODEL_FORMATS.flatMap((format) => format.extensions), ...COMPANION_EXTENSIONS])].map((extension) => `.${extension}`).join(",");

/** Normalizes a path inside a model file so it can be matched to a dropped file. */
export function resourceKey(path: string, literal = false): string {
  let clean = literal ? path : path.split(/[?#]/, 1)[0]!;
  clean = clean.replace(/\\/g, "/").split("/").at(-1) ?? "";
  try {
    if (!literal) clean = decodeURIComponent(clean);
  } catch {
    // keep the raw path
  }
  return clean.normalize("NFC").toLowerCase();
}

export interface ModelStats {
  meshes: number;
  triangles: number;
  vertices: number;
  points: number;
  lines: number;
  materials: number;
  textures: number;
  animations: number;
}

export function formatCount(value: number): string {
  if (value >= 1e6) return `${(value / 1e6).toFixed(value >= 1e7 ? 0 : 1)}M`;
  if (value >= 1e4) return `${(value / 1e3).toFixed(0)}K`;
  return value.toLocaleString("en-US");
}
