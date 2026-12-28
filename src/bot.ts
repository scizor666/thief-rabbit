// Test helper: a bot that plays whole rounds, used to check difficulty.
import type { Difficulty } from './config';
import { canWalk, dist, Nav, type Vec } from './level';
import { World } from './world';

/** A simple player: walks to carrots, then the hole, dashing when chased. */
export function play(seed: number, d: Difficulty, careful: boolean) {
  const w = new World(seed, d), nav = new Nav(w.level, 0.5);
  const todo = [...w.level.spots]; let found = false;
  let path: Vec[] = [], tick = 0, dashCd = 0;
  while (!w.result && w.time < 400) {
    const r = w.rabbit, loose = w.carrots.find(c => c.state === 'loose');
    const ground = w.carrots.filter(c => c.state === 'ground').sort((a, b) => (dist(a, r) - dist(a, w.fox) * 0.7) - (dist(b, r) - dist(b, w.fox) * 0.7))[0];
    let goal: Vec = w.carried >= 2 ? (found ? w.level.hole : todo[0]) : loose ?? ground;
    // The bot does not know where the hole is: it checks the hiding places one by one.
    if (dist(r, w.level.hole) < 5) found = true;
    for (let i = todo.length; i--;) if (dist(r, todo[i]) < 4 && todo.length > 1) todo.splice(i, 1);
    if (tick % 60 === 0) todo.sort((a, b) => dist(a, r) - dist(b, r));
    const danger = w.fox.state === 'chase' && dist(w.fox, r) < 5;
    if (tick++ % 12 === 0) path = nav.path(r, goal) ?? [];
    while (path.length > 1 && canWalk(w.level, r, path[1], 0.5)) path.shift();
    if (path.length && dist(r, path[0]) < 0.4) path.shift();
    const n = path[0] ?? goal, l = Math.hypot(n.x - r.x, n.z - r.z) || 1;
    const pull = !!w.reachable && w.carried < 2 && !danger;
    dashCd -= 1 / 60;
    const dash = careful && danger && dashCd <= 0 && r.boosts > 0; if (dash) dashCd = 3;
    w.step(1 / 60, { x: (n.x - r.x) / l, z: (n.z - r.z) / l, jump: false, dash, pull });
    w.events.length = 0;
  }
  return w;
}


export function measure(d: Difficulty, careful: boolean, N = 100) {
  const ws = Array.from({ length: N }, (_, i) => play(i * 37 + 5, d, careful));
  const wins = ws.filter(w => w.result === 'escape');
  return {
    winPct: Math.round(wins.length / N * 100), avgTime: Math.round(wins.reduce((a, w) => a + w.time, 0) / Math.max(1, wins.length)),
    heartsLost: +(ws.reduce((a, w) => a + 3 - w.rabbit.hearts, 0) / N).toFixed(2), stuck: ws.filter(w => !w.result).length,
  };
}
