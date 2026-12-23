// 냥냥 서바이버 (시제품): 대장 고양이를 직접 움직이고, 공격은 자동.
// 사방에서 몰려오는 쥐 떼를 버티며 레벨업 카드로 고양이를 모으고 스킬을 키운다. 15분 버티면 승리.
import { loadArt, loadWorldArt, loadDeferredArt, getArt, getWorld, drawFaceArtCircle, ART_V } from '../src/art';
import { sound } from '../src/audio';
import { CATS, CAT_BY_ID, RARITY_COLOR, type CatDef } from '../src/data/cats';
import { ENEMIES, type EnemyDef, type EnemyKind } from '../src/data/enemies';
import type { WeaponKind } from '../src/data/weapons';
import type { Enemy } from '../src/game';
import { drawEnemy, setSpriteScale, prewarmEnemies } from '../src/render';

const canvas = document.getElementById('game') as HTMLCanvasElement;
const ctx = canvas.getContext('2d')!;
const lobby = document.getElementById('lobby') as HTMLDivElement;

// ── 조절값 (해 보면서 고치기 쉽게 한곳에) ──
const S = {
  winAt: 900,          // 15분 버티면 승리
  playerHp: 120,
  playerSpeed: 192,
  pickup: 110,          // 생선 줍는 거리
  maxTeam: 6,          // 고양이 최대 수 (대장 포함)
  maxLv: 8,            // 스킬 최대 레벨
  spawnBase: 1.2,      // 초당 등장 수 (처음)
  spawnGrow: 1 / 55,   // 1초마다 늘어나는 등장 수
  spawnMax: 10,
  maxMobs: 190,
  bossAt: [180, 360, 540, 720],
  eventFirst: 35,      // 첫 위기 이벤트
  eventGap: [28, 40] as [number, number], // 위기 이벤트 간격 (초)
  goldEvery: 70,       // 황금 쥐
};
/** 시간이 갈수록 적 체력이 오른다 */
const hpMul = (t: number) => 1 + t / 190 + Math.pow(t / 360, 2);
const atkMul = (t: number) => 1 + t / 260;

// ── 스킬 갈래: 본 게임 스킬 38종을 서바이버식 10갈래로 ──
type Arche = 'proj' | 'orbit' | 'pulse' | 'field' | 'beam' | 'chain' | 'lob' | 'boom' | 'cone' | 'summon';
const ARCHE: Record<WeaponKind, Arche> = {
  bolt: 'proj', snipe: 'proj', antiair: 'proj', split: 'proj', mark: 'proj', shred: 'proj', bite: 'proj', weaken: 'proj', fortune: 'proj', stack: 'proj', mimic: 'proj', random: 'proj',
  guard: 'orbit', barrier: 'orbit', roll: 'orbit', aura: 'orbit', haste: 'orbit',
  quake: 'pulse', sweep: 'pulse', fear: 'pulse', sleep: 'pulse', heal: 'pulse', wind: 'pulse',
  frost: 'field', burn: 'field', mine: 'field', drop: 'lob', pop: 'field',
  beam: 'beam', chain: 'chain',
  lob: 'lob', slam: 'lob', vortex: 'lob', pounce: 'lob', dash: 'lob',
  boomerang: 'boom', spray: 'cone', summon: 'summon',
};
/** 진화: 스킬 Lv.8 + 짝 능력을 가지면 다음 보물 상자에서 진화 */
const EVO: Record<Arche, { pas: string; name: string; desc: string }> = {
  proj: { pas: 'power', name: '폭풍', desc: '한 번에 2발 더, 피해 ×1.6' },
  orbit: { pas: 'area', name: '회오리', desc: '도는 개수 +2, 더 넓고 세게' },
  pulse: { pas: 'hp', name: '대지진', desc: '충격파가 훨씬 넓고 세게' },
  field: { pas: 'regen', name: '늪지대', desc: '장판이 크고 오래, 피해 ×1.6' },
  beam: { pas: 'haste', name: '극광', desc: '광선이 굵고 자주, 피해 ×1.6' },
  chain: { pas: 'speed', name: '천둥', desc: '번개가 더 많이 튀고 세게' },
  lob: { pas: 'area', name: '유성우', desc: '떨어뜨리는 개수 +2, 범위 증가' },
  boom: { pas: 'speed', name: '쌍', desc: '부메랑 2개 더, 피해 ×1.6' },
  cone: { pas: 'haste', name: '폭포', desc: '부채꼴이 넓고 촘촘하게' },
  summon: { pas: 'hp', name: '대가족', desc: '새끼 고양이 2마리 더, 피해 ×1.6' },
};
const evoReady = (p: Pal) => !p.evo && p.lv >= S.maxLv && (pas[EVO[ARCHE[p.cat.weapon.kind]].pas] ?? 0) > 0;
const skillName = (p: Pal) => (p.evo ? `${EVO[ARCHE[p.cat.weapon.kind]].name} ` : '') + p.cat.skillName;
const ARCHE_DESC: Record<Arche, string> = {
  proj: '가까운 적에게 날린다', orbit: '내 주위를 빙글빙글 돈다', pulse: '주위로 충격파를 퍼뜨린다', field: '바닥에 장판을 깐다',
  beam: '한 줄로 광선을 쏜다', chain: '적 사이를 튀는 번개', lob: '멀리 있는 적에게 폭탄을 떨어뜨린다', boom: '갔다가 돌아오는 부메랑',
  cone: '앞으로 부채꼴로 흩뿌린다', summon: '새끼 고양이가 적을 쫓아간다',
};
/** 스킬 모양 → 이펙트 그림 */
const FX_IMG: Record<string, string> = {
  paw: 'bigpaw', yarn: 'hairball', scratch: 'claw', wheel: 'wheel', bell: 'bell', groom: 'heal', feather: 'feather', butt: 'crash', claws: 'claw',
  notes: 'notes', bigpaw: 'bigpaw', laser: 'laser', churu: 'jelly', zap: 'zap', pounce: 'pounce', mousetoy: 'mouse', cushion: 'ring', water: 'splash',
  hairball: 'hairball', shadow: 'shadow', file: 'file', swatter: 'swat', howl: 'quake', whirl: 'whirl', coin: 'coin', sheep: 'sheep', jack: 'jack',
  dryer: 'gust', sand: 'sand', blanket: 'moon', chomp: 'chomp', kibble: 'kibble', pawstamp: 'stamp', bubble: 'bubble', tail: 'tail', whistle: 'notes',
  cup: 'splash', bowl: 'bowl', mane: 'mane',
};
const fxImg = (c: CatDef) => getWorld(`fx-${FX_IMG[c.weapon.fx] ?? 'spark'}`);

// ── 상태 ──
interface Mob extends Enemy { vx: number; vy: number; touch: number; flee?: boolean; boss?: boolean; champ?: boolean; rushv?: { vx: number; vy: number; life: number }; hitCd: Map<number, number> }
interface Hazard { x: number; y: number; r: number; t: number; delay: number; dmg?: number }
interface EShot { x: number; y: number; vx: number; vy: number; life: number; dmg: number; img: string; size: number; web?: boolean; rot: number }
interface Lane { x: number; y: number; a: number; w: number; t: number }
interface Pal { evo?: boolean; cat: CatDef; lv: number; cd: number; x: number; y: number; face: number; swing: number; ang: number; kills: number }
interface Shot { x: number; y: number; vx: number; vy: number; life: number; dmg: number; pierce: number; hit: Set<number>; owner: Pal; r: number; kind: 'shot' | 'boom' | 'kit' | 'shard' | 'pellet'; t: number; ox?: number; oy?: number; split?: boolean; knock: number }
interface Pool { x: number; y: number; r: number; life: number; tick: number; dmg: number; owner: Pal; slow: number; trap?: boolean; seed: number; max: number }
interface Ring { x: number; y: number; r: number; max: number; t: number; color: string; img: HTMLImageElement | null }
interface Beam { x: number; y: number; a: number; len: number; w: number; t: number; color: string }
interface Bolt { pts: { x: number; y: number }[]; t: number; color: string }
interface Drop { x: number; y: number; t: number; x2: number; y2: number; r: number; dmg: number; owner: Pal; fall?: boolean; item?: string }
interface Gem { x: number; y: number; v: number; pull: boolean; kind: 'xp' | 'heal' | 'magnet' | 'chest' | 'bomb' | 'bell' }
interface Pop { img?: HTMLImageElement | null; name: string; x: number; y: number; t: number; life: number; size: number; grow: number; follow?: boolean; rise?: number }
interface Spark { x: number; y: number; vx: number; vy: number; t: number; life: number; color: string; size: number }
interface Float { x: number; y: number; text: string; t: number; color: string; size: number }
interface Card { kind: 'new' | 'up' | 'passive' | 'heal'; id: string; title: string; desc: string; tag: string; color: string }

const PASSIVES: Record<string, { name: string; desc: string; icon: string; max: number }> = {
  speed: { name: '날렵한 발', desc: '이동 속도 +10%', icon: '👟', max: 5 },
  hp: { name: '튼튼한 몸', desc: '최대 체력 +25 · 바로 회복', icon: '❤️', max: 5 },
  magnet: { name: '참치 냄새', desc: '생선 줍는 범위 +35%', icon: '🧲', max: 5 },
  power: { name: '발톱 갈기', desc: '모든 피해 +12%', icon: '🗡️', max: 5 },
  haste: { name: '꾹꾹이', desc: '모든 스킬 간격 -7%', icon: '⏱️', max: 5 },
  area: { name: '큰 발바닥', desc: '모든 범위 +12%', icon: '🐾', max: 5 },
  regen: { name: '그루밍', desc: '초당 체력 +0.6 회복', icon: '✨', max: 5 },
};

let leader = 'cheese';
let state: 'lobby' | 'play' | 'pick' | 'pause' | 'over' | 'chest' = 'lobby';
let t = 0, kills = 0, level = 1, xp = 0, uid = 1;
let px = 0, py = 0, hp = 100, hpMax = 100, face = 1, hurtT = 0, walkT = 0, moving = false;
let team: Pal[] = [];
let mobs: Mob[] = [], shots: Shot[] = [], pools: Pool[] = [], rings: Ring[] = [], beams: Beam[] = [], bolts: Bolt[] = [], drops: Drop[] = [];
let gems: Gem[] = [], sparks: Spark[] = [], floats: Float[] = [], pops: Pop[] = [];
let shieldT = 0;
let pas: Record<string, number> = {};
let cards: Card[] = [], pendingLv = 0, cardsAt = 0;
let rerolls = 0, banishes = 0, banMode = false, revives = 0, runCoins = 0;
const banned = new Set<string>();
/** 보물 상자 룰렛 */
let chest: { t: number; items: { icon: string; face?: string; text: string; color: string }[]; evo?: Pal; coins: number } | null = null;
const dmgLog: Record<string, number> = {}; let dmgSrc = 'melee';
let eshots: EShot[] = [], webT = 0, shake = 0;
let hazards: Hazard[] = [], lanes: Lane[] = [], rushT = 0, lastEvent = '';
let spawnAcc = 0, nextRing = S.eventFirst, nextGold = S.goldEvery, bossIdx = 0, banner = { text: '', t: 0 };
let result: 'win' | 'lose' | null = null;

// ── 영구 강화 (판이 끝나면 생선 코인) ──
const META_UP: Record<string, { name: string; icon: string; desc: string; max: number; cost: number }> = {
  hp: { name: '튼튼한 뼈', icon: '❤️', desc: '최대 체력 +12', max: 5, cost: 40 },
  power: { name: '날카로운 발톱', icon: '🗡️', desc: '모든 피해 +6%', max: 5, cost: 60 },
  speed: { name: '가벼운 발', icon: '👟', desc: '이동 속도 +4%', max: 5, cost: 40 },
  magnet: { name: '좋은 코', icon: '🧲', desc: '줍는 범위 +12%', max: 5, cost: 30 },
  xp: { name: '똑똑한 머리', icon: '📚', desc: '경험치 +8%', max: 5, cost: 50 },
  luck: { name: '행운의 방울', icon: '🔄', desc: '새로 뽑기 +1 · 빼기 +1', max: 3, cost: 70 },
  revive: { name: '아홉 목숨', icon: '💖', desc: '쓰러지면 한 번 다시 일어나요', max: 1, cost: 250 },
};
type Meta = { coins: number; up: Record<string, number> };
function loadMeta(): Meta { try { const m = JSON.parse(localStorage.getItem('nyang-surv-meta') ?? '') as Meta; if (m && typeof m.coins === 'number') return { coins: m.coins, up: m.up ?? {} }; } catch { /* 처음 */ } return { coins: 0, up: {} }; }
const meta = loadMeta();
const saveMeta = () => { try { localStorage.setItem('nyang-surv-meta', JSON.stringify(meta)); } catch { /* 저장 불가 */ } };
const mu = (k: string) => meta.up[k] ?? 0;

const P = {
  speed: () => S.playerSpeed * (1 + 0.1 * (pas.speed ?? 0) + 0.04 * mu('speed')) * (webT > 0 ? 0.5 : 1),
  magnet: () => S.pickup * (1 + 0.35 * (pas.magnet ?? 0) + 0.12 * mu('magnet')),
  dmg: () => 1 + 0.12 * (pas.power ?? 0) + 0.06 * mu('power'),
  cd: () => Math.pow(0.93, pas.haste ?? 0),
  area: () => 1 + 0.12 * (pas.area ?? 0),
  regen: () => 0.6 * (pas.regen ?? 0),
};
const xpNeed = (lv: number) => Math.round(2 + lv * 2.4 + Math.pow(lv, 1.8));

// ── 서바이버 전용 그림 (public/art/world/surv, front-b) ──
const SIMG = new Map<string, HTMLImageElement>();
function sImg(path: string): HTMLImageElement | null {
  let im = SIMG.get(path);
  if (!im) { im = new Image(); im.decoding = 'async'; im.src = `art/world/${path}.webp?v=${ART_V}`; SIMG.set(path, im); }
  return im.complete && im.naturalWidth ? im : null;
}
const SURV = ['gem1', 'gem2', 'gem3', 'gem4', 'churu', 'magnet', 'chest', 'chest-open', 'bomb', 'bell', 'crown', 'floor-wood',
  'fx-levelup', 'fx-heal', 'fx-hit', 'fx-crit', 'fx-magnet', 'fx-shock', 'fx-poof', 'fx-reward'];
for (const n of SURV) sImg(`surv/${n}`);
const surv = (n: string) => sImg(`surv/${n}`);
function pop(name: string, x: number, y: number, size: number, life = 0.45, grow = 0.3, follow = false, rise = 0): void {
  if (pops.length > 60) pops.shift();
  pops.push({ name, x, y, t: 0, life, size, grow, follow, rise });
}

// ── 화면 ──
let dpr = 1, scale = 1, VW = 540, VH = 960;
function resize(): void {
  const w = window.innerWidth, h = window.innerHeight;
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
  canvas.style.width = `${w}px`; canvas.style.height = `${h}px`;
  scale = Math.min(w, h) / 560;
  VW = w / scale; VH = h / scale;
  setSpriteScale(dpr * scale);
}
window.addEventListener('resize', resize);

// ── 입력: 키보드 + 아무 데나 끌어서 움직이는 조이스틱 ──
const keys = new Set<string>();
const AUTO = new URLSearchParams(location.search).has('auto');
window.addEventListener('keydown', (e) => {
  keys.add(e.key.toLowerCase());
  if (state === 'pick' && ['1', '2', '3'].includes(e.key)) pickCard(+e.key - 1);
  if (state === 'pick' && e.key.toLowerCase() === 'r') reroll();
  if (state === 'pick' && e.key.toLowerCase() === 'x' && banishes > 0) banMode = !banMode;
  if (state === 'chest' && (e.key === ' ' || e.key === 'Enter')) closeChest();
  if ((e.key === 'Escape' || e.key.toLowerCase() === 'p') && (state === 'play' || state === 'pause')) state = state === 'play' ? 'pause' : 'play';
});
window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
for (const ev of ['pointerdown', 'keydown', 'touchend'] as const) document.addEventListener(ev, () => sound.unlock(), { capture: true });
let stick: { id: number; bx: number; by: number; x: number; y: number } | null = null;
const toView = (e: PointerEvent) => ({ x: e.clientX / scale, y: e.clientY / scale });
canvas.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  const p = toView(e);
  if (state === 'pick') {
    const b = cardButtons();
    if (inRect(b.reroll, p.x, p.y)) { reroll(); return; }
    if (inRect(b.ban, p.x, p.y)) { if (banishes > 0) { banMode = !banMode; sound.play('click'); } return; }
    const i = cardAt(p.x, p.y); if (i >= 0) pickCard(i); return;
  }
  if (state === 'chest') { closeChest(); return; }
  if (state === 'pause') { state = 'play'; return; }
  if (state !== 'play') return;
  if (p.x > VW - 56 && p.y < 56) { state = 'pause'; return; }
  stick = { id: e.pointerId, bx: p.x, by: p.y, x: p.x, y: p.y };
});
canvas.addEventListener('pointermove', (e) => { if (stick && stick.id === e.pointerId) { const p = toView(e); stick.x = p.x; stick.y = p.y; } });
const endStick = (e: PointerEvent) => { if (stick && stick.id === e.pointerId) stick = null; };
canvas.addEventListener('pointerup', endStick);
canvas.addEventListener('pointercancel', endStick);
document.addEventListener('visibilitychange', () => { if (document.hidden && state === 'play') state = 'pause'; });

function moveDir(): { x: number; y: number } {
  let x = 0, y = 0;
  if (keys.has('a') || keys.has('arrowleft')) x -= 1;
  if (keys.has('d') || keys.has('arrowright')) x += 1;
  if (keys.has('w') || keys.has('arrowup')) y -= 1;
  if (keys.has('s') || keys.has('arrowdown')) y += 1;
  if (x || y) { const l = Math.hypot(x, y); return { x: x / l, y: y / l }; }
  if (AUTO) {
    // 시험용 자동 조종: 가까운 적을 피하고 보석 쪽으로
    let ax = 0, ay = 0;
    for (const m of mobs) { if (m.dead || m.flee) continue; const dx = px - m.x, dy = py - m.y, d2 = dx * dx + dy * dy; if (d2 < 220 * 220) { ax += (dx / d2) * 900 * (m.boss ? 4 : 1); ay += (dy / d2) * 900 * (m.boss ? 4 : 1); } }
    for (const e of eshots) { const dx = px - e.x, dy = py - e.y, d = Math.hypot(dx, dy) || 1; if (d < 90) { ax += (dx / d) * 4; ay += (dy / d) * 4; } }
    for (const h of hazards) { const dx = px - h.x, dy = py - h.y, d = Math.hypot(dx, dy) || 1; if (d < h.r + 30) { ax += (dx / d) * 8; ay += (dy / d) * 8; } }
    let g: Gem | null = null, gd = 1e9;
    for (const o of gems) { const d = Math.hypot(o.x - px, o.y - py); if (d < gd) { gd = d; g = o; } }
    if (g) { ax += ((g.x - px) / gd) * 1.2; ay += ((g.y - py) / gd) * 1.2; }
    const l = Math.hypot(ax, ay);
    return l > 0.05 ? { x: ax / l, y: ay / l } : { x: 0, y: 0 };
  }
  if (stick) {
    const dx = stick.x - stick.bx, dy = stick.y - stick.by, d = Math.hypot(dx, dy);
    if (d > 6) { const k = Math.min(1, d / 50) / d; return { x: dx * k, y: dy * k }; }
  }
  return { x: 0, y: 0 };
}

// ── 시작 ──
function newPal(c: CatDef): Pal { sImg(`front-b/${c.id}`); return { cat: c, lv: 1, cd: 0.5 + Math.random() * 0.5, x: px, y: py + 30, face: 1, swing: 0, ang: Math.random() * 6, kills: 0 }; }
function start(id: string): void {
  leader = id;
  t = 0; kills = 0; level = 1; xp = 0; px = 0; py = 0; face = 1; hurtT = 0;
  pas = {};
  hpMax = S.playerHp + Math.round(CAT_BY_ID[id].hp / 20) + 12 * mu('hp'); hp = hpMax;
  rerolls = 2 + mu('luck'); banishes = 1 + mu('luck'); banMode = false; banned.clear(); revives = mu('revive'); runCoins = 0; chest = null;
  team = [newPal(CAT_BY_ID[id])];
  mobs = []; shots = []; pools = []; rings = []; beams = []; bolts = []; drops = []; gems = []; sparks = []; floats = []; pops = []; shieldT = 0;
  cards = []; pendingLv = 0; spawnAcc = 0; nextRing = S.eventFirst; hazards = []; lanes = []; rushT = 0; lastEvent = ''; eshots = []; webT = 0; shake = 0; nextGold = S.goldEvery; bossIdx = 0; result = null;
  banner = { text: `🐾 ${CAT_BY_ID[id].name} 출동! 15분을 버텨요`, t: 3 };
  const dbg = new URLSearchParams(location.search).get('t');
  if (dbg) t = +dbg;
  lobby.hidden = true; canvas.hidden = false;
  resize();
  prewarmEnemies(ctx, Object.values(ENEMIES));
  state = 'play';
  sound.music('battle');
}

// ── 적 ──
const TIERS: [number, EnemyKind[]][] = [
  [0, ['ant', 'fly', 'flea', 'mouse', 'mosquito']],
  [60, ['roach', 'wasp', 'centipede', 'grasshopper', 'moth', 'frog', 'slingrat']],
  [150, ['ladybug', 'squirrel', 'hamster', 'bat', 'gecko', 'ninjarat', 'earwig', 'balloonrat']],
  [300, ['spider', 'mole', 'pigeon', 'pillbug', 'scorpion', 'hedgehog', 'slug', 'shieldmouse', 'firefly']],
  [450, ['beetle', 'rhinobeetle', 'antcart', 'snail', 'cannonrat', 'bombmole', 'webmage', 'slingrat']],
];
function pool(): EnemyKind[] {
  const out: EnemyKind[] = [];
  TIERS.forEach(([at, ks], i) => {
    if (t < at) return;
    // 오래된 단계는 점점 빠진다
    const next = TIERS[i + 2]?.[0];
    if (next !== undefined && t > next + 60) return;
    out.push(...ks);
  });
  return out;
}
const BOSSES: EnemyKind[] = (Object.values(ENEMIES) as EnemyDef[]).filter((d) => d.boss && d.hp > 1000).sort((a, b) => a.hp - b.hp).map((d) => d.id);

function spawnMob(kind: EnemyKind, x: number, y: number, mul = 1): Mob {
  const def = ENEMIES[kind];
  const h = def.hp * hpMul(t) * mul;
  const m: Mob = {
    uid: uid++, def, x, y, baseX: x, hp: h, maxHp: h, atk: def.atk * atkMul(t), atkTimer: 0, attacking: false,
    slowT: 0, slowAmt: 0, stunT: 0, hitFlash: 0, animT: Math.random() * 10, dead: false, deathT: 0,
    vx: 0, vy: 0, touch: 0, hitCd: new Map(),
  };
  mobs.push(m);
  return m;
}
function edgePoint(extra = 40): { x: number; y: number } {
  const a = Math.random() * Math.PI * 2;
  const r = Math.hypot(VW, VH) / 2 + extra;
  return { x: px + Math.cos(a) * r, y: py + Math.sin(a) * r };
}

function spawner(dt: number): void {
  const alive = mobs.length;
  rushT = Math.max(0, rushT - dt);
  spawnAcc += Math.min(S.spawnMax, S.spawnBase + t * S.spawnGrow) * (rushT > 0 ? 2.6 : 1) * dt;
  const kinds = pool();
  while (spawnAcc >= 1) {
    spawnAcc -= 1;
    if (alive >= S.maxMobs) continue;
    const p = edgePoint();
    let kk = kinds[Math.floor(Math.random() * kinds.length)];
    // 원거리 적은 한 번에 너무 많지 않게
    if (isRanged(ENEMIES[kk]) && mobs.filter((m) => !m.dead && isRanged(m.def)).length >= 3 + Math.floor(t / 200)) kk = kinds.find((x) => !isRanged(ENEMIES[x])) ?? kk;
    spawnMob(kk, p.x, p.y);
  }
  // 위기 이벤트: 30~40초마다 하나씩 (같은 게 연달아 나오지 않게)
  if (t >= nextRing && !mobs.some((m) => m.boss && !m.dead && t - S.bossAt[bossIdx - 1] < 8)) {
    nextRing = t + S.eventGap[0] + Math.random() * (S.eventGap[1] - S.eventGap[0]);
    const list = ['ring', 'hazard', 'charge', 'elite', 'rush'].filter((e) => e !== lastEvent && !(e === 'elite' && t < 60));
    const ev = new URLSearchParams(location.search).get('ev') ?? list[Math.floor(Math.random() * list.length)];
    lastEvent = ev;
    crisis(ev, kinds);
  }
  // 황금 쥐: 도망 다니는 보물
  if (t >= nextGold) {
    nextGold += S.goldEvery;
    const p = edgePoint(-60);
    const g = spawnMob('goldmouse', p.x, p.y, 1.2);
    g.flee = true;
    banner = { text: '🌟 황금 쥐 등장! 잡으면 보물 상자', t: 2.2 };
    sound.play('discover');
  }
  // 보스
  if (bossIdx < S.bossAt.length && t >= S.bossAt[bossIdx]) {
    const k = BOSSES[Math.min(BOSSES.length - 1, bossIdx)];
    const p = edgePoint();
    const b = spawnMob(k, p.x, p.y, 0.28 * (1 + bossIdx * 0.6) / hpMul(t) * hpMul(S.bossAt[bossIdx]));
    b.boss = true;
    bossIdx++;
    banner = { text: `👑 보스 ${b.def.name} 등장!`, t: 2.8 };
    sound.play('boss');
  }
}

const RANGED_SHOT: Record<string, { img: string; sp: number; size: number; mul: number }> = {
  pebble: { img: 'pebble', sp: 270, size: 18, mul: 1.6 }, acorn: { img: 'fx-acorn', sp: 240, size: 22, mul: 1.4 },
  poison: { img: 'fx-poison', sp: 250, size: 22, mul: 1.5 }, cork: { img: 'fx-cork', sp: 200, size: 30, mul: 0.9 },
  webcat: { img: 'web', sp: 190, size: 34, mul: 0.6 },
};
const isRanged = (d: EnemyDef) => !d.boss && !!d.shot && (d.shot === 'bomb' || !!RANGED_SHOT[d.shot]);
function enemyFire(m: Mob): void {
  const shot = m.def.shot!;
  if (shot === 'bomb') {
    // 폭탄: 내 발밑에 빨간 원 → 잠시 뒤 펑
    hazards.push({ x: px + (Math.random() - 0.5) * 50, y: py + (Math.random() - 0.5) * 50, r: 58, t: 0, delay: 1.1, dmg: Math.max(6, m.atk * 1.2) });
    return;
  }
  const k = RANGED_SHOT[shot];
  const dx = px - m.x, dy = py - m.y, d = Math.hypot(dx, dy) || 1;
  eshots.push({ x: m.x, y: m.y - m.def.size * 0.5, vx: (dx / d) * k.sp, vy: (dy / d) * k.sp, life: 3, dmg: Math.max(3, m.atk * k.mul * 0.5), img: k.img, size: k.size, web: shot === 'webcat', rot: 0 });
  sound.play('hit');
}

function crisis(ev: string, kinds: EnemyKind[]): void {
  const k = kinds[Math.floor(Math.random() * kinds.length)];
  if (ev === 'ring') {
    // 포위: 쥐 떼가 빙 둘러싼다
    const n = 26 + Math.floor(t / 60) * 3;
    const r = Math.hypot(VW, VH) / 2 + 10;
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; spawnMob(k, px + Math.cos(a) * r, py + Math.sin(a) * r, 0.8); }
    banner = { text: '⚠️ 포위당했어요! 빈틈을 찾아 빠져나가요', t: 2.4 };
    sound.play('bell');
  } else if (ev === 'hazard') {
    // 천장에서 물건이 쏟아진다: 빨간 원 밖으로 피해야 한다
    const n = 6 + Math.floor(t / 90);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, d = i === 0 ? 0 : 60 + Math.random() * 240;
      hazards.push({ x: px + Math.cos(a) * d, y: py + Math.sin(a) * d, r: 70 + Math.random() * 30, t: 0, delay: 1.3 + i * 0.22 });
    }
    banner = { text: '🚨 천장에서 물건이 떨어져요! 빨간 원을 피해요', t: 2.4 };
    sound.play('boss');
  } else if (ev === 'charge') {
    // 돌격대: 빠른 쥐 떼가 한 줄로 화면을 가로지른다
    const a = Math.random() * Math.PI * 2, R = Math.hypot(VW, VH) / 2 + 160;
    const dx = Math.cos(a), dy = Math.sin(a), qx = -dy, qy = dx;
    const fast = (['roach', 'mouse', 'ninjarat', 'squirrel'] as EnemyKind[]).filter((x) => ENEMIES[x]);
    const kk = fast[Math.min(fast.length - 1, Math.floor(t / 150))];
    const n = 14 + Math.floor(t / 45);
    const sx = px - dx * R, sy = py - dy * R;
    for (let i = 0; i < n; i++) {
      const off = (i - n / 2) * 22 + (Math.random() - 0.5) * 10, back = Math.random() * 60;
      const m = spawnMob(kk, sx + qx * off - dx * back, sy + qy * off - dy * back, 0.7);
      m.rushv = { vx: dx * 330, vy: dy * 330, life: (2 * R) / 330 + 0.5 };
    }
    lanes.push({ x: px, y: py, a, w: n * 22, t: 0 });
    banner = { text: '💨 쥐 돌격대! 옆으로 비켜요', t: 2.2 };
    sound.play('boss');
  } else if (ev === 'elite') {
    // 정예 몬스터: 크고 단단하다, 잡으면 보물 상자
    const p = edgePoint();
    const m = spawnMob(k, p.x, p.y, 14 + t / 40);
    m.champ = true; m.atk *= 1.8;
    banner = { text: `💀 정예 ${m.def.name} 등장! 잡으면 보물 상자`, t: 2.4 };
    sound.play('boss');
  } else {
    // 쥐 떼 러시: 12초 동안 몰려온다
    rushT = 12;
    banner = { text: '🔥 쥐 떼 러시! 12초 동안 몰려와요', t: 2.4 };
    sound.play('bell');
  }
}

function hurtMob(m: Mob, dmg: number, by: Pal | null, knock = 0, fromX = px, fromY = py): void {
  if (m.dead) return;
  const d = dmg * P.dmg() * (1 - (m.def.armor ?? 0) * 0.5);
  m.hp -= d;
  m.hitFlash = 0.1;
  if (d > 120) pop('fx-crit', m.x, m.y - m.def.size * 0.5, 46, 0.3, 0.4);
  else if (Math.random() < 0.12) pop('fx-hit', m.x, m.y - m.def.size * 0.5, 26, 0.22, 0.3);
  if (knock && !m.boss) { const a = Math.atan2(m.y - fromY, m.x - fromX); m.x += Math.cos(a) * knock; m.y += Math.sin(a) * knock; }
  if (floats.length < 50 && (d > 40 || Math.random() < 0.35)) floats.push({ x: m.x + (Math.random() - 0.5) * 10, y: m.y - m.def.size, text: `${Math.round(d)}`, t: 0, color: d > 120 ? '#ffd84d' : '#fff', size: d > 120 ? 16 : 12 });
  sound.play('hit');
  if (m.hp <= 0) {
    m.dead = true; m.deathT = 0;
    kills++;
    if (by) by.kills++;
    sound.play('kill');
    if (m.boss) { pop('fx-reward', m.x, m.y, 220, 1, 0.5); pop('fx-shock', m.x, m.y, 260, 0.6, 0.8); }
    else if (Math.random() < 0.35) pop('fx-poof', m.x, m.y - m.def.size * 0.4, Math.max(30, m.def.size * 1.6), 0.4, 0.4, false, 30);
    for (let i = 0; i < 5; i++) sparks.push({ x: m.x, y: m.y, vx: (Math.random() - 0.5) * 220, vy: (Math.random() - 0.5) * 220, t: 0, life: 0.4, color: m.def.color, size: 3 + Math.random() * 3 });
    if (m.boss || m.flee || m.champ) gems.push({ x: m.x, y: m.y, v: 0, pull: false, kind: 'chest' });
    if (m.champ) for (let i = 0; i < 6; i++) gems.push({ x: m.x + (Math.random() - 0.5) * 60, y: m.y + (Math.random() - 0.5) * 60, v: 6, pull: false, kind: 'xp' });
    if (m.boss) for (let i = 0; i < 14; i++) gems.push({ x: m.x + (Math.random() - 0.5) * 80, y: m.y + (Math.random() - 0.5) * 80, v: 6, pull: false, kind: 'xp' });
    else {
      gems.push({ x: m.x, y: m.y, v: Math.max(1, m.def.xp), pull: false, kind: 'xp' });
      const r = Math.random();
      if (r < 0.006) gems.push({ x: m.x + 10, y: m.y, v: 0, pull: false, kind: 'heal' });
      else if (r < 0.009) gems.push({ x: m.x + 10, y: m.y, v: 0, pull: false, kind: 'magnet' });
      else if (r < 0.0115) gems.push({ x: m.x + 10, y: m.y, v: 0, pull: false, kind: 'bomb' });
      else if (r < 0.0135) gems.push({ x: m.x + 10, y: m.y, v: 0, pull: false, kind: 'bell' });
    }
  }
}

// 가까이 붙은 적끼리 밀어내기 (격자 칸으로 빠르게)
const CELL = 48;
function separate(): void {
  const grid = new Map<number, Mob[]>();
  for (const m of mobs) {
    if (m.dead) continue;
    const k = Math.floor(m.x / CELL) * 73856 + Math.floor(m.y / CELL);
    const a = grid.get(k); if (a) a.push(m); else grid.set(k, [m]);
  }
  for (const m of mobs) {
    if (m.dead) continue;
    const cx = Math.floor(m.x / CELL), cy = Math.floor(m.y / CELL);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const a = grid.get((cx + i) * 73856 + cy + j);
      if (!a) continue;
      for (const o of a) {
        if (o === m) continue;
        const dx = m.x - o.x, dy = m.y - o.y, d = Math.hypot(dx, dy) || 0.01;
        const min = (m.def.size + o.def.size) * 0.8;
        if (d < min) { const push = ((min - d) / d) * 0.25; m.x += dx * push; m.y += dy * push; }
      }
    }
  }
}

function updateMobs(dt: number): void {
  for (const m of mobs) {
    m.animT += dt;
    m.hitFlash = Math.max(0, m.hitFlash - dt);
    if (m.dead) { m.deathT += dt; continue; }
    for (const [k, v] of m.hitCd) { if (v <= dt) m.hitCd.delete(k); else m.hitCd.set(k, v - dt); }
    if (m.stunT > 0) { m.stunT -= dt; continue; }
    m.slowT = Math.max(0, m.slowT - dt);
    const slow = m.slowT > 0 ? 1 - m.slowAmt : 1;
    const dx = px - m.x, dy = py - m.y, d = Math.hypot(dx, dy) || 1;
    const sp = Math.min(135, Math.max(42, m.def.speed * 1.3)) * (1 + Math.min(0.25, t / 2000)) * slow * (m.boss ? 1.25 : 1) * (m.champ ? 0.85 : 1);
    if (m.rushv) {
      m.x += m.rushv.vx * dt; m.y += m.rushv.vy * dt; m.vx = m.rushv.vx;
      m.rushv.life -= dt;
      if (Math.hypot(px - m.x, py - m.y) < m.def.size * 0.8 + 20) { m.touch -= dt; if (m.touch <= 0) { m.touch = 0.5; dmgSrc = 'charge'; hurtPlayer(Math.max(4, m.atk * 0.9)); dmgSrc = 'melee'; } }
      if (m.rushv.life <= 0) { m.rushv = undefined; if (Math.hypot(px - m.x, py - m.y) > Math.hypot(VW, VH) * 0.6) { m.dead = true; m.deathT = 0.45; } }
      continue;
    }
    if (m.flee) {
      // 황금 쥐: 가까이 오면 도망, 40초 지나면 사라짐
      const away = d < 260 ? -1 : 0.25;
      m.x += (dx / d) * sp * 1.1 * away * dt; m.y += (dy / d) * sp * 1.1 * away * dt;
      m.vx = dx * away;
      if (m.animT > 40) { m.dead = true; m.deathT = 0.45; }
      continue;
    }
    m.vx = dx;
    if (isRanged(m.def) && !m.champ) {
      const keep = Math.min(m.def.range ?? 260, 300) * 0.8;
      if (d > keep) { m.x += (dx / d) * sp * dt; m.y += (dy / d) * sp * dt; }
      else if (d < keep * 0.6) { m.x -= (dx / d) * sp * 0.6 * dt; m.y -= (dy / d) * sp * 0.6 * dt; }
      m.atkTimer -= dt;
      m.attacking = m.atkTimer < 0.45 && d < keep * 1.3;
      if (m.atkTimer <= 0) { m.atkTimer = Math.max(2.2, m.def.atkInterval) * (0.85 + Math.random() * 0.3); if (d < keep * 1.3) enemyFire(m); }
      continue;
    }
    const reach = m.def.size * 0.8 + 18;
    m.attacking = d < reach + 4;
    if (!m.attacking) { m.x += (dx / d) * sp * dt; m.y += (dy / d) * sp * dt; }
    else {
      m.touch -= dt;
      if (m.touch <= 0) {
        m.touch = Math.max(0.6, m.def.atkInterval * 0.7);
        hurtPlayer(Math.max(2, m.atk * 0.5));
      }
    }
  }
  // 멀리 떨어진 적은 앞쪽으로 다시 데려온다 (뒤에서 영영 못 따라오는 걸 막음)
  const far = Math.hypot(VW, VH) * 0.9;
  for (const m of mobs) {
    if (m.dead || m.flee || m.boss || m.rushv) continue;
    if (Math.hypot(m.x - px, m.y - py) > far) { const p = edgePoint(); m.x = p.x; m.y = p.y; }
  }
  mobs = mobs.filter((m) => !m.dead || m.deathT < 0.45);
}

function hurtPlayer(d: number): void {
  if (shieldT > 0) return;
  dmgLog[dmgSrc] = (dmgLog[dmgSrc] ?? 0) + d;
  hp -= d;
  shake = Math.max(shake, Math.min(7, 2 + d / 6));
  hurtT = 0.25;
  sound.play('hurt');
  if (hp <= 0) {
    if (revives > 0) {
      revives--; hp = hpMax * 0.5; shieldT = 3;
      fishBomb();
      banner = { text: '💖 아홉 목숨! 다시 일어났어요', t: 2.4 };
      pop('fx-heal', 0, -30, 140, 1.2, 0.3, true);
      return;
    }
    hp = 0; finish('lose');
  }
}

// ── 고양이 스킬 ──
const stat = (p: Pal) => {
  const b = p.cat.weapon.base;
  const lvM = 1 + 0.38 * (p.lv - 1);
  const e = p.evo ? 1 : 0;
  return {
    dmg: p.cat.atk * Math.max(0.6, Math.min(3, b.dmg || 1)) * lvM * (1 + 0.6 * e),
    every: Math.min(2.2, Math.max(0.4, b.interval || 1)) * 0.86 * Math.pow(0.94, p.lv - 1) * P.cd() * (1 - 0.2 * e),
    n: (b.count ?? 1) + Math.floor(p.lv / 4) + 2 * e,
    area: P.area() * (1 + 0.06 * (p.lv - 1)) * (1 + 0.3 * e),
  };
};
function nearest(x: number, y: number, range: number, skip?: Set<number>): Mob | null {
  let best: Mob | null = null, bd = range;
  for (const m of mobs) {
    if (m.dead || skip?.has(m.uid)) continue;
    const d = Math.hypot(m.x - x, m.y - y);
    if (d < bd) { bd = d; best = m; }
  }
  return best;
}
function inRange(x: number, y: number, r: number): Mob[] { return mobs.filter((m) => !m.dead && Math.hypot(m.x - x, m.y - y) < r + m.def.size * 0.6); }

function fire(p: Pal): boolean {
  const s = stat(p);
  const a = ARCHE[p.cat.weapon.kind];
  const col = p.cat.weapon.color;
  const kind = p.cat.weapon.kind;
  switch (a) {
    case 'proj': {
      const skip = new Set<number>();
      let fired = false;
      for (let i = 0; i < s.n; i++) {
        let tg: Mob | null;
        if (kind === 'snipe') { tg = null; for (const m of inRange(p.x, p.y, 560)) if (!tg || m.hp > tg.hp) tg = m; }
        else tg = nearest(p.x, p.y, 470, skip);
        if (!tg) break;
        skip.add(tg.uid);
        const ang = Math.atan2(tg.y - p.y, tg.x - p.x);
        const spd = kind === 'snipe' ? 900 : 500;
        shots.push({ x: p.x, y: p.y - 14, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, life: 1.1, dmg: s.dmg * (kind === 'snipe' ? 2.4 : 1), pierce: (p.cat.weapon.base.pierce ?? 0) + (p.lv >= 6 ? 1 : 0), hit: new Set(), owner: p, r: 14 * s.area, kind: 'shot', t: 0, split: kind === 'split', knock: 6 });
        fired = true;
      }
      return fired;
    }
    case 'orbit': return false; // 계속 돈다 (updatePals)
    case 'pulse': {
      if (!nearest(p.x, p.y, 150 * s.area)) return false;
      const r = 120 * s.area;
      rings.push({ x: p.x, y: p.y, r: 0, max: r, t: 0, color: col, img: fxImg(p.cat) });
      for (const m of inRange(p.x, p.y, r)) {
        hurtMob(m, s.dmg * 1.1, p, kind === 'wind' ? 60 : 26, p.x, p.y);
        if (kind === 'sleep' || kind === 'fear' || kind === 'quake') m.stunT = Math.max(m.stunT, 0.8);
      }
      if (kind === 'heal') { hp = Math.min(hpMax, hp + 3 + p.lv); floats.push({ x: px, y: py - 50, text: `+${3 + p.lv}`, t: 0, color: '#7dff9a', size: 14 }); }
      sound.play(kind === 'heal' ? 'heal' : 'thud');
      return true;
    }
    case 'field': {
      if (kind === 'mine') {
        // 덫: 털뭉치 덫을 바닥에 깔아 두고, 적이 밟으면 탁! 터진다
        for (let i = 0; i < s.n + 1; i++) {
          const a = Math.random() * Math.PI * 2, d = 50 + Math.random() * 150;
          pools.push({ x: p.x + Math.cos(a) * d, y: p.y + Math.sin(a) * d, r: 62 * s.area, life: 9, tick: 0, dmg: s.dmg * 2.4, owner: p, slow: 0.5, trap: true, seed: Math.random() * 100, max: 9 });
        }
        sound.play('click');
        return true;
      }
      const tg = kind === 'burn' ? { x: p.x, y: p.y } : nearest(p.x, p.y, 340) ?? { x: p.x, y: p.y };
      for (let i = 0; i < Math.max(1, s.n); i++) {
        const jx = i ? (Math.random() - 0.5) * 140 : 0, jy = i ? (Math.random() - 0.5) * 140 : 0;
        pools.push({ x: tg.x + jx, y: tg.y + jy, r: 56 * s.area, life: 3, tick: 0, dmg: s.dmg * 0.45, owner: p, slow: kind === 'frost' ? 0.6 : 0.3, seed: Math.random() * 100, max: 3 });
      }
      sound.play('splash');
      return true;
    }
    case 'beam': {
      const tg = nearest(p.x, p.y, 480);
      if (!tg) return false;
      const ang = Math.atan2(tg.y - p.y, tg.x - p.x), len = 440, w = 24 * s.area;
      beams.push({ x: p.x, y: p.y - 12, a: ang, len, w, t: 0, color: col });
      const cx = Math.cos(ang), cy = Math.sin(ang);
      for (const m of mobs) {
        if (m.dead) continue;
        const rx = m.x - p.x, ry = m.y - p.y, along = rx * cx + ry * cy, side = Math.abs(-rx * cy + ry * cx);
        if (along > 0 && along < len && side < w / 2 + m.def.size * 0.6) hurtMob(m, s.dmg * 1.3, p, 4, p.x, p.y);
      }
      sound.play('laser');
      return true;
    }
    case 'chain': {
      let cur = nearest(p.x, p.y, 380);
      if (!cur) return false;
      const hit = new Set<number>(), pts = [{ x: p.x, y: p.y - 14 }];
      for (let j = 0; j < 3 + Math.floor(p.lv / 2) && cur; j++) {
        hit.add(cur.uid); pts.push({ x: cur.x, y: cur.y });
        hurtMob(cur, s.dmg * (1 - j * 0.08), p);
        cur = nearest(cur.x, cur.y, 170 * s.area, hit);
      }
      bolts.push({ pts, t: 0, color: col });
      sound.play('zap');
      return true;
    }
    case 'lob': {
      const cand = inRange(p.x, p.y, 400);
      if (!cand.length) return false;
      for (let i = 0; i < s.n; i++) {
        const tg = cand[Math.floor(Math.random() * cand.length)];
        const fall = kind === 'drop';
        const ox = fall ? (Math.random() - 0.5) * 60 : 0, oy = fall ? (Math.random() - 0.5) * 60 : 0;
        drops.push({ x: p.x, y: p.y - 20, x2: tg.x + ox, y2: tg.y + oy, t: -i * 0.12, r: (fall ? 60 : 72) * s.area, dmg: s.dmg * 1.7, owner: p, fall, item: fall ? ['decor-plant', 'decor-tulip', 'fx-bowl'][Math.floor(Math.random() * 3)] : undefined });
      }
      return true;
    }
    case 'boom': {
      const tg = nearest(p.x, p.y, 420);
      if (!tg) return false;
      for (let i = 0; i < s.n; i++) {
        const ang = Math.atan2(tg.y - p.y, tg.x - p.x) + (i - (s.n - 1) / 2) * 0.5;
        shots.push({ x: p.x, y: p.y, vx: Math.cos(ang) * 420, vy: Math.sin(ang) * 420, life: 1.6, dmg: s.dmg, pierce: 999, hit: new Set(), owner: p, r: 18 * s.area, kind: 'boom', t: 0, knock: 10 });
      }
      sound.play('wheel');
      return true;
    }
    case 'cone': {
      const tg = nearest(p.x, p.y, 260);
      if (!tg) return false;
      const base = Math.atan2(tg.y - p.y, tg.x - p.x);
      for (let i = 0; i < 4 + s.n; i++) {
        const ang = base + (i / (3 + s.n) - 0.5) * 0.9;
        shots.push({ x: p.x, y: p.y - 10, vx: Math.cos(ang) * 480, vy: Math.sin(ang) * 480, life: 0.45 * s.area, dmg: s.dmg * 0.7, pierce: 1, hit: new Set(), owner: p, r: 12 * s.area, kind: 'pellet', t: 0, knock: 16 });
      }
      sound.play('splash');
      return true;
    }
    case 'summon': {
      if (!nearest(p.x, p.y, 500)) return false;
      for (let i = 0; i < s.n; i++) shots.push({ x: p.x, y: p.y, vx: 0, vy: 0, life: 5, dmg: s.dmg * 0.9, pierce: 3 + Math.floor(p.lv / 3), hit: new Set(), owner: p, r: 16, kind: 'kit', t: 0, knock: 8 });
      sound.play('meow-hi');
      return true;
    }
  }
}

function updatePals(dt: number): void {
  // 대장은 나, 나머지는 줄줄이 따라온다
  team[0].x = px; team[0].y = py;
  for (let i = 1; i < team.length; i++) {
    const a = team[i - 1], b = team[i];
    const dx = a.x - b.x, dy = a.y - b.y, d = Math.hypot(dx, dy);
    if (d > 38) { b.x += (dx / d) * (d - 38); b.y += (dy / d) * (d - 38); }
    if (Math.abs(dx) > 2) b.face = dx > 0 ? 1 : -1;
  }
  for (const p of team) {
    p.swing = Math.max(0, p.swing - dt * 3);
    const s = stat(p);
    if (ARCHE[p.cat.weapon.kind] === 'orbit') {
      p.ang += dt * 3.2;
      const n = 2 + Math.floor(p.lv / 3) + (p.evo ? 2 : 0), r = 66 * s.area;
      for (let i = 0; i < n; i++) {
        const a = p.ang + (i / n) * Math.PI * 2, ox = px + Math.cos(a) * r, oy = py + Math.sin(a) * r;
        for (const m of inRange(ox, oy, 18 * s.area)) {
          if (m.hitCd.has(p.cat.id.length * 1000 + i)) continue;
          m.hitCd.set(p.cat.id.length * 1000 + i, 0.45);
          hurtMob(m, s.dmg * 0.8, p, 14, px, py);
          if (p.cat.weapon.kind === 'heal' || p.cat.weapon.kind === 'barrier') hp = Math.min(hpMax, hp + 0.2);
        }
      }
      continue;
    }
    p.cd -= dt;
    if (p.cd <= 0) {
      if (fire(p)) { p.cd = s.every; p.swing = 1; }
      else p.cd = 0.15;
    }
  }
}

function updateShots(dt: number): void {
  for (const s of shots) {
    s.t += dt; s.life -= dt;
    if (s.kind === 'boom') {
      // 0.55초 날아간 뒤 주인에게 돌아온다
      if (s.t > 0.55) { const dx = s.owner.x - s.x, dy = s.owner.y - s.y, d = Math.hypot(dx, dy) || 1; s.vx += (dx / d) * 1600 * dt; s.vy += (dy / d) * 1600 * dt; const v = Math.hypot(s.vx, s.vy); if (v > 520) { s.vx *= 520 / v; s.vy *= 520 / v; } if (d < 24) s.life = 0; }
    } else if (s.kind === 'kit') {
      const tg = nearest(s.x, s.y, 600, s.hit);
      if (tg) { const dx = tg.x - s.x, dy = tg.y - s.y, d = Math.hypot(dx, dy) || 1; s.vx += ((dx / d) * 320 - s.vx) * dt * 6; s.vy += ((dy / d) * 320 - s.vy) * dt * 6; }
    }
    s.x += s.vx * dt; s.y += s.vy * dt;
    for (const m of mobs) {
      if (m.dead || s.hit.has(m.uid)) continue;
      if (s.kind === 'boom' && m.hitCd.has(-s.owner.cat.id.length)) continue;
      if (Math.hypot(m.x - s.x, m.y - s.y) < s.r + m.def.size * 0.7) {
        if (s.kind === 'boom') m.hitCd.set(-s.owner.cat.id.length, 0.35); else s.hit.add(m.uid);
        hurtMob(m, s.dmg, s.owner, s.knock, s.x - s.vx * 0.05, s.y - s.vy * 0.05);
        if (s.split) { s.split = false; for (let k = 0; k < 3; k++) { const a = Math.random() * Math.PI * 2; shots.push({ x: s.x, y: s.y, vx: Math.cos(a) * 380, vy: Math.sin(a) * 380, life: 0.5, dmg: s.dmg * 0.4, pierce: 0, hit: new Set([m.uid]), owner: s.owner, r: 9, kind: 'shard', t: 0, knock: 4 }); } }
        if (s.kind !== 'boom') { s.pierce--; if (s.pierce < 0) { s.life = 0; break; } }
      }
    }
  }
  shots = shots.filter((s) => s.life > 0);
  for (const pl of pools) {
    pl.life -= dt; pl.tick -= dt;
    if (pl.trap) {
      const hit = mobs.find((m) => !m.dead && Math.hypot(m.x - pl.x, m.y - pl.y) < 24 + m.def.size * 0.5);
      if (hit) {
        pl.life = 0;
        for (const m of inRange(pl.x, pl.y, pl.r)) { hurtMob(m, pl.dmg, pl.owner, 24, pl.x, pl.y); m.stunT = Math.max(m.stunT, 0.7); }
        const fi = fxImg(pl.owner.cat);
        pops.push({ img: fi, name: '', x: pl.x, y: pl.y - 10, t: 0, life: 0.45, size: pl.r * 1.6, grow: 0.5 });
        pop('fx-hit', pl.x, pl.y - 14, pl.r * 1.3, 0.3, 0.4);
        sound.play('boom');
      }
      continue;
    }
    if (pl.tick <= 0) {
      pl.tick = 0.5;
      const fi = fxImg(pl.owner.cat);
      let shown = 0;
      for (const m of inRange(pl.x, pl.y, pl.r)) {
        hurtMob(m, pl.dmg, pl.owner); m.slowT = 0.6; m.slowAmt = pl.slow;
        // 스킬 그림이 적에게 내리꽂힌다
        if (fi && shown++ < 6) pops.push({ img: fi, name: '', x: m.x + (Math.random() - 0.5) * 8, y: m.y - m.def.size - 34, t: 0, life: 0.32, size: 30, grow: 0.2, rise: -30 });
      }
    }
  }
  pools = pools.filter((p) => p.life > 0);
  for (const h of hazards) {
    h.t += dt;
    if (h.t >= h.delay && h.t - dt < h.delay) {
      if (Math.hypot(px - h.x, py - h.y) < h.r) { dmgSrc = h.dmg ? 'bomb' : 'hazard'; hurtPlayer(h.dmg ?? hpMax * 0.16 * (1 + t / 900)); dmgSrc = 'melee'; }
      shake = Math.max(shake, h.dmg ? 4 : 8);
      for (const m of inRange(h.x, h.y, h.r)) if (!m.boss) hurtMob(m, 60 + t * 0.4, null, 30, h.x, h.y);
      pop('fx-shock', h.x, h.y, h.r * 2.4, 0.45, 0.3);
      sound.play('boom');
    }
  }
  hazards = hazards.filter((h) => h.t < h.delay);
  webT = Math.max(0, webT - dt);
  shake = Math.max(0, shake - dt * 30);
  for (const e of eshots) {
    e.x += e.vx * dt; e.y += e.vy * dt; e.life -= dt; e.rot += dt * 8;
    if (Math.hypot(px - e.x, py - (e.y + 10)) < 14 + e.size * 0.25) {
      e.life = 0;
      if (e.web) { webT = 2.2; banner = { text: '🕸️ 거미줄에 걸렸어요! 잠깐 느려져요', t: 1.4 }; }
      dmgSrc = 'shot'; hurtPlayer(e.dmg); dmgSrc = 'melee';
      pop('fx-hit', px, py - 20, 40, 0.25, 0.3);
    }
  }
  eshots = eshots.filter((e) => e.life > 0);
  for (const l of lanes) l.t += dt;
  lanes = lanes.filter((l) => l.t < 1.6);
  for (const d of drops) {
    d.t += dt;
    if (d.t >= 0.55 && d.t - dt < 0.55) {
      for (const m of inRange(d.x2, d.y2, d.r)) hurtMob(m, d.dmg, d.owner, 30, d.x2, d.y2);
      rings.push({ x: d.x2, y: d.y2, r: 0, max: d.r, t: 0, color: d.owner.cat.weapon.color, img: d.fall ? fxImg(d.owner.cat) : getWorld('fx-boom') });
      if (d.fall) pop('fx-hit', d.x2, d.y2 - 10, 70, 0.3, 0.4);
      sound.play('boom');
    }
  }
  drops = drops.filter((d) => d.t < 0.55);
  for (const r of rings) { r.t += dt; r.r = r.max * Math.min(1, r.t / 0.3); }
  rings = rings.filter((r) => r.t < 0.45);
  for (const b of beams) b.t += dt;
  beams = beams.filter((b) => b.t < 0.3);
  for (const b of bolts) b.t += dt;
  bolts = bolts.filter((b) => b.t < 0.25);
  for (const s of sparks) { s.t += dt; s.x += s.vx * dt; s.y += s.vy * dt; s.vx *= 0.9; s.vy *= 0.9; }
  sparks = sparks.filter((s) => s.t < s.life);
  for (const o of pops) o.t += dt;
  pops = pops.filter((o) => o.t < o.life);
  for (const f of floats) { f.t += dt; f.y -= 30 * dt; }
  floats = floats.filter((f) => f.t < 0.7);
}

function updateGems(dt: number): void {
  const mag = P.magnet();
  for (const g of gems) {
    const dx = px - g.x, dy = py - g.y, d = Math.hypot(dx, dy) || 1;
    if (d < mag || g.pull) {
      g.pull = true;
      const sp = 380 + (mag - Math.min(mag, d)) * 4;
      g.x += (dx / d) * sp * dt; g.y += (dy / d) * sp * dt;
    }
    if (d < 20) {
      const val = g.v;
      g.v = -1;
      if (g.kind === 'xp') gainXp(val); else if (g.kind === 'heal') { hp = Math.min(hpMax, hp + 30); floats.push({ x: px, y: py - 50, text: '+30', t: 0, color: '#7dff9a', size: 16 }); sound.play('heal'); pop('fx-heal', 0, -30, 90, 0.8, 0.1, true); }
      else if (g.kind === 'magnet') { for (const o of gems) if (o.kind === 'xp') o.pull = true; sound.play('gacha'); banner = { text: '🧲 참치 자석! 생선을 몽땅 모아요', t: 1.6 }; pop('fx-magnet', 0, -20, 150, 0.9, 0.3, true); }
      else if (g.kind === 'bomb') fishBomb();
      else if (g.kind === 'bell') { shieldT = 6; sound.play('bell'); banner = { text: '🔔 황금 방울! 6초 동안 무적', t: 1.8 }; }
      else if (g.kind === 'chest') openChest();
    }
  }
  gems = gems.filter((g) => g.v >= 0);
  // 생선이 너무 많아지면 멀리 있는 것끼리 합친다
  if (gems.length > 400) {
    const keep = gems.filter((g) => g.kind !== 'xp' || Math.hypot(g.x - px, g.y - py) < 700);
    const lost = gems.filter((g) => g.kind === 'xp' && Math.hypot(g.x - px, g.y - py) >= 700).reduce((a, g) => a + g.v, 0);
    gems = keep;
    if (lost > 0) { const p = edgePoint(-80); gems.push({ x: p.x, y: p.y, v: lost, pull: false, kind: 'xp' }); }
  }
}
function fishBomb(): void {
  // 생선뼈 폭탄: 화면 안 쥐 모두 큰 피해 (보스는 15%)
  for (const m of mobs) {
    if (m.dead || Math.abs(m.x - px) > VW / 2 + 20 || Math.abs(m.y - py) > VH / 2 + 20) continue;
    hurtMob(m, m.boss ? m.maxHp * 0.15 / P.dmg() : m.hp * 3 + 50, null, 0);
  }
  pop('fx-shock', px, py, Math.max(VW, VH) * 1.1, 0.6, 0.4);
  sound.play('boom');
  banner = { text: '💣 생선뼈 폭탄! 펑!', t: 1.6 };
}
function gainXp(v: number): void {
  xp += v * (1 + 0.08 * mu('xp'));
  sound.play('pop');
  while (xp >= xpNeed(level)) { xp -= xpNeed(level); level++; pendingLv++; }
  if (pendingLv > 0 && state === 'play') openCards();
}
function openChest(): void {
  pop('chest-open', 0, -60, 80, 1.1, 0, true, 20);
  pop('fx-reward', 0, -40, 170, 0.9, 0.4, true);
  // 보물 상자: 진화할 수 있으면 진화, 아니면 1·3·5개 강화 + 코인
  hp = Math.min(hpMax, hp + hpMax * 0.3);
  const items: NonNullable<typeof chest>['items'] = [];
  const evo = team.find(evoReady);
  if (evo) {
    evo.evo = true;
    items.push({ icon: '✨', face: evo.cat.id, text: `진화! ${skillName(evo)}`, color: '#ffd84d' });
  } else {
    const r = Math.random(), n = r < 0.06 ? 5 : r < 0.3 ? 3 : 1;
    for (let i = 0; i < n; i++) {
      const up = team.filter((p) => p.lv < S.maxLv);
      if (up.length) { const p = up[Math.floor(Math.random() * up.length)]; p.lv++; items.push({ icon: '⬆️', face: p.cat.id, text: `${p.cat.skillName} Lv.${p.lv}`, color: '#7dd36b' }); continue; }
      const ps = Object.keys(PASSIVES).filter((k) => (pas[k] ?? 0) < PASSIVES[k].max);
      if (ps.length) { const k = ps[Math.floor(Math.random() * ps.length)]; pas[k] = (pas[k] ?? 0) + 1; if (k === 'hp') { hpMax += 25; hp += 25; } items.push({ icon: PASSIVES[k].icon, text: `${PASSIVES[k].name} ${pas[k]}/${PASSIVES[k].max}`, color: '#ffb84a' }); continue; }
      hp = hpMax; items.push({ icon: '🍥', text: '체력 가득', color: '#ff8ab4' });
    }
  }
  const coins = 10 + Math.floor(Math.random() * 25) + (evo ? 30 : 0);
  runCoins += coins;
  chest = { t: 0, items, evo, coins };
  state = 'chest';
  stick = null;
  sound.play('gacha');
}

// ── 레벨업 카드 ──
function closeChest(): void {
  if (!chest || chest.t < 1.9) return;
  chest = null;
  state = 'play';
  if (pendingLv > 0) openCards();
}
function openCards(): void {
  cards = makeCards();
  pendingLv--;
  cardsAt = performance.now();
  state = 'pick';
  stick = null;
  sound.play('levelup');
  pop('fx-levelup', 0, -30, 170, 0.9, 0.5, true);
}
function makeCards(): Card[] {
  const opts: Card[] = [];
  const have = new Set(team.map((p) => p.cat.id));
  if (team.length < S.maxTeam) {
    const pool = CATS.filter((c) => !have.has(c.id) && !banned.has(`new:${c.id}`));
    const w = (c: CatDef) => ({ N: 6, R: 4, SR: 2.5, SSR: 1.2 }[c.rarity]);
    const picks: CatDef[] = [];
    for (let k = 0; k < 2 && pool.length; k++) {
      let r = Math.random() * pool.reduce((a, c) => a + w(c), 0);
      const c = pool.find((c) => (r -= w(c)) <= 0) ?? pool[0];
      picks.push(c); pool.splice(pool.indexOf(c), 1);
    }
    for (const c of picks) if (!banned.has(`new:${c.id}`)) opts.push({ kind: 'new', id: c.id, title: c.name, desc: `${c.skillName} · ${ARCHE_DESC[ARCHE[c.weapon.kind]]}`, tag: 'NEW', color: RARITY_COLOR[c.rarity] });
  }
  for (const p of team) if (p.lv < S.maxLv) {
    const nx = p.lv + 1;
    const ev = EVO[ARCHE[p.cat.weapon.kind]];
    const extra = nx === S.maxLv ? ` · ✨${PASSIVES[ev.pas].name}이 있으면 상자에서 진화` : nx % 4 === 0 ? ' · 개수 +1' : nx === 6 && ARCHE[p.cat.weapon.kind] === 'proj' ? ' · 관통 +1' : '';
    if (banned.has(`up:${p.cat.id}`)) continue;
    opts.push({ kind: 'up', id: p.cat.id, title: p.cat.skillName, desc: `${p.cat.name} 스킬 피해 +38% · 간격 -6%${extra}`, tag: `Lv.${p.lv}→${nx}`, color: '#7dd36b' });
  }
  for (const [id, d] of Object.entries(PASSIVES)) if ((pas[id] ?? 0) < d.max && !banned.has(`passive:${id}`)) opts.push({ kind: 'passive', id, title: `${d.icon} ${d.name}`, desc: d.desc + (team.some((p) => !p.evo && EVO[ARCHE[p.cat.weapon.kind]].pas === id) ? ` · ✨진화 재료` : ''), tag: `${pas[id] ?? 0}/${d.max}`, color: '#ffb84a' });
  // 고양이가 적을 땐 새 고양이 카드를 꼭 하나 넣는다
  const out: Card[] = [];
  const news = opts.filter((o) => o.kind === 'new');
  if (team.length < 4 && news.length) out.push(news[0]);
  const rest = opts.filter((o) => !out.includes(o));
  while (out.length < 3 && rest.length) out.push(rest.splice(Math.floor(Math.random() * rest.length), 1)[0]);
  if (!out.length) out.push({ kind: 'heal', id: 'heal', title: '🍥 츄르 간식', desc: '체력 50 회복', tag: '회복', color: '#ff8ab4' });
  return out;
}
function reroll(): void {
  if (rerolls <= 0 || state !== 'pick') return;
  rerolls--; banMode = false;
  cards = makeCards(); cardsAt = performance.now();
  sound.play('card');
}
function banish(i: number): void {
  const c = cards[i];
  if (!c || banishes <= 0 || c.kind === 'heal') return;
  banishes--; banMode = false;
  banned.add(`${c.kind}:${c.id}`);
  const fresh = makeCards().filter((n) => !cards.some((o) => o.kind === n.kind && o.id === n.id));
  if (fresh.length) cards[i] = fresh[0]; else cards.splice(i, 1);
  if (!cards.length) cards = makeCards();
  sound.play('click');
}
function pickCard(i: number): void {
  const c = cards[i];
  if (!c || performance.now() - cardsAt < 250) return;
  if (banMode) { banish(i); return; }
  if (c.kind === 'new') { team.push(newPal(CAT_BY_ID[c.id])); banner = { text: `🐱 ${c.title} 합류!`, t: 1.8 }; sound.play('meow'); }
  else if (c.kind === 'up') { const p = team.find((p) => p.cat.id === c.id); if (p) { p.lv++; if (evoReady(p)) banner = { text: `✨ ${p.cat.name} 진화 준비! 보물 상자를 열어요`, t: 2.4 }; } }
  else if (c.kind === 'passive') { pas[c.id] = (pas[c.id] ?? 0) + 1; if (c.id === 'hp') { hpMax += 25; hp = Math.min(hpMax, hp + 25); } const r = team.find(evoReady); if (r) banner = { text: `✨ ${r.cat.name} 진화 준비! 보물 상자를 열어요`, t: 2.4 }; }
  else hp = Math.min(hpMax, hp + 50);
  sound.play('card');
  cards = [];
  state = 'play';
  if (pendingLv > 0) openCards();
}
function cardRects(): { x: number; y: number; w: number; h: number }[] {
  const wide = VW > VH;
  const w = wide ? Math.min(220, (VW - 80) / 3) : Math.min(420, VW - 40), h = wide ? 260 : 118;
  return [0, 1, 2].slice(0, cards.length).map((i) => wide
    ? { x: VW / 2 + (i - (cards.length - 1) / 2) * (w + 16) - w / 2, y: VH / 2 - h / 2 + 20, w, h }
    : { x: (VW - w) / 2, y: VH / 2 - (cards.length * (h + 12)) / 2 + i * (h + 12) + 30, w, h });
}
function cardButtons(): { reroll: { x: number; y: number; w: number; h: number }; ban: { x: number; y: number; w: number; h: number } } {
  const rs = cardRects(), last = rs[rs.length - 1] ?? { x: VW / 2, y: VH / 2, w: 0, h: 0 };
  const y = last.y + last.h + 18, w = 150, h = 44, gap = 14;
  return { reroll: { x: VW / 2 - w - gap / 2, y, w, h }, ban: { x: VW / 2 + gap / 2, y, w, h } };
}
const inRect = (r: { x: number; y: number; w: number; h: number }, x: number, y: number) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
function cardAt(x: number, y: number): number { return cardRects().findIndex((r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h); }

// ── 진행 ──
function update(dt: number): void {
  t += dt;
  const dir = moveDir();
  moving = !!(dir.x || dir.y);
  if (moving) { px += dir.x * P.speed() * dt; py += dir.y * P.speed() * dt; walkT += dt; if (Math.abs(dir.x) > 0.1) face = dir.x > 0 ? 1 : -1; }
  team[0].face = face;
  hurtT = Math.max(0, hurtT - dt);
  shieldT = Math.max(0, shieldT - dt);
  hp = Math.min(hpMax, hp + P.regen() * dt);
  spawner(dt);
  updateMobs(dt);
  separate();
  updatePals(dt);
  updateShots(dt);
  updateGems(dt);
  banner.t -= dt;
  if (t >= S.winAt && state === 'play') finish('win');
}

function finish(r: 'win' | 'lose'): void {
  if (result) return;
  result = r;
  state = 'over';
  sound.play(r === 'win' ? 'win' : 'lose');
  sound.music(null);
  const best = JSON.parse(localStorage.getItem('nyang-surv-best') ?? '{"t":0,"k":0}') as { t: number; k: number };
  const nb = t > best.t;
  const earned = Math.round(kills / 14 + (t / 60) * 8 + runCoins + (r === 'win' ? 150 : 0));
  meta.coins += earned; saveMeta();
  if (nb) localStorage.setItem('nyang-surv-best', JSON.stringify({ t: Math.round(t), k: kills }));
  setTimeout(() => showLobby(`<h2>${r === 'win' ? '🏆 15분 생존 성공!' : '😿 쓰러졌어요…'}</h2>
    <p>${clock(t)} 버팀 · 잡은 쥐 ${kills} · 레벨 ${level}${nb ? ' · <b style="color:#ffd24a">최고 기록!</b>' : ''}</p>
    <p class="earn">🪙 생선 코인 +${earned}</p>
    <p>${team.map((p) => `${p.evo ? '✨' : ''}${p.cat.name} Lv.${p.lv} (${p.kills})`).join(' · ')}</p>`), 1200);
}
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

// ── 그리기 ──
let floorPat: CanvasPattern | null = null, woodPat: CanvasPattern | null = null;
function floor(): CanvasPattern | null {
  if (woodPat) return woodPat;
  const wood = surv('floor-wood');
  if (wood) { woodPat = ctx.createPattern(wood, 'repeat'); return woodPat; }
  if (floorPat) return floorPat;
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const g = c.getContext('2d')!;
  const cols = ['#d6a26a', '#cf9a61', '#dba972', '#c99359'];
  for (let i = 0; i < 8; i++) {
    g.fillStyle = cols[i % 4]; g.fillRect(0, i * 32, 256, 32);
    g.fillStyle = 'rgba(90,50,20,0.25)'; g.fillRect(0, i * 32 + 31, 256, 1);
    const cut = (i * 97) % 256; g.fillRect(cut, i * 32, 1, 32); g.fillRect((cut + 128) % 256, i * 32, 1, 32);
    g.fillStyle = 'rgba(255,255,255,0.05)'; g.fillRect(0, i * 32 + 2, 256, 3);
  }
  floorPat = ctx.createPattern(c, 'repeat');
  return floorPat;
}
const DECOR = ['decor-catbed', 'decor-plant', 'decor-yarnball', 'decor-teddy', 'decor-fish', 'decor-tulip'];
const hash = (a: number, b: number) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };

function drawCat(p: Pal, big: boolean, now: number): void {
  const H = big ? 78 : 58;
  const step = moving && Math.floor(walkT * 7 + (big ? 0 : p.ang)) % 2 === 1;
  const img = (step ? sImg(`front-b/${p.cat.id}`) : null) ?? getWorld(`front-${p.cat.id}`) ?? getArt(p.cat.id, 'full');
  const bob = moving ? Math.abs(Math.sin(walkT * 7 * Math.PI)) * 2.5 : Math.sin(now * 2) * 1.2;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.fillStyle = p.evo ? `rgba(255,210,60,${0.45 + 0.2 * Math.sin(now * 5)})` : 'rgba(40,20,10,0.25)'; ctx.beginPath(); ctx.ellipse(0, 12, H * (p.evo ? 0.4 : 0.28), H * (p.evo ? 0.13 : 0.09), 0, 0, Math.PI * 2); ctx.fill();
  const k = 1 + p.swing * 0.12;
  ctx.scale(p.face * k, k);
  if (big && hurtT > 0 && Math.floor(hurtT * 30) % 2) ctx.globalAlpha = 0.45;
  if (big && shieldT > 0) { ctx.save(); ctx.globalAlpha = 0.35 + 0.2 * Math.sin(now * 10); ctx.fillStyle = '#ffd84d'; ctx.beginPath(); ctx.arc(0, -H * 0.4, H * 0.62, 0, Math.PI * 2); ctx.fill(); ctx.restore(); }
  if (img) {
    const w = (H * img.naturalWidth) / img.naturalHeight;
    ctx.drawImage(img, -w / 2, 14 - H - bob, w, H);
  } else {
    const f = getArt(p.cat.id, 'face');
    if (f) drawFaceArtCircle(ctx, p.cat.id, f, 0, -H / 2, H * 0.4);
  }
  ctx.restore();
  if (!big) { txt(`${p.lv}`, p.x + 16, p.y - H + 8, 11, '#fff', 'rgba(0,0,0,0.6)'); }
}

function txt(s: string, x: number, y: number, size: number, col: string, stroke = 'rgba(40,20,30,0.85)', align: CanvasTextAlign = 'center'): void {
  ctx.font = `${size}px Jua, sans-serif`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.lineWidth = Math.max(2, size / 5); ctx.strokeStyle = stroke; ctx.strokeText(s, x, y);
  ctx.fillStyle = col; ctx.fillText(s, x, y);
}
function rr(x: number, y: number, w: number, h: number, r: number): void { ctx.beginPath(); ctx.roundRect(x, y, Math.max(0, w), h, r); }

function draw(now: number): void {
  ctx.setTransform(dpr * scale, 0, 0, dpr * scale, 0, 0);
  const sx = shake > 0 ? (Math.random() - 0.5) * shake : 0, sy = shake > 0 ? (Math.random() - 0.5) * shake : 0;
  const cx = Math.round(px - VW / 2 + sx), cy = Math.round(py - VH / 2 + sy);
  // 바닥
  ctx.save();
  ctx.translate(-cx, -cy);
  const pat = floor();
  if (pat) { ctx.fillStyle = pat; ctx.fillRect(cx, cy, VW, VH); }
  // 소품 (칸마다 정해진 자리)
  const G = 260;
  for (let gx = Math.floor(cx / G) - 1; gx <= Math.floor((cx + VW) / G) + 1; gx++) for (let gy = Math.floor(cy / G) - 1; gy <= Math.floor((cy + VH) / G) + 1; gy++) {
    const h = hash(gx, gy);
    if (h < 0.55) continue;
    const x = gx * G + hash(gx + 7, gy) * G, y = gy * G + hash(gx, gy + 7) * G;
    if (h < 0.7) continue;
    const img = getWorld(DECOR[Math.floor(hash(gx + 1, gy + 1) * DECOR.length)]);
    if (img) { const w = 64, hh = (w * img.naturalHeight) / img.naturalWidth; ctx.globalAlpha = 0.9; ctx.drawImage(img, x - w / 2, y - hh, w, hh); ctx.globalAlpha = 1; }
  }
  // 장판
  for (const pl of pools) {
    const fi = fxImg(pl.owner.cat);
    const a = Math.min(1, pl.life * 2), born = Math.min(1, (pl.max - pl.life) * 5);
    if (pl.trap) {
      // 덫: 바닥에 놓인 털뭉치가 살짝 꿈틀
      const sz = 30 * born, wob = Math.sin(now * 6 + pl.seed) * 0.15;
      ctx.globalAlpha = a;
      ctx.fillStyle = 'rgba(40,20,10,0.25)'; ctx.beginPath(); ctx.ellipse(pl.x, pl.y + 8, 15 * born, 5 * born, 0, 0, Math.PI * 2); ctx.fill();
      if (fi) { ctx.save(); ctx.translate(pl.x, pl.y); ctx.rotate(wob); ctx.drawImage(fi, -sz / 2, -sz / 2, sz, (sz * fi.naturalHeight) / fi.naturalWidth); ctx.restore(); }
      else txt(pl.owner.cat.weapon.icon, pl.x, pl.y, 22, '#fff');
      ctx.globalAlpha = 1;
      continue;
    }
    // 장판: 스킬 그림 여러 개가 그 자리에서 맴돈다
    const n = 5;
    for (let i = 0; i < n; i++) {
      const ang = pl.seed + (i / n) * Math.PI * 2 + now * 1.2, rad = pl.r * (0.25 + 0.55 * ((i * 37 + Math.floor(pl.seed)) % 10) / 10);
      const x = pl.x + Math.cos(ang) * rad, y = pl.y + Math.sin(ang) * rad * 0.6;
      const sz = (22 + (i % 3) * 6) * born * (1 + 0.12 * Math.sin(now * 5 + i));
      ctx.globalAlpha = 0.9 * a;
      if (fi) { ctx.save(); ctx.translate(x, y); ctx.rotate(Math.sin(now * 3 + i) * 0.4); ctx.drawImage(fi, -sz / 2, -sz / 2, sz, (sz * fi.naturalHeight) / fi.naturalWidth); ctx.restore(); }
      else txt(pl.owner.cat.weapon.icon, x, y, sz, '#fff');
    }
    ctx.globalAlpha = 1;
  }
  // 위기: 떨어질 자리(빨간 원)와 돌격대가 지나갈 길
  for (const h of hazards) {
    const k = Math.min(1, h.t / h.delay);
    ctx.globalAlpha = 0.18 + 0.25 * k; ctx.fillStyle = '#ff3b2f'; ctx.beginPath(); ctx.arc(h.x, h.y, h.r, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 0.9; ctx.strokeStyle = '#ff3b2f'; ctx.lineWidth = 3; ctx.stroke();
    ctx.globalAlpha = 0.5; ctx.fillStyle = '#ff3b2f'; ctx.beginPath(); ctx.arc(h.x, h.y, h.r * k, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
    const im = getWorld('fx-warn');
    if (im && Math.floor(h.t * 6) % 2 === 0) ctx.drawImage(im, h.x - 16, h.y - 16, 32, 32);
  }
  for (const l of lanes) {
    ctx.save(); ctx.translate(l.x, l.y); ctx.rotate(l.a);
    ctx.globalAlpha = 0.32 * (1 - l.t / 1.6) * (0.7 + 0.3 * Math.sin(l.t * 20));
    ctx.fillStyle = '#ff3b2f'; ctx.fillRect(-1500, -l.w / 2, 3000, l.w);
    ctx.globalAlpha = 0.6 * (1 - l.t / 1.6); ctx.fillStyle = '#fff';
    for (let i = -3; i <= 3; i++) { const x = i * 140 + ((l.t * 400) % 140); ctx.beginPath(); ctx.moveTo(x + 30, 0); ctx.lineTo(x - 10, -22); ctx.lineTo(x - 10, 22); ctx.closePath(); ctx.fill(); }
    ctx.restore();
  }
  // 생선 (경험치)
  const fish = getWorld('decor-fish'), chest = getWorld('chest'), tuna = getWorld('tuna');
  for (const g of gems) {
    if (g.x < cx - 30 || g.x > cx + VW + 30 || g.y < cy - 30 || g.y > cy + VH + 30) continue;
    const bob = Math.sin(now * 4 + g.x) * 2;
    if (g.kind === 'xp') {
      const tier = g.v >= 20 ? 4 : g.v >= 6 ? 3 : g.v >= 3 ? 2 : 1;
      const gi = surv(`gem${tier}`);
      if (gi) { const s = [0, 20, 24, 30, 40][tier]; ctx.drawImage(gi, g.x - s / 2, g.y - s / 2 + bob, s, (s * gi.naturalHeight) / gi.naturalWidth); continue; }
      const big = g.v >= 6, s = big ? 13 : 8;
      ctx.fillStyle = big ? '#ff9ad0' : g.v >= 3 ? '#7fd8ff' : '#a8f0a0';
      ctx.beginPath(); ctx.moveTo(g.x, g.y - s + bob); ctx.lineTo(g.x + s * 0.7, g.y + bob); ctx.lineTo(g.x, g.y + s + bob); ctx.lineTo(g.x - s * 0.7, g.y + bob); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 1.5; ctx.stroke();
    } else {
      const img = surv(g.kind === 'heal' ? 'churu' : g.kind) ?? (g.kind === 'chest' ? chest : g.kind === 'heal' ? tuna : fish);
      const s = g.kind === 'chest' ? 44 : 32;
      if (img) ctx.drawImage(img, g.x - s / 2, g.y - s / 2 + bob, s, (s * img.naturalHeight) / img.naturalWidth);
      else txt(g.kind === 'chest' ? '🎁' : g.kind === 'heal' ? '🍥' : g.kind === 'bomb' ? '💣' : g.kind === 'bell' ? '🔔' : '🧲', g.x, g.y + bob, 22, '#fff');
    }
  }
  // 적 + 고양이 (아래에 있는 게 앞으로)
  const actors: { y: number; f: () => void }[] = [];
  for (const m of mobs) {
    if (m.x < cx - 80 || m.x > cx + VW + 80 || m.y < cy - 80 || m.y > cy + VH + 80) continue;
    actors.push({ y: m.y, f: () => {
      ctx.save();
      if (m.vx < 0) { ctx.translate(m.x * 2, 0); ctx.scale(-1, 1); }
      if (m.flee) { ctx.shadowColor = '#ffd84d'; ctx.shadowBlur = 16; }
      if (m.champ) { ctx.translate(m.x, m.y); ctx.scale(1.7, 1.7); ctx.translate(-m.x, -m.y); ctx.shadowColor = '#c03cff'; ctx.shadowBlur = 18; }
      drawEnemy(ctx, m);
      ctx.restore();
      if (!m.dead && isRanged(m.def) && m.attacking) { const al = getWorld('fx-alert'); if (al) ctx.drawImage(al, m.x - 11, m.y - m.def.size - 34, 22, 22); else txt('!', m.x, m.y - m.def.size - 22, 18, '#ff4a4a'); }
      if ((m.boss || m.champ) && !m.dead) { rr(m.x - 40, m.y + m.def.size + 6, 80, 7, 3); ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fill(); rr(m.x - 40, m.y + m.def.size + 6, 80 * Math.max(0, m.hp / m.maxHp), 7, 3); ctx.fillStyle = '#ff4a4a'; ctx.fill(); }
    } });
  }
  team.forEach((p, i) => actors.push({ y: p.y + 0.1, f: () => drawCat(p, i === 0, now) }));
  actors.sort((a, b) => a.y - b.y);
  for (const a of actors) a.f();
  // 도는 무기
  for (const p of team) {
    if (ARCHE[p.cat.weapon.kind] !== 'orbit') continue;
    const s = stat(p), n = 2 + Math.floor(p.lv / 3), r = 66 * s.area, img = fxImg(p.cat);
    for (let i = 0; i < n; i++) {
      const a = p.ang + (i / n) * Math.PI * 2, ox = px + Math.cos(a) * r, oy = py + Math.sin(a) * r;
      drawFx(img, p.cat.weapon.icon, p.cat.weapon.color, ox, oy, 30 * s.area, a * 2);
    }
  }
  // 날아가는 것
  for (const s of shots) {
    const img = s.kind === 'kit' ? getWorld('fx-cub') : fxImg(s.owner.cat);
    const size = s.kind === 'kit' ? 40 : s.kind === 'shard' || s.kind === 'pellet' ? 18 : s.kind === 'boom' ? 34 : 26;
    drawFx(img, s.owner.cat.weapon.icon, s.owner.cat.weapon.color, s.x, s.y, size * (s.r / 14 > 1 ? Math.min(1.6, s.r / 14) : 1), s.kind === 'boom' ? s.t * 14 : s.kind === 'kit' ? 0 : Math.atan2(s.vy, s.vx) + Math.PI / 2);
  }
  for (const d of drops) {
    if (d.t < 0) continue;
    const k = d.t / 0.55;
    if (d.fall) {
      // 선반에서 떨어지는 물건: 위에서 똑바로 떨어진다
      ctx.globalAlpha = 0.25 + k * 0.35; ctx.fillStyle = '#2a1a10'; ctx.beginPath(); ctx.ellipse(d.x2, d.y2, 14 + k * 12, 6 + k * 5, 0, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
      drawFx((d.item && getWorld(d.item)) || fxImg(d.owner.cat), d.owner.cat.weapon.icon, d.owner.cat.weapon.color, d.x2, d.y2 - 300 * (1 - k * k), 44, Math.sin(k * 6) * 0.4);
      continue;
    }
    const x = d.x + (d.x2 - d.x) * k, y = d.y + (d.y2 - d.y) * k - Math.sin(k * Math.PI) * 120;
    drawFx(fxImg(d.owner.cat), d.owner.cat.weapon.icon, d.owner.cat.weapon.color, x, y, 30, k * 8);
  }
  for (const b of beams) {
    ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.a);
    ctx.globalAlpha = 1 - b.t / 0.3;
    ctx.fillStyle = b.color; ctx.fillRect(0, -b.w / 2, b.len, b.w);
    ctx.fillStyle = '#fff'; ctx.fillRect(0, -b.w / 6, b.len, b.w / 3);
    ctx.restore();
  }
  for (const b of bolts) {
    ctx.globalAlpha = 1 - b.t / 0.25; ctx.strokeStyle = b.color; ctx.lineWidth = 4; ctx.beginPath();
    b.pts.forEach((p, i) => (i ? ctx.lineTo(p.x + (Math.random() - 0.5) * 8, p.y + (Math.random() - 0.5) * 8) : ctx.moveTo(p.x, p.y)));
    ctx.stroke(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke(); ctx.globalAlpha = 1;
  }
  for (const r of rings) {
    ctx.globalAlpha = Math.max(0, 1 - r.t / 0.45);
    if (r.img) { const s = r.r * 2.2; ctx.drawImage(r.img, r.x - s / 2, r.y - s / 2, s, (s * r.img.naturalHeight) / r.img.naturalWidth); }
    else { const fx = surv('fx-shock'); if (fx) { const s = r.r * 2.4; ctx.drawImage(fx, r.x - s / 2, r.y - s / 2, s, s); } }
    ctx.globalAlpha = 1;
  }
  for (const e of eshots) {
    const im = getWorld(e.img);
    ctx.save(); ctx.translate(e.x, e.y); ctx.rotate(e.web ? 0 : e.rot);
    ctx.shadowColor = '#ff2a2a'; ctx.shadowBlur = 10;
    if (im) ctx.drawImage(im, -e.size / 2, -e.size / 2, e.size, (e.size * im.naturalHeight) / im.naturalWidth);
    else { ctx.fillStyle = '#ff5a4a'; ctx.beginPath(); ctx.arc(0, 0, e.size * 0.35, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
  }
  for (const s of sparks) { ctx.globalAlpha = 1 - s.t / s.life; ctx.fillStyle = s.color; ctx.beginPath(); ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2); ctx.fill(); }
  for (const o of pops) {
    const im = o.img ?? surv(o.name); if (!im) continue;
    const k = o.t / o.life, sz = o.size * (1 + o.grow * k) * (k < 0.15 ? 0.6 + k * 2.7 : 1);
    const x = o.follow ? px + o.x : o.x, y = (o.follow ? py + o.y : o.y) - (o.rise ?? 0) * k;
    ctx.globalAlpha = k > 0.6 ? (1 - k) / 0.4 : 1;
    const w = (sz * im.naturalWidth) / Math.max(im.naturalWidth, im.naturalHeight), h = (sz * im.naturalHeight) / Math.max(im.naturalWidth, im.naturalHeight);
    ctx.drawImage(im, x - w / 2, y - h / 2, w, h);
  }
  ctx.globalAlpha = 1;
  for (const f of floats) { ctx.globalAlpha = 1 - f.t / 0.7; txt(f.text, f.x, f.y, f.size, f.color); }
  ctx.globalAlpha = 1;
  if (webT > 0) { const w = getWorld('web'); if (w) { ctx.globalAlpha = 0.8; ctx.drawImage(w, px - 34, py - 64, 68, 68); ctx.globalAlpha = 1; } }
  // 내 체력 막대
  rr(px - 30, py + 18, 60, 7, 3); ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fill();
  rr(px - 30, py + 18, 60 * (hp / hpMax), 7, 3); ctx.fillStyle = hp / hpMax > 0.35 ? '#5fd36b' : '#ff5a4a'; ctx.fill();
  ctx.restore();

  if (rushT > 0) { const g = ctx.createRadialGradient(VW / 2, VH / 2, Math.min(VW, VH) * 0.4, VW / 2, VH / 2, Math.max(VW, VH) * 0.75); g.addColorStop(0, 'rgba(255,80,0,0)'); g.addColorStop(1, `rgba(255,80,0,${0.18 + 0.1 * Math.sin(now * 8)})`); ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH); }
  // 아프면 가장자리가 붉게
  if (hurtT > 0) { const g = ctx.createRadialGradient(VW / 2, VH / 2, Math.min(VW, VH) * 0.35, VW / 2, VH / 2, Math.max(VW, VH) * 0.7); g.addColorStop(0, 'rgba(255,0,0,0)'); g.addColorStop(1, `rgba(255,0,0,${hurtT * 1.2})`); ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH); }
  drawHud(now);
}

function drawFx(img: HTMLImageElement | null, icon: string, color: string, x: number, y: number, size: number, rot: number): void {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
  if (img) ctx.drawImage(img, -size / 2, -size / 2, size, (size * img.naturalHeight) / img.naturalWidth);
  else { ctx.fillStyle = color; ctx.beginPath(); ctx.arc(0, 0, size * 0.4, 0, Math.PI * 2); ctx.fill(); ctx.font = `${size * 0.6}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(icon, 0, 0); }
  ctx.restore();
}

function drawHud(now: number): void {
  // 경험치 막대
  ctx.fillStyle = 'rgba(20,10,30,0.7)'; ctx.fillRect(0, 0, VW, 14);
  ctx.fillStyle = '#6fd2ff'; ctx.fillRect(0, 0, VW * Math.min(1, xp / xpNeed(level)), 14);
  txt(`Lv.${level}`, VW - 64, 7, 12, '#fff');
  txt(clock(t), VW / 2, 36, 26, t >= S.winAt - 60 ? '#ffd84d' : '#fff');
  txt(`🐭 ${kills}`, VW / 2, 62, 14, '#ffe0c0');
  if (runCoins) txt(`🪙 ${runCoins}`, 8, 74, 13, '#ffd84d', undefined, 'left');
  // 고양이 줄
  team.forEach((p, i) => {
    const x = 26 + i * 44, y = 42;
    const f = getArt(p.cat.id, 'face');
    ctx.fillStyle = RARITY_COLOR[p.cat.rarity]; ctx.beginPath(); ctx.arc(x, y, 19, 0, Math.PI * 2); ctx.fill();
    if (f) drawFaceArtCircle(ctx, p.cat.id, f, x, y, 17);
    if (p.evo) { ctx.strokeStyle = '#ffd84d'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y, 20, 0, Math.PI * 2); ctx.stroke(); }
    else if (evoReady(p) && Math.floor(now * 3) % 2) txt('✨', x - 14, y - 15, 13, '#fff');
    const s = stat(p);
    if (ARCHE[p.cat.weapon.kind] !== 'orbit') { ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.beginPath(); ctx.moveTo(x, y); ctx.arc(x, y, 17, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0, Math.min(1, p.cd / s.every))); ctx.fill(); }
    txt(`${p.lv}`, x + 13, y + 14, 12, '#fff');
  });
  // 보스 체력
  const boss = mobs.find((m) => m.boss && !m.dead);
  if (boss) { const w = Math.min(360, VW - 80); rr(VW / 2 - w / 2, 80, w, 12, 6); ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fill(); rr(VW / 2 - w / 2, 80, w * boss.hp / boss.maxHp, 12, 6); ctx.fillStyle = '#ff4a4a'; ctx.fill(); txt(`${boss.def.name}`, VW / 2, 100, 13, '#ffd0d0'); const cr = surv('crown'); if (cr) ctx.drawImage(cr, VW / 2 - w / 2 - 30, 70, 32, 28); }
  // 일시정지 버튼
  rr(VW - 48, 22, 36, 30, 8); ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fill(); txt('Ⅱ', VW - 30, 37, 16, '#fff');
  if (banner.t > 0) { ctx.globalAlpha = Math.min(1, banner.t * 2); const w = Math.min(VW - 30, 420); rr(VW / 2 - w / 2, VH * 0.22 - 20, w, 40, 14); ctx.fillStyle = 'rgba(30,15,40,0.82)'; ctx.fill(); txt(banner.text, VW / 2, VH * 0.22, 17, '#fff'); ctx.globalAlpha = 1; }
  // 조이스틱
  if (stick && state === 'play') {
    ctx.globalAlpha = 0.35; ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(stick.bx, stick.by, 48, 0, Math.PI * 2); ctx.fill();
    const dx = stick.x - stick.bx, dy = stick.y - stick.by, d = Math.hypot(dx, dy), k = d > 48 ? 48 / d : 1;
    ctx.globalAlpha = 0.7; ctx.beginPath(); ctx.arc(stick.bx + dx * k, stick.by + dy * k, 22, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
  }
  if (state === 'pause') { ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(0, 0, VW, VH); txt('일시정지', VW / 2, VH / 2 - 20, 34, '#fff'); txt('화면을 누르면 계속해요', VW / 2, VH / 2 + 24, 16, '#ddd'); }
  if (state === 'pick') drawCards(now);
  if (state === 'chest') drawChest(now);
}

function drawCards(_now: number): void {
  ctx.fillStyle = 'rgba(15,8,25,0.6)'; ctx.fillRect(0, 0, VW, VH);
  const rs = cardRects();
  txt(`⭐ 레벨 ${level}! 하나를 골라요`, VW / 2, rs[0].y - 26, 22, '#ffd84d');
  const pop = Math.max(0, Math.min(1, (performance.now() - cardsAt) / 200));
  const bt = cardButtons();
  drawButton(bt.reroll, `🔄 새로 뽑기 ${rerolls}`, rerolls > 0);
  drawButton(bt.ban, banMode ? '빼낼 카드를 눌러요' : `🚫 빼기 ${banishes}`, banishes > 0, banMode);
  cards.forEach((c, i) => {
    const r = rs[i];
    ctx.save(); ctx.globalAlpha = pop; ctx.translate(0, (1 - pop) * 30);
    rr(r.x, r.y, r.w, r.h, 16); ctx.fillStyle = '#fff6ea'; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = c.color; ctx.stroke();
    const wide = r.h > 200;
    const ix = wide ? r.x + r.w / 2 : r.x + 52, iy = wide ? r.y + 62 : r.y + r.h / 2;
    if (c.kind === 'new' || c.kind === 'up') {
      const f = getArt(c.id, 'face');
      ctx.fillStyle = c.color; ctx.beginPath(); ctx.arc(ix, iy, 38, 0, Math.PI * 2); ctx.fill();
      if (f) drawFaceArtCircle(ctx, c.id, f, ix, iy, 35);
    } else txt(c.title.split(' ')[0], ix, iy, 40, '#000', 'rgba(0,0,0,0)');
    rr(wide ? r.x + r.w / 2 - 40 : r.x + r.w - 92, wide ? r.y + 108 : r.y + 10, 80, 22, 11); ctx.fillStyle = c.color; ctx.fill();
    txt(c.tag, wide ? r.x + r.w / 2 : r.x + r.w - 52, wide ? r.y + 119 : r.y + 21, 13, '#fff', 'rgba(0,0,0,0.3)');
    const title = c.kind === 'passive' ? c.title.split(' ').slice(1).join(' ') : c.title;
    const tx = wide ? r.x + r.w / 2 : r.x + 104;
    const al: CanvasTextAlign = wide ? 'center' : 'left';
    txt(title, tx, wide ? r.y + 150 : r.y + 40, 20, '#3a2230', 'rgba(0,0,0,0)', al);
    wrap(c.desc, tx, wide ? r.y + 182 : r.y + 70, wide ? r.w - 24 : r.w - 116, 14, al);
    txt(`${i + 1}`, r.x + 14, r.y + 16, 12, '#b9a8a0', 'rgba(0,0,0,0)');
    ctx.restore();
  });
}
function drawButton(r: { x: number; y: number; w: number; h: number }, label: string, on: boolean, active = false): void {
  rr(r.x, r.y, r.w, r.h, 14); ctx.fillStyle = active ? '#ff5a4a' : on ? '#fff6ea' : 'rgba(255,255,255,0.25)'; ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = active ? '#fff' : on ? '#ffb84a' : 'rgba(255,255,255,0.3)'; ctx.stroke();
  txt(label, r.x + r.w / 2, r.y + r.h / 2, 16, active ? '#fff' : on ? '#3a2230' : '#ddd', 'rgba(0,0,0,0)');
}
function drawChest(now: number): void {
  if (!chest) return;
  const k = chest.t;
  ctx.fillStyle = `rgba(15,8,25,${Math.min(0.75, k * 2)})`; ctx.fillRect(0, 0, VW, VH);
  const cx = VW / 2, cy = VH / 2 - 60;
  // 뒤에서 도는 빛
  const rays = surv('fx-levelup');
  if (rays) { ctx.save(); ctx.translate(cx, cy); ctx.rotate(now * 0.8); ctx.globalAlpha = 0.7; ctx.drawImage(rays, -150, -150, 300, 300); ctx.restore(); ctx.globalAlpha = 1; }
  const open = k > 1.3;
  const ci = surv(open ? 'chest-open' : 'chest');
  const shakeX = !open ? Math.sin(k * 40) * (k * 4) : 0;
  if (ci) ctx.drawImage(ci, cx - 80 + shakeX, cy - 40, 160, (160 * ci.naturalHeight) / ci.naturalWidth);
  if (!open) {
    // 룰렛: 아이콘이 빠르게 돌아간다
    const pool = ['⬆️', '❤️', '🗡️', '🧲', '✨', '👟', '⏱️', '🐾', '🍥'];
    const idx = Math.floor(k * (18 - k * 9)) % pool.length;
    rr(cx - 46, cy - 150, 92, 92, 18); ctx.fillStyle = '#fff6ea'; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = '#ffd84d'; ctx.stroke();
    txt(pool[idx], cx, cy - 104, 48, '#000', 'rgba(0,0,0,0)');
    txt('두근두근…', cx, cy + 150, 20, '#ffd84d');
    return;
  }
  txt(chest.evo ? '✨ 스킬 진화! ✨' : chest.items.length >= 5 ? '🎉 대박! 5개!' : chest.items.length >= 3 ? '🎉 3개!' : '🎁 보물 상자!', cx, cy - 150, 28, '#ffd84d');
  const n = chest.items.length, rowH = 50, top = cy + 120;
  chest.items.forEach((it, i) => {
    const a = Math.max(0, Math.min(1, (k - 1.35 - i * 0.12) * 5));
    if (a <= 0) return;
    ctx.globalAlpha = a;
    const w = Math.min(360, VW - 40), x = cx - w / 2, y = top + i * rowH - (n > 3 ? 60 : 0);
    rr(x, y, w, rowH - 8, 12); ctx.fillStyle = '#fff6ea'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = it.color; ctx.stroke();
    const f = it.face ? getArt(it.face, 'face') : null;
    if (f && it.face) drawFaceArtCircle(ctx, it.face, f, x + 26, y + (rowH - 8) / 2, 17); else txt(it.icon, x + 26, y + (rowH - 8) / 2, 22, '#000', 'rgba(0,0,0,0)');
    txt(it.text, x + 54, y + (rowH - 8) / 2, 17, '#3a2230', 'rgba(0,0,0,0)', 'left');
    ctx.globalAlpha = 1;
  });
  const coin = surv('coin');
  const cyy = top + n * rowH - (n > 3 ? 60 : 0) + 14;
  if (coin) ctx.drawImage(coin, cx - 62, cyy - 14, 28, 28);
  txt(`+${chest.coins}`, cx - 26, cyy, 20, '#ffd84d', undefined, 'left');
  if (k > 1.9) txt('화면을 누르면 계속해요', cx, cyy + 40, 15, '#ddd');
}
function wrap(s: string, x: number, y: number, w: number, size: number, al: CanvasTextAlign): void {
  ctx.font = `${size}px Jua, sans-serif`;
  const words = s.split(' ');
  let line = '', yy = y;
  for (const wd of words) {
    const test = line ? `${line} ${wd}` : wd;
    if (ctx.measureText(test).width > w && line) { txt(line, x, yy, size, '#6a5060', 'rgba(0,0,0,0)', al); line = wd; yy += size + 5; }
    else line = test;
  }
  if (line) txt(line, x, yy, size, '#6a5060', 'rgba(0,0,0,0)', al);
}

let last = 0;
const speedMul = +(new URLSearchParams(location.search).get('speed') ?? 1) || 1;
function frame(now: number): void {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000 || 0);
  last = now;
  if (state === 'lobby') return;
  if (state === 'play') for (let i = 0; i < speedMul; i++) { if (state === 'play') update(dt); }
  if (AUTO && state === 'pick' && performance.now() - cardsAt > 300) pickCard(Math.floor(Math.random() * cards.length));
  if (state === 'chest' && chest) { chest.t += dt; if (AUTO && chest.t > 2) closeChest(); }
  try { draw(now / 1000); } catch (err) { console.error(err); }
}
requestAnimationFrame(frame);
/** 시험용: 콘솔에서 지금 상태 보기 */
(window as unknown as { __sv: () => unknown }).__sv = () => ({ t: Math.round(t), hp: Math.round(hp), hpMax, level, kills, mobs: mobs.length, team: team.map((p) => `${p.evo ? '*' : ''}${p.cat.id}${p.lv}`).join(','), coins: meta.coins, run: runCoins, pas, state, dmg: dmgLog });

// ── 대기실 ──
const faceSrc = (id: string) => `art/cats/${id}-face.jpg?v=${ART_V}`;
function showLobby(head = ''): void {
  state = 'lobby';
  canvas.hidden = true;
  lobby.hidden = false;
  sound.music('lobby');
  const c = CAT_BY_ID[leader];
  const best = JSON.parse(localStorage.getItem('nyang-surv-best') ?? '{"t":0,"k":0}') as { t: number; k: number };
  lobby.innerHTML = `<div class="in">
    ${head}
    <h1>냥냥 서바이버 <small>시제품</small></h1>
    <div class="how">
      🐾 <b>대장 고양이를 직접 움직여요</b> (키보드 WASD·방향키, 휴대폰은 화면 아무 데나 끌기). 공격은 저절로 나가요.<br>
      🐟 쥐를 잡으면 떨어지는 <b>보석</b>을 주워 레벨을 올려요. 레벨마다 <b>카드</b>: 새 고양이 합류(최대 ${S.maxTeam}마리)·스킬 강화·능력. 🔄새로 뽑기·🚫빼기도 있어요.<br>
      ✨ 스킬 <b>Lv.8</b> + 짝이 되는 능력이 있으면 <b>보물 상자</b>에서 <b>진화</b>해요. 판이 끝나면 🪙코인으로 영구 강화!<br>
      👑 3분마다 <b>보스</b>, 30초쯤마다 <b>위기</b>(포위·돌격대·천장 낙하·정예·러시)와 <b>황금 쥐</b>(보물 상자)가 나와요. <b>15분</b> 버티면 승리!
    </div>
    ${best.t ? `<p class="best">최고 기록 ${clock(best.t)} · 잡은 쥐 ${best.k}</p>` : ''}
    <button class="big" id="b-go">🐾 출동!</button>
    <h3>영구 강화 <span class="coins">🪙 ${meta.coins}</span></h3>
    <div class="shop">${Object.entries(META_UP).map(([k, u]) => { const lv = mu(k), cost = u.cost * (lv + 1), full = lv >= u.max; return `<button class="up${full ? ' full' : meta.coins < cost ? ' poor' : ''}" data-up="${k}"><b>${u.icon} ${u.name}</b><span>${u.desc}</span><em>${full ? '최대' : `🪙 ${cost}`}</em><i>${'●'.repeat(lv)}${'○'.repeat(u.max - lv)}</i></button>`; }).join('')}</div>
    <h3>대장 고양이 고르기 (40마리)</h3>
    <div class="lead"><img src="${faceSrc(c.id)}"><div><b>${c.name}</b> · ${c.skillName}<p>${ARCHE_DESC[ARCHE[c.weapon.kind]]} — ${c.weapon.intro}</p></div></div>
    <div class="cats">${CATS.map((k) => `<button class="cat${k.id === leader ? ' on' : ''}" data-id="${k.id}"><img src="${faceSrc(k.id)}" loading="lazy"><i style="background:${RARITY_COLOR[k.rarity]}">${k.rarity}</i>${k.name}</button>`).join('')}</div>
  </div>`;
  (document.getElementById('b-go') as HTMLButtonElement).onclick = () => start(leader);
  lobby.querySelectorAll<HTMLButtonElement>('.up').forEach((b) => { b.onclick = () => {
    const k = b.dataset.up!, u = META_UP[k], lv = mu(k), cost = u.cost * (lv + 1);
    if (lv >= u.max || meta.coins < cost) { sound.play('click'); return; }
    meta.coins -= cost; meta.up[k] = lv + 1; saveMeta(); sound.play('levelup');
    const top = lobby.scrollTop; showLobby(head); lobby.scrollTop = top;
  }; });
  lobby.querySelectorAll<HTMLButtonElement>('.cat').forEach((b) => { b.onclick = () => { leader = b.dataset.id!; const top = lobby.scrollTop; showLobby(head); lobby.scrollTop = top; sound.play('click'); }; });
}

void (async () => {
  await Promise.all([loadArt(CATS.map((c) => c.id)), loadWorldArt()]);
  loadDeferredArt();
  document.getElementById('load')?.remove();
  showLobby();
})();
/** 시험용: 콘솔에서 상자 열기·진화 준비 */
(window as unknown as { __dbg: unknown }).__dbg = {
  chest: () => openChest(),
  evoPrep: () => { team[0].lv = S.maxLv; pas[EVO[ARCHE[team[0].cat.weapon.kind]].pas] = 1; },
  coins: (n: number) => { meta.coins += n; saveMeta(); },
};
