(() => {
'use strict';

/* =====================================================================
   DINO.IO  -  game.js
   Pure HTML5 canvas, no libraries, no external assets.
   ===================================================================== */

/* ---------------------------------------------------------------------
   Config
   --------------------------------------------------------------------- */
const WORLD = 4200;
const MAX_LEVEL = 20;
const ENEMY_COUNT = 16;
const TAU = Math.PI * 2;
const FONT = '"Arial Rounded MT Bold","Nunito","Trebuchet MS",system-ui,-apple-system,sans-serif';

const TIERS = [
  { name: 'Hatchling', level: 1 },
  { name: 'Raptor', level: 4 },
  { name: 'Carnotaur', level: 8 },
  { name: 'T-Rex', level: 13 },
  { name: 'Titan', level: 18 },
];

const PALETTE = ['#ff7a45', '#2ec4a0', '#6c8cff', '#ffc83d', '#ff5fb0', '#8fdc3c', '#b36cff', '#ff5a5a', '#35c7e8', '#f29d38'];
const COLOR_NAMES = ['Orange', 'Teal', 'Blue', 'Sun', 'Pink', 'Lime'];
const NAMES = ['Rexy', 'Spike', 'Chomp', 'Blaze', 'Tank', 'Zippy', 'Mango', 'Rocky', 'Fang', 'Bolt', 'Pebbles', 'Ziggy',
  'Sniper', 'Gronk', 'Tango', 'Nova', 'Dash', 'Moss', 'Ember', 'Flint', 'Juno', 'Bruno', 'Kiwi', 'Pixel', 'Otto', 'Luna'];

const FOOD_TYPES = {
  berry: { r: 6, xp: 6, heal: 3, target: 300 },
  meat: { r: 10, xp: 18, heal: 12, target: 46 },
  egg: { r: 13, xp: 60, heal: 35, target: 10 },
};
const BERRY_COLORS = ['#ff4d6d', '#ff9f1c', '#9b5de5', '#f15bb5', '#00bbf9', '#fee440'];

/* ---------------------------------------------------------------------
   Helpers
   --------------------------------------------------------------------- */
const rand = (a, b) => a + Math.random() * (b - a);
const randInt = (a, b) => Math.floor(rand(a, b + 1));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const pick = arr => arr[Math.floor(Math.random() * arr.length)];
const easeOutBack = t => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };
function angDiff(a, b) { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; }
function lerpAngle(a, b, t) { return a + angDiff(a, b) * t; }
function escapeHtml(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function fmtTime(sec) { sec = Math.floor(sec); return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0'); }

const store = {
  get(k, def) { try { const v = localStorage.getItem(k); return v === null ? def : v; } catch (e) { return def; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* ignore */ } },
};

const colorCache = new Map();
function shade(hex, p) {
  const key = hex + p;
  let v = colorCache.get(key);
  if (v) return v;
  const n = parseInt(hex.slice(1), 16);
  const r = n >> 16 & 255, g = n >> 8 & 255, b = n & 255;
  const t = p < 0 ? 0 : 255, a = Math.abs(p);
  v = 'rgb(' + Math.round(r + (t - r) * a) + ',' + Math.round(g + (t - g) * a) + ',' + Math.round(b + (t - b) * a) + ')';
  colorCache.set(key, v);
  return v;
}

/* ---------------------------------------------------------------------
   DOM
   --------------------------------------------------------------------- */
const $ = id => document.getElementById(id);
const canvas = $('game'), ctx = canvas.getContext('2d');
const mini = $('minimap'), mctx = mini.getContext('2d');
const dom = {
  menu: $('menu'), pause: $('pause'), over: $('over'), hud: $('hud'), touch: $('touch'),
  joy: $('joy'), knob: $('knob'), dashBtn: $('dashBtn'), hurt: $('hurt'),
  playBtn: $('playBtn'), nameInput: $('nameInput'), swatches: $('swatches'), evoStrip: $('evoStrip'), bestScore: $('bestScore'),
  pName: $('pName'), pLevel: $('pLevel'), pEvo: $('pEvo'), xpFill: $('xpFill'), xpText: $('xpText'),
  hpBar: $('hpBar'), hpFill: $('hpFill'), hpText: $('hpText'), stBar: $('stBar'), stFill: $('stFill'),
  sScore: $('sScore'), sKills: $('sKills'), sRank: $('sRank'), sSize: $('sSize'), sSpeed: $('sSpeed'), sTime: $('sTime'),
  nextEvo: $('nextEvo'), boardList: $('boardList'), feed: $('feed'),
  banner: $('banner'), bannerTitle: $('bannerTitle'), bannerSub: $('bannerSub'),
  pauseBtn: $('pauseBtn'), muteBtn: $('muteBtn'), hint: $('hint'),
  resumeBtn: $('resumeBtn'), pauseRestartBtn: $('pauseRestartBtn'), pauseMenuBtn: $('pauseMenuBtn'),
  overTitle: $('overTitle'), overBy: $('overBy'), newBest: $('newBest'),
  oScore: $('oScore'), oLevel: $('oLevel'), oKills: $('oKills'), oTime: $('oTime'),
  restartBtn: $('restartBtn'), menuBtn: $('menuBtn'),
};

/* ---------------------------------------------------------------------
   Audio (tiny WebAudio synth, no files)
   --------------------------------------------------------------------- */
let actx = null;
let muted = store.get('dinoio_muted', '0') === '1';
function ensureAudio() {
  try {
    if (!actx) { const AC = window.AudioContext || window.webkitAudioContext; if (AC) actx = new AC(); }
    if (actx && actx.state === 'suspended') actx.resume();
  } catch (e) { /* ignore */ }
}
function tone(freq, dur, type, vol, to, delay) {
  if (muted || !actx) return;
  try {
    const t0 = actx.currentTime + (delay || 0);
    const o = actx.createOscillator(), g = actx.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t0);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol || 0.06, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(actx.destination);
    o.start(t0); o.stop(t0 + dur + 0.03);
  } catch (e) { /* ignore */ }
}
const lastSfx = { eat: 0, bite: 0 };
const sfx = {
  eat(type) {
    const now = performance.now();
    if (now - lastSfx.eat < 45) return;
    lastSfx.eat = now;
    if (type === 'egg') { tone(660, 0.1, 'triangle', 0.07, 1320); tone(990, 0.14, 'triangle', 0.06, 1760, 0.07); }
    else if (type === 'meat') tone(320, 0.1, 'triangle', 0.07, 520);
    else tone(520 + Math.random() * 120, 0.07, 'triangle', 0.05, 900);
  },
  bite() {
    const now = performance.now();
    if (now - lastSfx.bite < 120) return;
    lastSfx.bite = now;
    tone(130, 0.12, 'sawtooth', 0.07, 55);
  },
  level() { [523, 659, 784].forEach((f, i) => tone(f, 0.14, 'triangle', 0.07, null, i * 0.08)); },
  evolve() { [392, 523, 659, 784, 1046].forEach((f, i) => tone(f, 0.2, 'square', 0.05, null, i * 0.09)); },
  die() { tone(320, 0.7, 'sawtooth', 0.09, 50); },
  kill() { tone(220, 0.12, 'square', 0.06, 440); },
  click() { tone(600, 0.06, 'triangle', 0.05, 800); },
};

/* ---------------------------------------------------------------------
   State
   --------------------------------------------------------------------- */
let W = window.innerWidth, H = window.innerHeight, dpr = 1;
const state = {
  mode: 'menu',            // menu | playing | paused | over
  time: 0, runTime: 0,
  player: null, dinos: [], foods: [], particles: [], rings: [], texts: [], respawns: [],
  board: [], dirty: false,
  cam: { x: WORLD / 2, y: WORLD / 2, zoom: 0.9 },
  focus: null,
  shake: 0, hurtFlash: 0,
  foodT: 0, hudT: 0, boardT: 0, overDelay: 0, killer: null,
};
let uid = 0;
const patches = [];
const decor = { sand: [], ponds: [], plants: [] };

/* ---------------------------------------------------------------------
   Progression
   --------------------------------------------------------------------- */
const xpNeeded = lvl => Math.round(30 + 16 * (lvl - 1) + 2.2 * (lvl - 1) * (lvl - 1));
function totalXpFor(lvl) { let s = 0; for (let l = 1; l < lvl; l++) s += xpNeeded(l); return s; }
const radiusFor = lvl => 16 + 1.9 * (lvl - 1);
const maxHpFor = lvl => 100 + lvl * 18;
function tierIndex(lvl) { let t = 0; for (let i = 0; i < TIERS.length; i++) if (lvl >= TIERS[i].level) t = i; return t; }
const baseSpeed = d => 250 * (1 - Math.min(0.4, (d.level - 1) * 0.022));

/* ---------------------------------------------------------------------
   World generation
   --------------------------------------------------------------------- */
function generateDecor() {
  decor.sand.length = decor.ponds.length = decor.plants.length = 0;
  for (let i = 0; i < 20; i++) decor.sand.push({ x: rand(0, WORLD), y: rand(0, WORLD), r: rand(150, 380) });
  for (let i = 0; i < 14; i++) decor.ponds.push({ x: rand(300, WORLD - 300), y: rand(300, WORLD - 300), rx: rand(110, 260), ry: rand(80, 190), rot: rand(0, Math.PI) });
  const greens = ['#2f8a45', '#37994d', '#2a7f45'];
  const petals = ['#ff8fb3', '#fff176', '#ffffff', '#ffb74d', '#b39ddb'];
  for (let i = 0; i < 260; i++) {
    const t = Math.random();
    const type = t < 0.34 ? 'fern' : t < 0.62 ? 'bush' : t < 0.82 ? 'rock' : 'flower';
    decor.plants.push({ type, x: rand(40, WORLD - 40), y: rand(40, WORLD - 40), s: rand(20, 46), rot: rand(0, TAU), c: pick(greens), c2: pick(petals) });
  }
}

function makePatches() {
  patches.length = 0;
  for (let i = 0; i < 30; i++) patches.push({ x: rand(250, WORLD - 250), y: rand(250, WORLD - 250), r: rand(130, 260) });
}

function spawnFood(type, instant) {
  const T = FOOD_TYPES[type];
  let x, y;
  if (type === 'berry') {
    const p = pick(patches), a = rand(0, TAU), rr = Math.sqrt(Math.random()) * p.r;
    x = p.x + Math.cos(a) * rr; y = p.y + Math.sin(a) * rr;
  } else { x = rand(200, WORLD - 200); y = rand(200, WORLD - 200); }
  state.foods.push({
    type, x: clamp(x, 40, WORLD - 40), y: clamp(y, 40, WORLD - 40), r: T.r, xp: T.xp, heal: T.heal,
    phase: rand(0, TAU), grow: instant ? 1 : 0, color: type === 'berry' ? pick(BERRY_COLORS) : null,
  });
}

function topUpFood(instant) {
  const counts = { berry: 0, meat: 0, egg: 0 };
  for (const f of state.foods) counts[f.type]++;
  for (const type in FOOD_TYPES) {
    let missing = FOOD_TYPES[type].target - counts[type];
    if (!instant) missing = Math.min(missing, 4);
    while (missing-- > 0) spawnFood(type, instant);
  }
}

/* ---------------------------------------------------------------------
   Dinosaurs
   --------------------------------------------------------------------- */
function makeDino(o) {
  const lvl = o.level || 1;
  const d = {
    id: ++uid, name: o.name, color: o.color, isPlayer: !!o.isPlayer, x: o.x, y: o.y, vx: 0, vy: 0, angle: rand(0, TAU),
    level: lvl, xp: 0, score: totalXpFor(lvl), kills: 0,
    r: radiusFor(lvl), targetR: radiusFor(lvl), tier: tierIndex(lvl),
    maxHp: maxHpFor(lvl), hp: maxHpFor(lvl),
    stamina: 100, exhausted: false, staminaDelay: 0, dashing: false,
    inx: 0, iny: 0, dash: false,
    walk: rand(0, 6), tailPhase: rand(0, 6), hurt: 0, bite: 0, biteFx: 0, lastHurt: 99,
    spawnT: o.protect || 0, alive: true, speedMul: o.speedMul || 1, dustT: 0, ai: null,
  };
  if (!d.isPlayer) d.ai = { t: rand(0, 0.3), step: 0.25, aggr: rand(0.35, 1), wx: o.x, wy: o.y, wanderT: 0 };
  return d;
}

function uniqueName() {
  const used = new Set(state.dinos.map(d => d.name));
  const free = NAMES.filter(n => !used.has(n));
  return free.length ? pick(free) : pick(NAMES) + randInt(2, 99);
}

function tooCloseToDino(x, y, dist) {
  for (const d of state.dinos) if (d.alive && Math.hypot(d.x - x, d.y - y) < dist) return true;
  return false;
}

function spawnEnemy(initial) {
  const p = state.player && state.player.alive ? state.player : null;
  let x, y, tries = 0;
  do {
    x = rand(200, WORLD - 200); y = rand(200, WORLD - 200); tries++;
  } while (tries < 30 && ((p && Math.hypot(x - p.x, y - p.y) < (initial ? 700 : 1100)) || tooCloseToDino(x, y, 350)));
  let level;
  if (initial) level = 1 + Math.floor(Math.pow(Math.random(), 2) * 8);
  else level = clamp((p ? p.level : 3) + randInt(-3, 2), 1, MAX_LEVEL - 2);
  const d = makeDino({ name: uniqueName(), color: pick(PALETTE), x, y, level, protect: 2, speedMul: rand(0.92, 1) });
  state.dinos.push(d);
  return d;
}

function spawnPlayer(name, color) {
  let x, y, tries = 0;
  do {
    x = rand(WORLD * 0.2, WORLD * 0.8); y = rand(WORLD * 0.2, WORLD * 0.8); tries++;
  } while (tries < 40 && tooCloseToDino(x, y, 600));
  const p = makeDino({ name, color, x, y, level: 1, isPlayer: true, protect: 3.5 });
  state.dinos.push(p);
  state.player = p;
  addRing(x, y, color, 120, 0.7, 5);
  burst(x, y, color, 22, 220, 5, 0.7);
  return p;
}

function addXP(d, amt) {
  d.score += amt;
  if (d.level >= MAX_LEVEL) return;
  d.xp += amt;
  while (d.level < MAX_LEVEL && d.xp >= xpNeeded(d.level)) { d.xp -= xpNeeded(d.level); levelUp(d); }
  if (d.level >= MAX_LEVEL) d.xp = 0;
}

function levelUp(d) {
  d.level++;
  d.targetR = radiusFor(d.level);
  const oldMax = d.maxHp;
  d.maxHp = maxHpFor(d.level);
  d.hp = Math.min(d.maxHp, d.hp + (d.maxHp - oldMax) + d.maxHp * 0.25);
  const nt = tierIndex(d.level);
  const evolved = nt !== d.tier;
  d.tier = nt;
  addRing(d.x, d.y, evolved ? '#ff9be0' : '#fff4d6', d.targetR * 4, 0.7, 6);
  if (evolved) {
    d.hp = d.maxHp;
    burst(d.x, d.y, '#ffffff', 30, 320, 5, 0.9);
    burst(d.x, d.y, d.color, 30, 260, 6, 0.9);
    addRing(d.x, d.y, d.color, d.targetR * 6, 1, 8);
  }
  if (d.isPlayer) {
    if (evolved) { showBanner('Evolved: ' + TIERS[nt].name, 'New look unlocked. Health restored.', 'evolve'); sfx.evolve(); state.shake = Math.max(state.shake, 8); }
    else { showBanner('Level ' + d.level, 'Keep eating to grow.', 'level'); sfx.level(); }
  }
}

/* ---------------------------------------------------------------------
   Effects
   --------------------------------------------------------------------- */
function burst(x, y, color, n, speed, size, life) {
  for (let i = 0; i < n; i++) {
    if (state.particles.length > 700) break;
    const a = rand(0, TAU), s = rand(0.25, 1) * speed;
    state.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: life * rand(0.6, 1), max: life, size: rand(0.6, 1) * size, color });
  }
}
function addRing(x, y, color, max, life, width) { state.rings.push({ x, y, color, max, life, t: 0, w: width }); }
function addText(x, y, text, color, size) {
  if (state.texts.length > 30) state.texts.shift();
  state.texts.push({ x, y, text, color, size, t: 0, life: 0.9 });
}
function onScreen(x, y, m) {
  const c = state.cam, hw = W / 2 / c.zoom + (m || 100), hh = H / 2 / c.zoom + (m || 100);
  return Math.abs(x - c.x) < hw && Math.abs(y - c.y) < hh;
}

function showBanner(title, sub, kind) {
  const b = dom.banner;
  b.classList.remove('show');
  dom.bannerTitle.textContent = title;
  dom.bannerSub.textContent = sub || '';
  b.dataset.kind = kind || '';
  void b.offsetWidth;
  b.classList.add('show');
}

function pushFeed(html, cls) {
  const item = document.createElement('div');
  item.className = 'feed-item' + (cls ? ' ' + cls : '');
  item.innerHTML = html;
  dom.feed.appendChild(item);
  while (dom.feed.children.length > 4) dom.feed.removeChild(dom.feed.firstChild);
  setTimeout(() => { if (item.parentNode) item.parentNode.removeChild(item); }, 4300);
}

/* ---------------------------------------------------------------------
   Movement
   --------------------------------------------------------------------- */
function moveDino(d, dt) {
  const mag = Math.hypot(d.inx, d.iny);
  const wantDash = d.dash && mag > 0.1 && !d.exhausted && d.stamina > 0;
  d.dashing = wantDash;
  const max = baseSpeed(d) * (wantDash ? 1.75 : 1) * d.speedMul;
  const k = Math.min(1, dt * 7);
  d.vx += (d.inx * max - d.vx) * k;
  d.vy += (d.iny * max - d.vy) * k;
  d.x += d.vx * dt; d.y += d.vy * dt;

  const lim = d.r * 0.6;
  if (d.x < lim) { d.x = lim; d.vx = Math.max(0, d.vx); }
  if (d.x > WORLD - lim) { d.x = WORLD - lim; d.vx = Math.min(0, d.vx); }
  if (d.y < lim) { d.y = lim; d.vy = Math.max(0, d.vy); }
  if (d.y > WORLD - lim) { d.y = WORLD - lim; d.vy = Math.min(0, d.vy); }

  const sp = Math.hypot(d.vx, d.vy);
  if (sp > 20) {
    d.angle = lerpAngle(d.angle, Math.atan2(d.vy, d.vx), Math.min(1, dt * 10));
    d.walk += sp * dt / (d.r * 1.1);
  }
  d.tailPhase += dt * (2 + sp / 60);

  if (wantDash) {
    d.stamina -= 38 * dt;
    d.staminaDelay = 0.7;
    if (d.stamina <= 0) { d.stamina = 0; d.exhausted = true; }
    d.dustT -= dt;
    if (d.dustT <= 0) {
      d.dustT = 0.05;
      if (onScreen(d.x, d.y, 50)) burst(d.x - Math.cos(d.angle) * d.r, d.y - Math.sin(d.angle) * d.r, '#f1e2a8', 2, 70, 4, 0.4);
    }
  } else {
    d.staminaDelay -= dt;
    if (d.staminaDelay <= 0) d.stamina = Math.min(100, d.stamina + 22 * dt);
    if (d.exhausted && d.stamina >= 25) d.exhausted = false;
  }

  d.r += (d.targetR - d.r) * Math.min(1, dt * 5);
  d.lastHurt += dt;
  if (d.lastHurt > 4 && d.hp < d.maxHp) d.hp = Math.min(d.maxHp, d.hp + d.maxHp * 0.03 * dt);
  if (d.hurt > 0) d.hurt = Math.max(0, d.hurt - dt * 3);
  if (d.bite > 0) d.bite = Math.max(0, d.bite - dt);
  if (d.spawnT > 0) d.spawnT = Math.max(0, d.spawnT - dt);
}

/* ---------------------------------------------------------------------
   Input
   --------------------------------------------------------------------- */
const keys = { up: false, down: false, left: false, right: false, dash: false };
const KEYMAP = {
  KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left',
  KeyD: 'right', ArrowRight: 'right', Space: 'dash', ShiftLeft: 'dash', ShiftRight: 'dash',
};
const joy = { active: false, id: null, cx: 0, cy: 0, x: 0, y: 0 };
const mouse = { active: false, id: null, x: 0, y: 0 };
let dashDown = false;

function controlPlayer(p) {
  let ix = 0, iy = 0;
  if (keys.left) ix -= 1;
  if (keys.right) ix += 1;
  if (keys.up) iy -= 1;
  if (keys.down) iy += 1;
  if (joy.active) { ix = joy.x; iy = joy.y; }
  else if (mouse.active && ix === 0 && iy === 0) { ix = mouse.x; iy = mouse.y; }
  const m = Math.hypot(ix, iy);
  if (m > 1) { ix /= m; iy /= m; }
  p.inx = ix; p.iny = iy;
  p.dash = keys.dash || dashDown;
}

window.addEventListener('keydown', e => {
  if (e.target && e.target.tagName === 'INPUT') {
    if (e.code === 'Enter' && state.mode === 'menu') startGame();
    return;
  }
  const k = e.code;
  if (k === 'KeyP' || k === 'Escape') {
    if (state.mode === 'playing') pauseGame();
    else if (state.mode === 'paused') resumeGame();
    e.preventDefault();
    return;
  }
  if (k === 'KeyM') { toggleMute(); return; }
  if (k === 'Enter' && state.mode === 'over' && !dom.over.classList.contains('hidden')) { startGame(); return; }
  if (KEYMAP[k]) {
    keys[KEYMAP[k]] = true;
    if (state.mode === 'playing') e.preventDefault();
  }
});
window.addEventListener('keyup', e => { if (KEYMAP[e.code]) keys[KEYMAP[e.code]] = false; });
window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; });

function setJoyVisual(active) {
  dom.joy.classList.toggle('active', active);
  if (!active) {
    dom.joy.style.left = ''; dom.joy.style.top = ''; dom.joy.style.bottom = '';
    dom.knob.style.transform = '';
  }
}

dom.touch.addEventListener('pointerdown', e => {
  if (state.mode !== 'playing') return;
  if (e.pointerType === 'mouse') {
    mouse.active = true; mouse.id = e.pointerId; updateMouse(e);
    try { dom.touch.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    return;
  }
  document.body.classList.add('touch');
  if (joy.active || e.clientX > W * 0.62) return;
  joy.active = true; joy.id = e.pointerId;
  joy.cx = clamp(e.clientX, 70, W - 70);
  joy.cy = clamp(e.clientY, 70, H - 70);
  joy.x = joy.y = 0;
  dom.joy.style.left = (joy.cx - 62) + 'px';
  dom.joy.style.top = (joy.cy - 62) + 'px';
  dom.joy.style.bottom = 'auto';
  setJoyVisual(true);
  try { dom.touch.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
  e.preventDefault();
});

function updateMouse(e) {
  const dx = e.clientX - W / 2, dy = e.clientY - H / 2;
  const len = Math.hypot(dx, dy);
  if (len < 14) { mouse.x = mouse.y = 0; return; }
  const m = Math.min(1, len / 120);
  mouse.x = dx / len * m; mouse.y = dy / len * m;
}

dom.touch.addEventListener('pointermove', e => {
  if (mouse.active && e.pointerId === mouse.id) { updateMouse(e); return; }
  if (!joy.active || e.pointerId !== joy.id) return;
  const R = 52;
  let dx = e.clientX - joy.cx, dy = e.clientY - joy.cy;
  const len = Math.hypot(dx, dy);
  if (len > R) { dx = dx / len * R; dy = dy / len * R; }
  dom.knob.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
  if (len < 10) { joy.x = joy.y = 0; } else { joy.x = dx / R; joy.y = dy / R; }
});

function endPointer(e) {
  if (mouse.active && e.pointerId === mouse.id) { mouse.active = false; mouse.x = mouse.y = 0; }
  if (joy.active && e.pointerId === joy.id) { joy.active = false; joy.x = joy.y = 0; setJoyVisual(false); }
}
dom.touch.addEventListener('pointerup', endPointer);
dom.touch.addEventListener('pointercancel', endPointer);
dom.touch.addEventListener('lostpointercapture', endPointer);
dom.touch.addEventListener('contextmenu', e => e.preventDefault());

dom.dashBtn.addEventListener('pointerdown', e => {
  dashDown = true; dom.dashBtn.classList.add('down');
  try { dom.dashBtn.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
  e.preventDefault();
});
const dashUp = () => { dashDown = false; dom.dashBtn.classList.remove('down'); };
dom.dashBtn.addEventListener('pointerup', dashUp);
dom.dashBtn.addEventListener('pointercancel', dashUp);
dom.dashBtn.addEventListener('lostpointercapture', dashUp);
dom.dashBtn.addEventListener('contextmenu', e => e.preventDefault());

// Stop iOS page scrolling, bounce and pinch zoom.
document.addEventListener('touchmove', e => {
  if (e.target && e.target.closest && e.target.closest('.scroll-ok')) return;
  e.preventDefault();
}, { passive: false });
['gesturestart', 'gesturechange', 'gestureend'].forEach(ev => document.addEventListener(ev, e => e.preventDefault()));

/* ---------------------------------------------------------------------
   AI
   --------------------------------------------------------------------- */
function aiThink(d) {
  const a = d.ai;
  a.wanderT -= a.step;
  a.step = rand(0.18, 0.3);
  a.t = a.step;

  let threat = null, td = 1e9, prey = null, pd = 1e9;
  for (const o of state.dinos) {
    if (o === d || !o.alive || o.spawnT > 0) continue;
    const gap = Math.hypot(o.x - d.x, o.y - d.y) - o.r - d.r;
    if (o.r >= d.r * 1.12) { if (gap < 300 + o.r * 1.5 && gap < td) { td = gap; threat = o; } }
    else if (d.r >= o.r * 1.15 && a.aggr > 0.2) { if (gap < 380 + d.r * 2 && gap < pd) { pd = gap; prey = o; } }
  }

  let tx, ty, dash = false, calm = 1;
  if (threat) {
    const dx = d.x - threat.x, dy = d.y - threat.y, l = Math.hypot(dx, dy) || 1;
    const side = (d.id % 2 ? 1 : -1) * 0.35;
    tx = d.x + (dx / l - dy / l * side) * 400;
    ty = d.y + (dy / l + dx / l * side) * 400;
    dash = td < 160 && d.stamina > 20;
  } else if (prey && d.hp > d.maxHp * 0.45) {
    tx = prey.x + prey.vx * 0.35; ty = prey.y + prey.vy * 0.35;
    dash = pd < 220 && d.stamina > 45;
  } else {
    let best = null, bs = 1e9;
    for (const f of state.foods) {
      if (f.grow < 1) continue;
      const dd = Math.hypot(f.x - d.x, f.y - d.y) / (f.type === 'egg' ? 2.2 : f.type === 'meat' ? 1.5 : 1);
      if (dd < bs && dd < 650) { bs = dd; best = f; }
    }
    if (best) { tx = best.x; ty = best.y; calm = 0.92; }
    else {
      if (a.wanderT <= 0 || Math.hypot(a.wx - d.x, a.wy - d.y) < 80) {
        a.wx = rand(300, WORLD - 300); a.wy = rand(300, WORLD - 300); a.wanderT = rand(3, 7);
      }
      tx = a.wx; ty = a.wy; calm = 0.6;
    }
  }

  let dx = tx - d.x, dy = ty - d.y;
  const l = Math.hypot(dx, dy) || 1;
  dx /= l; dy /= l;
  const m = 240;
  let ex = 0, ey = 0;
  if (d.x < m) ex = 1 - d.x / m; else if (d.x > WORLD - m) ex = -(1 - (WORLD - d.x) / m);
  if (d.y < m) ey = 1 - d.y / m; else if (d.y > WORLD - m) ey = -(1 - (WORLD - d.y) / m);
  dx += ex * 1.8; dy += ey * 1.8;
  const nl = Math.hypot(dx, dy) || 1;
  d.inx = dx / nl * calm; d.iny = dy / nl * calm;
  d.dash = dash;
}

/* ---------------------------------------------------------------------
   Combat
   --------------------------------------------------------------------- */
function resolveCollisions(dt) {
  const ds = state.dinos;
  for (let i = 0; i < ds.length; i++) {
    const a = ds[i];
    if (!a.alive) continue;
    for (let j = i + 1; j < ds.length; j++) {
      const b = ds[j];
      if (!b.alive || !a.alive) continue;
      const dx = b.x - a.x, dy = b.y - a.y;
      const rr = (a.r + b.r) * 0.9;
      const d2 = dx * dx + dy * dy;
      if (d2 >= rr * rr) continue;
      const dist = Math.sqrt(d2) || 0.001;
      const nx = dx / dist, ny = dy / dist;
      const ma = a.r * a.r, mb = b.r * b.r, tot = ma + mb;
      const ov = rr - dist;
      a.x -= nx * ov * (mb / tot) * 0.6; a.y -= ny * ov * (mb / tot) * 0.6;
      b.x += nx * ov * (ma / tot) * 0.6; b.y += ny * ov * (ma / tot) * 0.6;
      if (a.r >= b.r * 1.12) biteTick(a, b, dt, nx, ny);
      else if (b.r >= a.r * 1.12) biteTick(b, a, dt, -nx, -ny);
    }
  }
}

function biteTick(att, vic, dt, nx, ny) {
  if (vic.spawnT > 0) return;
  const ratio = Math.min(2.5, att.r / vic.r);
  vic.hp -= (36 + att.level * 2) * ratio * dt;
  vic.lastHurt = 0; vic.hurt = 0.45; att.bite = 0.22;
  att.biteFx -= dt;
  if (att.biteFx <= 0) {
    att.biteFx = 0.12;
    const mx = vic.x - nx * vic.r * 0.5, my = vic.y - ny * vic.r * 0.5;
    burst(mx, my, '#ff4a5a', 4, 150, 4, 0.45);
    burst(mx, my, vic.color, 2, 110, 3, 0.4);
    if (vic.isPlayer) { state.shake = Math.max(state.shake, 7); state.hurtFlash = 0.55; sfx.bite(); }
    else if (att.isPlayer) sfx.bite();
  }
  if (vic.hp <= 0) killDino(vic, att);
}

function killDino(victim, killer) {
  victim.alive = false;
  state.dirty = true;
  const drops = 3 + Math.floor(victim.level / 2);
  for (let i = 0; i < drops; i++) {
    const a = rand(0, TAU), rr = rand(0.2, 1.4) * victim.r;
    state.foods.push({
      type: 'meat', x: clamp(victim.x + Math.cos(a) * rr, 40, WORLD - 40), y: clamp(victim.y + Math.sin(a) * rr, 40, WORLD - 40),
      r: FOOD_TYPES.meat.r, xp: FOOD_TYPES.meat.xp, heal: FOOD_TYPES.meat.heal, phase: rand(0, TAU), grow: 0, color: null,
    });
  }
  burst(victim.x, victim.y, victim.color, 26, 300, 6, 0.9);
  burst(victim.x, victim.y, '#ff4a5a', 16, 260, 5, 0.8);
  addRing(victim.x, victim.y, '#ff6a6a', victim.r * 4, 0.6, 6);

  if (killer) {
    killer.kills++;
    const gain = Math.round(30 + victim.score * 0.45);
    addXP(killer, gain);
    killer.hp = Math.min(killer.maxHp, killer.hp + killer.maxHp * 0.2);
    if (killer.isPlayer) {
      addText(victim.x, victim.y - victim.r, '+' + gain + ' XP', '#ffd84a', 20);
      sfx.kill();
      state.shake = Math.max(state.shake, 5);
      pushFeed('You ate <b>' + escapeHtml(victim.name) + '</b>', 'you');
    } else if (!victim.isPlayer) {
      pushFeed('<b>' + escapeHtml(killer.name) + '</b> ate ' + escapeHtml(victim.name));
    }
  }

  if (victim.isPlayer) {
    pushFeed('<b>' + escapeHtml(killer ? killer.name : 'A dino') + '</b> ate you', 'bad');
    gameOver(killer);
  } else {
    state.respawns.push(rand(2.5, 5));
  }
}

/* ---------------------------------------------------------------------
   Food
   --------------------------------------------------------------------- */
function eatFood(d, f) {
  const gain = Math.round(f.xp * (1 + 0.05 * (d.level - 1)));
  addXP(d, gain);
  d.hp = Math.min(d.maxHp, d.hp + f.heal);
  d.bite = Math.max(d.bite, 0.12);
  const color = f.color || (f.type === 'egg' ? '#ffd23f' : '#ff8a65');
  if (d.isPlayer || onScreen(f.x, f.y, 0)) burst(f.x, f.y, color, f.type === 'egg' ? 14 : 6, 130, 3.5, 0.5);
  if (d.isPlayer) {
    addText(f.x, f.y - 10, '+' + gain, f.type === 'egg' ? '#ffd23f' : '#ffffff', f.type === 'egg' ? 20 : 15);
    sfx.eat(f.type);
    if (f.type === 'egg') addRing(f.x, f.y, '#ffd23f', 90, 0.5, 4);
  }
}

function updateFoods(dt) {
  const foods = state.foods;
  for (const f of foods) if (f.grow < 1) f.grow = Math.min(1, f.grow + dt * 2.5);
  for (const d of state.dinos) {
    if (!d.alive) continue;
    const reach = d.r * 0.95, mag = d.r * 1.8 + 50;
    for (let i = foods.length - 1; i >= 0; i--) {
      const f = foods[i];
      if (f.grow < 1) continue;
      const dx = d.x - f.x, dy = d.y - f.y, d2 = dx * dx + dy * dy;
      const rr = reach + f.r;
      if (d2 < rr * rr) { eatFood(d, f); foods.splice(i, 1); }
      else if (d2 < mag * mag) {
        const dist = Math.sqrt(d2) || 1, pull = 240 * dt;
        f.x += dx / dist * pull; f.y += dy / dist * pull;
      }
    }
  }
  state.foodT -= dt;
  if (state.foodT <= 0) { state.foodT = 0.4; topUpFood(false); }
}

/* ---------------------------------------------------------------------
   Simulation
   --------------------------------------------------------------------- */
function simulate(dt) {
  state.time += dt;
  if (state.mode === 'playing') state.runTime += dt;
  const p = state.player;
  if (p && p.alive && state.mode === 'playing') controlPlayer(p);

  for (const d of state.dinos) {
    if (!d.alive) continue;
    if (d.ai) { d.ai.t -= dt; if (d.ai.t <= 0) aiThink(d); }
    moveDino(d, dt);
  }
  resolveCollisions(dt);
  if (state.dirty) { state.dinos = state.dinos.filter(d => d.alive); state.dirty = false; }
  updateFoods(dt);

  for (let i = state.respawns.length - 1; i >= 0; i--) {
    state.respawns[i] -= dt;
    if (state.respawns[i] <= 0) { state.respawns.splice(i, 1); spawnEnemy(false); }
  }

  const ps = state.particles;
  for (let i = ps.length - 1; i >= 0; i--) {
    const q = ps[i];
    q.life -= dt;
    if (q.life <= 0) { ps[i] = ps[ps.length - 1]; ps.pop(); continue; }
    q.x += q.vx * dt; q.y += q.vy * dt;
    const drag = Math.max(0, 1 - 3 * dt);
    q.vx *= drag; q.vy *= drag;
  }
  for (let i = state.rings.length - 1; i >= 0; i--) {
    const r = state.rings[i];
    r.t += dt / r.life;
    if (r.t >= 1) state.rings.splice(i, 1);
  }
  for (let i = state.texts.length - 1; i >= 0; i--) {
    const t = state.texts[i];
    t.t += dt / t.life;
    t.y -= 38 * dt;
    if (t.t >= 1) state.texts.splice(i, 1);
  }

  state.shake = Math.max(0, state.shake - dt * 28);
  state.hurtFlash = Math.max(0, state.hurtFlash - dt * 1.6);

  state.boardT -= dt;
  if (state.boardT <= 0) { state.boardT = 0.35; computeBoard(); renderBoard(); }
  state.hudT -= dt;
  if (state.hudT <= 0) { state.hudT = 0.1; updateHud(); }

  if (state.mode === 'over' && state.overDelay > 0) {
    state.overDelay -= dt;
    if (state.overDelay <= 0) showGameOver();
  }
}

function computeBoard() {
  state.board = state.dinos.filter(d => d.alive).sort((a, b) => b.score - a.score);
}

/* ---------------------------------------------------------------------
   HUD
   --------------------------------------------------------------------- */
function renderBoard() {
  const p = state.player;
  const max = W < 760 ? 5 : 8;
  const list = state.board;
  let html = '';
  const rows = list.slice(0, max);
  rows.forEach((d, i) => {
    html += '<li' + (d === p ? ' class="me"' : '') + '><span class="rk">' + (i + 1) + '</span><span class="nm">' + escapeHtml(d.name) +
      '</span><span class="sc">' + Math.floor(d.score) + '</span></li>';
  });
  if (p && p.alive) {
    const rank = list.indexOf(p);
    if (rank >= max) {
      html += '<li class="gap"><span></span><span class="nm">...</span><span></span></li>';
      html += '<li class="me"><span class="rk">' + (rank + 1) + '</span><span class="nm">' + escapeHtml(p.name) +
        '</span><span class="sc">' + Math.floor(p.score) + '</span></li>';
    }
  }
  dom.boardList.innerHTML = html;
}

function updateHud() {
  const p = state.player;
  if (!p) return;
  const need = xpNeeded(p.level);
  dom.pName.textContent = p.name;
  dom.pLevel.textContent = p.level;
  dom.pEvo.textContent = TIERS[p.tier].name;
  dom.xpFill.style.transform = 'scaleX(' + (p.level >= MAX_LEVEL ? 1 : clamp(p.xp / need, 0, 1)) + ')';
  dom.xpText.textContent = p.level >= MAX_LEVEL ? 'Max level' : Math.floor(p.xp) + ' / ' + need + ' XP';
  dom.hpFill.style.transform = 'scaleX(' + clamp(p.hp / p.maxHp, 0, 1) + ')';
  dom.hpText.textContent = Math.max(0, Math.ceil(p.hp)) + ' / ' + p.maxHp;
  dom.hpBar.classList.toggle('low', p.hp < p.maxHp * 0.3);
  dom.stFill.style.transform = 'scaleX(' + clamp(p.stamina / 100, 0, 1) + ')';
  dom.stBar.classList.toggle('tired', p.exhausted);
  dom.sScore.textContent = Math.floor(p.score);
  dom.sKills.textContent = p.kills;
  const rank = state.board.indexOf(p);
  dom.sRank.textContent = rank >= 0 ? '#' + (rank + 1) : '-';
  dom.sSize.textContent = (p.r / 16).toFixed(1) + 'x';
  dom.sSpeed.textContent = Math.round(baseSpeed(p));
  dom.sTime.textContent = fmtTime(state.runTime);
  const next = TIERS[p.tier + 1];
  dom.nextEvo.textContent = next ? 'Evolves into ' + next.name + ' at Lv ' + next.level : 'Fully evolved';
  dom.hurt.style.opacity = state.hurtFlash;
}

/* ---------------------------------------------------------------------
   Screens and game flow
   --------------------------------------------------------------------- */
function resetWorld() {
  state.dinos = []; state.foods = []; state.particles = []; state.rings = []; state.texts = [];
  state.respawns = []; state.board = []; state.player = null; state.focus = null;
  state.shake = 0; state.hurtFlash = 0; state.runTime = 0; state.killer = null;
  dom.feed.innerHTML = '';
  makePatches();
  topUpFood(true);
  for (let i = 0; i < ENEMY_COUNT; i++) spawnEnemy(true);
  computeBoard();
}

function sanitizeName(s) { return String(s || '').replace(/\s+/g, ' ').trim().slice(0, 14); }

function startGame() {
  ensureAudio();
  sfx.click();
  const name = sanitizeName(dom.nameInput.value) || pick(NAMES);
  store.set('dinoio_name', name);
  store.set('dinoio_color', String(selectedColor));
  resetWorld();
  const p = spawnPlayer(name, PALETTE[selectedColor]);
  state.cam.x = p.x; state.cam.y = p.y;
  state.mode = 'playing';
  dom.menu.classList.add('hidden');
  dom.pause.classList.add('hidden');
  dom.over.classList.add('hidden');
  dom.hud.classList.remove('hidden');
  resize();
  computeBoard(); renderBoard(); updateHud();
  showBanner('Hatched!', 'Eat berries to grow. Avoid bigger dinos.', 'hatch');
  showHint();
}

function showHint() {
  const touch = document.body.classList.contains('touch');
  dom.hint.textContent = touch ? 'Drag on the left to move. Hold Dash to sprint.' : 'WASD or arrows to move. Hold Space to dash.';
  dom.hint.classList.add('show');
  clearTimeout(showHint.t);
  showHint.t = setTimeout(() => dom.hint.classList.remove('show'), 7000);
}

function pauseGame() {
  if (state.mode !== 'playing') return;
  state.mode = 'paused';
  dashUp(); joy.active = false; joy.x = joy.y = 0; mouse.active = false; setJoyVisual(false);
  dom.pause.classList.remove('hidden');
  sfx.click();
}
function resumeGame() {
  if (state.mode !== 'paused') return;
  state.mode = 'playing';
  dom.pause.classList.add('hidden');
  sfx.click();
}

function toMenu() {
  sfx.click();
  resetWorld();
  state.mode = 'menu';
  dom.hud.classList.add('hidden');
  dom.pause.classList.add('hidden');
  dom.over.classList.add('hidden');
  dom.menu.classList.remove('hidden');
  dom.bestScore.textContent = store.get('dinoio_best', '0');
}

function gameOver(killer) {
  state.mode = 'over';
  state.killer = killer || null;
  state.overDelay = 1.1;
  dashUp(); joy.active = false; joy.x = joy.y = 0; mouse.active = false; setJoyVisual(false);
  sfx.die();
  state.shake = 12;
  state.hurtFlash = 0.8;
}

function showGameOver() {
  const p = state.player;
  const score = Math.floor(p.score);
  const best = parseInt(store.get('dinoio_best', '0'), 10) || 0;
  const isBest = score > best;
  if (isBest) store.set('dinoio_best', String(score));
  dom.overBy.textContent = state.killer ? 'by ' + state.killer.name : 'by a hungry dino';
  dom.oScore.textContent = score;
  dom.oLevel.textContent = p.level;
  dom.oKills.textContent = p.kills;
  dom.oTime.textContent = fmtTime(state.runTime);
  dom.newBest.classList.toggle('hidden', !isBest);
  dom.hud.classList.add('hidden');
  dom.over.classList.remove('hidden');
}

function toggleMute() {
  muted = !muted;
  store.set('dinoio_muted', muted ? '1' : '0');
  dom.muteBtn.classList.toggle('muted', muted);
  if (!muted) { ensureAudio(); sfx.click(); }
}

/* ---------------------------------------------------------------------
   Menu setup: colors, evolution strip, buttons
   --------------------------------------------------------------------- */
let selectedColor = clamp(parseInt(store.get('dinoio_color', '0'), 10) || 0, 0, 5);
function buildSwatches() {
  dom.swatches.innerHTML = '';
  PALETTE.slice(0, 6).forEach((c, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'swatch';
    b.style.background = c;
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-label', COLOR_NAMES[i]);
    b.setAttribute('aria-checked', String(i === selectedColor));
    b.addEventListener('click', () => {
      selectedColor = i;
      sfx.click();
      [...dom.swatches.children].forEach((s, k) => s.setAttribute('aria-checked', String(k === i)));
    });
    dom.swatches.appendChild(b);
  });
}

const evoCanvases = [];
function buildEvoStrip() {
  dom.evoStrip.innerHTML = '';
  TIERS.forEach((t, i) => {
    const li = document.createElement('li');
    const cv = document.createElement('canvas');
    cv.width = 192; cv.height = 144;
    const b = document.createElement('b'); b.textContent = t.name;
    const s = document.createElement('small'); s.textContent = 'Lv ' + t.level;
    li.appendChild(cv); li.appendChild(b); li.appendChild(s);
    dom.evoStrip.appendChild(li);
    evoCanvases.push({ cv, c: cv.getContext('2d'), tier: i });
  });
}

function drawEvoStrip(t) {
  for (const e of evoCanvases) {
    const c = e.c;
    c.setTransform(2, 0, 0, 2, 0, 0);
    c.clearRect(0, 0, 96, 72);
    const r = 11 + e.tier * 1.6;
    const fake = { x: 48 + 0.5 * r, y: 36, r, angle: 0, color: PALETTE[selectedColor], tier: e.tier, walk: t * 5 + e.tier, tailPhase: t * 3 + e.tier, hurt: 0, bite: 0, spawnT: 0, id: e.tier };
    drawDino(c, fake, t);
  }
}

/* ---------------------------------------------------------------------
   Rendering: dinosaur
   --------------------------------------------------------------------- */
function drawDino(c, d, t) {
  const r = d.r, tier = d.tier;
  const base = d.color, dark = shade(base, -0.34), mid = shade(base, -0.14), light = shade(base, 0.32), belly = shade(base, 0.62);
  c.save();
  c.translate(d.x, d.y);
  if (d.spawnT > 0) c.globalAlpha = 0.5 + 0.35 * Math.sin(t * 18);

  if (tier >= 4) {
    const g = c.createRadialGradient(0, 0, r * 0.6, 0, 0, r * 2.6);
    g.addColorStop(0, 'rgba(255,120,220,0.4)');
    g.addColorStop(1, 'rgba(255,120,220,0)');
    c.fillStyle = g;
    c.beginPath(); c.arc(0, 0, r * 2.6, 0, TAU); c.fill();
  }

  // ground shadow
  c.fillStyle = 'rgba(0,0,0,0.2)';
  c.beginPath(); c.ellipse(r * 0.1, r * 0.22, r * 1.3, r * 0.95, d.angle, 0, TAU); c.fill();

  c.rotate(d.angle);

  // tail
  const L = r * (1.5 + 0.17 * tier);
  const ts = Math.sin(d.tailPhase) * 0.5 * r;
  c.fillStyle = mid;
  c.beginPath();
  c.moveTo(-0.6 * r, -0.46 * r);
  c.quadraticCurveTo(-0.6 * r - L * 0.6, -0.28 * r + ts * 0.6, -0.6 * r - L, ts);
  c.quadraticCurveTo(-0.6 * r - L * 0.6, 0.28 * r + ts * 0.6, -0.6 * r, 0.46 * r);
  c.closePath(); c.fill();
  if (tier >= 2) {
    c.fillStyle = light;
    for (let k = 1; k <= 3; k++) {
      const f = k / 4.2, x = -0.6 * r - L * f, y = ts * f * f, s = r * 0.13 * (1 - f * 0.5);
      c.beginPath(); c.moveTo(x + s, y); c.lineTo(x, y - s * 0.8); c.lineTo(x - s * 1.2, y); c.lineTo(x, y + s * 0.8); c.closePath(); c.fill();
    }
  }

  // feet
  const feet = [[0.62, -1, 0], [0.62, 1, Math.PI], [-0.5, -1, Math.PI], [-0.5, 1, 0]];
  for (const f of feet) {
    const sw = Math.sin(d.walk + f[2]) * 0.28 * r;
    const fx = f[0] * r + sw, fy = f[1] * 0.86 * r;
    c.fillStyle = dark;
    c.beginPath(); c.ellipse(fx, fy, 0.34 * r, 0.2 * r, 0, 0, TAU); c.fill();
    if (tier >= 1) {
      c.fillStyle = belly;
      for (let i = -1; i <= 1; i++) { c.beginPath(); c.arc(fx + 0.3 * r, fy + i * 0.1 * r, 0.05 * r, 0, TAU); c.fill(); }
    }
  }

  // body
  c.fillStyle = base;
  c.beginPath(); c.ellipse(0, 0, 1.18 * r, 0.84 * r, 0, 0, TAU); c.fill();
  c.fillStyle = light;
  c.beginPath(); c.ellipse(0.05 * r, 0, 0.98 * r, 0.46 * r, 0, 0, TAU); c.fill();
  if (tier === 0) {
    c.fillStyle = mid;
    [[-0.3, -0.55], [0.2, 0.58], [-0.6, 0.45]].forEach(p => { c.beginPath(); c.arc(p[0] * r, p[1] * r, 0.1 * r, 0, TAU); c.fill(); });
  }
  if (tier >= 2) {
    c.fillStyle = dark;
    for (let k = 0; k < 3; k++) { c.beginPath(); c.ellipse(-0.5 * r + k * 0.45 * r, 0, 0.07 * r, 0.6 * r, 0, 0, TAU); c.fill(); }
  }

  // spine spikes
  if (tier >= 1) {
    const n = tier + 2;
    c.fillStyle = tier >= 4 ? '#ff6ad5' : tier >= 3 ? '#fff0a8' : '#ffe08a';
    c.strokeStyle = dark; c.lineWidth = Math.max(0.5, r * 0.04);
    for (let i = 0; i < n; i++) {
      const x = lerp(0.5 * r, -0.85 * r, n > 1 ? i / (n - 1) : 0);
      const s = r * (0.16 + 0.03 * tier) * (1 - i / (n * 1.8));
      c.beginPath();
      c.moveTo(x + s * 0.9, 0); c.lineTo(x, -s * 0.7); c.lineTo(x - s * 1.3, 0); c.lineTo(x, s * 0.7);
      c.closePath(); c.fill(); c.stroke();
    }
  }

  // neck + head
  const bite = d.bite > 0 ? Math.min(1, d.bite / 0.18) : 0;
  const hx = 1.0 * r + bite * 0.12 * r;
  c.fillStyle = base;
  c.beginPath(); c.ellipse(0.85 * r, 0, 0.5 * r, 0.5 * r, 0, 0, TAU); c.fill();
  c.beginPath(); c.ellipse(hx + 0.1 * r, 0, 0.62 * r, 0.5 * r, 0, 0, TAU); c.fill();
  c.fillStyle = light;
  c.beginPath(); c.ellipse(hx + 0.62 * r, 0, 0.42 * r, 0.3 * r + bite * 0.05 * r, 0, 0, TAU); c.fill();
  if (bite > 0) {
    c.fillStyle = '#8a1c2b';
    c.beginPath(); c.ellipse(hx + 0.85 * r, 0, 0.2 * r, 0.14 * r * bite + 0.02 * r, 0, 0, TAU); c.fill();
  }
  c.fillStyle = dark;
  c.beginPath(); c.arc(hx + 0.92 * r, -0.1 * r, 0.04 * r, 0, TAU); c.fill();
  c.beginPath(); c.arc(hx + 0.92 * r, 0.1 * r, 0.04 * r, 0, TAU); c.fill();

  // teeth
  if (tier >= 3) {
    c.fillStyle = '#fff';
    for (const sd of [-1, 1]) {
      for (let k = 0; k < 3; k++) {
        const x = hx + 0.5 * r + k * 0.14 * r, y = sd * 0.28 * r;
        c.beginPath(); c.moveTo(x, y); c.lineTo(x + 0.07 * r, y); c.lineTo(x + 0.035 * r, y - sd * 0.08 * r); c.closePath(); c.fill();
      }
    }
  }

  // horns
  if (tier >= 1) {
    const hs = r * (tier >= 3 ? 0.3 : 0.18);
    c.fillStyle = belly; c.strokeStyle = dark; c.lineWidth = Math.max(0.5, r * 0.04);
    for (const sd of [-1, 1]) {
      c.beginPath();
      c.moveTo(hx - 0.1 * r, sd * 0.4 * r);
      c.lineTo(hx - 0.1 * r - hs * 1.1, sd * (0.4 * r + hs * 0.9));
      c.lineTo(hx + 0.15 * r, sd * 0.45 * r);
      c.closePath(); c.fill(); c.stroke();
    }
  }

  // eyes
  const ex = hx + 0.28 * r;
  for (const sd of [-1, 1]) {
    c.fillStyle = '#fff';
    c.beginPath(); c.arc(ex, sd * 0.3 * r, 0.17 * r, 0, TAU); c.fill();
    c.fillStyle = '#10201c';
    c.beginPath(); c.arc(ex + 0.05 * r, sd * 0.3 * r, 0.09 * r, 0, TAU); c.fill();
    c.strokeStyle = dark; c.lineWidth = Math.max(0.6, r * 0.06); c.lineCap = 'round';
    c.beginPath(); c.moveTo(ex - 0.15 * r, sd * 0.5 * r); c.lineTo(ex + 0.2 * r, sd * 0.22 * r); c.stroke();
  }

  // damage flash
  if (d.hurt > 0) {
    c.fillStyle = 'rgba(255,255,255,' + Math.min(0.7, d.hurt) + ')';
    c.beginPath(); c.ellipse(0, 0, 1.18 * r, 0.84 * r, 0, 0, TAU); c.fill();
    c.beginPath(); c.ellipse(hx + 0.1 * r, 0, 0.62 * r, 0.5 * r, 0, 0, TAU); c.fill();
  }
  c.restore();
}

/* ---------------------------------------------------------------------
   Rendering: world
   --------------------------------------------------------------------- */
function drawWorld(x0, y0, x1, y1, t) {
  const T = 300;
  ctx.fillStyle = '#43a057';
  ctx.fillRect(0, 0, WORLD, WORLD);
  const i0 = Math.max(0, Math.floor(x0 / T)), i1 = Math.min(WORLD / T - 1, Math.floor(x1 / T));
  const j0 = Math.max(0, Math.floor(y0 / T)), j1 = Math.min(WORLD / T - 1, Math.floor(y1 / T));
  ctx.fillStyle = '#4aad5e';
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if ((i + j) & 1) ctx.fillRect(i * T, j * T, T, T);

  ctx.save();
  ctx.beginPath(); ctx.rect(0, 0, WORLD, WORLD); ctx.clip();

  ctx.fillStyle = 'rgba(233,210,142,0.75)';
  for (const s of decor.sand) {
    if (s.x + s.r < x0 || s.x - s.r > x1 || s.y + s.r < y0 || s.y - s.r > y1) continue;
    ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, TAU); ctx.fill();
  }

  for (const p of decor.ponds) {
    const m = Math.max(p.rx, p.ry) + 30;
    if (p.x + m < x0 || p.x - m > x1 || p.y + m < y0 || p.y - m > y1) continue;
    ctx.fillStyle = '#bfeaf7';
    ctx.beginPath(); ctx.ellipse(p.x, p.y, p.rx + 14, p.ry + 14, p.rot, 0, TAU); ctx.fill();
    ctx.fillStyle = '#2fa9d6';
    ctx.beginPath(); ctx.ellipse(p.x, p.y, p.rx, p.ry, p.rot, 0, TAU); ctx.fill();
    ctx.fillStyle = '#5fd0ee';
    ctx.beginPath(); ctx.ellipse(p.x - p.rx * 0.1, p.y - p.ry * 0.12, p.rx * 0.72, p.ry * 0.68, p.rot, 0, TAU); ctx.fill();
    const k = (t * 0.25 + p.x * 0.001) % 1;
    ctx.strokeStyle = 'rgba(255,255,255,' + (0.5 * (1 - k)) + ')';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(p.x, p.y, p.rx * (0.3 + 0.6 * k), p.ry * (0.3 + 0.6 * k), p.rot, 0, TAU); ctx.stroke();
  }

  for (const p of decor.plants) {
    if (p.x < x0 - 60 || p.x > x1 + 60 || p.y < y0 - 60 || p.y > y1 + 60) continue;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    if (p.type === 'fern') {
      ctx.fillStyle = p.c;
      for (let k = 0; k < 6; k++) {
        ctx.rotate(TAU / 6);
        ctx.beginPath(); ctx.ellipse(p.s * 0.6, 0, p.s * 0.6, p.s * 0.17, 0, 0, TAU); ctx.fill();
      }
    } else if (p.type === 'bush') {
      ctx.fillStyle = '#2f8a45';
      ctx.beginPath(); ctx.arc(-p.s * 0.4, 0, p.s * 0.55, 0, TAU); ctx.arc(p.s * 0.4, 0, p.s * 0.55, 0, TAU); ctx.arc(0, -p.s * 0.35, p.s * 0.6, 0, TAU); ctx.fill();
      ctx.fillStyle = '#42a957';
      ctx.beginPath(); ctx.arc(-p.s * 0.1, -p.s * 0.3, p.s * 0.3, 0, TAU); ctx.fill();
    } else if (p.type === 'rock') {
      ctx.fillStyle = '#7f8c8d';
      ctx.beginPath(); ctx.ellipse(0, 0, p.s * 0.7, p.s * 0.5, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#aab5b6';
      ctx.beginPath(); ctx.ellipse(-p.s * 0.15, -p.s * 0.12, p.s * 0.35, p.s * 0.2, 0, 0, TAU); ctx.fill();
    } else {
      ctx.fillStyle = p.c2;
      for (let k = 0; k < 5; k++) {
        ctx.rotate(TAU / 5);
        ctx.beginPath(); ctx.arc(p.s * 0.22, 0, p.s * 0.17, 0, TAU); ctx.fill();
      }
      ctx.fillStyle = '#ffc83d';
      ctx.beginPath(); ctx.arc(0, 0, p.s * 0.12, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }
  ctx.restore();

  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 16;
  ctx.setLineDash([46, 28]);
  ctx.strokeRect(0, 0, WORLD, WORLD);
  ctx.setLineDash([]);
}

function drawFoods(t) {
  for (const f of state.foods) {
    if (!onScreen(f.x, f.y, 40)) continue;
    const g = f.grow < 1 ? Math.max(0, easeOutBack(f.grow)) : 1;
    const bob = Math.sin(t * 3 + f.phase) * 2;
    const r = f.r * g;
    ctx.save();
    ctx.translate(f.x, f.y + bob);
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath(); ctx.ellipse(0, r * 0.8 - bob, r * 0.8, r * 0.35, 0, 0, TAU); ctx.fill();
    if (f.type === 'berry') {
      ctx.fillStyle = f.color;
      ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      ctx.beginPath(); ctx.arc(-r * 0.35, -r * 0.35, r * 0.3, 0, TAU); ctx.fill();
      ctx.fillStyle = '#2f8a45';
      ctx.beginPath(); ctx.ellipse(r * 0.2, -r * 0.95, r * 0.5, r * 0.25, -0.5, 0, TAU); ctx.fill();
    } else if (f.type === 'meat') {
      ctx.strokeStyle = '#fff4d6'; ctx.lineWidth = r * 0.4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(r * 0.3, -r * 0.3); ctx.lineTo(r * 1.0, -r * 1.0); ctx.stroke();
      ctx.fillStyle = '#fff4d6';
      ctx.beginPath(); ctx.arc(r * 1.05, -r * 1.2, r * 0.25, 0, TAU); ctx.arc(r * 1.25, -r * 0.95, r * 0.25, 0, TAU); ctx.fill();
      ctx.fillStyle = '#c8553d';
      ctx.beginPath(); ctx.arc(0, 0, r * 0.85, 0, TAU); ctx.fill();
      ctx.fillStyle = '#e8836a';
      ctx.beginPath(); ctx.arc(-r * 0.25, -r * 0.25, r * 0.4, 0, TAU); ctx.fill();
    } else {
      const gl = ctx.createRadialGradient(0, 0, r * 0.3, 0, 0, r * 2.6);
      gl.addColorStop(0, 'rgba(255,214,64,0.55)');
      gl.addColorStop(1, 'rgba(255,214,64,0)');
      ctx.fillStyle = gl;
      ctx.beginPath(); ctx.arc(0, 0, r * 2.6, 0, TAU); ctx.fill();
      ctx.fillStyle = '#ffd23f';
      ctx.beginPath(); ctx.ellipse(0, 0, r * 0.8, r, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#ff9f1c';
      ctx.beginPath(); ctx.arc(-r * 0.2, r * 0.2, r * 0.16, 0, TAU); ctx.arc(r * 0.25, -r * 0.1, r * 0.13, 0, TAU); ctx.arc(r * 0.1, r * 0.5, r * 0.1, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      ctx.beginPath(); ctx.ellipse(-r * 0.3, -r * 0.4, r * 0.12, r * 0.25, 0.4, 0, TAU); ctx.fill();
      const sp = (Math.sin(t * 4 + f.phase) + 1) / 2, ss = r * (0.2 + 0.4 * sp);
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.moveTo(r * 0.9, -r * 0.9 - ss); ctx.lineTo(r * 0.9 + ss * 0.25, -r * 0.9 - ss * 0.25); ctx.lineTo(r * 0.9 + ss, -r * 0.9);
      ctx.lineTo(r * 0.9 + ss * 0.25, -r * 0.9 + ss * 0.25); ctx.lineTo(r * 0.9, -r * 0.9 + ss); ctx.lineTo(r * 0.9 - ss * 0.25, -r * 0.9 + ss * 0.25);
      ctx.lineTo(r * 0.9 - ss, -r * 0.9); ctx.lineTo(r * 0.9 - ss * 0.25, -r * 0.9 - ss * 0.25);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
}

function drawLabels() {
  const z = state.cam.zoom;
  const leader = state.board[0];
  ctx.textAlign = 'center';
  ctx.lineJoin = 'round';
  for (const d of state.dinos) {
    if (!d.alive || !onScreen(d.x, d.y, d.r * 2)) continue;
    const ny = d.y - d.r * 1.55 - 12 / z;
    ctx.font = '800 ' + (13 / z) + 'px ' + FONT;
    ctx.lineWidth = 3.5 / z;
    ctx.strokeStyle = 'rgba(8,30,26,0.85)';
    const label = 'Lv' + d.level + ' ' + d.name;
    ctx.strokeText(label, d.x, ny);
    ctx.fillStyle = d.isPlayer ? '#ffd84a' : '#ffffff';
    ctx.fillText(label, d.x, ny);

    if (d === leader) {
      const cs = 9 / z, cy = ny - 18 / z;
      ctx.fillStyle = '#ffc83d'; ctx.strokeStyle = '#0d2b26'; ctx.lineWidth = 2 / z;
      ctx.beginPath();
      ctx.moveTo(d.x - cs, cy + cs * 0.6); ctx.lineTo(d.x - cs, cy - cs * 0.5); ctx.lineTo(d.x - cs * 0.45, cy);
      ctx.lineTo(d.x, cy - cs * 0.8); ctx.lineTo(d.x + cs * 0.45, cy); ctx.lineTo(d.x + cs, cy - cs * 0.5); ctx.lineTo(d.x + cs, cy + cs * 0.6);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    }

    if (d.hp < d.maxHp * 0.999) {
      const bw = d.r * 2.2, bh = 5 / z, by = d.y + d.r * 1.35 + 8 / z;
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(d.x - bw / 2, by, bw, bh);
      ctx.fillStyle = d.hp < d.maxHp * 0.3 ? '#ff5a5a' : '#6be26a';
      ctx.fillRect(d.x - bw / 2, by, bw * clamp(d.hp / d.maxHp, 0, 1), bh);
    }
  }
}

function drawEffects() {
  for (const p of state.particles) {
    const a = clamp(p.life / p.max, 0, 1);
    ctx.globalAlpha = a;
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(0, p.size * (0.4 + 0.6 * a)), 0, TAU); ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const r of state.rings) {
    const e = 1 - Math.pow(1 - r.t, 3);
    ctx.globalAlpha = clamp(1 - r.t, 0, 1);
    ctx.strokeStyle = r.color;
    ctx.lineWidth = r.w * (1 - r.t * 0.6);
    ctx.beginPath(); ctx.arc(r.x, r.y, Math.max(0, r.max * e), 0, TAU); ctx.stroke();
  }
  ctx.globalAlpha = 1;
  const z = state.cam.zoom;
  ctx.textAlign = 'center';
  ctx.lineJoin = 'round';
  for (const t of state.texts) {
    ctx.globalAlpha = clamp(1 - t.t * t.t, 0, 1);
    ctx.font = '800 ' + (t.size / z) + 'px ' + FONT;
    ctx.lineWidth = 3.5 / z;
    ctx.strokeStyle = 'rgba(8,30,26,0.9)';
    ctx.strokeText(t.text, t.x, t.y);
    ctx.fillStyle = t.color;
    ctx.fillText(t.text, t.x, t.y);
  }
  ctx.globalAlpha = 1;
}

function render() {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#1b1233';
  ctx.fillRect(0, 0, W, H);
  const cam = state.cam, z = cam.zoom;
  let sx = 0, sy = 0;
  if (state.shake > 0.1) { sx = rand(-1, 1) * state.shake; sy = rand(-1, 1) * state.shake; }
  ctx.save();
  ctx.translate(W / 2 + sx, H / 2 + sy);
  ctx.scale(z, z);
  ctx.translate(-cam.x, -cam.y);
  const x0 = cam.x - W / 2 / z - 80, x1 = cam.x + W / 2 / z + 80;
  const y0 = cam.y - H / 2 / z - 80, y1 = cam.y + H / 2 / z + 80;
  const t = state.time;

  drawWorld(x0, y0, x1, y1, t);
  drawFoods(t);
  const list = state.dinos.filter(d => d.alive && onScreen(d.x, d.y, d.r * 4)).sort((a, b) => a.r - b.r);
  for (const d of list) drawDino(ctx, d, t);
  drawEffects();
  drawLabels();
  ctx.restore();

  if (!dom.hud.classList.contains('hidden')) drawMinimap();
  dom.hurt.style.opacity = state.hurtFlash;
}

function drawMinimap() {
  const s = mini.width;
  const k = s / WORLD;
  mctx.setTransform(1, 0, 0, 1, 0, 0);
  mctx.clearRect(0, 0, s, s);
  mctx.fillStyle = 'rgba(10,60,44,0.88)';
  mctx.fillRect(0, 0, s, s);
  mctx.fillStyle = 'rgba(95,208,238,0.7)';
  for (const p of decor.ponds) { mctx.beginPath(); mctx.ellipse(p.x * k, p.y * k, p.rx * k, p.ry * k, p.rot, 0, TAU); mctx.fill(); }
  mctx.fillStyle = '#ffd23f';
  for (const f of state.foods) if (f.type === 'egg') mctx.fillRect(f.x * k - 2, f.y * k - 2, 4, 4);

  const p = state.player && state.player.alive ? state.player : null;
  for (const d of state.dinos) {
    if (!d.alive || d === p) continue;
    let col = '#ffd84a';
    if (p) col = d.r >= p.r * 1.12 ? '#ff5a6a' : p.r >= d.r * 1.15 ? '#7dff8a' : '#ffd84a';
    mctx.fillStyle = col;
    mctx.beginPath(); mctx.arc(d.x * k, d.y * k, Math.max(s * 0.014, d.r * k * 1.5), 0, TAU); mctx.fill();
  }
  const c = state.cam;
  mctx.strokeStyle = 'rgba(255,255,255,0.7)';
  mctx.lineWidth = Math.max(1, s / 120);
  mctx.strokeRect((c.x - W / 2 / c.zoom) * k, (c.y - H / 2 / c.zoom) * k, W / c.zoom * k, H / c.zoom * k);
  if (p) {
    mctx.save();
    mctx.translate(p.x * k, p.y * k);
    mctx.rotate(p.angle);
    const a = Math.max(s * 0.03, p.r * k * 2);
    mctx.fillStyle = '#fff'; mctx.strokeStyle = '#0d2b26'; mctx.lineWidth = Math.max(1, s / 100);
    mctx.beginPath(); mctx.moveTo(a, 0); mctx.lineTo(-a * 0.7, a * 0.7); mctx.lineTo(-a * 0.4, 0); mctx.lineTo(-a * 0.7, -a * 0.7); mctx.closePath();
    mctx.fill(); mctx.stroke();
    mctx.restore();
  }
  mctx.strokeStyle = 'rgba(255,209,102,0.8)';
  mctx.lineWidth = 2;
  mctx.strokeRect(1, 1, s - 2, s - 2);
}

/* ---------------------------------------------------------------------
   Camera
   --------------------------------------------------------------------- */
function updateCamera(dt) {
  let f = null;
  if (state.player && state.player.alive) f = state.player;
  else if (state.mode === 'menu' || state.mode === 'over') {
    if (!state.focus || !state.focus.alive) {
      state.focus = null;
      for (const d of state.dinos) if (d.alive && (!state.focus || d.r > state.focus.r)) state.focus = d;
    }
    f = state.focus;
  }
  const cam = state.cam;
  if (f) {
    const follow = state.player === f ? 6 : 1.5;
    const tx = f.x + f.vx * 0.25, ty = f.y + f.vy * 0.25;
    cam.x += (tx - cam.x) * Math.min(1, dt * follow);
    cam.y += (ty - cam.y) * Math.min(1, dt * follow);
    const base = clamp(Math.min(W, H) / 620, 0.7, 1.3);
    const tz = base * Math.pow(26 / (f.r + 6), 0.55);
    cam.zoom += (tz - cam.zoom) * Math.min(1, dt * 3);
  }
}

/* ---------------------------------------------------------------------
   Main loop and resize
   --------------------------------------------------------------------- */
function resize() {
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  canvas.style.width = W + 'px';
  canvas.style.height = H + 'px';
  const ms = Math.round((mini.clientWidth || 170) * dpr);
  if (mini.width !== ms) { mini.width = ms; mini.height = ms; }
  if (state.board.length) renderBoard();
}
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', () => setTimeout(resize, 150));

document.addEventListener('visibilitychange', () => { if (document.hidden && state.mode === 'playing') pauseGame(); });

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  if (state.mode !== 'paused') {
    simulate(dt);
    updateCamera(dt);
  }
  render();
  if (state.mode === 'menu') drawEvoStrip(state.time);
  requestAnimationFrame(frame);
}

/* ---------------------------------------------------------------------
   Boot
   --------------------------------------------------------------------- */
function init() {
  if ('ontouchstart' in window || (navigator.maxTouchPoints || 0) > 0) document.body.classList.add('touch');
  dom.muteBtn.classList.toggle('muted', muted);
  dom.nameInput.value = store.get('dinoio_name', '');
  dom.bestScore.textContent = store.get('dinoio_best', '0');

  buildSwatches();
  buildEvoStrip();
  generateDecor();
  resize();
  resetWorld();
  state.mode = 'menu';

  dom.playBtn.addEventListener('click', startGame);
  dom.restartBtn.addEventListener('click', startGame);
  dom.pauseRestartBtn.addEventListener('click', startGame);
  dom.resumeBtn.addEventListener('click', resumeGame);
  dom.pauseBtn.addEventListener('click', pauseGame);
  dom.muteBtn.addEventListener('click', toggleMute);
  dom.menuBtn.addEventListener('click', toMenu);
  dom.pauseMenuBtn.addEventListener('click', toMenu);

  requestAnimationFrame(frame);
}

init();
})();
