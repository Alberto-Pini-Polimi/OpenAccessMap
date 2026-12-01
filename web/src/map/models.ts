import * as maplibregl from "maplibre-gl";
import { type Map as MLMap, type CustomLayerInterface } from "maplibre-gl";
import type * as THREE_NS from "three";
import type { StoryData } from "../landing/story";
import { along, drawAccess, range, CHAPTERS } from "../landing/story";

// Modelli 3D (generati con Meshy, GLB in web/public/models/) dentro la mappa, con un livello
// three.js che condivide la camera di MapLibre. Se un file manca la storia funziona lo stesso.

interface Placed {
  obj: THREE_NS.Object3D;
  lngLat: [number, number];
  /** metri: altezza voluta del modello */
  height: number;
  rotation: number;
  visible: boolean;
}

async function exists(url: string) {
  try {
    const r = await fetch(url, { method: "HEAD" });
    return r.ok && (r.headers.get("content-type") ?? "").includes("model");
  } catch {
    return false;
  }
}

export async function addStoryModels(map: MLMap, data: StoryData) {
  const files = { lift: "/models/lift.glb", rider: "/models/rider.glb" };
  const [hasLift, hasRider] = await Promise.all([exists(files.lift), exists(files.rider)]);
  if (!hasLift && !hasRider) return;
  const THREE = await import("three");
  const { GLTFLoader } = await import("three/examples/jsm/loaders/GLTFLoader.js");
  const loader = new GLTFLoader();
  const placed: Record<string, Placed> = {};

  const load = async (key: keyof typeof files, lngLat: [number, number], height: number) => {
    const gltf = await loader.loadAsync(files[key]);
    const obj = gltf.scene;
    const box = new THREE.Box3().setFromObject(obj);
    const size = box.getSize(new THREE.Vector3());
    const s = 1 / Math.max(size.y, 1e-6);
    obj.scale.setScalar(s);
    obj.position.set(-((box.min.x + box.max.x) / 2) * s, -box.min.y * s, -((box.min.z + box.max.z) / 2) * s);
    const holder = new THREE.Group();
    holder.add(obj);
    placed[key] = { obj: holder, lngLat, height, rotation: 0, visible: false };
  };
  if (hasLift) await load("lift", [data.lima[0] + 0.00012, data.lima[1] + 0.00008], 9);
  if (hasRider) await load("rider", data.A, 6);

  let renderer: THREE_NS.WebGLRenderer;
  const scene = new THREE.Scene();
  const camera = new THREE.Camera();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8f94, 2.2));
  const sun = new THREE.DirectionalLight(0xffffff, 1.6);
  sun.position.set(0.4, 1, 0.6);
  scene.add(sun);
  for (const p of Object.values(placed)) scene.add(p.obj);

  const onStory = (e: Event) => {
    const prog = (e as CustomEvent<number>).detail;
    if (placed.lift) placed.lift.visible = prog > CHAPTERS[4] - 0.03 && prog < CHAPTERS[6];
    if (placed.lift) placed.lift.rotation = Math.PI * 0.15;
    if (placed.rider) {
      const f = drawAccess(prog);
      placed.rider.visible = prog > CHAPTERS[6] + 0.02;
      const head = along(data.access.coordinates, f);
      const next = along(data.access.coordinates, Math.min(1, f + 0.01));
      placed.rider.lngLat = head;
      placed.rider.rotation = Math.atan2(next[0] - head[0], next[1] - head[1]);
      placed.rider.height = 6 + 4 * range(prog, CHAPTERS[7], 1);
    }
  };
  window.addEventListener("oam:story", onStory);

  const layer: CustomLayerInterface = {
    id: "story-models",
    type: "custom",
    renderingMode: "3d",
    onAdd(_m, gl) {
      renderer = new THREE.WebGLRenderer({ canvas: map.getCanvas(), context: gl, antialias: true });
      renderer.autoClear = false;
    },
    render(_gl, args) {
      const m = new THREE.Matrix4().fromArray(args.defaultProjectionData.mainMatrix as unknown as number[]);
      for (const p of Object.values(placed)) {
        p.obj.visible = p.visible;
        if (!p.visible) continue;
        const mc = maplibregl.MercatorCoordinate.fromLngLat(p.lngLat, 0);
        const unit = mc.meterInMercatorCoordinateUnits() * p.height;
        p.obj.matrixAutoUpdate = false;
        p.obj.matrix = new THREE.Matrix4()
          .makeTranslation(mc.x, mc.y, mc.z)
          .scale(new THREE.Vector3(unit, -unit, unit))
          .multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2))
          .multiply(new THREE.Matrix4().makeRotationY(p.rotation));
      }
      camera.projectionMatrix = m;
      renderer.resetState();
      renderer.render(scene, camera);
    },
    onRemove() {
      window.removeEventListener("oam:story", onStory);
    },
  };
  map.addLayer(layer);
}
