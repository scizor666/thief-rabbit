import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

// Shapes follow the child's drawings: thick dark marker outlines around simple, round, flat-coloured parts.
const ramp = new THREE.DataTexture(new Uint8Array([150, 205, 255]), 3, 1, THREE.RedFormat);
ramp.minFilter = ramp.magFilter = THREE.NearestFilter; ramp.needsUpdate = true;
export const toon = (color: number) => new THREE.MeshToonMaterial({ color, gradientMap: ramp });

const inkMats = new Map<string, THREE.MeshBasicMaterial>();
export function ink(width: number, color = 0x2a2523): THREE.MeshBasicMaterial {
  const k = `${width}/${color}`;
  let m = inkMats.get(k);
  if (!m) {
    m = new THREE.MeshBasicMaterial({ color, side: THREE.BackSide });
    m.onBeforeCompile = s => {
      s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `vec3 transformed = position + normal * ${width.toFixed(4)};`);
    };
    m.customProgramCacheKey = () => 'ink' + width;
    inkMats.set(k, m);
  }
  return m;
}
/** Outline needs one shared normal per corner, otherwise it splits open at hard edges. */
export function hull(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const c = new THREE.BufferGeometry();
  c.setAttribute('position', g.getAttribute('position')); if (g.index) c.setIndex(g.index);
  const m = mergeVertices(c.clone(), 1e-3); m.computeVertexNormals(); return m;
}
export function part(g: THREE.BufferGeometry, color: number | THREE.Material, width = 0.028): THREE.Mesh {
  const m = new THREE.Mesh(g, typeof color === 'number' ? toon(color) : color);
  m.castShadow = true;
  if (width) { const o = new THREE.Mesh(hull(g), ink(width)); o.name = 'ink'; m.add(o); }
  return m;
}
const ball = (rx: number, ry = rx, rz = rx, seg = 24) => new THREE.SphereGeometry(1, seg, Math.round(seg * 0.7)).scale(rx, ry, rz);
const at = <T extends THREE.Object3D>(o: T, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): T => { o.position.set(x, y, z); o.rotation.set(rx, ry, rz); return o; };
const BLACK = 0x231f1e;
const line = (pts: number[][], r = 0.02) => new THREE.Mesh(
  new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...(p as [number, number, number])))), 16, r, 6), new THREE.MeshBasicMaterial({ color: BLACK }));

export interface Rig {
  root: THREE.Group; body: THREE.Group; head: THREE.Group; legs: THREE.Object3D[]; arms: THREE.Object3D[]; ears: THREE.Object3D[]; tail: THREE.Object3D;
  phase: number; squash: number;
  /** 1 right after something landed on top, then fades. */
  hit: number;
}
function rig(): Rig {
  const root = new THREE.Group(), body = new THREE.Group(), head = new THREE.Group();
  root.add(body); body.add(head);
  return { root, body, head, legs: [], arms: [], ears: [], tail: new THREE.Group(), phase: 0, squash: 0, hit: 0 };
}

export function makeRabbit(): Rig & { loot: THREE.Object3D[] } {
  const r = rig(), W = 0xfbfaf6;
  r.body.add(at(part(ball(0.36, 0.43, 0.33), W), 0, 0.56, 0));
  r.head.position.set(0, 0.92, 0); r.head.add(at(part(ball(0.43, 0.41, 0.41), W), 0, 0.36, 0));
  for (const s of [-1, 1]) {
    const ear = new THREE.Group(); at(ear, s * 0.2, 0.7, 0, 0, 0, -s * 0.1);
    ear.add(at(part(ball(0.11, 0.3, 0.07), W), 0, 0.22, 0), at(part(ball(0.06, 0.2, 0.03), 0xf6c9cf, 0), 0, 0.22, 0.055));
    r.head.add(ear); r.ears.push(ear);
    r.head.add(at(part(ball(0.055, 0.08, 0.03), BLACK, 0), s * 0.15, 0.42, 0.375, 0, s * 0.35), at(part(ball(0.017), 0xffffff, 0), s * 0.15 + 0.015, 0.45, 0.41));
    r.head.add(at(part(ball(0.06, 0.035, 0.02), 0xf9b8c0, 0), s * 0.27, 0.28, 0.32, 0, s * 0.6));
    const arm = new THREE.Group(); at(arm, s * 0.29, 0.72, 0.12);
    arm.add(at(part(ball(0.08, 0.15, 0.08), W, 0.022), 0, -0.1, 0.06, -0.6)); r.body.add(arm); r.arms.push(arm);
    const leg = new THREE.Group(); at(leg, s * 0.16, 0.25, 0);
    leg.add(at(part(ball(0.1, 0.15, 0.14), W, 0.022), 0, -0.12, 0.04)); r.root.add(leg); r.legs.push(leg);
  }
  // the "w" mouth
  r.head.add(line([[-0.11, 0.3, 0.385], [-0.08, 0.235, 0.39], [-0.03, 0.235, 0.4], [0, 0.285, 0.408], [0.03, 0.235, 0.4], [0.08, 0.235, 0.39], [0.11, 0.3, 0.385]], 0.014));
  at(r.tail, 0, 0.42, -0.36); r.tail.add(part(ball(0.13), W)); r.body.add(r.tail);
  const loot = [-1, 1].map(s => { const c = makeCarrot(0.62); at(c, s * 0.17, 0.72, -0.42, 0.15, Math.PI, s * 0.35); c.visible = false; r.body.add(c); return c; });
  return { ...r, loot };
}

export function makeFox(): Rig {
  const r = rig(), O = 0xf0791e, C = 0xfff6e6;
  r.body.add(at(part(ball(0.44, 0.47, 0.4), O, 0.032), 0, 0.68, 0));
  // white triangle on her tummy, wrapped onto the body
  const tri = new THREE.CircleGeometry(0.3, 40), tp = tri.attributes.position;
  for (let i = 0; i < tp.count; i++) {
    let x = tp.getX(i), y = tp.getY(i) * 1.25; x *= 0.35 + 0.65 * Math.max(0, (0.38 - y) / 0.75);
    tp.setXYZ(i, x, y, 0.41 * Math.sqrt(Math.max(0, 1 - (x / 0.44) ** 2 - (y / 0.47) ** 2)) + 0.012);
  }
  tri.computeVertexNormals(); r.body.add(at(part(tri, C, 0), 0, 0.68, 0));
  // upside-down triangle head: wide flat top, narrow chin
  const hg = ball(1, 1, 1, 32), hp = hg.attributes.position;
  for (let i = 0; i < hp.count; i++) {
    const y = hp.getY(i), k = (y + 1) / 2, w = 0.36 + 0.42 * Math.pow(k, 0.8);
    hp.setXYZ(i, hp.getX(i) * w, (y > 0.35 ? 0.35 + (y - 0.35) * 0.45 : y) * 0.52, hp.getZ(i) * (0.32 + 0.14 * k));
  }
  hg.computeVertexNormals();
  r.head.position.set(0, 1.08, 0); r.head.add(at(part(hg, O, 0.032), 0, 0.46, 0));
  r.head.add(at(part(ball(0.18, 0.15, 0.25), C), 0, 0.2, 0.32), at(part(ball(0.065, 0.05, 0.05), BLACK, 0), 0, 0.28, 0.56));
  r.head.add(line([[-0.09, 0.09, 0.5], [-0.05, 0.15, 0.55], [0, 0.165, 0.565], [0.05, 0.15, 0.55], [0.09, 0.09, 0.5]], 0.015));
  for (const s of [-1, 1]) {
    r.head.add(at(part(ball(0.055, 0.075, 0.03), BLACK, 0), s * 0.21, 0.45, 0.4, 0, s * 0.35), at(part(ball(0.016), 0xffffff, 0), s * 0.21 + 0.015, 0.475, 0.432));
    r.head.add(at(part(new THREE.CapsuleGeometry(0.03, 0.17, 4, 8), BLACK, 0), s * 0.22, 0.565, 0.405, 0, 0, s * (Math.PI / 2 + 0.55)));
    r.head.add(line([[s * 0.255, 0.46, 0.405], [s * 0.33, 0.5, 0.4]], 0.012), line([[s * 0.26, 0.43, 0.4], [s * 0.335, 0.44, 0.395]], 0.012));
    const ear = new THREE.Group(); at(ear, s * 0.45, 0.6, 0, 0, 0, -s * 0.18);
    ear.add(at(part(ball(0.16, 0.24, 0.1), O), 0, 0.12, 0), at(part(ball(0.09, 0.15, 0.04), 0xffc08a, 0), 0, 0.12, 0.08));
    r.head.add(ear); r.ears.push(ear);
    const arm = new THREE.Group(); at(arm, s * 0.38, 0.88, 0.05);
    arm.add(at(part(ball(0.09, 0.21, 0.09), O, 0.025), s * 0.13, -0.05, 0, 0, 0, s * 1.0)); r.body.add(arm); r.arms.push(arm);
    // pointed leaf-shaped feet
    const leg = new THREE.Group(); at(leg, s * 0.2, 0.34, 0);
    leg.add(at(part(new THREE.LatheGeometry([[0, -0.2], [0.08, -0.1], [0.11, 0.02], [0.08, 0.13], [0, 0.2]].map(p => new THREE.Vector2(p[0], p[1])), 16), O, 0.025), 0, -0.14, 0.03)); r.root.add(leg); r.legs.push(leg);
  }
  // tail: thin orange base, white band, orange tip, as drawn
  const prof = (a: number, b: number) => { const v: THREE.Vector2[] = []; for (let i = 0; i <= 10; i++) { const t = a + (b - a) * i / 10; v.push(new THREE.Vector2(0.07 * (1 - t) + 0.24 * Math.pow(Math.sin(Math.PI * Math.min(1, t * t * 0.62 + 0.38 * t)), 0.8) * (t > 0 ? 1 : 0), t * 1.25)); } return new THREE.LatheGeometry(v, 20); };
  at(r.tail, 0, 0.5, -0.34, -0.75);
  r.tail.add(part(prof(0, 0.45), O), part(prof(0.45, 0.78), C), part(prof(0.78, 1), O)); r.body.add(r.tail);
  return r;
}

export function makeCarrot(k = 1): THREE.Group {
  const g = new THREE.Group(), p = [[0, -0.75], [0.05, -0.7], [0.14, -0.4], [0.23, 0], [0.27, 0.22], [0.24, 0.34], [0.12, 0.4], [0, 0.41]].map(a => new THREE.Vector2(a[0], a[1]));
  g.add(part(new THREE.LatheGeometry(p, 18), 0xff7a1a, 0.026));
  for (const s of [-1, 1]) g.add(at(part(new THREE.CapsuleGeometry(0.024, 0.07, 3, 6), BLACK, 0), s * 0.1, 0.17, 0.245, 0, 0, Math.PI / 2 + s * 0.35));
  const leaves: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 6; i++) { const l = ball(0.055, 0.24, 0.035, 10).translate(0, 0.22, 0).rotateX(i ? 0.42 : 0).rotateY(i * 1.257); leaves.push(l); }
  g.add(at(part(mergeGeometries(leaves), 0x12805a, 0.022), 0, 0.37, 0)); g.scale.setScalar(k); return g;
}

export function makeHouse(): THREE.Group {
  const g = new THREE.Group(), W = 4.4, H = 5, Y = 0xf2ae22, B = 0x9a5a2c, box = (x: number, y: number, z: number) => new THREE.BoxGeometry(x, y, z);
  const shape = new THREE.Shape(); shape.moveTo(-W / 2, 0); shape.lineTo(W / 2, 0); shape.lineTo(W / 2, H); shape.lineTo(0, H + 3.4); shape.lineTo(-W / 2, H); shape.closePath();
  g.add(at(part(new THREE.ExtrudeGeometry(shape, { depth: W, bevelEnabled: false }), Y, 0.06), 0, 0, -W / 2));
  const a = Math.atan2(3.4, W / 2), L = Math.hypot(3.4, W / 2) + 0.75;
  for (const s of [-1, 1]) g.add(at(part(box(L, 0.26, W + 0.9), B, 0.05), s * (W / 4 + 0.13), H + 1.7 - 0.05, 0, 0, 0, -s * a));
  const planks: THREE.BufferGeometry[] = [];
  for (let i = -3; i <= 3; i++) for (const z of [-1, 1]) { planks.push(box(0.035, H - 0.1, 0.02).translate(i * 0.62, H / 2, z * (W / 2 + 0.005))); planks.push(box(0.02, H - 0.1, 0.035).translate(z * (W / 2 + 0.005), H / 2, i * 0.62)); }
  g.add(part(mergeGeometries(planks), 0xc98612, 0));
  g.add(at(part(box(1.4, 2.3, 0.14), 0xa8622f, 0.04), 0, 1.15, W / 2 + 0.05), at(part(ball(0.08), 0xffd75e, 0.02), 0.45, 1.15, W / 2 + 0.18), at(part(box(1.8, 0.25, 0.3), B, 0.04), 0, 2.42, W / 2 + 0.1));
  for (const q of [0, 1, 2, 3]) {
    const w = new THREE.Group();
    w.add(part(box(1.35, 1.35, 0.12), B, 0.04), at(part(box(1.08, 1.08, 0.14), 0x2aa5c9, 0), 0, 0, 0.02), at(part(box(0.1, 1.1, 0.18), B, 0), 0, 0, 0.02), at(part(box(1.1, 0.1, 0.18), B, 0), 0, 0, 0.02));
    const h = new THREE.Group(); h.rotation.y = q * Math.PI / 2; h.add(at(w, 0, q ? 2.7 : 4.1, W / 2 + 0.04)); g.add(h);
  }
  const c = makeCarrot(2.7); at(c, 0.1, H + 4.4, 0, 0, 0, -1.05); g.add(c);
  return g;
}

export function makeProp(kind: 'tree' | 'rock' | 'bush', r: number, rot: number): THREE.Group {
  const g = new THREE.Group(); g.rotation.y = rot;
  if (kind === 'rock') {
    const d = mergeVertices(new THREE.DodecahedronGeometry(r * 1.1, 1).deleteAttribute('uv').deleteAttribute('normal'), 1e-3); d.scale(1, 0.75, 0.95); d.computeVertexNormals();
    g.add(at(part(d, 0xb9a58c, 0.045), 0, r * 0.45, 0));
  } else if (kind === 'bush') {
    const b = [[0, 0.62, 0, 0.75], [0.5, 0.42, 0.1, 0.55], [-0.5, 0.42, 0.15, 0.56], [0.05, 0.4, 0.5, 0.55], [-0.05, 0.42, -0.5, 0.56]].map(([x, y, z, s]) => ball(s * r, s * r * 0.95, s * r, 16).translate(x * r, y * r, z * r));
    g.add(part(mergeGeometries(b), rot % 1 < 0.5 ? 0x4c9f3a : 0x5aae3c, 0.05));
  } else {
    g.add(at(part(new THREE.CylinderGeometry(0.28, 0.45, 3.2, 10), 0x8a5a35, 0.045), 0, 1.6, 0));
    const f = [[0, 4.4, 0, 1.6], [1.1, 3.8, 0.2, 1.1], [-1, 3.9, 0.4, 1.15], [0.1, 3.8, -1.1, 1.1], [0, 3.7, 1.1, 1]].map(([x, y, z, s]) => ball(s, s * 0.9, s, 18).translate(x, y, z));
    g.add(part(mergeGeometries(f), 0x77bd43, 0.06));
  }
  return g;
}
export function makeHole(): THREE.Group {
  const g = new THREE.Group();
  const rim = part(new THREE.TorusGeometry(1.02, 0.2, 10, 28).rotateX(Math.PI / 2).scale(1, 0.7, 1), 0x8f6039, 0.04); rim.position.y = 0.05;
  const pit = new THREE.Mesh(new THREE.CircleGeometry(1, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x0d0b0b })); pit.position.y = 0.07;
  g.add(rim, pit); return g;
}

/** Procedural animation: everything is driven by speed, height and mood. */
export function animate(r: Rig, dt: number, time: number, o: { speed: number; air: number; kind: 'rabbit' | 'fox'; mood?: 'dizzy' | 'laugh' | 'sit' | 'happy'; pull?: number }) {
  const run = Math.min(1, o.speed / 5), hop = o.kind === 'rabbit';
  r.phase += dt * (hop ? 9 + o.speed * 0.9 : 6 + o.speed * 1.5) * (run > 0.05 ? 1 : 0.25);
  const s = Math.sin(r.phase), c = Math.cos(r.phase), air = o.air > 0;
  const bob = run > 0.05 && !air ? Math.abs(s) * (hop ? 0.24 : 0.1) * run : Math.sin(time * 2.6) * 0.012;
  r.squash += ((air ? 0.12 : run > 0.05 ? (Math.abs(s) - 0.5) * 0.12 * run : 0) - r.squash) * Math.min(1, dt * 16);
  r.hit = Math.max(0, r.hit - dt * 4); const q = r.squash - r.hit * 0.3;
  r.body.position.y = bob; r.body.scale.set(1 - q * 0.5, 1 + q, 1 - q * 0.5);
  r.body.rotation.set(run * (hop ? 0.16 : 0.22), 0, !hop ? s * 0.05 * run : 0); r.head.rotation.set(-run * 0.1, 0, 0); r.root.rotation.x = 0;
  r.legs.forEach((l, i) => { l.position.y = (hop ? 0.25 : 0.34) + bob; l.rotation.x = air ? 0.7 : hop ? s * 0.9 * run : (i ? s : -s) * 0.9 * run; });
  r.arms.forEach((a, i) => { a.rotation.set(air ? -1.4 : (i ? -c : c) * 0.7 * run, 0, 0); });
  r.ears.forEach((e, i) => { e.rotation.x = -run * (hop ? 0.6 : 0.25) - (air ? 0.4 : 0) + Math.sin(time * 1.7 + i * 2) * 0.05; });
  r.tail.rotation.z = Math.sin(time * (run > 0.05 ? 10 : 3)) * (hop ? 0.1 : 0.3);
  // Pulling: feet planted, arms out to the leaves, one slow lean backwards. The body must never rock back and forth.
  const pull = o.pull ?? 0; r.arms.forEach(a => { a.scale.y = pull > 0 ? 2.2 + 0.4 * pull : 1; });
  if (pull > 0) {
    r.body.position.y = -0.03 * pull; r.body.rotation.set(-0.06 - 0.2 * pull, 0, 0); r.head.rotation.set(0.12, 0, 0);
    r.arms.forEach((a, i) => { a.rotation.set(-1.7 + 0.25 * pull, 0, (i ? -1 : 1) * 0.3); });
    r.legs.forEach(l => { l.position.y = 0.25; l.rotation.x = -0.35; }); r.ears.forEach(e => { e.rotation.x = -0.15 - 0.45 * pull; }); r.tail.rotation.z = 0;
  }
  if (o.mood === 'dizzy' || o.mood === 'sit') { r.head.rotation.set(Math.sin(time * 5) * 0.22, 0, Math.cos(time * 5) * 0.28); r.body.rotation.z = Math.sin(time * 5) * 0.08; }
  if (o.mood === 'sit') { r.body.position.y = -0.24; r.legs.forEach(l => { l.position.y = 0.16; l.rotation.x = -1.4; }); }
  if (o.mood === 'laugh' || o.mood === 'happy') { r.body.position.y = Math.abs(Math.sin(time * 9)) * 0.14; r.arms.forEach((a, i) => { a.rotation.z = (i ? 1 : -1) * (0.6 + Math.sin(time * 18) * 0.25); }); r.head.rotation.x = -0.2; }
}
