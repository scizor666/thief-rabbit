import {
  BOOSTS, DASH_SPEED, DASH_TIME, type Difficulty, FOX_BONK, FOX_CARROT, FOX_R, FOX_TOP, GRAVITY, HALF, HEARTS, JUMP_V, NEED,
  RABBIT_CARROT, RABBIT_R, RABBIT_SPEED, SAFE_TIME, STAND, TUNING, type Tuning,
} from './config';
import { blocked, canSee, canWalk, collide, dist, type Level, makeLevel, mulberry, Nav, pushOut, type Rng, type Vec } from './level';

export interface Input { x: number; z: number; jump: boolean; dash: boolean; pull: boolean }
export type FoxState = 'patrol' | 'investigate' | 'chase' | 'search' | 'stunned' | 'gloat' | 'ko';
export type GameEvent =
  | 'jump' | 'land' | 'dash' | 'noboost' | 'pull' | 'pickup' | 'full' | 'bonk' | 'boing' | 'caught'
  | 'spotted' | 'heard' | 'lost' | 'needmore' | 'escape' | 'ko' | 'gameover';
export interface Carrot extends Vec { state: 'ground' | 'carried' | 'loose'; age: number }

const turnTo = (a: number, b: number, max: number) => {
  const d = Math.atan2(Math.sin(b - a), Math.cos(b - a));
  return a + Math.max(-max, Math.min(max, d));
};

/** All the rules of the game, with no graphics, so it can be tested on its own. */
export class World {
  readonly level: Level; readonly t: Tuning; private nav: Nav; private rnd: Rng;
  time = 0; started = false; result: null | 'escape' | 'ko' | 'lost' = null;
  events: GameEvent[] = [];
  rabbit = { x: 0, z: 0, y: 0, vy: 0, kx: 0, kz: 0, dir: 0, speed: 0, hearts: HEARTS, boosts: BOOSTS, dash: 0, safe: 0, pull: 0, hidden: false };
  fox = { x: 0, z: 0, dir: 0, speed: 0, hp: 0, state: 'patrol' as FoxState, timer: 0, guard: 0, alert: 0 };
  carrots: Carrot[];
  private goal: Vec | null = null; private path: Vec[] = []; private repath = 0;
  private lastSeen: Vec = { x: 0, z: 0 }; private unseen = 0; private hintCd = 0;

  constructor(seed: number, readonly difficulty: Difficulty) {
    this.level = makeLevel(seed); this.t = TUNING[difficulty];
    this.nav = new Nav(this.level, FOX_R); this.rnd = mulberry(seed ^ 0x5bd1e995);
    Object.assign(this.rabbit, this.level.rabbit); Object.assign(this.fox, this.level.fox);
    this.fox.hp = this.t.foxHp; this.fox.dir = this.level.house.rot;
    this.rabbit.dir = Math.atan2(this.level.house.x - this.rabbit.x, this.level.house.z - this.rabbit.z);
    this.carrots = this.level.carrots.map(c => ({ ...c, state: 'ground', age: 9 }));
  }
  get carried() { return this.carrots.filter(c => c.state === 'carried').length; }
  /** The carrot in the ground that the rabbit could pull right now. */
  get reachable(): Carrot | undefined {
    return this.carrots.find(c => c.state === 'ground' && dist(c, this.rabbit) < 1.7);
  }
  private emit(e: GameEvent) { this.events.push(e); }

  step(dt: number, inp: Input): void {
    if (this.result) { this.settle(dt); return; }
    if (!this.started && (inp.x || inp.z || inp.jump || inp.dash || inp.pull)) this.started = true;
    if (!this.started) return;
    this.time += dt; this.hintCd -= dt;
    this.stepRabbit(dt, inp);
    if (this.result) return;
    this.stepFox(dt);
    this.contact();
  }

  /** After the round ends the rabbit still finishes his jump. */
  private settle(dt: number) {
    const r = this.rabbit;
    if (r.y <= 0) return;
    r.vy -= GRAVITY * dt; r.y = Math.max(0, r.y + r.vy * dt); r.x += r.kx * dt; r.z += r.kz * dt;
    collide(this.level, r, RABBIT_R);
  }

  private stepRabbit(dt: number, inp: Input) {
    const r = this.rabbit;
    r.safe = Math.max(0, r.safe - dt); r.dash = Math.max(0, r.dash - dt);
    if (inp.dash && r.dash <= 0) {
      if (r.boosts > 0) { r.boosts--; r.dash = DASH_TIME; this.emit('dash'); } else this.emit('noboost');
    }
    const target = this.reachable;
    if (inp.pull && target && r.y === 0) {
      if (this.carried >= NEED) { if (this.hintCd <= 0) { this.emit('full'); this.hintCd = 2; } }
      else {
        r.pull += dt / this.t.pullTime; r.speed = 0;
        r.dir = turnTo(r.dir, Math.atan2(target.x - r.x, target.z - r.z), dt * 12);
        // shuffles to arm's length, so he never leans into the carrot
        const d = dist(r, target) || 1, mv = Math.max(-2.5 * dt, Math.min(2.5 * dt, STAND - d));
        r.x += (r.x - target.x) / d * mv; r.z += (r.z - target.z) / d * mv; collide(this.level, r, RABBIT_R);
        if (r.pull >= 1) { r.pull = 0; target.state = 'carried'; this.emit('pull'); this.noise(target); }
        return;
      }
    }
    r.pull = 0;
    let len = Math.hypot(inp.x, inp.z);
    const k = len > 1 ? 1 / len : 1; len = Math.min(1, len);
    const v = r.dash > 0 ? DASH_SPEED : RABBIT_SPEED;
    if (len > 0.05) r.dir = turnTo(r.dir, Math.atan2(inp.x, inp.z), dt * 14);
    r.speed = len * v;
    r.x += (inp.x * k * v + r.kx) * dt; r.z += (inp.z * k * v + r.kz) * dt;
    const f = Math.exp(-4 * dt); r.kx *= f; r.kz *= f;
    collide(this.level, r, RABBIT_R);
    if (inp.jump && r.y === 0) { r.vy = JUMP_V; this.emit('jump'); }
    if (r.vy || r.y > 0) {
      r.vy -= GRAVITY * dt; r.y += r.vy * dt;
      if (r.y <= 0) { r.y = 0; r.vy = 0; this.emit('land'); }
    }
    this.offCarrots(r, RABBIT_CARROT); collide(this.level, r, RABBIT_R);
    r.hidden = this.level.props.some(o => o.kind === 'bush' && dist(o, r) < o.r * 0.9);
    for (const c of this.carrots) if (c.state === 'loose') {
      c.age += dt;
      if (c.age > 1 && this.carried < NEED && dist(c, r) < 1.1) { c.state = 'carried'; this.emit('pickup'); }
    }
    if (dist(r, this.level.hole) < 1 && r.y < 0.4) {
      if (this.carried >= NEED) { this.result = 'escape'; this.emit('escape'); }
      else if (this.hintCd <= 0) { this.emit('needmore'); this.hintCd = 3; }
    }
  }

  private noise(at: Vec) {
    const f = this.fox;
    if (f.state === 'chase' || f.state === 'stunned' || f.state === 'gloat') return;
    if (dist(f, at) < this.t.hearing) { this.setFox('investigate'); this.goal = { x: at.x, z: at.z }; this.emit('heard'); }
  }
  private setFox(s: FoxState, timer = 0) { this.fox.state = s; this.fox.timer = timer; this.goal = null; this.path = []; this.repath = 0; }

  /** Is the rabbit in front of her, close enough, and not behind something? */
  get visible(): boolean {
    const f = this.fox, r = this.rabbit, d = dist(f, r);
    if (r.safe > 0) return false;
    if (d < 1.8) return true;
    if (d > this.t.sight * (f.state === 'chase' ? 1.35 : 1)) return false;
    const off = Math.atan2(r.x - f.x, r.z - f.z) - f.dir;
    if (Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) > this.t.halfAngle * (f.state === 'chase' ? 1.8 : 1)) return false;
    return canSee(this.level, f, r);
  }

  private walk(to: Vec, speed: number, dt: number, near = 0.5): boolean {
    const f = this.fox;
    if (dist(f, to) < near) { f.speed = 0; return true; }
    let next = to;
    if (!canWalk(this.level, f, to, FOX_R)) {
      this.repath -= dt;
      if (this.repath <= 0 || !this.path.length) { this.path = this.nav.path(f, to) ?? []; this.repath = 0.35; }
      while (this.path.length > 1 && canWalk(this.level, f, this.path[1], FOX_R)) this.path.shift();
      if (this.path.length && dist(f, this.path[0]) < 0.3) this.path.shift();
      if (!this.path.length) { f.speed = 0; return true; }
      next = this.path[0];
    }
    if (this.level.props.some(o => o.kind === 'bush' && dist(o, f) < o.r)) speed *= 0.65;
    const a = Math.atan2(next.x - f.x, next.z - f.z), s = Math.min(speed * dt, dist(f, next));
    f.dir = turnTo(f.dir, a, dt * 7); f.speed = speed;
    f.x += Math.sin(a) * s; f.z += Math.cos(a) * s;
    this.offCarrots(f, FOX_CARROT, 0.12); collide(this.level, f, FOX_R);
    return false;
  }

  private stepFox(dt: number) {
    const f = this.fox, r = this.rabbit, t = this.t;
    f.guard = Math.max(0, f.guard - dt); f.timer -= dt; f.speed = 0;
    if (f.state === 'stunned') { if (f.timer <= 0) { this.setFox('chase'); this.lastSeen = { x: r.x, z: r.z }; this.unseen = 0; } return; }
    if (f.state === 'gloat') { if (f.timer <= 0) this.setFox('patrol'); return; }

    const sees = this.visible;
    if (f.state === 'chase') {
      if (sees) { this.lastSeen = { x: r.x, z: r.z }; this.unseen = 0; } else this.unseen += dt;
      const there = this.walk(this.lastSeen, t.foxChase, dt);
      if (!sees && (there || this.unseen > 5)) { this.setFox('search', t.searchTime); f.alert = 0.5; this.emit('lost'); }
      return;
    }
    const near = 1.6 - dist(f, r) / t.sight;
    f.alert = Math.max(0, Math.min(1, f.alert + (sees ? dt * near / t.spotTime : -dt * 0.5)));
    if (f.alert >= 1) { this.setFox('chase'); this.lastSeen = { x: r.x, z: r.z }; this.unseen = 0; this.emit('spotted'); return; }
    if (sees && f.alert > 0.3) { f.dir = turnTo(f.dir, Math.atan2(r.x - f.x, r.z - f.z), dt * 3); return; }

    if (f.state === 'investigate') {
      if (!this.goal || this.walk(this.goal, (t.foxPatrol + t.foxChase) / 2, dt, 1.6)) this.setFox('search', t.searchTime);
    } else if (f.state === 'search') {
      f.dir += Math.sin(f.timer * 2.2) * dt * 2.4;
      if (f.timer <= 0) this.setFox('patrol');
    } else {
      if (f.timer > 0) { f.dir += Math.sin(f.timer * 3) * dt; return; }
      if (!this.goal) {
        const left = this.carrots.filter(c => c.state === 'ground');
        const c = left.length && this.rnd() < 0.7 ? left[Math.floor(this.rnd() * left.length)] : null;
        const a = this.rnd() * 6.28, d = c ? 2.5 : 4 + this.rnd() * 14, o = c ?? this.level.house;
        this.goal = { x: Math.max(4 - HALF, Math.min(HALF - 4, o.x + Math.cos(a) * d)), z: Math.max(4 - HALF, Math.min(HALF - 4, o.z + Math.sin(a) * d)) };
        this.path = [];
      }
      if (this.walk(this.goal, t.foxPatrol, dt, 1.6)) { this.goal = null; f.timer = 1 + this.rnd() * 1.5; }
    }
  }

  /** Room the two models need between their centres; more behind her because of the tail. */
  get room(): number {
    const f = this.fox, r = this.rabbit, d = dist(f, r) || 1;
    const front = ((r.x - f.x) * Math.sin(f.dir) + (r.z - f.z) * Math.cos(f.dir)) / d;
    return 1.25 + 0.4 * Math.max(0, -front);
  }
  /** Keeps the models from passing through each other. */
  private separate() {
    const f = this.fox, r = this.rabbit;
    if (r.y >= FOX_TOP) return;
    for (let i = 0; i < 4 && dist(f, r) < this.room; i++) {
      pushOut(r, f, this.room + 0.001); collide(this.level, r, RABBIT_R); this.offCarrots(r, RABBIT_CARROT);
      if (dist(f, r) < this.room) { pushOut(f, r, this.room + 0.001); collide(this.level, f, FOX_R); } // he is against a wall
    }
  }
  private offCarrots(p: Vec & { y?: number }, min: number, slip = 0) {
    min *= Math.max(0, Math.min(1, (1.8 - (p.y ?? 0)) / 0.8)); // slides off gradually when he lands on one
    for (const c of this.carrots) if (c.state !== 'carried') pushOut(p, c, min, slip);
  }

  private contact() {
    const f = this.fox, r = this.rabbit, d = dist(f, r);
    if (d > this.room + 0.08 || r.y > FOX_TOP) return;
    const nx = d > 0.01 ? (r.x - f.x) / d : Math.sin(f.dir), nz = d > 0.01 ? (r.z - f.z) / d : Math.cos(f.dir);
    if (r.y > FOX_BONK && r.vy < 0 && d < 1.15) {
      r.vy = 7.5; r.kx = nx * 7; r.kz = nz * 7;
      if (f.guard > 0) { this.emit('boing'); return; }
      f.hp--; f.guard = this.t.stun + this.t.bonkGuard;
      if (f.hp <= 0) { this.setFox('ko'); this.result = 'ko'; this.emit('ko'); return; }
      this.setFox('stunned', this.t.stun); this.emit('bonk');
      return;
    }
    this.separate();
    if (r.y > FOX_BONK || r.safe > 0 || f.state === 'stunned' || f.state === 'gloat') return;
    r.hearts--; r.safe = SAFE_TIME; r.pull = 0; r.dash = 0; r.kx = nx * 12; r.kz = nz * 12; r.vy = 5; r.y = Math.max(r.y, 0.01);
    f.alert = 0;
    const c = this.carrots.find(c => c.state === 'carried');
    if (c) { // falls beside her, with room to walk around it
      const spots = [2, -2, 3, -3, 4, 1, -1, 0].map(k => ({ x: f.x + Math.sin(f.dir + k * Math.PI / 4) * 1.4, z: f.z + Math.cos(f.dir + k * Math.PI / 4) * 1.4 }));
      const p = spots.find(p => !blocked(this.level, p, 1.3)) ?? spots.find(p => !blocked(this.level, p, 0.4)) ?? { x: f.x, z: f.z };
      c.state = 'loose'; c.age = 0; c.x = p.x; c.z = p.z;
    }
    this.emit('caught'); this.setFox('gloat', 2.2);
    if (r.hearts <= 0) { this.result = 'lost'; this.emit('gameover'); }
  }
}
