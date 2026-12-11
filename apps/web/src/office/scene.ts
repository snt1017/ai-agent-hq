import * as T from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { officeModel } from "./model";

import type { Appearance } from "@ai-hq/core";
import { floorPlan } from "./layout";

export type Resident = { id: string; state: string };
export function mountOffice(
  host: HTMLDivElement,
  settings: Appearance,
  onPick: (id: string) => void,
  getLabel: (id: string) => HTMLElement | undefined,
) {
  const renderer = new T.WebGLRenderer({
    antialias: true,
    alpha: true,
    powerPreference: "low-power",
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.7));
  renderer.setClearColor(0, 0);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.02;
  host.appendChild(renderer.domElement);
  const scene = new T.Scene();
  const { west, south } = floorPlan(settings.desks);
  const fit = Math.max((14.52 + west) / 14.52, (10.65 + south) / 10.65);
  const office = officeModel(settings, moved);
  scene.add(office.room);
  scene.add(new T.HemisphereLight(0xfff4dd, 0xd6bd9c, 2.15));
  const sun = new T.DirectionalLight(0xffedd3, 2.6);
  sun.target.position.set(-west / 2, 0, south / 2);
  scene.add(sun.target);
  sun.position.set(-4 - west / 2, 19, 8 + south / 2);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, {
    left: -12 * fit,
    right: 12 * fit,
    top: 12 * fit,
    bottom: -12 * fit,
    near: 0.5,
    far: 48,
  });
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.00035;
  sun.shadow.normalBias = 0.025;
  scene.add(sun);
  const fill = new T.DirectionalLight(0xe2eff7, 1);
  fill.position.set(8, 8, -4);
  scene.add(fill);
  const groundGeo = new T.PlaneGeometry(150, 150);
  const groundMat = new T.ShadowMaterial({ opacity: 0.12 });
  const ground = new T.Mesh(groundGeo, groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.63;
  ground.receiveShadow = true;
  scene.add(ground);
  const camera = new T.OrthographicCamera(-10, 10, 8, -8, 0.1, 140);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = false;
  controls.enablePan = true;
  controls.minZoom = 0.7;
  controls.maxZoom = 3;
  controls.minPolarAngle = 0.42;
  controls.maxPolarAngle = 1.19;
  controls.rotateSpeed = 0.65;
  controls.zoomSpeed = 0.8;
  const target = new T.Vector3(-west / 2, 0.86, south / 2),
    home = new T.Vector3(12, 13.9, 18.7).multiplyScalar(fit);
  let width = 1,
    height = 1,
    dirty = true,
    visible = true,
    frame = 0,
    lastDraw = 0;
  const residents = new Map<
    string,
    { figure: ReturnType<typeof office.avatar>; state: string; slot: number }
  >();
  function reset() {
    camera.zoom = 1;
    camera.position.copy(target).add(home);
    controls.target.copy(target);
    camera.updateProjectionMatrix();
    controls.update();
    dirty = true;
  }
  function resize() {
    const rect = host.getBoundingClientRect();
    width = Math.max(1, rect.width);
    height = Math.max(1, rect.height);
    renderer.setSize(width, height, false);
    const aspect = width / height,
      span = fit * Math.max(13.8, 19.35 / aspect);
    camera.left = (-span * aspect) / 2;
    camera.right = (span * aspect) / 2;
    camera.top = span / 2;
    camera.bottom = -span / 2;
    camera.updateProjectionMatrix();
    dirty = true;
  }
  function moved() {
    dirty = true;
  }
  controls.addEventListener("change", moved);
  reset();
  resize();
  const size = new ResizeObserver(resize);
  size.observe(host);
  const visibility = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    dirty = true;
  });
  visibility.observe(host);
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const pointer = new T.Vector2(),
    ray = new T.Raycaster();
  let startX = 0,
    startY = 0;
  function hit(e: PointerEvent) {
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.set(
      (2 * (e.clientX - rect.left)) / width - 1,
      1 - (2 * (e.clientY - rect.top)) / height,
    );
    ray.setFromCamera(pointer, camera);
    let nearest = Infinity;
    let selected: string | undefined;
    for (const [id, { figure }] of residents) {
      const hit = ray.intersectObject(figure.root, true)[0];
      if (hit && hit.distance < nearest) {
        nearest = hit.distance;
        selected = id;
      }
    }
    return selected;
  }
  function down(e: PointerEvent) {
    startX = e.clientX;
    startY = e.clientY;
  }
  function up(e: PointerEvent) {
    if (
      e.button !== 0 ||
      Math.hypot(e.clientX - startX, e.clientY - startY) > 5
    )
      return;
    const id = hit(e);
    if (id) onPick(id);
  }
  function hover(e: PointerEvent) {
    if (!e.buttons)
      renderer.domElement.style.cursor = hit(e) ? "pointer" : "grab";
  }
  const el = renderer.domElement;
  el.addEventListener("pointerdown", down);
  el.addEventListener("pointerup", up);
  el.addEventListener("pointermove", hover);
  const projected = new T.Vector3();
  function draw(now: number) {
    frame = requestAnimationFrame(draw);
    if (!visible || document.hidden) return;
    const animate =
      !motion.matches &&
      Array.from(residents.values()).some(
        (r) => r.state === "running" || r.state === "available",
      );
    if (!dirty && (!animate || now - lastDraw < 66)) return;
    lastDraw = now;
    camera.updateMatrixWorld();
    for (const [id, { figure, state }] of residents) {
      const working = state === "running" && !motion.matches,
        idle = state === "available" && !motion.matches,
        t = now / 1000;
      figure.arms.forEach((arm, i) => {
        arm.rotation.x = working
          ? -0.25 + Math.sin(8 * t + i * Math.PI) * 0.16
          : 0;
      });
      figure.head.rotation.y = idle ? Math.sin(t * 0.64) * 0.12 : 0;
      figure.head.rotation.x = working ? 0.1 + Math.sin(t * 3) * 0.042 : 0;
      const label = getLabel(id);
      if (label) {
        projected.copy(figure.anchor).project(camera);
        label.style.left = (projected.x * 0.5 + 0.5) * width + "px";
        label.style.top = (0.5 - projected.y * 0.5) * height + "px";
      }
    }
    renderer.render(scene, camera);
    dirty = false;
  }
  frame = requestAnimationFrame(draw);
  return {
    setResidents(next: Resident[]) {
      for (const [id, resident] of residents) {
        if (next[resident.slot]?.id !== id) {
          office.room.remove(resident.figure.root);
          residents.delete(id);
          dirty = true;
        }
      }
      next.forEach(({ id, state }, slot) => {
        const resident = residents.get(id);
        if (!resident) {
          residents.set(id, { figure: office.avatar(id, slot), state, slot });
          dirty = true;
        } else if (resident.state !== state) {
          resident.state = state;
          dirty = true;
        }
      });
    },
    zoom(factor: number) {
      camera.zoom = T.MathUtils.clamp(
        camera.zoom * factor,
        controls.minZoom,
        controls.maxZoom,
      );
      camera.updateProjectionMatrix();
      dirty = true;
    },
    orbit(angle: number) {
      const v = camera.position
        .clone()
        .sub(controls.target)
        .applyAxisAngle(new T.Vector3(0, 1, 0), angle);
      camera.position.copy(controls.target).add(v);
      controls.update();
      dirty = true;
    },
    reset,
    dispose() {
      cancelAnimationFrame(frame);
      size.disconnect();
      visibility.disconnect();
      controls.dispose();
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointermove", hover);
      office.dispose();
      groundGeo.dispose();
      groundMat.dispose();
      sun.shadow.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      el.remove();
    },
  };
}
