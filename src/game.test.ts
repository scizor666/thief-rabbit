import { describe, expect, it } from 'vitest';
import { FOX_R } from './config';
import { blocked, dist, makeLevel } from './level';
import { fmt, load, qualifies, save } from './records';
import { World } from './world';

const idle = { x: 0, z: 0, jump: false, dash: false, pull: false };
const fake = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); } }; };

describe('levels', () => {
  it('500 random gardens obey the placement rules', () => {
    const holes = new Set<string>();
    for (let s = 0; s < 500; s++) {
      const l = makeLevel(s * 101);
      expect(l.carrots).toHaveLength(5);
      expect(dist(l.rabbit, l.hole)).toBeGreaterThan(30);
      expect(dist(l.rabbit, l.fox)).toBeGreaterThan(15);
      for (const p of [l.rabbit, l.fox, l.hole, ...l.carrots]) expect(blocked(l, p, FOX_R)).toBe(false);
      holes.add(`${l.hole.x | 0},${l.hole.z | 0}`);
    }
    expect(holes.size).toBeGreaterThan(200);
  });
});

describe('rules', () => {
  it('the clock waits for the first input', () => {
    const w = new World(1, 'normal'); w.step(1, idle); expect(w.time).toBe(0);
    w.step(0.1, { ...idle, x: 1 }); expect(w.time).toBeCloseTo(0.1);
  });
  it('has exactly five boosts', () => {
    const w = new World(1, 'normal'); w.fox.state = 'gloat'; w.fox.timer = 1e9;
    let used = 0;
    for (let i = 0; i < 2000; i++) { w.step(1 / 60, { ...idle, dash: true }); }
    used = w.events.filter(e => e === 'dash').length; expect(used).toBe(5); expect(w.rabbit.boosts).toBe(0);
  });
  it('the hole needs two carrots', () => {
    const w = new World(3, 'normal'); w.fox.state = 'gloat'; w.fox.timer = 1e9;
    Object.assign(w.rabbit, w.level.hole); w.step(1 / 60, { ...idle, x: 0.01 });
    expect(w.result).toBeNull(); expect(w.events).toContain('needmore');
    w.carrots[0].state = w.carrots[1].state = 'carried'; w.step(1 / 60, idle); expect(w.result).toBe('escape');
  });
  it('a catch costs a heart and a carrot, the third ends the round', () => {
    const w = new World(3, 'normal'); w.carrots[0].state = w.carrots[1].state = 'carried';
    for (let i = 1; i <= 3; i++) {
      w.rabbit.safe = 0; w.rabbit.y = 0; w.rabbit.vy = 0; w.fox.state = 'patrol'; w.rabbit.x = w.fox.x + 0.5; w.rabbit.z = w.fox.z;
      w.step(1 / 60, { ...idle, x: 0.01 }); expect(w.rabbit.hearts).toBe(3 - i);
      if (i === 1) expect(w.carried).toBe(1);
    }
    expect(w.result).toBe('lost');
  });
  it('jumping on the fox wears her down to a knockout, slowly', () => {
    const w = new World(3, 'normal'); let n = 0;
    while (!w.result && n < 100) {
      w.fox.guard = 0; w.rabbit.y = 1.5; w.rabbit.vy = -1; w.rabbit.x = w.fox.x + 0.2; w.rabbit.z = w.fox.z; w.step(1 / 60, { ...idle, x: 0.01 });
      if (w.events.splice(0).some(e => e === 'bonk' || e === 'ko')) n++;
    }
    expect(w.result).toBe('ko'); expect(n).toBe(30);
    for (let i = 0; i < 90; i++) w.step(1 / 60, idle);
    expect(w.rabbit.y).toBe(0);
  });
});

describe('models never overlap', () => {
  it('rabbit, fox and carrots stay apart during wild play', () => {
    const min = { fox: 9, rabbitCarrot: 9, foxCarrot: 9 };
    for (let s = 0; s < 40; s++) {
      const w = new World(s * 13 + 1, s % 2 ? 'hard' : 'normal'); let dir = 0;
      for (let i = 0; i < 1500 && !w.result; i++) {
        if (i % 20 === 0) dir = Math.atan2(w.fox.x - w.rabbit.x, w.fox.z - w.rabbit.z) + Math.sin(i * s) * 0.8;
        w.rabbit.hearts = 3;
        w.step(1 / 60, { x: Math.sin(dir), z: Math.cos(dir), jump: i % 50 === 0, dash: false, pull: i % 200 > 120 });
        if (w.rabbit.y < 1.35) min.fox = Math.min(min.fox, dist(w.rabbit, w.fox) - w.room);
        for (const c of w.carrots) if (c.state !== 'carried') {
          if (w.rabbit.y < 0.9) min.rabbitCarrot = Math.min(min.rabbitCarrot, dist(w.rabbit, c));
          min.foxCarrot = Math.min(min.foxCarrot, dist(w.fox, c));
        }
      }
    }
    console.log('closest', JSON.stringify(min));
    expect(min.fox).toBeGreaterThan(-0.12); expect(min.rabbitCarrot).toBeGreaterThan(0.6); expect(min.foxCarrot).toBeGreaterThan(0.85);
  });
  it('he pulls from arm\'s length', () => {
    const w = new World(3, 'normal'), c = w.carrots[0]; w.fox.state = 'gloat'; w.fox.timer = 1e9; w.rabbit.x = c.x + 0.3; w.rabbit.z = c.z;
    for (let i = 0; i < 40; i++) w.step(1 / 60, { ...idle, pull: true });
    expect(dist(w.rabbit, c)).toBeCloseTo(0.98, 1);
  });
  it('a normal jump can land on the fox', () => {
    const w = new World(3, 'normal'); w.fox.state = 'gloat'; w.fox.timer = 1e9; w.carrots = [];
    w.fox.x = 0; w.rabbit.x = w.fox.x; w.rabbit.z = w.fox.z + 3.2;
    const seen: string[] = [];
    for (let i = 0; i < 70; i++) { w.step(1 / 60, { ...idle, z: -1, jump: i === 0 }); seen.push(...w.events.splice(0)); }
    expect(seen).toContain('bonk');
  });
});

describe('records', () => {
  it('keeps the ten fastest, per difficulty', () => {
    const s = fake();
    for (let i = 0; i < 14; i++) save('normal', { name: 'A', time: 100 - i, win: 'escape', date: '' }, s);
    const l = load('normal', s); expect(l).toHaveLength(10); expect(l[0].time).toBe(87);
    expect(qualifies('normal', 99, s)).toBe(false); expect(qualifies('normal', 50, s)).toBe(true); expect(load('hard', s)).toHaveLength(0);
    expect(save('normal', { name: 'B', time: 99, win: 'ko', date: '' }, s)).toBe(-1);
  });
  it('survives broken storage and formats times', () => {
    expect(load('normal', { getItem: () => '{oops', setItem() {} })).toEqual([]);
    expect(fmt(65.27)).toBe('1:05.2'); expect(fmt(59.99)).toBe('0:59.9');
  });
});
