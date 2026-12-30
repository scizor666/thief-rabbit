import { CARROTS, HALF } from './config';

export interface Vec { x: number; z: number }
export interface Circle extends Vec { r: number }
/** `soft` things (bushes) hide you and can be walked through. */
export interface Prop extends Circle { kind: 'tree' | 'rock' | 'bush'; rot: number }
export interface House extends Vec { hx: number; hz: number; rot: number }
export interface Level {
  seed: number; house: House; props: Prop[]; carrots: Vec[];
  hole: Vec; clues: (Vec & { rot: number })[]; rabbit: Vec; fox: Vec;
  /** All look-alike hiding places, one of which has the hole. */
  spots: Vec[];
}

export type Rng = () => number;
export function mulberry(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const dist = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.z - b.z);

/** Distance from a point to the house walls; 0 inside. */
export function houseDist(h: House, p: Vec): number {
  return Math.hypot(Math.max(0, Math.abs(p.x - h.x) - h.hx), Math.max(0, Math.abs(p.z - h.z) - h.hz));
}

export function blocked(l: Pick<Level, 'house' | 'props'>, p: Vec, r: number): boolean {
  const m = HALF - 0.4 - r;
  if (Math.abs(p.x) > m || Math.abs(p.z) > m) return true;
  if (houseDist(l.house, p) < r) return true;
  return l.props.some(o => o.kind !== 'bush' && dist(o, p) < o.r + r);
}

/** Pushes a moving circle out of everything solid. */
export function collide(l: Pick<Level, 'house' | 'props'>, p: Vec, r: number): void {
  for (const o of l.props) {
    if (o.kind === 'bush') continue;
    const d = dist(o, p), min = o.r + r;
    if (d < min) {
      const nx = d > 1e-4 ? (p.x - o.x) / d : 1, nz = d > 1e-4 ? (p.z - o.z) / d : 0;
      p.x = o.x + nx * min; p.z = o.z + nz * min;
    }
  }
  const h = l.house, dx = p.x - h.x, dz = p.z - h.z;
  const ox = h.hx + r - Math.abs(dx), oz = h.hz + r - Math.abs(dz);
  if (ox > 0 && oz > 0) {
    if (ox < oz) p.x += (dx < 0 ? -1 : 1) * ox; else p.z += (dz < 0 ? -1 : 1) * oz;
  }
  const m = HALF - 0.4 - r;
  p.x = Math.max(-m, Math.min(m, p.x)); p.z = Math.max(-m, Math.min(m, p.z));
}

/** Pushes `p` out of a round thing. `slip` turns the push a little, so walkers slide around it. */
export function pushOut(p: Vec, o: Vec, min: number, slip = 0): void {
  const d = dist(p, o); if (d >= min) return;
  const a = (d > 1e-4 ? Math.atan2(p.z - o.z, p.x - o.x) : 0) + slip;
  p.x = o.x + Math.cos(a) * min; p.z = o.z + Math.sin(a) * min;
}

function segCircle(a: Vec, b: Vec, c: Vec, r: number): boolean {
  const dx = b.x - a.x, dz = b.z - a.z, len = dx * dx + dz * dz;
  const t = len ? Math.max(0, Math.min(1, ((c.x - a.x) * dx + (c.z - a.z) * dz) / len)) : 0;
  return Math.hypot(a.x + dx * t - c.x, a.z + dz * t - c.z) < r;
}
export function segHouse(a: Vec, b: Vec, h: House, pad = 0): boolean {
  let t0 = 0, t1 = 1;
  for (const [s, d, lo, hi] of [
    [a.x, b.x - a.x, h.x - h.hx - pad, h.x + h.hx + pad],
    [a.z, b.z - a.z, h.z - h.hz - pad, h.z + h.hz + pad]]) {
    if (Math.abs(d) < 1e-9) { if (s < lo || s > hi) return false; continue; }
    const u = (lo - s) / d, v = (hi - s) / d;
    t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v));
    if (t0 > t1) return false;
  }
  return true;
}
/** Can someone at `a` see `b`? Bushes hide, except the one the viewer stands in. */
export function canSee(l: Level, a: Vec, b: Vec): boolean {
  if (segHouse(a, b, l.house)) return false;
  return !l.props.some(o => (o.kind !== 'bush' || dist(o, a) > o.r) && segCircle(a, b, o, o.r * (o.kind === 'bush' ? 0.85 : 0.9)));
}
export function canWalk(l: Level, a: Vec, b: Vec, r: number): boolean {
  if (segHouse(a, b, l.house, r)) return false;
  return !l.props.some(o => o.kind !== 'bush' && segCircle(a, b, o, o.r + r));
}

// ---- path finding on a 1 m grid
const N = HALF * 2;
const cell = (v: number) => Math.max(0, Math.min(N - 1, Math.floor(v + HALF)));
const centre = (i: number) => i - HALF + 0.5;
export class Nav {
  readonly solid = new Uint8Array(N * N);
  constructor(l: Pick<Level, 'house' | 'props'>, r: number) {
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++)
      if (blocked(l, { x: centre(i), z: centre(j) }, r)) this.solid[j * N + i] = 1;
  }
  private free(p: Vec): number {
    const i = cell(p.x), j = cell(p.z);
    for (let r = 0; r < 6; r++) {
      let best = -1, bd = 1e9;
      for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) {
        const x = i + a, y = j + b;
        if (x < 0 || y < 0 || x >= N || y >= N || this.solid[y * N + x]) continue;
        const d = Math.hypot(centre(x) - p.x, centre(y) - p.z);
        if (d < bd) { bd = d; best = y * N + x; }
      }
      if (best >= 0) return best;
    }
    return -1;
  }
  /** Breadth-first with 8 directions; the grid is small enough to do this a few times a second. */
  path(from: Vec, to: Vec): Vec[] | null {
    const s = this.free(from), g = this.free(to);
    if (s < 0 || g < 0) return null;
    const prev = new Int32Array(N * N).fill(-1), q = [g];
    prev[g] = g;
    for (let h = 0; h < q.length && prev[s] < 0; h++) {
      const c = q[h], cx = c % N, cy = (c / N) | 0;
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const x = cx + a, y = cy + b;
        if (x < 0 || y < 0 || x >= N || y >= N) continue;
        const n = y * N + x;
        if (prev[n] >= 0 || this.solid[n]) continue;
        if (a && b && (this.solid[cy * N + x] || this.solid[y * N + cx])) continue;
        prev[n] = c; q.push(n);
      }
    }
    if (prev[s] < 0) return null;
    const out: Vec[] = [];
    for (let c = s; c !== g; c = prev[c]) out.push({ x: centre(prev[c] % N), z: centre((prev[c] / N) | 0) });
    return out;
  }
}

function attempt(seed: number): Level | null {
  const rnd = mulberry(seed), R = (a: number, b: number) => a + rnd() * (b - a);
  const turn = Math.floor(rnd() * 4);
  const house: House = { x: R(-6, 6), z: R(-6, 6), hx: 2.4, hz: 2.4, rot: turn * Math.PI / 2 };
  const props: Prop[] = [];
  const add = (kind: Prop['kind'], x: number, z: number, r: number) => { props.push({ kind, x, z, r, rot: R(0, 6.28) }); };

  // Hiding places all look alike: a ring of bushes with a tree or rock. Only one holds the hole.
  const spots: Vec[] = [];
  for (let i = 0; i < 400 && spots.length < 8; i++) {
    const p = { x: R(-HALF + 5, HALF - 5), z: R(-HALF + 5, HALF - 5) };
    if (houseDist(house, p) > 9 && spots.every(s => dist(s, p) > 14)) spots.push(p);
  }
  if (spots.length < 5) return null;
  for (const s of spots) {
    const n = 4, a0 = R(0, 6.28);
    for (let i = 0; i < n; i++) {
      const a = a0 + i * 6.28 / (n + 1), d = R(2.2, 2.6);
      add('bush', s.x + Math.cos(a) * d, s.z + Math.sin(a) * d, R(1.2, 1.55));
    }
    const a = a0 + n * 6.28 / (n + 1) + 0.5;
    if (rnd() < 0.5) add('tree', s.x + Math.cos(a) * 4, s.z + Math.sin(a) * 4, 0.5);
    else add('rock', s.x + Math.cos(a) * 3.9, s.z + Math.sin(a) * 3.9, R(0.7, 1));
  }
  const hole = spots[Math.floor(rnd() * spots.length)];

  const carrots: Vec[] = [];
  const scatter = (ok: (p: Vec) => boolean, edge = 3): Vec | null => {
    for (let i = 0; i < 300; i++) {
      const p = { x: R(-HALF + edge, HALF - edge), z: R(-HALF + edge, HALF - edge) };
      if (!blocked({ house, props }, p, 1.2) && ok(p)) return p;
    }
    return null;
  };
  const clearOfBush = (p: Vec, m: number) => props.every(o => dist(o, p) > o.r + m);
  for (let i = 0; i < CARROTS; i++) {
    const p = scatter(p => houseDist(house, p) > 2 && houseDist(house, p) < 26 && dist(p, hole) > 9 && clearOfBush(p, 0.8) && carrots.every(c => dist(c, p) > 11));
    if (!p) return null;
    carrots.push(p);
  }
  for (let i = 0; i < 24; i++) {
    const p = scatter(p => clearOfBush(p, 2) && houseDist(house, p) > 3 && carrots.every(c => dist(c, p) > 3), 2);
    if (!p) continue;
    const k = rnd();
    if (k < 0.35) add('tree', p.x, p.z, 0.5); else if (k < 0.6) add('rock', p.x, p.z, R(0.6, 1.1)); else add('bush', p.x, p.z, R(1.1, 1.5));
  }
  const door = { x: house.x + Math.sin(house.rot) * 4, z: house.z + Math.cos(house.rot) * 4 };
  const fox = blocked({ house, props }, door, 0.8) ? scatter(p => houseDist(house, p) < 5) : door;
  if (!fox) return null;
  const rabbit = scatter(p => dist(p, hole) > 30 && dist(p, fox) > 15 && clearOfBush(p, 0.6) && carrots.every(c => dist(c, p) > 4));
  if (!rabbit) return null;

  const clues: Level['clues'] = [];
  const ca = Math.atan2(rabbit.z - hole.z, rabbit.x - hole.x) + R(-0.9, 0.9);
  for (let i = 0; i < 6; i++) {
    const d = 4.4 + i * 1.25, w = (i % 2 ? 0.22 : -0.22);
    const p = { x: hole.x + Math.cos(ca) * d - Math.sin(ca) * w, z: hole.z + Math.sin(ca) * d + Math.cos(ca) * w };
    if (!blocked({ house, props }, p, 0.2)) clues.push({ ...p, rot: Math.atan2(-Math.cos(ca), -Math.sin(ca)) });
  }
  const nav = new Nav({ house, props }, 0.6);
  if (![...carrots, hole, fox].every(t => nav.path(rabbit, t))) return null;
  return { seed, house, props, carrots, hole, clues, rabbit, fox, spots };
}

export function makeLevel(seed: number): Level {
  for (let i = 0; i < 500; i++) {
    const l = attempt((seed + i * 7919) >>> 0);
    if (l) return l;
  }
  throw new Error('no valid level for seed ' + seed);
}
