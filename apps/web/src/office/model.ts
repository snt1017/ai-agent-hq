import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

import type { Appearance } from "@ai-hq/core";
import { arcadeHeading, floorPlan } from "./layout";

type Parent = THREE.Object3D;
type Body = THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
const oak = "#c58e5e",
  cream = "#fff1d3",
  pine = "#25584d",
  dark = "#304442",
  brass = "#bf995f";
const rugs = ["#93b5a4", "#cba3ad", "#98b4cd", "#d5ac6b"];
const shirts = ["#d17854", "#678cad", "#9d78a1", "#477e6d", "#cc9b45"];
const skins = ["#be805d", "#945f46", "#e6b28a", "#c38d6c"];
const hair = ["#493630", "#352d2c", "#7d5140", "#4b3b32"];

export function officeModel(settings: Appearance, invalidate: () => void) {
  const { seats, west, south } = floorPlan(settings.desks);
  const cx = -west / 2,
    cz = south / 2;
  let disposed = false;
  const geometries = {
    rim: new THREE.TorusGeometry(0.085, 0.012, 5, 14),
    box: new THREE.BoxGeometry(1, 1, 1),
    ball: new THREE.SphereGeometry(1, 14, 10),
    tube: new THREE.CylinderGeometry(1, 1, 1, 16),
    pot: new THREE.CylinderGeometry(1, 0.76, 1, 16),
    leaf: new THREE.SphereGeometry(1, 7, 5),
  };
  const materials = new Map<string, THREE.MeshStandardMaterial>();
  const extras: THREE.BufferGeometry[] = [];
  const textures: THREE.Texture[] = [];
  const room = new THREE.Group();
  function group(parent: Parent, x = 0, y = 0, z = 0, angle = 0) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = angle;
    parent.add(g);
    return g;
  }
  function material(color: string) {
    let m = materials.get(color);
    if (!m) {
      m = new THREE.MeshStandardMaterial({ color, roughness: 0.86 });
      materials.set(color, m);
    }
    return m;
  }
  function mesh(
    p: Parent,
    geo: THREE.BufferGeometry,
    c: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
  ) {
    const m = new THREE.Mesh(geo, material(c));
    m.position.set(x, y, z);
    m.scale.set(w, h, d);
    m.castShadow = true;
    m.receiveShadow = true;
    p.add(m);
    return m;
  }
  const box = (
    p: Parent,
    c: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
  ) => mesh(p, geometries.box, c, x, y, z, w, h, d);
  const ball = (
    p: Parent,
    c: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
  ) => mesh(p, geometries.ball, c, x, y, z, w, h, d);
  const tube = (
    p: Parent,
    c: string,
    x: number,
    y: number,
    z: number,
    r: number,
    h: number,
  ) => mesh(p, geometries.tube, c, x, y, z, r, h, r);
  function rod(p: Parent, c: string, a: number[], b: number[], r: number) {
    const start = new THREE.Vector3(...a),
      end = new THREE.Vector3(...b);
    const v = end.sub(start);
    const mid = start.clone().addScaledVector(v, 0.5);
    const m = tube(p, c, mid.x, mid.y, mid.z, r, v.length());
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize());
    return m;
  }
  function plaque(
    p: Parent,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    paint: (
      ctx: CanvasRenderingContext2D,
      texture: THREE.CanvasTexture,
    ) => void,
  ) {
    const canvas = document.createElement("canvas");
    canvas.width = 640;
    canvas.height = 256;
    const ctx = canvas.getContext("2d")!;
    const tex = new THREE.CanvasTexture(canvas);
    paint(ctx, tex);
    tex.colorSpace = THREE.SRGBColorSpace;
    textures.push(tex);
    const m = new THREE.MeshStandardMaterial({ map: tex, roughness: 1 });
    materials.set("art" + textures.length, m);
    const geo = new THREE.PlaneGeometry(w, h);
    extras.push(geo);
    const plate = new THREE.Mesh(geo, m);
    plate.position.set(x, y, z);
    p.add(plate);
  }
  function legs(
    p: Parent,
    w: number,
    d: number,
    y: number,
    h: number,
    c = oak,
  ) {
    for (const x of [-w / 2, w / 2])
      for (const z of [-d / 2, d / 2]) box(p, c, x, y, z, 0.095, h, 0.095);
  }
  function mug(p: Parent, x: number, y: number, z: number, color: string) {
    tube(p, color, x, y + 0.09, z, 0.092, 0.18);
    tube(p, "#654534", x, y + 0.184, z, 0.068, 0.007);
    ball(p, color, x + 0.087, y + 0.1, z, 0.046, 0.052, 0.028);
  }
  function plant(
    p: Parent,
    x: number,
    z: number,
    scale: number,
    c = "#bc7655",
    y = 0,
  ) {
    const g = group(p, x, y, z);
    g.scale.setScalar(scale);
    mesh(g, geometries.pot, c, 0, 0.25, 0, 0.36, 0.5, 0.36);
    tube(g, c, 0, 0.5, 0, 0.38, 0.09);
    tube(g, "#5a4c39", 0, 0.55, 0, 0.31, 0.015);
    for (let i = 0; i < 11; i++) {
      const a = i * 2.399;
      const reach = 0.25 + (i % 3) * 0.11;
      const top = 0.95 + (i % 4) * 0.2;
      const xx = Math.sin(a) * reach,
        zz = Math.cos(a) * reach;
      rod(g, "#698258", [0, 0.51, 0], [xx, top, zz], 0.018);
      const leaf = mesh(
        g,
        geometries.leaf,
        ["#638d60", "#547d58", "#7f9d64", "#94a66b"][i % 4],
        xx,
        top,
        zz,
        0.19,
        0.41,
        0.095,
      );
      leaf.rotation.order = "YXZ";
      leaf.rotation.y = a;
      leaf.rotation.x = 0.52;
    }
  }
  function olive(p: Parent, x: number, z: number) {
    const g = group(p, x, 0.13, z);
    mesh(g, geometries.pot, "#c28e76", 0, 0.31, 0, 0.43, 0.62, 0.43);
    tube(g, "#725440", 0, 0.62, 0, 0.37, 0.04);
    rod(g, oak, [0, 0.63, 0], [0.04, 1.72, -0.04], 0.08);
    for (let i = 0; i < 7; i++) {
      const a = i * 2.4,
        xx = Math.sin(a) * 0.43,
        zz = Math.cos(a) * 0.39,
        yy = 1.7 + (i % 3) * 0.31;
      rod(g, "#976c47", [0, 1.28, 0], [xx, yy, zz], 0.044);
      mesh(
        g,
        geometries.leaf,
        ["#658260", "#78946a", "#829965"][i % 3],
        xx,
        yy + 0.17,
        zz,
        0.39,
        0.49,
        0.36,
      );
    }
  }
  function book(
    p: Parent,
    x: number,
    y: number,
    z: number,
    c: string,
    h: number,
  ) {
    box(p, c, x, y + h / 2, z, 0.105, h, 0.32);
    box(p, cream, x, y + h * 0.72, z + 0.161, 0.083, 0.026, 0.008);
  }
  function chair(p: Parent, x: number, z: number, c: string, angle = 0) {
    const g = group(p, x, 0, z, angle);
    tube(g, dark, 0, 0.22, 0, 0.09, 0.38);
    for (let i = 0; i < 5; i++) {
      const a = (i * Math.PI * 2) / 5;
      rod(
        g,
        dark,
        [0, 0.14, 0],
        [0.34 * Math.sin(a), 0.09, 0.34 * Math.cos(a)],
        0.037,
      );
      ball(
        g,
        dark,
        0.34 * Math.sin(a),
        0.065,
        0.34 * Math.cos(a),
        0.066,
        0.064,
        0.065,
      );
    }
    box(g, c, 0, 0.48, 0, 0.73, 0.15, 0.66);
    box(g, c, 0, 0.79, -0.31, 0.72, 0.55, 0.11);
  }
  function desk(x: number, z: number, i: number) {
    const g = group(room, x, 0, z);
    box(g, rugs[i], 0, 0.032, 0, 3.14, 0.055, 2.83);
    for (const side of [-1, 1])
      box(g, "#f1dcc0", side * 1.46, 0.062, 0, 0.018, 0.007, 2.53);
    const d = group(g, 0, 0, 0.32);
    legs(d, 2.25, 0.84, 0.48, 0.9);
    box(d, oak, 0, 0.97, 0, 2.53, 0.14, 1.08);
    box(d, "#e4bf91", 0, 1.052, 0, 2.57, 0.044, 1.1);
    const screen = group(d, -0.38, 1.08, 0.16, 1.89);
    box(screen, dark, 0, 0.035, 0, 0.54, 0.06, 0.29);
    box(screen, dark, 0, 0.19, 0, 0.075, 0.29, 0.065);
    box(screen, "#394846", 0, 0.49, 0, 1, 0.59, 0.09);
    box(
      screen,
      ["#588b83", "#a28a98", "#638aa3", "#ab8e61"][i],
      0,
      0.49,
      0.051,
      0.91,
      0.49,
      0.012,
    );
    for (let j = 0; j < 3; j++)
      box(
        screen,
        "#cbd6be",
        -0.26 + j * 0.032,
        0.61 - j * 0.09,
        0.062,
        0.29 + j * 0.082,
        0.025,
        0.008,
      );
    box(d, "#697977", 0.39, 1.099, -0.11, 0.62, 0.055, 0.25);
    for (let j = 0; j < 3; j++)
      box(d, "#a4afa6", 0.39, 1.129, -0.19 + j * 0.077, 0.51, 0.009, 0.016);
    mug(d, 0.94, 1.08, 0.18, cream);
    if (i === 0) {
      tube(d, brass, -0.98, 1.11, 0.05, 0.14, 0.05);
      rod(d, brass, [-0.98, 1.13, 0.05], [-0.98, 1.62, 0.05], 0.029);
      rod(d, brass, [-0.98, 1.62, 0.05], [-0.83, 1.72, 0.05], 0.029);
      mesh(
        d,
        geometries.pot,
        pine,
        -0.8,
        1.66,
        0.05,
        0.16,
        0.17,
        0.16,
      ).rotation.z = Math.PI;
    } else if (i === 2) {
      box(d, "#985b42", -1, 1.1, 0.04, 0.33, 0.055, 0.43);
      box(d, "#81929f", -0.97, 1.16, 0.07, 0.31, 0.054, 0.4);
    } else plant(d, -1, 0, 0.25, "#e4ba83", 1.08);
    chair(
      g,
      0.45,
      -0.63,
      ["#688f7b", "#a57987", "#7192a8", "#b68b53"][i],
      -0.12,
    );
  }
  // A cutaway timber floor with a separate front veranda.
  box(room, "#a6754f", cx, -0.39, cz, 14.52 + west, 0.46, 10.65 + south);
  box(room, "#eed6af", cx, -0.132, cz, 14.63 + west, 0.1, 10.76 + south);
  const boards = ["#e5cda7", "#ecd5af", "#e8d1ab", "#efd9b5"];
  for (let i = 0; i < Math.ceil(26 + south / 0.407); i++) {
    const z = -5.1 + i * 0.407;
    const split = -3.7 + (i % 4) * 2.13;
    for (const [a, b] of [
      [-7.22 - west, split],
      [split, 7.22],
    ])
      box(
        room,
        boards[(i + (a < -7 ? 0 : 1)) % 4],
        (a + b) / 2,
        -0.042,
        z,
        b - a - 0.013,
        0.075,
        0.396,
      );
  }
  box(room, settings.wall, -3.6 + cx, 1.52, -5.17, 7.22 + west, 3.05, 0.18);
  box(room, "#e7d3b2", 3.61, 1.52, -5.17, 7.22, 3.05, 0.18);
  box(room, oak, cx, 3.07, -5.17, 14.55 + west, 0.13, 0.24);
  box(room, oak, cx, 0.16, -5.04, 14.42 + west, 0.28, 0.11);
  for (let j = 0; j < 22 + west / 0.32; j++)
    box(
      room,
      settings.wall,
      -7.05 - west + j * 0.32,
      1.5,
      -5.065,
      0.028,
      2.72,
      0.02,
    );
  plaque(room, -3.4, 2.15, -5.035, 2.54, 0.9, (ctx, texture) => {
    ctx.fillStyle = "#eaddbb";
    ctx.fillRect(0, 0, 640, 256);
    ctx.fillStyle = "#214e43";
    ctx.font = "bold 133px Georgia";
    ctx.textAlign = "center";
    ctx.fillText(
      settings.sign,
      settings.logo ? 397 : 320,
      176,
      settings.logo ? 440 : 580,
    );
    if (settings.logo) {
      const image = new Image();
      image.onload = () => {
        if (disposed) return;
        const scale = 145 / Math.max(image.width, image.height);
        ctx.drawImage(
          image,
          89 - (image.width * scale) / 2,
          128 - (image.height * scale) / 2,
          image.width * scale,
          image.height * scale,
        );
        texture.needsUpdate = true;
        invalidate();
      };
      image.src = settings.logo;
    }
  });
  // Tall industrial windows along the open western wall.
  box(room, "#e6d4b8", -7.2 - west, 0.33, cz, 0.18, 0.65, 10.38 + south);
  for (let j = 0; j <= Math.round(6 + south / 1.7); j++) {
    const z = -5.12 + j * 1.7;
    box(room, pine, -7.2 - west, 1.89, z, 0.115, 2.59, 0.085);
  }
  for (const y of [0.67, 1.94, 3.14])
    box(room, pine, -7.2 - west, y, cz, 0.12, 0.085, 10.34 + south);
  box(room, oak, -7.16 - west, 0.72, cz, 0.37, 0.095, 10.42 + south);
  // A curved terracotta doorway, brass hardware and a geometric print.
  const arch = new THREE.Shape();
  arch.moveTo(-0.75, 0);
  arch.lineTo(0.75, 0);
  arch.lineTo(0.75, 1.73);
  arch.absarc(0, 1.73, 0.75, 0, Math.PI, false);
  arch.closePath();
  const archGeo = new THREE.ExtrudeGeometry(arch, {
    depth: 0.09,
    bevelEnabled: false,
    curveSegments: 24,
  });
  extras.push(archGeo);
  mesh(room, archGeo, "#a95e43", 1.0, 0, -5.035, 1, 1, 1);
  mesh(room, archGeo, "#cd8965", 1.0, 0.02, -4.935, 0.88, 0.94, 0.5);
  ball(room, brass, 1.48, 0.92, -4.83, 0.064, 0.064, 0.064);
  box(room, oak, 3.15, 1.93, -5.028, 1.95, 1.44, 0.085);
  plaque(room, 3.15, 1.93, -4.974, 1.8, 1.31, (ctx) => {
    ctx.fillStyle = "#edcfad";
    ctx.fillRect(0, 0, 640, 256);
    ctx.fillStyle = "#cb8156";
    ctx.beginPath();
    ctx.arc(410, 77, 47, 0, Math.PI * 2);
    ctx.fill();
    for (const [x, y, r, c] of [
      [60, 344, 243, "#899780"],
      [430, 446, 312, "#628274"],
      [630, 398, 223, "#355e50"],
    ] as const) {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  });
  const shelf = group(room, 5.75, 0, -4.7);
  for (const y of [0.24, 1.02, 1.8, 2.57])
    box(shelf, oak, 0, y, 0, 1.95, 0.105, 0.61);
  for (const x of [-0.92, 0.92])
    box(shelf, pine, x, 1.42, 0, 0.085, 2.81, 0.56);
  for (let k = 0; k < 3; k++)
    for (let j = 0; j < 6; j++)
      book(
        shelf,
        -0.68 + j * 0.125,
        0.3 + 0.78 * k,
        0.02,
        [pine, "#bd7959", cream, "#718e93", "#bda366"][(j + 2 * k) % 5],
        0.34 + ((j + k) % 3) * 0.115,
      );
  plant(shelf, 0.56, 0, 0.39, cream, 1.08);
  seats.forEach(({ x, z }, i) => desk(x, z, i % rugs.length));
  // Meeting table and bentwood chairs.
  const meeting = group(room, 4.08, 0, -2.43);
  box(meeting, "#d9bb89", 0, 0.026, 0, 4.42, 0.052, 2.97);
  for (const x of [-1, 1])
    for (const side of [-1, 1])
      chair(meeting, x, side * 0.99, "#9b936d", side < 0 ? 0 : Math.PI);
  legs(meeting, 2.62, 0.88, 0.48, 0.91, pine);
  box(meeting, "#c39566", 0, 1, 0, 3.51, 0.15, 1.37);
  plant(meeting, 0.1, 0, 0.33, cream, 1.08);
  mug(meeting, -1.02, 1.08, -0.23, "#b16d51");
  box(meeting, "#4e776a", 1.04, 1.097, 0.16, 0.45, 0.035, 0.33);
  // Lounge and reading lamp.
  const lounge = group(room, 3.38, 0, 1.28);
  box(lounge, "#be7c65", 0, 0.028, 0.2, 4.78, 0.052, 2.95);
  for (let i = 0; i < 9; i++)
    box(lounge, "#dab096", -1.97 + i * 0.49, 0.059, 0.22, 0.022, 0.007, 2.49);
  const sofa = group(lounge, -0.32, 0, -0.49);
  legs(sofa, 2.52, 0.75, 0.17, 0.3);
  box(sofa, "#567966", 0, 0.36, 0, 2.95, 0.36, 1.06);
  box(sofa, "#78957b", 0, 0.84, -0.43, 2.85, 0.77, 0.25);
  for (const x of [-0.89, 0, 0.89])
    box(sofa, "#90aa89", x, 0.62, 0.04, 0.85, 0.24, 0.78);
  for (const x of [-1.44, 1.44])
    box(sofa, "#77977b", x, 0.65, 0, 0.2, 0.58, 1.02);
  for (const [x, c] of [
    [-0.92, "#d7b96f"],
    [0.89, "#d89981"],
  ] as const) {
    const cushion = box(sofa, c, x, 0.88, -0.13, 0.45, 0.43, 0.16);
    cushion.rotation.z = x * 0.23;
    cushion.rotation.x = -0.22;
  }
  tube(lounge, "#b98d63", 0.1, 0.51, 1.02, 0.76, 0.12);
  tube(lounge, oak, 0.1, 0.25, 1.02, 0.24, 0.47);
  mug(lounge, 0.29, 0.57, 1.09, cream);
  box(lounge, pine, -0.19, 0.59, 1.09, 0.45, 0.05, 0.32);
  tube(lounge, brass, 1.85, 0.06, -0.84, 0.36, 0.11);
  tube(lounge, brass, 1.85, 1.12, -0.84, 0.036, 2.14);
  mesh(
    lounge,
    geometries.pot,
    cream,
    1.85,
    2.11,
    -0.84,
    0.41,
    0.46,
    0.41,
  ).rotation.z = Math.PI;
  // Veranda, bench and planters along the front edge.
  box(room, "#aa805a", cx, 0.045, 4.01 + south, 14.38 + west, 0.09, 2.34);
  for (let k = 0; k < Math.round(42 + west / 0.342); k++)
    box(
      room,
      ["#c69269", "#d0a177", "#d3a881"][k % 3],
      -7.01 - west + k * 0.342,
      0.106,
      4.02 + south,
      0.33,
      0.04,
      2.28,
    );
  const bench = group(room, 1.8, 0.13, 4.14 + south);
  legs(bench, 2.62, 0.42, 0.23, 0.45, pine);
  for (const z of [-0.24, 0, 0.24])
    box(bench, oak, 0, 0.5, z, 3.05, 0.12, 0.215);
  olive(room, 5.75, 4.23 + south);
  for (const x of [-2.9, -6.4])
    plant(room, x, 4.23 + south, 0.91, "#ac7556", 0.13);
  plant(room, 6.52, 0.8, 1.42, cream);
  plant(room, -6.2, -4.2, 1.18, "#c09d6d");
  plant(room, -0.1, -4.14, 0.76, cream);
  // A tabletop arcade on the veranda, facing the central walkway.
  const arcade = group(room, -1.59, 0.13, 3.3 + south, arcadeHeading);
  box(arcade, pine, 0, 0.52, 0, 0.93, 1.04, 0.69);
  box(arcade, oak, 0, 1.02, -0.14, 1.04, 0.13, 0.86);
  box(arcade, "#283f48", 0, 1.39, 0.12, 0.94, 0.7, 0.3);
  box(arcade, "#86b3af", 0, 1.4, -0.039, 0.76, 0.48, 0.018);
  for (let i = 0; i < 7; i++)
    box(
      arcade,
      cream,
      -0.29 + i * 0.095,
      1.54 - (i % 3) * 0.055,
      -0.055,
      0.065,
      0.04,
      0.02,
    );
  box(arcade, "#d99261", 0, 1.78, 0.08, 1.02, 0.14, 0.4);
  tube(arcade, dark, -0.22, 1.14, -0.3, 0.024, 0.15);
  ball(arcade, "#cc6656", -0.22, 1.24, -0.3, 0.057, 0.057, 0.057);
  tube(arcade, brass, 0.22, 1.11, -0.32, 0.056, 0.038);
  // Batch the fixed furnishings by material; avatars remain individually animated.
  room.updateMatrixWorld(true);
  const batches = new Map<THREE.Material, THREE.BufferGeometry[]>();
  room.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    const m = object as Body;
    const geometry = m.geometry.index
      ? m.geometry.toNonIndexed()
      : m.geometry.clone();
    geometry.applyMatrix4(m.matrixWorld);
    const list = batches.get(m.material) ?? [];
    list.push(geometry);
    batches.set(m.material, list);
  });
  room.clear();
  const merged: THREE.BufferGeometry[] = [];
  for (const [mat, list] of batches) {
    const geometry = mergeGeometries(list)!;
    merged.push(geometry);
    const m = new THREE.Mesh(geometry, mat);
    m.castShadow = true;
    m.receiveShadow = true;
    room.add(m);
    list.forEach((g) => g.dispose());
  }

  function avatar(id: string, slot: number) {
    const hash = Array.from(id).reduce(
      (h, ch) => (Math.imul(h, 31) + ch.charCodeAt(0)) >>> 0,
      0,
    );
    const { x, z } = seats[slot];
    const root = group(room, x + 0.45, 0, z - 0.63, -0.46);
    const body = group(root, 0, 0.56, 0);
    const skin = skins[hash % skins.length],
      shirt = shirts[hash % shirts.length],
      locks = hair[(hash >>> 4) % hair.length];
    ball(body, shirt, 0, 0.38, 0, 0.3, 0.4, 0.225);
    tube(body, skin, 0, 0.72, 0.01, 0.12, 0.21);
    const head = group(body, 0, 0.97, 0);
    ball(head, skin, 0, 0.02, 0, 0.315, 0.34, 0.285);
    ball(head, locks, 0, 0.215, -0.045, 0.322, 0.207, 0.286);
    ball(head, locks, -0.19, 0.132, 0.128, 0.131, 0.16, 0.135);
    const hips: THREE.Group[] = [],
      knees: THREE.Group[] = [];
    for (const side of [-1, 1]) {
      ball(head, skin, side * 0.303, 0.014, 0, 0.067, 0.095, 0.063);
      ball(head, "#3d3533", side * 0.118, 0.053, 0.256, 0.031, 0.042, 0.026);
      const hip = group(body, side * 0.15, 0.03, 0.01);
      hips.push(hip);
      rod(hip, "#414e5b", [0, 0, 0], [0, -0.31, 0], 0.113);
      const knee = group(hip, 0, -0.31, 0);
      knees.push(knee);
      rod(knee, "#414e5b", [0, 0, 0], [0, -0.31, 0], 0.095);
      ball(knee, "#dfd7b9", 0, -0.32, 0.055, 0.11, 0.093, 0.17);
    }
    ball(head, skin, 0, -0.016, 0.279, 0.061, 0.073, 0.062);
    if (slot === 0) {
      for (const side of [-1, 1]) {
        mesh(head, geometries.rim, dark, side * 0.117, 0.062, 0.28, 1, 0.86, 1);
      }
      box(head, dark, 0, 0.067, 0.283, 0.065, 0.018, 0.022);
    }
    if (hash % 3 === 1) {
      ball(head, locks, 0, 0.29, -0.2, 0.17, 0.17, 0.17);
      ball(head, locks, 0.24, 0.035, -0.07, 0.085, 0.21, 0.16);
    }
    if (hash % 3 === 2) {
      for (let i = 0; i < 7; i++) {
        const a = i * 2.4;
        ball(
          head,
          locks,
          Math.cos(a) * 0.22,
          0.22 + (i % 2) * 0.045,
          Math.sin(a) * 0.19,
          0.13,
          0.133,
          0.14,
        );
      }
    }

    const arms = [-1, 1].map((side) => {
      const arm = group(body, side * 0.232, 0.57, 0.02);
      rod(arm, shirt, [0, 0, 0], [side * 0.09, -0.19, 0.115], 0.113);
      rod(
        arm,
        skin,
        [side * 0.09, -0.19, 0.115],
        [side * 0.055, -0.15, 0.36],
        0.077,
      );
      ball(arm, skin, side * 0.055, -0.15, 0.37, 0.086, 0.084, 0.09);
      return arm;
    });
    const game = group(body, 0, 0.42, 0.38);
    box(game, "#714e69", 0, 0, 0, 0.46, 0.21, 0.09);
    box(game, "#90cbb6", 0, 0.012, -0.052, 0.27, 0.14, 0.014);
    ball(game, brass, 0.18, 0.018, -0.05, 0.027, 0.027, 0.018);
    game.visible = false;
    const speech = group(root, 0, 1.94, 0);
    ball(speech, "#fff4cf", 0.48, 0, 0, 0.29, 0.145, 0.052);
    ball(speech, "#fff4cf", 0.29, -0.095, 0, 0.083, 0.074, 0.036);
    for (const x of [0.36, 0.48, 0.6])
      ball(speech, dark, x, 0, 0.052, 0.026, 0.028, 0.015);
    speech.visible = false;
    return {
      speech,
      game,
      hips,
      knees,
      root,
      body,
      head,
      arms,
    };
  }
  return {
    room,
    avatar,
    dispose() {
      disposed = true;
      Object.values(geometries).forEach((g) => g.dispose());
      [...extras, ...merged].forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}
