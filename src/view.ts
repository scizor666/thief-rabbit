import * as THREE from 'three';
import { HALF } from './config';
import { type Level, segHouse, type Vec } from './level';
import { animate, hull, ink, makeCarrot, makeFox, makeHole, makeHouse, makeProp, makeRabbit, toon } from './models';
import type { World } from './world';

const RAYS = 36;
interface Fade { mats: THREE.Material[]; inks: THREE.Object3D[]; pos: Vec; r: number; tall: boolean; o: number }
interface Bit { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; size: number }

export class View {
  readonly renderer: THREE.WebGLRenderer; readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(58, 1, 0.1, 260);
  yaw = 0; pitch = 0.42; zoom = 7.5; private lastDrag = 9;
  private sun = new THREE.DirectionalLight(0xfff3d6, 2.6); private round = new THREE.Group();
  private rabbit = makeRabbit(); private fox = makeFox(); private carrots: THREE.Group[] = []; private fly: number[] = []; private crumbs = 0; private flies: THREE.Group[] = []; private clues: THREE.Mesh[] = [];
  private fades: Fade[] = []; private cone: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private bits: Bit[] = []; private bitMesh: THREE.InstancedMesh; private bitNext = 0;
  private mark: Record<string, THREE.Sprite> = {}; private stars = new THREE.Group(); private time = 0; private grass = { value: 0 }; private bald = { value: new THREE.Vector2() };
  private level!: Level; private look = new THREE.Vector3(); private exit = 0; private sprint = 0; private grassMesh!: THREE.InstancedMesh;
  /** 0 is full quality; slow devices step up to 3. */
  quality = 0; private slow = 0; private span = 0; private count = 0; private settleT = 2;

  constructor(canvas: HTMLCanvasElement, private low: boolean) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
        this.renderer.shadowMap.enabled = true;
    const s = this.scene; s.background = this.sky(); s.fog = new THREE.Fog(0xcdeefb, 60, 190);
    s.add(new THREE.HemisphereLight(0xe6f6ff, 0x9ccf6a, 1.7), this.sun, this.sun.target);
    this.sun.castShadow = true; this.sun.shadow.mapSize.setScalar(low ? 1024 : 2048); this.sun.shadow.normalBias = 0.05; this.sun.shadow.bias = -0.0005;
    Object.assign(this.sun.shadow.camera, { left: low ? -17 : -24, right: low ? 17 : 24, top: low ? 17 : 24, bottom: low ? -17 : -24, near: 1, far: 90 });
    this.surroundings();

    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((RAYS + 2) * 3), 3));
    const idx: number[] = []; for (let i = 0; i < RAYS; i++) idx.push(0, i + 1, i + 2); g.setIndex(idx);
    this.cone = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xffe14d, transparent: true, opacity: 0.32, depthWrite: false, side: THREE.DoubleSide })); this.cone.frustumCulled = false;
    this.bitMesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshBasicMaterial(), 160); this.bitMesh.frustumCulled = false;
    for (let i = 0; i < 160; i++) { this.bits.push({ x: 0, y: -9, z: 0, vx: 0, vy: 0, vz: 0, life: 0, size: 0 }); this.bitMesh.setColorAt(i, new THREE.Color(1, 1, 1)); }
    for (const [k, c] of [['?', '#ffd23e'], ['!', '#ff4b3a']]) { this.mark[k] = this.label(k, c); s.add(this.mark[k]); }
    for (let i = 0; i < 4; i++) { const st = this.label('★', '#ffd23e'); st.scale.setScalar(0.45); st.position.set(Math.cos(i * 1.57) * 0.6, 0, Math.sin(i * 1.57) * 0.6); st.visible = true; this.stars.add(st); }
    s.add(this.cone, this.bitMesh, this.stars, this.rabbit.root, this.fox.root, this.round);
    this.resize(); new ResizeObserver(() => this.resize()).observe(canvas);
  }
  private resize() {
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, [this.low ? 1.75 : 2, 1.35, 1, 0.75][this.quality]));
    this.renderer.setSize(innerWidth, innerHeight, false); this.camera.aspect = innerWidth / innerHeight; this.camera.fov = innerWidth < innerHeight ? 72 : 58; this.camera.updateProjectionMatrix(); }

  private canvas(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
    const e = document.createElement('canvas'); e.width = w; e.height = h; draw(e.getContext('2d')!); const t = new THREE.CanvasTexture(e); t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  private sky() { return this.canvas(4, 256, c => { const g = c.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, '#58bdf0'); g.addColorStop(0.6, '#bfe9fa'); g.addColorStop(1, '#e8f8ea'); c.fillStyle = g; c.fillRect(0, 0, 4, 256); }); }
  private label(t: string, color: string) {
    const m = new THREE.Sprite(new THREE.SpriteMaterial({ depthTest: false, map: this.canvas(128, 128, c => { c.font = '900 110px "Trebuchet MS",sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineWidth = 16; c.lineJoin = 'round'; c.strokeStyle = '#2a2523'; c.strokeText(t, 64, 68); c.fillStyle = color; c.fillText(t, 64, 68); }) }));
    m.visible = false; m.renderOrder = 5; return m;
  }

  private surroundings() {
    const s = this.scene;
    // lawn coloured with "marker strokes", like the drawing
    const tex = this.canvas(512, 512, c => {
      c.fillStyle = '#86cc3a'; c.fillRect(0, 0, 512, 512); c.lineCap = 'round';
      for (let i = 0; i < 900; i++) { const x = Math.random() * 512, y = Math.random() * 512, l = 30 + Math.random() * 50; c.strokeStyle = ['#7cc332', '#92d544', '#74ba2f', '#9bdb52'][i % 4]; c.globalAlpha = 0.55; c.lineWidth = 4 + Math.random() * 5; for (const [ox, oy] of [[0, 0], [512, 0], [0, 512], [-512, 0], [0, -512]]) { c.beginPath(); c.moveTo(x + ox, y + oy); c.lineTo(x + ox + l * 0.3, y + oy + l); c.stroke(); } }
    });
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(34, 34); tex.anisotropy = 4;
    const ground = new THREE.Mesh(new THREE.CircleGeometry(200, 48).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: tex })); ground.receiveShadow = true; s.add(ground);

    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
    const instanced = (g: THREE.BufferGeometry, mat: THREE.Material, ms: THREE.Matrix4[], w: number) => {
      for (const [geo, mt] of [[g, mat], [hull(g), ink(w)]] as const) { const im = new THREE.InstancedMesh(geo, mt, ms.length); ms.forEach((x, i) => im.setMatrixAt(i, x)); im.castShadow = mt === mat; im.frustumCulled = false; s.add(im); }
    };
    const pickets: THREE.Matrix4[] = [], rails: THREE.Matrix4[] = [];
    for (let side = 0; side < 4; side++) {
      q.setFromAxisAngle(up, side * Math.PI / 2);
      for (let i = -HALF; i < HALF; i += 1) pickets.push(m.clone().compose(v.set(i + 0.5, 0, HALF).applyQuaternion(q), q, one));
      for (const y of [0.5, 1.15]) rails.push(m.clone().compose(v.set(0, y, HALF + 0.08).applyQuaternion(q), q, one));
    }
    const pk = new THREE.Shape(); pk.moveTo(-0.24, 0); pk.lineTo(0.24, 0); pk.lineTo(0.24, 1.35); pk.lineTo(0, 1.7); pk.lineTo(-0.24, 1.35); pk.closePath();
    instanced(new THREE.ExtrudeGeometry(pk, { depth: 0.12, bevelEnabled: false }).translate(0, 0, -0.1), toon(0xc07a43), pickets, 0.035);
    instanced(new THREE.BoxGeometry(HALF * 2, 0.18, 0.1), toon(0x9d5f32), rails, 0.03);

    const hills: THREE.Matrix4[] = [], trees: THREE.Matrix4[] = [], clouds: THREE.Matrix4[] = [];
    q.identity();
    for (let i = 0; i < 16; i++) { const a = i / 16 * 6.28, d = 120 + (i * 37 % 30); hills.push(m.clone().compose(v.set(Math.cos(a) * d, -9, Math.sin(a) * d), q, new THREE.Vector3(32, 20 + (i * 13 % 9), 32))); }
    for (let i = 0; i < 46; i++) { const a = i * 2.399, d = HALF * 1.5 + (i * 17 % 32); trees.push(m.clone().compose(v.set(Math.cos(a) * d, 4, Math.sin(a) * d), q, new THREE.Vector3(3 + i % 3, 5 + i % 4, 3 + i % 3))); }
    for (let i = 0; i < 12; i++) for (let j = 0; j < 4; j++) { const a = i * 0.52 + (i % 3) * 0.1; clouds.push(m.clone().compose(v.set(Math.cos(a) * 150 + (j - 1.5) * 8, 42 + i % 4 * 9 + (j % 2) * 2, Math.sin(a) * 150), q, new THREE.Vector3(7, 4 + (j % 3), 6))); }
    const sph = new THREE.SphereGeometry(1, 18, 12);
    instanced(sph, toon(0x8fcf5b), hills, 0.001); instanced(sph, toon(0x5fae3f), trees, 0.02);
    const cl = new THREE.InstancedMesh(sph, new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false }), clouds.length); clouds.forEach((x, i) => cl.setMatrixAt(i, x)); cl.frustumCulled = false; s.add(cl);

    // grass tufts that sway
    const blade = new THREE.BufferGeometry(), pos: number[] = [];
    for (let i = 0; i < 4; i++) { const a = i * 1.7, x = Math.cos(a) * 0.12, z = Math.sin(a) * 0.12, h = 0.3 + (i % 3) * 0.1, c = Math.cos(a + 1) * 0.045, d = Math.sin(a + 1) * 0.045; pos.push(x - c, 0, z - d, x + c, 0, z + d, x * 1.9, h, z * 1.9); }
    blade.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    const gm = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
    gm.onBeforeCompile = sh => { sh.uniforms.uT = this.grass; sh.uniforms.uHole = this.bald; sh.vertexShader = 'uniform float uT; uniform vec2 uHole;\n' + sh.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position; transformed.x += sin(uT * 2.0 + instanceMatrix[3].x + instanceMatrix[3].z) * 0.12 * position.y; transformed *= step(1.35, distance(instanceMatrix[3].xz, uHole));'); };
    const n = this.low ? 6000 : 15000, gr = new THREE.InstancedMesh(blade, gm, n), col = new THREE.Color();
    for (let i = 0; i < n; i++) { q.setFromAxisAngle(up, Math.random() * 6.28); const k = 0.7 + Math.random() * 0.7; gr.setMatrixAt(i, m.compose(v.set((Math.random() * 2 - 1) * HALF, 0, (Math.random() * 2 - 1) * HALF), q, new THREE.Vector3(k, k, k))); gr.setColorAt(i, col.set([0x5da828, 0x6cb82f, 0xa5e05a, 0x4f9a26][i % 4])); }
    gr.frustumCulled = false; s.add(gr); this.grassMesh = gr;
  }

  /** Watches the real frame rate and trades sharpness, then shadows and grass, for smoothness. */
  watch(dt: number) {
    if (this.settleT > 0) { this.settleT -= dt; return; }
    if (dt > 0.25) return; // a hiccup or a return from the background, not a slow device
    this.span += dt; this.count++;
    if (this.span < 1.5) return;
    this.slow = this.count / this.span < 42 ? this.slow + 1 : 0; this.span = this.count = 0;
    if (this.slow >= 2 && this.quality < 3) this.setQuality(this.quality + 1);
  }
  setQuality(q: number) {
    this.quality = q; this.slow = 0; this.settleT = 1;
    this.sun.castShadow = q < 2; this.grassMesh.count = Math.round(this.grassMesh.instanceMatrix.count * [1, 0.75, 0.5, 0.25][q]);
    this.resize();
  }

  /** Builds the scenery of a new round. */
  load(w: World) {
    this.level = w.level;
    this.round.traverse(o => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); if (o.name !== 'ink') (o.material as THREE.Material).dispose(); } });
    this.round.clear(); this.fades = []; this.carrots = []; this.fly = w.carrots.map(() => 0); this.flies = []; this.clues = []; this.exit = 0;
    const l = w.level, h = makeHouse(); h.position.set(l.house.x, 0, l.house.z); h.rotation.y = l.house.rot; this.round.add(h);
    for (const p of l.props) {
      const g = makeProp(p.kind, p.r, p.rot); g.position.set(p.x, 0, p.z); this.round.add(g);
      if (p.kind === 'rock') continue;
      const f: Fade = { mats: [], inks: [], pos: p, r: p.kind === 'tree' ? 2.2 : p.r, tall: p.kind === 'tree', o: 1 };
      g.traverse(o => { if (o.name === 'ink') f.inks.push(o); else if (o instanceof THREE.Mesh) f.mats.push(o.material as THREE.Material); }); this.fades.push(f);
    }
    for (const c of l.carrots) { const g = makeCarrot(1.15); g.rotation.order = 'YXZ'; g.position.set(c.x, 0.32, c.z); this.round.add(g); this.carrots.push(g); }
    this.bald.value.set(l.hole.x, l.hole.z); const hole = makeHole(); hole.position.set(l.hole.x, 0, l.hole.z); this.round.add(hole);
    const pawMat = new THREE.MeshBasicMaterial({ color: 0x4c7a24, transparent: true, opacity: 0.75, depthWrite: false });
    for (const c of l.clues) for (const [x, z, r] of [[0, 0, 0.13], [-0.13, 0.17, 0.06], [0, 0.21, 0.06], [0.13, 0.17, 0.06]]) {
      const p = new THREE.Mesh(new THREE.CircleGeometry(r, 12).rotateX(-Math.PI / 2), pawMat.clone());
      p.position.set(c.x + x * Math.cos(c.rot) + z * Math.sin(c.rot), 0.03, c.z - x * Math.sin(c.rot) + z * Math.cos(c.rot)); this.round.add(p); this.clues.push(p);
    }
    for (let i = 0; i < 3; i++) {
      const b = new THREE.Group(), mat = new THREE.MeshBasicMaterial({ color: [0xff7fb0, 0x7fc4ff, 0xffd84d][i], side: THREE.DoubleSide });
      for (const s of [-1, 1]) { const wing = new THREE.Mesh(new THREE.CircleGeometry(0.16, 10).scale(1, 1.3, 1).translate(s * 0.15, 0, 0).rotateX(-Math.PI / 2), mat.clone()); b.add(wing); }
      this.round.add(b); this.flies.push(b);
    }
    this.yaw = w.rabbit.dir; this.pitch = 0.42; this.look.set(w.rabbit.x, 1.2, w.rabbit.z); this.rabbit.root.scale.setScalar(1); this.rabbit.root.visible = true;
  }

  /** Something landed on the fox. */
  squish() { this.fox.hit = 1; }

  drag(dx: number, dy: number) { this.yaw -= dx * 0.005; this.pitch = Math.max(0.12, Math.min(1.2, this.pitch + dy * 0.004)); this.lastDrag = 0; }

  burst(kind: 'dust' | 'dirt' | 'star' | 'party', x: number, y: number, z: number, n: number) {
    const cs = { dust: [0xffffff, 0xe8f3d0], dirt: [0x8f6039, 0x6f4a2c], star: [0xffd23e, 0xffffff], party: [0xff7fb0, 0x7fc4ff, 0xffd84d, 0xff7a1a, 0x7fdc6a] }[kind], p = { dust: 1.2, dirt: 3, star: 4, party: 7 }[kind];
    for (let i = 0; i < n; i++) {
      const k = this.bitNext++ % this.bits.length, a = Math.random() * 6.28, v = p * (0.4 + Math.random() * 0.6);
      this.bits[k] = { x, y, z, vx: Math.cos(a) * v * 0.6, vy: v * (kind === 'dust' ? 0.6 : 1.1), vz: Math.sin(a) * v * 0.6, life: kind === 'party' ? 1.8 : 0.6, size: kind === 'dust' ? 0.14 : 0.1 };
      this.bitMesh.setColorAt(k, new THREE.Color(cs[i % cs.length]));
    }
    if (this.bitMesh.instanceColor) this.bitMesh.instanceColor.needsUpdate = true;
  }

  private sightDist(a: Vec, ang: number, max: number): number {
    const dx = Math.sin(ang), dz = Math.cos(ang); let best = max;
    for (const o of this.level.props) {
      const cx = o.x - a.x, cz = o.z - a.z, r = o.r * 0.88, d2 = cx * cx + cz * cz; if (d2 < o.r * o.r) continue;
      const t = cx * dx + cz * dz, h = r * r - (d2 - t * t); if (t > 0 && h > 0) best = Math.min(best, t - Math.sqrt(h));
    }
    const at = (d: number) => segHouse(a, { x: a.x + dx * d, z: a.z + dz * d }, this.level.house);
    if (at(best)) { let lo = 0, hi = best; for (let i = 0; i < 8; i++) { const m = (lo + hi) / 2; if (at(m)) hi = m; else lo = m; } best = lo; }
    return Math.max(0, best);
  }

  /** `p` holds smoothed positions between two rule steps. */
  frame(dt: number, w: World, p: { rx: number; ry: number; rz: number; fx: number; fz: number }, menu: boolean) {
    this.time += dt; this.grass.value = this.time; const r = w.rabbit, f = w.fox, T = this.time;
    // rabbit
    const R = this.rabbit; R.root.position.set(p.rx, p.ry, p.rz); R.root.rotation.y = r.dir;
    if (w.result === 'escape') { // dives into the hole
      this.exit += dt; const k = Math.min(1, this.exit / 0.8);
      R.root.position.set(p.rx + (w.level.hole.x - p.rx) * k, Math.sin(k * 2.6) * 1.3 - k * k * 1.2, p.rz + (w.level.hole.z - p.rz) * k); R.root.scale.setScalar(Math.max(0.01, 1 - k * k)); R.root.visible = k < 1;
    } else R.root.visible = r.safe <= 0 || !!w.result || Math.sin(T * 26) > -0.3;
    animate(R, dt, T, { speed: w.result ? 0 : r.speed, air: r.y, kind: 'rabbit', pull: r.pull, mood: w.result === 'ko' ? 'happy' : w.result === 'lost' ? 'dizzy' : undefined });
    const landed = w.carried - this.fly.filter(k => k > 0 && k < 1).length; R.loot.forEach((c, i) => { c.visible = landed > i; });
    if (r.pull > 0 && w.reachable) { this.crumbs += dt * 9; while (this.crumbs > 1) { this.crumbs--; this.burst('dirt', w.reachable.x, 0.1, w.reachable.z, 1); } }
    if (!w.result && r.speed > 2 && r.y === 0) { this.sprint += dt * (r.dash > 0 ? 40 : 7); while (this.sprint > 1) { this.sprint--; this.burst('dust', p.rx, 0.1, p.rz, 1); } }
    // fox
    const F = this.fox; F.root.position.set(p.fx, 0, p.fz); F.root.rotation.y = f.dir; 
    animate(F, dt, T, { speed: w.result ? 0 : f.speed, air: 0, kind: 'fox', mood: f.state === 'ko' ? 'sit' : f.state === 'stunned' ? 'dizzy' : f.state === 'gloat' || w.result === 'lost' ? 'laugh' : undefined });
    this.stars.visible = f.state === 'stunned' || f.state === 'ko'; this.stars.position.set(p.fx, f.state === 'ko' ? 1.75 : 2.0, p.fz); this.stars.rotation.y = T * 4;
    const q = !menu && !w.result && (f.state === 'investigate' || f.state === 'search' || (f.state === 'patrol' && f.alert > 0.15)), ex = !menu && !w.result && f.state === 'chase';
    this.mark['?'].visible = q; this.mark['!'].visible = ex; for (const k of ['?', '!']) { this.mark[k].position.set(p.fx, 2.5 + Math.sin(T * 6) * 0.08, p.fz); this.mark[k].scale.setScalar(k === '!' ? 1.1 : 0.85); }
    // what she can see
    const calm = f.state === 'patrol' || f.state === 'investigate' || f.state === 'search' || f.state === 'chase'; this.cone.visible = calm && !w.result && !menu;
    if (this.cone.visible) {
      const ch = f.state === 'chase', max = w.t.sight * (ch ? 1.35 : 1), half = w.t.halfAngle * (ch ? 1.8 : 1), a = this.cone.geometry.attributes.position;
      a.setXYZ(0, p.fx, 0.36, p.fz);
      for (let i = 0; i <= RAYS; i++) { const g = f.dir - half + 2 * half * i / RAYS, d = this.sightDist({ x: p.fx, z: p.fz }, g, max); a.setXYZ(i + 1, p.fx + Math.sin(g) * d, 0.36, p.fz + Math.cos(g) * d); }
      a.needsUpdate = true; this.cone.material.color.set(ch ? 0xff5a3c : 0xffe14d).lerp(new THREE.Color(0xff8a2a), ch ? 0 : f.alert); this.cone.material.opacity = ch ? 0.26 : 0.36;
    }
    // carrots
    w.carrots.forEach((c, i) => {
      const g = this.carrots[i];
      if (c.state === 'carried') { // hops in an arc over his head and onto his back
        const k = this.fly[i] = Math.min(1, this.fly[i] + dt / 0.5); g.visible = k < 1; if (k >= 1) return;
        const bx = p.rx - Math.sin(r.dir) * 0.45, bz = p.rz - Math.cos(r.dir) * 0.45;
        g.position.set(c.x + (bx - c.x) * k, 0.5 + (0.3 + p.ry) * k + Math.sin(Math.PI * k) * 2.5, c.z + (bz - c.z) * k);
        g.rotation.set(k * Math.PI * 2, r.dir + Math.PI, 0); g.scale.setScalar(1.15 - 0.53 * k); return;
      }
      this.fly[i] = 0; g.visible = true; g.scale.setScalar(1.15); const loose = c.state === 'loose', near = c === w.reachable;
      g.position.set(c.x, loose ? 0.75 + Math.sin(T * 4) * 0.1 : 0.32 + (near ? r.pull * 0.45 : 0), c.z); g.rotation.set(near && r.pull > 0 ? 0.3 + r.pull * 0.15 : 0, loose ? T * 2 : Math.atan2(p.rx - c.x, p.rz - c.z), Math.sin(T * (near ? 5 : 2) + i) * (r.pull > 0 && near ? 0.03 : 0.04));
    });
    // clues appear only when he is fairly near
    const hd = Math.hypot(p.rx - w.level.hole.x, p.rz - w.level.hole.z), clue = menu ? 0 : Math.max(0, Math.min(1, (17 - hd) / 4));
    for (const c of this.clues) (c.material as THREE.MeshBasicMaterial).opacity = clue * 0.75;
    this.flies.forEach((b, i) => { const a = T * (0.7 + i * 0.2) + i * 2; b.visible = clue > 0.05; b.scale.setScalar(clue); b.position.set(w.level.hole.x + Math.cos(a) * 1.5, 2.4 + Math.sin(T * 1.8 + i) * 0.4, w.level.hole.z + Math.sin(a) * 1.5); b.rotation.y = -a; b.children.forEach((x, k) => { x.rotation.z = (k ? 1 : -1) * Math.abs(Math.sin(T * 12 + i)) * 1.1; }); });
    // particles
    const m = new THREE.Matrix4(); this.bits.forEach((b, i) => { if (b.life > 0) { b.life -= dt; b.vy -= 9 * dt; b.x += b.vx * dt; b.y = Math.max(0.05, b.y + b.vy * dt); b.z += b.vz * dt; } const s = Math.max(0, Math.min(1, b.life * 3)) * b.size; this.bitMesh.setMatrixAt(i, m.makeScale(s, s, s).setPosition(b.x, b.y, b.z)); }); this.bitMesh.instanceMatrix.needsUpdate = true;
    this.moveCamera(dt, w, p, menu);
    this.sun.target.position.set(p.rx, 0, p.rz); this.sun.position.set(p.rx + 14, 34, p.rz + 18);
    if (menu) { this.sun.target.position.set(w.level.house.x, 0, w.level.house.z); this.sun.position.set(w.level.house.x + 14, 34, w.level.house.z + 18); }
    this.renderer.render(this.scene, this.camera);
  }

  private moveCamera(dt: number, w: World, p: { rx: number; ry: number; rz: number }, menu: boolean) {
    const c = this.camera, h = w.level.house;
    if (menu) { const a = h.rot + Math.sin(this.time * 0.12) * 0.7; c.position.set(h.x + Math.sin(a) * 16, 5.5, h.z + Math.cos(a) * 16); c.lookAt(h.x, 4, h.z); this.fade(c.position, h, 1, 0); return; }
    this.lastDrag += dt; const r = w.rabbit;
    if (this.lastDrag > 1.2 && r.speed > 1 && !w.result) { const d = r.dir - this.yaw, s = Math.sin(d); this.yaw += s * dt * 1.5; }
    this.look.lerp(new THREE.Vector3(p.rx, 1.25 + p.ry * 0.35, p.rz), 1 - Math.exp(-14 * dt));
    const at = (d: number) => new THREE.Vector3(this.look.x - Math.sin(this.yaw) * Math.cos(this.pitch) * d, this.look.y + Math.sin(this.pitch) * d, this.look.z - Math.cos(this.yaw) * Math.cos(this.pitch) * d);
    let d = this.zoom; while (d > 1.6 && segHouse(this.look, at(d), h, 0.35) && at(d).y < 8) d -= 0.25;
    const to = at(d); c.position.lerp(to, c.position.distanceTo(to) > 12 ? 1 : 1 - Math.exp(-12 * dt)); c.lookAt(this.look);
    c.fov += ((innerWidth < innerHeight ? 72 : 58) + (r.dash > 0 && !w.result ? 9 : 0) - c.fov) * Math.min(1, dt * 6); c.updateProjectionMatrix();
    this.fade(c.position, { x: p.rx, z: p.rz }, Math.min(1, dt * 8));
  }
  /** Leaves between the camera and the rabbit turn see-through. */
  private fade(cam: Vec, me: Vec, k: number, low = 0.3) {
    const dx = me.x - cam.x, dz = me.z - cam.z, l = dx * dx + dz * dz || 1;
    for (const f of this.fades) {
      const t = Math.max(0, Math.min(1, ((f.pos.x - cam.x) * dx + (f.pos.z - cam.z) * dz) / l)), d = Math.hypot(cam.x + dx * t - f.pos.x, cam.z + dz * t - f.pos.z);
      const hide = d < f.r + (low ? 0.25 : 2.5) && (f.tall || !low ? t < 0.95 : t > 0.45); f.o += ((hide ? low : 1) - f.o) * k; const clear = f.o < 0.97;
      for (const m of f.mats) { if (m.transparent !== clear) { m.transparent = clear; m.needsUpdate = true; } m.opacity = clear ? f.o : 1; m.depthWrite = !clear; }
      for (const i of f.inks) i.visible = !clear;
    }
  }
}
