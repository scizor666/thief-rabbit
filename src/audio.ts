/** All sounds are synthesised, so there is nothing to download. */
let ctx: AudioContext | null = null, out: GainNode, timer = 0, beat = 0, next = 0;
let muted = (() => { try { return localStorage.getItem('thief-rabbit.mute') === '1'; } catch { return false; } })();
let tense = false, playing = false;

export function unlock() {
  if (!ctx) { ctx = new AudioContext(); out = ctx.createGain(); out.gain.value = muted ? 0 : 0.5; out.connect(ctx.destination); }
  void ctx.resume();
}
export const isMuted = () => muted;
export function toggleMute() {
  muted = !muted; if (ctx) out.gain.value = muted ? 0 : 0.5;
  try { localStorage.setItem('thief-rabbit.mute', muted ? '1' : '0'); } catch { /* not saved */ }
}
function tone(f0: number, f1: number, len: number, type: OscillatorType = 'triangle', vol = 0.25, at = 0) {
  if (!ctx) return;
  const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + len);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g).connect(out); o.start(t); o.stop(t + len + 0.02);
}
const seq = (n: number[], d: number, v = 0.22) => n.forEach((f, i) => tone(f, f, d * 1.6, 'triangle', v, i * d));
export const sfx: Record<string, () => void> = {
  jump: () => tone(300, 620, 0.18), land: () => tone(150, 80, 0.08, 'sine', 0.15), dash: () => tone(260, 1100, 0.4, 'sawtooth', 0.09),
  noboost: () => tone(200, 140, 0.2, 'square', 0.07), pull: () => { tone(140, 700, 0.16, 'square', 0.1); seq([784, 1047], 0.08); }, pickup: () => seq([784, 1047], 0.07),
  bonk: () => { tone(500, 120, 0.25, 'square', 0.13); seq([1319, 1568, 1319], 0.07, 0.1); }, boing: () => tone(180, 520, 0.3, 'sine', 0.3),
  spotted: () => seq([880, 1175], 0.09, 0.3), heard: () => tone(500, 760, 0.25, 'sine', 0.25), lost: () => tone(600, 330, 0.35, 'sine', 0.2),
  caught: () => seq([392, 330, 262], 0.12, 0.3), escape: () => seq([523, 659, 784, 1047, 784, 1047], 0.12, 0.3), ko: () => seq([523, 659, 784, 1047, 1319, 1568], 0.12, 0.3),
  gameover: () => seq([392, 349, 330, 262], 0.2, 0.3), click: () => tone(700, 900, 0.06, 'triangle', 0.12),
};
const tune = [523, 0, 659, 784, 0, 659, 587, 0, 523, 0, 587, 659, 0, 440, 392, 0], bass = [131, 196, 110, 165];
export function music(on: boolean, chase = false) {
  tense = chase;
  if (on === playing) return;
  playing = on; clearInterval(timer);
  if (!on || !ctx) { playing = false; return; }
  next = ctx.currentTime + 0.1;
  timer = window.setInterval(() => {
    while (ctx && next < ctx.currentTime + 0.25) {
      const at = next - ctx.currentTime, n = tune[beat % 16];
      if (n) tone(tense ? n * 1.189 : n, tense ? n * 1.189 : n, 0.16, 'triangle', 0.06, at);
      if (beat % 4 === 0) tone(bass[(beat >> 2) % 4], bass[(beat >> 2) % 4], 0.25, 'sine', 0.13, at);
      beat++; next += tense ? 0.13 : 0.2;
    }
  }, 80);
}
