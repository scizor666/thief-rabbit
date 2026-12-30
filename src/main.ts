import { music, isMuted, sfx, toggleMute, unlock } from './audio';
import { BOOSTS, type Difficulty, HEARTS, NEED } from './config';
import { getLang, type Key, setLang, t } from './i18n';
import { fmt, load, qualifies, type Rec, save, TOP } from './records';
import './style.css';
import { View } from './view';
import { type GameEvent, World } from './world';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const store = { get: (k: string) => { try { return localStorage.getItem('thief-rabbit.' + k); } catch { return null; } }, set: (k: string, v: string) => { try { localStorage.setItem('thief-rabbit.' + k, v); } catch { /* not saved */ } } };
let touch = matchMedia('(pointer: coarse)').matches || new URLSearchParams(location.search).has('touch');
const STEP = 1 / 60;

type Screen = 'menu' | 'play' | 'pause' | 'end' | 'records';
let screen: Screen = 'menu', from: Screen = 'menu', diff: Difficulty = store.get('diff') === 'hard' ? 'hard' : 'normal', mark = -1;
const view = new View($<HTMLCanvasElement>('game'), touch);
// Laptops with a touch screen start in mouse mode and switch at the first touch.
addEventListener('pointerdown', e => { if (e.pointerType === 'touch' && !touch) { touch = true; texts(); $('touch').hidden = screen !== 'play'; } }, true);
const seed = () => { const s = new URLSearchParams(location.search).get('seed'); return s ? +s : (Math.random() * 2 ** 31) | 0; };
let world = new World(seed(), diff); view.load(world);

// ---------- input. `code` is used so the keys also work with a Russian layout.
const keys = new Set<string>(); let jump = false, dash = false; const stick = { id: -1, x: 0, y: 0, ox: 0, oy: 0 }; let pullTouch = false, lookId = -1, lx = 0, ly = 0;
const clearInput = () => { keys.clear(); jump = dash = pullTouch = false; stick.id = lookId = -1; stick.x = stick.y = 0; $('stick').hidden = true; };
addEventListener('keydown', e => {
  if (e.target instanceof HTMLInputElement) return;
  if (e.code === 'Escape' || e.code === 'KeyP') { if (screen === 'play') show('pause'); else if (screen === 'pause') show('play'); return; }
  if (screen !== 'play') return;
  if (/^(Arrow|Space)/.test(e.code)) e.preventDefault();
  if (e.repeat) return; keys.add(e.code);
  if (e.code === 'Space') jump = true; if (e.code.startsWith('Shift')) dash = true;
});
addEventListener('keyup', e => keys.delete(e.code));
const halt = () => { clearInput(); if (screen === 'play' && !world.result) show('pause'); };
addEventListener('blur', halt); document.addEventListener('visibilitychange', () => { if (document.hidden) halt(); });
const cv = $('game');
cv.addEventListener('pointerdown', e => {
  if (screen !== 'play') return; cv.setPointerCapture(e.pointerId);
  if (e.pointerType !== 'mouse' && e.clientX < innerWidth * 0.45 && stick.id < 0) { Object.assign(stick, { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: 0, y: 0 }); const s = $('stick'); s.hidden = false; s.style.left = e.clientX + 'px'; s.style.top = e.clientY + 'px'; $('knob').style.transform = ''; }
  else { lookId = e.pointerId; lx = e.clientX; ly = e.clientY; }
});
cv.addEventListener('pointermove', e => {
  if (e.pointerId === stick.id) { let x = (e.clientX - stick.ox) / 55, y = (e.clientY - stick.oy) / 55; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } stick.x = l < 0.15 ? 0 : x; stick.y = l < 0.15 ? 0 : y; $('knob').style.transform = `translate(${x * 45}px,${y * 45}px)`; }
  else if (e.pointerId === lookId) { view.drag(e.clientX - lx, e.clientY - ly); lx = e.clientX; ly = e.clientY; }
});
const up = (e: PointerEvent) => { if (e.pointerId === stick.id) { stick.id = -1; stick.x = stick.y = 0; $('stick').hidden = true; } if (e.pointerId === lookId) lookId = -1; };
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
cv.addEventListener('wheel', e => { view.zoom = Math.max(4.5, Math.min(12, view.zoom + e.deltaY * 0.005)); }, { passive: true });
addEventListener('contextmenu', e => e.preventDefault());
for (const g of ['gesturestart', 'dblclick']) document.addEventListener(g, e => e.preventDefault()); // no accidental page zoom
const buzz = (ms: number | number[]) => { if (touch) navigator.vibrate?.(ms); };
$('tJump').addEventListener('pointerdown', () => { jump = true; }); $('tDash').addEventListener('pointerdown', () => { dash = true; buzz(15); });
$('tPull').addEventListener('pointerdown', e => { $('tPull').setPointerCapture?.(e.pointerId); pullTouch = true; }); for (const n of ['pointerup', 'pointercancel', 'pointerleave']) $('tPull').addEventListener(n, () => { pullTouch = false; });

function readInput() {
  const k = (...c: string[]) => c.some(x => keys.has(x)) ? 1 : 0;
  const x = k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft') + stick.x, y = k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown') - stick.y;
  const s = Math.sin(view.yaw), c = Math.cos(view.yaw), i = { x: s * y - c * x, z: c * y + s * x, jump, dash, pull: !!k('KeyE', 'Enter') || pullTouch };
  jump = dash = false; return i;
}

// ---------- screens
let toastT = 0; const toast = (k: Key, s = 1.8) => { const e = $('toast'); e.textContent = t(k); e.classList.add('on'); toastT = s; };
function show(s: Screen) {
  if (s === 'records') from = screen; screen = s; clearInput();
  for (const id of ['menu', 'pause', 'end', 'records']) $(id).hidden = id !== s;
  $('hud').hidden = s === 'menu' || (s === 'records' && from === 'menu'); $('touch').hidden = !touch || s !== 'play';
  if (s === 'records') drawRecords();
  music(s === 'play'); void awake(s === 'play');
}
// ---------- phone and tablet comforts
let lock: WakeLockSentinel | null = null;
async function awake(on: boolean) {
  try {
    if (!on) { const l = lock; lock = null; await l?.release(); }
    else if (touch && (!lock || lock.released)) { const l = await navigator.wakeLock?.request('screen'); if (screen === 'play') lock = l ?? null; else await l?.release(); }
  } catch { /* the screen may dim, nothing else changes */ }
}
const installed = () => matchMedia('(display-mode: standalone),(display-mode: fullscreen)').matches || (navigator as { standalone?: boolean }).standalone === true;
let offer: (Event & { prompt(): Promise<unknown> }) | null = null;
function comforts() {
  const ios = /iPad|iPhone/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  for (const b of document.querySelectorAll<HTMLElement>('.full')) b.hidden = !touch || !document.fullscreenEnabled || (installed() && !document.fullscreenElement);
  $('install').hidden = !offer; $('iosHint').hidden = !ios || installed();
}
document.querySelectorAll('.full').forEach(b => b.addEventListener('click', () => { (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen({ navigationUI: 'hide' })).catch(() => { /* refused by the browser */ }); }));
addEventListener('beforeinstallprompt', e => { e.preventDefault(); offer = e as typeof offer; comforts(); });
addEventListener('appinstalled', () => { offer = null; comforts(); });
$('install').addEventListener('click', () => { const o = offer; offer = null; void o?.prompt(); comforts(); });
if (import.meta.env.PROD && 'serviceWorker' in navigator) addEventListener('load', () => { navigator.serviceWorker.register('./sw.js').catch(() => { /* still playable online */ }); });
function start() { keep(); unlock(); sfx.click(); world = new World(seed(), diff); view.load(world); prev = snap(); endT = 0; mark = -1; $('toast').classList.remove('on'); show('play'); }
function drawRecords() {
  $('recDiff').textContent = t(diff); const list = load(diff), ol = $('list'); ol.replaceChildren();
  if (!list.length) { const p = document.createElement('p'); p.textContent = t('empty'); ol.append(p); }
  list.forEach((r, i) => { const li = document.createElement('li'); if (i === mark) li.className = 'me'; for (const x of [`${i + 1}`, r.win === 'ko' ? '⭐' : '🥕', r.name, fmt(r.time)]) { const s = document.createElement('span'); s.textContent = x; li.append(s); } ol.append(li); });
}
function finish() {
  const r = world.result!; const good = r !== 'lost' && qualifies(diff, world.time);
  $('endTitle').textContent = t(r); $('endSub').textContent = r === 'lost' ? t('lostSub') : `${t('time')}: ${fmt(world.time)}`;
  $('nameRow').hidden = !good; if (good) { const n = $<HTMLInputElement>('name'); n.value = store.get('name') ?? ''; $('place').textContent = `${t('newrec')} ${load(diff).filter(x => x.time <= world.time).length + 1} / ${TOP}`; }
  show('end'); if (good && !touch) $('name').focus();
}
function texts() {
  document.documentElement.lang = getLang(); document.title = t('title');
  document.querySelectorAll<HTMLElement>('[data-t]').forEach(e => { e.textContent = t(e.dataset.t as Key); });
  $<HTMLInputElement>('name').placeholder = t('name'); $('help').textContent = t(touch ? 'helpTouch' : 'help');
  for (const b of document.querySelectorAll('.lang')) b.textContent = getLang() === 'ru' ? 'EN' : 'РУ';
  for (const b of document.querySelectorAll('.mute')) b.textContent = isMuted() ? '🔇' : '🔊';
  comforts();
  for (const d of ['normal', 'hard'] as const) $(d).setAttribute('aria-pressed', String(diff === d));
}
const click = (id: string, f: () => void) => $(id).addEventListener('click', () => { unlock(); sfx.click(); f(); });
click('play', start); click('again', start); click('resume', () => show('play')); click('pauseBtn', () => { if (!world.result) show('pause'); });
click('toMenu', () => show('menu')); click('endMenu', () => { keep(); show('menu'); }); click('recBtn', () => { mark = -1; show('records'); }); click('recBack', () => show(from === 'end' ? 'end' : 'menu'));
for (const d of ['normal', 'hard'] as const) click(d, () => { diff = d; store.set('diff', d); texts(); });
document.querySelectorAll('.lang').forEach(b => b.addEventListener('click', () => { setLang(getLang() === 'ru' ? 'en' : 'ru'); texts(); }));
document.querySelectorAll('.mute').forEach(b => b.addEventListener('click', () => { unlock(); toggleMute(); texts(); }));
/** Also called when leaving the screen, so an unsaved record is never lost. */
function keep() {
  if ($('nameRow').hidden || screen !== 'end') return false;
  const name = $<HTMLInputElement>('name').value.trim().slice(0, 14) || '🐰'; store.set('name', name);
  const r: Rec = { name, time: world.time, win: world.result as Rec['win'], date: new Date().toISOString().slice(0, 10) };
  mark = save(diff, r); $('nameRow').hidden = true; $('name').blur(); return true;
}
$('nameRow').addEventListener('submit', e => { e.preventDefault(); if (keep()) show('records'); });

// ---------- game loop
const snap = () => ({ rx: world.rabbit.x, ry: world.rabbit.y, rz: world.rabbit.z, fx: world.fox.x, fz: world.fox.z });
let prev = snap(), acc = 0, last = performance.now(), endT = 0;
function on(e: GameEvent) {
  sfx[e === 'full' || e === 'needmore' ? 'noboost' : e]?.(); const r = world.rabbit, f = world.fox;
  if (e === 'pull' || e === 'pickup') { toast(world.carried < NEED ? 'gotOne' : 'gotTwo'); view.burst('dirt', r.x, 0.3, r.z, e === 'pull' ? 14 : 4); }
  if (e === 'heard') setTimeout(() => { if (screen === 'play' && !world.result) toast('heard'); }, 900);
  if (e === 'caught') buzz([60, 40, 60]); if (e === 'bonk' || e === 'pull') buzz(30);
  if (e === 'bonk') { toast('bonk', 0.9); view.burst('star', f.x, 1.9, f.z, 12); }
  if (e === 'bonk' || e === 'boing' || e === 'ko') view.squish();
  if (e === 'boing') toast('guard', 1); if (e === 'land') view.burst('dust', r.x, 0.1, r.z, 5);
  if (e === 'ko' || e === 'escape') view.burst('party', r.x, 1, r.z, 70);
  const m: Partial<Record<GameEvent, Key>> = { spotted: 'spotted', lost: 'lostYou', needmore: 'needmore', full: 'full', caught: 'caught', noboost: 'noboost' }; if (m[e]) toast(m[e]!);
}
let hudKey = '';
function hud() {
  const r = world.rabbit, f = world.fox, k = [r.hearts, r.boosts, world.carried, f.hp, r.hidden, getLang()].join();
  $('clock').textContent = fmt(world.time);
  if (k !== hudKey) {
    hudKey = k; const row = (id: string, ch: string, n: number, max: number) => { $(id).replaceChildren(...Array.from({ length: max }, (_, i) => { const s = document.createElement('span'); s.textContent = ch; if (i >= n) s.className = 'off'; return s; })); };
    row('hearts', '❤️', r.hearts, HEARTS); row('loot', '🥕', world.carried, NEED); row('boosts', '⚡', r.boosts, BOOSTS); $('tDashN').textContent = String(r.boosts);
    $('foxbar').hidden = f.hp >= world.t.foxHp; $('foxhp').style.width = `${f.hp / world.t.foxHp * 100}%`; $('vignette').classList.toggle('on', r.hidden);
  }
  const can = !!world.reachable && world.carried < NEED && !world.result && screen === 'play'; $('hint').hidden = !can; $('tPull').classList.toggle('glow', can);
  if (can) { $('hintText').textContent = t(touch ? 'pullTouch' : 'pullKey'); $('hintBar').style.width = `${Math.min(1, r.pull) * 100}%`; }
}
function loop(now: number) {
  requestAnimationFrame(loop); const rawDt = (now - last) / 1000, dt = Math.min(0.1, rawDt); last = now;
  if (screen === 'play') view.watch(rawDt);
  if (screen === 'play') {
    acc += dt; while (acc >= STEP) { prev = snap(); world.step(STEP, readInput()); acc -= STEP; }
    world.events.splice(0).forEach(on); music(true, world.fox.state === 'chase');
    if (world.result) { endT += dt; if (endT > 1.9) finish(); }
    if (toastT > 0 && (toastT -= dt) <= 0) $('toast').classList.remove('on');
  }
  const c = snap(), a = world.result ? 1 : acc / STEP, m = (p: number, q: number) => p + (q - p) * a;
  view.frame(screen === 'pause' ? 0 : dt, world, { rx: m(prev.rx, c.rx), ry: m(prev.ry, c.ry), rz: m(prev.rz, c.rz), fx: m(prev.fx, c.fx), fz: m(prev.fz, c.fz) }, screen === 'menu' || (screen === 'records' && from === 'menu'));
  if (!$('hud').hidden) hud();
}
texts(); show('menu'); requestAnimationFrame(loop);
if (import.meta.env.DEV) Object.assign(window, { game: { get world() { return world; }, view, keys } });
