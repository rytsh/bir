import { Group, Matrix4, Mesh, type InstancedMesh, type Line, type Object3D, type Points } from "three";

/** Prepare visible objects for exporters that ignore visibility and instancing. */
export function staticExportScene(root: Object3D, format: "stl" | "obj" | "ply"): Group {
  const scene = new Group();
  root.updateMatrixWorld(true);
  root.traverseVisible((object) => {
    const mesh = object as Mesh;
    const instanced = object as InstancedMesh;
    const supported = mesh.isMesh || (format !== "stl" && (object as Points).isPoints) || (format === "obj" && (object as Line).isLine);
    if (!supported || !mesh.geometry?.getAttribute("position")?.count) return;

    if (instanced.isInstancedMesh) {
      const local = new Matrix4();
      for (let index = 0; index < instanced.count; index++) {
        instanced.getMatrixAt(index, local);
        const instance = new Mesh(instanced.geometry, instanced.material);
        instance.name = `${object.name || "Instance"} ${index + 1}`;
        instance.matrixAutoUpdate = false;
        instance.matrix.multiplyMatrices(object.matrixWorld, local);
        scene.add(instance);
      }
    } else {
      const copy = object.clone(false);
      copy.matrixAutoUpdate = false;
      copy.matrix.copy(object.matrixWorld);
      scene.add(copy);
    }
  });
  scene.updateMatrixWorld(true);
  return scene;
}
