import assert from "node:assert/strict";
import test from "node:test";
import { BoxGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial } from "three";
import { STLExporter } from "three/addons/exporters/STLExporter.js";
import { ACCEPT, MODEL_FORMATS, extensionOf, formatCount, formatForFile, pickMainFile, resourceKey } from "../src/lib/model-formats.ts";
import { staticExportScene } from "../src/lib/model-export.ts";
import { loadModel } from "../src/lib/model-loaders.ts";

test("every extension maps to exactly one format", () => {
  const seen = new Map();
  for (const format of MODEL_FORMATS) {
    for (const extension of format.extensions) {
      assert.ok(!seen.has(extension), `.${extension} is claimed by ${seen.get(extension)} and ${format.id}`);
      seen.set(extension, format.id);
    }
  }
  assert.ok(seen.size >= 44, `${seen.size} extensions`);
});

test("formats are detected case-insensitively from file names", () => {
  assert.equal(formatForFile("Robot.GLB").id, "gltf");
  assert.equal(formatForFile("part.STP").id, "step");
  assert.equal(formatForFile("house.ifc").id, "ifc");
  assert.equal(formatForFile("scan.splat").id, "splat");
  assert.equal(formatForFile("archive.tar.gz"), null);
  assert.equal(extensionOf("no-extension"), "");
  assert.equal(extensionOf("folder.v2/model"), "");
});

test("the model is picked from a set of files and the rest are companions", () => {
  const files = ["diffuse.png", "model.mtl", "model.obj", "normal.jpg"].map((name) => ({ name }));
  const { main, companions } = pickMainFile(files);
  assert.equal(main.name, "model.obj");
  assert.equal(companions.length, 3);
  assert.equal(pickMainFile([{ name: "scene.bin" }, { name: "scene.gltf" }]).main.name, "scene.gltf");
  assert.equal(pickMainFile([{ name: "a.png" }]).main, null);
  assert.equal(pickMainFile([{ name: "points.txt" }]).main.name, "points.txt");
  assert.equal(pickMainFile([{ name: "model.obj" }, { name: "readme.txt" }]).main.name, "model.obj");
});

test("resource paths match dropped files regardless of folders, case, and encoding", () => {
  assert.equal(resourceKey("textures/Wood%20Floor.JPG"), "wood floor.jpg");
  assert.equal(resourceKey("..\\\\maps\\\\bump.png?v=2"), "bump.png");
  assert.equal(resourceKey("./model.bin"), "model.bin");
  assert.equal(resourceKey("bad%zzname.png"), "bad%zzname.png");
  assert.equal(resourceKey("textures/a%3Fb%23c.png?version=1#fragment"), resourceKey("a?b#c.png", true));
});

test("accept list covers models and textures", () => {
  for (const extension of [".glb", ".step", ".3dm", ".ifc", ".png", ".mtl", ".bin"]) assert.ok(ACCEPT.split(",").includes(extension), extension);
});

test("large counts are abbreviated", () => {
  assert.equal(formatCount(950), "950");
  assert.equal(formatCount(12_345), "12K");
  assert.equal(formatCount(2_500_000), "2.5M");
  assert.equal(formatCount(25_000_000), "25M");
});

test("small VTK models survive the loader's 250-byte header probe", async () => {
  const contents = "# vtk DataFile Version 3.0\nTriangle\nASCII\nDATASET POLYDATA\nPOINTS 3 float\n0 0 0 1 0 0 0 1 0\nPOLYGONS 1 4\n3 0 1 2\n";
  const { object } = await loadModel({ file: new File([contents], "triangle.vtk"), companions: [] });
  assert.ok(object.isMesh);
  assert.equal(object.geometry.index.count, 3);
});

test("legacy MagicaVoxel files load without a scene graph", async () => {
  const vox = Buffer.from("564f5820960000004d41494e000000002c00000053495a450c0000000000000001000000010000000100000058595a490800000000000000010000000000000a", "hex");
  const { object } = await loadModel({ file: new File([vox], "voxel.vox"), companions: [] });
  assert.equal(object.children.length, 1);
  assert.ok(object.children[0].isMesh);
});

test("PTS accepts intensity and color and keeps attributes aligned for mixed rows", async () => {
  const contents = "3\n0 0 0 120 255 0 0\n1 2 3\nbad value here\n3 4 5 160 0 255 0\n";
  const { object } = await loadModel({ file: new File([contents], "scan.pts"), companions: [] });
  assert.deepEqual([...object.geometry.getAttribute("position").array], [0, 0, 0, 1, 2, 3, 3, 4, 5]);
  assert.deepEqual([...object.geometry.getAttribute("color").array], [1, 0, 0, 1, 1, 1, 0, 1, 0]);
  await assert.rejects(loadModel({ file: new File(["not valid text"], "notes.xyz"), companions: [] }), /No valid points/);
});

test("STL export retains visible instances and their transforms, skipping hidden branches", () => {
  const root = new Group();
  root.position.x = 5;
  const geometry = new BoxGeometry();
  const material = new MeshBasicMaterial();
  const instances = new InstancedMesh(geometry, material, 2);
  instances.setMatrixAt(0, new Matrix4().makeTranslation(1, 0, 0));
  instances.setMatrixAt(1, new Matrix4().makeTranslation(3, 0, 0));
  root.add(instances);
  const hidden = new Group();
  hidden.visible = false;
  hidden.add(new Mesh(geometry, material));
  root.add(hidden);

  const exported = staticExportScene(root, "stl");
  assert.deepEqual(exported.children.map((mesh) => mesh.matrixWorld.elements[12]), [6, 8]);
  const binary = new STLExporter().parse(exported, { binary: true });
  assert.equal(binary.getUint32(80, true), 24);
  assert.equal(root.children[0], instances);
});
