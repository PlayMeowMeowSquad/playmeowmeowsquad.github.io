// 냥냥 서바이버 (시제품): 대장 고양이를 직접 움직이고, 공격은 자동.
// 사방에서 몰려오는 쥐 떼를 버티며 레벨업 카드로 고양이를 모으고 스킬을 키운다. 10분 버티면 승리.
import { loadArt, loadWorldArt, loadWorldFirst, artProgress, loadDeferredArt, loadCatKindsNow, getArt, getWorld, drawFaceArtCircle, ART_V } from '../src/art';
import { sound } from '../src/audio';
import { store } from '../src/store';
import { onPortal, cgGameplay, cgLoading, cgFollowMute, cgAd, cgRunEnd, cgBetweenRuns, cgHappy } from './cg';
import { CATS, CAT_BY_ID, RARITY_COLOR, type CatDef } from '../src/data/cats';
import { ENEMIES, type EnemyDef, type EnemyKind } from '../src/data/enemies';
import type { WeaponKind } from '../src/data/weapons';
import type { Enemy } from '../src/game';
import { drawEnemy, drawEnemyShadow, setSpriteScale, prewarmEnemies } from '../src/render';

const canvas = document.getElementById('game') as HTMLCanvasElement;
const ctx = canvas.getContext('2d', { alpha: false })!;

let dpr = 1, scale = 1, VW = 540, VH = 960;
// ── 그리기 절약: 큰 원본 그림을 매번 줄여 그리지 않고, 화면에 보이는 크기로 한 번 구워 두고 쓴다 (선명함은 그대로) ──
type Pic = HTMLImageElement | HTMLCanvasElement;
interface Bake { c: HTMLCanvasElement; at: number; drop: () => void }
const bakes = new Set<Bake>();
let bakePx = 0, frameNo = 0;
/** 느린 기기에서만 켜지는 가벼운 모드 (0 끔 · 1 작은 파편 절반 · 2 더 줄이고 적 수도 제한). 해상도와 큰 그림은 그대로 둔다 */
let lite = 0, slowMs = 16.7, liteAt = 0;
function tickLite(gap: number, now: number): void {
  if (gap <= 0 || gap > 400) return;
  slowMs += (Math.min(gap, 120) - slowMs) * 0.03;
  if (now - liteAt < 2500) return;
  if (lite < 2 && slowMs > (lite ? 29 : 21)) { lite++; liteAt = now; }
  else if (lite && slowMs < 17.8 && now - liteAt > 20000) { lite--; liteAt = now; }
}
const few = (n: number): number => (lite ? Math.max(3, Math.ceil(n / (lite + 1))) : n);
function newBake(w: number, h: number, paint: (g: CanvasRenderingContext2D) => void, drop: () => void): Bake {
  const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h));
  const g = c.getContext('2d'); if (g) { g.imageSmoothingQuality = 'high'; paint(g); }
  const b: Bake = { c, at: frameNo, drop }; bakes.add(b); bakePx += c.width * c.height;
  return b;
}
/** 구운 그림이 메모리를 많이 쓰면 한동안 안 쓴 것부터 버린다 (그리기 시작 전에만 부른다) */
function sweepBakes(all = false): void {
  if (!all && bakePx < 14e6) return;
  for (const b of bakes) if (all || frameNo - b.at > 240) { bakePx -= b.c.width * b.c.height; b.drop(); b.c.width = b.c.height = 0; bakes.delete(b); }
}
const LEVELS = [32, 48, 64, 96, 128, 192, 256, 384, 512];
const fits = new WeakMap<Pic, Map<number, Bake>>();
/** 한 번 만들고 나면 바뀌지 않는 캔버스 (크기별로 구워도 되는 것) */
const fixed = new WeakSet<HTMLCanvasElement>();
const rawDraw = ctx.drawImage.bind(ctx) as (im: CanvasImageSource, ...a: number[]) => void;
function fitPic(im: Pic, w: number, h: number): Pic {
  const need = Math.max(Math.abs(w), Math.abs(h)) * dpr * scale, iw = picW(im), ih = picH(im), nat = Math.max(iw, ih);
  const lv = LEVELS.find((v) => v >= need) ?? 9999;
  if (lv >= nat && im instanceof HTMLCanvasElement) return im;
  let m = fits.get(im); if (!m) fits.set(im, (m = new Map()));
  const size = Math.min(lv, nat), old = m.get(size);
  if (old) { old.at = frameNo; return old.c; }
  const k = size / nat, W = Math.max(1, Math.round(iw * k)), H = Math.max(1, Math.round(ih * k)), mm = m;
  const b = newBake(W, H, (g) => g.drawImage(im, 0, 0, W, H), () => mm.delete(size));
  m.set(size, b); return b.c;
}
(ctx as unknown as { drawImage: typeof rawDraw }).drawImage = (im, ...a) => {
  if (a.length === 4 && (im instanceof HTMLImageElement || (im instanceof HTMLCanvasElement && fixed.has(im)))) rawDraw(fitPic(im, a[2], a[3]), a[0], a[1], a[2], a[3]);
  else rawDraw(im, ...a);
};
const texts = new Map<string, { c: HTMLCanvasElement; w: number; h: number; tw: number; pad: number }>();
const baked = new Map<string, Bake>();
function bakeKey(key: string, w: number, h: number, paint: (g: CanvasRenderingContext2D) => void): HTMLCanvasElement {
  let b = baked.get(key); if (!b) baked.set(key, (b = newBake(w, h, paint, () => baked.delete(key))));
  b.at = frameNo; return b.c;
}
const lobby = document.getElementById('lobby') as HTMLDivElement;

// ── 조절값 (해 보면서 고치기 쉽게 한곳에) ──
const S = {
  winAt: 600,          // 10분 버티면 승리
  playerHp: 120,
  playerSpeed: 192,
  pickup: 110,          // 생선 줍는 거리
  maxTeam: 6,          // 고양이 최대 수 (대장 포함)
  maxLv: 8,            // 스킬 최대 레벨
  spawnBase: 1.5,      // 초당 등장 수 (처음)
  spawnGrow: 1 / 30,   // 1초마다 늘어나는 등장 수
  spawnMax: 16,
  maxMobs: 230,
  bossAt: [120, 240, 360, 480],
  eventFirst: 35,      // 첫 위기 이벤트
  eventGap: [28, 40] as [number, number], // 위기 이벤트 간격 (초)
  goldEvery: 70,       // 황금 쥐
};
/** 시간이 갈수록 적 체력이 오른다 */
const hpMul = (t: number) => 1 + t / 110 + Math.pow(t / 200, 2);
const atkMul = (t: number) => 1 + t / 260;

// ── 스킬 갈래: 본 게임 스킬 38종을 서바이버식 10갈래로 ──
type Arche = 'proj' | 'orbit' | 'pulse' | 'field' | 'beam' | 'chain' | 'lob' | 'boom' | 'cone' | 'summon' | 'strike';
const ARCHE: Record<WeaponKind, Arche> = {
  bolt: 'proj', snipe: 'proj', antiair: 'strike', split: 'proj', mark: 'strike', shred: 'strike', bite: 'strike', weaken: 'cone', fortune: 'proj', stack: 'proj', mimic: 'proj', random: 'proj',
  guard: 'orbit', barrier: 'orbit', roll: 'proj', aura: 'proj', haste: 'proj',
  quake: 'pulse', sweep: 'pulse', fear: 'pulse', sleep: 'pulse', heal: 'pulse', wind: 'cone',
  frost: 'field', burn: 'field', mine: 'field', drop: 'lob', pop: 'field',
  beam: 'beam', chain: 'chain',
  lob: 'lob', slam: 'lob', vortex: 'field', pounce: 'strike', dash: 'strike',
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
  strike: { pas: 'power', name: '맹공', desc: '한 번에 2마리 더, 피해 ×1.6' },
};
const AR = (c: CatDef): Arche => (c.weapon.fx === 'claws' ? 'strike' : ARCHE[c.weapon.kind]);
const evoReady = (p: Pal) => !p.evo && p.lv >= S.maxLv && (pas[EVO[AR(p.cat)].pas] ?? 0) > 0;
/** 진화한 스킬만의 소리와 그림 */
const EVO_SND: Record<Arche, string> = { proj: 'throw', orbit: 'shield', pulse: 'thud', field: 'splash', beam: 'laser', chain: 'zap', lob: 'thud', boom: 'wheel', cone: 'splash', summon: 'meow-hi', strike: 'scratch' };
const EVO_ALT: Record<Arche, string> = { proj: 'fx-flash', orbit: 'fx-whirl', pulse: 'fx-quake', field: 'fx-poison', beam: 'fx-laser', chain: 'fx-zap', lob: 'fx-meteor', boom: 'fx-wheel', cone: 'fx-splash', summon: 'fx-cub', strike: 'fx-claw' };
/** 진화한 고양이가 두르는 기운과 빛 색 */
const AWK: Record<Arche, { aura: string; col: string }> = {
  proj: { aura: 'awaken-paw', col: '#ffc93c' }, orbit: { aura: 'awaken-fire', col: '#ff8a2b' }, pulse: { aura: 'awaken-fire', col: '#ff8a2b' },
  field: { aura: 'aura-purple', col: '#b06bff' }, beam: { aura: 'awaken-rainbow', col: '#ff9df0' }, chain: { aura: 'awaken-bolt', col: '#5cc8ff' },
  lob: { aura: 'awaken-fire', col: '#ff6a2b' }, boom: { aura: 'awaken-bolt', col: '#5cc8ff' }, cone: { aura: 'awaken-rainbow', col: '#6fe0ff' },
  summon: { aura: 'awaken-heart', col: '#ff8ac8' }, strike: { aura: 'awaken-fire', col: '#ff5a3c' },
};
const awkCat = (id: string) => surv(`awk-${id}`);
/** 각성한 고양이의 두 다리 사이 위치 (그림 너비를 1로 봤을 때) */
const LEG_X: Record<string, number> = { cheese: 0.55, godeungeo: 0.51, huindungi: 0.6, chaos: 0.5, curl: 0.46, whitemackerel: 0.45, mustache: 0.53, snowshoe: 0.53, mainecoon: 0.58, siamese: 0.42, bengal: 0.62, sphynx: 0.43, bombay: 0.56, turkishvan: 0.49, pixiebob: 0.51, toyger: 0.55, russianblue: 0.41, scottish: 0.43, munchkin: 0.6, persian: 0.61, norwegian: 0.49, ragdoll: 0.57, mau: 0.41, lykoi: 0.6, selkirk: 0.55, britgold: 0.44, himalayan: 0.56, singapura: 0.46, cheesetabby: 0.46, tuxedo: 0.47, samsaek: 0.48, cow: 0.5, americanshort: 0.44, abyssinian: 0.43, havana: 0.5, bobtail: 0.55, devon: 0.52, burmilla: 0.51, manx: 0.49, lioncut: 0.51 };
const steps = new Map<string, HTMLCanvasElement>();
/** 걷는 그림: 서 있는 그림에서 한쪽 다리만 부드럽게 당겨 올린다 (side 0 = 화면 왼쪽 다리). 한 번 만들어 두고 다시 쓴다 */
function awkStep(id: string, side: 0 | 1): HTMLCanvasElement | null {
  const key = `${id}|${side}`, old = steps.get(key); if (old) return old;
  const img = awkCat(id), xs = LEG_X[id]; if (!img || xs === undefined) return null;
  const W = img.naturalWidth, H = img.naturalHeight, c = document.createElement('canvas'); c.width = W; c.height = H; fixed.add(c);
  const g = c.getContext('2d', { willReadFrequently: true })!; g.drawImage(img, 0, 0);
  const top = Math.floor(H * 0.55), n = H - top, a = g.getImageData(0, top, W, n), o = g.createImageData(W, n), S1 = a.data, O = o.data;
  const sm = (v: number): number => { const k = Math.max(0, Math.min(1, v)); return k * k * (3 - 2 * k); };
  for (let x = 0; x < W; x++) {
    const h0 = sm((x / W - xs + 0.06) / 0.12), lift = 0.075 * H * (side ? h0 : 1 - h0);
    for (let y = 0; y < n; y++) {
      let v = y; for (let i = 0; i < 6; i++) v = y + lift * sm(((v + top) / H - 0.66) / 0.24);
      const y0 = Math.floor(v), f = v - y0, i0 = (y0 * W + x) * 4, i1 = i0 + W * 4, a0 = y0 < n ? S1[i0 + 3] * (1 - f) : 0, a1 = y0 + 1 < n ? S1[i1 + 3] * f : 0, al = a0 + a1, q = (y * W + x) * 4;
      if (al <= 0) continue;
      for (let k = 0; k < 3; k++) O[q + k] = ((a0 ? S1[i0 + k] * a0 : 0) + (a1 ? S1[i1 + k] * a1 : 0)) / al;
      O[q + 3] = al;
    }
  }
  g.putImageData(o, 0, top); steps.set(key, c);
  return c;
}
/** 그림 모양 그대로 한 색으로 채운 그림자. 한 번 만들어 두고 다시 쓴다 */
const tints = new WeakMap<Pic, Map<string, HTMLCanvasElement>>();
const picW = (im: HTMLImageElement | HTMLCanvasElement): number => (im instanceof HTMLImageElement ? im.naturalWidth : im.width);
const picH = (im: HTMLImageElement | HTMLCanvasElement): number => (im instanceof HTMLImageElement ? im.naturalHeight : im.height);
function tintCat(img: HTMLImageElement | HTMLCanvasElement, col: string, crisp = false): HTMLCanvasElement {
  let mine = tints.get(img); if (!mine) tints.set(img, (mine = new Map()));
  const key = crisp ? `${col}!` : col, old = mine.get(key);
  if (old) return old;
  const c = document.createElement('canvas'), h = 200;
  c.height = h; c.width = Math.max(1, Math.round((h * picW(img)) / picH(img)));
  const g = c.getContext('2d', { willReadFrequently: crisp })!;
  g.drawImage(img, 0, 0, c.width, h);
  // 그림 둘레의 옅은 빛은 지우고 몸 윤곽만 남긴다
  if (crisp) { const d = g.getImageData(0, 0, c.width, h); for (let i = 3; i < d.data.length; i += 4) d.data[i] = Math.max(0, Math.min(255, (d.data[i] - 175) * 4)); g.putImageData(d, 0, 0); }
  g.globalCompositeOperation = 'source-in'; g.fillStyle = col; g.fillRect(0, 0, c.width, h);
  mine.set(key, c); fixed.add(c);
  return c;
}
/** 빛 테두리: 색 그림자를 여덟 방향으로 조금씩 밀어 뒤에 깐다 */
function glowCat(img: HTMLImageElement | HTMLCanvasElement, col: string, x: number, y: number, w: number, h: number, r: number): void {
  // 여덟 장을 매번 겹쳐 그리지 않고 한 장으로 구워 둔다
  const step = Math.max(1, Math.round(r / 0.8)), rq = step * 0.8, H = h * dpr * scale > 150 ? 200 : 150, k = H / h, pad = rq + 1;
  let m = glows.get(img); if (!m) glows.set(img, (m = new Map()));
  const key = `${col}|${step}|${H}|${Math.round(h)}`, mm = m;
  let b = m.get(key);
  if (!b) {
    const c = tintCat(img, col);
    m.set(key, (b = newBake((w + pad * 2) * k, (h + pad * 2) * k, (g) => { for (let i = 0; i < 8; i++) g.drawImage(c, (pad + Math.cos((i * Math.PI) / 4) * rq) * k, (pad + Math.sin((i * Math.PI) / 4) * rq) * k, w * k, h * k); }, () => mm.delete(key))));
  }
  b.at = frameNo;
  rawDraw(b.c, x - pad, y - pad, b.c.width / k, b.c.height / k);
}
const glows = new WeakMap<Pic, Map<string, Bake>>();
/** 그림 모양 둘레로 번지는 빛 (흐림 효과는 아주 비싸서 한 번만 만든다). 몸 높이 120, 둘레 여백 34 */
const HALO_H = 120, HALO_PAD = 34;
function halo(img: HTMLImageElement, name: string, col: string, blur: number): HTMLCanvasElement {
  const w = (HALO_H * picW(img)) / picH(img);
  return bakeKey(`halo|${name}|${col}|${blur}`, w + HALO_PAD * 2, HALO_H + HALO_PAD * 2, (g) => {
    g.shadowColor = col; g.shadowBlur = blur; g.drawImage(img, HALO_PAD, HALO_PAD, w, HALO_H);
    g.shadowBlur = 0; g.shadowColor = 'transparent'; g.globalCompositeOperation = 'source-in'; g.fillStyle = col; g.fillRect(0, 0, g.canvas.width, g.canvas.height);
  });
}
/** 적 뒤에 까는 빛 */
function drawHalo(m: Mob, col: string, al: number): void {
  const d = m.def, name = `enemy-${d.look ?? d.id}`, im = getWorld(name); if (!im || m.dead || m.burrowed) return;
  const big = d.boss ? 1 : Math.min(1.3, Math.pow(m.worth ?? 1, 0.2)), h = d.size * (d.boss ? 3.6 : d.flying ? 3.4 : 3.3) * big, k = h / HALO_H, c = halo(im, name, col, 16);
  const hop = d.hop ? Math.max(0, Math.sin(m.animT * 4)) * d.size * 1.2 * big : 0, a0 = ctx.globalAlpha;
  ctx.globalAlpha = a0 * al; rawDraw(c, m.x - (c.width * k) / 2, m.y + d.size * 1.15 * big - h - HALO_PAD * k - hop, c.width * k, c.height * k); ctx.globalAlpha = a0;
}
/** 동그란 얼굴: 오려 내기(clip)도 비싸서 크기별로 한 번만 만든다 */
function faceChip(id: string, f: HTMLImageElement, x: number, y: number, r: number): void {
  const K = dpr * scale, n = Math.max(2, Math.ceil(r * 2 * K)) + 2, c = bakeKey(`face|${id}|${n}`, n, n, (g) => drawFaceArtCircle(g, id, f, n / 2, n / 2, n / 2 - 1)), z = (r * n) / (n / 2 - 1);
  rawDraw(c, x - z / 2, y - z / 2, z, z);
}
const evoArt = (ar: Arche) => newArt(`evo-${ar}`, EVO_ALT[ar]);
const evoSrc = (ar: Arche) => A(NEW_ART.has(`evo-${ar}`) ? `surv/evo-${ar}.webp` : `fx/${EVO_ALT[ar].slice(3)}.webp`);
const skillName = (p: Pal) => (p.evo ? `${EVO[AR(p.cat)].name} ` : '') + p.cat.skillName;
/** 속성: 스킬 트리(Lv.5)나 속성 아이템으로 붙는다 */
type Elem = 'fire' | 'poison' | 'ice' | 'zap';
const ELS: Elem[] = ['fire', 'poison', 'ice', 'zap'];
const EL: Record<Elem, { name: string; icon: string; img: string; color: string; item: string; desc: string }> = {
  fire: { name: '불꽃', icon: '🔥', img: 'fx-heat', color: '#ff7a2e', item: '불꽃 고추', desc: '맞은 적이 3초 동안 활활 타요' },
  poison: { name: '독', icon: '☠️', img: 'fx-poison', color: '#7ad04a', item: '독버섯', desc: '독이 쌓여 계속 아프고 느려져요' },
  ice: { name: '얼음', icon: '❄️', img: 'fx-splash', color: '#7fd0ff', item: '얼음 생선', desc: '느려지고, 여러 번 맞으면 꽁꽁 얼어요' },
  zap: { name: '번개', icon: '⚡', img: 'fx-zap', color: '#ffe14a', item: '번개 방울', desc: '맞을 때 옆 적에게 번개가 튀어요' },
};
/** 스킬 트리: Lv.3에서 갈래 A/B, Lv.5에서 속성 */
const BR: Record<Arche, { a: [string, string]; b: [string, string] }> = {
  proj: { a: ['다발 사격', '한 번에 2발 더 (피해 -10%)'], b: ['관통탄', '적 3마리를 더 뚫고, 피해 +40%'] },
  orbit: { a: ['더 많이', '도는 개수 +2'], b: ['큼직하게', '크기·범위·피해 +40%'] },
  pulse: { a: ['연속 충격', '간격 -35%'], b: ['대폭발', '범위·피해 +40%'] },
  field: { a: ['여기저기', '장판·덫 +2개'], b: ['진하게', '크기·피해 +40%'] },
  beam: { a: ['쌍광선', '광선이 1줄 더'], b: ['굵은 광선', '굵기·피해 +40%'] },
  chain: { a: ['연쇄 번개', '튀는 횟수 +3'], b: ['벼락', '피해 +40%, 맞으면 잠깐 기절'] },
  lob: { a: ['융단 폭격', '던지는 개수 +2'], b: ['큰 폭발', '범위·피해 +40%'] },
  boom: { a: ['여러 개', '부메랑 +2'], b: ['큰 부메랑', '크기·피해 +40%'] },
  cone: { a: ['넓게', '탄 +2, 더 넓게'], b: ['멀리', '사거리·피해 +40%'] },
  summon: { a: ['대가족', '새끼 고양이 +2'], b: ['든든한 새끼', '새끼 피해 +40%'] },
  strike: { a: ['연속 공격', '한 번에 2마리 더 (피해 -10%)'], b: ['급소 노리기', '피해·범위 +40%'] },
};
const needTree = (p: Pal) => (p.lv >= 3 && !p.br) || (p.lv >= 5 && !p.el);

/** 스테이지: 방을 하나씩 되찾는다 */
interface Stage { id: string; name: string; bg: string; floor: string; img: string; len: number; diff: number; boss: EnemyKind; intro: string; decor: string[] }
const STAGES: Stage[] = [
  { id: 'entrance', name: '현관', bg: 'entrance', floor: 'entrance', img: 'story/2', len: 180, diff: 0, boss: 'roachgen', decor: ['pr-shoes', 'pr-umbrella', 'pr-leash', 'decor-plant'],
    intro: '벽 구멍마다 반짝이는 눈… 쥐 대왕 군단이 현관으로 쳐들어왔어요! 신발장부터 되찾아요.' },
  { id: 'living', name: '거실', bg: 'living', floor: 'wood', img: 'story/4', len: 360, diff: 1, boss: 'ratking', decor: ['pr-cushion', 'pr-remote', 'pr-mags', 'decor-yarnball', 'decor-teddy'],
    intro: '거실 소파 밑에 대왕쥐가 진을 쳤어요. 집사가 무서워서 울고 있어요…' },
  { id: 'kitchen', name: '부엌', bg: 'kitchen', floor: 'kitchen', img: 'story/3', len: 420, diff: 2, boss: 'spiderqueen', decor: ['pr-pot', 'pr-spice', 'pr-bowl', 'decor-cake'],
    intro: '부엌 구석 거미줄 사이로 거미 여왕이 나타났어요! 츄르 창고를 지켜요.' },
  { id: 'bathroom', name: '욕실', bg: 'bathroom', floor: 'bathroom', img: 'story/c2-1', len: 480, diff: 3, boss: 'toadking', decor: ['pr-duck', 'pr-shampoo', 'pr-towel'],
    intro: '배수구에서 대왕 두꺼비와 벌레 군단이 쏟아져 나와요!' },
  { id: 'garden', name: '정원', bg: 'garden', floor: 'garden', img: 'story/7', len: 540, diff: 4, boss: 'crowboss', decor: ['pr-can', 'pr-mushroom', 'pr-rock', 'decor-sunflower', 'decor-tulip'],
    intro: '정원까지 밀려난 쥐 군단! 하늘에서는 까마귀 선장이 도우러 날아왔어요.' },
  { id: 'attic', name: '다락방', bg: 'attic', floor: 'attic', img: 'story/title-ch2', len: 600, diff: 5, boss: 'ratemperor', decor: ['pr-books', 'pr-frame', 'decor-teddy', 'decor-lamp'],
    intro: '마지막 방, 다락방! 모든 걸 꾸민 쥐 황제가 기다리고 있어요. 최종 결전!' },
];
const ENDLESS: Stage = { id: 'endless', name: '무한 모드', bg: 'lobby', floor: 'wood', img: 'story/key-v', len: 600, diff: 0, boss: 'ratemperor', decor: ['decor-catbed', 'decor-plant', 'decor-yarnball', 'pr-shoes', 'pr-cushion', 'pr-bowl', 'pr-duck', 'pr-books'],
  intro: '집을 되찾았지만 쥐들은 끝없이 몰려와요. 10분을 버텨 봐요!' };
/** 난이도: 어려움은 보통을 깬 방에서 열린다 */
const DIFF = [
  { name: '쉬움', sub: '코인 ×0.6', k: 0.7, atk: 0.7, coin: 0.6, color: '#5fd36b', champ: 0 },
  { name: '보통', sub: '코인 ×1', k: 1, atk: 1, coin: 1, color: '#ffb84a', champ: 1 },
  { name: '어려움', sub: '코인 ×1.8', k: 1.4, atk: 1.4, coin: 1.8, color: '#ff5a6a', champ: 1.7 },
];
let diffSel = 1, runDiff = 1;
const stKey = (id: string, d: number) => (d === 1 ? id : `${id}@${d}`);
let stage: Stage = STAGES[0];
const isEndless = () => stage.id === 'endless';
/** 스테이지가 뒤로 갈수록 적이 미리 강해진 상태로 시작 */
const tE = () => (isEndless() ? t * 1.5 : t + stage.diff * 25);
/** 10분 생존 후반: 3분부터 적의 공격이 가파르게 아파진다 (서 있으면 반드시 진다) */
const LATE = { from: 180, per: 500, hp: 600, heatAtk: 0.04, cc: 1 };
const late = (k: number) => (isEndless() ? Math.max(0, t - LATE.from) / k + (overT ? (t - S.winAt) / 120 : 0) : 0);
/** 스테이지 난이도 배율: 첫 방은 쉽게, 뒤로 갈수록 세게 */
const sk = () => (isEndless() ? 1 : 1 + stage.diff * 0.11) * DIFF[runDiff].k;
/** 뒤 방일수록 적이 더 아프고 빠르다 */
const stAtk = () => (isEndless() ? 1 : 1 + stage.diff * 0.08);
const stSpd = () => (isEndless() ? 1 : 1 + stage.diff * 0.05);
const goalKills = (st: Stage) => Math.round(st.len * 2);
const ARCHE_DESC: Record<Arche, string> = {
  proj: '가까운 적에게 날린다', orbit: '내 주위를 빙글빙글 돈다', pulse: '주위로 충격파를 퍼뜨린다', field: '바닥에 장판을 깐다',
  beam: '한 줄로 광선을 쏜다', chain: '적 사이를 튀는 번개', lob: '멀리 있는 적에게 폭탄을 떨어뜨린다', boom: '갔다가 돌아오는 부메랑',
  cone: '앞으로 부채꼴로 흩뿌린다', summon: '새끼 고양이가 적을 쫓아간다', strike: '가까이 붙어 직접 할퀴고 때린다',
};
/** 고양이마다 다른 개성 (분류 설명보다 우선) */
const KIND_DESC: Partial<Record<WeaponKind, string>> = {
  vortex: '적을 빨아들인 뒤 펑', roll: '굴러갈수록 커지는 캣휠', wind: '한 줄의 적을 멀리 날려 버린다', pop: '적에게 붙어 연쇄 폭발',
  haste: '동료의 공격을 재촉한다', heal: '체력을 채우며 털뭉치 퉤', sleep: '화면의 적을 재운다', mimic: '동료 스킬을 따라 쓴다',
  random: '무엇이 나올지 몰라요', fear: '적을 겁줘 쫓아낸다', mark: '표식을 붙여 모두가 더 아프게', weaken: '적의 공격력을 낮춘다',
  stack: '쓰러뜨릴수록 강해진다', snipe: '가장 튼튼한 적을 저격 (치명타)', fortune: '금화로 잡으면 코인이 더', shred: '방어를 벗겨 낸다',
  bite: '덩치 큰 적에게 강하다', antiair: '나는 적에게 3배', slam: '가장 몰린 곳을 쾅', aura: '꿰뚫는 음표 · 모두 공격력 +8%', guard: '받는 피해 감소 · 밀쳐내기',
};
const skillDesc = (c: CatDef) => KIND_DESC[c.weapon.kind] ?? ARCHE_DESC[AR(c)];
/** 스킬 모양 → 이펙트 그림 */
const FX_IMG: Record<string, string> = {
  paw: 'bigpaw', yarn: 'hairball', scratch: 'claw', wheel: 'wheel', bell: 'bell', groom: 'heal', feather: 'feather', butt: 'crash', claws: 'claw',
  notes: 'notes', bigpaw: 'bigpaw', laser: 'laser', churu: 'jelly', zap: 'zap', pounce: 'pounce', mousetoy: 'mouse', cushion: 'ring', water: 'splash',
  hairball: 'hairball', shadow: 'shadow', file: 'file', swatter: 'swat', howl: 'quake', whirl: 'whirl', coin: 'coin', sheep: 'sheep', jack: 'jack',
  dryer: 'gust', sand: 'sand', blanket: 'heat', chomp: 'chomp', kibble: 'kibble', pawstamp: 'stamp', bubble: 'bubble', tail: 'tail', whistle: 'notes',
  cup: 'splash', bowl: 'bowl', mane: 'mane',
};
/** 둘레를 도는 물건: 스크래처 방패 · 마법 쿠션 */
const ORB_COL: Record<string, string> = { scratchpost: '#fff3d6', cushion: '#ff9fdc' };
const orbImg = (c: CatDef) => (c.weapon.fx === 'scratchpost' ? surv('fx2-shield') : c.weapon.fx === 'cushion' ? surv('fx2-cushion') : fxImg(c));
/** 오른쪽을 보고 그려진 그림은 덜 돌린다 (나머지는 위를 보고 그려짐) */
const SHOT_ROT: Record<string, number> = { bigpaw: 0.25, jelly: 0.25, bell: 0.4, mouse: 0, pounce: 0.2 };
const fxId = (c: CatDef) => `fx-${FX_IMG[c.weapon.fx] ?? 'spark'}`;
const fxImg = (c: CatDef) => getWorld(fxId(c));

// ── 상태 ──
interface Mob extends Enemy { clean?: boolean; dotBy?: string; burnT?: number; burnD?: number; psnT?: number; psnD?: number; iceN?: number; frz?: number; ccT?: number; ccN?: number; dotAcc?: number; final?: boolean; patT?: number; tele?: { a: number; t: number }; vx: number; vy: number; touch: number; flee?: boolean; boss?: boolean; champ?: boolean; rushv?: { vx: number; vy: number; life: number }; hitCd: Map<number, number>; fearT?: number; weakT?: number; markT?: number; shredT?: number; zzz?: boolean; bubT?: number; bubD?: number; bubBy?: Pal }
interface Hazard { x: number; y: number; r: number; t: number; delay: number; dmg?: number }
interface EShot { x: number; y: number; vx: number; vy: number; life: number; dmg: number; img: string; size: number; web?: boolean; rot: number }
interface Lane { x: number; y: number; a: number; w: number; t: number; vac?: boolean }
interface Pal { br?: 'a' | 'b'; el?: Elem; evo?: boolean; cat: CatDef; lv: number; cd: number; x: number; y: number; face: number; swing: number; ang: number; kills: number; fireN?: number; echo?: number; src?: Pal }
interface Shot { x: number; y: number; vx: number; vy: number; life: number; dmg: number; pierce: number; hit: Set<number>; owner: Pal; r: number; kind: 'shot' | 'boom' | 'kit' | 'shard' | 'pellet' | 'wheel'; t: number; ox?: number; oy?: number; split?: boolean; knock: number; img?: string; bomb?: number }
interface Pool { x: number; y: number; r: number; life: number; tick: number; dmg: number; owner: Pal; slow: number; trap?: boolean; seed: number; max: number; vortex?: boolean; burst?: number }
interface Ring { x: number; y: number; r: number; max: number; t: number; color: string; img: HTMLImageElement | null; puff?: boolean }
interface Beam { x: number; y: number; a: number; len: number; w: number; t: number; evo: boolean }
interface Bolt { pts: { x: number; y: number }[]; t: number; gold: boolean; seed: number }
interface Drop { x: number; y: number; t: number; x2: number; y2: number; r: number; dmg: number; owner: Pal; fall?: boolean; item?: string }
interface Gem { x: number; y: number; v: number; pull: boolean; kind: 'xp' | 'heal' | 'magnet' | 'chest' | 'bomb' | 'bell' | Elem }
interface Pop { img?: HTMLImageElement | null; name: string; x: number; y: number; t: number; life: number; size: number; grow: number; follow?: boolean; rise?: number }
interface Spark { x: number; y: number; vx: number; vy: number; t: number; life: number; color: string; size: number }
interface Float { x: number; y: number; text: string; t: number; color: string; size: number }
interface Card { kind: 'new' | 'up' | 'passive' | 'heal' | 'tree' | 'path' | 'limit' | 'relic'; id: string; title: string; desc: string; tag: string; color: string }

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
let dashT = 0, dashCd = 0, dashDx = 1, dashDy = 0, ult = 0, combo = 0, comboT = 0, comboBest = 0;
const ULT_NEED = 90, DASH_CD = 2.2;
let dashN = 1, dashSp = 3.4, slipX = 0, slipY = 0;
const runStat: Record<string, number> = {};
/** 판 규칙 배율 (오늘의 도전·갈림길) */
const MOD0 = { hp: 1, spawn: 1, dmg: 1, xp: 1, gold: 1, hpMax: 1, solo: false, spd: 1, cd: 1, coin: 1 };
const mod = { ...MOD0 };
let relicMode = false;
let nextChamp = 50, stopT = 0, lastStop = 0, flashT = 0, nextQuest = 55, nextPath = Infinity, pathMode = false, synKeys = '';
let quest: { kind: 'kill' | 'nohit' | 'combo'; goal: number; base: number; life: number; max: number } | null = null;
/** 태어나서 첫 판: 안내를 줄이고, 움직이기 전에는 다치지 않고, 필살기를 일찍 써 본다 */
const firstRun = () => !AUTO && !simOn && !benchOn && (meta.runs ?? 0) === 0;
let movedT = 0, ultUsed = false;
let dayRule = ''; // 이번 판에 걸린 '오늘의 도전' 규칙 이름
const isDaily = () => stage.id === 'daily';
let state: 'lobby' | 'play' | 'pick' | 'pause' | 'over' | 'chest' | 'revive' | 'more' = 'lobby';
/** 10분을 버틴 뒤 계속하는 연장전 */
let overT = false, quitRun = false, overTimer = 0;
/** 고양이별로 준 피해 (결과 화면 막대). by 없이 들어가는 피해(할퀴기·화상)는 creditId 로 주인을 알려 준다 */
let dealt: Record<string, number> = {}, creditId = '';
/** 보스를 잡는 순간 느려지는 연출 (남은 실제 시간) */
let slowMo = 0, evoSnd = 0, critSnd = 0, critFx = 0, earlyN = 0;
/** 광고 보고 부활: 판마다 한 번 (포털에서만) */
let adRev = false, reviveAt = 0, reviving = false;
let t = 0, kills = 0, level = 1, xp = 0, uid = 1;
let px = 0, py = 0, hp = 100, hpMax = 100, face = 1, hurtT = 0, walkT = 0, moving = false;
let team: Pal[] = [];
let mobs: Mob[] = [], shots: Shot[] = [], pools: Pool[] = [], rings: Ring[] = [], beams: Beam[] = [], bolts: Bolt[] = [], drops: Drop[] = [];
let gems: Gem[] = [], sparks: Spark[] = [], floats: Float[] = [], pops: Pop[] = [];
let shieldT = 0, buffEl: Elem | null = null, buffT = 0, clearT = 0, finalOut = false, treeMode = false;
let bossAt: number[] = [];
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
  luck: { name: '행운의 방울', icon: '🍀', desc: '새로 뽑기 +1 · 빼기 +1', max: 3, cost: 70 },
  revive: { name: '아홉 목숨', icon: '💖', desc: '쓰러지면 한 번 다시 일어나요', max: 1, cost: 250 },
};
type Prog = { key: string; s: Record<string, number>; got: string[] };
type Meta = { coins: number; up: Record<string, number>; st: Record<string, number>; seen?: boolean; intro?: string[]; cats?: string[]; dex?: Record<string, number>; dexTotal?: number; day?: Prog; week?: Prog; daily?: { key: string; best: number; n: number }; lead?: string; diff?: number; runs?: number; train?: Record<string, number>; snack?: Record<string, boolean>; life?: Record<string, number>; ach?: Record<string, number>; evo?: Record<string, number>; relic?: Record<string, number>; fuse?: Record<string, number> };
function loadMeta(): Meta { try { const m = JSON.parse(store.getItem('nyang-surv-meta') ?? '') as Meta; if (m && typeof m.coins === 'number') return { ...m, up: m.up ?? {}, st: m.st ?? {} }; } catch { /* 처음 */ } return { coins: 0, up: {}, st: {} }; }
const meta = loadMeta();
const saveMeta = () => { try { store.setItem('nyang-surv-meta', JSON.stringify(meta)); } catch { /* 저장 불가 */ } };
const mu = (k: string) => meta.up[k] ?? 0;
/** 고양이 훈련: 강화·해금을 다 하고도 코인을 쓸 곳. 고양이마다 따로, 한 단계에 공격력 +4% */
const TRAIN = { max: 10, per: 0.04, cost: 80 };
const trainLv = (id: string) => meta.train?.[id] ?? 0;
const trainCost = (id: string) => TRAIN.cost * (trainLv(id) + 1);
/** 출동 간식: 사 두면 다음 판에 저절로 쓰인다 */
const SNACKS: Record<string, { name: string; icon: string; desc: string; cost: number }> = {
  chest: { name: '보물 간식', icon: '🎁', desc: '보물 상자 1개를 갖고 시작', cost: 120 },
  friend: { name: '친구 간식', icon: '🐱', desc: '친구 고양이 1마리와 함께 시작', cost: 160 },
  life: { name: '목숨 간식', icon: '💖', desc: '쓰러져도 한 번 더 일어나요', cost: 220 },
};

/** 위험도: 영구 강화를 산 만큼 적도 세진다 (다 사고 나면 보통이 너무 쉬워지는 걸 막음). 대신 코인을 더 준다 */
const TH = { hp: 0.7, atk: 0.7, n: 0.25, coin: 0.3 };
/** 뒤쪽 방은 원래 강화가 있어야 깨는 난이도라 덜 건다 (현관이 가장 크고 다락방은 0) */
const threat = (st: Stage = stage) => Math.min(1, (mu('power') + mu('hp') + mu('speed') + mu('xp')) / 20) * (st.id === 'endless' ? 0.6 : [1.3, 0.8, 0.6, 0.4, 0.2][st.diff] ?? 0);
/** 압박: 적이 내 곁에 못 오는 시간이 길어지면 차오르고(적이 단단하고 빨라짐), 맞거나 체력이 낮으면 바로 풀린다 */
const HEAT = { on: 1, up: 1 / 14, hurt: 0.2, hp: 1.6, spd: 0.4, n: 0.3, near: 120, cap: 6 };
/** 방 장치 켜기 · 초반 쥐 떼가 나오는 마지막 방(뒤쪽 방은 이미 빡빡해서 뺀다). 시험 때 바꿔 볼 수 있다 (ot=1: 시뮬레이션도 연장전까지) */
const NEWB = { gim: 1, early: 2, ot: 0, relic: 1, fuse: 1, dash: 0 };
let heat = 0, calmT = 0;
/** 압박이 찰수록 적이 덜 밀려난다 (밀쳐내기만으로 아무도 못 다가오는 걸 막는다) */
const heavy = () => 1 / (1 + 0.4 * heat);
function tickHeat(dt: number): void {
  if (!HEAT.on || benchOn) return;
  // 초반에는 안 걸리고, 시간이 갈수록 더 세게 걸릴 수 있다
  const cap = Math.max(0, Math.min(HEAT.cap, (t - 60) / 90));
  const near = mobs.some((m) => !m.dead && !m.flee && Math.hypot(m.x - px, m.y - py) < HEAT.near);
  calmT = near ? 0 : calmT + dt;
  if (hp < hpMax * 0.4) heat -= dt * (0.4 + heat * 0.25);
  else if (calmT > 1.5 && hp > hpMax * 0.6) heat += dt * HEAT.up;
  heat = Math.max(0, Math.min(cap, heat));
}
/** 다 키운 뒤에도 고를 게 있게: 끝없이 쌓이는 한계 돌파 + 얻는 만큼 위험해지는 내기 */
let lim: Record<string, number> = {};
const LIMITS: Record<string, { title: string; desc: string; bet?: boolean }> = {
  dmg: { title: '⚔️ 한계 돌파: 공격', desc: '모든 고양이 공격력 +8%' },
  cd: { title: '⏱️ 한계 돌파: 속도', desc: '공격 간격 -4%' },
  area: { title: '🌀 한계 돌파: 범위', desc: '스킬 범위 +6%' },
  hp: { title: '❤️ 한계 돌파: 체력', desc: '최대 체력 +25, 바로 25 회복' },
  taunt: { title: '🎲 내기: 도발', desc: '적이 20% 더 몰려오고, 이번 판 코인 +20%', bet: true },
  glass: { title: '🎲 내기: 유리 발톱', desc: '공격력 +25%, 최대 체력 -15%', bet: true },
  hunt: { title: '🎲 내기: 정예 사냥', desc: '정예 2마리가 바로 나와요. 잡으면 보물 상자', bet: true },
};
function applyLimit(id: string): void {
  lim[id] = (lim[id] ?? 0) + 1;
  if (id === 'hp') { hpMax += 25; hp = Math.min(hpMax, hp + 25); }
  else if (id === 'taunt') { mod.spawn *= 1.2; mod.coin *= 1.2; }
  else if (id === 'glass') { hpMax = Math.max(40, Math.round(hpMax * 0.85)); hp = Math.min(hp, hpMax); }
  else if (id === 'hunt') { const ks = pool().filter((x) => !isRanged(ENEMIES[x])); for (let i = 0; i < 2 && ks.length; i++) { const p = edgePoint(), m = spawnMob(ks[Math.floor(Math.random() * ks.length)], p.x, p.y, 12 + t / 30); m.champ = true; m.atk *= 1.8; } }
}
const P = {
  speed: () => S.playerSpeed * (1 + 0.1 * (pas.speed ?? 0) + 0.04 * mu('speed')) * (webT > 0 ? 0.5 : 1) * mod.spd * (rel.big ? 0.92 : 1),
  // 처음 두 판은 첫 카드가 나올 때까지 보석이 멀리서도 날아온다 (첫 재미가 늦지 않게)
  magnet: () => (level === 1 && t > 4 && !simOn && !benchOn && (meta.runs ?? 0) < 2 ? 5 : 1) * (rel.hungry ? 0.3 : 1) * S.pickup * (1 + 0.35 * (pas.magnet ?? 0) + 0.12 * mu('magnet')),
  dmg: () => relDmg() * (1 + 0.12 * (pas.power ?? 0) + 0.06 * mu('power') + (teamKind('aura') ? 0.08 : 0) + 0.08 * (lim.dmg ?? 0) + 0.25 * (lim.glass ?? 0)),
  cd: () => Math.pow(0.93, pas.haste ?? 0) * Math.max(0.6, Math.pow(0.96, lim.cd ?? 0)),
  area: () => 1 + 0.12 * (pas.area ?? 0) + 0.06 * Math.min(8, lim.area ?? 0),
  regen: () => (rel.vamp ? 0 : 0.6 * (pas.regen ?? 0)),
};
function teamKind(k: string): boolean { for (const p of team) if (p.cat.weapon.kind === k) return true; return false; }
/** 첫 카드 두 장은 빨리 나오게 */
const xpNeed = (lv: number) => (lv === 1 ? 4 : lv === 2 ? 10 : Math.round(3 + lv * 3.4 + Math.pow(lv, 2.05)));

// ── 서바이버 전용 그림 (public/art/world/surv, front-b) ──
const SIMG = new Map<string, HTMLImageElement>();
const ready = new WeakSet<HTMLImageElement>();
function sImg(path: string): HTMLImageElement | null {
  let im = SIMG.get(path);
  if (!im) { im = new Image(); im.decoding = 'async'; im.src = `art/world/${path}.webp?v=${ART_V}`; SIMG.set(path, im); }
  if (ready.has(im)) return im;
  if (im.complete && im.naturalWidth) { ready.add(im); return im; }
  return null;
}
const SURV = ['ic-hp', 'ic-power', 'ic-speed', 'ic-magnet', 'ic-haste', 'ic-area', 'ic-regen', 'ic-reroll', 'fx3-beam', 'fx3-beam2', 'fx3-bolt', 'fx3-bolt2', 'fx3-hit-violet', 'fx3-hit-rainbow', 'fx3-hit-blue', 'fx3-hit-gold', 'fx3-paw', 'fx3-flame', 'fx4-drop', 'fx4-fire', 'fx4-drop-g', 'evo-cone', 'ter-puddle', 'fx2-shield', 'fx2-cushion', 'fx2-lure', 'fx2-mouse', 'fx2-mat', 'fx2-wind', 'fx2-hit', 'fx2-crit', 'fx2-paw', 'fx2-crater', 'fx2-print', 'fx2-dust', 'gem1', 'gem2', 'gem3', 'gem4', 'churu', 'magnet', 'chest', 'chest-open', 'bomb', 'bell', 'crown', 'floor-wood', 'floor-entrance', 'floor-kitchen', 'floor-bathroom', 'floor-garden', 'floor-attic',
  'fx-levelup', 'fx-heal', 'fx-magnet', 'fx-shock', 'fx-poof', 'fx-reward'];
for (const n of SURV) sImg(`surv/${n}`);
sImg('fx/dome');
const surv = (n: string) => sImg(`surv/${n}`);
/** 이모지 대신 쓰는 아이콘 그림. 표에 없는 이모지는 그대로 글자로 나온다 */
const ICO: Record<string, string> = { '❤️': 'ic-hp', '🗡️': 'ic-power', '⚔️': 'ic-power', '👟': 'ic-speed', '🧲': 'ic-magnet', '⏱️': 'ic-haste', '🐾': 'ic-area', '✨': 'ic-regen', '📚': 'ic-xp', '🍀': 'ic-luck', '💖': 'ic-revive', '🐱': 'ic-friend', '🔄': 'ic-reroll', '🎁': 'chest' };
const icoH = (e: string) => (ICO[e] ? `<img class="icpic" src="art/world/surv/${ICO[e]}.webp?v=${ART_V}" alt="">` : e);
/** 캔버스에 아이콘 (z = 긴 변). 그림이 없으면 이모지 */
function icoC(e: string, x: number, y: number, z: number): void {
  const im = ICO[e] ? surv(ICO[e]) : null;
  if (!im) { txt(e, x, y, z * 0.72, '#000', 'rgba(0,0,0,0)'); return; }
  const k = z / Math.max(im.naturalWidth, im.naturalHeight), w = im.naturalWidth * k, h = im.naturalHeight * k;
  ctx.drawImage(im, x - w / 2, y - h / 2, w, h);
}
/** 폭발: 번쩍 → 불덩이 → 튀는 돌 → 피어오르는 연기 → 그을음. fire=false면 물건이 떨어져 깨지는 모습 */
interface Boom { x: number; y: number; r: number; t: number; seed: number; fire: boolean }
let booms: Boom[] = [];
function explode(x: number, y: number, r: number, wait = 0, fire = true): void {
  if (simOn) return;
  if (booms.length > 22) booms.shift();
  booms.push({ x, y, r, t: -wait, seed: Math.random() * 100, fire });
}
const BOOM_LIFE = 1.15;
let crater: HTMLCanvasElement | null = null;
/** 그을음이 바닥 색에 스며들게: 곱하기 합성 대신, 어두운 만큼만 진한 반투명 그림으로 미리 바꿔 둔다 */
function craterPic(src: HTMLImageElement): HTMLCanvasElement {
  if (crater) return crater;
  const c = document.createElement('canvas'); c.width = src.naturalWidth; c.height = src.naturalHeight;
  const g = c.getContext('2d', { willReadFrequently: true })!; g.drawImage(src, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height), p = d.data, base = [195, 170, 140];
  for (let i = 0; i < p.length; i += 4) {
    const mn = Math.min(p[i], p[i + 1], p[i + 2]) / 255, a = 1 - mn;
    for (let k = 0; k < 3; k++) p[i + k] = a > 0.004 ? (base[k] * (p[i + k] / 255 - mn)) / a : 0;
    p[i + 3] *= a;
  }
  g.putImageData(d, 0, 0); fixed.add(c); crater = c;
  return c;
}
function drawScorch(): void {
  const src = surv('fx2-crater'); if (!src || (!booms.length && !stomps.length)) return;
  const im = craterPic(src);
  const put = (x: number, y: number, w: number, o: number) => { const h = (w * im.height) / im.width; ctx.globalAlpha = o; ctx.drawImage(im, x - w / 2, y - h / 2, w, h); };
  ctx.save();
  for (const b of booms) if (b.t > 0.05) put(b.x, b.y, b.r * 1.7, 0.9 * Math.min(1, (BOOM_LIFE - b.t) * 2.5));
  for (const q of stomps) if (q.t > STOMP) put(q.x, q.y + 14, 150, Math.min(1, (0.72 - q.t) * 5));
  ctx.restore();
}
function drawBooms(): void {
  const put = (im: HTMLImageElement | HTMLCanvasElement | null, x: number, y: number, z: number, rot: number, al: number): void => {
    if (!im || al <= 0) return;
    const iw = im instanceof HTMLImageElement ? im.naturalWidth : im.width, ih = im instanceof HTMLImageElement ? im.naturalHeight : im.height, k = z / Math.max(iw, ih);
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.globalAlpha = Math.min(1, al); ctx.drawImage(im, (-iw * k) / 2, (-ih * k) / 2, iw * k, ih * k); ctx.restore();
  };
  const ease = (v: number): number => 1 - Math.pow(1 - Math.max(0, Math.min(1, v)), 3);
  const smoke = getWorld('fx-smoke'), poof = getWorld('fx-poof'), rock = surv('rock'), ball = getWorld('fx-boom'), blast = getWorld('fx-blast'), flash = getWorld('fx-flash'), crash = getWorld('fx-crash');
  for (const b of booms) {
    if (b.t < 0) continue;
    const { x, y, r, t: q, seed } = b, rnd = (i: number): number => hash(i, Math.floor(seed * 13));
    // 연기: 뒤에서 피어올라 위로 흩어진다
    for (let i = 0; i < 5; i += lite ? 2 : 1) {
      const u = (q - 0.1 - i * 0.03) / 0.85; if (u <= 0 || u >= 1) continue;
      const a = (i / 5) * Math.PI * 2 + seed;
      put(b.fire ? smoke : poof, x + Math.cos(a) * r * (0.3 + 0.5 * ease(u)), y + Math.sin(a) * r * 0.35 - r * (0.15 + 0.85 * u), r * (0.55 + 0.75 * ease(u)), (rnd(i) - 0.5) * 1.6 * u, 0.85 * (1 - u) * Math.min(1, u * 6));
    }
    if (b.fire) {
      // 작은 불덩이들이 옆에서 연달아 터진다
      for (let i = 0; i < 4; i++) { const u = (q - 0.04 - i * 0.045) / 0.3; if (u <= 0 || u >= 1) continue; const a = i * 1.7 + seed; put(ball, x + Math.cos(a) * r * 0.55, y + Math.sin(a) * r * 0.42 - r * 0.1, r * (0.45 + 0.65 * ease(u)), a, u < 0.55 ? 1 : (1 - u) / 0.45); }
      const u = q / 0.36; if (u < 1) put(blast, x, y - r * 0.12, r * (0.8 + 1.35 * ease(u * 1.5)), (rnd(9) - 0.5) * 0.5, u < 0.5 ? 1 : (1 - u) / 0.5);
      if (q < 0.1) put(tintFlash(flash), x, y, r * (1.6 + q * 9), seed, 1 - q / 0.1);
    } else { const u = q / 0.55; if (u < 1) put(crash, x, y - r * 0.15, r * (1.2 + 0.45 * ease(u * 2)), 0, u < 0.6 ? 1 : (1 - u) / 0.4); }
    // 튀는 돌: 포물선
    for (let i = 0; i < 8; i += lite + 1) { const u = q / (0.5 + rnd(i) * 0.25); if (u >= 1) continue; const a = (i / 8) * Math.PI * 2 + rnd(i + 20), d = r * (0.7 + rnd(i + 40) * 0.8) * u; put(rock, x + Math.cos(a) * d, y + Math.sin(a) * d * 0.55 - Math.sin(u * Math.PI) * r * (0.6 + rnd(i + 60) * 0.7), r * (0.12 + 0.13 * rnd(i + 80)), a + q * 14, u > 0.8 ? (1 - u) * 5 : 1); }
  }
  ctx.globalAlpha = 1;
}
// ── 튀는 효과: 그림 한 장을 크게 늘리지 않고, 작은 조각들이 솟고 튀고 떨어지게 한다 ──
type SprayK = 'water' | 'poison' | 'fire' | 'dust' | 'puff';
interface Spray { x: number; y: number; r: number; t: number; seed: number; k: SprayK }
let sprays: Spray[] = [];
const SPRAY_LIFE = 0.8;
function spray(k: SprayK, x: number, y: number, r: number, wait = 0): void {
  if (simOn) return;
  if (sprays.length > 26) sprays.shift();
  sprays.push({ k, x, y, r, t: -wait, seed: Math.random() * 100 });
}
/** 밑동(x, y)을 바닥에 붙인 채 그린다 */
function stand(im: HTMLImageElement | null, x: number, y: number, w: number, hk = 1, al = 1, flip = false): void {
  if (!im || al <= 0 || hk <= 0) return;
  const h = ((w * im.naturalHeight) / im.naturalWidth) * hk;
  ctx.globalAlpha = Math.min(1, al); ctx.save(); ctx.translate(x, y); if (flip) ctx.scale(-1, 1); ctx.drawImage(im, -w / 2, -h, w, h); ctx.restore();
}
/** 포물선으로 튀는 조각 n개. 물방울은 나는 쪽으로 머리를 돌린다 */
function fling(im: HTMLImageElement | null, q: Spray, n: number, sz: number, up: number, spin = false): void {
  if (!im) return;
  n = few(n);
  for (let i = 0; i < n; i++) {
    const a1 = hash(i, Math.floor(q.seed * 13)), a2 = hash(i + 40, Math.floor(q.seed * 13)), u = (q.t - a2 * 0.08) / (0.42 + a1 * 0.3);
    if (u <= 0 || u >= 1) continue;
    const a = ((i + a1 * 0.8) / n) * Math.PI * 2, d = q.r * (0.45 + 0.75 * a2) * u, H = q.r * up * (0.6 + 0.8 * a1);
    const x = q.x + Math.cos(a) * d, y = q.y + Math.sin(a) * d * 0.55 - Math.sin(u * Math.PI) * H;
    const vx = Math.cos(a) * q.r * 0.8, vy = Math.sin(a) * q.r * 0.45 - Math.cos(u * Math.PI) * Math.PI * H, w = sz * (0.65 + 0.6 * a2), h = (w * im.naturalHeight) / im.naturalWidth;
    ctx.save(); ctx.translate(x, y); ctx.rotate(spin ? q.seed + q.t * 9 + i : Math.atan2(vy, vx) - Math.PI / 2); ctx.globalAlpha = u > 0.8 ? (1 - u) * 5 : 1; ctx.drawImage(im, -w / 2, -h / 2, w, h); ctx.restore();
  }
}
/** 가운데에서 바깥으로 밀려나는 먼지·구름 */
function puffs(im: HTMLImageElement | null, q: Spray, n: number, sz: number, side: boolean): void {
  if (!im) return;
  n = few(n);
  for (let i = 0; i < n; i++) {
    const a1 = hash(i, Math.floor(q.seed * 17)), u = Math.min(1, q.t / (0.4 + a1 * 0.2)); if (u <= 0 || u >= 1) continue;
    const a = ((i + a1 * 0.6) / n) * Math.PI * 2, d = q.r * (0.3 + 0.7 * (1 - (1 - u) * (1 - u))), w = sz * (0.6 + 0.7 * u) * (0.8 + 0.4 * a1), h = (w * im.naturalHeight) / im.naturalWidth;
    ctx.save(); ctx.translate(q.x + Math.cos(a) * d, q.y + Math.sin(a) * d * 0.62 - 8 * u); if (side && Math.cos(a) < 0) ctx.scale(-1, 1); ctx.globalAlpha = 0.85 * (1 - u); ctx.drawImage(im, -w / 2, -h / 2, w, h); ctx.restore();
  }
}
/** 바닥에 남는 것 (적 아래에 깔린다) */
function drawSprayFloor(): void {
  const pud = surv('ter-puddle'); if (!pud) return;
  for (const q of sprays) if (q.k === 'water' && q.t > 0) {
    const w = q.r * 1.7 * Math.min(1, 0.35 + q.t * 3), h = (w * pud.naturalHeight) / pud.naturalWidth;
    ctx.globalAlpha = 0.8 * Math.min(1, (SPRAY_LIFE - q.t) * 3); ctx.drawImage(pud, q.x - w / 2, q.y - h / 2, w, h);
  }
  ctx.globalAlpha = 1;
}
function drawSprays(now: number): void {
  for (const q of sprays) {
    if (q.t < 0) continue;
    if (q.k === 'water') {
      // 물기둥: 바닥에서 솟았다가 제 무게로 꺼진다. 큰 것 하나와 옆에서 조금 늦게 솟는 작은 것 둘
      const im = surv('evo-cone'), one = (dx: number, dy: number, w: number, wait: number, fl: boolean): void => { const u = (q.t - wait) / 0.5; if (u > 0 && u < 1) stand(im, q.x + dx, q.y + dy, w * (0.72 + 0.4 * u), Math.pow(Math.sin(Math.PI * Math.min(1, 0.12 + u * 0.88)), 0.75), u > 0.7 ? (1 - u) / 0.3 : 1, fl); };
      const w = Math.min(132, q.r * 1.05);
      if (q.r > 50) { one(-q.r * 0.5, -q.r * 0.12, w * 0.58, 0.08, true); one(q.r * 0.52, -q.r * 0.05, w * 0.52, 0.13, false); }
      one(0, q.r * 0.14, w, 0, false);
      fling(surv('fx4-drop'), q, Math.max(5, Math.min(13, Math.round(q.r / 8))), Math.min(17, 8 + q.r * 0.08), 0.75);
    } else if (q.k === 'poison') {
      fling(surv('fx4-drop-g'), q, Math.max(5, Math.min(12, Math.round(q.r / 9))), Math.min(17, 8 + q.r * 0.08), 0.7);
    } else if (q.k === 'fire') {
      const fl = surv('fx4-fire'), n = few(Math.max(6, Math.round(q.r / 9)));
      for (let i = 0; i < n; i++) { const h1 = hash(i, Math.floor(q.seed * 11)), u = (q.t - h1 * 0.12) / 0.6; if (u <= 0 || u >= 1) continue; const a = ((i + h1) / n) * Math.PI * 2, d = q.r * (0.25 + 0.7 * Math.sqrt(u)); stand(fl, q.x + Math.cos(a) * d, q.y + Math.sin(a) * d * 0.6 + 10, 26 * (0.7 + 0.6 * h1), (0.35 + 0.75 * Math.sin(Math.PI * u)) * (1 + 0.15 * Math.sin(now * 17 + i * 2)), u > 0.6 ? (1 - u) / 0.4 : 1, i % 2 === 0); }
    } else if (q.k === 'dust') {
      puffs(surv('fx2-dust'), q, Math.max(7, Math.min(13, Math.round(q.r / 10))), 40, true);
      fling(surv('rock'), q, 7, 13, 0.45, true);
    } else puffs(getWorld('fx-poof'), q, Math.max(6, Math.min(11, Math.round(q.r / 12))), 34, false);
  }
  ctx.globalAlpha = 1;
}
const elImg = (k: Elem): HTMLImageElement | null => (k === 'fire' ? surv('fx4-fire') : null) ?? getWorld(EL[k].img);
const tintFlash = (im: HTMLImageElement | null): HTMLCanvasElement | null => (im ? tintCat(im, '#fffdf0') : null);
function pop(name: string, x: number, y: number, size: number, life = 0.45, grow = 0.3, follow = false, rise = 0): void {
  if (pops.length > 60) pops.shift();
  pops.push({ name, x, y, t: 0, life, size, grow, follow, rise });
}

// ── 화면 ──
function resize(): void {
  const w = window.innerWidth, h = window.innerHeight;
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
  canvas.style.width = `${w}px`; canvas.style.height = `${h}px`;
  scale = Math.min(w, h) / 560;
  VW = w / scale; VH = h / scale;
  setSpriteScale(dpr * scale);
  texts.clear();
}
window.addEventListener('resize', resize);

// ── 입력: 키보드 + 아무 데나 끌어서 움직이는 조이스틱 ──
const keys = new Set<string>();
declare const __ko: boolean;
const AUTO = new URLSearchParams(location.search).has('auto');
/** 시험용 서툰 자동 조종: 빨간 원·돌진 줄을 피하지 않는다 (사람 난이도 가늠용) */
const LAZY = new URLSearchParams(location.search).get('auto') === '2';
/** 누른 자리로 읽는다: 한글 자판·프랑스식 자판에서도 WASD 자리가 그대로 먹는다 */
const keyOf = (e: KeyboardEvent): string => (/^Key[A-Z]$/.test(e.code) ? e.code[3] : e.key).toLowerCase();
/** 마우스를 쓰는 기기 (안내 글을 키보드에 맞춘다) */
const MOUSE = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
window.addEventListener('keydown', (e) => {
  const k = keyOf(e);
  keys.add(k);
  // 방향키·스페이스가 게임을 담은 페이지를 같이 굴리지 않게
  if (lobby.hidden && (k.startsWith('arrow') || k === ' ')) e.preventDefault();
  if (state === 'pick' && ['1', '2', '3'].includes(e.key)) pickCard(+e.key - 1);
  if (state === 'pick' && k === 'r') reroll();
  if (state === 'pick' && k === 'x' && banishes > 0 && !plainCards()) banMode = !banMode;
  if (state === 'chest' && (e.key === ' ' || e.key === 'Enter')) closeChest();
  if (state === 'revive' && e.key === 'Enter') void adRevive();
  if (state === 'revive' && e.key === 'Escape') giveUp();
  if (e.key === 'Escape' || k === 'p') { if (state === 'play') { pauseGame(); return; } if (state === 'pause') { resumeGame(); return; } }
  // PC: 결과·이야기·홈에서 Enter나 Space로 바로 이어서 (쓰러지며 누르던 키로 넘어가지 않게 잠깐 기다린다)
  if (!lobby.hidden && !e.repeat && (e.key === 'Enter' || e.key === ' ') && performance.now() - lobbyAt > 700) {
    const go = lobby.querySelector<HTMLElement>('.story') ?? shell?.querySelector<HTMLElement>('.modal .big') ?? (shell?.querySelector('.modal') ? null : shell?.querySelector<HTMLElement>('#b-go'));
    if (go) { e.preventDefault(); go.click(); return; }
  }
  if (e.key === 'Escape' && !lobby.hidden && shell?.querySelector('.modal[data-close]')) { renderOver(); return; }
  if (state === 'play' && (e.key === ' ' || e.key === 'Shift')) { e.preventDefault(); doDash(); }
  if (state === 'play' && ['q', 'e'].includes(k)) doUlt();
});
window.addEventListener('keyup', (e) => keys.delete(keyOf(e)));
// 다른 곳을 누르면 떼는 신호가 오지 않는다 → 혼자 계속 걷지 않게
window.addEventListener('blur', () => keys.clear());
for (const ev of ['pointerdown', 'keydown', 'touchend'] as const) document.addEventListener(ev, () => sound.unlock(), { capture: true });
let stick: { id: number; bx: number; by: number; x: number; y: number } | null = null;
const toView = (e: PointerEvent) => ({ x: e.clientX / scale, y: e.clientY / scale });
canvas.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  const p = toView(e);
  if (state === 'pick') {
    const b = cardButtons();
    if (!treeMode && !plainCards() && inRect(b.reroll, p.x, p.y)) { reroll(); return; }
    if (!treeMode && !plainCards() && inRect(b.ban, p.x, p.y)) { if (banishes > 0) { banMode = !banMode; sound.play('click'); } return; }
    const i = cardAt(p.x, p.y); if (i >= 0) pickCard(i); return;
  }
  if (state === 'chest') { closeChest(); return; }
  if (state === 'revive') { const r = reviveRects(); if (inRect(r.yes, p.x, p.y)) void adRevive(); else if (inRect(r.no, p.x, p.y)) giveUp(); return; }
  if (state !== 'play') return;
  if (p.x > VW - 56 && p.y < 56) { pauseGame(); return; }
  const ab = actBtns();
  if (Math.hypot(p.x - ab.dash.x, p.y - ab.dash.y) < ab.dash.r + 6) { doDash(); return; }
  if (Math.hypot(p.x - ab.ult.x, p.y - ab.ult.y) < ab.ult.r + 6) { doUlt(); return; }
  stick = { id: e.pointerId, bx: p.x, by: p.y, x: p.x, y: p.y };
});
canvas.addEventListener('pointermove', (e) => { if (stick && stick.id === e.pointerId) { const p = toView(e); stick.x = p.x; stick.y = p.y; } });
const endStick = (e: PointerEvent) => { if (stick && stick.id === e.pointerId) stick = null; };
canvas.addEventListener('pointerup', endStick);
canvas.addEventListener('pointercancel', endStick);
document.addEventListener('visibilitychange', () => { if (document.hidden) pauseGame(); });

function moveDir(): { x: number; y: number } {
  if (simOn && t >= simStill) return { x: 0, y: 0 };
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
    if (!LAZY) for (const h of hazards) { const dx = px - h.x, dy = py - h.y, d = Math.hypot(dx, dy) || 1; if (d < h.r + 30) { ax += (dx / d) * 8; ay += (dy / d) * 8; } }
    if (!LAZY) for (const m of mobs) if (m.tele) { const ca = Math.cos(m.tele.a), sa = Math.sin(m.tele.a), rx = px - m.x, ry = py - m.y, al = rx * ca + ry * sa, pp = -rx * sa + ry * ca; if (al > -20 && al < 560 && Math.abs(pp) < 90) { const sg = pp >= 0 ? 1 : -1; ax += -sa * sg * 12; ay += ca * sg * 12; } }
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const b of terCell(Math.floor(px / TG) + i, Math.floor(py / TG) + j).boxes) {
      const qx = Math.max(b.x, Math.min(px, b.x + b.w)), qy = Math.max(b.y, Math.min(py, b.y + b.h)), dx = px - qx, dy = py - qy, d = Math.hypot(dx, dy) || 1;
      if (d < 60) { ax += (dx / d) * 3; ay += (dy / d) * 3; }
    }
    if (!LAZY) for (const g of gims) { if (g.k === 'dark') { ax -= ((px - g.x) / (Math.hypot(px - g.x, py - g.y) || 1)) * 2; ay -= ((py - g.y) / (Math.hypot(px - g.x, py - g.y) || 1)) * 2; continue; } const dx = px - g.x, dy = py - g.y, d = Math.hypot(dx, dy) || 1; if (g.k !== 'wave' && d < 100) { ax += (dx / d) * 7; ay += (dy / d) * 7; } }
    if (!LAZY && terAt(px, py) === 'slow') ay += 2;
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

// ── 지형: 칸마다 정해진 상자·웅덩이·반질 바닥·캣닢 밭·쓰레기 더미 ──
type TerKind = 'slow' | 'fast' | 'nip' | 'nest';
interface TBox { x: number; y: number; w: number; h: number }
interface TPatch { k: TerKind; x: number; y: number; rx: number; ry: number; seed: number }
const TG = 340;
/** 지형 그림 (public/art/world/surv/ter-*.webp). 그림이 없거나 못 불러온 지형은 맵에 나오지 않는다 */
const TER_ART: Record<TerKind | 'box', string> = { box: 'ter-box', slow: 'ter-puddle', fast: 'ter-slick', nip: 'ter-catnip', nest: 'ter-trash' };
/** 실제로 넣은 지형 그림 (그림을 받으면 여기에 이름을 더한다. 없는 파일은 아예 부르지 않는다: 404 오류 방지) */
const TER_HAVE = new Set<string>(['ter-box', 'ter-puddle', 'ter-slick', 'ter-catnip', 'ter-trash']);
for (const f of Object.values(TER_ART)) if (TER_HAVE.has(f)) sImg(`surv/${f}`);
const terArt = (k: TerKind | 'box') => (TER_HAVE.has(TER_ART[k]) ? surv(TER_ART[k]) : null);
const TER: Record<TerKind | 'box', { name: string; icon: string; desc: string }> = {
  box: { name: '상자', icon: '📦', desc: '적과 적의 총알을 막아요. 돌진하던 보스가 부딪히면 기절!' },
  slow: { name: '물웅덩이', icon: '💧', desc: '안에서는 모두 느려져요. 적을 끌어들여요' },
  fast: { name: '반질반질 바닥', icon: '✨', desc: '안에서는 모두 빨라져요. 도망칠 때 딱!' },
  nip: { name: '캣닢 밭', icon: '🌿', desc: '안에 서 있으면 공격력 +30%, 체력이 차올라요' },
  nest: { name: '쓰레기 더미', icon: '🗑️', desc: '안에 있는 적은 피해를 덜 받고 빨라져요' },
};
/** 방마다 지형 성격: 욕실은 웅덩이, 부엌은 반질 바닥, 정원은 캣닢, 다락방은 상자·쓰레기 */
const TER_BIAS: Record<string, Partial<Record<TerKind | 'box', number>>> = {
  living: { nip: 0.02, box: 0.03 }, kitchen: { fast: 0.06 }, bathroom: { slow: 0.08 }, garden: { nip: 0.05, slow: 0.02 }, attic: { box: 0.08, nest: 0.03 },
};
const terCache = new Map<number, { boxes: TBox[]; patches: TPatch[] }>();
let terSeed = 0, terFx = 0;
const terSeen = new Set<string>();
function terReset(): void {
  terCache.clear(); terSeen.clear(); terFx = 0;
  terSeed = [...stage.id].reduce((a, c) => a + c.charCodeAt(0), 0) * 0.37 + (isDaily() ? new Date().getDate() * 1.9 : 0);
}
function terCell(gx: number, gy: number): { boxes: TBox[]; patches: TPatch[] } {
  const key = gx * 92821 + gy;
  let c = terCache.get(key); if (c) return c;
  if (terCache.size > 3000) terCache.clear();
  c = { boxes: [], patches: [] };
  terCache.set(key, c);
  const h = (n: number) => hash(gx * 3.7 + n * 13.1 + terSeed, gy * 5.3 - n * 7.7 + terSeed * 0.5);
  const cx = gx * TG, cy = gy * TG;
  if (Math.hypot(cx + TG / 2, cy + TG / 2) < 430) return c; // 시작 자리는 비워 둔다
  const b = TER_BIAS[stage.id] ?? {};
  const on = (k: TerKind | 'box') => (terArt(k) ? 1 : 0);
  const pBox = (0.19 + (b.box ?? 0)) * on('box'), pSlow = (0.08 + (b.slow ?? 0)) * on('slow'), pFast = (0.05 + (b.fast ?? 0)) * on('fast'), pNip = (0.045 + (b.nip ?? 0)) * on('nip'), pNest = (0.025 + Math.min(4, stage.diff) * 0.01 + (b.nest ?? 0)) * on('nest');
  let r = h(1);
  const M = 62;
  if (r < pBox) {
    // 상자 1~3개를 가로나 세로로 붙여 놓는다 → 좁은 길목이 생긴다
    const n = 1 + Math.floor(h(2) * 3), horiz = h(3) < 0.5;
    const bw = 56 + h(4) * (n === 3 && horiz ? 14 : 40), bh = 48 + h(5) * (n === 3 && !horiz ? 12 : 30);
    const tw = horiz ? bw * n : bw, th = horiz ? bh : bh * n;
    const x = cx + M + h(6) * Math.max(0, TG - 2 * M - tw), y = cy + M + h(7) * Math.max(0, TG - 2 * M - th);
    for (let i = 0; i < n; i++) c.boxes.push({ x: horiz ? x + i * bw : x, y: horiz ? y : y + i * bh, w: bw - 3, h: bh - 3 });
    return c;
  }
  r -= pBox;
  const kinds: [TerKind, number][] = [['slow', pSlow], ['fast', pFast], ['nip', pNip], ['nest', pNest]];
  for (const [k, p] of kinds) {
    if (r < p) {
      const rx = 72 + h(8) * 30, ry = 52 + h(9) * 24;
      c.patches.push({ k, x: cx + 112 + h(10) * (TG - 224), y: cy + 90 + h(11) * (TG - 180), rx, ry, seed: h(12) * 100 });
      return c;
    }
    r -= p;
  }
  return c;
}
const terOf = (x: number, y: number) => terCell(Math.floor(x / TG), Math.floor(y / TG));
function terAt(x: number, y: number): TerKind | null {
  for (const p of terOf(x, y).patches) { const a = (x - p.x) / p.rx, b = (y - p.y) / p.ry; if (a * a + b * b < 1) return p.k; }
  return null;
}
function terBox(x: number, y: number): boolean {
  for (const b of terOf(x, y).boxes) if (x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h) return true;
  return false;
}
/** 원(x,y,r)을 상자 밖으로 밀어낸다 */
function terPush(x: number, y: number, r: number): { x: number; y: number; hit: boolean; nx: number; ny: number } {
  let hit = false, nx = 0, ny = 0;
  for (const b of terOf(x, y).boxes) {
    const qx = Math.max(b.x, Math.min(x, b.x + b.w)), qy = Math.max(b.y, Math.min(y, b.y + b.h));
    const dx = x - qx, dy = y - qy, d = Math.hypot(dx, dy);
    if (d >= r) continue;
    hit = true;
    if (d > 0.001) { nx = dx / d; ny = dy / d; x = qx + nx * r; y = qy + ny * r; }
    else {
      const l = x - b.x, rr = b.x + b.w - x, tp = y - b.y, bt = b.y + b.h - y, mn = Math.min(l, rr, tp, bt);
      if (mn === l) { nx = -1; ny = 0; x = b.x - r; } else if (mn === rr) { nx = 1; ny = 0; x = b.x + b.w + r; } else if (mn === tp) { nx = 0; ny = -1; y = b.y - r; } else { nx = 0; ny = 1; y = b.y + b.h + r; }
    }
  }
  return { x, y, hit, nx, ny };
}
function terSpd(x: number, y: number, mob: boolean): number {
  const k = terAt(x, y);
  return k === 'slow' ? (mob ? 0.5 : 0.72) : k === 'fast' ? 1.4 : k === 'nest' && mob ? 1.15 : 1;
}
const terDmg = (m: Mob) => { const k = terAt(m.x, m.y); return (terAt(px, py) === 'nip' ? 1.3 : 1) * (k === 'nest' ? 0.65 : k === 'slow' && inRoom('bathroom') ? 1.4 : 1); };
function terHint(k: TerKind | 'box'): void {
  if (terSeen.has(k) || banner.t > 0.3) return;
  terSeen.add(k);
  banner = { text: `${TER[k].icon} ${TER[k].name}: ${TER[k].desc}`, t: 2.8 };
}
function terPlayer(dt: number): void {
  if (dashT > 0) dashRoom();
  const r = terPush(px, py, 16); px = r.x; py = r.y;
  const k = terAt(px, py);
  if (k) terHint(k);
  if (!terSeen.has('box')) for (const b of terOf(px, py).boxes) if (Math.hypot(b.x + b.w / 2 - px, b.y + b.h / 2 - py) < 230) { terHint('box'); break; }
  if (k === 'nip') hp = Math.min(hpMax, hp + 3 * dt);
  terFx -= dt;
  if (k && terFx <= 0) {
    terFx = k === 'fast' ? 0.05 : 0.18;
    const col = k === 'slow' ? '#7cc4ff' : k === 'fast' ? '#ffffff' : k === 'nip' ? '#8fe36b' : '#b38ad6';
    sparks.push({ x: px + (Math.random() - 0.5) * 26, y: py + 4, vx: k === 'fast' ? -face * 90 : (Math.random() - 0.5) * 20, vy: k === 'nip' ? -50 : k === 'slow' ? -20 : 0, t: 0, life: 0.5, color: col, size: k === 'fast' ? 3 : 4 });
  }
}
/** 적이 상자에 막히면 모서리를 따라 미끄러지게 */
function terMobs(dt: number): void {
  for (const m of mobs) {
    if (m.dead) continue;
    const r = terPush(m.x, m.y, Math.min(46, m.def.size * 0.45));
    if (!r.hit) continue;
    m.x = r.x; m.y = r.y;
    if (m.stunT > 0) continue;
    let tx = -r.ny, ty = r.nx;
    const dot = (px - m.x) * tx + (py - m.y) * ty;
    if (dot < 0 || (Math.abs(dot) < 4 && m.uid % 2)) { tx = -tx; ty = -ty; }
    m.x += tx * 70 * dt; m.y += ty * 70 * dt;
  }
}
function drawPatches(cx: number, cy: number, now: number): void {
  for (let gx = Math.floor(cx / TG) - 1; gx <= Math.floor((cx + VW) / TG) + 1; gx++) for (let gy = Math.floor(cy / TG) - 1; gy <= Math.floor((cy + VH) / TG) + 1; gy++) {
    for (const p of terCell(gx, gy).patches) {
      const im = terArt(p.k);
      if (!im) continue;
      // 그림 비율은 그대로 두고 가로를 영역 폭에 맞춘다. 아래쪽을 영역 아래 끝에 맞춰 세운다 (캣닢만 살랑살랑)
      const sw = p.k === 'nip' ? 1 + Math.sin(now * 2 + p.seed) * 0.025 : 1;
      const w = p.rx * 2.3, h = w * (im.naturalHeight / im.naturalWidth);
      const bottom = p.y + Math.min(h / 2, p.ry * 1.1);
      ctx.save(); ctx.translate(p.x, bottom); ctx.scale(1, sw);
      ctx.drawImage(im, -w / 2, -h, w, h);
      ctx.restore();
    }
  }
}
function drawBoxes(cx: number, cy: number): void {
  const im = terArt('box');
  if (!im) return;
  for (let gx = Math.floor(cx / TG) - 1; gx <= Math.floor((cx + VW) / TG) + 1; gx++) for (let gy = Math.floor(cy / TG) - 1; gy <= Math.floor((cy + VH) / TG) + 1; gy++) {
    for (const b of terCell(gx, gy).boxes) {
      // 부딪히는 칸(b)은 상자 바닥면. 그림은 위로 조금 솟게 (앞에서 내려다본 모습)
      const w = b.w + 10, h = w * (im.naturalHeight / im.naturalWidth);
      ctx.drawImage(im, b.x - 5, b.y + b.h + 6 - h, w, h);
    }
  }
}

// ── 방마다 다른 규칙: 거실 로봇청소기 · 부엌 불판 · 욕실 파도 · 정원 회오리 · 다락방 정전 ──
type GimKind = 'vac' | 'burn' | 'wave' | 'wind' | 'dark';
interface Gim { k: GimKind; x: number; y: number; a: number; t: number; life: number; cd: number; hit: Set<number>; seed: number }
const GIM: Record<GimKind, { name: string; icon: string; desc: string }> = {
  vac: { name: '로봇청소기', icon: '🤖', desc: '먼지 이는 길을 피해요! 쥐도 치이고, 보석을 모아 줘요' },
  burn: { name: '뜨거운 불판', icon: '🔥', desc: '달아오른 불판에서 나와요. 쥐를 끌어들이면 구워져요' },
  wave: { name: '목욕물 파도', icon: '🌊', desc: '파도가 모두를 한쪽으로 밀어요. 쥐 떼 쪽으로 밀리지 않게!' },
  wind: { name: '꽃잎 회오리', icon: '🌪️', desc: '돌아다니는 회오리를 피해요. 쥐는 날아가요' },
  dark: { name: '정전', icon: '🌑', desc: '고양이 등불을 주우면 불이 켜지고 쥐들이 깜짝 놀라요' },
};
const ROOM_GIM: Record<string, GimKind> = { living: 'vac', kitchen: 'burn', bathroom: 'wave', garden: 'wind', attic: 'dark' };
/** 새로 받은 그림 이름 (evo-*, gim-*). 받기 전에는 비슷한 그림으로 대신한다. 없는 파일은 부르지 않는다 */
const NEW_ART = new Set<string>(['evo-proj', 'evo-orbit', 'evo-pulse', 'evo-field', 'evo-beam', 'evo-chain', 'evo-lob', 'evo-boom', 'evo-cone', 'evo-summon', 'evo-strike', 'gim-burner', 'gim-burner-on', 'gim-wave', 'gim-lamp', 'gim-tornado']);
/** 각성 전용 그림(surv/awk-<고양이>.webp)이 있는 고양이. 없으면 평소 그림에 빛 테두리와 기운을 두른다 */
const newArt = (n: string, alt: string) => (NEW_ART.has(n) ? surv(n) : getWorld(alt));
let gims: Gim[] = [], nextGim = 40, lastGim = '', gimRoom = '';
const gimSeen = new Set<string>();
const vacSp = 340;
function spawnGim(k: GimKind): void {
  const R = Math.hypot(VW, VH) / 2, g = (x: number, y: number, a: number, t: number, life: number): void => { gims.push({ k, x, y, a, t, life, cd: 0, hit: new Set(), seed: Math.random() * 10 }); };
  if (k === 'vac') {
    const n = t > 240 ? 2 : 1;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, ox = i ? (Math.random() - 0.5) * 260 : 0, oy = i ? (Math.random() - 0.5) * 260 : 0;
      g(px + ox - Math.cos(a) * (R + 80), py + oy - Math.sin(a) * (R + 80), a, -1.6, (2 * R + 160) / vacSp);
      lanes.push({ x: px + ox, y: py + oy, a, w: 92, t: 0, vac: true });
    }
    sound.play('vacuum');
  } else if (k === 'burn') {
    const at: { x: number; y: number }[] = [], n = 5 + Math.floor(t / 120);
    for (let i = 0; i < 60 && at.length < n; i++) { const a = Math.random() * Math.PI * 2, d = Math.random() * R * 0.8, x = px + Math.cos(a) * d, y = py + Math.sin(a) * d; if (at.every((o) => Math.hypot(o.x - x, o.y - y) > 150)) at.push({ x, y }); }
    for (const o of at) g(o.x, o.y, 0, -1.6, 4);
    sound.play('wheel');
  } else if (k === 'wave') {
    const d = Math.random() < 0.5 ? 1 : -1;
    g(px - d * (VW / 2 + 130), py, d, -1.4, (VW + 420) / 320);
    sound.play('splash');
  } else if (k === 'wind') {
    const n = 2 + Math.floor(t / 200);
    for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2; g(px + Math.cos(a) * 330, py + Math.sin(a) * 330, a, -0.8, 11); }
    sound.play('throw');
  } else {
    const a = Math.random() * Math.PI * 2;
    g(px + Math.cos(a) * 230, py + Math.sin(a) * 230, 0, 0, 12);
    sound.play('discover');
  }
  banner = gimSeen.has(k) ? { text: `${GIM[k].icon} ${GIM[k].name}!`, t: 1.8 } : { text: `${GIM[k].icon} ${GIM[k].name}: ${GIM[k].desc}`, t: 3.6 };
  gimSeen.add(k);
}
function gimHurt(k: number): void { dmgSrc = 'gim'; hurtPlayer(hpMax * k); dmgSrc = 'melee'; }
function tickGim(dt: number): void {
  if (benchOn || !NEWB.gim) return;
  if (t >= nextGim && clearT <= 0) {
    nextGim = t + 24 + Math.random() * 10;
    const list = (Object.keys(GIM) as GimKind[]).filter((x) => x !== lastGim);
    const k = isEndless() ? list[Math.floor(Math.random() * list.length)] : ROOM_GIM[gimRoom];
    // 보스전에 어두워지면 예고가 안 보여서 불공평하다
    if (k && !(k === 'dark' && mobs.some((m) => m.boss && !m.dead))) { lastGim = k; spawnGim(k); }
  }
  const pw = 45 + tE() * 0.7;
  for (const g of gims) {
    g.t += dt; g.cd -= dt;
    if (g.t < 0) continue;
    if (g.k === 'vac') {
      g.x += Math.cos(g.a) * vacSp * dt; g.y += Math.sin(g.a) * vacSp * dt;
      for (const m of mobs) if (!m.dead && !g.hit.has(m.uid) && Math.hypot(m.x - g.x, m.y - g.y) < 46 + m.def.size * 0.4) { g.hit.add(m.uid); hurtMob(m, pw * 1.6, null, 46, g.x, g.y); }
      for (const o of gems) if (o.kind === 'xp' && !o.pull && Math.hypot(o.x - g.x, o.y - g.y) < 70) o.pull = true;
      if (g.cd <= 0 && Math.hypot(px - g.x, py - g.y) < 50) { g.cd = 1; gimHurt(0.12); }
    } else if (g.k === 'burn') {
      if (g.cd <= 0) {
        g.cd = 0.5;
        for (const m of inRange(g.x, g.y, 62)) hurtMob(m, pw * 0.5, null, 0, px, py, '#ffa24a');
        if (((px - g.x) / 60) ** 2 + ((py - g.y) / 40) ** 2 < 1) gimHurt(0.05);
      }
    } else if (g.k === 'wave') {
      g.x += g.a * 320 * dt;
      const inW = (x: number) => { const d = (g.x - x) * g.a; return d > -20 && d < 110; };
      for (const m of mobs) if (!m.dead && !m.boss && inW(m.x)) { m.x += g.a * 230 * dt; if (!g.hit.has(m.uid)) { g.hit.add(m.uid); hurtMob(m, pw * 0.7, null, 0); m.slowT = Math.max(m.slowT, 1.2); m.slowAmt = Math.max(m.slowAmt, 0.3); } }
      if (dashT <= 0 && inW(px)) px += g.a * 230 * dt;
    } else if (g.k === 'wind') {
      const a = Math.atan2(py - g.y, px - g.x) + Math.sin(g.t * 1.3 + g.seed) * 1.4;
      g.x += Math.cos(a) * 95 * dt; g.y += Math.sin(a) * 95 * dt;
      for (const m of mobs) { if (m.dead || m.boss) continue; const dx = g.x - m.x, dy = g.y - m.y, d = Math.hypot(dx, dy); if (d < 120 && d > 8) { const k = Math.min(d, 90 * dt); m.x += (dx / d) * k; m.y += (dy / d) * k; } }
      if (g.cd <= 0) {
        g.cd = 0.7;
        for (const m of inRange(g.x, g.y, 46)) hurtMob(m, pw * 0.7, null, 60, g.x, g.y);
        if (Math.hypot(px - g.x, py - g.y) < 42) { const b = Math.atan2(py - g.y, px - g.x); px += Math.cos(b) * 46; py += Math.sin(b) * 46; gimHurt(0.07); }
      }
    } else if (Math.hypot(px - g.x, py - g.y) < 46) {
      // 등불을 주웠다: 불이 켜지고 화면의 쥐가 깜짝 놀라 멈춘다
      g.life = 0; flashT = 0.25; sound.play('gacha');
      for (const m of mobs) if (!m.boss && onScreen(m)) stun(m, 1.6, false, true);
      floats.push({ x: px, y: py - 90, text: '💡 불이 켜졌어요!', t: 0, color: '#ffe14a', size: 20 });
      pop('fx-reward', 0, -30, 150, 0.7, 0.4, true);
    }
  }
  gims = gims.filter((g) => g.t < g.life);
}
/** 기름 바닥에 붙은 불 · 심지가 타는 폭탄 */
function drawFires(now: number): void {
  const fl = surv('fx3-flame');
  if (fl) for (const f of fires) {
    ctx.globalAlpha = Math.min(1, f.t * 2, (4.5 - f.t) * 5);
    for (const [ox, oy] of [[-0.3, -0.55], [0.35, -0.5], [-0.72, -0.12], [0.02, -0.08], [0.74, -0.05], [-0.4, 0.38], [0.36, 0.42], [0, 0.72]]) {
      const w = f.rx * 0.6 * (1 + 0.08 * Math.sin(now * 13 + ox * 9)), h = ((w * fl.naturalHeight) / fl.naturalWidth) * (1 + 0.16 * Math.sin(now * 10 + ox * 7 + oy * 5));
      ctx.drawImage(fl, f.x + ox * f.rx - w / 2, f.y + oy * f.ry + 12 - h, w, h);
    }
    ctx.globalAlpha = 1;
  }
  const bo = sImg('fx/fusebomb');
  if (bo) for (const f of fuses) {
    const k = 1 - f.t / f.max, z = (f.r > 100 ? 58 : 42) * (0.8 + 0.35 * k + 0.07 * Math.sin(f.t * 40)), h = (z * bo.naturalHeight) / bo.naturalWidth;
    ctx.drawImage(bo, f.x - z / 2, f.y + 10 - h, z, h);
  }
}
/** 바닥에 깔리는 것: 불판 */
function drawGimFloor(now: number): void {
  for (const g of gims) if (g.k === 'burn') {
    const hot = g.t >= 0, own = NEW_ART.has('gim-burner');
    const im = own ? surv(hot ? 'gim-burner-on' : 'gim-burner') : getWorld('fx-warn');
    ctx.globalAlpha = hot ? Math.min(1, (g.life - g.t) * 3) : 0.55 + 0.4 * Math.sin(now * 14);
    if (im) { const w = 132, h = (w * im.naturalHeight) / im.naturalWidth; ctx.drawImage(im, g.x - w / 2, g.y + 34 - h, w, h); }
    const fl = hot && !own ? getWorld('fx-heat') : null;
    if (fl) { const w = 104 * (1 + 0.05 * Math.sin(now * 17 + g.seed)), h = ((w * fl.naturalHeight) / fl.naturalWidth) * (1.1 + 0.14 * Math.sin(now * 11 + g.seed)); ctx.drawImage(fl, g.x - w / 2, g.y + 18 - h, w, h); }
    ctx.globalAlpha = 1;
  }
}
/** 서 있는 것: 청소기·회오리 (고양이·적과 앞뒤를 맞춘다) */
function gimActors(now: number): { y: number; f: () => void }[] {
  return gims.filter((g) => (g.k === 'vac' && g.t >= 0) || g.k === 'wind').map((g) => ({ y: g.y, f: () => {
    const vac = g.k === 'vac', im = vac ? getWorld('vacuum') : newArt('gim-tornado', 'fx-gust');
    if (!im) return;
    const w = vac ? 104 : 112, h = (w * im.naturalHeight) / im.naturalWidth;
    ctx.save(); ctx.translate(g.x, g.y + 24);
    ctx.globalAlpha = vac ? 1 : g.t < 0 ? 0.4 : Math.min(1, (g.life - g.t) * 2);
    if (vac) ctx.rotate(Math.sin(now * 20) * 0.04); else ctx.transform(1 + 0.08 * Math.sin(now * 12), 0, 0.12 * Math.sin(now * 6 + g.seed), 1, 0, 0);
    ctx.drawImage(im, -w / 2, -h, w, h);
    ctx.restore();
  } }));
}
/** 파도: 물보라 그림을 줄지어 세운다 */
function drawWave(cy: number, now: number): void {
  for (const g of gims) if (g.k === 'wave' && g.t >= 0) {
    const own = NEW_ART.has('gim-wave'), im = own ? surv('gim-wave') : getWorld('fx-splash');
    // 파도가 지나간 자리: 물웅덩이가 남았다가 옅어지고, 물이 퐁퐁 튄다
    const pud = surv('ter-puddle'), cone = surv('evo-cone');
    for (let y = Math.floor(cy / 62) * 62 - 62; y < cy + VH + 80; y += 62) for (let k = 0; k < 2; k++) {
      const e = hash(Math.floor(y / 62), k); if (k && e < 0.45) continue;
      const x = g.x - g.a * (46 + k * 62 + e * 40), w = 96 - k * 30 + e * 16;
      if (pud) { ctx.globalAlpha = 0.5 - k * 0.2; ctx.drawImage(pud, x - w / 2, y + e * 30 - w * 0.28, w, w * 0.56); }
      if (!k) { const u = (now * 1.7 + e * 5) % 1; stand(cone, x, y + e * 30 + 8, 46, Math.sin(Math.PI * u), 0.9, e > 0.5); }
    }
    ctx.globalAlpha = 1;
    if (im) for (let y = Math.floor(cy / 74) * 74 - 74; y < cy + VH + 120; y += 74) {
      const w = 118, h = (w * im.naturalHeight) / im.naturalWidth, x = g.x + Math.sin(now * 7 + y) * 9;
      ctx.save(); ctx.translate(x, y); if (own && g.a < 0) ctx.scale(-1, 1); if (!own) ctx.rotate(y); ctx.drawImage(im, -w / 2, -h / 2, w, h); ctx.restore();
    }
  }
}
/** 정전: 내 주위만 보인다. 등불은 어둠 위에서 빛난다 */
function drawDark(cx: number, cy: number, now: number): void {
  const g = gims.find((x) => x.k === 'dark'); if (!g) return;
  const k = Math.min(1, g.t * 2, (g.life - g.t) * 2);
  const rg = ctx.createRadialGradient(VW / 2, VH / 2, 90, VW / 2, VH / 2, 300); rg.addColorStop(0, 'rgba(10,6,30,0)'); rg.addColorStop(1, `rgba(10,6,30,${0.84 * k})`);
  ctx.fillStyle = rg; ctx.fillRect(0, 0, VW, VH);
  const x = Math.max(34, Math.min(VW - 34, g.x - cx)), y = Math.max(130, Math.min(VH - 60, g.y - cy)), im = newArt('gim-lamp', 'decor-lamp');
  const gl = ctx.createRadialGradient(x, y, 4, x, y, 74 + 8 * Math.sin(now * 5)); gl.addColorStop(0, 'rgba(255,226,120,0.85)'); gl.addColorStop(1, 'rgba(255,226,120,0)');
  ctx.fillStyle = gl; ctx.fillRect(x - 90, y - 90, 180, 180);
  if (im) { const w = 44, h = (w * im.naturalHeight) / im.naturalWidth; ctx.drawImage(im, x - w / 2, y - h / 2, w, h); }
}

// ── 밸런스 시뮬레이션 (?bench=1): 화면 없이 게임 루프를 그대로 빠르게 돌려 고양이별 피해를 잰다 ──
let simStill = Infinity, simOn = false, benchOn = false, benchMode: 'crowd' | 'boss' = 'crowd';
let benchDmg: Record<string, number> = {};
function benchRun(ids: string[], lv: number, secs: number, mode: 'crowd' | 'boss', seed: number): { per: Record<string, number>; total: number; mobs: number } {
  const rnd = Math.random, snd = sound.play;
  let z = (seed * 2654435761) >>> 0 || 1;
  Math.random = () => { z ^= z << 13; z >>>= 0; z ^= z >>> 17; z ^= z << 5; z >>>= 0; return z / 4294967296; };
  (sound as { play: (k: string) => void }).play = () => {};
  benchOn = true; benchMode = mode; benchDmg = {};
  let mobSum = 0;
  try {
    start(ids[0], STAGES[1]);
    runDiff = 1; Object.assign(mod, MOD0); mod.hp = 7;
    team = ids.map((k) => { const p = newPal(CAT_BY_ID[k]); p.lv = lv; return p; });
    bossAt = []; nextPath = Infinity; nextQuest = Infinity; nextGold = Infinity;
    t = mode === 'crowd' ? 200 : 0;
    if (mode === 'boss') { const b = spawnMob(stage.boss, px + 170, py); b.boss = true; b.hp = b.maxHp = 1e12; }
    const R0 = 260, w = S.playerSpeed / R0;
    for (let i = 0; i < secs * 60; i++) {
      // 실제처럼 원을 그리며 계속 움직인다 (가만히 서 있으면 주위 공격이 지나치게 유리)
      if (mode === 'crowd') { const a = (i / 60) * w; px = Math.cos(a) * R0 - R0; py = Math.sin(a) * R0; }
      update(1 / 60);
      hp = hpMax = 1e9; xp = 0; pendingLv = 0; cards = []; gems = []; state = 'play'; result = null; clearT = 0; quest = null;
      sparks = []; pops = []; floats = [];
      if (mode === 'boss') { mobs = mobs.filter((m) => m.boss); for (const m of mobs) { m.hp = m.maxHp = 1e12; m.dead = false; } }
      mobSum += mobs.length;
    }
  } finally { Math.random = rnd; (sound as { play: (k: string) => void }).play = snd; benchOn = false; state = 'lobby'; }
  const total = Object.values(benchDmg).reduce((a, b) => a + b, 0);
  return { per: { ...benchDmg }, total, mobs: mobSum / (secs * 60) };
}
/** 한 판 통째로 자동 플레이해 난이도를 잰다 (저장은 하지 않음). up: 영구 강화 0~1 */
function simRun(lead: string, si: number, diff: number, up: number, seed: number, picky = true, o: { want?: string[]; el?: string; ult?: boolean; still?: number; xp?: number } = {}): Record<string, unknown> {
  const rnd = Math.random, snd = sound.play, keepUp = meta.up, keepCats = meta.cats, keepSel = [stageSel, diffSel, leader] as const, keepDex = JSON.stringify([meta.dex ?? {}, meta.dexTotal ?? 0]);
  let z = (seed * 2654435761) >>> 0 || 1;
  Math.random = () => { z ^= z << 13; z >>>= 0; z ^= z >>> 17; z ^= z << 5; z >>>= 0; return z / 4294967296; };
  (sound as { play: (k: string) => void }).play = () => {};
  simOn = true;
  let lo = 1, lost = 0, l1 = 0; const per: number[] = [], nearN: number[] = [], heatN: number[] = [];
  try {
    meta.up = {}; for (const [k, u] of Object.entries(META_UP)) meta.up[k] = Math.round(u.max * up);
    stageSel = si; diffSel = diff; start(lead); runDiff = diff; simStill = o.still ?? Infinity; mod.xp *= o.xp ?? 1;
    const val = (c: Card) => (c.kind === 'tree' ? (o.el && c.id.endsWith(`|${o.el}`) ? 9 : 5) : c.kind === 'new' ? (o.want ? (o.want.includes(c.id) ? 20 : 0) : team.length < 4 ? 9 : 4) : c.kind === 'up' ? 6 + (team.find((p) => p.cat.id === c.id)?.lv ?? 0) * 0.3 : c.id === 'power' || c.id === 'haste' ? 7 : 5);
    for (let i = 0; i < 60 * 1500 && !result && t < stage.len + (NEWB.ot ? 1500 : 150); i++) {
      const h0 = hp;
      if (o.ult && ult >= ULT_NEED && state === 'play') doUlt();
      if (NEWB.dash && state === 'play' && dashN > 0 && nearest(px, py, 90)) doDash();
      if (state === 'play') update(1 / 60);
      else if (state === 'pick') { cardsAt = -1e9; let b = Math.floor(Math.random() * cards.length); if (picky) cards.forEach((c, k) => { if (val(c) > val(cards[b])) b = k; }); pickCard(b); }
      else if (state === 'chest') { if (chest) chest.t = 9; closeChest(); } else break;
      if (hp < h0) { lost += h0 - hp; const mi = Math.floor(t / 60); per[mi] = (per[mi] ?? 0) + (h0 - hp) / hpMax; }
      lo = Math.min(lo, hp / hpMax); if (t <= 60) l1 = level;
      if (state === 'play') { const mi = Math.floor(t / 60); if (mobs.some((m) => !m.dead && Math.hypot(m.x - px, m.y - py) < 120)) nearN[mi] = (nearN[mi] ?? 0) + 1; heatN[mi] = heat; }
      if (sparks.length > 50) sparks = []; if (pops.length > 50) pops = [];
    }
  } finally {
    Math.random = rnd; (sound as { play: (k: string) => void }).play = snd; simOn = false; state = 'lobby';
    meta.up = keepUp; meta.cats = keepCats; [stageSel, diffSel, leader] = keepSel; [meta.dex, meta.dexTotal] = JSON.parse(keepDex);
  }
  const fb = mobs.find((m) => m.final && !m.dead);
  return { r: result, over: Math.round(t - stage.len), boss: fb ? [Math.round(fb.hp), Math.round(fb.maxHp), Math.round(Math.hypot(fb.x - px, fb.y - py))] : null, nan: mobs.some((m) => !(m.hp === m.hp) || !(m.x === m.x)) || !(hp === hp) || !(px === px), t: Math.round(t), lo: Math.round(lo * 100), lost: Math.round((lost / hpMax) * 100), lv: level, l1, kills, rev: revives, rel: Object.keys(rel).join(','), fuse: Object.keys(fuseCd).join(','), near: Array.from(nearN, (x) => Math.round((x ?? 0) / 36)).join(','), heat: Array.from(heatN, (x) => Math.round((x ?? 0) * 10) / 10).join(','), per: per.map((x) => Math.round(x * 100)).join(',') };
}
if (new URLSearchParams(location.search).get('bench')) Object.assign(window, { __sim: simRun, __TH: TH, __HEAT: HEAT, __LATE: LATE, __NEWB: NEWB });
if (new URLSearchParams(location.search).get('bench')) (window as unknown as { __bench: typeof benchRun; __cats: string[] }).__bench = benchRun, (window as unknown as { __cats: string[] }).__cats = CATS.map((c) => c.id), (window as unknown as { __setBal: (b: Record<string, number>) => void }).__setBal = (b) => { BAL = b; };

// ── 시작 ──
function newPal(c: CatDef): Pal { sImg(`front-b/${c.id}`); awkCat(c.id); return { cat: c, lv: 1, cd: 0.5 + Math.random() * 0.5, x: px, y: py + 30, face: 1, swing: 0, ang: Math.random() * 6, kills: 0 }; }
/** 전투 그림(적·이펙트 등)을 다 받았나. 홈 화면은 이걸 기다리지 않고 먼저 뜬다 (첫 로딩을 가볍게) */
let artOK = false, artReady: Promise<void> = Promise.resolve();
let waitStart = false;
function showWait(on: boolean): void {
  let el = document.getElementById('sv-wait');
  if (on && !el) { el = document.createElement('div'); el.id = 'sv-wait'; el.textContent = '고양이들이 출동 준비 중…'; document.body.appendChild(el); }
  if (!on) el?.remove();
}
function start(id: string, st?: Stage): void {
  if (!artOK && !benchOn) { if (!waitStart) { waitStart = true; showWait(true); void artReady.then(() => { waitStart = false; showWait(false); start(id, st); }); } return; }
  if (!st) leader = id;
  stage = st ?? allStages()[stageSel] ?? STAGES[0];
  bossAt = isEndless() ? S.bossAt : S.bossAt.filter((b) => b < stage.len - 40);
  buffEl = null; buffT = 0; clearT = 0; finalOut = false; tiredSaid = false; lastRush = false; lim = {}; treeMode = false;
  runDiff = st ? 1 : diffOpen(stage, diffSel) ? diffSel : 1;
  Object.assign(mod, MOD0); dayRule = st ? dailyInfo().rule.name : ''; if (st) Object.assign(mod, dailyInfo().rule.m);
  nextChamp = 50; stopT = 0; flashT = 0; quest = null; nextQuest = 55; pathMode = false; synKeys = '';
  nextPath = isEndless() ? 180 : Math.round(stage.len * 0.5);
  resetPlay();
  dashT = 0; dashCd = 0; ult = 0; combo = 0; comboT = 0; comboBest = 0;
  for (const k of Object.keys(runStat)) delete runStat[k];
  overT = false; quitRun = false; dealt = {}; creditId = ''; slowMo = 0; evoSnd = 0; critSnd = 0; earlyN = 0; gims = []; nextGim = 40; lastGim = ''; gimSeen.clear(); gimRoom = st ? dailyInfo().room.id : stage.id; closeMenu(); window.clearTimeout(overTimer); if (!simOn && !benchOn) feat0 = featKeys();
  movedT = 0; ultUsed = false; if (firstRun() && !st) ult = ULT_NEED * 0.5;
  t = 0; gemAt = 0; clawCd = 0.4; heat = 0; calmT = 0; kills = 0; level = 1; xp = 0; px = 0; py = 0; face = 1; hurtT = 0; terReset(); lastFire = null;
  pas = {};
  hpMax = Math.round((S.playerHp + Math.round(CAT_BY_ID[id].hp / 20) + 12 * mu('hp')) * mod.hpMax); hp = hpMax;
  rerolls = 2 + mu('luck'); banishes = 1 + mu('luck'); banMode = false; banned.clear(); revives = mu('revive'); adRev = false; runCoins = 0; chest = null;
  team = [newPal(CAT_BY_ID[id])];
  // 시험용: ?auto=1&team=a,b,c 로 동료를 미리 데려간다
  if (AUTO) for (const k of (new URLSearchParams(location.search).get('team') ?? '').split(',')) if (CAT_BY_ID[k] && k !== id) { const np = newPal(CAT_BY_ID[k]); np.lv = 5; team.push(np); }
  mobs = []; shots = []; pools = []; rings = []; beams = []; bolts = []; drops = []; gems = []; sparks = []; floats = []; pops = []; sprays = []; shieldT = 0;
  cards = []; pendingLv = 0; spawnAcc = 0; nextRing = S.eventFirst; hazards = []; lanes = []; stomps = []; ultHit = 0; booms = []; rushT = 0; lastEvent = ''; eshots = []; webT = 0; shake = 0; nextGold = S.goldEvery; bossIdx = 0; result = null;
  nextGold = S.goldEvery * mod.gold;
  banner = { text: isEndless() ? `🐾 ${CAT_BY_ID[id].name} 출동! 10분을 버텨요` : `🐾 ${stage.name} 탈환 작전! ${stage.len / 60}분 버티면 방의 주인이 나와요`, t: 3.2 };
  if (st) banner = { text: `${dailyInfo().rule.name}: ${dailyInfo().rule.desc}`, t: 5 };
  const dbg = new URLSearchParams(location.search).get('t');
  if (dbg) t = +dbg;
  lobby.hidden = true; canvas.hidden = false;
  if (!st && !simOn && !benchOn && meta.snack) {
    const eat = meta.snack;
    if (eat.life) revives++;
    if (eat.friend) { const fr = CATS.filter((c) => owned(c.id) && c.id !== id); if (fr.length) team.push(newPal(fr[Math.floor(Math.random() * fr.length)])); }
    if (eat.chest) gems.push({ x: px + 60, y: py, v: 0, pull: false, kind: 'chest' });
    if (eat.life || eat.friend || eat.chest) floats.push({ x: px, y: py - 90, text: Object.keys(SNACKS).filter((k) => eat[k]).map((k) => SNACKS[k].icon).join(' '), t: 0, color: '#ffd84d', size: 26 });
    meta.snack = {}; saveMeta();
  }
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
  const T = tE();
  TIERS.forEach(([at, ks], i) => {
    if (T < at) return;
    // 오래된 단계는 점점 빠진다
    const next = TIERS[i + 2]?.[0];
    if (next !== undefined && T > next + 60) return;
    out.push(...ks);
  });
  // 아직 그림을 받는 중인 적은 조금 뒤에 나온다
  const got = out.filter((k) => getWorld(`enemy-${ENEMIES[k].look ?? k}`));
  return got.length ? got : out;
}
const BOSSES: EnemyKind[] = (Object.values(ENEMIES) as EnemyDef[]).filter((d) => d.boss && d.hp > 1000).sort((a, b) => a.hp - b.hp).map((d) => d.id);

function spawnMob(kind: EnemyKind, x: number, y: number, mul = 1): Mob {
  const def = ENEMIES[kind];
  // 뱀파이어 서바이버식: 일반 적 체력이 내 레벨을 따라온다 → 너무 세져도 긴장감 유지
  const lvK = def.boss ? 1 : 1 + Math.max(0, level - 1) * 0.015;
  const h = def.hp * hpMul(tE()) * sk() * mul * mod.hp * lvK * (1 + TH.hp * threat()) * (def.boss ? 1 : 1 + HEAT.hp * heat) * (1 + late(LATE.hp)) * kitHp();
  const m: Mob = {
    uid: uid++, def, x, y, baseX: x, hp: h, maxHp: h, atk: def.atk * atkMul(tE()) * DIFF[runDiff].atk * stAtk() * (1 + TH.atk * threat()) * (1 + late(LATE.per)) * (1 + KIT.atk * relN), atkTimer: 0, attacking: false,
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

const EARLY = [0.5, 7, 14, 22];
function spawner(dt: number): void {
  if (benchOn && benchMode === 'boss') return;
  const alive = mobs.length;
  rushT = Math.max(0, rushT - dt);
  spawnAcc += Math.min(S.spawnMax, S.spawnBase + tE() * S.spawnGrow) * sk() * mod.spawn * (finalOut ? 0.5 : 1) * (1 + TH.n * threat()) * (1 + HEAT.n * Math.min(2, heat)) * (rushT > 0 ? 2.6 : 1) * dt;
  const kinds = pool();
  // 첫 30초: 약한 쥐 떼가 한쪽에서 몰려온다 → 심심하지 않고 첫 카드가 빨리 나온다
  if (!benchOn && stage.diff <= NEWB.early && earlyN < EARLY.length && t >= EARLY[earlyN]) {
    // 화면 바로 바깥에서 나온다 (넓은 화면에서도 곧 만난다). 처음 두 판의 첫 떼는 양쪽에서 온다
    const a0 = Math.random() * Math.PI * 2, k = kinds[Math.floor(Math.random() * Math.min(4, kinds.length))];
    const sides = earlyN === 0 && (meta.runs ?? 0) < 2 ? 2 : 1;
    for (let q = 0; q < sides; q++) for (let i = 0; i < 7 + earlyN * 2; i++) {
      const b = a0 + q * Math.PI + (i - 3) * 0.09, c = Math.cos(b), n = Math.sin(b);
      const R = Math.max(330, Math.min(VW / 2 / Math.max(0.01, Math.abs(c)), VH / 2 / Math.max(0.01, Math.abs(n)))) + 24 + (i % 3) * 26;
      spawnMob(isRanged(ENEMIES[k]) ? 'mouse' : k, px + c * R, py + n * R, 0.6);
    }
    earlyN++;
  }
  while (spawnAcc >= 1) {
    spawnAcc -= 1;
    if (alive >= (lite > 1 ? 150 : S.maxMobs)) continue;
    const p = edgePoint();
    let kk = kinds[Math.floor(Math.random() * kinds.length)];
    // 원거리 적은 한 번에 너무 많지 않게
    if (isRanged(ENEMIES[kk]) && mobs.filter((m) => !m.dead && isRanged(m.def)).length >= 3 + stage.diff + Math.floor(t / 150)) kk = kinds.find((x) => !isRanged(ENEMIES[x])) ?? kk;
    spawnMob(kk, p.x, p.y, lite > 1 && alive > 100 ? 1.3 : 1); // 수를 줄인 만큼 조금 단단하게
  }
  // 위기 이벤트: 30~40초마다 하나씩 (같은 게 연달아 나오지 않게)
  if (t >= nextRing && !mobs.some((m) => m.boss && !m.dead && t - bossAt[bossIdx - 1] < 8)) {
    nextRing = t + (S.eventGap[0] + Math.random() * (S.eventGap[1] - S.eventGap[0])) * (isEndless() ? 1 : 1 - Math.min(0.35, stage.diff * 0.08));
    const list = ['ring', 'hazard', 'charge', 'elite', 'rush'].filter((e) => e !== lastEvent && !(e === 'elite' && t < 60));
    const ev = new URLSearchParams(location.search).get('ev') ?? list[Math.floor(Math.random() * list.length)];
    lastEvent = ev;
    crisis(ev, kinds);
  }
  // 정예: 50초쯤부터 주기적으로 (뒤 방일수록 자주)
  if (t >= nextChamp && !finalOut && DIFF[runDiff].champ > 0) {
    nextChamp = t + (Math.max(28, 55 - stage.diff * 6) + Math.random() * 10) / DIFF[runDiff].champ;
    const melee = kinds.filter((x) => !isRanged(ENEMIES[x]));
    const k = melee[Math.floor(Math.random() * melee.length)] ?? kinds[0];
    const p = edgePoint();
    const m = spawnMob(k, p.x, p.y, 10 + t / 45);
    m.champ = true; m.atk *= 1.6;
    floats.push({ x: px, y: py - 90, text: `💀 정예 ${m.def.name}!`, t: 0, color: '#ff8a8a', size: 16 });
  }
  // 황금 쥐: 도망 다니는 보물
  if (t >= nextGold) {
    nextGold += S.goldEvery * mod.gold;
    const p = edgePoint(-60);
    const g = spawnMob('goldmouse', p.x, p.y, 1.2);
    g.flee = true;
    banner = { text: '🌟 황금 쥐 등장! 잡으면 보물 상자', t: 2.2 };
    sound.play('discover');
  }
  // 마지막 1분: 총공격
  if (isEndless() && !lastRush && t >= S.winAt - 60) { lastRush = true; rushT = 60; banner = { text: '🔥 마지막 1분! 쥐 군단이 총공격해요', t: 3 }; sound.play('boss'); }
  // 연장전: 1분마다 보스
  if (overT && bossIdx >= bossAt.length) bossAt = [...bossAt, t + 50];
  // 보스
  if (bossIdx < bossAt.length && t >= bossAt[bossIdx]) {
    const k = BOSSES[Math.min(BOSSES.length - 1, bossIdx)];
    const p = edgePoint();
    const b = spawnMob(k, p.x, p.y, 0.28 * (1 + bossIdx * 0.6) / hpMul(tE()) * hpMul(bossAt[bossIdx] + stage.diff * 30));
    b.boss = true; b.clean = true;
    bossIdx++;
    banner = { text: `👑 보스 ${b.def.name} 등장!`, t: 2.8 };
    sound.play('boss');
  }
  // 방의 주인: 시간을 버티면 나온다, 쓰러뜨리면 클리어
  if (finalOut && !tiredSaid && clearT <= 0 && t >= stage.len + 30) { tiredSaid = true; banner = { text: '💦 방의 주인이 지쳤어요! 지금 몰아쳐요', t: 2.6 }; sound.play('discover'); }
  if (!isEndless() && !finalOut && t >= stage.len) {
    finalOut = true;
    const p = edgePoint();
    const b = spawnMob(stage.boss, p.x, p.y, 0.7 * (1 + stage.diff * 0.15));
    b.boss = true; b.final = true; b.clean = true;
    banner = { text: `👑 ${stage.name}의 주인 ${b.def.name} 등장! 쓰러뜨리면 되찾아요`, t: 3.4 };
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
  eshots.push({ x: m.x, y: m.y - m.def.size * 0.5, vx: (dx / d) * k.sp, vy: (dy / d) * k.sp, life: 3, dmg: Math.max(3, m.atk * k.mul * 0.5) * ((m.weakT ?? 0) > 0 ? 0.7 : 1), img: k.img, size: k.size, web: shot === 'webcat', rot: 0 });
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
    banner = { text: '🚨 천장에서 물건이 떨어져요! 그림자를 피해요', t: 2.4 };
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

function elsOf(p: Pal): Elem[] { const a: Elem[] = []; if (p.el) a.push(p.el); if (buffT > 0 && buffEl && buffEl !== p.el) a.push(buffEl); return a; }
function applyEl(m: Mob, dmg: number, p: Pal): void {
  for (const e of elsOf(p)) {
    if (e === 'fire' || e === 'poison') m.dotBy = (p.src ?? p).cat.id;
    if (e === 'fire') { m.burnT = 3; m.burnD = Math.max(m.burnD ?? 0, dmg * (synEl('fire') ? 0.65 : 0.4)); }
    else if (e === 'poison') { m.psnT = 5; m.psnD = Math.min(dmg * 1.5, (m.psnD ?? 0) + dmg * (synEl('poison') ? 0.27 : 0.18)); m.slowT = Math.max(m.slowT, 1); m.slowAmt = Math.max(m.slowAmt, synEl('poison') ? 0.35 : 0.2); }
    else if (e === 'ice') {
      m.slowT = Math.max(m.slowT, 2); m.slowAmt = Math.max(m.slowAmt, 0.45);
      m.iceN = (m.iceN ?? 0) + 1;
      if (m.iceN >= (synEl('ice') ? 4 : 6)) { m.iceN = 0; if (!m.boss) stun(m, 1.3, true); }
    } else if (e === 'zap' && Math.random() < (synEl('zap') ? 0.55 : 0.3)) {
      const o = nearest(m.x, m.y, 170, new Set([m.uid]));
      if (o) { bolts.push({ pts: [{ x: m.x, y: m.y - 10 }, { x: o.x, y: o.y - 10 }], t: 0, gold: false, seed: Math.random() }); hurtMob(o, dmg * 0.6, p, 0, m.x, m.y, '#bff2ff'); }
    }
  }
}
/** 기절·얼음: 한 번 풀리면 잠시 면역, 같은 적은 걸릴수록 짧아진다 (화면의 적이 영영 얼어 있지 않게). ult=직접 쓴 얼음은 면역 무시 */
function stun(m: Mob, s: number, ice = false, force = false): void {
  if (LATE.cc && !force && (m.ccT ?? 0) > 0) return;
  const n = m.ccN ?? 0, d = LATE.cc ? s / (1 + 0.45 * n) : s;
  m.ccN = n + 1;
  m.stunT = Math.max(m.stunT, d); if (ice) m.frz = d;
  m.ccT = d + 2.5 + Math.min(4, t / 120);
}
/** 방의 주인은 30초가 지나면 지쳐서 점점 더 아프게 맞는다 → 보스전이 끝없이 늘어지지 않게 */
const tired = () => 1 + Math.max(0, t - stage.len - 30) / 20;
let tiredSaid = false, lastRush = false;
function hurtMob(m: Mob, dmg: number, by: Pal | null, knock = 0, fromX = px, fromY = py, dot = ''): void {
  if (m.dead) return;
  const d = dmg * P.dmg() * mod.dmg * (1 - ((m.shredT ?? 0) > 0 ? 0 : m.def.armor ?? 0) * 0.5) * terDmg(m) * ((m.markT ?? 0) > 0 ? 1.35 : 1) * (m.zzz && !dot ? 1.5 : 1) * (m.final ? tired() : 1);
  if (!dot) m.zzz = false;
  if (benchOn && by) { const k = (by.src ?? by).cat.id; benchDmg[k] = (benchDmg[k] ?? 0) + Math.min(d, Math.max(0, m.hp)); }
  const cid = by ? (by.src ?? by).cat.id : creditId;
  if (cid) dealt[cid] = (dealt[cid] ?? 0) + Math.min(d, Math.max(0, m.hp));
  m.hp -= d;
  m.hitFlash = 0.1;
  if (d > 120) { if (by && critSnd <= 0) { critSnd = 0.12; sound.play('crit'); } if (critFx <= 0 || m.boss) { critFx = 0.09; pop('fx2-crit', m.x, m.y - m.def.size * 0.5, 44, 0.22, 0.35); } if (stopT <= 0 && t - lastStop > 0.4) { stopT = 0.03; lastStop = t; } }
  else if (Math.random() < 0.12) pop('fx2-hit', m.x, m.y - m.def.size * 0.5, 26, 0.22, 0.3);
  if (knock && !m.boss) { const a = Math.atan2(m.y - fromY, m.x - fromX); const kb = knock * heavy(); m.x += Math.cos(a) * kb; m.y += Math.sin(a) * kb; }
  if (floats.length < 50 && (d > 40 || Math.random() < 0.35)) floats.push({ x: m.x + (Math.random() - 0.5) * 10, y: m.y - m.def.size, text: `${Math.round(d)}`, t: 0, color: dot || (d > 120 ? '#ffd84d' : '#fff'), size: d > 120 ? 20 : 12 });
  if (!dot) sound.play('hit');
  if (!dot && by) applyEl(m, dmg, by);
  if (m.hp <= 0) {
    m.dead = true; m.deathT = 0;
    kills++;
    if (by) by.kills++;
    if (by?.cat.weapon.kind === 'fortune' && Math.random() < 0.3) { runCoins++; floats.push({ x: m.x, y: m.y - 30, text: '🪙+1', t: 0, color: '#ffd84d', size: 13 }); }
    if ((m.bubT ?? 0) > 0) { m.bubT = 0; bubblePop(m); }
    ult = Math.min(ULT_NEED, ult + (rel.rage ? 2 : 1));
    if (relN) relicKill(m);
    combo++; comboT = 2.6; comboBest = Math.max(comboBest, combo);
    if (combo % 50 === 0) comboReward();
    const dex = (meta.dex ??= {});
    if (!dex[m.def.id] && !m.def.boss) { floats.push({ x: m.x, y: m.y - 40, text: `📖 새 몬스터! ${m.def.name}`, t: 0, color: '#9fe8ff', size: 15 }); }
    dex[m.def.id] = (dex[m.def.id] ?? 0) + 1;
    meta.dexTotal = (meta.dexTotal ?? 0) + 1;
    if (m.boss) { runStat.bosses = (runStat.bosses ?? 0) + 1; stopT = m.final ? 0.3 : 0.18; flashT = 0.25; shake = Math.max(shake, 12); slowMo = m.final ? 1.5 : 0.8; if (!simOn && !benchOn && m.clean) { const l = (meta.life ??= {}); l.clean = (l.clean ?? 0) + 1; floats.push({ x: px, y: py - 100, text: '🛡️ 안 맞고 처치!', t: 0, color: '#9fe8ff', size: 20 }); } }
    else if (m.champ) { stopT = 0.09; shake = Math.max(shake, 6); sound.play('boom'); }
    sound.play('kill');
    if (m.boss) { pop('fx-reward', m.x, m.y, 220, 1, 0.5); pop('fx-shock', m.x, m.y, 260, 0.6, 0.8); }
    if (m.boss && !m.final && NEWB.relic && !benchOn) { relicQ++; relicT = 1.6; }
    if (m.final) { clearT = 1.8; banner = { text: `🏆 ${stage.name}을(를) 되찾았어요!`, t: 3 }; sound.play('win'); }
    if ((m.boss && !m.final) || m.champ) gems.push({ x: m.x - 20, y: m.y, v: 0, pull: false, kind: ELS[Math.floor(Math.random() * 4)] });
    else if (Math.random() < 0.6) pop('fx-poof', m.x, m.y - m.def.size * 0.4, Math.max(30, m.def.size * 1.6), 0.4, 0.4, false, 30);
    for (let i = 0; i < 8; i++) sparks.push({ x: m.x, y: m.y, vx: (Math.random() - 0.5) * 300, vy: (Math.random() - 0.5) * 300, t: 0, life: 0.5, color: m.def.color, size: 3 + Math.random() * 3 });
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
      else if (r < 0.0175) gems.push({ x: m.x + 10, y: m.y, v: 0, pull: false, kind: ELS[Math.floor(Math.random() * 4)] });
    }
  }
}

/** 맹크스 뽁뽁이: 붙은 적이 쓰러지거나 시간이 지나면 펑 → 주변 뽁뽁이도 연쇄 */
function bubblePop(m: Mob): void {
  const by = m.bubBy; if (!by) return;
  const r = 78;
  pops.push({ img: fxImg(by.cat), name: '', x: m.x, y: m.y - 16, t: 0, life: 0.35, size: r * 1.7, grow: 0.6 });
  sound.play('pop');
  if (!m.dead) hurtMob(m, m.bubD ?? 10, by, 0);
  for (const o of inRange(m.x, m.y, r)) if (o !== m) hurtMob(o, m.bubD ?? 10, by, 16, m.x, m.y);
}
/** 적이 가장 많이 몰린 곳 */
function densest(x: number, y: number, range: number): { x: number; y: number } | null {
  const c = inRange(x, y, range);
  if (!c.length) return null;
  let best = c[0], bn = -1;
  for (let i = 0; i < Math.min(24, c.length); i++) {
    const m = c[Math.floor(Math.random() * c.length)];
    let n = 0; for (const o of c) if (Math.abs(o.x - m.x) < 90 && Math.abs(o.y - m.y) < 90) n++;
    if (n > bn) { bn = n; best = m; }
  }
  return { x: best.x, y: best.y };
}
let lastFire: Pal | null = null;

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
    if (m.frz) m.frz = Math.max(0, m.frz - dt);
    if (m.ccT) m.ccT = Math.max(0, m.ccT - dt);
    if (m.weakT) m.weakT = Math.max(0, m.weakT - dt);
    if (m.markT) m.markT = Math.max(0, m.markT - dt);
    if (m.shredT) m.shredT = Math.max(0, m.shredT - dt);
    if (m.bubT) { m.bubT -= dt; if (m.bubT <= 0) { m.bubT = 0; bubblePop(m); if (m.dead) continue; } }
    if (m.burnT || m.psnT) {
      const bt = Math.max(0, (m.burnT ?? 0) - dt), pt = Math.max(0, (m.psnT ?? 0) - dt);
      m.burnT = bt; m.psnT = pt;
      m.dotAcc = (m.dotAcc ?? 0) + dt;
      if (m.dotAcc >= 0.5) {
        m.dotAcc -= 0.5;
        const d = (bt > 0 ? m.burnD ?? 0 : 0) + (pt > 0 ? m.psnD ?? 0 : 0);
        if (d > 0) { creditId = m.dotBy ?? ''; hurtMob(m, d * 0.5, null, 0, px, py, bt > 0 ? '#ffa24a' : '#9be36b'); creditId = ''; }
        if (m.dead) continue;
      }
      if (!bt) m.burnD = 0;
      if (!pt) m.psnD = 0;
    }
    if (m.stunT > 0) { m.stunT -= dt; continue; }
    m.slowT = Math.max(0, m.slowT - dt);
    const slow = m.slowT > 0 ? 1 - m.slowAmt * (m.boss ? 1 : heavy()) : 1;
    const dx = px - m.x, dy = py - m.y, d = Math.hypot(dx, dy) || 1;
    const sp = Math.min(150, Math.max(46, m.def.speed * 1.4)) * (1 + Math.min(0.25, t / 2000)) * stSpd() * slow * (m.boss ? 1.25 : 1) * (m.champ ? 0.85 : 1) * terSpd(m.x, m.y, true) * (m.boss ? 1 : 1 + HEAT.spd * Math.min(2, heat));
    if ((m.fearT ?? 0) > 0 && !m.boss) {
      // 라이코이 하악질: 겁먹고 뒤로 도망
      m.fearT = (m.fearT ?? 0) - dt; m.attacking = false;
      m.x -= (dx / d) * sp * 0.9 * dt; m.y -= (dy / d) * sp * 0.9 * dt; m.vx = -dx;
      continue;
    }
    if (hideT > 0 && !m.boss && !m.rushv && !m.tele && !m.flee) {
      const hx = hideX + Math.cos(m.uid * 2.4) * 250 - m.x, hy = hideY + Math.sin(m.uid * 2.4) * 210 - m.y, hd = Math.hypot(hx, hy);
      m.attacking = false; m.vx = hx;
      if (hd > 12) { m.x += (hx / hd) * sp * 0.7 * dt; m.y += (hy / hd) * sp * 0.7 * dt; }
      continue;
    }
    if ((m.boss || m.champ) && !m.flee && !m.rushv) {
      if (m.tele) {
        m.tele.t -= dt; m.attacking = true;
        if (m.tele.t <= 0) { const v = m.boss ? 600 : 480; m.rushv = { vx: Math.cos(m.tele.a) * v, vy: Math.sin(m.tele.a) * v, life: 0.85 }; m.tele = undefined; sound.play('boom'); shake = Math.max(shake, 5); }
        continue;
      }
      m.patT = (m.patT ?? (m.boss ? 3 : 5)) - dt;
      if (m.patT <= 0 && d < 620) {
        m.patT = (m.boss ? 3.4 : 6) + Math.random() * 1.6;
        if (m.boss && Math.random() < 0.45) {
          // 내리찍기: 내 발밑과 주변에 빨간 원 → 잠시 뒤 쾅
          const n = m.final ? 5 : 3;
          for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, rd = i === 0 ? 0 : 70 + Math.random() * 90; hazards.push({ x: px + Math.cos(a) * rd, y: py + Math.sin(a) * rd, r: 62, t: 0, delay: 1.05 + i * 0.12, dmg: Math.min(hpMax * 0.2, Math.max(8, m.atk * 0.9)) }); }
          banner = { text: `⚠️ ${m.def.name}의 내리찍기! 그림자를 피해요`, t: 1.2 };
        } else m.tele = { a: Math.atan2(dy, dx), t: 0.9 };
      }
    }
    if (m.rushv) {
      m.x += m.rushv.vx * dt; m.y += m.rushv.vy * dt; m.vx = m.rushv.vx;
      if (!simOn && (m.boss || m.champ) && Math.floor(m.rushv.life * 16) !== Math.floor((m.rushv.life - dt) * 16)) pops.push({ img: surv('fx2-dust'), name: '', x: m.x, y: m.y + 6, t: 0, life: 0.45, size: m.def.size * 1.3, grow: 0.5 });
      if (terPush(m.x, m.y, Math.min(46, m.def.size * 0.45)).hit) {
        // 상자에 쾅: 돌진 끝. 보스·정예는 잠깐 기절
        m.rushv = undefined;
        if (m.boss || m.champ) { m.stunT = 1.6; m.hitFlash = 0.2; shake = Math.max(shake, 6); sound.play('boom'); floats.push({ x: m.x, y: m.y - m.def.size - 20, text: '💫 기절!', t: 0, color: '#ffd84d', size: 22 }); pop('fx2-hit', m.x, m.y - 20, 90, 0.35, 0.4); }
        continue;
      }
      m.rushv.life -= dt;
      if (Math.hypot(px - m.x, py - m.y) < m.def.size * 0.8 + 20) { m.touch -= dt; if (m.touch <= 0) { m.touch = 0.5; dmgSrc = 'charge'; hurtPlayer(Math.min(hpMax * 0.22, Math.max(4, m.atk * 0.9))); dmgSrc = 'melee'; } }
      if (m.rushv.life <= 0) { m.rushv = undefined; if (!m.boss && !m.champ && Math.hypot(px - m.x, py - m.y) > Math.hypot(VW, VH) * 0.6) { m.dead = true; m.deathT = 0.45; } }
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
        // 보스·정예 한 대는 최대 체력의 18%까지만 (서바이버류 기준: 실수 한 번에 끝나지 않게)
        hurtPlayer((m.boss || m.champ ? Math.min(hpMax * 0.18, Math.max(3, m.atk * 0.6)) : Math.min(hpMax * (0.14 + (overT ? Math.min(0.2, (t - S.winAt) / 60 * 0.03) : 0)), Math.max(3, m.atk * 0.6 * (1 + LATE.heatAtk * heat)))) * ((m.weakT ?? 0) > 0 ? 0.7 : 1));
      }
    }
  }
  // 멀리 떨어진 적은 앞쪽으로 다시 데려온다 (뒤에서 영영 못 따라오는 걸 막음)
  const far = Math.hypot(VW, VH) * 0.9;
  for (const m of mobs) {
    if (m.dead || m.flee || m.rushv) continue;
    // 보스는 화면을 조금만 벗어나도 바로 따라붙는다 (느려서 영영 뒤처지면 판이 안 끝난다)
    if (m.boss) { if (Math.hypot(m.x - px, m.y - py) > Math.hypot(VW, VH) * 0.5 + 160) { const p = edgePoint(10); m.x = p.x; m.y = p.y; m.tele = undefined; } continue; }
    if (Math.hypot(m.x - px, m.y - py) > far) { const p = edgePoint(); m.x = p.x; m.y = p.y; }
  }
  mobs = mobs.filter((m) => !m.dead || m.deathT < 0.45);
}

function hurtPlayer(d: number): void {
  if (state !== 'play' || shieldT > 0 || dashT > 0) return;
  if (movedT < 0.3 && t < 40 && firstRun()) return;
  if (rel.glass) {
    if (bubble) { bubble = false; bubbleT = 0; shieldT = 1; pop('fx3-hit-blue', 0, -30, 110, 0.4, 0.4, true); sound.play('shield'); return; }
    d = 1e9;
  }
  if (teamKind('guard')) d *= 0.88;
  if (relN) relicHurt();
  dmgLog[dmgSrc] = (dmgLog[dmgSrc] ?? 0) + Math.min(d, hpMax);
  if (combo >= 20) floats.push({ x: px, y: py - 70, text: `콤보 끊김 (${combo})`, t: 0, color: '#ff8a8a', size: 14 });
  combo = 0;
  for (const m of mobs) if (m.boss) m.clean = false;
  if (quest && quest.kind === 'nohit') questEnd(false);
  if (d >= 15) stopT = Math.max(stopT, 0.05);
  hp -= d; heat = Math.max(0, heat - HEAT.hurt);
  shake = Math.max(shake, Math.min(7, 2 + Math.min(d, hpMax) / 6));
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
    hp = 0;
    if (onPortal && !adRev && !AUTO) { state = 'revive'; reviveAt = performance.now(); stick = null; sound.play('lose'); return; }
    finish('lose');
  }
}
function reviveRects(): { yes: { x: number; y: number; w: number; h: number }; no: { x: number; y: number; w: number; h: number } } {
  const w = 240;
  return { yes: { x: VW / 2 - w / 2, y: VH / 2 + 4, w, h: 54 }, no: { x: VW / 2 - w / 2, y: VH / 2 + 72, w, h: 40 } };
}
async function adRevive(): Promise<void> {
  if (state !== 'revive' || reviving) return;
  reviving = true; sound.play('click');
  const ok = await cgAd('rewarded');
  reviving = false;
  if (state !== 'revive') return;
  if (!ok) { giveUp(); return; }
  adRev = true; hp = hpMax * 0.5; shieldT = 3; state = 'play';
  fishBomb();
  banner = { text: '💖 다시 일어났어요!', t: 2.4 };
  pop('fx-heal', 0, -30, 140, 1.2, 0.3, true);
}
function giveUp(): void { if (state !== 'revive' || reviving) return; finish('lose'); }
function drawRevive(now: number): void {
  ctx.fillStyle = 'rgba(20,6,20,0.7)'; ctx.fillRect(0, 0, VW, VH);
  const left = Math.max(0, 10 - (performance.now() - reviveAt) / 1000);
  txt('😿 쓰러졌어요…', VW / 2, VH / 2 - 70, 32, '#fff');
  txt('한 번 더 일어날까요?', VW / 2, VH / 2 - 32, 18, '#ffd24a');
  const r = reviveRects(), k = 1 + Math.sin(now * 6) * 0.03;
  ctx.save(); ctx.translate(VW / 2, r.yes.y + r.yes.h / 2); ctx.scale(k, k);
  rr(-r.yes.w / 2, -r.yes.h / 2, r.yes.w, r.yes.h, 16); ctx.fillStyle = '#ff9f2e'; ctx.fill();
  txt(reviving ? '…' : '📺 광고 보고 부활', 0, 0, 20, '#fff'); ctx.restore();
  rr(r.no.x, r.no.y, r.no.w, r.no.h, 14); ctx.fillStyle = 'rgba(255,255,255,0.14)'; ctx.fill();
  txt(`그만하기 (${Math.ceil(left)})`, VW / 2, r.no.y + r.no.h / 2, 16, '#ddd');
}

// ── 고양이 스킬 ──
/** 고양이별 세기 보정 (시뮬레이션으로 맞춤: ?bench=1) */
let BAL: Record<string, number> = {
  abyssinian: 0.49, americanshort: 0.76, bengal: 0.29, bobtail: 0.88, bombay: 1, britgold: 1.14, burmilla: 1.19, chaos: 1.41, cheese: 1.14,
  cheesetabby: 0.6, cow: 0.33, curl: 1.82, devon: 0.19, godeungeo: 1.87, havana: 0.46, himalayan: 0.55, huindungi: 1.07, lioncut: 1.05, lykoi: 0.84,
  mainecoon: 0.27, manx: 0.53, mau: 0.84, munchkin: 0.92, mustache: 1.09, norwegian: 1.85, persian: 2.45, pixiebob: 1.17, ragdoll: 3,
  russianblue: 0.48, samsaek: 3, scottish: 0.65, selkirk: 3, siamese: 0.8, singapura: 3, snowshoe: 0.32, sphynx: 1.13, toyger: 1.04,
  turkishvan: 0.61, tuxedo: 0.27, whitemackerel: 0.99,
};
const orbitN = (p: Pal) => 2 + Math.floor(p.lv / 3) + (p.evo ? 2 : 0) + (p.br === 'a' ? 2 : 0);
const stat = (p: Pal) => {
  const b = p.cat.weapon.base;
  const lvM = 1 + 0.38 * (p.lv - 1);
  const e = p.evo ? 1 : 0, ar = AR(p.cat);
  const A = p.br === 'a' ? 1 : 0, B = p.br === 'b' ? 1 : 0;
  const nA = A && ar !== 'pulse' && ar !== 'beam' && ar !== 'chain' && ar !== 'orbit' ? 2 : 0;
  const sy = synAr(ar), sm = sy >= 3 ? 1.3 : sy >= 2 ? 1.15 : 1;
  return {
    dmg: p.cat.atk * (benchOn || simOn ? 1 : 1 + TRAIN.per * trainLv(p.cat.id)) * (BAL[p.cat.id] ?? 1) * Math.max(0.6, Math.min(3, b.dmg || 1)) * lvM * (p.cat.weapon.kind === 'stack' ? 1 + 0.03 * Math.min(30, Math.floor(p.kills / 8)) : 1) * (1 + 0.6 * e) * (1 - 0.1 * A) * (1 + 0.4 * B) * sm * (mod.solo ? 2.5 : 1),
    every: Math.min(2.2, Math.max(0.4, b.interval || 1)) * 0.86 * Math.pow(0.94, p.lv - 1) * P.cd() * (1 - 0.2 * e) * (ar === 'pulse' && A ? 0.65 : 1) * (sy >= 3 ? 0.9 : 1) * mod.cd,
    n: (b.count ?? 1) + Math.floor(p.lv / 4) + 2 * e + nA,
    area: P.area() * (1 + 0.06 * (p.lv - 1)) * (1 + 0.3 * e) * (1 + 0.4 * B),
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
  const a = AR(p.cat);
  const col = p.cat.weapon.color;
  const kind = p.cat.weapon.kind;
  switch (a) {
    case 'proj': {
      if (kind === 'mimic' && lastFire && lastFire !== p && team.includes(lastFire)) {
        // 봄베이: 직전에 공격한 동료의 스킬을 그림자 분신이 따라 쓴다 (그 동료 초당 위력의 90%만큼)
        const l = lastFire;
        const shadow: Pal = { ...l, src: p, x: p.x, y: p.y, lv: p.lv, br: p.br, evo: p.evo, kills: 0, cat: { ...l.cat, atk: l.cat.atk * 0.9 * Math.min(4, Math.max(0.5, stat(p).every / stat(l).every)) } };
        pops.push({ img: fxImg(p.cat), name: '', x: p.x, y: p.y - 24, t: 0, life: 0.4, size: 60, grow: 0.3 });
        return fire(shadow);
      }
      if (kind === 'random') {
        // 데본: 깜짝 상자! 폭탄·얼음·돌풍·금화 중 하나
        const k = (['lob', 'frost', 'wind', 'fortune'] as const)[Math.floor(Math.random() * 4)];
        const box: Pal = { ...p, src: p, cat: { ...p.cat, weapon: { ...p.cat.weapon, kind: k } } };
        const ok = fire(box);
        if (ok) { p.kills += box.kills; floats.push({ x: p.x, y: p.y - 56, text: k === 'lob' ? '💥' : k === 'frost' ? '❄️' : k === 'wind' ? '💨' : '🪙', t: 0, color: '#fff', size: 20 }); }
        return ok;
      }
      if (kind === 'roll') {
        // 캣휠: 적이 몰린 줄로 굴린다. 멀리 갈수록 빨라지고 커져서 최대 3배
        const tg = densest(p.x, p.y, 420);
        if (!tg) return false;
        const base = Math.atan2(tg.y - p.y, tg.x - p.x), n = Math.max(1, Math.ceil(s.n / 2));
        for (let i = 0; i < n; i++) {
          const ang = base + (i - (n - 1) / 2) * 0.4;
          shots.push({ x: p.x, y: p.y, vx: Math.cos(ang) * 230, vy: Math.sin(ang) * 230, life: 1.7, dmg: s.dmg * 1.1, pierce: 999, hit: new Set(), owner: p, r: 16 * s.area, ox: 16 * s.area, kind: 'wheel', t: 0, knock: 18 });
        }
        sound.play('wheel');
        return true;
      }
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
        const crit = (kind === 'snipe' && Math.random() < 0.25) || (kind === 'fortune' && Math.random() < 0.15);
        shots.push({ x: p.x, y: p.y - 14, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, life: 1.1, dmg: s.dmg * (kind === 'snipe' ? 2.4 : 1) * (crit ? 2 : 1), pierce: (p.cat.weapon.base.pierce ?? 0) + (p.lv >= 6 ? 1 : 0) + (p.br === 'b' ? 3 : 0) + (kind === 'aura' ? 2 : 0), hit: new Set(), owner: p, r: 14 * s.area, kind: 'shot', t: 0, split: kind === 'split', knock: 6 });
        fired = true;
      }
      if (fired && kind === 'haste') {
        // 싱가푸라: 밥그릇 땡땡! 다른 고양이의 다음 공격이 30% 빨리
        for (const o of team) if (o !== p && AR(o.cat) !== 'orbit') o.cd -= stat(o).every * 0.3;
        floats.push({ x: p.x, y: p.y - 50, text: '⏰', t: 0, color: '#ffcf5a', size: 16 });
      }
      return fired;
    }
    case 'orbit': return false; // 계속 돈다 (updatePals)
    case 'pulse': {
      if (kind === 'heal') {
        // 삼색이: 그루밍으로 체력 회복 + 털뭉치 퉤
        const tg = nearest(p.x, p.y, 420);
        if (!tg && hp >= hpMax) return false;
        hp = Math.min(hpMax, hp + 3 + p.lv); floats.push({ x: px, y: py - 50, text: `+${3 + p.lv}`, t: 0, color: '#7dff9a', size: 14 });
        rings.push({ x: px, y: py, r: 0, max: 50, t: 0, color: col, img: fxImg(p.cat) });
        if (tg) { const ang = Math.atan2(tg.y - p.y, tg.x - p.x); for (let i = 0; i < Math.max(1, Math.ceil(s.n / 2)); i++) shots.push({ x: p.x, y: p.y - 14, vx: Math.cos(ang + i * 0.25) * 460, vy: Math.sin(ang + i * 0.25) * 460, life: 1, dmg: s.dmg * 1.5, pierce: 1, hit: new Set(), owner: { ...p, src: p, cat: CAT_BY_ID.abyssinian ?? p.cat }, r: 14 * s.area, kind: 'shot', t: 0, knock: 10 }); }
        sound.play('heal');
        return true;
      }
      if (kind === 'sleep') {
        // 셀커크: 음표를 날리다가 세 번째마다 화면 전체 자장가
        p.fireN = (p.fireN ?? 0) + 1;
        if (p.fireN % 3) {
          const tg = nearest(p.x, p.y, 460);
          if (!tg) { p.fireN--; return false; }
          const ang0 = Math.atan2(tg.y - p.y, tg.x - p.x);
          for (let i = 0; i < 1 + Math.floor(s.n / 2); i++) { const ang = ang0 + (i - Math.floor(s.n / 2) / 2) * 0.22;
          shots.push({ x: p.x, y: p.y - 14, vx: Math.cos(ang) * 480, vy: Math.sin(ang) * 480, life: 1, dmg: s.dmg * 2.4, pierce: 2, hit: new Set(), owner: { ...p, src: p, cat: CAT_BY_ID.persian ?? p.cat }, r: 14 * s.area, kind: 'shot', t: 0, knock: 6 }); }
          return true;
        }
        let n = 0;
        const sheep = fxImg(p.cat);
        for (const m of mobs) if (!m.dead && onScreen(m)) {
          if (m.boss) { m.slowT = 2; m.slowAmt = 0.5; continue; }
          stun(m, 2); m.zzz = m.stunT > 0;
          if (n++ < 14) pops.push({ img: sheep, name: '', x: m.x, y: m.y - m.def.size - 20, t: 0, life: 0.7, size: 30, grow: 0.1, rise: -20 });
        }
        if (!n) { p.fireN--; return false; }
        rings.push({ x: px, y: py, r: 0, max: 130, t: 0, color: col, img: sheep });
        floats.push({ x: px, y: py - 70, text: '💤 양 한 마리, 양 두 마리…', t: 0, color: '#d7c8ff', size: 15 });
        sound.play('bell');
        return true;
      }
      if (!nearest(p.x, p.y, 150 * s.area)) return false;
      const r = 120 * s.area;
      rings.push({ x: p.x, y: p.y, r: 0, max: r, t: 0, color: col, img: fxImg(p.cat) });
      for (const m of inRange(p.x, p.y, r)) {
        // 히말라얀 꼬리: 가까울수록 더 아프게
        const near = kind === 'sweep' ? 1.5 - 0.8 * Math.min(1, Math.hypot(m.x - p.x, m.y - p.y) / r) : 1;
        hurtMob(m, s.dmg * 1.1 * near, p, kind === 'fear' ? 40 : 26, p.x, p.y);
        if (kind === 'quake' && !m.boss) stun(m, 0.8);
        if (kind === 'fear' && !m.boss && !((m.ccT ?? 0) > 0)) { m.fearT = 1.5; m.ccT = 4 + Math.min(4, t / 120); }
      }
      sound.play('thud');
      return true;
    }
    case 'field': {
      if (kind === 'mine') {
        // 덫: 털뭉치 덫을 바닥에 깔아 두고, 적이 밟으면 탁! 터진다
        const cap = 3 + Math.floor(p.lv / 4) + (p.evo ? 2 : 0), have = pools.filter((q) => q.trap && q.owner === p).length;
        if (have >= cap) return false;
        for (let i = 0; i < Math.min(s.n + 1, cap - have); i++) {
          const a = Math.random() * Math.PI * 2, d = 50 + Math.random() * 150;
          pools.push({ x: p.x + Math.cos(a) * d, y: p.y + Math.sin(a) * d, r: 62 * s.area, life: 9, tick: 0, dmg: s.dmg * 1.2, owner: p, slow: 0.5, trap: true, seed: Math.random() * 100, max: 9 });
        }
        sound.play('click');
        return true;
      }
      if (kind === 'vortex') {
        // 반달: 욕조 소용돌이. 적을 한곳으로 빨아들인 뒤 펑!
        if (pools.some((q) => q.vortex && q.owner === p)) return false;
        const tg = densest(p.x, p.y, 380);
        if (!tg) return false;
        pools.push({ x: tg.x, y: tg.y, r: 92 * s.area, life: 1.7, tick: 0, dmg: s.dmg * 0.15, owner: p, slow: 0.5, seed: Math.random() * 100, max: 1.7, vortex: true, burst: s.dmg * 1.2 });
        sound.play('splash');
        return true;
      }
      if (kind === 'pop') {
        // 맹크스: 적에게 뽁뽁이를 붙인다. 쓰러지거나 4초 뒤 펑, 연쇄 폭발
        const have = mobs.filter((m) => !m.dead && m.bubT && m.bubBy === p).length, cap = 4 + Math.floor(p.lv / 3) + (p.evo ? 3 : 0);
        const cand = inRange(p.x, p.y, 380).filter((m) => !m.bubT);
        if (!cand.length || have >= cap) return false;
        for (let i = 0; i < Math.min(cand.length, 1 + Math.floor(s.n / 2), cap - have); i++) {
          const m = cand.splice(Math.floor(Math.random() * cand.length), 1)[0];
          m.bubT = 4; m.bubD = s.dmg * 0.8; m.bubBy = p;
        }
        sound.play('pop');
        return true;
      }
      const tg = kind === 'burn' ? { x: p.x, y: p.y } : (kind === 'frost' ? densest(p.x, p.y, 340) : nearest(p.x, p.y, 340)) ?? { x: p.x, y: p.y };
      for (let i = 0; i < Math.max(1, s.n); i++) {
        const jx = i ? (Math.random() - 0.5) * 140 : 0, jy = i ? (Math.random() - 0.5) * 140 : 0;
        pools.push({ x: tg.x + jx, y: tg.y + jy, r: 56 * s.area, life: 3, tick: 0, dmg: s.dmg * 0.45, owner: p, slow: kind === 'frost' ? 0.6 : 0.3, seed: Math.random() * 100, max: 3 });
      }
      sound.play('splash');
      return true;
    }
    case 'beam': {
      const skipB = new Set<number>();
      const tg0 = nearest(p.x, p.y, 480);
      if (!tg0) return false;
      for (let bi = 0; bi < 1 + (p.br === 'a' ? 1 : 0) + (p.evo ? 1 : 0); bi++) {
        const tg = bi === 0 ? tg0 : nearest(p.x, p.y, 480, skipB) ?? tg0;
        skipB.add(tg.uid);
        const ang = Math.atan2(tg.y - p.y, tg.x - p.x) + (bi && tg === tg0 ? bi * 0.5 : 0), len = 440, w = 24 * s.area;
        beams.push({ x: p.x, y: p.y - 12, a: ang, len, w, t: 0, evo: !!p.evo });
        const cx = Math.cos(ang), cy = Math.sin(ang);
        for (const m of mobs) {
          if (m.dead) continue;
          const rx = m.x - p.x, ry = m.y - p.y, along = rx * cx + ry * cy, side = Math.abs(-rx * cy + ry * cx);
          if (along > 0 && along < len && side < w / 2 + m.def.size * 0.6) hurtMob(m, s.dmg * 1.3, p, 4, p.x, p.y);
        }
      }
      sound.play('laser');
      return true;
    }
    case 'chain': {
      let cur = nearest(p.x, p.y, 380);
      if (!cur) return false;
      const hit = new Set<number>(), pts = [{ x: p.x, y: p.y - 14 }];
      for (let j = 0; j < 3 + Math.floor(p.lv / 2) + (p.br === 'a' ? 3 : 0) && cur; j++) {
        hit.add(cur.uid); pts.push({ x: cur.x, y: cur.y });
        hurtMob(cur, s.dmg * (1 - j * 0.08), p);
        if (p.br === 'b' && !cur.boss) stun(cur, 0.4);
        cur = nearest(cur.x, cur.y, 170 * s.area, hit);
      }
      bolts.push({ pts, t: 0, gold: !!p.evo, seed: Math.random() });
      sound.play('zap');
      return true;
    }
    case 'lob': {
      const cand = inRange(p.x, p.y, 400);
      if (!cand.length) return false;
      for (let i = 0; i < s.n; i++) {
        const tg = kind === 'slam' || kind === 'lob' ? densest(p.x, p.y, 400) ?? cand[0] : cand[Math.floor(Math.random() * cand.length)];
        const fall = kind === 'drop' || kind === 'slam';
        const ox = fall ? (Math.random() - 0.5) * 60 : 0, oy = fall ? (Math.random() - 0.5) * 60 : 0;
        drops.push({ x: p.x, y: p.y - 20, x2: tg.x + ox, y2: tg.y + oy, t: -i * 0.12, r: (fall ? 60 : 72) * s.area, dmg: s.dmg, owner: p, fall, item: kind === 'drop' ? ['decor-plant', 'decor-tulip', 'fx-bowl'][Math.floor(Math.random() * 3)] : undefined });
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
      if (kind === 'wind') {
        // 컬: 헤어드라이어 돌풍. 한 줄의 적을 멀리 날려 버린다
        const tg = nearest(p.x, p.y, 320);
        if (!tg) return false;
        const ang = Math.atan2(tg.y - p.y, tg.x - p.x), cx = Math.cos(ang), cy = Math.sin(ang), len = 380 * s.area, w = 56 * s.area;
        for (const m of mobs) {
          if (m.dead) continue;
          const rx = m.x - p.x, ry = m.y - p.y, al = rx * cx + ry * cy;
          if (al > -10 && al < len && Math.abs(-rx * cy + ry * cx) < w + m.def.size * 0.4) {
            hurtMob(m, s.dmg * 0.9, p, 0);
            const push = m.boss ? 20 : 150;
            m.x += cx * push * heavy(); m.y += cy * push * heavy(); if (!m.boss) stun(m, 0.35);
          }
        }
        const gi = getWorld('fx-gust');
        for (let k = 40; k < len; k += 70) pops.push({ img: gi ?? fxImg(p.cat), name: '', x: p.x + cx * k, y: p.y + cy * k - 10, t: 0, life: 0.25 + k / 1400, size: 56 * s.area, grow: 0.3 });
        for (let k = 0; k < 10; k++) sparks.push({ x: p.x + cx * k * 30 + (Math.random() - 0.5) * w, y: p.y + cy * k * 30 + (Math.random() - 0.5) * w, vx: cx * 420, vy: cy * 420, t: 0, life: 0.35, color: '#e6f6ff', size: 3 });
        sound.play('splash');
        return true;
      }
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
    case 'strike': {
      const fi = fxImg(p.cat), claw = getWorld('fx-claw');
      const melee = kind === 'shred' || p.cat.weapon.fx === 'claws';
      const range = melee ? 150 : kind === 'dash' ? 340 : kind === 'pounce' ? 300 : 320;
      const cand = inRange(p.x, p.y, range);
      if (!cand.length) return false;
      const dist = (m: Mob) => Math.hypot(m.x - p.x, m.y - p.y);
      if (kind === 'bite' || kind === 'mark') cand.sort((a, b) => b.hp - a.hp);
      else if (kind === 'antiair') cand.sort((a, b) => (b.def.flying ? 1 : 0) - (a.def.flying ? 1 : 0) || dist(a) - dist(b));
      else cand.sort((a, b) => dist(a) - dist(b));
      const n = Math.min(cand.length, kind === 'dash' ? Math.max(1, Math.ceil(s.n / 2)) : s.n);
      for (let i = 0; i < n; i++) {
        const m = cand[i];
        if (kind === 'dash') {
          // 우다다: 적까지 달려가며 지나간 줄을 할퀸다
          const ang = Math.atan2(m.y - p.y, m.x - p.x), len = dist(m) + 70, w = 40 * s.area, cx = Math.cos(ang), cy = Math.sin(ang);
          for (const o of mobs) {
            if (o.dead) continue;
            const rx = o.x - p.x, ry = o.y - p.y, al = rx * cx + ry * cy;
            if (al > -10 && al < len && Math.abs(-rx * cy + ry * cx) < w + o.def.size * 0.4) hurtMob(o, s.dmg * 1.1, p, 22, p.x, p.y);
          }
          for (let k = 40; k < len; k += 46) pops.push({ img: claw ?? fi, name: '', x: p.x + cx * k, y: p.y + cy * k - 10, t: 0, life: 0.22 + k / 1600, size: 40 * s.area, grow: 0.2 });
          for (let k = 0; k < 6; k++) sparks.push({ x: p.x + cx * k * 30, y: p.y + cy * k * 30, vx: cx * 160, vy: cy * 160, t: 0, life: 0.3, color: '#ffffff', size: 3 });
          pops.push({ img: getWorld('fx-pounce'), name: '', x: m.x, y: m.y - 20, t: 0, life: 0.35, size: 64, grow: 0.15 });
        } else if (kind === 'pounce') {
          // 사냥 본능: 덮쳐서 주변을 할퀸다, 약한 적은 바로 처치
          const r = 70 * s.area;
          for (const o of inRange(m.x, m.y, r)) hurtMob(o, o.hp < o.maxHp * 0.15 && !o.boss ? o.hp / Math.max(0.01, P.dmg() * mod.dmg) + 1 : s.dmg * 1.4, p, 18, m.x, m.y);
          pops.push({ img: fi, name: '', x: m.x, y: m.y - 24, t: 0, life: 0.4, size: 72 * s.area, grow: 0.1 });
          if (claw) { pops.push({ img: claw, name: '', x: m.x - 16, y: m.y - 8, t: 0, life: 0.3, size: 52 * s.area, grow: 0.25 }, { img: claw, name: '', x: m.x + 16, y: m.y - 4, t: 0, life: 0.34, size: 52 * s.area, grow: 0.25 }); }
        } else {
          let d = s.dmg * 1.25;
          if (kind === 'bite') d += Math.min(m.maxHp * 0.04, s.dmg * 3);
          if (kind === 'antiair' && m.def.flying) d *= 3;
          if (kind === 'shred') { d *= (m.def.armor ?? 0) > 0 ? 1.5 : 1; m.shredT = 5; }
          if (kind === 'mark') m.markT = 6;
          if (melee) { const r = 46 * s.area; for (const o of inRange(m.x, m.y, r)) hurtMob(o, o === m ? d : d * 0.5, p, 14, p.x, p.y); }
          else hurtMob(m, d, p, 14, p.x, p.y);
          // 스킬 그림이 적에게 직접 꽂힌다
          pops.push({ img: fi, name: '', x: m.x, y: m.y - m.def.size * 0.5, t: 0, life: 0.3, size: (melee ? 46 : 58) * s.area, grow: 0.3 });
          if (melee && claw && fi !== claw) pops.push({ img: claw, name: '', x: m.x + 6, y: m.y - m.def.size * 0.5, t: 0, life: 0.26, size: 44 * s.area, grow: 0.3 });
        }
      }
      sound.play(kind === 'bite' ? 'thud' : 'hit');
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
    if (AR(p.cat) === 'orbit') {
      p.ang += dt * 3.2;
      const n = orbitN(p), r = 66 * s.area;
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
    p.cd -= dt * (rel.loaf && stillT > 0.4 ? 1.8 : 1);
    if (p.echo && (p.echo -= dt) <= 0) { p.echo = 0; if (fire(p)) { p.swing = 1; pops.push({ img: getWorld('fx-bell'), name: '', x: p.x, y: p.y - 70, t: 0, life: 0.35, size: 34, grow: 0.2, rise: 12 }); } }
    if (p.cd <= 0) {
      if (fire(p)) { if (p.evo && evoSnd <= 0) { evoSnd = 0.55; const ar = AR(p.cat), im = evoArt(ar); sound.play(EVO_SND[ar]); if (im) pops.push({ img: im, name: '', x: p.x, y: p.y - (p === team[0] ? 112 : 88), t: 0, life: 0.45, size: 42, grow: 0.35, rise: 22 }); } p.cd = s.every; p.swing = 1; if (rel.echo && !p.echo && Math.random() < 0.25) p.echo = 0.18; if (p.cat.weapon.kind !== 'mimic') lastFire = p; }
      else p.cd = 0.15;
    }
  }
  if (!benchOn) leaderClaw(dt);
}
/** 대장 기본 할퀴기: 어떤 대장이든 바짝 붙은 적을 앞발로 할퀴어 밀어낸다 (원거리 대장도 생선 주우러 들어갈 수 있게) */
const CLAW = { every: 0.8, range: 92, dmg: 14, perLv: 0.12, knock: 26, arc: 1.25 };
let clawCd = 0;
if (new URLSearchParams(location.search).get('bench')) Object.assign(window, { __CLAW: CLAW });
function leaderClaw(dt: number): void {
  clawCd -= dt;
  if (clawCd > 0) return;
  const big = rel.big ? 1.5 : 1, range = CLAW.range * big;
  const tg = nearest(px, py, range);
  if (!tg) { clawCd = 0.08; return; }
  clawCd = CLAW.every * P.cd();
  const a = Math.atan2(tg.y - py, tg.x - px), dmg = CLAW.dmg * (1 + CLAW.perLv * (level - 1)) * (rel.big ? 4 : 1);
  creditId = team[0].cat.id;
  for (const m of inRange(px, py, range)) {
    const da = Math.atan2(m.y - py, m.x - px) - a;
    if (m !== tg && Math.abs(Math.atan2(Math.sin(da), Math.cos(da))) > CLAW.arc) continue;
    hurtMob(m, dmg, null, m.champ ? 6 : CLAW.knock);
  }
  creditId = '';
  team[0].swing = 1;
  const img = getWorld('fx-claw');
  if (img) pops.push({ img, name: '', x: px + Math.cos(a) * 46 * big, y: py + Math.sin(a) * 46 * big - 12, t: 0, life: 0.24, size: 84 * big, grow: 0.3 });
}

function updateShots(dt: number): void {
  for (const s of shots) {
    s.t += dt; s.life -= dt;
    if (s.kind === 'boom') {
      // 0.55초 날아간 뒤 주인에게 돌아온다
      if (s.t > 0.55) { const dx = s.owner.x - s.x, dy = s.owner.y - s.y, d = Math.hypot(dx, dy) || 1; s.vx += (dx / d) * 1600 * dt; s.vy += (dy / d) * 1600 * dt; const v = Math.hypot(s.vx, s.vy); if (v > 520) { s.vx *= 520 / v; s.vy *= 520 / v; } if (d < 24) s.life = 0; }
    } else if (s.kind === 'wheel') {
      const g = Math.min(3, 1 + s.t * 1.4);
      s.r = (s.ox ?? 16) * (0.8 + 0.4 * g);
      const v = Math.hypot(s.vx, s.vy), nv = Math.min(620, v * (1 + dt * 1.1));
      s.vx *= nv / v; s.vy *= nv / v;
    } else if (s.kind === 'kit') {
      const tg = nearest(s.x, s.y, 600, s.hit);
      if (tg) { const dx = tg.x - s.x, dy = tg.y - s.y, d = Math.hypot(dx, dy) || 1; s.vx += ((dx / d) * 320 - s.vx) * dt * 6; s.vy += ((dy / d) * 320 - s.vy) * dt * 6; }
    }
    s.x += s.vx * dt; s.y += s.vy * dt;
    for (const m of mobs) {
      if (m.dead || s.hit.has(m.uid)) continue;
      if (s.kind === 'boom' && m.hitCd.has(-s.owner.cat.id.length)) continue;
      if (Math.hypot(m.x - s.x, m.y - s.y) < s.r + m.def.size * 0.7) {
        if (s.bomb) { s.life = 0; blast(s.x, s.y, s.bomb, s.dmg, s.owner); break; }
        if (s.kind === 'boom') m.hitCd.set(-s.owner.cat.id.length, 0.35); else s.hit.add(m.uid);
        hurtMob(m, s.kind === 'wheel' ? s.dmg * Math.min(3, 1 + s.t * 1.4) : s.dmg, s.owner, s.knock, s.x - s.vx * 0.05, s.y - s.vy * 0.05);
        if (s.owner.cat.weapon.kind === 'weaken') m.weakT = 4;
        if (s.split) { s.split = false; for (let k = 0; k < 3; k++) { const a = Math.random() * Math.PI * 2; shots.push({ x: s.x, y: s.y, vx: Math.cos(a) * 380, vy: Math.sin(a) * 380, life: 0.5, dmg: s.dmg * 0.4, pierce: 0, hit: new Set([m.uid]), owner: s.owner, r: 9, kind: 'shard', t: 0, knock: 4 }); } }
        if (s.kind !== 'boom') { s.pierce--; if (s.pierce < 0) { s.life = 0; break; } }
      }
    }
  }
  shots = shots.filter((s) => s.life > 0);
  for (const pl of pools) {
    pl.life -= dt; pl.tick -= dt;
    if (pl.vortex) {
      for (const m of mobs) {
        if (m.dead || m.boss) continue;
        const dx = pl.x - m.x, dy = pl.y - m.y, d = Math.hypot(dx, dy);
        if (d < pl.r * 1.5 && d > 6) { const k = Math.min(d, 260 * dt); m.x += (dx / d) * k; m.y += (dy / d) * k; }
      }
      if (pl.tick <= 0) { pl.tick = 0.45; for (const m of inRange(pl.x, pl.y, pl.r)) hurtMob(m, pl.dmg, pl.owner, 0); }
      if (pl.life <= 0 && pl.burst) {
        for (const m of inRange(pl.x, pl.y, pl.r * 1.1)) hurtMob(m, pl.burst, pl.owner, 30, pl.x, pl.y);
        spray('water', pl.x, pl.y, pl.r);
        shake = Math.max(shake, 4); sound.play('boom');
        pl.burst = 0;
      }
      continue;
    }
    if (pl.trap) {
      const hit = mobs.find((m) => !m.dead && Math.hypot(m.x - pl.x, m.y - pl.y) < 24 + m.def.size * 0.5);
      if (hit) {
        pl.life = 0;
        for (const m of inRange(pl.x, pl.y, pl.r)) { hurtMob(m, pl.dmg, pl.owner, 24, pl.x, pl.y); if (!m.boss) stun(m, 0.7); }
        const fi = fxImg(pl.owner.cat);
        pops.push({ img: fi, name: '', x: pl.x, y: pl.y - 10, t: 0, life: 0.4, size: Math.min(80, pl.r * 0.9), grow: 0.2 });
        spray('dust', pl.x, pl.y, pl.r); pop('fx2-hit', pl.x, pl.y - 14, Math.min(84, pl.r), 0.25, 0.3);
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
      explode(h.x, h.y, h.r * 1.05, 0, !!h.dmg);
      sound.play('boom');
    }
  }
  hazards = hazards.filter((h) => h.t < h.delay);
  webT = Math.max(0, webT - dt);
  shake = Math.max(0, shake - dt * 30);
  for (const e of eshots) {
    e.x += e.vx * dt; e.y += e.vy * dt; e.life -= dt; e.rot += dt * 8;
    if (terBox(e.x, e.y)) { e.life = 0; pop('fx2-hit', e.x, e.y, 30, 0.2, 0.3); continue; }
    if (Math.hypot(px - e.x, py - (e.y + 10)) < 14 + e.size * 0.25) {
      e.life = 0;
      if (e.web) { webT = 2.2; banner = { text: '🕸️ 거미줄에 걸렸어요! 잠깐 느려져요', t: 1.4 }; }
      dmgSrc = 'shot'; hurtPlayer(e.dmg); dmgSrc = 'melee';
      pop('fx2-hit', px, py - 20, 40, 0.25, 0.3);
    }
  }
  eshots = eshots.filter((e) => e.life > 0);
  tickUlt(dt);
  for (const b of booms) b.t += dt;
  booms = booms.filter((b) => b.t < BOOM_LIFE);
  for (const l of lanes) l.t += dt;
  lanes = lanes.filter((l) => l.t < 1.6);
  for (const d of drops) {
    d.t += dt;
    if (d.t >= 0.55 && d.t - dt < 0.55) {
      for (const m of inRange(d.x2, d.y2, d.r)) hurtMob(m, d.dmg, d.owner, 30, d.x2, d.y2);
      if (d.fall) rings.push({ x: d.x2, y: d.y2, r: 0, max: d.r, t: 0, color: d.owner.cat.weapon.color, img: fxImg(d.owner.cat) }); else explode(d.x2, d.y2, Math.min(95, d.r * 0.95));
      if (d.fall) pop('fx2-hit', d.x2, d.y2 - 10, 70, 0.3, 0.4);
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
  for (const o of sprays) o.t += dt;
  sprays = sprays.filter((o) => o.t < SPRAY_LIFE);
  pops = pops.filter((o) => o.t < o.life);
  for (const f of floats) { f.t += dt; f.y -= 30 * dt; }
  floats = floats.filter((f) => f.t < 0.7);
}

/** 바닥에 생선이 많이 쌓이면 가까이 있는 것끼리 큰 생선 하나로 합친다 (경험치 합계는 그대로) */
let gemAt = 0;
function mergeGems(): void {
  const cell = new Map<string, Gem>(), z = gems.length > 160 ? 110 : 72;
  for (const g of gems) {
    if (g.kind !== 'xp' || g.pull) continue;
    const c = Math.hypot(g.x - px, g.y - py) < 170 ? 40 : z; // 가까이 있는 것은 덜 뭉친다
    const k = `${c},${Math.floor(g.x / c)},${Math.floor(g.y / c)}`, o = cell.get(k);
    if (o) { o.v += g.v; g.v = -1; } else cell.set(k, g);
  }
  gems = gems.filter((g) => g.v >= 0);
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
      if (g.kind === 'xp') { gainXp(val); if (rel.fish && ++fishN >= 25) { fishN = 0; for (const p of team) p.cd = 0; pop('fx-reward', 0, -40, 90, 0.5, 0.3, true); } } else if (g.kind === 'heal' && rel.vamp) sound.play('pop'); else if (g.kind === 'heal') { hp = Math.min(hpMax, hp + 30); floats.push({ x: px, y: py - 50, text: '+30', t: 0, color: '#7dff9a', size: 16 }); sound.play('heal'); pop('fx-heal', 0, -30, 90, 0.8, 0.1, true); }
      else if (g.kind === 'magnet') { for (const o of gems) if (o.kind === 'xp') o.pull = true; sound.play('gacha'); banner = { text: '🧲 참치 자석! 생선을 몽땅 모아요', t: 1.6 }; pop('fx-magnet', 0, -20, 150, 0.9, 0.3, true); }
      else if (g.kind === 'bomb') fishBomb();
      else if (g.kind === 'bell') { shieldT = 6; sound.play('bell'); banner = { text: '🔔 황금 방울! 6초 동안 무적', t: 1.8 }; }
      else if (g.kind === 'chest') openChest();
      else if (g.kind in EL) elemItem(g.kind as Elem);
    }
  }
  gems = gems.filter((g) => g.v >= 0);
  if (gems.length > 90 && t >= gemAt) { gemAt = t + 0.5; mergeGems(); }
  // 생선이 너무 많아지면 멀리 있는 것끼리 합친다
  if (gems.length > 400) {
    const keep = gems.filter((g) => g.kind !== 'xp' || Math.hypot(g.x - px, g.y - py) < 700);
    const lost = gems.filter((g) => g.kind === 'xp' && Math.hypot(g.x - px, g.y - py) >= 700).reduce((a, g) => a + g.v, 0);
    gems = keep;
    if (lost > 0) { const p = edgePoint(-80); gems.push({ x: p.x, y: p.y, v: lost, pull: false, kind: 'xp' }); }
  }
}
function onScreen(m: Mob): boolean { return !m.dead && Math.abs(m.x - px) < VW / 2 + 20 && Math.abs(m.y - py) < VH / 2 + 20; }
function elemItem(k: Elem): void {
  runStat.items = (runStat.items ?? 0) + 1;
  const e = EL[k];
  buffEl = k; buffT = 20;
  const img = getWorld(e.img);
  const pw = 40 + tE() / 5;
  if (k === 'fire') {
    for (let i = 0; i < 3; i++) spray('fire', px, py, 90 + i * 75, i * 0.1);
    for (const m of inRange(px, py, 260)) { hurtMob(m, pw, null, 30, px, py, '#ffa24a'); m.burnT = 4; m.burnD = Math.max(m.burnD ?? 0, pw * 0.3); }
  } else if (k === 'ice') {
    for (const m of mobs) if (onScreen(m)) { if (m.boss) { m.slowT = 4; m.slowAmt = 0.5; } else stun(m, 2.5, true, true); }
    mobs.filter(onScreen).sort(() => Math.random() - 0.5).slice(0, 14).forEach((m, i) => spray('water', m.x, m.y + 8, 40, i * 0.03));
    spray('water', px, py + 10, 110);
  } else if (k === 'poison') {
    for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 50 + (i * 53) % 190; spray('poison', px + Math.cos(a) * r, py + Math.sin(a) * r * 0.8, 58, i * 0.05); }
    for (const m of inRange(px, py, 300)) { m.psnT = 6; m.psnD = Math.max(m.psnD ?? 0, pw * 0.25); m.slowT = 3; m.slowAmt = 0.3; }
  } else {
    const list = mobs.filter(onScreen).sort(() => Math.random() - 0.5).slice(0, 12);
    for (const m of list) { bolts.push({ pts: [{ x: m.x + (Math.random() - 0.5) * 60, y: m.y - 420 }, { x: m.x + (Math.random() - 0.5) * 30, y: m.y - 200 }, { x: m.x, y: m.y }], t: 0, gold: true, seed: Math.random() }); pops.push({ img, name: '', x: m.x, y: m.y - 20, t: 0, life: 0.35, size: 50, grow: 0.2 }); hurtMob(m, pw * 1.6, null, 0, m.x, m.y, '#ffe14a'); }
  }
  shake = Math.max(shake, 5);
  sound.play(k === 'zap' ? 'zap' : k === 'ice' ? 'splash' : 'boom');
  banner = { text: `${e.icon} ${e.item}! 20초 동안 모든 공격에 ${e.name} 효과`, t: 2.4 };
}
function comboReward(): void {
  const c = combo;
  gainXp(Math.min(30, Math.round(c / 5)));
  runCoins += Math.min(8, 1 + Math.floor(c / 100));
  floats.push({ x: px, y: py - 90, text: `🔥 ${c} 콤보! 보너스`, t: 0, color: '#ffb84a', size: 22 });
  sound.play('discover');
}
const HAZ_ITEMS = ['decor-plant', 'decor-teddy', 'decor-cake'];
const hazImg = (h: Hazard): HTMLImageElement | null => getWorld(h.dmg ? 'fx-fusebomb' : HAZ_ITEMS[Math.abs(Math.floor(h.x * 7)) % HAZ_ITEMS.length]);
let ultHit = 0, stomps: { x: number; y: number; t: number; f: number; hit: boolean }[] = [];
const STOMP = 0.16;
function tickUlt(dt: number): void {
  tickStyle(dt);
  if (ultHit > 0 && (ultHit -= dt) <= 0) {
    const pw = (220 + tE() * 2.4) * (1 + level * 0.03);
    for (const m of mobs) if (onScreen(m)) hurtMob(m, m.boss ? (m.maxHp * 0.07) / P.dmg() : pw, null, 40, px, py, '#ffd84d');
  }
  for (const q of stomps) {
    q.t += dt;
    if (!q.hit && q.t >= STOMP) {
      q.hit = true; shake = Math.max(shake, 7); sound.play('thud');
      pops.push({ img: getWorld('fx-dirt'), name: '', x: q.x, y: q.y + 6, t: 0, life: 0.34, size: 74, grow: 0.6 });
    }
  }
  stomps = stomps.filter((q) => q.t < 0.72);
}
/** 내리찍는 앞발: 위에서 뚝 떨어져 납작해졌다가 다시 올라간다 */
function drawStomps(): void {
  const im = surv('fx2-paw'); if (!im) return;
  for (const q of stomps) {
    if (q.t < 0) continue;
    const fall = Math.min(1, q.t / STOMP), up = Math.max(0, (q.t - 0.5) / 0.22), sq = q.t > STOMP ? Math.max(0, 1 - (q.t - STOMP) / 0.12) : 0;
    const w = 104 * (1 + 0.16 * sq), h = 177 * (1 - 0.16 * sq);
    ctx.save(); ctx.translate(q.x, q.y + 22 - 300 * (1 - fall * fall) - 90 * up * up); ctx.scale(q.f, 1);
    ctx.globalAlpha = Math.min(1, fall * 2) * (1 - up); ctx.drawImage(im, -w / 2, -h, w, h); ctx.restore();
  }
  ctx.globalAlpha = 1;
}
// ── 시너지 ──
const SYN_NAME: Record<Arche, string> = { proj: '연사', orbit: '빙글', pulse: '충격파', field: '장판', beam: '광선', chain: '번개 사슬', lob: '폭격', boom: '부메랑', cone: '부채꼴', summon: '새끼냥', strike: '근접' };
const EL_SYN: Record<Elem, string> = { fire: '🔥 불바다: 화상 +60%', poison: '☠️ 맹독: 독 +50% · 더 느리게', ice: '❄️ 얼음왕국: 4번이면 꽁꽁', zap: '⚡ 번개폭풍: 튈 확률 55%' };
function synAr(ar: Arche): number { let n = 0; for (const p of team) if (AR(p.cat) === ar) n++; return n; }
function synEl(e: Elem): boolean { let n = 0; for (const p of team) if (p.el === e) n++; return n >= 2; }
function synList(): { key: string; text: string; color: string }[] {
  const out: { key: string; text: string; color: string }[] = [];
  for (const ar of new Set(team.map((p) => AR(p.cat)))) {
    const n = synAr(ar);
    if (n >= 2) out.push({ key: `${ar}${n >= 3 ? 3 : 2}`, text: `🔗 ${SYN_NAME[ar]} ×${n}: 피해 +${n >= 3 ? 30 : 15}%${n >= 3 ? ' · 간격 -10%' : ''}`, color: '#9dff8a' });
  }
  for (const e of ELS) if (synEl(e)) out.push({ key: e, text: EL_SYN[e], color: EL[e].color });
  return out;
}
// ── 돌발 미션 ──
const questVal = () => (!quest ? 0 : quest.kind === 'kill' ? kills - quest.base : quest.kind === 'combo' ? combo : quest.max - quest.life);
const questText = () => (!quest ? '' : quest.kind === 'kill' ? `${quest.max}초 안에 쥐 ${quest.goal}마리!` : quest.kind === 'combo' ? `${quest.max}초 안에 콤보 ${quest.goal}!` : `${quest.max}초 동안 한 대도 안 맞기!`);
function questEnd(ok: boolean): void {
  if (!quest) return;
  if (ok) {
    gems.push({ x: px + 50, y: py - 10, v: 0, pull: false, kind: 'chest' });
    runCoins += 10; runStat.quests = (runStat.quests ?? 0) + 1;
    banner = { text: '🎯 돌발 미션 성공! 보물 상자 등장', t: 2 }; sound.play('gacha');
  } else { banner = { text: '😿 돌발 미션 실패…', t: 1.4 }; sound.play('click'); }
  quest = null; nextQuest = t + 60 + Math.random() * 25;
}
// ── 판을 바꾸는 것들: 보물(규칙) · 합체기 · 대장마다 다른 대시와 필살기 · 방 규칙 ──
/** 이번 판에 고른 보물 */
let rel: Record<string, number> = {}, relN = 0, relicQ = 0, relicT = 0, bubble = false, bubbleT = 0, stillT = 0, fishN = 0, vampN = 0, trailT = 0, thornT = 0;
/** 잠시 뒤에 일어날 일 (연달아 터지는 이펙트용) */
let later: { t: number; f: () => void }[] = [];
const after = (sec: number, f: () => void): void => { later.push({ t: sec, f }); };
let fuses: { x: number; y: number; r: number; t: number; max: number; dmg: number }[] = [];
let deadPops: { x: number; y: number; t: number }[] = [];
let hideT = 0, hideCd = 0, nipT = 0, hideX = 0, hideY = 0, roomSaid = false;
const inRoom = (id: string) => gimRoom === id || (isEndless() && id !== 'bathroom');
function resetPlay(): void {
  rel = {}; relN = 0; relicQ = 0; relicT = 0; bubble = false; bubbleT = 0; stillT = 0; fishN = 0; vampN = 0; trailT = 0; thornT = 0;
  later = []; fuses = []; fires = []; deadPops = []; hideT = 0; hideCd = 0; nipT = 0; roomSaid = false; relicMode = false;
  fuseCd = {}; fuseGap = 0; fuseShow = null; fuseNew = []; style = null; dashHit.clear(); dashN = 1; dashSp = 3.4; slipX = slipY = 0; litPatch.clear();
  if (!simOn && !benchOn) relicOpen0 = relicOpen();
}
/** 한곳에 터지는 피해 */
function blast(x: number, y: number, r: number, dmg: number, by: Pal | null = null, kn = 30): void {
  for (const m of inRange(x, y, r)) hurtMob(m, dmg, by, kn, x, y);
  // 폭발이 겹치면 연기까지 그리지 않고 가벼운 그림 한 장으로 (느린 휴대폰에서도 부드럽게)
  if (booms.length < 7) explode(x, y, Math.min(95, r * 0.9)); else if (pops.length < 60) pops.push({ img: sImg('fx/boom'), name: '', x, y: y - 8, t: 0, life: 0.3, size: Math.min(120, r * 1.3), grow: 0.4 });
  shake = Math.max(shake, 3); sound.play('boom');
}
/** 대장 기술의 기본 위력 (시간이 갈수록 적도 단단해져서 같이 오른다) */
const dashPow = () => (34 + tE() * 0.55) * (1 + level * 0.03);

interface Relic { name: string; img: string; desc: string; color: string; bet?: boolean; ok?: () => boolean; need?: { text: string; val: () => number; goal: number } }
const RELICS: Record<string, Relic> = {
  bombdash: { name: '폭탄 꾹꾹이', img: 'fx/fusebomb', desc: '대시하면 지나간 자리에 폭탄 3개가 떨어져요', color: '#ff8a3c' },
  thorn: { name: '고슴도치 털', img: 'enemies/hedgehog', desc: '맞으면 가시가 터져 주변 적을 크게 밀쳐내요', color: '#c98a4a' },
  loaf: { name: '식빵 자세', img: 'surv/fx2-cushion', desc: '가만히 서 있으면 모든 스킬이 1.8배 빨라져요', color: '#ff8ab4' },
  trail: { name: '우다다 발열', img: 'surv/fx2-mat', desc: '걸어간 자리에 뜨거운 장판이 깔려요', color: '#ff7a2e' },
  chain: { name: '연쇄 폭발', img: 'fx/boom', desc: '쓰러진 적이 20% 확률로 펑! 옆의 적도 휘말려요', color: '#ff5a3c' },
  vamp: { name: '흡혈 송곳니', img: 'fx/chomp', desc: '30마리 잡을 때마다 체력 3% 회복. 대신 츄르와 그루밍 회복이 사라져요', color: '#d0486a', bet: true },
  big: { name: '거대 고양이', img: 'fx/bigpaw', desc: '대장이 커져요! 할퀴기 피해 4배, 범위 1.5배. 대신 조금 느려져요', color: '#e0a040' },
  fish: { name: '보석 탄환', img: 'surv/gem3', desc: '보석 25개를 주울 때마다 모든 스킬이 바로 나가요', color: '#4fc3ff' },
  gold: { name: '황금 발바닥', img: 'fx/coin', desc: '적이 코인을 떨어뜨려요. 이번 판 코인 10개마다 피해 +3% (최대 60%)', color: '#ffb800', need: { text: '보물 상자 10개 열기', val: () => life('chests'), goal: 10 } },
  hungry: { name: '배고픈 욕심', img: 'fx/bowl', desc: '경험치 2배! 대신 보석이 끌려오지 않아 직접 주워야 해요', color: '#6aa8ff', bet: true, need: { text: '쥐 1000마리 잡기', val: () => meta.dexTotal ?? 0, goal: 1000 } },
  shadow: { name: '그림자 대시', img: 'fx/shadow', desc: '대시로 적을 베어요. 하나라도 쓰러뜨리면 대시가 바로 충전!', color: '#8a5cff', need: { text: '한 판에 콤보 150', val: () => life('combo'), goal: 150 } },
  rage: { name: '성난 갈기', img: 'fx/mane', desc: '필살기 게이지가 2배로 차고, 맞을 때마다 더 차올라요', color: '#ff9a2e', need: { text: '보스 5마리 잡기', val: () => life('bosses'), goal: 5 } },
  solo: { name: '단짝 약속', img: 'surv/ic-friend', desc: '새 친구가 더는 오지 않아요. 대신 지금 고양이들 피해 +70%', color: '#ff7ab0', bet: true, ok: () => team.length <= 4 && !mod.solo, need: { text: '방 2개 되찾기', val: () => STAGES.filter((s) => anyClear(s.id)).length, goal: 2 } },
  echo: { name: '메아리 방울', img: 'fx/bell', desc: '스킬이 25% 확률로 한 번 더 나가요', color: '#ffd23c', need: { text: '합체기 3가지 발견', val: () => Object.keys(meta.fuse ?? {}).length, goal: 3 } },
  glass: { name: '한 방 승부', img: 'fx/spark', desc: '피해 3배! 대신 한 대만 맞아도 쓰러져요. 10초마다 막아 주는 거품이 생겨요', color: '#ff3b5c', bet: true, need: { text: '방 4개 되찾기', val: () => STAGES.filter((s) => anyClear(s.id)).length, goal: 4 } },
};
/** 보물·합체기를 얻을수록 적도 단단해진다 (다 모으면 너무 쉬워지는 것을 막는다) */
const KIT = { hp: 0.18, fuse: 0.1, atk: 0.12 };
const kitHp = () => 1 + KIT.hp * relN + KIT.fuse * Object.keys(fuseCd).length;
const relicReady = (id: string) => { const n = RELICS[id].need; return !n || n.val() >= n.goal; };
const relicOpen = () => Object.keys(RELICS).filter(relicReady);
let relicOpen0: string[] = [];
/** 가장 가까운 다음 해금 */
function nextRelic(): { id: string; v: number; goal: number } | null {
  const l = Object.keys(RELICS).filter((k) => !relicReady(k)).map((id) => { const n = RELICS[id].need!; return { id, v: n.val(), goal: n.goal }; });
  return l.sort((a, b) => b.v / b.goal - a.v / a.goal)[0] ?? null;
}
const relDmg = () => (relN ? (rel.glass ? 3 : 1) * (rel.solo ? 1.7 : 1) * (rel.gold ? 1 + Math.min(0.6, Math.floor(runCoins / 10) * 0.03) : 1) : 1);
function openRelic(): void {
  const ids = Object.keys(RELICS).filter((k) => !rel[k] && (simOn || relicReady(k)) && (RELICS[k].ok?.() ?? true)).sort(() => Math.random() - 0.5);
  // 내기 보물은 한 번에 하나까지만
  const pick = ids.filter((k) => !RELICS[k].bet).slice(0, 3), bet = ids.find((k) => RELICS[k].bet);
  if (bet && pick.length === 3 && Math.random() < 0.6) pick[2] = bet; else if (bet && pick.length < 3) pick.push(bet);
  if (!pick.length) return;
  cards = pick.map((id) => ({ kind: 'relic', id, title: RELICS[id].name, desc: RELICS[id].desc, tag: RELICS[id].bet ? '내기' : meta.relic?.[id] ? '보물' : 'NEW', color: RELICS[id].color }));
  treeMode = true; relicMode = true; pathMode = false; banMode = false;
  cardsAt = performance.now(); state = 'pick'; stick = null;
  sound.play('gacha');
}
function takeRelic(id: string): void {
  relicMode = false; rel[id] = 1; relN++;
  if (!simOn && !benchOn) { const r = (meta.relic ??= {}); r[id] = (r[id] ?? 0) + 1; saveMeta(); }
  if (id === 'glass') { hp = hpMax = 1; bubble = true; }
  banner = { text: `💎 ${RELICS[id].name}! ${RELICS[id].desc}`, t: 3 };
  pop('fx-reward', 0, -40, 170, 0.9, 0.4, true);
}
function relicKill(m: Mob): void {
  if (rel.vamp && ++vampN >= 30) { vampN = 0; hp = Math.min(hpMax, hp + hpMax * 0.03); pops.push({ img: sImg('fx/chomp'), name: '', x: 0, y: -46, t: 0, life: 0.4, size: 52, grow: 0.2, follow: true }); }
  if (rel.gold && Math.random() < 0.012) { runCoins++; floats.push({ x: m.x, y: m.y - 30, text: '🪙+1', t: 0, color: '#ffd84d', size: 13 }); }
  if (rel.chain && deadPops.length < 10 && Math.random() < 0.2) deadPops.push({ x: m.x, y: m.y, t: 0.12 });
}
function relicHurt(): void {
  if (rel.rage) ult = Math.min(ULT_NEED, ult + 8);
  if (rel.thorn && thornT <= 0) {
    thornT = 0.6;
    for (const m of inRange(px, py, 175)) hurtMob(m, dashPow() * 2.2, null, 70, px, py);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; pops.push({ img: sImg('fx/sting') ?? sImg('fx/spark'), name: '', x: px + Math.cos(a) * 105, y: py + Math.sin(a) * 90, t: 0, life: 0.35, size: 54, grow: 0.4 }); }
    sound.play('scratch');
  }
}
let matPal: Pal | null = null;
function tickRelics(dt: number): void {
  if (relicQ > 0 && clearT <= 0 && (relicT -= dt) <= 0 && state === 'play') { relicQ--; relicT = 0.6; openRelic(); }
  if (!relN) return;
  thornT -= dt;
  if (rel.glass) { hpMax = 1; hp = Math.min(hp, 1); if (!bubble && (bubbleT += dt) >= 10) { bubble = true; sound.play('bell'); floats.push({ x: px, y: py - 90, text: '🫧 거품 보호막!', t: 0, color: '#9fe8ff', size: 16 }); } }
  if (rel.loaf) { const was = stillT; stillT = moving || dashT > 0 ? 0 : stillT + dt; if (was <= 0.4 && stillT > 0.4) floats.push({ x: px, y: py - 84, text: '🍞 식빵 자세!', t: 0, color: '#ffd9a0', size: 16 }); }
  if (rel.trail && moving && (trailT -= dt) <= 0) {
    trailT = 0.42;
    if (!matPal || matPal.src !== team[0]) matPal = { ...newPal(CAT_BY_ID.britgold), src: team[0] };
    pools.push({ x: px, y: py + 8, r: 42, life: 2.2, tick: 0, dmg: dashPow() * 0.42, owner: matPal, slow: 0.2, seed: Math.random() * 100, max: 2.2 });
  }
  if (deadPops.length) {
    const go = deadPops.filter((d) => (d.t -= dt) <= 0); deadPops = deadPops.filter((d) => d.t > 0);
    for (const d of go) blast(d.x, d.y, 78, dashPow() * 0.9, null, 18);
  }
}

// ── 합체기: 서로 다른 두 종류의 고양이를 둘 다 Lv.4 이상 키우면 저절로 터진다 ──
const FUSE_LV = 4, FUSE_EVERY = 9;
interface Fuse { a: Arche; b: Arche; name: string; desc: string; img: string; color: string; cast: (a: Pal, b: Pal, d: number) => boolean }
let fuseGap = 0, fuseCd: Record<string, number> = {}, fuseNew: string[] = [];
let fuseShow: { id: string; a: string; b: string; t: number; first: boolean } | null = null;
const seen0 = (n: number): Mob[] => mobs.filter(onScreen).sort(() => Math.random() - 0.5).slice(0, n);
/** 서로 떨어진 자리 n곳 (적이 있는 곳부터) */
function spots(n: number, gap: number): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = [];
  for (const m of seen0(60)) if (out.length < n && out.every((o) => Math.hypot(o.x - m.x, o.y - m.y) > gap)) out.push({ x: m.x, y: m.y });
  return out;
}
const skyBolt = (x: number, y: number, gold: boolean): void => { bolts.push({ pts: [{ x: x + (Math.random() - 0.5) * 70, y: y - 430 }, { x: x + (Math.random() - 0.5) * 40, y: y - 210 }, { x, y }], t: 0, gold, seed: Math.random() }); };
const FUSES: Record<string, Fuse> = {
  shieldshot: { a: 'orbit', b: 'proj', name: '방패 난사', desc: '돌던 방패가 사방으로 날아가 적을 꿰뚫어요', img: 'surv/fx2-shield', color: '#e8b06a', cast: (a, b, d) => {
    for (let k = 0; k < 2; k++) after(k * 0.28, () => { for (let i = 0; i < 12; i++) { const g = ((i + k * 0.5) / 12) * Math.PI * 2; shots.push({ x: px + Math.cos(g) * 50, y: py + Math.sin(g) * 50, vx: Math.cos(g) * 440, vy: Math.sin(g) * 440, life: 0.95, dmg: d * 0.75, pierce: 4, hit: new Set(), owner: b, r: 20, kind: 'shot', t: 0, knock: 20, img: a.cat.weapon.fx === 'cushion' ? 'fx2-cushion' : 'fx2-shield' }); } sound.play('throw'); });
    return true;
  } },
  galebomb: { a: 'cone', b: 'lob', name: '돌개바람 폭격', desc: '폭탄이 바람을 타고 소용돌이치며 떨어져요', img: 'fx/gust', color: '#7fd0ff', cast: (_a, b, d) => {
    for (let i = 0; i < 12; i++) { const g = i * 0.95, r = 80 + i * 17; drops.push({ x: px, y: py - 20, x2: px + Math.cos(g) * r, y2: py + Math.sin(g) * r * 0.85, t: -i * 0.09, r: 88, dmg: d * 0.95, owner: b }); }
    pops.push({ img: sImg('fx/gust'), name: '', x: px, y: py - 30, t: 0, life: 0.8, size: 130, grow: 0.5 }); sound.play('throw');
    return true;
  } },
  moonslash: { a: 'orbit', b: 'strike', name: '회전 참격', desc: '내 둘레를 크게 돌며 베고, 날아오는 것도 지워요', img: 'surv/evo-orbit', color: '#ffb04a', cast: (_a, b, d) => {
    const g0 = Math.random() * 6;
    for (let i = 0; i < 16; i++) after(i * 0.045, () => {
      const g = g0 + (i / 8) * Math.PI * 2, r = i < 8 ? 105 : 185, x = px + Math.cos(g) * r, y = py + Math.sin(g) * r;
      for (const m of inRange(x, y, 72)) hurtMob(m, d * 0.8, b, 34, px, py);
      for (const e of eshots) if (Math.hypot(e.x - px, e.y - py) < 230) e.life = 0;
      pops.push({ img: sImg(i % 2 ? 'fx/claw' : 'fx/file'), name: '', x, y, t: 0, life: 0.3, size: 104, grow: 0.25 }); if (i % 4 === 0) sound.play('scratch');
    });
    return true;
  } },
  pawbarrage: { a: 'proj', b: 'cone', name: '냥냥 산탄', desc: '적이 가장 몰린 쪽으로 부채꼴 탄막을 세 번 쏴요', img: 'surv/evo-proj', color: '#6fc8ff', cast: (a, _b, d) => {
    const tg = densest(px, py, 460); if (!tg) return false;
    for (let k = 0; k < 3; k++) after(k * 0.2, () => { const g0 = Math.atan2(tg.y - py, tg.x - px); for (let i = 0; i < 11; i++) { const g = g0 + (i / 10 - 0.5) * 1.15; shots.push({ x: px, y: py - 12, vx: Math.cos(g) * 540, vy: Math.sin(g) * 540, life: 0.85, dmg: d * 0.6, pierce: 2, hit: new Set(), owner: a, r: 16, kind: 'shot', t: 0, knock: 18 }); } sound.play('throw'); });
    return true;
  } },
  blackhole: { a: 'field', b: 'lob', name: '블랙홀 폭탄', desc: '적을 한곳으로 빨아들인 뒤 크게 터뜨려요', img: 'fx/whirl', color: '#5fa0ff', cast: (a, b, d) => {
    const tg = densest(px, py, 420); if (!tg) return false;
    pools.push({ x: tg.x, y: tg.y, r: 150, life: 1.5, tick: 0, dmg: d * 0.15, owner: a, slow: 0.5, seed: Math.random() * 100, max: 1.5, vortex: true });
    after(1.45, () => { for (let i = 0; i < 3; i++) explode(tg.x + (Math.random() - 0.5) * 110, tg.y + (Math.random() - 0.5) * 80, 70, i * 0.06); blast(tg.x, tg.y, 175, d * 2.4, b, 40); shake = Math.max(shake, 8); });
    sound.play('splash');
    return true;
  } },
  swampquake: { a: 'pulse', b: 'field', name: '늪지 지진', desc: '땅이 울리며 내 둘레에 장판이 잔뜩 솟아나요', img: 'fx/quake', color: '#a8e06a', cast: (a, b, d) => {
    rings.push({ x: px, y: py, r: 0, max: 230, t: 0, color: '#fff', img: sImg('fx/quake') });
    for (const m of inRange(px, py, 230)) { hurtMob(m, d * 0.5, a, 30); if (!m.boss) stun(m, 0.9); }
    for (let i = 0; i < 8; i++) { const g = (i / 8) * Math.PI * 2; pools.push({ x: px + Math.cos(g) * 140, y: py + Math.sin(g) * 115, r: 64, life: 3.4, tick: i * 0.05, dmg: d * 0.28, owner: b, slow: 0.55, seed: Math.random() * 100, max: 3.4 }); }
    shake = Math.max(shake, 7); sound.play('thud');
    return true;
  } },
  catpile: { a: 'pulse', b: 'strike', name: '떼로 덮치기', desc: '가장 튼튼한 적부터 차례로 덮쳐 기절시켜요', img: 'fx/pounce', color: '#ff9a4a', cast: (a, b, d) => {
    const l = mobs.filter(onScreen).sort((x, y) => y.hp - x.hp).slice(0, 7); if (!l.length) return false;
    l.forEach((m, i) => after(i * 0.11, () => {
      for (const o of inRange(m.x, m.y, 84)) { hurtMob(o, d * 1.15, o.uid % 2 ? a : b, 20, m.x, m.y); if (!o.boss) stun(o, 0.9); }
      pops.push({ img: sImg('fx/pounce'), name: '', x: m.x, y: m.y - 34, t: 0, life: 0.42, size: 92, grow: 0.15 }, { img: sImg('fx/quake'), name: '', x: m.x, y: m.y + 8, t: 0, life: 0.4, size: 120, grow: 0.3 }); sound.play('thud');
    }));
    return true;
  } },
  zapyarn: { a: 'chain', b: 'proj', name: '전기 털실', desc: '번개 실이 적들을 줄줄이 묶어 꼼짝 못 하게 해요', img: 'fx/yarnhit', color: '#ff8ac0', cast: (a, b, d) => {
    let cur = nearest(px, py, 460); if (!cur) return false;
    const hit = new Set<number>(), pts = [{ x: px, y: py - 14 }];
    for (let j = 0; j < 14 && cur; j++) { hit.add(cur.uid); pts.push({ x: cur.x, y: cur.y - 8 }); hurtMob(cur, d * 1.25, j % 2 ? a : b); if (!cur.boss) stun(cur, 1.5, false, true); pops.push({ img: sImg('fx/yarnhit'), name: '', x: cur.x, y: cur.y - 10, t: -j * 0.02, life: 0.8, size: 56, grow: 0.15 }); cur = nearest(cur.x, cur.y, 230, hit); }
    for (let k = 0; k < 3; k++) after(k * 0.22, () => bolts.push({ pts, t: 0, gold: k === 1, seed: Math.random() }));
    sound.play('zap');
    return true;
  } },
  stormfall: { a: 'chain', b: 'lob', name: '번개 유성', desc: '벼락이 여기저기 떨어지고, 떨어진 자리끼리 번개가 이어져요', img: 'fx/meteor', color: '#ffd23c', cast: (a, b, d) => {
    const at = spots(7, 105); if (!at.length) return false;
    at.forEach((q, i) => after(i * 0.1, () => { skyBolt(q.x, q.y, true); blast(q.x, q.y, 88, d * 0.95, b, 20); }));
    after(at.length * 0.1 + 0.15, () => { bolts.push({ pts: [...at, at[0]], t: 0, gold: false, seed: Math.random() }); for (const q of at) for (const m of inRange(q.x, q.y, 80)) hurtMob(m, d * 0.5, a); sound.play('zap'); });
    return true;
  } },
  mirrorbeam: { a: 'beam', b: 'orbit', name: '거울 광선', desc: '방패에 부딪힌 광선이 여덟 방향으로 갈라져요', img: 'surv/evo-beam', color: '#d79bff', cast: (a, _b, d) => {
    for (let k = 0; k < 2; k++) after(k * 0.32, () => {
      for (let i = 0; i < 8; i++) {
        const g = ((i + k * 0.5) / 8) * Math.PI * 2, cx = Math.cos(g), cy = Math.sin(g), len = 420;
        beams.push({ x: px, y: py - 12, a: g, len, w: 22, t: 0, evo: true });
        for (const m of mobs) { if (m.dead) continue; const rx = m.x - px, ry = m.y - py, al = rx * cx + ry * cy; if (al > 0 && al < len && Math.abs(-rx * cy + ry * cx) < 14 + m.def.size * 0.6) hurtMob(m, d * 0.95, a, 6); }
      }
      sound.play('laser');
    });
    return true;
  } },
  bombcub: { a: 'summon', b: 'lob', name: '폭탄 배달냥', desc: '새끼 고양이들이 폭탄을 안고 적에게 달려가요', img: 'fx/cub', color: '#ff9a2a', cast: (a, _b, d) => {
    for (let i = 0; i < 7; i++) { const g = (i / 7) * Math.PI * 2; shots.push({ x: px + Math.cos(g) * 30, y: py + Math.sin(g) * 30, vx: Math.cos(g) * 260, vy: Math.sin(g) * 260, life: 5, dmg: d * 1.3, pierce: 0, hit: new Set(), owner: a, r: 16, kind: 'kit', t: 0, knock: 0, bomb: 96 }); }
    sound.play('meow-hi');
    return true;
  } },
  boomstorm: { a: 'boom', b: 'cone', name: '부메랑 회오리', desc: '부메랑이 바람을 타고 끝없이 휘몰아쳐요', img: 'surv/evo-boom', color: '#5cc8ff', cast: (a, _b, d) => {
    const g0 = Math.random() * 6;
    for (let i = 0; i < 16; i++) after(i * 0.06, () => { const g = g0 + i * 0.62; shots.push({ x: px, y: py, vx: Math.cos(g) * 460, vy: Math.sin(g) * 460, life: 1.6, dmg: d * 0.8, pierce: 999, hit: new Set(), owner: a, r: 22, kind: 'boom', t: 0, knock: 14 }); });
    sound.play('wheel');
    return true;
  } },
};
const fuseOf = (x: Arche, y: Arche): string | null => Object.keys(FUSES).find((k) => (FUSES[k].a === x && FUSES[k].b === y) || (FUSES[k].a === y && FUSES[k].b === x)) ?? null;
/** 카드에 붙는 한마디: 이 고양이를 넣으면(키우면) 합체기가 될 수 있다 */
/** 첫 판 처음 카드 몇 장은 용어·버튼 없이 고르기만 하게 한다 */
const plainCards = () => firstRun() && level <= 5;
function fuseHint(ar: Arche, me?: Pal): string {
  if (!NEWB.fuse || plainCards()) return '';
  const ks = team.filter((p) => p !== me && (!me || p.lv >= FUSE_LV)).map((p) => fuseOf(ar, AR(p.cat))).filter((k): k is string => !!k && fuseCd[k] === undefined);
  if (!ks.length) return '';
  const k = ks.find((x) => !meta.fuse?.[x]) ?? ks[0];
  return meta.fuse?.[k] ? ` · 💫 합체기 ${FUSES[k].name}` : ' · 💫 새 합체기 재료!';
}
/** 지금 켜진 합체기와 짝이 되는 두 고양이 */
function fusePairs(): { id: string; a: Pal; b: Pal }[] {
  const out: { id: string; a: Pal; b: Pal }[] = [];
  for (const [id, f] of Object.entries(FUSES)) {
    let a: Pal | null = null, b: Pal | null = null;
    for (const p of team) { if (p.lv < FUSE_LV) continue; const k = AR(p.cat); if (k === f.a && (!a || p.lv > a.lv)) a = p; if (k === f.b && (!b || p.lv > b.lv)) b = p; }
    if (a && b) out.push({ id, a, b });
  }
  return out;
}
function tickFuse(dt: number): void {
  if (fuseShow && (fuseShow.t -= dt) <= 0) fuseShow = null;
  if (benchOn || !NEWB.fuse) return;
  fuseGap -= dt;
  for (const { id, a, b } of fusePairs()) {
    const isNew = fuseCd[id] === undefined;
    if (isNew) {
      fuseCd[id] = 0.9;
      const first = !meta.fuse?.[id];
      if (!simOn) {
        fuseShow = { id, a: a.cat.id, b: b.cat.id, t: 2.4, first };
        if (first) { (meta.fuse ??= {})[id] = 1; fuseNew.push(id); runCoins += 20; saveMeta(); }
        sound.play('discover');
      }
      continue;
    }
    if ((fuseCd[id] -= dt) > 0) continue;
    // 여러 개가 한꺼번에 겹치지 않고 하나씩 차례로 터진다
    if (fuseGap > 0) continue;
    if (!mobs.some(onScreen)) { fuseCd[id] = 0.5; continue; }
    const d = (stat(a).dmg + stat(b).dmg) * 0.7;
    if (!FUSES[id].cast(a, b, d)) { fuseCd[id] = 0.5; continue; }
    fuseGap = 1.3; fuseCd[id] = FUSE_EVERY * P.cd(); a.swing = b.swing = 1;
    if (floats.length < 50) floats.push({ x: px, y: py - 96, text: `💫 ${FUSES[id].name}!`, t: 0, color: FUSES[id].color, size: 18 });
  }
}

// ── 대장의 싸움 방식: 스킬 종류에 따라 대시와 필살기가 다르다 ──
type Style = 'gun' | 'guard' | 'hunt' | 'mage' | 'bomb';
const STYLE_OF: Record<Arche, Style> = { proj: 'gun', beam: 'gun', orbit: 'guard', pulse: 'guard', strike: 'hunt', boom: 'hunt', summon: 'hunt', cone: 'mage', chain: 'mage', field: 'bomb', lob: 'bomb' };
const STYLES: Record<Style, { name: string; dash: string; dashD: string; ult: string; ultD: string; img: string; dimg: string }> = {
  gun: { name: '명사수', dash: '구르기 사격', dashD: '대시하는 순간 대장 스킬이 바로 나가요', ult: '집중 사격', ultD: '3초 동안 화면의 적에게 탄을 퍼부어요', img: 'surv/evo-proj', dimg: 'fx/pounce' },
  guard: { name: '방패 대장', dash: '박치기', dashD: '부딪힌 적을 날려 버리고 기절시켜요', ult: '냥발 대지진', ultD: '거대한 앞발이 내리찍고 4초 동안 무적', img: 'surv/evo-pulse', dimg: 'fx/crash' },
  hunt: { name: '사냥꾼', dash: '연속 베기', dashD: '두 번 연달아 대시하며 지나간 적을 베어요', ult: '그림자 난무', ultD: '화면 곳곳을 순식간에 베어 버려요', img: 'surv/evo-strike', dimg: 'fx/swat' },
  mage: { name: '폭풍 술사', dash: '번개 걸음', dashD: '번쩍하고 멀리 이동하며 지나온 길에 번개가 쳐요', ult: '천둥 폭풍', ultD: '3초 동안 벼락이 쏟아져요', img: 'surv/evo-chain', dimg: 'fx/zap' },
  bomb: { name: '폭탄 장난꾼', dash: '폭탄 두고 튀기', dashD: '떠난 자리에 큰 폭탄을 남겨요', ult: '유성 폭격', ultD: '하늘에서 털실 유성이 쏟아져요', img: 'surv/evo-lob', dimg: 'fx/fusebomb' },
};
for (const s of Object.values(STYLES)) { sImg(s.img); sImg(s.dimg); }
for (const s of [...Object.values(RELICS), ...Object.values(FUSES)]) sImg(s.img);
for (const s of ['claw', 'file', 'gust', 'quake', 'pounce', 'yarnhit', 'meteor', 'sting', 'spark']) sImg(`fx/${s}`);
const styleOf = (): Style => STYLE_OF[AR(team[0]?.cat ?? CAT_BY_ID[leader])];
const dashMax = () => (styleOf() === 'hunt' ? 2 : 1);
const dashHit = new Set<number>();
let dashX = 0, dashY = 0, dashStyle: Style = 'gun';
function doDash(): void {
  if (state !== 'play' || dashN <= 0 || dashT > 0) return;
  const d = moveDir();
  if (d.x || d.y) { const l = Math.hypot(d.x, d.y); dashDx = d.x / l; dashDy = d.y / l; } else { dashDx = face; dashDy = 0; }
  const st = dashStyle = styleOf();
  dashN--; if (dashCd <= 0) dashCd = DASH_CD;
  dashT = st === 'mage' ? 0.11 : st === 'guard' ? 0.27 : 0.2; dashSp = st === 'mage' ? 9.5 : 3.4;
  dashHit.clear(); dashX = px; dashY = py;
  if (st === 'gun') team[0].cd = 0;
  else if (st === 'bomb') fuses.push({ x: px, y: py, r: 105, t: 0.65, max: 0.65, dmg: dashPow() * 2.4 });
  else if (st === 'mage') after(0.12, () => {
    bolts.push({ pts: [{ x: dashX, y: dashY - 14 }, { x: (dashX + px) / 2, y: (dashY + py) / 2 - 24 }, { x: px, y: py - 14 }], t: 0, gold: false, seed: Math.random() });
    const lx = px - dashX, ly = py - dashY, l = Math.hypot(lx, ly) || 1;
    creditId = team[0].cat.id;
    for (const m of mobs) { if (m.dead) continue; const rx = m.x - dashX, ry = m.y - dashY, al = (rx * lx + ry * ly) / l; if (al > -30 && al < l + 30 && Math.abs((-rx * ly + ry * lx) / l) < 58 + m.def.size * 0.4) { hurtMob(m, dashPow() * 1.7, null, 8, dashX, dashY); if (!m.boss) stun(m, 0.6); } }
    creditId = ''; sound.play('zap');
  });
  if (rel.bombdash) for (let i = 0; i < 3; i++) after(0.03 + i * 0.07, () => fuses.push({ x: px, y: py, r: 84, t: 0.5, max: 0.5, dmg: dashPow() * 1.5 }));
  pops.push({ img: sImg('fx/pounce'), name: '', x: px, y: py - 30, t: 0, life: 0.35, size: 70, grow: 0.2 });
  sound.play('click');
}
/** 대시하는 동안 부딪힌 적 */
function dashTick(): void {
  const cut = dashStyle === 'hunt' || !!rel.shadow, ram = dashStyle === 'guard';
  if (!cut && !ram) return;
  creditId = team[0].cat.id;
  for (const m of inRange(px, py, 52)) {
    if (dashHit.has(m.uid)) continue;
    dashHit.add(m.uid);
    if (ram) { hurtMob(m, dashPow() * 1.5, null, 90, px - dashDx * 40, py - dashDy * 40); if (!m.boss) stun(m, 0.8); pop('fx2-hit', m.x, m.y - 14, 54, 0.28, 0.3); }
    if (cut) { hurtMob(m, dashPow() * (dashStyle === 'hunt' ? 1.7 : 1.4), null, 4); pops.push({ img: sImg('fx/claw'), name: '', x: m.x, y: m.y - 14, t: 0, life: 0.26, size: 62, grow: 0.25 }); }
    if (rel.shadow && m.dead && dashN < 1) { dashN = 1; dashCd = dashN < dashMax() ? DASH_CD : 0; }
  }
  creditId = '';
}
const ultPow = () => (220 + tE() * 2.4) * (1 + level * 0.03);
/** 필살기 한 대: 보스는 전체 체력의 일부(k)만 */
const ultHurt = (m: Mob, mul: number, k: number, kn = 10): void => hurtMob(m, m.boss ? (m.maxHp * k) / P.dmg() : ultPow() * mul, null, kn, px, py, '#ffd84d');
let style: { k: Style; t: number; n: number } | null = null;
function doUlt(): void {
  if (state !== 'play' || ult < ULT_NEED) return;
  ultUsed = true; ult = 0; const k = styleOf();
  for (const p of team) p.cd = 0;
  shieldT = Math.max(shieldT, k === 'guard' ? 4 : 1.5);
  banner = { text: `🐾 ${STYLES[k].ult}!`, t: 1.6 };
  if (k !== 'guard') { style = { k, t: 0, n: 0 }; return; }
  ultHit = 0.16;
  // 앞발이 쥐가 몰린 곳을 차례로 내리찍는다. 서로 겹치지 않게 자리를 고른다
  stomps = [];
  if (!simOn) {
    const at = mobs.filter((m) => !m.dead && onScreen(m)).sort((a, b) => (b.boss ? 1 : 0) - (a.boss ? 1 : 0) || Math.random() - 0.5).map((m) => ({ x: m.x, y: m.y }));
    for (let i = 0; i < 14; i++) at.push({ x: px + (Math.random() - 0.5) * VW * 0.85, y: py + (Math.random() - 0.5) * VH * 0.75 });
    for (const q of at) if (stomps.length < 9 && stomps.every((o) => Math.hypot(o.x - q.x, o.y - q.y) > 135)) stomps.push({ ...q, t: -stomps.length * 0.075, f: Math.random() < 0.5 ? 1 : -1, hit: false });
  }
}
/** 여러 번에 나눠 터지는 필살기 */
function tickStyle(dt: number): void {
  if (!style) return;
  const u = style; u.t += dt;
  const [gap, total] = ({ gun: [0.25, 12], hunt: [0.07, 26], mage: [0.12, 25], bomb: [0.13, 15], guard: [1, 0] } as Record<Style, [number, number]>)[u.k];
  creditId = team[0].cat.id;
  while (u.n < total && u.t >= u.n * gap) {
    u.n++;
    const on = mobs.filter(onScreen), boss = on.find((m) => m.boss), tg = boss && u.n % 3 === 0 ? boss : on[Math.floor(Math.random() * on.length)];
    if (u.k === 'gun') {
      for (let i = 0; i < 9 && on.length; i++) {
        const m = i === 0 && boss ? boss : on[Math.floor(Math.random() * on.length)], g = Math.atan2(m.y - py, m.x - px);
        shots.push({ x: px, y: py - 14, vx: Math.cos(g) * 760, vy: Math.sin(g) * 760, life: 0.9, dmg: m.boss ? (m.maxHp * 0.006) / P.dmg() : ultPow() * 0.55, pierce: m.boss ? 0 : 3, hit: new Set(), owner: team[0], r: 18, kind: 'shot', t: 0, knock: 10 });
      }
      team[0].swing = 1; sound.play('throw');
    } else if (tg) {
      const { x, y } = tg;
      if (u.k === 'hunt') {
        for (const m of inRange(x, y, 105)) ultHurt(m, 0.95, 0.008, 6);
        pops.push({ img: surv('evo-strike') ?? sImg('fx/claw'), name: '', x, y: y - 10, t: 0, life: 0.28, size: 150, grow: 0.2 }); if (u.n % 3 === 0) sound.play('scratch');
      } else if (u.k === 'mage') {
        skyBolt(x, y, u.n % 2 === 0); shake = Math.max(shake, 4);
        for (const m of inRange(x, y, 105)) { ultHurt(m, 0.95, 0.008); if (!m.boss) stun(m, 0.6); } if (u.n % 2) sound.play('zap');
      } else {
        const ex = x + (Math.random() - 0.5) * 40, ey = y + (Math.random() - 0.5) * 40;
        pops.push({ img: sImg('fx/meteor'), name: '', x: ex + 26, y: ey - 60, t: 0, life: 0.25, size: 120, grow: 0.1 });
        after(0.12, () => { creditId = team[0].cat.id; for (const m of inRange(ex, ey, 135)) ultHurt(m, 1.15, 0.013, 24); creditId = ''; explode(ex, ey, 95); shake = Math.max(shake, 6); sound.play('boom'); });
      }
    }
  }
  creditId = '';
  if (u.n >= total) style = null;
}

// ── 방 규칙: 같은 지형도 방마다 다르게 쓴다 ──
const ROOM_RULE: Record<string, { icon: string; text: string }> = {
  living: { icon: '📦', text: '상자에 대시하면 부서지며 보석이 쏟아져요' },
  kitchen: { icon: '🔥', text: '기름진 반질 바닥을 대시로 지나가면 불이 붙어요' },
  bathroom: { icon: '🧼', text: '바닥이 미끄러워요. 웅덩이에 빠진 적은 피해를 40% 더 받아요' },
  garden: { icon: '🌿', text: '캣닢 밭에 잠깐 있으면 숨어요. 적이 나를 놓쳐요' },
  attic: { icon: '🗑️', text: '쓰레기 더미에 대시하면 숨은 보물이 나와요' },
};
const litPatch = new Set<TPatch>();
function dashRoom(): void {
  if (inRoom('living')) {
    const c = terOf(px, py);
    for (const b of c.boxes) {
      if (Math.hypot(px - Math.max(b.x, Math.min(px, b.x + b.w)), py - Math.max(b.y, Math.min(py, b.y + b.h))) > 24) continue;
      c.boxes.splice(c.boxes.indexOf(b), 1);
      const x = b.x + b.w / 2, y = b.y + b.h / 2;
      loot(x, y, 5); break;
    }
  }
  const p = terOf(px, py).patches.find((q) => ((px - q.x) / q.rx) ** 2 + ((py - q.y) / q.ry) ** 2 < 1);
  if (!p || litPatch.has(p)) return;
  if (p.k === 'nest' && inRoom('attic')) { const c = terOf(px, py); c.patches.splice(c.patches.indexOf(p), 1); loot(p.x, p.y, 9); }
  else if (p.k === 'fast' && inRoom('kitchen')) {
    litPatch.add(p); after(9, () => litPatch.delete(p));
    fires.push({ x: p.x, y: p.y, rx: p.rx * 1.15, ry: p.ry * 1.15, t: 4.5, tick: 0 }); sound.play('boom');
    floats.push({ x: p.x, y: p.y - 60, text: '🔥 활활!', t: 0, color: '#ffa24a', size: 18 });
  }
}
let fires: { x: number; y: number; rx: number; ry: number; t: number; tick: number }[] = [];
function loot(x: number, y: number, n: number): void {
  explode(x, y, 60, 0, false); pop('fx2-dust', x, y, 110, 0.5, 0.5); sound.play('boom'); shake = Math.max(shake, 4);
  for (let i = 0; i < n; i++) gems.push({ x: x + (Math.random() - 0.5) * 80, y: y + (Math.random() - 0.5) * 60, v: 3 + Math.floor(t / 90), pull: false, kind: 'xp' });
  const r = Math.random(); if (r < 0.14) gems.push({ x, y, v: 0, pull: false, kind: 'heal' }); else if (r < 0.2) gems.push({ x, y, v: 0, pull: false, kind: 'magnet' });
}
function tickPlay(dt: number): void {
  if (later.length) { const go = later.filter((l) => (l.t -= dt) <= 0); if (go.length) { later = later.filter((l) => l.t > 0); for (const l of go) l.f(); } }
  if (fuses.length) { const go = fuses.filter((f) => (f.t -= dt) <= 0); fuses = fuses.filter((f) => f.t > 0); creditId = team[0].cat.id; for (const f of go) blast(f.x, f.y, f.r, f.dmg); creditId = ''; }
  for (const f of fires) {
    f.t -= dt; f.tick -= dt; if (f.tick > 0) continue; f.tick = 0.5;
    for (const m of mobs) if (!m.dead && ((m.x - f.x) / f.rx) ** 2 + ((m.y - f.y) / f.ry) ** 2 < 1) { hurtMob(m, dashPow() * 0.55, null, 0, px, py, '#ffa24a'); m.burnT = 2.5; m.burnD = Math.max(m.burnD ?? 0, dashPow() * 0.3); }
  }
  fires = fires.filter((f) => f.t > 0);
  tickRelics(dt); tickFuse(dt);
  const rr0 = ROOM_RULE[gimRoom];
  if (rr0 && !roomSaid && t > 6 && banner.t <= 0) { roomSaid = true; banner = { text: `${rr0.icon} ${rr0.text}`, t: 3.4 }; }
  // 정원: 캣닢 밭에 숨기
  hideCd -= dt;
  if (inRoom('garden') && terAt(px, py) === 'nip') {
    nipT += dt;
    if (nipT > 0.5 && hideT <= 0 && hideCd <= 0) { hideT = 3.5; hideCd = 11; hideX = px; hideY = py; floats.push({ x: px, y: py - 84, text: '🌿 숨었다!', t: 0, color: '#9dff8a', size: 20 }); sound.play('discover'); }
  } else { nipT = 0; hideT = 0; }
  hideT = Math.max(0, hideT - dt);
}

// ── 갈림길 ──
const PATHS: Record<string, { title: string; desc: string; color: string }> = {
  greed: { title: '💰 욕심쟁이 길', desc: '쥐가 40% 더 몰려와요. 대신 경험치 +50%, 코인 +50%', color: '#ffb800' },
  rest: { title: '🍥 고양이 쉼터', desc: '체력을 전부 회복하고 최대 체력 +30', color: '#ff8ab4' },
  forge: { title: '⚒️ 발톱 대장간', desc: '모든 고양이 스킬 레벨 +1', color: '#7dd36b' },
  treasure: { title: '🎁 보물 창고', desc: '보물 상자 2개를 바로 받아요', color: '#b06bff' },
  rush: { title: '⚡ 질주의 길', desc: '이번 판 이동 속도 +15%, 공격 간격 -10%', color: '#4fa3ff' },
};
function openPath(): void {
  const ids = Object.keys(PATHS).sort(() => Math.random() - 0.5).slice(0, 2);
  cards = ids.map((id) => ({ kind: 'path', id, title: PATHS[id].title, desc: PATHS[id].desc, tag: '갈림길', color: PATHS[id].color }));
  treeMode = true; pathMode = true; banMode = false;
  cardsAt = performance.now(); state = 'pick'; stick = null;
  sound.play('discover');
}
function applyPath(id: string): void {
  pathMode = false;
  if (id === 'greed') { mod.spawn *= 1.4; mod.xp *= 1.5; mod.coin *= 1.5; }
  else if (id === 'rest') { hpMax += 30; hp = hpMax; pop('fx-heal', 0, -30, 140, 1, 0.3, true); }
  else if (id === 'forge') { for (const p of team) if (p.lv < S.maxLv) p.lv++; }
  else if (id === 'treasure') { gems.push({ x: px + 50, y: py, v: 0, pull: false, kind: 'chest' }, { x: px - 50, y: py, v: 0, pull: false, kind: 'chest' }); }
  else if (id === 'rush') { mod.spd *= 1.15; mod.cd *= 0.9; }
  banner = { text: `🛤️ ${PATHS[id].title}`, t: 2 };
}
function tickRun(dt: number): void {
  if (quest) {
    quest.life -= dt;
    if (quest.kind !== 'nohit' && questVal() >= quest.goal) questEnd(true);
    else if (quest.life <= 0) questEnd(quest.kind === 'nohit');
  } else if (t >= nextQuest && !finalOut && !mobs.some((m) => m.boss && !m.dead)) {
    const k = (['kill', 'nohit', 'combo'] as const)[Math.floor(Math.random() * 3)];
    const life = k === 'nohit' ? 15 : 25;
    quest = { kind: k, goal: k === 'kill' ? Math.round(30 + tE() / 6) : k === 'combo' ? Math.round(40 + tE() / 8) : 0, base: kills, life, max: life };
    banner = { text: `🎯 돌발 미션! ${questText()}`, t: 2.2 };
    sound.play('discover');
  }
  if (t >= nextPath && !finalOut && state === 'play') { nextPath = isEndless() ? t + 180 : Infinity; openPath(); }
  const list = synList(), keys = list.map((x) => x.key).join(',');
  if (keys !== synKeys) {
    const old = synKeys.split(','), added = list.filter((x) => !old.includes(x.key));
    synKeys = keys;
    if (added.length && t > 1) { banner = { text: `시너지 발동! ${added[0].text}`, t: 2.2 }; sound.play('discover'); }
  }
}
// ── 오늘의 도전 ──
const DAILY_RULES: { name: string; desc: string; m: Partial<typeof MOD0> }[] = [
  { name: '🐭 쥐 떼의 날', desc: '쥐가 1.8배 많이 몰려와요! 대신 약해요', m: { spawn: 1.8, hp: 0.6 } },
  { name: '🐘 거대 쥐의 날', desc: '쥐는 적지만 체력 1.8배, 경험치 1.6배', m: { spawn: 0.6, hp: 1.8, xp: 1.6 } },
  { name: '💥 유리 대포의 날', desc: '최대 체력이 절반! 대신 모든 피해 1.6배', m: { hpMax: 0.5, dmg: 1.6 } },
  { name: '🌟 황금의 날', desc: '황금 쥐가 3배 자주 나와요. 상자 잔치!', m: { gold: 1 / 3 } },
  { name: '🐱 외톨이의 날', desc: '친구 합류 불가! 대신 대장 스킬 피해 2.5배', m: { solo: true } },
];
function dailyInfo(off = 0): { rule: (typeof DAILY_RULES)[number]; cat: CatDef; room: Stage; stage: Stage } {
  let h = 7;
  for (const ch of dayKey(off)) h = (Math.imul(h, 31) + ch.charCodeAt(0)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0x5bd1e995) >>> 0;
  const rule = DAILY_RULES[h % DAILY_RULES.length], cat = CATS[(h >>> 4) % CATS.length], room = STAGES[(h >>> 12) % STAGES.length];
  return { rule, cat, room, stage: { ...room, id: 'daily', name: '오늘의 도전', len: 300, diff: 2, intro: rule.desc } };
}
function fishBomb(): void {
  // 생선뼈 폭탄: 화면 안 쥐 모두 큰 피해 (보스는 15%)
  for (const m of mobs) {
    if (m.dead || Math.abs(m.x - px) > VW / 2 + 20 || Math.abs(m.y - py) > VH / 2 + 20) continue;
    hurtMob(m, m.boss ? m.maxHp * 0.15 / P.dmg() : m.hp * 3 + 50, null, 0);
  }
  explode(px, py - 20, 120);
  { const at = mobs.filter((m) => onScreen(m)).sort(() => Math.random() - 0.5), got: { x: number; y: number }[] = []; for (const m of at) if (got.length < 9 && got.every((o) => Math.hypot(o.x - m.x, o.y - m.y) > 120)) { got.push({ x: m.x, y: m.y }); explode(m.x, m.y, 62 + Math.random() * 22, 0.05 + got.length * 0.06); } }
  sound.play('boom');
  banner = { text: '💣 생선뼈 폭탄! 펑!', t: 1.6 };
}
function gainXp(v: number): void {
  xp += v * (level < 6 ? 0.8 : 0.55) * (1 + 0.08 * mu('xp')) * mod.xp * (rel.hungry ? 2 : 1);
  sound.play('pop');
  while (xp >= xpNeed(level)) { xp -= xpNeed(level); level++; pendingLv++; }
  if (pendingLv > 0 && state === 'play') openCards();
}
function openChest(): void {
  runStat.chests = (runStat.chests ?? 0) + 1;
  pop('chest-open', 0, -60, 80, 1.1, 0, true, 20);
  pop('fx-reward', 0, -40, 170, 0.9, 0.4, true);
  // 보물 상자: 진화할 수 있으면 진화, 아니면 1·3·5개 강화 + 코인
  hp = Math.min(hpMax, hp + hpMax * 0.3);
  const items: NonNullable<typeof chest>['items'] = [];
  const evo = team.find(evoReady);
  if (evo) {
    evo.evo = true;
    if (!simOn && !benchOn) { const ar = AR(evo.cat), e = (meta.evo ??= {}); if (!e[ar]) floats.push({ x: px, y: py - 110, text: '📖 새 진화 발견!', t: 0, color: '#ffd84d', size: 18 }); e[ar] = (e[ar] ?? 0) + 1; }
    items.push({ icon: '✨', face: evo.cat.id, text: `진화! ${skillName(evo)}`, color: '#ffd84d' });
  } else {
    const r = Math.random(), n = r < 0.06 ? 5 : r < 0.3 ? 3 : 1;
    for (let i = 0; i < n; i++) {
      const up = team.filter((p) => p.lv < S.maxLv);
      if (up.length) { const p = up[Math.floor(Math.random() * up.length)]; p.lv++; items.push({ icon: '⬆️', face: p.cat.id, text: `${p.cat.skillName} Lv.${p.lv}`, color: '#7dd36b' }); continue; }
      const ps = Object.keys(PASSIVES).filter((k) => (pas[k] ?? 0) < PASSIVES[k].max);
      if (ps.length) { const k = ps[Math.floor(Math.random() * ps.length)]; pas[k] = (pas[k] ?? 0) + 1; if (k === 'hp') { hpMax += 25; hp += 25; } items.push({ icon: PASSIVES[k].icon, text: `${PASSIVES[k].name} ${pas[k]}/${PASSIVES[k].max}`, color: '#ffb84a' }); continue; }
      lim.dmg = (lim.dmg ?? 0) + 1; hp = hpMax; items.push({ icon: '⚔️', text: '공격력 +8%', color: '#b06bff' });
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
const chestMin = () => (chest?.evo ? 3.2 : 1.9);
function closeChest(): void {
  if (!chest || chest.t < chestMin()) return;
  chest = null;
  state = 'play';
  if (pendingLv > 0 || team.some(needTree)) openCards();
}
function treeCards(p: Pal): Card[] {
  const ar = AR(p.cat);
  if (!p.br) return (['a', 'b'] as const).map((k) => ({ kind: 'tree', id: `${p.cat.id}|${k}`, title: `${k === 'a' ? '🅰️' : '🅱️'} ${BR[ar][k][0]}`, desc: `${p.cat.skillName}: ${BR[ar][k][1]}`, tag: '갈래', color: k === 'a' ? '#5aa9ff' : '#ff6a8a' }));
  return [...ELS].sort(() => Math.random() - 0.5).slice(0, 3).map((k) => ({ kind: 'tree', id: `${p.cat.id}|${k}`, title: `${EL[k].icon} ${EL[k].name} ${p.cat.skillName}`, desc: EL[k].desc + (team.some((q) => q !== p && q.el === k) ? ' · 🔗 시너지 발동!' : ''), tag: '속성', color: EL[k].color }));
}
function openCards(): void {
  const tp = team.find(needTree);
  treeMode = !!tp; banMode = false; pathMode = false; relicMode = false;
  if (tp) cards = treeCards(tp);
  else { cards = makeCards(); pendingLv--; }
  cardsAt = performance.now();
  state = 'pick';
  stick = null;
  sound.play('levelup');
  pop('fx-levelup', 0, -30, 170, 0.9, 0.5, true);
}
function makeCards(): Card[] {
  const opts: Card[] = [];
  const have = new Set(team.map((p) => p.cat.id));
  if (team.length < S.maxTeam && !mod.solo && !rel.solo) {
    const pool = CATS.filter((c) => !have.has(c.id) && !banned.has(`new:${c.id}`) && owned(c.id));
    const w = (c: CatDef) => ({ N: 6, R: 4, SR: 2.5, SSR: 1.2 }[c.rarity]);
    const picks: CatDef[] = [];
    for (let k = 0; k < 2 && pool.length; k++) {
      let r = Math.random() * pool.reduce((a, c) => a + w(c), 0);
      const c = pool.find((c) => (r -= w(c)) <= 0) ?? pool[0];
      picks.push(c); pool.splice(pool.indexOf(c), 1);
    }
    for (const c of picks) if (!banned.has(`new:${c.id}`)) opts.push({ kind: 'new', id: c.id, title: c.name, desc: `${c.skillName} · ${skillDesc(c)}${synAr(AR(c)) >= 1 && !plainCards() ? ` · 🔗 ${SYN_NAME[AR(c)]} 시너지!` : ''}${fuseHint(AR(c))}`, tag: 'NEW', color: RARITY_COLOR[c.rarity] });
  }
  for (const p of team) if (p.lv < S.maxLv) {
    const nx = p.lv + 1;
    const ev = EVO[AR(p.cat)];
    const extra = nx === FUSE_LV && fuseHint(AR(p.cat), p) ? fuseHint(AR(p.cat), p) : nx === 3 ? ' · 🌳 갈래 선택' : nx === 5 ? ' · 🌳 속성 선택' : nx === S.maxLv ? ` · ✨${PASSIVES[ev.pas].name}이 있으면 상자에서 진화` : nx % 4 === 0 ? ' · 개수 +1' : nx === 6 && AR(p.cat) === 'proj' ? ' · 관통 +1' : '';
    if (banned.has(`up:${p.cat.id}`)) continue;
    opts.push({ kind: 'up', id: p.cat.id, title: p.cat.skillName, desc: `${p.cat.name} 스킬 피해 +38% · 간격 -6%${extra}`, tag: `Lv.${p.lv}→${nx}`, color: '#7dd36b' });
  }
  for (const [id, d] of Object.entries(PASSIVES)) if ((pas[id] ?? 0) < d.max && !banned.has(`passive:${id}`)) opts.push({ kind: 'passive', id, title: `${d.icon} ${d.name}`, desc: d.desc + (team.some((p) => !p.evo && EVO[AR(p.cat)].pas === id) ? ` · ✨진화 재료` : ''), tag: `${pas[id] ?? 0}/${d.max}`, color: '#ffb84a' });
  // 고양이가 적을 땐 새 고양이 카드를 꼭 하나 넣는다
  const out: Card[] = [];
  const news = opts.filter((o) => o.kind === 'new');
  if (team.length < 4 && news.length) out.push(news[0]);
  const rest = opts.filter((o) => !out.includes(o));
  while (out.length < 3 && rest.length) out.push(rest.splice(Math.floor(Math.random() * rest.length), 1)[0]);
  // 다 키웠으면 남는 칸을 한계 돌파로 채운다. 하나는 꼭 내기 카드
  if (out.length < 3) {
    const mix = Object.keys(LIMITS).sort(() => Math.random() - 0.5), ids = [...mix.filter((k) => LIMITS[k].bet).slice(0, 1), ...mix.filter((k) => !LIMITS[k].bet)];
    if (hp < hpMax * 0.4) out.push({ kind: 'heal', id: 'heal', title: '🍥 츄르 간식', desc: '체력 50 회복', tag: '회복', color: '#ff8ab4' });
    for (const k of ids) if (out.length < 3) out.push({ kind: 'limit', id: k, title: LIMITS[k].title, desc: LIMITS[k].desc, tag: lim[k] ? `×${lim[k]}` : LIMITS[k].bet ? '내기' : 'MAX+', color: LIMITS[k].bet ? '#ff6a5a' : '#b06bff' });
  }
  return out;
}
function reroll(): void {
  if (rerolls <= 0 || state !== 'pick' || treeMode || plainCards()) return;
  rerolls--; banMode = false;
  cards = makeCards(); cardsAt = performance.now();
  sound.play('card');
}
function banish(i: number): void {
  const c = cards[i];
  if (!c || banishes <= 0 || c.kind === 'heal' || c.kind === 'limit' || treeMode) return;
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
  if (c.kind === 'tree') {
    const [cid, k] = c.id.split('|'); const p = team.find((q) => q.cat.id === cid);
    if (p) { if (k === 'a' || k === 'b') p.br = k; else p.el = k as Elem; banner = { text: `🌳 ${p.cat.name}: ${c.title}`, t: 2 }; }
  } else if (c.kind === 'path') { applyPath(c.id); } else if (c.kind === 'relic') { takeRelic(c.id); } else if (c.kind === 'new') { team.push(newPal(CAT_BY_ID[c.id])); banner = { text: `🐱 ${c.title} 합류!`, t: 1.8 }; sound.play('meow'); }
  else if (c.kind === 'up') { const p = team.find((p) => p.cat.id === c.id); if (p) { p.lv++; if (evoReady(p)) banner = { text: `✨ ${p.cat.name} 진화 준비! 보물 상자를 열어요`, t: 2.4 }; } }
  else if (c.kind === 'passive') { pas[c.id] = (pas[c.id] ?? 0) + 1; if (c.id === 'hp') { hpMax += 25; hp = Math.min(hpMax, hp + 25); } const r = team.find(evoReady); if (r) banner = { text: `✨ ${r.cat.name} 진화 준비! 보물 상자를 열어요`, t: 2.4 }; }
  else if (c.kind === 'limit') applyLimit(c.id);
  else hp = Math.min(hpMax, hp + 50);
  sound.play('card');
  cards = [];
  state = 'play';
  if (pendingLv > 0 || team.some(needTree)) openCards();
}
function cardRects(): { x: number; y: number; w: number; h: number }[] {
  const wide = VW > VH;
  // 키가 작은 화면에서는 제목(위)과 단추(아래)까지 다 보이게 줄이고 붙인다
  const low = VH < 480 && wide;
  const w = wide ? Math.min(220, (VW - 80) / 3) : Math.min(420, VW - 40), h = wide ? Math.min(260, VH - 122) : Math.min(118, (VH - 190) / 3 - 12);
  return [0, 1, 2].slice(0, cards.length).map((i) => wide
    ? { x: VW / 2 + (i - (cards.length - 1) / 2) * (w + 16) - w / 2, y: low ? 48 : Math.max(48, Math.min(VH / 2 - h / 2 + 20, VH - h - 72)), w, h }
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
  if (moving) movedT += dt;
  const tsp = terSpd(px, py, false);
  if (gimRoom === 'bathroom') {
    // 욕실: 바닥이 미끄러워 출발도 멈춤도 한 박자 늦다
    const k = Math.min(1, dt * 5);
    slipX += (dir.x * P.speed() - slipX) * k; slipY += (dir.y * P.speed() - slipY) * k;
    px += slipX * tsp * dt; py += slipY * tsp * dt;
  } else if (moving) { px += dir.x * P.speed() * tsp * dt; py += dir.y * P.speed() * tsp * dt; }
  if (moving) { walkT += dt; if (Math.abs(dir.x) > 0.1) face = dir.x > 0 ? 1 : -1; }
  team[0].face = face;
  hurtT = Math.max(0, hurtT - dt);
  shieldT = Math.max(0, shieldT - dt);
  if (dashN < dashMax() && (dashCd -= dt) <= 0) { dashN++; dashCd = dashN < dashMax() ? DASH_CD : 0; }
  if (dashT > 0) {
    dashT -= dt;
    px += dashDx * P.speed() * dashSp * tsp * dt; py += dashDy * P.speed() * dashSp * tsp * dt;
    dashTick();
    if (Math.random() < 0.6) sparks.push({ x: px + (Math.random() - 0.5) * 20, y: py - 10, vx: -dashDx * 60, vy: -dashDy * 60, t: 0, life: 0.3, color: '#ffffff', size: 4 });
  }
  terPlayer(dt);
  comboT -= dt; if (comboT <= 0) combo = 0;
  if (AUTO && ult >= ULT_NEED && mobs.length > 40) doUlt();
  tickRun(dt);
  tickPlay(dt);
  hp = Math.min(hpMax, hp + P.regen() * dt);
  tickHeat(dt);
  spawner(dt);
  tickGim(dt);
  updateMobs(dt);
  separate();
  terMobs(dt);
  updatePals(dt);
  updateShots(dt);
  updateGems(dt);
  banner.t -= dt; evoSnd -= dt; critSnd -= dt; critFx -= dt;
  buffT = Math.max(0, buffT - dt);
  if (clearT > 0) { clearT -= dt; if (clearT <= 0) finish('win'); }
  if (isEndless() && t >= S.winAt && !overT && state === 'play') { if (simOn && NEWB.ot) overT = true; else if (simOn || AUTO) finish('win'); else askMore(); }
}

function finish(r: 'win' | 'lose'): void {
  if (result) return;
  if (overT) r = 'win';
  result = r;
  state = 'over';
  if (simOn) return;
  cgRunEnd(); if (r === 'win') cgHappy();
  if (!quitRun) sound.play(r === 'win' ? 'win' : 'lose');
  sound.music(null);
  const best = JSON.parse(store.getItem('nyang-surv-best') ?? '{"t":0,"k":0}') as { t: number; k: number; s?: number };
  const score = runScore(), nb = score > (best.s ?? 0);
  let stars = 0, first = false, bonus = 0, gift = '';
  const crit = [r === 'win', hp / hpMax >= 0.5, kills >= goalKills(stage)];
  if (r === 'win' && !isEndless() && !isDaily()) {
    stars = crit.filter(Boolean).length;
    const key = stKey(stage.id, runDiff), prev = meta.st[key] ?? 0;
    first = !anyClear(stage.id);
    bonus = (first ? 80 + 40 * stage.diff : 0) + Math.max(0, stars - prev) * 25;
    meta.st[key] = Math.max(prev, stars);
    if (first) gift = giftCat();
  }
  let dscore = 0, dbest = 0, dnew = false, dbonus = 0;
  if (isDaily()) {
    dscore = kills + Math.floor(t) * 2 + (r === 'win' ? 500 : 0);
    const dk = dayKey(), dd = meta.daily && meta.daily.key === dk ? meta.daily : { key: dk, best: 0, n: 0 };
    if (dd.n === 0) dbonus = 100;
    dnew = dscore > dd.best; dd.best = Math.max(dd.best, dscore); dd.n++; meta.daily = dd; dbest = dd.best;
  }
  meta.runs = (meta.runs ?? 0) + 1;
  addStats({ runs: 1, kills, chests: runStat.chests ?? 0, items: runStat.items ?? 0, bosses: runStat.bosses ?? 0, clears: r === 'win' && !isEndless() ? 1 : 0, combo: comboBest });
  const earned = Math.round((kills / 14 + (t / 60) * 8 + runCoins + bonus + (r === 'win' && isEndless() ? 150 + Math.floor(Math.max(0, t - S.winAt) / 60) * 40 : 0)) * DIFF[runDiff].coin * mod.coin * (1 + TH.coin * threat()) + dbonus);
  meta.coins += earned;
  const life = (meta.life ??= {});
  life.combo = Math.max(life.combo ?? 0, comboBest); life.chests = (life.chests ?? 0) + (runStat.chests ?? 0); life.bosses = (life.bosses ?? 0) + (runStat.bosses ?? 0);
  if (isEndless()) { life.endT = Math.max(life.endT ?? 0, Math.floor(t)); life.endS = Math.max(life.endS ?? 0, score); }
  const feats = featKeys().filter((k) => !feat0.includes(k)).map((k) => k.split('|')[0]);
  saveMeta();
  if (isEndless() && nb) store.setItem('nyang-surv-best', JSON.stringify({ t: Math.max(best.t, Math.round(t)), k: Math.max(best.k ?? 0, kills), s: score }));
  const newRel = relicOpen().filter((k) => !relicOpen0.includes(k));
  lastRes = { newRel, newFuse: [...fuseNew], score, bestS: Math.max(best.s ?? 0, score), quit: quitRun, over: overT ? t - S.winAt : 0, feats: [...new Set(feats)], dealt: dealtList(), r, stars, crit, first, earned, nb: isEndless() && nb, st: stage, team: team.map((p) => `${p.evo ? '✨' : ''}${p.el ? EL[p.el].icon : ''}${p.cat.name} Lv.${p.lv}`).join(' · '), time: t, kills, level, gift, combo: comboBest, diff: runDiff, dscore, dbest, dnew,
    left: isEndless() ? 0 : Math.max(0, Math.ceil(stage.len - t)), bossPct: (() => { const fb = mobs.find((m) => m.final && !m.dead); return fb ? Math.max(1, Math.round((fb.hp / fb.maxHp) * 100)) : 0; })() };
  const ending = r === 'win' && first && stage.id === 'attic';
  if (r === 'win' && !isEndless()) { const i = allStages().indexOf(stage); if (i >= 0 && i + 1 < allStages().length) stageSel = i + 1; }
  page = 'home';
  overTimer = window.setTimeout(() => { showLobby(); if (ending && !AUTO) playStory(ENDING, () => renderLobby()); }, quitRun ? 60 : 1200);
}
const runScore = () => Math.round(kills + t * 2 + (runStat.bosses ?? 0) * 150 + comboBest);
interface Dealt { id: string; lv: number; evo: boolean; el?: Elem; d: number }
function dealtList(): Dealt[] { return team.map((p) => ({ id: p.cat.id, lv: p.lv, evo: !!p.evo, el: p.el, d: dealt[p.cat.id] ?? 0 })).sort((a, b) => b.d - a.d); }
/** 고양이별 피해 막대 */
function dealtHtml(list: Dealt[]): string {
  const sum = list.reduce((a, x) => a + x.d, 0) || 1, top = Math.max(1, list[0]?.d ?? 1);
  return `<div class="dmg">${list.map((x, i) => `<div class="db${i === 0 && list.length > 1 ? ' mvp' : ''}"><img src="${faceSrc(x.id)}"><div><span>${x.evo ? '✨' : ''}${x.el ? EL[x.el].icon : ''}${CAT_BY_ID[x.id].name} Lv.${x.lv}</span><i style="width:${Math.max(2, (x.d / top) * 100).toFixed(0)}%"></i></div><em>${Math.round((x.d / sum) * 100)}%</em></div>`).join('')}</div>`;
}

// ── 일시정지 · 연장전 메뉴 (캔버스 위에 겹치는 창) ──
let menuEl: HTMLDivElement | null = null;
function closeMenu(): void { menuEl?.remove(); menuEl = null; }
function openMenu(html: string, act: (a: string, b: HTMLElement) => void): void {
  closeMenu();
  const el = document.createElement('div');
  el.id = 'sv-menu'; el.className = 'modal'; el.innerHTML = html;
  el.addEventListener('click', (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-m]'); if (b) { sound.play('click'); act(b.dataset.m!, b); } });
  document.body.appendChild(el); menuEl = el;
}
function pauseGame(): void {
  if (state !== 'play') return;
  state = 'pause'; stick = null; keys.clear();
  renderPause();
}
function resumeGame(): void { if (state !== 'pause') return; closeMenu(); state = 'play'; }
const kitHtml = () => {
  const l = [...Object.keys(fuseCd).map((k) => ({ f: FUSES[k] as { name: string; desc: string; img: string }, t: '💫' })), ...Object.keys(rel).map((k) => ({ f: RELICS[k] as { name: string; desc: string; img: string }, t: '💎' }))];
  return l.length ? `<div class="pzk">${l.map((x) => `<div><img src="${A(`${x.f.img}.webp`)}"><span><b>${x.t} ${x.f.name}</b>${x.f.desc}</span></div>`).join('')}</div>` : '';
};
function renderPause(): void {
  const recipe = (p: Pal) => { const ev = EVO[AR(p.cat)]; return p.evo ? `✨ ${ev.name}` : `✨ ${ev.name}: Lv.${Math.min(p.lv, S.maxLv)}/${S.maxLv} + ${(pas[ev.pas] ?? 0) > 0 ? '✅' : '⬜'}${PASSIVES[ev.pas].name}`; };
  const sum = team.reduce((a, p) => a + (dealt[p.cat.id] ?? 0), 0) || 1;
  const ps = Object.keys(PASSIVES).filter((k) => pas[k]);
  openMenu(`<div class="card pz"><h2>일시정지</h2>
    <p class="pzs">${isEndless() ? `${clock(t)} · 점수 ${runScore().toLocaleString()}` : `${stage.name} · ${clock(t)}`} · 🐭 ${kills}</p>
    <button class="big" data-m="go">▶ 계속하기</button>
    <div class="pzt">${team.map((p) => `<div class="pc"><img src="${faceSrc(p.cat.id)}"><div><b>${p.el ? EL[p.el].icon : ''}${skillName(p)} <small>Lv.${p.lv}</small></b><span>${recipe(p)}</span></div><em>${Math.round(((dealt[p.cat.id] ?? 0) / sum) * 100)}%</em></div>`).join('')}</div>
    ${ps.length ? `<div class="pzp">${ps.map((k) => `<span>${icoH(PASSIVES[k].icon)} ${pas[k]}/${PASSIVES[k].max}</span>`).join('')}</div>` : ''}
    ${kitHtml()}
    <div class="row"><button class="sub" data-m="sfx">${sound.sfxOn ? '🔊' : '🔇'} 효과음</button><button class="sub" data-m="bgm">${sound.musicOn ? '🎵' : '🔇'} 음악</button></div>
    <div class="row"><button class="sub" data-m="re">🔁 다시 시작</button><button class="sub" data-m="quit">🏠 그만두기</button></div>
  </div>`, (a, b) => {
    if (a === 'go') resumeGame();
    else if (a === 'sfx') { sound.setSfx(!sound.sfxOn); renderPause(); }
    else if (a === 'bgm') { const on = !sound.musicOn; sound.setMusic(on); if (on) sound.music('battle'); renderPause(); }
    else if (!b.classList.contains('sure')) { b.classList.add('sure'); b.textContent = '정말요? 한 번 더!'; }
    else { quitRun = true; closeMenu(); finish('lose'); if (a === 're') { window.clearTimeout(overTimer); lastRes = null; if (stage.id === 'daily') start(team[0].cat.id, stage); else { stageSel = Math.max(0, allStages().indexOf(stage)); diffSel = runDiff; start(leader); } } }
  });
}
/** 10분 생존 성공: 여기서 끝낼지, 점수를 더 쌓으러 연장전을 갈지 고른다 */
function askMore(): void {
  state = 'more'; stick = null; keys.clear(); cgHappy(); sound.play('win');
  const best = (JSON.parse(store.getItem('nyang-surv-best') ?? '{}') as { s?: number }).s ?? 0, sc = runScore();
  openMenu(`<div class="card"><h2>🏆 10분 생존 성공!</h2>
    <div class="dsc"><small>지금 점수</small><b>${sc.toLocaleString()}</b><em>${sc > best ? '🎉 최고 기록!' : `최고 기록 ${best.toLocaleString()}`}</em></div>
    <p>연장전은 갈수록 가파르게 어려워져요. 쓰러져도 성공은 그대로예요!</p>
    <button class="big" data-m="more">🔥 연장전 도전!</button>
    <div class="row"><button class="sub" data-m="end">여기서 끝내기</button></div></div>`, (a) => {
    closeMenu(); state = 'play';
    if (a === 'more') { overT = true; hp = Math.min(hpMax, hp + hpMax * 0.5); shieldT = 2; banner = { text: '🔥 연장전! 1분마다 보스가 나와요', t: 3 }; }
    else finish('win');
  });
}
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

// ── 그리기 ──
let floorPat: CanvasPattern | null = null;
const floorPats = new Map<string, CanvasPattern>();
function floor(): CanvasPattern | null {
  const key = `floor-${stage.floor}`;
  const ex = floorPats.get(key); if (ex) return ex;
  const im = surv(key);
  if (im) { const fc = document.createElement('canvas'); fc.width = im.naturalWidth; fc.height = im.naturalHeight; fc.getContext('2d')?.drawImage(im, 0, 0); const pt = ctx.createPattern(fc, 'repeat'); if (pt) { floorPats.set(key, pt); return pt; } }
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
  const H = (big ? 78 : 58) * (p.evo ? 1.25 : 1) * (big && rel.big ? 1.3 : 1), awk = p.evo ? AWK[AR(p.cat)] : null;
  const step = moving && Math.floor(walkT * 7 + (big ? 0 : p.ang)) % 2 === 1;
  const gait = Math.sin(walkT * 7 * Math.PI + (big ? 0 : p.ang)); // 양수면 화면 왼쪽 다리를 든다
  const img = (p.evo ? (moving && Math.abs(gait) > 0.35 ? awkStep(p.cat.id, gait > 0 ? 0 : 1) : null) ?? awkCat(p.cat.id) : null) ?? (step ? sImg(`front-b/${p.cat.id}`) : null) ?? getWorld(`front-${p.cat.id}`) ?? getArt(p.cat.id, 'full');
  const bob = moving ? Math.abs(Math.sin(walkT * 7 * Math.PI)) * 2.5 : Math.sin(now * 2) * 1.2;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.fillStyle = 'rgba(40,20,10,0.25)'; ctx.beginPath(); ctx.ellipse(0, 12, H * 0.28, H * 0.09, 0, 0, Math.PI * 2); ctx.fill();
  if (awk) {
    const au = getWorld(awk.aura);
    if (au) { const aw = H * (1.45 + 0.08 * Math.sin(now * 4 + p.ang)), ah = (aw * au.naturalHeight) / au.naturalWidth, a0 = ctx.globalAlpha; ctx.globalAlpha = 0.55 + 0.15 * Math.sin(now * 6 + p.ang); ctx.drawImage(au, -aw / 2, 22 - ah, aw, ah); ctx.globalAlpha = a0; }
  }
  const k = 1 + p.swing * 0.12;
  ctx.scale(p.face * k, k);
  // 각성한 고양이의 걸음: 발끝을 축으로 좌우로 기우뚱, 디딜 때마다 살짝 눌렸다 튄다
  if (awk && moving) { const up = Math.abs(gait); ctx.translate(0, 14); ctx.rotate(gait * 0.07); ctx.scale(1.02 - 0.03 * up, 0.97 + 0.04 * up); ctx.translate(0, -14 - up * 2); }
  if (big && hurtT > 0 && Math.floor(hurtT * 30) % 2) ctx.globalAlpha = 0.45;
  if (big && dashT > 0) {
    const wi = surv('fx2-wind');
    if (wi) { const z = 120, h = (z * wi.naturalHeight) / wi.naturalWidth; ctx.save(); ctx.translate(0, -H * 0.4); ctx.rotate(Math.atan2(dashDy, Math.abs(dashDx)) * 0.8); ctx.globalAlpha = Math.min(1, dashT * 9); ctx.drawImage(wi, -z * 0.78, -h * 0.55, z, h); ctx.restore(); }
    ctx.globalAlpha = 0.8;
  }
  if (big && hideT > 0) ctx.globalAlpha = 0.5;
  const dome = big && (shieldT > 0 || bubble) ? getWorld('fx-dome') : null;
  if (img) {
    const w = (H * picW(img)) / picH(img);
    if (awk) glowCat(img, awk.col, -w / 2, 14 - H - bob, w, H, 2.4 + 0.8 * Math.sin(now * 6));
    ctx.drawImage(img, -w / 2, 14 - H - bob, w, H);
  } else {
    const f = getArt(p.cat.id, 'face');
    if (f) faceChip(p.cat.id, f, 0, -H / 2, H * 0.4);
  }
  if (dome) { const dw = H * (1.5 + 0.05 * Math.sin(now * 10)), dh = dw * 0.92; ctx.globalAlpha = 0.4 + 0.1 * Math.sin(now * 10); ctx.drawImage(dome, -dw / 2, 20 - dh, dw, dh); }
  ctx.restore();
  if (!big) { txt(`${p.lv}`, p.x + 16, p.y - H + 8, 11, '#fff', 'rgba(0,0,0,0.6)'); }
}

document.fonts?.addEventListener?.('loadingdone', () => texts.clear());
/** 영문·숫자 글꼴이 다 왔나 (피해 숫자마다 글꼴을 확인하지 않게) */
let asciiOK = false;
function txt(s: string, x: number, y: number, size: number, col: string, stroke = 'rgba(40,20,30,0.85)', align: CanvasTextAlign = 'center'): void {
  size = Math.round(size * 2) / 2;
  const K = dpr * scale, key = `${s}|${size}|${col}|${stroke}`, font = `${size}px Jua, sans-serif`;
  let b = texts.get(key);
  if (b) { texts.delete(key); texts.set(key, b); } // 최근에 쓴 순서로
  else if (!document.fonts || (asciiOK && /^[\x20-\x7e]*$/.test(s)) || document.fonts.check(font, s)) {
    if (!asciiOK && /^[\x20-\x7e]+$/.test(s)) asciiOK = true;
    // 테두리 글자는 비싸다: 같은 글자는 한 번만 그려 두고 그림처럼 찍는다
    let c: HTMLCanvasElement | null = null;
    if (texts.size >= 360) { const [k0, b0] = texts.entries().next().value!; texts.delete(k0); c = b0.c; }
    c ??= document.createElement('canvas');
    const pad = Math.max(2, size / 5) / 2 + 2 + size * 0.15;
    ctx.font = font; ctx.textAlign = 'left';
    const tw = ctx.measureText(s).width, w = Math.ceil((tw + pad * 2) * K), h = Math.ceil((size * 1.4 + pad * 2) * K);
    c.width = w; c.height = h;
    const g = c.getContext('2d');
    if (g) {
      g.scale(K, K); g.font = font; g.textAlign = 'left'; g.textBaseline = 'middle';
      g.lineWidth = Math.max(2, size / 5); g.strokeStyle = stroke; g.strokeText(s, pad, h / K / 2);
      g.fillStyle = col; g.fillText(s, pad, h / K / 2);
      b = { c, w: w / K, h: h / K, tw, pad }; texts.set(key, b);
    }
  }
  if (b) { const lx = align === 'center' ? x - b.tw / 2 : align === 'right' || align === 'end' ? x - b.tw : x; rawDraw(b.c, Math.round((lx - b.pad) * K) / K, Math.round((y - b.h / 2) * K) / K, b.w, b.h); return; }
  ctx.font = font;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.lineWidth = Math.max(2, size / 5); ctx.strokeStyle = stroke; ctx.strokeText(s, x, y);
  ctx.fillStyle = col; ctx.fillText(s, x, y);
}
/** 글자 길이에 맞춘 안내 상자 (영어처럼 긴 말도 상자 밖으로 나가지 않게 글자를 줄인다) */
const noteFit = new Map<string, [number, number]>();
function note(s: string, y: number, h: number, size: number, col = 'rgba(30,15,40,0.82)'): void {
  const lim = VW - 24;
  const key = `${s}|${size}|${lim}|${asciiOK}`;
  let [z, tw] = noteFit.get(key) ?? [0, 0];
  if (!z) {
    for (z = size; z > 10; z--) { ctx.font = `${z}px Jua, sans-serif`; tw = ctx.measureText(s).width; if (tw + 36 <= lim) break; }
    if (noteFit.size > 80) noteFit.clear();
    if (!document.fonts || document.fonts.check(`${z}px Jua`, s)) noteFit.set(key, [z, tw]);
  }
  const w = Math.min(lim, tw + 36);
  rr(VW / 2 - w / 2, y - h / 2, w, h, 14); ctx.fillStyle = col; ctx.fill();
  txt(s, VW / 2, y, z, '#fff');
}
function rr(x: number, y: number, w: number, h: number, r: number): void { ctx.beginPath(); ctx.roundRect(x, y, Math.max(0, w), h, r); }

function draw(now: number): void {
  frameNo++; sweepBakes();
  ctx.setTransform(dpr * scale, 0, 0, dpr * scale, 0, 0);
  const sx = shake > 0 ? (Math.random() - 0.5) * shake : 0, sy = shake > 0 ? (Math.random() - 0.5) * shake : 0;
  const cx = Math.round(px - VW / 2 + sx), cy = Math.round(py - VH / 2 + sy);
  // 바닥
  ctx.save();
  ctx.translate(-cx, -cy);
  const pat = floor();
  if (pat) { ctx.fillStyle = pat; ctx.fillRect(cx, cy, VW, VH); }
  drawPatches(cx, cy, now);
  // 소품 (칸마다 정해진 자리)
  const G = 260;
  for (let gx = Math.floor(cx / G) - 1; gx <= Math.floor((cx + VW) / G) + 1; gx++) for (let gy = Math.floor(cy / G) - 1; gy <= Math.floor((cy + VH) / G) + 1; gy++) {
    const h = hash(gx, gy);
    if (h < 0.55) continue;
    const x = gx * G + hash(gx + 7, gy) * G, y = gy * G + hash(gx, gy + 7) * G;
    if (h < 0.7) continue;
    const dl = stage.decor.length ? stage.decor : DECOR;
    const dn = dl[Math.floor(hash(gx + 1, gy + 1) * dl.length)], img = dn.startsWith('pr-') ? surv(dn) : getWorld(dn);
    if (img) { const w = 68 * Math.min(1, img.naturalWidth / img.naturalHeight), hh = (w * img.naturalHeight) / img.naturalWidth; ctx.globalAlpha = 0.9; ctx.drawImage(img, x - w / 2, y - hh, w, hh); ctx.globalAlpha = 1; }
  }
  drawBoxes(cx, cy);
  drawGimFloor(now);
  drawFires(now);
  drawSprayFloor();
  drawScorch();
  // 장판
  for (const pl of pools) {
    const fi = fxImg(pl.owner.cat);
    const a = Math.min(1, pl.life * 2), born = Math.min(1, (pl.max - pl.life) * 5);
    if (pl.vortex) {
      // 소용돌이: 물살이 빙글빙글 감기며 가운데로
      const R = pl.r * (0.5 + 0.5 * born), rot = now * 7 + pl.seed, wh = getWorld('fx-whirl') ?? fi;
      ctx.save(); ctx.translate(pl.x, pl.y); ctx.scale(1, 0.62);
      // 그림 두 장을 다른 빠르기로 겹쳐 돌린다
      if (wh) for (const [sc, sp, al] of [[2.3, 1, 0.75], [1.5, 1.7, 0.9]]) { ctx.save(); ctx.rotate(rot * sp); ctx.globalAlpha = al * a; ctx.drawImage(wh, (-R * sc) / 2, (-R * sc) / 2, R * sc, R * sc); ctx.restore(); }
      ctx.restore(); ctx.globalAlpha = 1;
      continue;
    }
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
    drawField(pl, fi, a, born, now);
  }
  // 위기: 떨어질 물건 모양의 그림자가 바닥에서 점점 커지고 진해진다
  for (const h of hazards) {
    const k = Math.min(1, h.t / h.delay), im = hazImg(h);
    if (!im) continue;
    const w = h.r * 2 * (0.45 + 0.6 * k), hh = Math.min(w * 1.05, (w * im.naturalHeight) / im.naturalWidth), hot = 0.5 + 0.5 * Math.sin(h.t * (10 + 16 * k));
    ctx.save(); ctx.translate(h.x, h.y); ctx.rotate(Math.sin(h.x) * 0.25); ctx.scale(1, 0.86);
    const red = tintCat(im, '#ff5238', true), e = 1.5 + 2 * k;
    ctx.globalAlpha = 0.2 + 0.35 * k * hot; for (const [ox, oy] of [[e, 0], [-e, 0], [0, e], [0, -e]]) ctx.drawImage(red, -w / 2 + ox, -hh / 2 + oy, w, hh);
    ctx.globalAlpha = 0.3 + 0.3 * k; ctx.drawImage(tintCat(im, '#2a1626', true), -w / 2, -hh / 2, w, hh);
    ctx.restore(); ctx.globalAlpha = 1;
    const warn = getWorld('fx-alert');
    if (warn && k < 0.75) { const z = 34 + 6 * hot; ctx.drawImage(warn, h.x - z / 2, h.y - hh * 0.43 - z, z, z); }
  }
  // 돌진 예고: 칠한 길 대신, 달려올 쪽으로 붉은 발자국이 차례로 찍힌다
  const foot = surv('fx2-print'), puff = getWorld('fx-poof'), dust = surv('fx2-dust'), al = getWorld('fx-alert');
  const step = (x: number, y: number, a: number, z: number, o: number): void => {
    if (!foot || o <= 0) return;
    const h = (z * foot.naturalHeight) / foot.naturalWidth;
    ctx.save(); ctx.translate(x, y); ctx.rotate(a + Math.PI / 2); ctx.globalAlpha = o;
    ctx.drawImage(tintCat(foot, '#fff'), -z / 2 - 2, -h / 2 - 2, z + 4, h + 4); ctx.drawImage(foot, -z / 2, -h / 2, z, h); ctx.restore();
  };
  for (const m of mobs) if (m.tele && !m.dead) {
    const k = 1 - m.tele.t / 0.9, ca = Math.cos(m.tele.a), sa = Math.sin(m.tele.a), z = Math.max(34, Math.min(62, m.def.size * 0.85)), gap = z * 0.95, n = Math.floor(520 / gap), side = m.def.size * 0.36 + 6;
    for (let i = 0; i < n; i++) {
      const born = (k * 1.5 - i / n) * 5; // 앞에서부터 차례로
      if (born <= 0) continue;
      const d = m.def.size * 0.6 + (i + 0.5) * gap, sg = i % 2 ? 1 : -1, pz = z * (born < 1 ? 1.5 - 0.5 * born : 1);
      step(m.x + ca * d - sa * side * sg, m.y + sa * d + ca * side * sg, m.tele.a, pz, Math.min(0.85, born));
    }
    // 힘을 모으며 발을 구를 때 뒤로 이는 먼지
    if (dust) for (let i = 0; i < 3; i++) { const q = (now * 2.2 + i / 3) % 1, w = m.def.size * (0.6 + 0.6 * q), h = (w * dust.naturalHeight) / dust.naturalWidth, d = m.def.size * (0.5 + q * 0.8); ctx.save(); ctx.translate(m.x - ca * d, m.y - sa * d + 10 + (i - 1) * 7); ctx.scale(ca < 0 ? -1 : 1, 1); ctx.globalAlpha = 0.9 * (1 - q); ctx.drawImage(dust, -w / 2, -h / 2, w, h); ctx.restore(); }
    ctx.globalAlpha = 1;
    if (al) { const w = 40 + 8 * Math.sin(now * 22); ctx.drawImage(al, m.x - w / 2, m.y - m.def.size - 40 - w / 2, w, w); }
  }
  for (const l of lanes) {
    // 쥐 돌격대는 발자국 떼, 청소기는 먼지가 길을 따라 먼저 지나간다
    const ca = Math.cos(l.a), sa = Math.sin(l.a), o = Math.min(1, l.t * 6) * Math.min(1, (1.6 - l.t) * 2), R = Math.hypot(VW, VH) / 2;
    const rows = l.vac ? 2 : Math.max(2, Math.round(l.w / 62));
    for (let r = 0; r < rows; r++) for (let d = -R; d < R; d += l.vac ? 84 : 78) {
      const c = Math.round(d / 78), off = ((r + 0.5) / rows - 0.5) * l.w * 0.9 + (hash(c, r) - 0.5) * 16, along = d + hash(r, c) * 40;
      if ((along + R) / (2 * R) > l.t * 2.2) continue;
      const x = l.x + ca * along - sa * off, y = l.y + sa * along + ca * off;
      if (l.vac) { if (puff) { const w = 40 + 16 * Math.sin(now * 9 + c + r * 2); ctx.globalAlpha = 0.6 * o; ctx.drawImage(puff, x - w / 2, y - w / 2, w, w); } }
      else step(x, y, l.a, 30, 0.75 * o);
    }
    ctx.globalAlpha = 1;
    // 들어오는 쪽 화면 끝에 느낌표
    if (al && Math.sin(l.t * 18) > -0.4) {
      const e = Math.min(Math.abs(ca) > 0.01 ? (VW / 2 - 50) / Math.abs(ca) : 1e9, Math.abs(sa) > 0.01 ? (VH / 2 - 110) / Math.abs(sa) : 1e9);
      ctx.drawImage(al, l.x - ca * e - 27, l.y - sa * e - 27, 54, 54);
    }
  }
  // 생선 (경험치)
  const fish = getWorld('decor-fish'), chest = getWorld('chest'), tuna = getWorld('tuna');
  const gemPic = [1, 2, 3, 4].map((k) => { const im = surv(`gem${k}`), s = [0, 20, 24, 30, 40][k]; if (!im) return null; const h = (s * im.naturalHeight) / im.naturalWidth; return { c: fitPic(im, s, h), s, h }; });
  for (const g of gems) {
    if (g.x < cx - 30 || g.x > cx + VW + 30 || g.y < cy - 30 || g.y > cy + VH + 30) continue;
    const bob = Math.sin(now * 4 + g.x) * 2;
    if (g.kind === 'xp') {
      const tier = g.v >= 20 ? 4 : g.v >= 6 ? 3 : g.v >= 3 ? 2 : 1;
      const gi = gemPic[tier - 1];
      if (gi) { rawDraw(gi.c, g.x - gi.s / 2, g.y - gi.s / 2 + bob, gi.s, gi.h); continue; }
      const big = g.v >= 6, s = big ? 13 : 8;
      ctx.fillStyle = big ? '#ff9ad0' : g.v >= 3 ? '#7fd8ff' : '#a8f0a0';
      ctx.beginPath(); ctx.moveTo(g.x, g.y - s + bob); ctx.lineTo(g.x + s * 0.7, g.y + bob); ctx.lineTo(g.x, g.y + s + bob); ctx.lineTo(g.x - s * 0.7, g.y + bob); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 1.5; ctx.stroke();
    } else if (g.kind in EL) {
      const e = EL[g.kind as Elem], im = elImg(g.kind as Elem), pul = 1 + 0.12 * Math.sin(now * 6);
      const sp = getWorld('fx-spark');
      if (sp) { const z = 62 * pul; ctx.save(); ctx.translate(g.x, g.y + bob); ctx.globalAlpha = 0.6; ctx.drawImage(tintCat(sp, e.color), -z / 2, -z / 2, z, z); ctx.restore(); ctx.globalAlpha = 1; }
      if (im) { const q = 36 / Math.max(im.naturalWidth, im.naturalHeight), w = im.naturalWidth * q, h = im.naturalHeight * q; ctx.drawImage(im, g.x - w / 2, g.y - h / 2 + bob, w, h); } else txt(e.icon, g.x, g.y + bob, 22, '#fff');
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
    if (!m.burrowed) drawEnemyShadow(ctx, m, m.champ ? 1.7 : 1);
    actors.push({ y: m.y, f: () => {
      ctx.save();
      if (m.vx < 0) { ctx.translate(m.x * 2, 0); ctx.scale(-1, 1); }
      if (m.flee) drawHalo(m, '#ffd84d', 1);
      if (m.champ) { ctx.translate(m.x, m.y); ctx.scale(1.7, 1.7); ctx.translate(-m.x, -m.y); drawHalo(m, '#c03cff', 1); }
      if (m.tele) { const q = 1 - m.tele.t / 0.9; ctx.translate(Math.sin(now * 70) * 3 * q, 0); drawHalo(m, '#ff3b2f', 0.35 + 0.65 * q); }
      drawEnemy(ctx, m, false);
      ctx.restore();
      if (!m.dead) drawStatus(m, now);
      if (!m.dead && isRanged(m.def) && m.attacking) { const al = getWorld('fx-alert'); if (al) ctx.drawImage(al, m.x - 11, m.y - m.def.size - 34, 22, 22); else txt('!', m.x, m.y - m.def.size - 22, 18, '#ff4a4a'); }
      if ((m.boss || m.champ) && !m.dead) { rr(m.x - 40, m.y + m.def.size + 6, 80, 7, 3); ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fill(); rr(m.x - 40, m.y + m.def.size + 6, 80 * Math.max(0, m.hp / m.maxHp), 7, 3); ctx.fillStyle = '#ff4a4a'; ctx.fill(); }
    } });
  }
  team.forEach((p, i) => actors.push({ y: p.y + 0.1, f: () => drawCat(p, i === 0, now) }));
  actors.push(...gimActors(now));
  actors.sort((a, b) => a.y - b.y);
  for (const a of actors) a.f();
  // 도는 무기
  for (const p of team) {
    if (AR(p.cat) !== 'orbit') continue;
    const s = stat(p), n = orbitN(p), r = 66 * s.area, img = orbImg(p.cat), z = 48 * Math.min(1.2, s.area);
    if (!img) continue;
    const k = z / Math.max(img.naturalWidth, img.naturalHeight), w = img.naturalWidth * k, h = img.naturalHeight * k, tr = tintCat(img, p.evo ? '#ffd84d' : ORB_COL[p.cat.weapon.fx] ?? '#ffffff', true);
    for (let i = 0; i < n; i++) {
      const a = p.ang + (i / n) * Math.PI * 2;
      // 지나온 길에 옅어지는 잔상을 남긴다 (물건은 세운 채로 살짝만 기운다)
      for (let q = 6; q >= 0; q -= lite ? 2 : 1) {
        const b = a - q * 0.085, g = 1 - q * 0.09;
        ctx.save(); ctx.translate(px + Math.cos(b) * r, py + Math.sin(b) * r); ctx.rotate(-Math.sin(b) * 0.3 + Math.sin(now * 9 + i * 2) * 0.06);
        ctx.globalAlpha = q ? 0.42 * (1 - q / 7) : 1; ctx.drawImage(q ? tr : img, (-w * g) / 2, (-h * g) / 2, w * g, h * g); ctx.restore();
      }
    }
    ctx.globalAlpha = 1;
  }
  // 날아가는 것
  for (const s of shots) {
    const wf = s.owner.cat.weapon.fx, img = s.img ? surv(s.img) : s.kind === 'kit' ? getWorld('fx-cub') : wf === 'paw' ? surv('pawshot') : fxImg(s.owner.cat);
    if (s.img) { drawFx(img, '', '#fff', s.x, s.y, s.r * 2.4, s.t * 10); continue; }
    if (s.bomb) { const bo = sImg('fx/fusebomb'); if (bo) ctx.drawImage(bo, s.x - 13, s.y - 40 + Math.sin(s.t * 20) * 2, 26, (26 * bo.naturalHeight) / bo.naturalWidth); }
    const size = s.kind === 'kit' ? 40 : s.kind === 'shard' || s.kind === 'pellet' ? 18 : s.kind === 'boom' ? 34 : wf === 'paw' || wf === 'churu' ? 40 : 26;
    if (s.kind !== 'boom' && FX_IMG[wf] === 'splash') { const dr = surv('fx4-drop'), z = Math.max(13, s.r * 1.1); if (dr) { const h = (z * dr.naturalHeight) / dr.naturalWidth; ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(Math.atan2(s.vy, s.vx) - Math.PI / 2); ctx.drawImage(dr, -z / 2, -h / 2, z, h * 1.15); ctx.restore(); } continue; }
    if (s.kind === 'wheel') { drawFx(img, s.owner.cat.weapon.icon, s.owner.cat.weapon.color, s.x, s.y - s.r * 0.6, s.r * 2.6, s.t * 12 * (s.vx >= 0 ? 1 : -1)); continue; }
    if (s.kind === 'boom' && wf === 'mousetoy') {
      const mo = surv('fx2-mouse'); if (!mo) continue;
      const z = 52 * Math.min(1.6, Math.max(1, s.r / 18)), h = (z * mo.naturalHeight) / mo.naturalWidth, v = Math.hypot(s.vx, s.vy) || 1, fl = s.vx < 0 ? -1 : 1, tr = tintCat(mo, '#ffffff', true);
      for (let q = 5; q >= 0; q--) {
        ctx.save(); ctx.translate(s.x - (s.vx / v) * q * 9, s.y - (s.vy / v) * q * 9 - Math.abs(Math.sin(s.t * 16)) * 5); ctx.scale(fl, 1); ctx.rotate(Math.atan2(s.vy, Math.abs(s.vx)) * 0.7);
        ctx.globalAlpha = q ? 0.3 * (1 - q / 6) : 1; ctx.drawImage(q ? tr : mo, -z / 2, -h / 2, z, h); ctx.restore();
      }
      ctx.globalAlpha = 1; continue;
    }
    drawFx(img, s.owner.cat.weapon.icon, s.owner.cat.weapon.color, s.x, s.y, size * (s.r / 14 > 1 ? Math.min(1.6, s.r / 14) : 1), s.kind === 'boom' ? s.t * 14 : s.kind === 'kit' ? 0 : Math.atan2(s.vy, s.vx) + (SHOT_ROT[FX_IMG[wf] ?? ''] ?? Math.PI / 2));
  }
  for (const d of drops) {
    if (d.t < 0) continue;
    const k = d.t / 0.55;
    if (d.fall) {
      // 선반에서 떨어지는 물건: 위에서 똑바로 떨어진다
      ctx.globalAlpha = 0.25 + k * 0.35; ctx.fillStyle = '#2a1a10'; ctx.beginPath(); ctx.ellipse(d.x2, d.y2, 14 + k * 12, 6 + k * 5, 0, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
      drawFx((d.item && getWorld(d.item)) || fxImg(d.owner.cat), d.owner.cat.weapon.icon, d.owner.cat.weapon.color, d.x2, d.y2 - 300 * (1 - k * k), d.item ? 44 : 30 + d.r * 0.9, d.item ? Math.sin(k * 6) * 0.4 : 0);
      continue;
    }
    const x = d.x + (d.x2 - d.x) * k, y = d.y + (d.y2 - d.y) * k - Math.sin(k * Math.PI) * 120;
    drawFx(fxImg(d.owner.cat), d.owner.cat.weapon.icon, d.owner.cat.weapon.color, x, y, 30, k * 8);
  }
  // 광선: 그림을 쏘는 쪽으로 눕혀 확 뻗었다가 가늘어지며 사라진다
  for (const b of beams) {
    const im = surv(b.evo ? 'fx3-beam2' : 'fx3-beam'), hit = surv(b.evo ? 'fx3-hit-rainbow' : 'fx3-hit-violet');
    if (!im) continue;
    const k = b.t / 0.3, grow = Math.min(1, 0.45 + k * 5), thin = k < 0.35 ? 1 : 1 - (k - 0.35) * 0.75, h = b.w * 4 * thin, len = b.len * grow;
    ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.a);
    ctx.globalAlpha = k < 0.45 ? 1 : (1 - k) / 0.55;
    ctx.drawImage(im, 4, -h / 2, len, h);
    if (hit) { const z = b.w * 3.4 * (0.75 + 0.5 * k); ctx.drawImage(hit, len - z * 0.55, -z / 2, z, (z * hit.naturalHeight) / hit.naturalWidth); }
    ctx.restore();
  }
  // 번개: 적과 적 사이마다 번개 그림을 잇고, 맞은 자리마다 불꽃. 짧은 사이에 위아래를 뒤집어 지직거리게 한다
  for (const b of bolts) {
    const im = surv(b.gold ? 'fx3-bolt2' : 'fx3-bolt'), hit = surv(b.gold ? 'fx3-hit-gold' : 'fx3-hit-blue');
    if (!im) continue;
    const k = b.t / 0.25;
    ctx.globalAlpha = k < 0.5 ? 1 : (1 - k) * 2;
    for (let i = 1; i < b.pts.length; i++) {
      const p = b.pts[i - 1], q = b.pts[i], d = Math.hypot(q.x - p.x, q.y - p.y);
      if (d < 4) continue;
      const h = Math.max(26, Math.min(58, d * 0.24)) * (b.gold ? 1.15 : 1);
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(Math.atan2(q.y - p.y, q.x - p.x)); ctx.scale(1, (Math.floor(b.t * 24 + b.seed * 2) + i) % 2 ? 1 : -1);
      ctx.drawImage(im, -6, -h / 2, d + 12, h); ctx.restore();
    }
    if (hit) for (let i = 1; i < b.pts.length; i++) { const q = b.pts[i], last = b.gold && i === b.pts.length - 1, z = (last ? 62 : 50) * (0.8 + 0.4 * k); ctx.drawImage((last && surv('fx3-paw')) || hit, q.x - z / 2, q.y - z / 2, z, z); }
    ctx.globalAlpha = 1;
  }
  for (const r of rings) {
    ctx.globalAlpha = Math.max(0, 1 - r.t / 0.45);
    // 그림은 제 크기로 통 튀기만 하고, 퍼지는 느낌은 먼지·구름이 바깥으로 밀려나며 낸다
    const im = r.img ?? surv('fx-shock');
    if (!r.puff) { r.puff = true; if (r.max >= 60) spray(im === getWorld('fx-sheep') || im === getWorld('fx-shadow') ? 'puff' : 'dust', r.x, r.y, r.max); }
    if (im) { const k = r.t / 0.45, s = Math.min(96, 34 + r.max * 0.42) * (k < 0.25 ? 0.5 + k * 2.4 : 1.1 - (k - 0.25) * 0.13), h = (s * im.naturalHeight) / im.naturalWidth; ctx.globalAlpha = k < 0.55 ? 1 : (1 - k) / 0.45; ctx.drawImage(im, r.x - s / 2, r.y - h * 0.62 - 8 * k, s, h); }
    ctx.globalAlpha = 1;
  }
  // 천장에서 떨어지는 물건
  for (const h of hazards) {
    const q = (h.t - h.delay + 0.4) / 0.4;
    if (q < 0 || q > 1) continue;
    const im = hazImg(h);
    if (!im) continue;
    const w = h.r * 1.25, hh = (w * im.naturalHeight) / im.naturalWidth;
    ctx.save(); ctx.translate(h.x, h.y - 340 * (1 - q * q)); ctx.rotate(Math.sin(h.t * 9 + h.x) * 0.3); ctx.drawImage(im, -w / 2, -hh * 0.6, w, hh); ctx.restore();
  }
  drawSprays(now);
  drawBooms();
  drawStomps();
  drawWave(cy, now);
  for (const e of eshots) {
    const im = getWorld(e.img);
    ctx.save(); ctx.translate(e.x, e.y); ctx.rotate(e.web ? 0 : e.rot);
    if (im) {
      const h = (e.size * im.naturalHeight) / im.naturalWidth, k = h / HALO_H, c = halo(im, e.img, '#ff2a2a', 24);
      rawDraw(c, -e.size / 2 - HALO_PAD * k, -e.size / 2 - HALO_PAD * k, c.width * k, c.height * k); ctx.drawImage(im, -e.size / 2, -e.size / 2, e.size, h);
    }
    else { ctx.fillStyle = '#ff5a4a'; ctx.beginPath(); ctx.arc(0, 0, e.size * 0.35, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
  }
  const star = getWorld('fx-spark');
  if (star) for (let si = 0; si < sparks.length; si += lite + 1) { const s = sparks[si]; ctx.globalAlpha = 1 - s.t / s.life; const z = s.size * 3.4; ctx.drawImage(tintCat(star, s.color), s.x - z / 2, s.y - z / 2, z, z); }
  for (const o of pops) {
    const im = o.img ?? surv(o.name); if (!im) continue;
    if (o.t < 0) continue;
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

  drawDark(cx, cy, now);
  if (rushT > 0) { const g = ctx.createRadialGradient(VW / 2, VH / 2, Math.min(VW, VH) * 0.4, VW / 2, VH / 2, Math.max(VW, VH) * 0.75); g.addColorStop(0, 'rgba(255,80,0,0)'); g.addColorStop(1, `rgba(255,80,0,${0.18 + 0.1 * Math.sin(now * 8)})`); ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH); }
  // 아프면 가장자리가 붉게
  if (hurtT > 0) { const g = ctx.createRadialGradient(VW / 2, VH / 2, Math.min(VW, VH) * 0.35, VW / 2, VH / 2, Math.max(VW, VH) * 0.7); g.addColorStop(0, 'rgba(255,0,0,0)'); g.addColorStop(1, `rgba(255,0,0,${hurtT * 1.2})`); ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH); }
  drawHud(now);
}

/** 바닥 장판: 도형을 칠하지 않고 그림만으로 깐다. 액체는 크게 한 번 촥, 나머지는 그림 조각들이 범위를 빙 두르며 떠돈다 */
const LIQUID = new Set(['splash', 'honey', 'slime', 'poison', 'heat']);
function drawField(pl: Pool, fi: HTMLImageElement | null, a: number, born: number, now: number): void {
  if (!fi) return;
  const R = pl.r * (0.35 + 0.65 * (1 - Math.pow(1 - born, 3))), fx = FX_IMG[pl.owner.cat.weapon.fx] ?? '', bw = fi.naturalWidth / Math.max(fi.naturalWidth, fi.naturalHeight), bh = fi.naturalHeight / Math.max(fi.naturalWidth, fi.naturalHeight);
  if (fx === 'splash') {
    // 물웅덩이가 번지고, 여기저기서 물이 퐁퐁 솟는다
    const pud = surv('ter-puddle'), cone = surv('evo-cone');
    if (pud) { const w = R * 2.25 * (1 + 0.025 * Math.sin(now * 3 + pl.seed)), h = w * 0.6; ctx.globalAlpha = 0.9 * a; ctx.drawImage(pud, pl.x - w / 2, pl.y - h / 2, w, h); }
    for (let i = 0; i < 3; i++) {
      const c = now * 1.5 + pl.seed + i / 3, u = (c % 1) / 0.6, g = hash(Math.floor(c), i + Math.floor(pl.seed)) * Math.PI * 2, d = R * 0.6 * hash(i, Math.floor(c)); if (u >= 1) continue;
      stand(cone, pl.x + Math.cos(g) * d, pl.y + Math.sin(g) * d * 0.5 + 6, Math.min(46, R * 0.62), Math.sin(Math.PI * u), a * Math.min(1, (1 - u) * 3), i === 1);
    }
    ctx.globalAlpha = 1;
    return;
  }
  if (LIQUID.has(fx)) {
    const w = R * 2.3 * (1 + 0.03 * Math.sin(now * 4 + pl.seed)), h = w * 0.62;
    ctx.globalAlpha = 0.9 * a; ctx.drawImage((fx === 'heat' && surv('fx2-mat')) || fi, pl.x - w / 2, pl.y - h / 2, w, h); ctx.globalAlpha = 1;
    return;
  }
  if (fx === 'feather') {
    // 깃털: 한 가닥씩 크게, 빙 돌며 살랑살랑 내려앉는다
    const n = Math.max(6, Math.round(R / 10));
    for (let i = 0; i < n + 2; i++) {
      const inn = i >= n, f = surv(i % 2 ? 'feather1' : 'feather2'); if (!f) continue;
      const g = pl.seed + now * (inn ? -0.8 : 1.1) + (i / (inn ? 2 : n)) * Math.PI * 2, rad = R * (inn ? 0.3 : 0.84), z = R * (inn ? 0.62 : 0.5), h = (z * f.naturalHeight) / f.naturalWidth;
      ctx.save(); ctx.translate(pl.x + Math.cos(g) * rad, pl.y + Math.sin(g) * rad * 0.62 + Math.sin(now * 3.4 + i * 1.9) * 5); ctx.rotate(g * (inn ? 0 : 1) + Math.sin(now * 2.6 + i) * 0.35);
      ctx.globalAlpha = 0.95 * a; ctx.drawImage(f, -z / 2, -h / 2, z, h); ctx.restore();
    }
    // 가운데서 낚싯대가 까딱까딱
    const lu = surv('fx2-lure');
    if (lu && !pools.some((o) => o !== pl && o.owner === pl.owner && o.life > pl.life)) { const z = Math.min(86, R * 0.95), h = (z * lu.naturalHeight) / lu.naturalWidth; ctx.save(); ctx.translate(pl.x - z * 0.32, pl.y + h * 0.3); ctx.rotate(Math.sin(now * 5 + pl.seed) * 0.22); ctx.globalAlpha = a; ctx.drawImage(lu, -z * 0.08, -h * 0.92, z, h); ctx.restore(); }
    ctx.globalAlpha = 1;
    return;
  }
  const put = (n: number, rad: number, sz: number, sp: number, al: number) => {
    for (let i = 0; i < n; i++) {
      const g = pl.seed + now * sp + (i / n) * Math.PI * 2, x = pl.x + Math.cos(g) * rad, y = pl.y + Math.sin(g) * rad * 0.62 + Math.sin(now * 3 + i * 1.7) * 3, z = sz * (0.85 + 0.3 * hash(i, Math.floor(pl.seed * 10)));
      ctx.save(); ctx.translate(x, y); ctx.rotate(Math.sin(now * 2.2 + i * 2.1 + pl.seed) * 0.5); ctx.globalAlpha = al * a;
      ctx.drawImage(fi, (-z * bw) / 2, (-z * bh) / 2, z * bw, z * bh); ctx.restore();
    }
  };
  put(Math.max(6, Math.round(R / 9)), R * 0.82, R * 0.62, 0.9, 0.95);
  put(3, R * 0.36, R * 0.7, -0.7, 0.95);
  ctx.globalAlpha = 1;
}
function drawStatus(m: Mob, now: number): void {
  const s = m.def.size * (m.champ ? 1.7 : 1);
  if (m.frz) {
    // 얼음 덩이에 갇힌다
    stand(sImg('fx/dome'), m.x, m.y + s * 1.05, s * 3.1, 1.2, 0.7); ctx.globalAlpha = 1;
  }
  if ((m.burnT ?? 0) > 0) {
    // 몸에 붙은 불꽃이 따로따로 너울거린다
    const im = surv('fx4-fire'), n = !m.boss && !m.champ && mobs.length > 70 ? 2 : 3;
    if (n < 3 && im) {
      // 떼로 불탈 땐 불꽃 한 쌍을 흔들림 단계별로 구워 두고 한 번에 찍는다
      const N = 12, K = dpr * scale, ph = Math.floor((((now * 11 + m.uid * 1.7) / (Math.PI * 2)) % 1) * N), w = s * 0.58, r0 = im.naturalHeight / im.naturalWidth, W = s * 1.7 + 6, H = w * r0 * 1.25 + 4;
      const c = bakeKey(`burn|${s}|${ph}|${K}`, W * K, H * K, (g) => {
        g.scale(K, K); g.globalAlpha = 0.92;
        for (const sd of [-1, 1]) { const e = (ph / N) * Math.PI * 2 + (sd > 0 ? 2.1 : 0), h = w * r0 * (1 + 0.22 * Math.sin(e)); g.save(); g.translate(W / 2 + sd * s * 0.5 + Math.sin(e) * 1.5, H); g.scale(sd, 1); g.drawImage(im, -w / 2, -h, w, h); g.restore(); }
      });
      rawDraw(c, m.x - W / 2, m.y + s * 0.9 - H, W, H);
    } else for (let i = 0; i < n; i++) { const e = now * 11 + m.uid * 1.7 + i * 2.1, ox = n === 2 ? (i ? 0.5 : -0.5) : (i - 1) * 0.66, mid = i === 1 && n === 3; stand(im, m.x + ox * s + Math.sin(e * 0.6) * 1.5, m.y + s * (mid ? 1.05 : 0.9), s * (mid ? 0.72 : 0.58), 1 + 0.22 * Math.sin(e), 0.92, (m.uid + i) % 2 === 0); }
    ctx.globalAlpha = 1;
  }
  // 적이 아주 많을 땐 작은 표시를 줄여 화면이 덜 어지럽게
  if (mobs.length > 60 && !m.boss && !m.champ) return;
  let ix = m.x - 8;
  const iy = m.y - s - 16 + Math.sin(now * 5 + m.uid) * 2;
  const icon = (k: string) => { const im = getWorld(k); if (im) ctx.drawImage(im, ix - 7, iy - 7, 14, 14); ix += 15; };
  if ((m.psnT ?? 0) > 0) icon('fx-poison');
  if (m.slowT > 0 && (m.iceN ?? 0) > 0 && !m.frz) { const im = surv('fx4-drop'); if (im) ctx.drawImage(im, ix - 5, iy - 7, 10, 14); ix += 15; }
  const mark = (e: string) => { txt(e, ix, iy, 13, '#fff'); ix += 15; };
  if (m.zzz && m.stunT > 0) mark('💤');
  if ((m.markT ?? 0) > 0) mark('🐾');
  if ((m.weakT ?? 0) > 0) mark('⬇️');
  if ((m.shredT ?? 0) > 0) mark('💅');
  if ((m.fearT ?? 0) > 0) mark('💦');
  if ((m.bubT ?? 0) > 0 && m.bubBy) {
    const im = fxImg(m.bubBy.cat), w = s * 1.5 * (1 + 0.06 * Math.sin(now * 8 + m.uid));
    if (im) { ctx.globalAlpha = 0.6; ctx.drawImage(im, m.x - w / 2, m.y - s * 0.6 - w / 2, w, w); ctx.globalAlpha = 1; }
  }
}
function drawFx(img: HTMLImageElement | null, icon: string, color: string, x: number, y: number, size: number, rot: number): void {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
  if (img) ctx.drawImage(img, -size / 2, -size / 2, size, (size * img.naturalHeight) / img.naturalWidth);
  else { ctx.fillStyle = color; ctx.beginPath(); ctx.arc(0, 0, size * 0.4, 0, Math.PI * 2); ctx.fill(); ctx.font = `${size * 0.6}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(icon, 0, 0); }
  ctx.restore();
}

function actBtns(): { dash: { x: number; y: number; r: number }; ult: { x: number; y: number; r: number } } {
  return { dash: { x: VW - 62, y: VH - 70, r: 36 }, ult: { x: VW - 150, y: VH - 58, r: 40 } };
}
function drawActBtns(now: number): void {
  const b = actBtns();
  // 대시
  const st = STYLES[styleOf()], dk = dashN > 0 ? 1 : 1 - dashCd / DASH_CD;
  ctx.globalAlpha = 0.85; ctx.fillStyle = 'rgba(20,10,30,0.6)'; ctx.beginPath(); ctx.arc(b.dash.x, b.dash.y, b.dash.r, 0, Math.PI * 2); ctx.fill();
  const di = sImg(st.dimg); ctx.globalAlpha = dk >= 1 ? 1 : 0.45;
  if (di) { const k = 52 / Math.max(di.naturalWidth, di.naturalHeight), w = di.naturalWidth * k, h = di.naturalHeight * k; ctx.drawImage(di, b.dash.x - w / 2, b.dash.y - h / 2, w, h); }
  ctx.globalAlpha = 1; ctx.strokeStyle = dk >= 1 ? '#9fe8ff' : 'rgba(255,255,255,0.4)'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(b.dash.x, b.dash.y, b.dash.r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * dk); ctx.stroke();
  if (dashMax() > 1) txt(`×${dashN}`, b.dash.x + 24, b.dash.y - 24, 15, dashN ? '#9fe8ff' : '#bbb');
  txt('대시', b.dash.x, b.dash.y + b.dash.r + 10, 12, '#fff');
  // 필살기
  const uk = ult / ULT_NEED, ready = uk >= 1;
  const r = b.ult.r * (ready ? 1 + 0.06 * Math.sin(now * 8) : 1);
  if (ready) { const g = ctx.createRadialGradient(b.ult.x, b.ult.y, r * 0.5, b.ult.x, b.ult.y, r * 1.6); g.addColorStop(0, 'rgba(255,210,60,0.6)'); g.addColorStop(1, 'rgba(255,210,60,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(b.ult.x, b.ult.y, r * 1.6, 0, Math.PI * 2); ctx.fill(); }
  ctx.fillStyle = ready ? 'rgba(120,60,10,0.85)' : 'rgba(20,10,30,0.6)'; ctx.beginPath(); ctx.arc(b.ult.x, b.ult.y, r, 0, Math.PI * 2); ctx.fill();
  const ui = sImg(st.img); ctx.globalAlpha = ready ? 1 : 0.4;
  if (ui) ctx.drawImage(ui, b.ult.x - 30, b.ult.y - 30, 60, (60 * ui.naturalHeight) / ui.naturalWidth);
  ctx.globalAlpha = 1; ctx.strokeStyle = '#ffd84d'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(b.ult.x, b.ult.y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * uk); ctx.stroke();
  txt(ready ? '필살기!' : `${Math.floor(uk * 100)}%`, b.ult.x, b.ult.y + b.ult.r + 10, 12, ready ? '#ffd84d' : '#fff');
}
function drawHud(now: number): void {
  if (flashT > 0) { ctx.globalAlpha = Math.min(0.55, flashT * 2.2); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, VW, VH); ctx.globalAlpha = 1; }
  const lowPick = state === 'pick' && VH < 480 && VW > VH;
  // 경험치 막대
  ctx.fillStyle = 'rgba(20,10,30,0.7)'; ctx.fillRect(0, 0, VW, 14);
  ctx.fillStyle = '#6fd2ff'; ctx.fillRect(0, 0, VW * Math.min(1, xp / xpNeed(level)), 14);
  txt(`Lv.${level}`, VW - 64, 7, 12, '#fff');
  if (lowPick) { /* 카드 제목 자리라 시계를 쉬게 둔다 */ }
  else if (isEndless() && overT) txt(`+${clock(t - S.winAt)}`, VW / 2, 36, 26, '#ff8a5a');
  else if (isEndless()) txt(clock(Math.max(0, S.winAt - t)), VW / 2, 36, 26, t >= S.winAt - 60 ? '#ffd84d' : '#fff');
  else if (t < stage.len) txt(clock(stage.len - t), VW / 2, 36, 26, stage.len - t < 30 ? '#ffd84d' : '#fff');
  else txt('👑 보스전!', VW / 2, 36, 24, '#ff8a8a');
  if (!lowPick) txt(VW < 390 ? `🐭 ${kills}` : `${isEndless() ? '10분 생존' : dayRule || stage.name} · 🐭 ${kills}`, VW / 2, 62, 14, '#ffe0c0');
  // 좁은 화면: 보스 체력 막대·깜짝 임무 칸과 겹치지 않게 아래로 내린다
  const bossOn = mobs.some((m) => m.boss && !m.dead), top = VW > 760 ? 86 : quest ? (bossOn ? 158 : 126) : bossOn ? 112 : 86;
  if (buffT > 0 && buffEl) {
    const e = EL[buffEl], im = elImg(buffEl);
    rr(8, top, 130, 30, 10); ctx.fillStyle = 'rgba(20,10,30,0.7)'; ctx.fill();
    rr(8, top + 26, 130 * (buffT / 20), 4, 2); ctx.fillStyle = e.color; ctx.fill();
    if (im) { const q = 24 / Math.max(im.naturalWidth, im.naturalHeight), w = im.naturalWidth * q, h = im.naturalHeight * q; ctx.drawImage(im, 24 - w / 2, top + 15 - h / 2, w, h); }
    txt(`${e.name} ${Math.ceil(buffT)}초`, 42, top + 14, 14, '#fff', undefined, 'left');
  }
  let sy = buffT > 0 && buffEl ? top + 36 : top;
  for (const x of synList()) { rr(8, sy, 196, 20, 8); ctx.fillStyle = 'rgba(20,10,30,0.62)'; ctx.fill(); txt(x.text, 14, sy + 10, 11, x.color, undefined, 'left'); sy += 23; }
  if (quest) {
    const w = Math.min(280, VW - 110), x = VW / 2 - w / 2, y = mobs.some((m) => m.boss && !m.dead) ? 112 : 80;
    rr(x, y, w, 40, 12); ctx.fillStyle = 'rgba(60,20,70,0.85)'; ctx.fill(); ctx.strokeStyle = '#ffd84d'; ctx.lineWidth = 2; ctx.stroke();
    txt(`🎯 ${questText()}`, VW / 2, y + 13, 13, '#fff');
    const k = quest.kind === 'nohit' ? 1 - quest.life / quest.max : Math.min(1, questVal() / Math.max(1, quest.goal));
    rr(x + 10, y + 26, w - 20, 8, 4); ctx.fillStyle = 'rgba(255,255,255,0.2)'; ctx.fill();
    if (k > 0.01) { rr(x + 10, y + 26, (w - 20) * k, 8, 4); ctx.fillStyle = '#ffd84d'; ctx.fill(); }
    txt(`${Math.ceil(quest.life)}초`, x + w - 8, y + 13, 11, '#ffb0b0', undefined, 'right');
  }
  if (runCoins) txt(`🪙 ${runCoins}`, 8, 74, 13, '#ffd84d', undefined, 'left');
  hudBottom = state !== 'pick' ? drawKit(now, sy) : sy;
  // 고양이 줄
  team.forEach((p, i) => {
    const gap = Math.min(44, (VW / 2 - 74) / Math.max(1, team.length)), R = Math.min(19, gap * 0.5 + 1), x = 7 + R + i * gap, y = 24 + R;
    const f = getArt(p.cat.id, 'face');
    ctx.fillStyle = RARITY_COLOR[p.cat.rarity]; ctx.beginPath(); ctx.arc(x, y, R, 0, Math.PI * 2); ctx.fill();
    if (f) faceChip(p.cat.id, f, x, y, R - 2);
    if (p.evo) { ctx.strokeStyle = '#ffd84d'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y, R + 1, 0, Math.PI * 2); ctx.stroke(); }
    else if (evoReady(p) && Math.floor(now * 3) % 2) txt('✨', x - 14, y - 15, 13, '#fff');
    const s = stat(p);
    if (AR(p.cat) !== 'orbit') { ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.beginPath(); ctx.moveTo(x, y); ctx.arc(x, y, R - 2, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0, Math.min(1, p.cd / s.every))); ctx.fill(); }
    txt(`${p.lv}`, x + R * 0.7, y + R * 0.75, 12, '#fff');
    if (p.el) txt(EL[p.el].icon, x - R * 0.7, y + R * 0.75, 11, '#fff');
  });
  // 보스 체력
  const boss = mobs.find((m) => m.boss && !m.dead);
  if (boss) { const w = Math.min(360, VW - 200); rr(VW / 2 - w / 2, 80, w, 12, 6); ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fill(); rr(VW / 2 - w / 2, 80, w * boss.hp / boss.maxHp, 12, 6); ctx.fillStyle = '#ff4a4a'; ctx.fill(); txt(`${boss.def.name}`, VW / 2, 100, 13, '#ffd0d0'); const cr = surv('crown'); if (cr) ctx.drawImage(cr, VW / 2 - w / 2 - 30, 70, 32, 28); }
  // 보스가 화면 밖이면 가장자리에 얼굴과 화살표로 방향을 알려 준다
  if (boss && state === 'play' && (Math.abs(boss.x - px) > VW / 2 + 40 || Math.abs(boss.y - py) > VH / 2 + 40)) {
    const a = Math.atan2(boss.y - py, boss.x - px), k = Math.min((VW / 2 - 40) / Math.max(0.001, Math.abs(Math.cos(a))), (VH / 2 - 130) / Math.max(0.001, Math.abs(Math.sin(a))));
    const x = VW / 2 + Math.cos(a) * k, y = VH / 2 + Math.sin(a) * k, im = getWorld(`enemy-${boss.def.id}`), z = 48 + Math.sin(now * 6) * 4;
    if (im) ctx.drawImage(im, x - z / 2, y - z / 2, z, (z * im.naturalHeight) / im.naturalWidth);
    ctx.save(); ctx.translate(x + Math.cos(a) * 28, y + Math.sin(a) * 28); ctx.rotate(a); txt('➤', 0, 0, 22, '#ff6a5a'); ctx.restore();
  }
  if (state === 'play' || state === 'pause') drawActBtns(now);
  if (combo >= 10) {
    const k = Math.min(1, comboT / 2.6), big = 1 + Math.min(0.6, combo / 300);
    ctx.globalAlpha = 0.4 + 0.6 * k;
    const cy = top + (VW > 760 ? 10 : 12 + 12 * big);
    txt(`${combo}`, VW - 20, cy, 30 * big, combo >= 100 ? '#ff7a2e' : '#ffd84d', undefined, 'right');
    txt('COMBO', VW - 20, cy + 22 * big, 12, '#fff', undefined, 'right');
    rr(VW - 90, cy + 32 * big, 70 * k, 4, 2); ctx.fillStyle = '#ffd84d'; ctx.fill();
    hudBottom = Math.max(hudBottom, cy + 32 * big + 6);
    ctx.globalAlpha = 1;
  }
  // 움직여 볼 때까지는 움직이는 법을 크게 보여 주고, 그다음에 대시·필살기를 알려 준다
  const hintA = movedT < 0.5 && t < 40, hintOn = (meta.runs ?? 0) < 2 && state === 'play' && !finalOut && (hintA || t < 18);
  if (hintOn) {
    ctx.globalAlpha = hintA ? 0.86 + 0.14 * Math.sin(now * 6) : Math.min(1, (18 - t) / 2);
    note(hintA ? (MOUSE ? '⌨️ WASD나 방향키로 움직여요 · 공격은 저절로!' : '👆 화면을 끌어서 움직여요 · 공격은 저절로!') : MOUSE ? '⚡ Space로 피하고 · 게이지가 차면 🐾 Q로 필살기!' : '⚡ 대시로 피하고 · 게이지가 차면 🐾 필살기!', VH - 172, hintA ? 58 : 50, hintA ? 19 : 15, 'rgba(20,10,30,0.82)');
    ctx.globalAlpha = 1;
  }
  // 첫 필살기: 게이지가 찼는데 아직 안 써 봤으면 알려 준다
  if (!hintOn && !ultUsed && ult >= ULT_NEED && (meta.runs ?? 0) < 2 && state === 'play' && !AUTO) {
    ctx.globalAlpha = 0.86 + 0.14 * Math.sin(now * 8);
    note(MOUSE ? '🐾 필살기 준비 끝! Q를 눌러요' : '🐾 필살기 준비 끝! 버튼을 눌러요', VH - 172, 54, 19, 'rgba(20,10,30,0.82)');
    ctx.globalAlpha = 1;
  }
  // 일시정지 버튼
  rr(VW - 48, 22, 36, 30, 8); ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fill(); txt('Ⅱ', VW - 30, 37, 16, '#fff');
  if (banner.t > 0 && state !== 'pick') { ctx.globalAlpha = Math.min(1, banner.t * 2); note(banner.text, fuseShow ? fuseY() + (fuseShow.first ? 150 : 116) : Math.max(VH * 0.22, (VW > 760 ? midBottom() : hudBottom) + 26), 40, 17); ctx.globalAlpha = 1; }
  // 조이스틱
  if (stick && state === 'play') {
    ctx.globalAlpha = 0.35; ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(stick.bx, stick.by, 48, 0, Math.PI * 2); ctx.fill();
    const dx = stick.x - stick.bx, dy = stick.y - stick.by, d = Math.hypot(dx, dy), k = d > 48 ? 48 / d : 1;
    ctx.globalAlpha = 0.7; ctx.beginPath(); ctx.arc(stick.bx + dx * k, stick.by + dy * k, 22, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
  }
  if (state === 'pick') drawCards(now);
  if (state === 'chest') drawChest(now);
  if (state === 'revive') drawRevive(now);
}

/** 왼쪽 위 표시들이 끝나는 높이. 안내 띠·합체기 장면은 이보다 아래에 그려 겹치지 않는다 */
let hudBottom = 0;
/** 가운데 위(시계·보스 체력·돌발 미션)가 끝나는 높이 */
const midBottom = (): number => { const b = mobs.some((m) => m.boss && !m.dead); return quest ? (b ? 154 : 122) : b ? 110 : 70; };
const fuseY = (): number => (VW > 760 ? Math.max(VH * 0.3, midBottom() + 46) : Math.max(VH * 0.3, Math.min(hudBottom + 48, VH * 0.45)));
/** 고른 보물과 켜진 합체기(다음 발동까지 남은 만큼 어둡게) */
function drawKit(now: number, sy: number): number {
  let x = 8, y = sy + 2; const Z = 26;
  const one = (img: string, col: string, k: number): void => {
    const im = sImg(img); if (!im) return;
    const q = (Z - 5) / Math.max(im.naturalWidth, im.naturalHeight), w = im.naturalWidth * q, h = im.naturalHeight * q;
    rr(x, y, Z, Z, 8); ctx.fillStyle = 'rgba(20,10,30,0.66)'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = col; ctx.stroke();
    ctx.globalAlpha = 0.4 + 0.6 * k; ctx.drawImage(im, x + (Z - w) / 2, y + (Z - h) / 2, w, h); ctx.globalAlpha = 1;
    if (k < 1) { rr(x + 3, y + Z - 5, (Z - 6) * k, 3, 1.5); ctx.fillStyle = col; ctx.fill(); }
    x += Z + 4; if (x > 180) { x = 8; y += Z + 4; }
  };
  for (const id of Object.keys(fuseCd)) one(FUSES[id].img, FUSES[id].color, Math.max(0, Math.min(1, 1 - fuseCd[id] / (FUSE_EVERY * P.cd()))));
  for (const id of Object.keys(rel)) one(RELICS[id].img, RELICS[id].color, id === 'glass' && !bubble ? bubbleT / 10 : 1);
  const bottom = x > 8 ? y + Z + 2 : y;
  if (!fuseShow) return bottom;
  // 합체기가 켜지는 순간: 두 고양이가 양쪽에서 달려와 부딪힌다
  const f = FUSES[fuseShow.id], e = 2.4 - fuseShow.t, k = Math.min(1, e / 0.35), cx = VW / 2, cy = fuseY(), d = 200 * (1 - k * k) + 46, al = Math.min(1, e * 6, fuseShow.t * 3);
  ctx.globalAlpha = al;
  const hit = sImg('surv/fx3-hit-rainbow');
  if (hit && k >= 1) { const z = 190 * (1 + 0.06 * Math.sin(now * 9)); ctx.drawImage(hit, cx - z / 2, cy - z / 2, z, z); }
  for (const [id, sg] of [[fuseShow.a, -1], [fuseShow.b, 1]] as const) {
    const im = getArt(id, 'face'), fx = cx + sg * d;
    ctx.fillStyle = '#ffd84d'; ctx.beginPath(); ctx.arc(fx, cy, 39, 0, Math.PI * 2); ctx.fill();
    if (im) faceChip(id, im, fx, cy, 35);
  }
  if (k >= 1) {
    const w = Math.min(VW - 24, 400);
    rr(cx - w / 2, cy + 50, w, fuseShow.first ? 74 : 40, 14); ctx.fillStyle = 'rgba(30,15,40,0.86)'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = f.color; ctx.stroke();
    txt(fuseShow.first ? `💫 새 합체기 발견! ${f.name}` : `💫 합체기: ${f.name}`, cx, cy + 70, 20, '#ffd84d');
    if (fuseShow.first) txt(f.desc, cx, cy + 101, Math.min(14, (w - 20) / 21), '#fff');
  }
  ctx.globalAlpha = 1;
  return bottom;
}
function drawCards(_now: number): void {
  ctx.fillStyle = 'rgba(15,8,25,0.6)'; ctx.fillRect(0, 0, VW, VH);
  const rs = cardRects();
  if (!rs.length) return;
  txt(relicMode ? '💎 보스의 보물! 하나만 가져가요' : pathMode ? '🛤️ 갈림길! 어느 길로 갈까요?' : treeMode ? `🌳 ${CAT_BY_ID[cards[0].id.split('|')[0]].name} 스킬 트리! 하나를 골라요` : `⭐ 레벨 ${level}! 하나를 골라요`, VW / 2, rs[0].y - 26, 22, '#ffd84d');
  // 친구 카드가 안 나오는 판이면 까닭을 알려 준다 (낮은 화면은 위에 자리가 없어 왼쪽 위 구석에)
  if (!relicMode && !pathMode && !treeMode && (mod.solo || rel.solo)) {
    const why = mod.solo ? '🐱 외톨이의 날이라 친구 카드가 안 나와요' : '🐱 단짝 약속 때문에 친구 카드가 안 나와요';
    if (rs[0].y >= 76) txt(why, VW / 2, rs[0].y - 54, 15, '#ffe0c0'); else txt(why, 14, 26, 12, '#ffe0c0', undefined, 'left');
  }
  const pop = Math.max(0, Math.min(1, (performance.now() - cardsAt) / 200));
  const bt = cardButtons();
  if (!treeMode && !plainCards()) {
    drawButton(bt.reroll, `🔄 새로 뽑기 ${rerolls}`, rerolls > 0);
    drawButton(bt.ban, banMode ? '빼낼 카드를 눌러요' : `🚫 빼기 ${banishes}`, banishes > 0, banMode);
  }
  cards.forEach((c, i) => {
    const r = rs[i];
    ctx.save(); ctx.globalAlpha = pop; ctx.translate(0, (1 - pop) * 30);
    rr(r.x, r.y, r.w, r.h, 16); ctx.fillStyle = '#fff6ea'; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = c.color; ctx.stroke();
    const wide = r.h > 200;
    const ix = wide ? r.x + r.w / 2 : r.x + 52, iy = wide ? r.y + 62 : r.y + r.h / 2;
    if (c.kind === 'new' || c.kind === 'up' || c.kind === 'tree') {
      const cid = c.id.split('|')[0];
      const f = getArt(cid, 'face');
      ctx.fillStyle = c.color; ctx.beginPath(); ctx.arc(ix, iy, 38, 0, Math.PI * 2); ctx.fill();
      if (f) faceChip(cid, f, ix, iy, 35);
      if (c.kind === 'tree') txt(c.title.split(' ')[0], ix + 30, iy + 26, 24, '#fff');
    } else if (c.kind === 'relic') {
      const im = sImg(RELICS[c.id].img);
      if (im) { const q = 78 / Math.max(im.naturalWidth, im.naturalHeight), w = im.naturalWidth * q, h = im.naturalHeight * q; ctx.drawImage(im, ix - w / 2, iy - h / 2, w, h); }
    } else icoC(c.title.split(' ')[0], ix, iy, 62);
    rr(wide ? r.x + r.w / 2 - 40 : r.x + r.w - 92, wide ? r.y + 108 : r.y + 10, 80, 22, 11); ctx.fillStyle = c.color; ctx.fill();
    txt(c.tag, wide ? r.x + r.w / 2 : r.x + r.w - 52, wide ? r.y + 119 : r.y + 21, 13, '#fff', 'rgba(0,0,0,0.3)');
    const title = c.kind === 'passive' || c.kind === 'tree' || c.kind === 'path' || c.kind === 'limit' ? c.title.split(' ').slice(1).join(' ') : c.title;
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
  if (label.startsWith('🔄 ') && surv('ic-reroll')) {
    label = label.slice(3); ctx.font = '16px Jua, sans-serif';
    const tw = ctx.measureText(label).width;
    ctx.globalAlpha *= on ? 1 : 0.5; icoC('🔄', r.x + r.w / 2 - tw / 2 - 5, r.y + r.h / 2, 26); ctx.globalAlpha /= on ? 1 : 0.5;
    txt(label, r.x + r.w / 2 + 14, r.y + r.h / 2, 16, on ? '#3a2230' : '#ddd', 'rgba(0,0,0,0)'); return;
  }
  txt(label, r.x + r.w / 2, r.y + r.h / 2, 16, active ? '#fff' : on ? '#3a2230' : '#ddd', 'rgba(0,0,0,0)');
}
/** 각성 장면: 평소 모습이 떨리며 하얗게 빛나다가, 번쩍하고 커진 모습으로 바뀐다 */
const AWK_AT = 2.2;
function drawAwaken(p: Pal, k: number, cx: number, cy: number, now: number): void {
  const base = getWorld(`front-${p.cat.id}`) ?? getArt(p.cat.id, 'full'), ar = AR(p.cat), a = AWK[ar];
  if (!base) return;
  const after = k >= AWK_AT, foot = cy + 88;
  const put = (im: CanvasImageSource, iw: number, ih: number, h: number, dx = 0) => { const w = (h * iw) / ih; ctx.drawImage(im, cx - w / 2 + dx, foot - h, w, h); };
  if (!after) {
    const q = Math.max(0, Math.min(1, (k - 1.3) / (AWK_AT - 1.3))), h = 125 + 20 * q, w = (h * base.naturalWidth) / base.naturalHeight, dx = Math.sin(k * 55) * 5 * q;
    glowCat(base, a.col, cx - w / 2 + dx, foot - h, w, h, 2 + 6 * q);
    put(base, base.naturalWidth, base.naturalHeight, h, dx);
    const c = tintCat(base, '#fff'); ctx.globalAlpha = q * q; put(c, c.width, c.height, h, dx); ctx.globalAlpha = 1;
    return;
  }
  awkStep(p.cat.id, 0); awkStep(p.cat.id, 1); // 걷는 그림은 장면이 나오는 동안 미리 만든다
  const d = k - AWK_AT, img = awkCat(p.cat.id) ?? base, h = 178 * (1 + 0.22 * Math.max(0, 1 - d * 4)) * (1 + 0.015 * Math.sin(now * 4)), w = (h * img.naturalWidth) / img.naturalHeight;
  const art = evoArt(ar), au = getWorld(a.aura);
  if (art) { const s = 250 * Math.min(1, 0.4 + d * 3), r = s / Math.max(art.naturalWidth, art.naturalHeight); ctx.globalAlpha = 0.5; ctx.drawImage(art, cx - (art.naturalWidth * r) / 2, cy - 6 - (art.naturalHeight * r) / 2, art.naturalWidth * r, art.naturalHeight * r); ctx.globalAlpha = 1; }
  if (au) { const aw = 235 + 12 * Math.sin(now * 5), ah = (aw * au.naturalHeight) / au.naturalWidth; ctx.globalAlpha = 0.9; ctx.drawImage(au, cx - aw / 2, foot + 18 - ah, aw, ah); ctx.globalAlpha = 1; }
  glowCat(img, a.col, cx - w / 2, foot - h, w, h, 5 + 1.5 * Math.sin(now * 6));
  put(img, img.naturalWidth, img.naturalHeight, h);
  if (d < 0.35) { ctx.fillStyle = `rgba(255,255,255,${0.95 * (1 - d / 0.35)})`; ctx.fillRect(-VW, -VH, VW * 3, VH * 3); }
}
function drawChest(now: number): void {
  if (!chest) return;
  const k = chest.t;
  ctx.fillStyle = `rgba(15,8,25,${Math.min(0.75, k * 2)})`; ctx.fillRect(0, 0, VW, VH);
  // 낮은 화면에서는 장면 전체를 줄여 다 보이게 한다
  const fit = Math.min(1, VH / 640);
  ctx.save(); ctx.translate(VW / 2, VH / 2); ctx.scale(fit, fit); ctx.translate(-VW / 2, -VH / 2 - (1 - fit) * 60);
  drawChestIn(now); ctx.restore();
}
function drawChestIn(now: number): void {
  if (!chest) return;
  const k = chest.t, cx = VW / 2, cy = VH / 2 - 60;
  // 뒤에서 도는 빛
  const rays = surv('fx-levelup');
  if (rays) { ctx.save(); ctx.translate(cx, cy); ctx.rotate(now * 0.8); ctx.globalAlpha = 0.7; ctx.drawImage(rays, -150, -150, 300, 300); ctx.restore(); ctx.globalAlpha = 1; }
  const open = k > 1.3;
  if (open && chest.evo) { drawAwaken(chest.evo, k, cx, cy, now); }
  const ci = open && chest.evo ? null : surv(open ? 'chest-open' : 'chest');
  const shakeX = !open ? Math.sin(k * 40) * (k * 4) : 0;
  if (ci) ctx.drawImage(ci, cx - 80 + shakeX, cy - 40, 160, (160 * ci.naturalHeight) / ci.naturalWidth);
  if (!open) {
    // 룰렛: 아이콘이 빠르게 돌아간다
    const pool = ['❤️', '🗡️', '🧲', '✨', '👟', '⏱️', '🐾'];
    const idx = Math.floor(k * (18 - k * 9)) % pool.length;
    rr(cx - 46, cy - 150, 92, 92, 18); ctx.fillStyle = '#fff6ea'; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = '#ffd84d'; ctx.stroke();
    icoC(pool[idx], cx, cy - 104, 70);
    txt('두근두근…', cx, cy + 150, 20, '#ffd84d');
    return;
  }
  if (chest.evo && k < AWK_AT) return;
  txt(chest.evo ? `🌟 ${chest.evo.cat.name} 각성! 🌟` : chest.items.length >= 5 ? '🎉 대박! 5개!' : chest.items.length >= 3 ? '🎉 3개!' : '🎁 보물 상자!', cx, cy - 150, 28, '#ffd84d');
  const n = chest.items.length, rowH = 50, top = cy + 120;
  chest.items.forEach((it, i) => {
    const a = Math.max(0, Math.min(1, (k - (chest!.evo ? AWK_AT : 1.35) - i * 0.12) * 5));
    if (a <= 0) return;
    ctx.globalAlpha = a;
    const w = Math.min(360, VW - 40), x = cx - w / 2, y = top + i * rowH - (n > 3 ? 60 : 0);
    rr(x, y, w, rowH - 8, 12); ctx.fillStyle = '#fff6ea'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = it.color; ctx.stroke();
    const f = it.face ? getArt(it.face, 'face') : null;
    if (f && it.face) faceChip(it.face, f, x + 26, y + (rowH - 8) / 2, 17); else icoC(it.icon, x + 26, y + (rowH - 8) / 2, 32);
    txt(it.text, x + 54, y + (rowH - 8) / 2, 17, '#3a2230', 'rgba(0,0,0,0)', 'left');
    ctx.globalAlpha = 1;
  });
  const coin = surv('coin');
  const cyy = top + n * rowH - (n > 3 ? 60 : 0) + 14;
  if (coin) ctx.drawImage(coin, cx - 62, cyy - 14, 28, 28);
  txt(`+${chest.coins}`, cx - 26, cyy, 20, '#ffd84d', undefined, 'left');
  if (k > chestMin()) txt('화면을 누르면 계속해요', cx, cyy + 40, 15, '#ddd');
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

let last = 0, rafAt = 0, rafGap = 16.7, due = 0;
const speedMul = +(new URLSearchParams(location.search).get('speed') ?? 1) || 1;
/** 주소에 ?fps=1: 초당 그린 장수 · 한 장 그리는 시간 · 가장 길게 멈춘 시간 · 화면 주사율을 아래에 보여 준다 */
const SHOW_FPS = new URLSearchParams(location.search).has('fps');
let fpsAt = 0, fpsN = 0, fpsMs = 0, fpsMax = 0, fpsText = '';
function frame(now: number): void {
  requestAnimationFrame(frame);
  // 120Hz·90Hz 화면(갤럭시 등)에서는 초당 60장으로 고르게 맞춘다: 두 배로 그리느라 뜨거워지고 들쭉날쭉해지던 것을 막는다
  const gap = now - rafAt; rafAt = now;
  if (state === 'play') tickLite(gap, now);
  if (gap > 0 && gap < 100) rafGap += (gap - rafGap) * 0.05;
  if (rafGap < 14) { if (now < due - 1.5) return; due = Math.max(due + 1000 / 60, now - 1000 / 60); }
  const dt = Math.min(0.05, (now - last) / 1000 || 0);
  last = now;
  cgGameplay(state === 'play' || state === 'pick' || state === 'chest');
  if (state === 'revive' && !reviving && performance.now() - reviveAt > 10000) giveUp();
  if (state === 'lobby') return;
  flashT = Math.max(0, flashT - dt);
  if (state === 'play') { if (stopT > 0) stopT -= dt; else { const k = slowMo > 0 ? 0.3 : 1; slowMo = Math.max(0, slowMo - dt); for (let i = 0; i < speedMul; i++) { if (state === 'play') update(dt * k); } } }
  if (AUTO && state === 'pick' && performance.now() - cardsAt > 300) pickCard(Math.floor(Math.random() * cards.length));
  if (state === 'chest' && chest) { chest.t += dt; if (chest.evo && chest.t >= AWK_AT && chest.t - dt < AWK_AT) { sound.play('meow-hi'); sound.play(EVO_SND[AR(chest.evo.cat)]); } if (AUTO && chest.t > chestMin() + 0.1) closeChest(); }
  const d0 = performance.now();
  try { draw(now / 1000); } catch (err) { console.error(err); }
  if (SHOW_FPS) {
    fpsN++; fpsMs += performance.now() - d0; fpsMax = Math.max(fpsMax, dt * 1000);
    if (now - fpsAt > 1000) { fpsText = `${Math.round((fpsN * 1000) / (now - fpsAt))}fps · ${(fpsMs / fpsN).toFixed(1)}ms · ${Math.round(fpsMax)} · ${Math.round(1000 / rafGap)}Hz`; fpsAt = now; fpsN = fpsMs = fpsMax = 0; }
    txt(fpsText, VW / 2, VH - 14, 13, '#9dff8a');
  }
}
requestAnimationFrame(frame);
/** 시험용: 콘솔에서 지금 상태 보기 */
(window as unknown as { __sv: () => unknown }).__sv = () => ({ t: Math.round(t), hp: Math.round(hp), hpMax, level, kills, mobs: mobs.length, team: team.map((p) => `${p.evo ? '*' : ''}${p.cat.id}${p.lv}`).join(','), coins: meta.coins, run: runCoins, pas, state, dmg: dmgLog, q: quest?.kind ?? '', syn: synKeys, path: pathMode, tele: mobs.filter((m) => m.tele).length, mod: { ...mod } });

// ── 홈 화면 ──
const faceSrc = (id: string) => `art/cats/${id}-face.jpg?v=${ART_V}`;
const A = (p: string) => `art/world/${p}?v=${ART_V}`;
const PROLOGUE_FULL = [
  { img: 'story/1', text: '집사와 고양이들은 작은 집에서 평화롭게 살고 있었어요.' },
  { img: 'story/2', text: '그런데 어느 밤… 벽 구멍마다 반짝이는 눈들이 나타났어요.' },
  { img: 'story/3', text: '쥐 황제가 쥐·벌레 군단을 이끌고 집을 통째로 점령해 버렸어요!' },
  { img: 'story/4', text: '집사는 무서워서 울고 말았어요…' },
  { img: 'story/5', text: '“우리 집사를 울리다니… 냥냥 방위대, 출동이다냥!”' },
  { img: 'bg/map', text: '현관부터 다락방까지, 방을 하나씩 되찾아요. 마지막 다락방에는 쥐 황제가 있어요!' },
];
const ENDING = [
  { img: 'story/7', text: '마침내 쥐 황제를 물리쳤어요! 쥐 군단이 줄행랑쳐요.' },
  { img: 'story/6', text: '집사가 다시 웃었어요. 냥냥 방위대, 고마워! 🐾' },
  { img: 'story/key-v', text: '하지만 쥐들은 포기하지 않았어요… ♾️ 무한 모드가 열렸어요!' },
];
const BOSS_ART: Record<string, string> = { roachgen: 'roachgen', ratking: 'ratking', spiderqueen: 'spiderqueen', toadking: 'toadking', crowboss: 'crowboss', ratemperor: 'ratemperor' };
let stageSel = 0;
let page = 'home';
let lastRes: null | { newRel: string[]; newFuse: string[]; score: number; bestS: number; quit: boolean; over: number; feats: string[]; dealt: Dealt[]; r: 'win' | 'lose'; stars: number; crit: boolean[]; first: boolean; earned: number; nb: boolean; st: Stage; team: string; time: number; kills: number; level: number; gift: string; combo: number; diff: number; dscore: number; dbest: number; dnew: boolean; dbl?: boolean; left: number; bossPct: number } = null;
const anyClear = (id: string) => [0, 1, 2].some((d) => (meta.st[stKey(id, d)] ?? 0) > 0);
/** 첫 방(현관)을 아직 못 되찾은 새 이용자: 홈 메뉴를 줄여서 '출동'만 눈에 띄게 (판을 거듭하며 하나씩 열림) */
const novice = () => !AUTO && !anyClear('entrance');
const unlocked = (i: number) => i === 0 || anyClear(STAGES[i - 1].id);
const allStages = () => (anyClear('attic') ? [...STAGES, ENDLESS] : STAGES);
const starStr = (n: number) => '★'.repeat(n) + '☆'.repeat(3 - n);
const totalStars = () => STAGES.reduce((a, s) => a + [0, 1, 2].reduce((b, d) => b + (meta.st[stKey(s.id, d)] ?? 0), 0), 0);
const diffOpen = (st: Stage, d: number) => d < 2 || st.id === 'endless' || (meta.st[stKey(st.id, 1)] ?? 0) > 0;
function defaultStage(): number {
  const i = STAGES.findIndex((st, k) => unlocked(k) && !anyClear(st.id));
  return i < 0 ? allStages().length - 1 : i;
}

/** 가로판(…w.jpg)이 있는 이야기 그림 */
const STORY_WIDE = new Set(['story/3']);
function playStory(pages: { img: string; text: string }[], done: () => void): void {
  let i = 0;
  const el = document.createElement('div');
  el.className = 'story';
  const show = () => {
    // 가로 화면(PC)에서는 가로판 그림이 있으면 그걸, 없으면 같은 그림을 흐리게 깔아 양옆 빈 곳을 채운다
    const img = pages[i].img, land = innerWidth > innerHeight * 1.15, wide = land && STORY_WIDE.has(img);
    const src = A(`${img}${wide ? 'w' : ''}.jpg`);
    el.innerHTML = `${land && !wide ? `<div class="sbg" style="background-image:url(${src})"></div>` : ''}<img src="${src}"${wide ? ' class="wide"' : ''}><p>${pages[i].text}<small>${i < pages.length - 1 ? `${i + 1}/${pages.length} · 눌러서 계속 ▶` : '눌러서 시작 ▶'}</small></p><button class="skip">건너뛰기 ⏭</button>`;
  };
  el.onclick = (e) => {
    if ((e.target as HTMLElement).classList.contains('skip')) i = pages.length; else i++;
    if (i >= pages.length) { el.remove(); done(); return; }
    sound.play('card'); show();
  };
  show();
  lobby.appendChild(el);
}
function go(): void { void cgBetweenRuns(meta.runs ?? 0).then(goNow); }
function goNow(): void {
  const st = allStages()[stageSel];
  if (!st) return;
  sound.play('click');
  if (AUTO || anyClear(st.id) || st.id === 'endless' || meta.intro?.includes(st.id)) { start(leader); return; }
  meta.intro = [...(meta.intro ?? []), st.id]; saveMeta();
  playStory([{ img: st.img, text: `<b>${stageLabel(st)}</b><br>${st.intro}<br><span class="goal">🎯 ${st.len / 60}분 버티면 방의 주인 <b>${ENEMIES[st.boss].name}</b> 등장! 쓰러뜨리면 탈환</span>${ROOM_GIM[st.id] ? `<br><span class="goal">${gimLine(st)}: ${GIM[ROOM_GIM[st.id]].desc}</span>` : ''}` }], () => start(leader));
}
const gimLine = (st: Stage) => { const g = ROOM_GIM[st.id]; return g ? `${GIM[g].icon} ${GIM[g].name}` : st.id === 'endless' ? '🎲 모든 방의 장치가 번갈아 나와요' : ''; };
const roomLine = (st: Stage) => { const r = ROOM_RULE[st.id]; return r ? `${r.icon} ${r.text}` : ''; };
const stageLabel = (st: Stage) => (st.id === 'endless' ? '♾️ 무한 모드' : `${STAGES.indexOf(st) + 1}. ${st.name}`);

// ── 진행도: 미션·도감 ──
const pad = (n: number) => String(n).padStart(2, '0');
const dayKey = (off = 0) => { const d = new Date(); d.setDate(d.getDate() + off); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const weekKey = () => { const d = new Date(); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return `w${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
function prog(kind: 'day' | 'week'): Prog {
  const key = kind === 'day' ? dayKey() : weekKey();
  let p = meta[kind];
  if (!p || p.key !== key) { p = { key, s: {}, got: [] }; meta[kind] = p; }
  return p;
}
interface Mission { id: string; stat: string; goal: number; coin: number; text: string; icon: string; max?: boolean }
const DAILY: Mission[] = [
  { id: 'd-run', stat: 'runs', goal: 2, coin: 40, text: '2판 출동하기', icon: '🐾' },
  { id: 'd-kill', stat: 'kills', goal: 400, coin: 60, text: '쥐 400마리 잡기', icon: '🐭' },
  { id: 'd-chest', stat: 'chests', goal: 3, coin: 60, text: '보물 상자 3번 열기', icon: '🎁' },
  { id: 'd-combo', stat: 'combo', goal: 100, coin: 50, text: '한 판에 콤보 100 달성', icon: '🔥', max: true },
];
const WEEKLY: Mission[] = [
  { id: 'w-kill', stat: 'kills', goal: 6000, coin: 300, text: '쥐 6000마리 잡기', icon: '🐭' },
  { id: 'w-clear', stat: 'clears', goal: 5, coin: 300, text: '방 5번 되찾기', icon: '🏆' },
  { id: 'w-boss', stat: 'bosses', goal: 12, coin: 250, text: '보스 12마리 쓰러뜨리기', icon: '👑' },
  { id: 'w-item', stat: 'items', goal: 15, coin: 200, text: '속성 아이템 15개 줍기', icon: '🌶️' },
];
function addStats(s: Record<string, number>): void {
  for (const kind of ['day', 'week'] as const) {
    const p = prog(kind), list = kind === 'day' ? DAILY : WEEKLY;
    for (const [k, v] of Object.entries(s)) {
      const isMax = list.some((m) => m.stat === k && m.max);
      p.s[k] = isMax ? Math.max(p.s[k] ?? 0, v) : (p.s[k] ?? 0) + v;
    }
  }
}
const claimable = () => (['day', 'week'] as const).reduce((a, kind) => { const p = prog(kind); return a + (kind === 'day' ? DAILY : WEEKLY).filter((m) => (p.s[m.stat] ?? 0) >= m.goal && !p.got.includes(m.id)).length; }, 0);

// ── 업적: 오래 두고 채우는 목표. 단계마다 코인 ──
interface Feat { id: string; icon: string; name: string; text: (n: number) => string; val: () => number; goals: number[]; coin: number[] }
const life = (k: string) => meta.life?.[k] ?? 0;
const FEATS: Feat[] = [
  { id: 'rooms', icon: 'ui-home', name: '집 되찾기', text: (n) => `방 ${n}개 되찾기`, val: () => STAGES.filter((s) => anyClear(s.id)).length, goals: [1, 3, 6], coin: [50, 150, 400] },
  { id: 'hard', icon: 'ui-challenge', name: '매운맛', text: (n) => `어려움으로 방 ${n}개 되찾기`, val: () => STAGES.filter((s) => (meta.st[stKey(s.id, 2)] ?? 0) > 0).length, goals: [1, 3, 6], coin: [150, 300, 700] },
  { id: 'stars', icon: 'ui-feat', name: '별 수집가', text: (n) => `별 ${n}개 모으기`, val: () => totalStars(), goals: [6, 18, 36], coin: [80, 250, 600] },
  { id: 'clean', icon: 'ui-mvp', name: '스치지도 못했다냥', text: (n) => `보스를 한 대도 안 맞고 ${n}번 잡기`, val: () => life('clean'), goals: [1, 5, 20], coin: [100, 250, 600] },
  { id: 'combo', icon: 'ui-ff', name: '멈출 수 없어', text: (n) => `한 판에 콤보 ${n} 달성`, val: () => life('combo'), goals: [100, 300, 800], coin: [60, 150, 400] },
  { id: 'evo', icon: 'ui-smart', name: '진화 연구가', text: (n) => `서로 다른 진화 ${n}가지 발견`, val: () => Object.keys(meta.evo ?? {}).length, goals: [1, 5, 11], coin: [80, 300, 800] },
  { id: 'end', icon: 'ui-time', name: '끝까지 버틴다', text: (n) => `무한 모드에서 ${n}분 버티기`, val: () => Math.floor(life('endT') / 60), goals: [5, 10, 13], coin: [100, 300, 800] },
  { id: 'kill', icon: 'ui-stats', name: '쥐잡이 명인', text: (n) => `쥐 ${n.toLocaleString()}마리 잡기`, val: () => meta.dexTotal ?? 0, goals: [1000, 10000, 50000], coin: [50, 200, 800] },
  { id: 'cats', icon: 'tab-cats', name: '대가족', text: (n) => `고양이 ${n}마리 모으기`, val: () => CATS.filter((c) => owned(c.id)).length, goals: [12, 24, CATS.length], coin: [80, 250, 1000] },
  { id: 'dex', icon: 'ui-intel', name: '몬스터 박사', text: (n) => `몬스터 ${n}종 발견`, val: () => Object.keys(meta.dex ?? {}).length, goals: [10, 25, 40], coin: [50, 150, 400] },
  { id: 'chest', icon: 'chest', name: '보물 사냥꾼', text: (n) => `보물 상자 ${n}개 열기`, val: () => life('chests'), goals: [10, 60, 250], coin: [50, 200, 600] },
];
let feat0: string[] = [];
/** 지금까지 이룬 단계 목록 ('id|단계') */
function featKeys(): string[] { return FEATS.flatMap((f) => { const v = f.val(); return f.goals.flatMap((g, i) => (v >= g ? [`${f.id}|${i}`] : [])); }); }
const featGot = (f: Feat) => meta.ach?.[f.id] ?? 0;
const featReady = (f: Feat) => featGot(f) < f.goals.length && f.val() >= f.goals[featGot(f)];
const featClaim = () => FEATS.filter(featReady).length;
function featToast(ids: string[]): string {
  return ids.length ? `<p class="unlock">🏅 업적 달성! ${FEATS.filter((f) => ids.includes(f.id)).map((f) => `<b>${f.name}</b>`).join(' · ')}</p>` : '';
}
function featsHtml(): string {
  return `<div class="ptitle">🏅 업적 <small>${FEATS.reduce((a, f) => a + featGot(f), 0)} / ${FEATS.reduce((a, f) => a + f.goals.length, 0)}</small></div>
  <div class="msec">${FEATS.map((f) => {
    const got = featGot(f), all = got >= f.goals.length, i = Math.min(got, f.goals.length - 1), goal = f.goals[i], v = Math.min(goal, f.val()), ok = featReady(f);
    return `<div class="ms${all ? ' got' : ok ? ' done' : ''}"><div class="mi"><img src="${A(`icons/${f.icon}.webp`)}"></div><div class="mt"><b>${f.name} <small class="tier">${'★'.repeat(got)}${'☆'.repeat(f.goals.length - got)}</small></b><small class="fx">${f.text(goal)}</small><div class="bar"><i style="width:${(v / goal) * 100}%"></i><span>${v.toLocaleString()} / ${goal.toLocaleString()}</span></div></div><button data-feat="${f.id}" ${ok ? '' : 'disabled'}>${all ? '✔ 완료' : `<img src="${A('icons/coin.webp')}">${f.coin[i]}`}</button></div>`;
  }).join('')}</div>`;
}
/** 진화 도감: 어떤 스킬과 능력이 만나면 진화하는지. 아직 못 본 진화도 만드는 법은 알려 준다 */
function evoHtml(): string {
  const seen = meta.evo ?? {}, ks = Object.keys(EVO) as Arche[];
  return `${dexTabs('evo')}<div class="ptitle">✨ 진화 도감 <small>${ks.filter((k) => seen[k]).length} / ${ks.length}</small></div>
  <p class="evhow">스킬을 Lv.8까지 키우고 짝 능력을 가진 채 보물 상자를 열면 진화해요!</p>
  <div class="evs">${ks.map((k) => { const e = EVO[k], n = seen[k] ?? 0, cs = CATS.filter((c) => AR(c) === k); return `<div class="ev${n ? '' : ' unk'}"><img class="ea" src="${evoSrc(k)}"><div><b>${n ? e.name : '???'}</b>${n ? `<span>${e.desc}</span>` : `<span>${ARCHE_DESC[k]}</span>`}<small>${SYN_NAME[k]} 스킬 Lv.8 + ${icoH(PASSIVES[e.pas].icon)} ${PASSIVES[e.pas].name}</small><div class="ec">${cs.slice(0, 7).map((c) => `<img class="${owned(c.id) ? '' : 'no'}" src="${faceSrc(c.id)}" title="${c.name}">`).join('')}${cs.length > 7 ? `<i>+${cs.length - 7}</i>` : ''}</div></div></div>`; }).join('')}</div>`;
}
const dexTabs = (on: 'dex' | 'evo' | 'fuse' | 'relic') => `<div class="dtabs">${([['dex', '📖 몬스터'], ['evo', '✨ 진화'], ['fuse', '💫 합체기'], ['relic', '💎 보물']] as const).map(([k, n]) => `<button data-page="${k}" class="${on === k ? 'on' : ''}">${n}</button>`).join('')}</div>`;
/** 합체기 도감: 못 찾은 것은 한쪽 재료만 알려 준다 → 나머지 짝은 직접 찾는다 */
function fuseHtml(): string {
  const seen = meta.fuse ?? {}, ks = Object.keys(FUSES);
  const row = (k: Arche) => { const cs = CATS.filter((c) => AR(c) === k); return `<div class="ec">${cs.slice(0, 6).map((c) => `<img class="${owned(c.id) ? '' : 'no'}" src="${faceSrc(c.id)}" title="${c.name}">`).join('')}${cs.length > 6 ? `<i>+${cs.length - 6}</i>` : ''}</div>`; };
  return `${dexTabs('fuse')}<div class="ptitle">💫 합체기 도감 <small>${ks.filter((k) => seen[k]).length} / ${ks.length}</small></div>
  <p class="evhow">서로 다른 두 종류의 고양이를 둘 다 Lv.4까지 키우면 합체기가 저절로 터져요. 짝을 찾아봐요!</p>
  <div class="evs">${ks.map((k) => { const f = FUSES[k], n = !!seen[k]; return `<div class="ev${n ? '' : ' unk'}"><img class="ea" src="${A(`${f.img}.webp`)}"><div><b>${n ? f.name : '???'}</b><span>${n ? f.desc : '아직 못 찾은 합체기예요'}</span><small>${`${SYN_NAME[f.a]} 고양이 + ${n ? `${SYN_NAME[f.b]} 고양이` : '???'}`}</small>${row(f.a)}${n ? row(f.b) : ''}</div></div>`; }).join('')}</div>`;
}
function relicHtml(): string {
  const seen = meta.relic ?? {}, ks = Object.keys(RELICS);
  return `${dexTabs('relic')}<div class="ptitle">💎 보물 도감 <small>${ks.filter(relicReady).length} / ${ks.length}</small></div>
  <p class="evhow">판 중간에 나오는 보스를 잡으면 보물 셋 중 하나를 골라요. 그 판의 규칙이 바뀌고, 적도 조금 더 세져요!</p>
  <div class="evs">${ks.map((k) => { const r = RELICS[k], o = relicReady(k), n = r.need; return `<div class="ev${o ? '' : ' unk'}"><img class="ea" src="${A(`${r.img}.webp`)}"><div><b>${o ? '' : '🔒 '}${r.name}</b><span>${r.desc}</span><small>${o ? (seen[k] ? `${seen[k]}번 골랐어요` : '아직 안 골라 봤어요') : `${n!.text} (${Math.min(n!.val(), n!.goal).toLocaleString()}/${n!.goal.toLocaleString()})`}</small></div></div>`; }).join('')}</div>`;
}

// ── 고양이 해금 ──
const CAT_COST: Record<string, number> = { N: 0, R: 200, SR: 500, SSR: 1000 };
const owned = (id: string) => id === 'cheese' || CAT_BY_ID[id].rarity === 'N' || (meta.cats ?? []).includes(id);
function giftCat(): string {
  const locked = CATS.filter((c) => !owned(c.id)).sort((a, b) => CAT_COST[a.rarity] - CAT_COST[b.rarity]);
  if (!locked.length) return '';
  const tier = locked.filter((c) => c.rarity === locked[0].rarity);
  const c = tier[Math.floor(Math.random() * tier.length)];
  meta.cats = [...(meta.cats ?? []), c.id];
  return c.id;
}

// ── 화면 뼈대 (한 번만 만들고 부분만 바꾼다: 깜빡임 방지) ──
let shell: HTMLDivElement | null = null;
const $ = <T extends HTMLElement>(sel: string) => shell!.querySelector(sel) as T;
function buildShell(): void {
  lobby.className = 'home2';
  lobby.innerHTML = `<div class="bgimg"></div><div class="shade"></div>
  <div class="shell">
    <header class="top">
      <button class="me" data-page="cats"><img id="h-face"><div><b id="h-name"></b><span id="h-star"></span></div></button>
      <div class="money"><img src="${A('icons/coin.webp')}"><b id="h-coin"></b></div>
      <button class="ico lang" id="h-lang">${__ko ? 'EN' : String.fromCharCode(0xd55c)}</button>
      <button class="ico" id="h-snd"></button>
    </header>
    <main id="h-page"></main>
    <nav class="bnav">
      ${[['cats', 'icons/tab-cats.webp', '고양이'], ['shop', 'icons/tab-shop.webp', '강화'], ['home', 'icons/tab-battle.webp', '출동'], ['map', 'icons/tab-map.webp', '지도'], ['missions', 'icons/ui-daily.webp', '미션']]
        .map(([k, ic, l]) => `<button data-page="${k}" class="${k === 'home' ? 'mid' : ''}"><img src="${A(ic)}"><span>${l}</span><i class="dot" hidden></i></button>`).join('')}
    </nav>
  </div>
  <div id="h-over"></div>`;
  shell = lobby as HTMLDivElement;
  lobby.addEventListener('click', onClick);
  lobby.addEventListener('load', (e) => { const im = e.target as HTMLElement; if (im instanceof HTMLImageElement && im.matches('img.cat, img.full, img.dc')) centerArt(im); }, true);
}
const artOff = new Map<string, number>();
/** 그림마다 여백이 달라 보이는 중심이 치우친다: 불투명한 부분의 무게중심을 가운데로 */
function centerArt(im: HTMLImageElement): void {
  let k = artOff.get(im.src);
  if (k === undefined) {
    k = 0;
    try {
      const w = 64, h = Math.max(1, Math.round((64 * im.naturalHeight) / im.naturalWidth));
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const g = c.getContext('2d')!; g.drawImage(im, 0, 0, w, h);
      const d = g.getImageData(0, 0, w, h).data;
      let sx = 0, n = 0;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const a = d[(y * w + x) * 4 + 3]; if (a > 40) { sx += x * a; n += a; } }
      if (n) k = (w / 2 - sx / n) / w;
    } catch { /* 그림을 못 읽으면 그대로 */ }
    artOff.set(im.src, k);
  }
  im.style.translate = `${(k * im.clientWidth).toFixed(1)}px 0`;
}
/** 위쪽 좁은 칸에 들어가게 큰 수를 줄여 쓴다 (103,410 → 10.3만 / 103.4K) */
const short = (n: number): string => (n < 1e4 ? n.toLocaleString() : new Intl.NumberFormat(__ko ? 'ko' : 'en', { notation: 'compact', maximumFractionDigits: 1 }).format(n));
function updateTop(): void {
  const c = CAT_BY_ID[leader];
  ($<HTMLImageElement>('#h-face')).src = faceSrc(c.id);
  $('#h-name').textContent = c.name;
  $('#h-star').textContent = `⭐ ${totalStars()} · 🐭 ${short(meta.dexTotal ?? 0)}`;
  $('#h-coin').textContent = meta.coins < 1e5 ? meta.coins.toLocaleString() : short(meta.coins);
  const snd = sound as unknown as { sfxOn: boolean };
  $('#h-snd').textContent = snd.sfxOn ? '🔊' : '🔇';
  shell!.querySelectorAll<HTMLElement>('.bnav button').forEach((b) => { b.classList.toggle('on', b.dataset.page === page); b.hidden = novice() && (b.dataset.page === 'map' || b.dataset.page === 'missions'); });
  const n = claimable();
  const dot = shell!.querySelector<HTMLElement>('.bnav [data-page="missions"] .dot');
  if (dot) { dot.hidden = !n; dot.textContent = n ? String(n) : ''; }
  const st = allStages()[stageSel] ?? STAGES[0];
  ($<HTMLDivElement>('.bgimg')).style.backgroundImage = `url(${A(`bg/${st.bg}.jpg`)})`;
}
let lobbyAt = 0;
function showLobby(): void {
  lobbyAt = performance.now();
  state = 'lobby';
  canvas.hidden = true;
  lobby.hidden = false;
  sound.music('lobby');
  if (!shell) buildShell();
  setPage(page);
  renderOver();
}
function renderLobby(): void { showLobby(); }
function setPage(p: string): void {
  page = p;
  const el = $('#h-page');
  el.className = `pg pg-${p}`;
  el.innerHTML = p === 'home' ? homeHtml() : p === 'cats' ? catsHtml() : p === 'shop' ? shopHtml() : p === 'map' ? mapHtml() : p === 'missions' ? missionsHtml() : p === 'dex' ? dexHtml() : p === 'evo' ? evoHtml() : p === 'fuse' ? fuseHtml() : p === 'relic' ? relicHtml() : p === 'feats' ? featsHtml() : p === 'daily' ? dailyHtml() : '';
  el.scrollTop = 0;
  updateTop();
}
function renderOver(): void {
  $('#h-over').innerHTML = lastRes ? resultHtml() : '';
}

const goSub = (st: Stage, d: number) => `${stageLabel(st)} · ${DIFF[d].name}${threat(st) >= 0.05 ? ` · ${`🔥 적 +${Math.round(threat(st) * TH.hp * 100)}% · 코인 +${Math.round(threat(st) * TH.coin * 100)}%`}` : ''}`;
function homeHtml(): string {
  const list = allStages();
  stageSel = Math.max(0, Math.min(stageSel, list.length - 1));
  const st = list[stageSel], c = CAT_BY_ID[leader], end = st.id === 'endless';
  const d = diffSel;
  const stars = meta.st[stKey(st.id, d)] ?? 0;
  const best = JSON.parse(store.getItem('nyang-surv-best') ?? '{"t":0}') as { t: number; s?: number };
  const nv = novice();
  return `
  <div class="side l"${nv ? ' hidden' : ''}>
    <button data-page="missions"><img src="${A('icons/ui-daily.webp')}"><span>미션</span>${claimable() ? `<i class="dot">${claimable()}</i>` : ''}</button>
    <button data-page="dex"><img src="${A('icons/ui-intel.webp')}"><span>도감</span></button>
    <button data-page="daily"><img src="${A('icons/ui-challenge.webp')}"><span>도전</span>${meta.daily?.key === dayKey() ? '' : '<i class="dot">!</i>'}</button>
    <button data-page="feats"><img src="${A('icons/ui-feat.webp')}"><span>업적</span>${featClaim() ? `<i class="dot">${featClaim()}</i>` : ''}</button>
  </div>
  <div class="side r">
    <button data-act="story"><img src="${A('icons/ui-invite.webp')}"><span>이야기</span></button>
    <button data-act="help"><img src="${A('icons/ui-smart.webp')}"><span>도움말</span></button>
  </div>
  <div class="logo">냥냥 서바이버</div>
  <div class="chapter">
    <button class="arr" data-d="-1"${nv ? ' hidden' : ''}>‹</button>
    <div class="cbody" data-page="map">
      <div class="cnum">${end ? 'ENDLESS' : `CHAPTER ${stageSel + 1}`}</div>
      <div class="cname">${end ? '♾️ 무한 모드' : st.name}</div>
      <div class="cstars${end ? ' txt' : ''}">${end ? (best.s ? `최고 ${best.s.toLocaleString()}점` : best.t ? `최고 ${clock(best.t)}` : '10분 버티기') : starStr(stars).split('').map((s) => `<i class="${s === '★' ? 'on' : ''}">★</i>`).join('')}</div>
    </div>
    <button class="arr" data-d="1"${nv ? ' hidden' : ''}>›</button>
  </div>
  <div class="stage">
    <div class="boss"><img src="${A(`props/boss-${BOSS_ART[st.boss] ?? 'ratking'}.webp`)}"><div><small>${end ? '끝없는 쥐 군단' : '방의 주인'}</small><b>${end ? '10분 생존' : ENEMIES[st.boss].name}</b>${end ? '' : `<em>⏱ ${st.len / 60}분</em>`}</div></div>
    <div class="hero"><div class="plat"></div><img class="aura" src="${A('props/aura-gold.webp')}"><img class="cat" id="h-hero" src="${A(`front/${c.id}.webp`)}"></div>
    ${!end && !anyClear(st.id) && CATS.some((k) => !owned(k.id)) ? '<div class="gift-tip">🎁 처음 되찾으면 새 고양이 합류!</div>' : ''}
    <div class="ctag"><i style="background:${RARITY_COLOR[c.rarity]}">${c.rarity}</i><b>${c.name}</b> · ${c.skillName}</div>
  </div>
  <div class="diff"${nv ? ' hidden' : ''}>${DIFF.map((x, i) => { const open = diffOpen(st, i); return `<button data-diff="${i}" class="${i === d ? 'on' : ''}${open ? '' : ' lock'}" style="--c:${x.color}">${open ? '' : '🔒'}${x.name}<small>${x.sub}</small></button>`; }).join('')}</div>
  <button class="start" id="b-go"><span>출동!</span><small>${goSub(st, d)}</small></button>`;
}
function catsHtml(): string {
  for (const k of CATS) { const im = new Image(); im.src = A(`front/${k.id}.webp`); }
  return `<div class="ptitle">🐱 고양이 <small>${CATS.filter((c) => owned(c.id)).length}/${CATS.length}마리</small></div>
  <div class="cdetail" id="c-detail">${catDetail(leader)}</div>
  <div class="cgrid">${CATS.map((k) => { const o = owned(k.id); return `<button class="cc${k.id === leader ? ' ld' : ''}${o ? '' : ' locked'}" data-cat="${k.id}" style="--r:${RARITY_COLOR[k.rarity]}"><img src="${faceSrc(k.id)}"><i>${k.rarity}</i><span>${k.name}</span>${o ? '' : `<em>🔒 ${CAT_COST[k.rarity]}</em>`}</button>`; }).join('')}</div>`;
}
let catView = '';
/** 고양이 설명 칸: 한 번에 하나씩만 보여서 아래 고양이 목록 자리를 넓게 둔다 */
let catTab: 'skill' | 'grow' | 'lead' = 'skill';
const SURV_INTRO: Record<string, string> = {
  godeungeo: '스크래처 방패가 내 주위를 돌며 적을 밀쳐낸다. 함께 있으면 받는 피해 12% 감소.',
  samsaek: '그루밍으로 틈틈이 체력을 채우고, 털뭉치를 퉤 뱉어 공격한다.',
  scottish: '식빵 자세에서 엉덩방아 쿵! 주변 적들을 기절시킨다.',
  ragdoll: '폭신한 쿠션이 내 주위를 돌며 적을 때리고, 부딪힐 때마다 체력을 조금 채운다.',
  lykoi: '보름달 하악질! 주변 적들이 겁먹고 1.5초간 뒤로 도망친다.',
  britgold: '내 발밑에 뜨끈한 전기장판을 깐다. 위를 지나가는 적은 계속 데어요.',
  himalayan: '풍성한 꼬리로 주변을 휩쓴다. 가까운 적일수록 더 아프게.',
  selkirk: '틈틈이 음표를 날리다가, 세 번째마다 양 세기 자장가로 화면의 적을 2초 재운다. 자는 적을 처음 때리면 피해 +50%.',
  persian: '음표를 날려 적을 꿰뚫는다. 함께 있으면 모든 고양이 공격력 +8%.',
  singapura: '사료알을 던지고, 밥그릇을 두드려 다른 고양이의 다음 공격을 30% 앞당긴다.',
  lioncut: '갈기를 휘둘러 공격한다. 적을 쓰러뜨릴수록 갈기가 자라 공격력이 오른다. (최대 +90%)',
};
function catPane(c: CatDef): string {
  const ar = AR(c), y = STYLES[STYLE_OF[ar]];
  if (catTab === 'grow') return `<div class="tree"><span>🌳 Lv.3</span> 🅰️ ${BR[ar].a[0]} / 🅱️ ${BR[ar].b[0]}<br><span>🌳 Lv.5</span> 🔥 ☠️ ❄️ ⚡ 속성<br><span>✨ Lv.8</span> ${EVO[ar].name} 진화 (${PASSIVES[EVO[ar].pas].name})</div>`;
  if (catTab === 'lead') return `<div class="tree"><span>⭐ 대장이 되면: ${y.name}</span><br>⚡ ${y.dash}: ${y.dashD}<br>🐾 ${y.ult}: ${y.ultD}</div>`;
  return `<div class="sk">${c.weapon.icon} <b>${c.skillName}</b> · ${skillDesc(c)}</div><p>${SURV_INTRO[c.id] ?? c.weapon.intro}</p>`;
}
function catDetail(id: string): string {
  catView = id;
  const c = CAT_BY_ID[id], o = owned(id), cost = CAT_COST[c.rarity];
  return `<div class="look" onclick="this.classList.toggle('awk')"><img class="full a0" src="${A(`front/${c.id}.webp`)}"><img class="full a1" src="${A(`surv/awk-${c.id}.webp`)}"><button type="button"><span class="a0">✨ 각성 모습</span><span class="a1">🐱 평소 모습</span></button></div>
  <div class="info">
    <div class="nm"><i style="background:${RARITY_COLOR[c.rarity]}">${c.rarity}</i><b>${c.name}</b><small>${c.breed ?? ''}</small></div>
    <div class="ctabs">${([['skill', '스킬'], ['grow', '성장'], ['lead', '대장']] as const).map(([k, n]) => `<button data-ctab="${k}" class="${k === catTab ? 'on' : ''}">${n}</button>`).join('')}</div>
    <div class="cpane">${catPane(c)}</div>
  </div>
  <div class="foot">
    ${o ? `<div class="train"><span><b>훈련 ${trainLv(id)}/${TRAIN.max}</b><br>공격력 +${Math.round(trainLv(id) * TRAIN.per * 100)}%</span>${trainLv(id) >= TRAIN.max ? '<em>최대</em>' : `<button class="${meta.coins < trainCost(id) ? 'poor' : ''}" data-act="train"><img src="${A('icons/coin.webp')}">${trainCost(id)}</button>`}</div>` : ''}
    ${id === leader ? '<button class="act done" disabled>⭐ 지금 대장</button>' : o ? '<button class="act" data-act="lead">대장으로 정하기</button>' : `<button class="act buy${meta.coins < cost ? ' poor' : ''}" data-act="buy">🔓 ${cost} 코인으로 해금</button>`}
  </div>`;
}
function shopHtml(): string {
  return `<div class="ptitle">⬆️ 영구 강화 <small>판이 끝나면 받는 코인으로 강해져요 · 강해질수록 앞쪽 방 적도 세지고 코인을 더 줘요</small></div>
  <div class="shop2">${Object.entries(META_UP).map(([k, u]) => { const lv = mu(k), cost = u.cost * (lv + 1), full = lv >= u.max; return `<div class="uc${full ? ' full' : ''}"><div class="ui">${icoH(u.icon)}</div><div class="ut"><b>${u.name}</b><span>${u.desc}</span><div class="pips">${Array.from({ length: u.max }, (_, i) => `<i class="${i < lv ? 'on' : ''}"></i>`).join('')}</div></div><button data-up="${k}" class="${full ? 'full' : meta.coins < cost ? 'poor' : ''}" ${full ? 'disabled' : ''}>${full ? '최대' : `<img src="${A('icons/coin.webp')}">${cost}`}</button></div>`; }).join('')}</div>
  <div class="ptitle sub">🍪 출동 간식 <small>사 두면 다음 판에 저절로 먹어요</small></div>
  <div class="shop2">${Object.entries(SNACKS).map(([k, u]) => { const on = !!meta.snack?.[k]; return `<div class="uc"><div class="ui">${icoH(u.icon)}</div><div class="ut"><b>${u.name}</b><span>${u.desc}</span></div><button data-snack="${k}" class="${on ? 'full' : meta.coins < u.cost ? 'poor' : ''}" ${on ? 'disabled' : ''}>${on ? '준비됨' : `<img src="${A('icons/coin.webp')}">${u.cost}`}</button></div>`; }).join('')}</div>
  <button class="tipcat" data-page="cats">💪 고양이 메뉴에서 고양이마다 훈련도 시킬 수 있어요 ›</button>`;
}
function mapHtml(): string {
  return `<div class="ptitle">🗺️ 모험 지도 <small>방을 하나씩 되찾아요</small></div>
  <div class="mapwrap"><img src="${A('bg/map.jpg')}"></div>
  ${allStages().map((st, i) => { const lock = st.id !== 'endless' && !unlocked(i); return `<button class="room${lock ? ' lock' : ''}${i === stageSel ? ' on' : ''}" data-st="${i}">
    <img class="rb" src="${A(`bg/${st.bg}.jpg`)}"><img class="rboss" src="${A(`props/boss-${BOSS_ART[st.boss] ?? 'ratking'}.webp`)}">
    <div><b>${lock ? '🔒 ' : ''}${stageLabel(st)}</b><span>${lock ? '앞 방을 되찾으면 열려요' : st.id === 'endless' ? '10분 버티기' : DIFF.map((x, d) => `<em style="color:${x.color}">${x.name} ${starStr(meta.st[stKey(st.id, d)] ?? 0)}</em>`).join(' ')}</span>${gimLine(st) ? `<span class="gl">${gimLine(st)}</span>` : ''}${lock || !roomLine(st) ? '' : `<span class="gl">${roomLine(st)}</span>`}<small>${st.intro}</small></div></button>`; }).join('')}
  ${anyClear('attic') ? '' : '<p class="hint">♾️ 다락방까지 되찾으면 무한 모드가 열려요</p>'}`;
}
function missionsHtml(): string {
  const now = new Date(), mid = new Date(now); mid.setHours(24, 0, 0, 0);
  const left = Math.max(0, mid.getTime() - now.getTime()), hh = Math.floor(left / 3600000), mm = Math.floor((left % 3600000) / 60000);
  const sec = (kind: 'day' | 'week', list: Mission[]) => { const p = prog(kind); return list.map((m) => { const v = Math.min(m.goal, p.s[m.stat] ?? 0), done = v >= m.goal, got = p.got.includes(m.id); return `<div class="ms${got ? ' got' : done ? ' done' : ''}"><div class="mi">${m.icon}</div><div class="mt"><b>${m.text}</b><div class="bar"><i style="width:${(v / m.goal) * 100}%"></i><span>${v.toLocaleString()} / ${m.goal.toLocaleString()}</span></div></div><button data-claim="${kind}|${m.id}" ${done && !got ? '' : 'disabled'}>${got ? '✔ 받음' : `<img src="${A('icons/coin.webp')}">${m.coin}`}</button></div>`; }).join(''); };
  return `<div class="ptitle">📋 미션</div>
  <div class="msec"><div class="mh"><img src="${A('icons/ui-daily.webp')}"><b>오늘의 미션</b><small>초기화까지 ${hh}시간 ${mm}분</small></div>${sec('day', DAILY)}</div>
  <div class="msec"><div class="mh"><img src="${A('icons/ui-weekly.webp')}"><b>이번 주 미션</b><small>매주 월요일 초기화</small></div>${sec('week', WEEKLY)}</div>
  <button class="room" data-page="feats"><img class="rb ct" src="${A('icons/ui-feat.webp')}"><div><b>🏅 업적</b><span>${featClaim() ? `받을 보상 ${featClaim()}개!` : '오래 두고 채우는 목표예요'}</span></div></button>
  <button class="room" data-page="dex"><img class="rb" src="${A('icons/ui-intel.webp')}"><div><b>📖 몬스터 도감</b><span>${Object.keys(meta.dex ?? {}).length} / ${DEX.length}종 발견</span></div></button>`;
}
const DEX = (Object.values(ENEMIES) as EnemyDef[]).filter((d) => d.id !== 'thief');
function dexHtml(): string {
  const dex = meta.dex ?? {};
  return `${dexTabs('dex')}<div class="ptitle">📖 몬스터 도감 <small>${Object.keys(dex).length} / ${DEX.length}종</small></div>
  <div class="dex">${DEX.map((d) => { const n = dex[d.id] ?? 0; return `<div class="dx${n ? '' : ' unk'}${d.boss ? ' dxboss' : ''}"><img src="${A(`enemies/${d.id}.webp`)}" onerror="this.style.visibility='hidden'"><b>${n ? d.name : '???'}</b><span>${n ? `${n.toLocaleString()}마리` : '미발견'}</span></div>`; }).join('')}</div>`;
}
/** 지금 코인으로 살 수 있는 강화 하나 (진 직후 '강화하고 다시 도전' 버튼용): 버티기에 바로 도움 되는 순서로 */
function cheapUp(): string | null {
  for (const k of ['hp', 'power', 'speed', 'xp', 'magnet', 'luck']) {
    const u = META_UP[k], lv = mu(k), cost = u.cost * (lv + 1);
    if (lv < u.max && cost <= meta.coins) return k;
  }
  return null;
}
/** 이번 판에 새로 연 것 + 가장 가까운 다음 해금 */
function foundHtml(r: NonNullable<typeof lastRes>): string {
  const im = (p: string) => `<img src="${A(`${p}.webp`)}">`;
  const chip = (img: string, tag: string, name: string) => `<div>${im(img)}<span><small>${tag}</small><b>${name}</b></span></div>`;
  const l = [...r.newFuse.map((k) => chip(FUSES[k].img, '💫 새 합체기 발견!', FUSES[k].name)), ...r.newRel.map((k) => chip(RELICS[k].img, '💎 새 보물 해금!', RELICS[k].name))];
  let h = l.length ? `<div class="found">${l.join('')}</div>` : '';
  const n = nextRelic();
  if (n) { const x = RELICS[n.id]; h += `<div class="nextr">${im(x.img)}<div><b>${`🔓 다음 보물: ${x.name}`}</b><span>${x.need!.text}</span><div class="bar"><i style="width:${Math.min(100, (n.v / n.goal) * 100)}%"></i><em>${n.v.toLocaleString()} / ${n.goal.toLocaleString()}</em></div></div></div>`; }
  return h;
}
function resultHtml(): string {
  const r = lastRes!;
  if (r.st.id === 'daily') return dailyResultHtml(r);
  const win = r.r === 'win', endless = r.st.id === 'endless';
  const title = r.quit && !win ? '🏳️ 판을 끝냈어요' : win ? (endless ? '🏆 10분 생존 성공!' : `🏆 ${r.st.name} 탈환!`) : '😿 쓰러졌어요…';
  const labels = ['방의 주인 물리치기', '체력 절반 이상 남기기', `쥐 ${goalKills(r.st)}마리 잡기`];
  const nextSt = allStages()[stageSel];
  const next = win && !endless && nextSt && nextSt !== r.st;
  const g = r.gift ? CAT_BY_ID[r.gift] : null;
  return `<div class="modal"><div class="card">
    <h2>${title}</h2>
    <div class="rdiff" style="color:${DIFF[r.diff].color}">${DIFF[r.diff].name}</div>
    ${endless ? `<div class="dsc"><small>점수</small><b>${r.score.toLocaleString()}</b><em>${r.nb ? '🎉 최고 기록!' : `최고 기록 ${r.bestS.toLocaleString()}`}${r.over ? ` · 🔥 연장전 +${clock(r.over)}` : ''}</em></div>` : `<div class="stars">${[0, 1, 2].map((i) => `<span class="${win && r.crit[i] ? 'on' : ''}">★</span>`).join('')}</div>
    <ul class="crit">${labels.map((l, i) => `<li class="${r.crit[i] ? 'ok' : ''}">${r.crit[i] ? '✅' : '⬜'} ${l}</li>`).join('')}</ul>`}
    <p>${clock(r.time)} · 잡은 쥐 ${r.kills} · 레벨 ${r.level} · 최고 콤보 ${r.combo}</p>
    <p class="earn">🪙 생선 코인 +${r.earned}${r.first ? ' <small>(첫 탈환 보너스!)</small>' : ''}${r.dbl ? ' <small>(2배!)</small>' : ''}</p>
    ${onPortal && r.earned > 0 && !r.dbl ? `<button class="adx" data-act="dbl">📺 광고 보고 코인 2배 <b>+${r.earned}</b></button>` : ''}
    ${win && r.first && r.st.id === 'entrance' ? '<p class="unlock">🔓 미션 · 도감 · 오늘의 도전 · 지도 · 난이도가 열렸어요!</p>' : ''}
    ${g ? `<div class="gift"><img src="${faceSrc(g.id)}"><div><b>🎉 새 친구 합류!</b><span>${g.name} (${g.rarity}) · ${g.skillName}</span></div></div>` : ''}
    ${!win && !endless ? `<p class="near">${r.bossPct ? `👑 방의 주인 체력 ${r.bossPct}%만 남았어요!` : `⏱ 방의 주인까지 ${clock(r.left)} 남았어요!`}</p>` : ''}
    ${!win && !endless && !anyClear(r.st.id) ? `<p class="goal">${`🎯 ${r.st.name}을 되찾으면 새 고양이 합류 + 코인 보너스!`}</p>` : ''}
    ${win && next ? `<p class="goal">${`🎯 다음 방: ${nextSt.name} · 방의 주인 ${ENEMIES[nextSt.boss].name}`}${!anyClear(nextSt.id) ? ' · 되찾으면 새 고양이!' : ''}</p>` : ''}
    ${foundHtml(r)}
    ${dealtHtml(r.dealt)}
    ${featToast(r.feats)}
    ${!win && cheapUp() ? (() => { const k = cheapUp()!, u = META_UP[k]; return `<button class="upgo" data-act="upgo" data-k="${k}">${`${icoH(u.icon)} ${u.name} 강화 (${u.desc}) 하고 바로 다시 도전`} <em>🪙${u.cost * (mu(k) + 1)}</em></button>`; })() : ''}
    <div class="row">${next ? `<button class="big" data-act="next">다음 방으로 ▶</button>` : `<button class="big" data-act="again">🔁 다시 도전</button>`}<button class="sub" data-act="ok">홈으로</button></div>
  </div></div>`;
}
/** 내일 다시 올 까닭: 내일의 규칙과 빌려 쓸 대장을 미리 보여 준다 */
function tomorrowHtml(): string {
  const n = dailyInfo(1);
  return `<div class="nextr"><img src="${faceSrc(n.cat.id)}"><div><b>${`📅 내일의 대장: ${n.cat.name}`}</b><span>${n.rule.name} · ${n.rule.desc}</span></div></div>`;
}
function dailyHtml(): string {
  const di = dailyInfo(), c = di.cat, dd = meta.daily?.key === dayKey() ? meta.daily : null;
  return `<div class="ptitle">📅 오늘의 도전 <small>매일 자정에 바뀌어요</small></div>
  <div class="dly">
    <div class="drule"><small>오늘의 규칙</small><b>${di.rule.name}</b><span>${di.rule.desc}</span></div>
    <div class="dcard"><img class="dc" src="${A(`front/${c.id}.webp`)}"><div><small>오늘의 대장 ${owned(c.id) ? '' : '· 오늘만 빌려 써요!'}</small><b>${c.name} <i style="background:${RARITY_COLOR[c.rarity]}">${c.rarity}</i></b><span>${c.weapon.icon} ${c.skillName} · ${skillDesc(c)}</span></div></div>
    <div class="dcard"><img class="dr" src="${A(`bg/${di.room.bg}.jpg`)}"><div><small>장소</small><b>${di.room.name}</b><span>5분 버틴 뒤 ${ENEMIES[di.room.boss].name} 쓰러뜨리기 · 어려움급</span></div></div>
    <div class="dscore"><div><small>오늘 내 최고 점수</small><b>${dd ? dd.best.toLocaleString() : '-'}</b></div><div><small>점수 계산</small><span>쥐 1마리 1점 · 1초 2점<br>성공하면 +500점</span></div></div>
    <p class="hint">${dd ? `오늘 ${dd.n}번 도전했어요. 기록을 깨 봐요!` : '🎁 오늘 처음 도전하면 코인 +100'}</p>
    <button class="start" data-act="daily"><span>도전!</span><small>${di.rule.name}</small></button>
    ${tomorrowHtml()}
  </div>`;
}
function dailyResultHtml(r: NonNullable<typeof lastRes>): string {
  const win = r.r === 'win';
  return `<div class="modal"><div class="card">
    <h2>${win ? '🏆 오늘의 도전 성공!' : '📅 오늘의 도전 끝!'}</h2>
    <div class="dsc"><small>점수</small><b>${r.dscore.toLocaleString()}</b>${r.dnew ? '<em>🎉 오늘 최고 기록!</em>' : `<em>오늘 최고 ${r.dbest.toLocaleString()}</em>`}</div>
    <p>${clock(r.time)} · 잡은 쥐 ${r.kills} · 레벨 ${r.level} · 최고 콤보 ${r.combo}</p>
    <p class="earn">🪙 생선 코인 +${r.earned}</p>
    ${foundHtml(r)}
    ${dealtHtml(r.dealt)}
    ${featToast(r.feats)}
    ${tomorrowHtml()}
    <div class="row"><button class="big" data-act="daily">🔁 다시 도전</button><button class="sub" data-act="ok">홈으로</button></div>
  </div></div>`;
}
/** 도움말: 네 묶음으로 나눠 한 번에 한 묶음만. [그림, 이름, 한 줄 설명, PC 조작] */
type HelpRow = [string, string, string, string?];
const HELP_TABS: [string, HelpRow[]][] = [
  ['조작', [
    ['surv/print', '이동', '화면을 끌면 그쪽으로 움직여요', 'WASD · 방향키'],
    ['fx/claw', '공격', '저절로 나가요. 피하는 데만 집중!'],
    ['fx/pounce', '대시', '오른쪽 아래 버튼. 잠깐 무적이에요', 'Space'],
    ['fx/bigpaw', '필살기', '게이지가 가득 차면 버튼을 눌러요', 'Q'],
  ]],
  ['키우기', [
    ['surv/gem3', '레벨업', '생선 보석을 모으면 카드 셋 중 하나를 골라요'],
    ['surv/ic-power', '스킬 트리', 'Lv.3에 갈래, Lv.5에 속성을 골라요'],
    ['surv/chest-open', '진화', 'Lv.8 고양이와 짝 능력이 있으면 상자에서 진화해요'],
    ['surv/evo-orbit', '합체기', '맞는 두 고양이를 Lv.4까지 키우면 저절로 터져요'],
    ['fx/fusebomb', '보물', '중간 보스를 잡으면 그 판의 규칙을 바꿔요'],
    ['surv/ic-friend', '시너지', '같은 종류나 같은 속성을 모으면 더 강해져요'],
  ]],
  ['싸우기', [
    ['surv/fx2-print', '붉은 발자국', '곧 돌진해 온다는 뜻! 대시로 피해요'],
    ['surv/fx2-hit', '콤보', '쉬지 않고 잡으면 50콤보마다 보너스를 줘요'],
    ['surv/fx4-fire', '속성 아이템', '주우면 20초 동안 모든 공격에 속성이 붙어요'],
    ['surv/ter-box', '지형', '상자는 적을 막고, 웅덩이에서는 느려져요'],
    ['surv/gim-tornado', '방 장치', '방마다 달라요. 쥐도 당하니 잘 이용해요'],
  ]],
  ['목표', [
    ['surv/crown', '방의 주인', '시간을 버티면 나타나요. 쓰러뜨리면 방을 되찾아요'],
    ['icons/ui-challenge', '돌발 미션', '성공하면 보물 상자를 줘요'],
    ['icons/ui-daily', '오늘의 도전', '매일 바뀌는 규칙으로 최고 점수에 도전해요'],
  ]],
];
let helpTab = 0;
function helpHtml(): string {
  return `<div class="modal" data-close="1"><div class="card hp">
    <div class="hh"><h2>🐾 이렇게 놀아요</h2><button class="hx" data-act="ok" aria-label="닫기">✕</button></div>
    <div class="ht">${HELP_TABS.map(([n], i) => `<button data-help="${i}" class="${i === helpTab ? 'on' : ''}">${n}</button>`).join('')}</div>
    <div class="hb">${HELP_TABS[helpTab][1].map(([im, n, d, k]) => `<div class="hr"><i><img src="${A(`${im}.webp`)}"></i><div><b>${n}${k ? `<kbd>${k}</kbd>` : ''}</b><span>${d}</span></div></div>`).join('')}</div>
    <button class="hok" data-act="ok">알겠어요!</button></div></div>`;
}

function onClick(e: MouseEvent): void {
  // 도움말은 창 바깥을 눌러도 닫힌다
  if ((e.target as HTMLElement).dataset?.close) { renderOver(); return; }
  const t = (e.target as HTMLElement).closest<HTMLElement>('button, [data-page]');
  if (!t || (t as HTMLButtonElement).disabled) return;
  const d = t.dataset;
  if (t.id === 'b-go') { go(); return; }
  if (t.id === 'h-lang') {
    // 언어 바꾸기: 저장하고 새로 고친다 (본 게임과 같은 저장 칸)
    const l = __ko ? 'en' : 'ko';
    try { store.setItem('catwar.lang', l); } catch { /* noop */ }
    const u = new URL(location.href); u.searchParams.delete('lang'); if (onPortal) u.searchParams.set('lang', l); location.replace(u.toString());
    return;
  }
  if (t.id === 'h-snd') {
    const snd = sound as unknown as { sfxOn: boolean };
    const on = !snd.sfxOn; sound.setSfx(on); sound.setMusic(on); if (on) sound.music('lobby');
    updateTop(); return;
  }
  if (d.page) { sound.play('click'); setPage(d.page); return; }
  if (d.d) {
    const n = allStages().length;
    let k = stageSel;
    for (let i = 0; i < n; i++) { k = (k + +d.d + n) % n; if (allStages()[k].id === 'endless' || unlocked(k)) break; }
    stageSel = k;
    if (!diffOpen(allStages()[k], diffSel)) diffSel = 1;
    sound.play('card'); setPage('home'); return;
  }
  if (d.diff) {
    const i = +d.diff, st = allStages()[stageSel];
    if (!diffOpen(st, i)) { sound.play('click'); t.classList.add('shake'); setTimeout(() => t.classList.remove('shake'), 400); return; }
    diffSel = i; meta.diff = i; saveMeta(); sound.play('click');
    shell!.querySelectorAll('.diff button').forEach((b) => b.classList.toggle('on', b === t));
    $('#b-go small').textContent = goSub(st, i);
    shell!.querySelector('.cstars')!.innerHTML = st.id === 'endless' ? shell!.querySelector('.cstars')!.innerHTML : starStr(meta.st[stKey(st.id, i)] ?? 0).split('').map((s) => `<i class="${s === '★' ? 'on' : ''}">★</i>`).join('');
    return;
  }
  if (d.st) {
    const i = +d.st;
    if (allStages()[i].id !== 'endless' && !unlocked(i)) { sound.play('click'); return; }
    stageSel = i; if (!diffOpen(allStages()[i], diffSel)) diffSel = 1;
    sound.play('card'); setPage('home'); return;
  }
  if (d.cat) {
    // 깜빡임 없이: 상세 칸과 표시만 바꾼다
    sound.play('click');
    $('#c-detail').innerHTML = catDetail(d.cat);
    shell!.querySelectorAll('.cgrid .cc').forEach((b) => b.classList.toggle('sel', b === t));
    return;
  }
  if (d.up) {
    const k = d.up, u = META_UP[k], lv = mu(k), cost = u.cost * (lv + 1);
    if (lv >= u.max || meta.coins < cost) { sound.play('click'); return; }
    meta.coins -= cost; meta.up[k] = lv + 1; saveMeta(); sound.play('levelup');
    const sc = $('#h-page').scrollTop; setPage('shop'); $('#h-page').scrollTop = sc; return;
  }
  if (d.claim) {
    const [kind, id] = d.claim.split('|') as ['day' | 'week', string];
    const m = (kind === 'day' ? DAILY : WEEKLY).find((x) => x.id === id)!, p = prog(kind);
    if (p.got.includes(id) || (p.s[m.stat] ?? 0) < m.goal) return;
    p.got.push(id); meta.coins += m.coin; saveMeta(); sound.play('gacha');
    const sc = $('#h-page').scrollTop; setPage('missions'); $('#h-page').scrollTop = sc; return;
  }
  if (d.feat) {
    const f = FEATS.find((x) => x.id === d.feat); if (!f || !featReady(f)) return;
    const i = featGot(f); meta.coins += f.coin[i]; meta.ach = { ...meta.ach, [f.id]: i + 1 }; saveMeta(); sound.play('gacha');
    const sc = $('#h-page').scrollTop; setPage('feats'); $('#h-page').scrollTop = sc; return;
  }
  if (d.help) { helpTab = +d.help; sound.play('click'); $('#h-over').innerHTML = helpHtml(); $('#h-over .modal').style.animation = 'none'; return; }
  if (d.ctab) { catTab = d.ctab as typeof catTab; sound.play('click'); $('#c-detail').innerHTML = catDetail(catView); return; }
  const act = d.act;
  if (act === 'lead') { leader = catView; meta.lead = leader; saveMeta(); sound.play('meow'); $('#c-detail').innerHTML = catDetail(catView); shell!.querySelectorAll<HTMLElement>('.cgrid .cc').forEach((b) => b.classList.toggle('ld', b.dataset.cat === leader)); updateTop(); return; }
  if (act === 'buy') {
    const c = CAT_BY_ID[catView], cost = CAT_COST[c.rarity];
    if (owned(c.id) || meta.coins < cost) { sound.play('click'); return; }
    meta.coins -= cost; meta.cats = [...(meta.cats ?? []), c.id]; leader = c.id; meta.lead = leader; saveMeta(); sound.play('gacha');
    $('#c-detail').innerHTML = catDetail(c.id);
    const b = shell!.querySelector<HTMLElement>(`.cc[data-cat="${c.id}"]`); if (b) { b.classList.remove('locked'); b.querySelector('em')?.remove(); }
    shell!.querySelectorAll<HTMLElement>('.cgrid .cc').forEach((x) => x.classList.toggle('ld', x.dataset.cat === leader));
    updateTop(); return;
  }
  if (act === 'train') {
    const cost = trainCost(catView);
    if (!owned(catView) || trainLv(catView) >= TRAIN.max || meta.coins < cost) { sound.play('click'); return; }
    meta.coins -= cost; meta.train = { ...meta.train, [catView]: trainLv(catView) + 1 }; saveMeta(); sound.play('levelup');
    $('#c-detail').innerHTML = catDetail(catView); updateTop(); return;
  }
  if (d.snack) {
    const u = SNACKS[d.snack];
    if (!u || meta.snack?.[d.snack] || meta.coins < u.cost) { sound.play('click'); return; }
    meta.coins -= u.cost; meta.snack = { ...meta.snack, [d.snack]: true }; saveMeta(); sound.play('gacha');
    const sc = $('#h-page').scrollTop; setPage('shop'); $('#h-page').scrollTop = sc; return;
  }
  if (act === 'daily') { lastRes = null; renderOver(); sound.play('click'); const di = dailyInfo(); start(di.cat.id, di.stage); return; }
  if (act === 'story') { playStory(anyClear('attic') ? [...PROLOGUE_FULL, ...ENDING] : PROLOGUE_FULL, () => {}); return; }
  if (act === 'help') { helpTab = 0; $('#h-over').innerHTML = helpHtml(); return; }
  if (act === 'ok') { lastRes = null; renderOver(); setPage(page); return; }
  if (act === 'dbl') {
    const r0 = lastRes; if (!r0 || r0.dbl) return;
    t.setAttribute('disabled', '');
    void cgAd('rewarded').then((ok) => {
      if (lastRes !== r0 || r0.dbl) return;
      if (!ok) { t.removeAttribute('disabled'); return; }
      r0.dbl = true; meta.coins += r0.earned; r0.earned *= 2; saveMeta(); sound.play('gacha'); renderOver(); updateTop();
    });
    return;
  }
  if (act === 'again' || act === 'next') { lastRes = null; renderOver(); go(); return; }
  if (act === 'upgo') {
    const k = d.k ?? '', u = META_UP[k]; if (!u) return;
    const lv = mu(k), cost = u.cost * (lv + 1);
    if (lv >= u.max || meta.coins < cost) return;
    meta.coins -= cost; meta.up[k] = lv + 1; saveMeta(); sound.play('levelup'); updateTop();
    lastRes = null; renderOver(); go(); return;
  }
}

/** 첫 1분에 화면에 나오는 그림 */
const FIRST_ART = [...['ant', 'fly', 'flea', 'mouse'].flatMap((k) => [`enemy-${k}`, `enemy-${k}-b`, `enemy-${k}-ko`, `enemy-${k}-atk`]), 'front-cheese', 'atk-cheese', 'fx-claw', 'fx-spark', 'fx-poof', 'fx-jelly', 'fx-boom', 'fx-flash', fxId(CAT_BY_ID.cheese)];
const FIRST_SURV = ['surv/floor-entrance', 'front-b/cheese', 'surv/gem1', 'surv/pawshot', 'surv/fx-levelup', 'surv/fx2-hit', 'surv/fx2-paw', 'surv/ter-box', 'surv/ter-puddle'];
void (async () => {
  cgLoading(true); cgFollowMute();
  // 첫 화면까지는 대장 고양이 그림만 기다린다. 전투 그림은 홈·이야기를 보는 동안 받는다
  const lead0 = meta.lead && CAT_BY_ID[meta.lead] ? meta.lead : leader;
  const params = new URLSearchParams(location.search);
  // 처음 온 사람: 첫 1분에 보이는 그림만 받고 홈·이야기 없이 바로 첫 방에서 시작한다
  const fresh = (meta.runs ?? 0) === 0 && !anyClear('entrance') && !AUTO && !params.has('stage') && !params.has('bench');
  const bar = document.querySelector<HTMLElement>('#load i');
  const barT = window.setInterval(() => { if (bar) bar.style.width = `${6 + 0.94 * Math.round((artProgress.done / Math.max(1, artProgress.total)) * 100)}%`; }, 100);
  await loadArt([lead0]);
  if (fresh) {
    loadCatKindsNow(CATS.filter((c) => owned(c.id)).map((c) => c.id), ['face']);
    await Promise.all([loadWorldFirst(FIRST_ART), ...FIRST_SURV.map((n) => { const im = sImg(n) ?? SIMG.get(n)!; return im.decode().catch(() => {}); })]);
    artReady = Promise.resolve(); artOK = true;
  }
  const rest = loadWorldArt().then(() => { artOK = true; });
  if (!fresh) artReady = rest;
  loadCatKindsNow(CATS.map((c) => c.id), ['face']);
  window.clearInterval(barT);
  cgLoading(false);
  void rest.then(() => loadDeferredArt());
  document.getElementById('load')?.remove();
  const q = new URLSearchParams(location.search).get('stage');
  if (meta.lead && CAT_BY_ID[meta.lead] && owned(meta.lead)) leader = meta.lead;
  diffSel = meta.diff ?? 1;
  stageSel = q !== null ? +q : defaultStage();
  if (fresh) { meta.seen = true; meta.intro = ['entrance']; saveMeta(); stageSel = 0; diffSel = 1; window.focus(); start(leader); return; }
  showLobby();
})();
/** 시험용: 콘솔에서 상자 열기·진화 준비 */
if (import.meta.env.VITE_PORTAL !== 'crazygames') (window as unknown as { __dbg: unknown }).__dbg = {
  chest: () => openChest(),
  chestT: (n: number) => { if (chest) chest.t = n; },
  /** 광선·번개 그림 보기 */
  zap: (evo = false) => {
    beams.push({ x: px, y: py - 12, a: -0.5, len: 440, w: evo ? 32 : 24, t: 0.05, evo });
    bolts.push({ pts: [{ x: px, y: py }, { x: px - 120, y: py + 60 }, { x: px - 60, y: py + 190 }, { x: px + 110, y: py + 230 }], t: 0.02, gold: evo, seed: 0 });
  },
  relic: (id?: string) => { if (id) takeRelic(id); else openRelic(); },
  fuse: (id: string) => { const f = FUSES[id]; for (const k of [f.a, f.b]) { let p = team.find((q) => AR(q.cat) === k); if (!p) team.push((p = newPal(CATS.find((c) => AR(c) === k)!))); p.lv = Math.max(p.lv, FUSE_LV); p.br ??= 'a'; } tickFuse(0); fuseCd[id] = 0; },
  /** 화면을 비우고 적만 n마리 둔다 (보기 시험용) */
  scene: (id: string, n = 34) => {
    team = [newPal(CAT_BY_ID[id])]; mobs = []; shots = []; pools = []; rings = []; beams = []; bolts = []; drops = []; pops = []; sprays = []; floats = []; booms = []; hazards = []; lanes = []; eshots = []; gems = []; gims = []; nextGim = 1e9; bossAt = []; nextRing = nextChamp = nextGold = nextQuest = nextPath = 1e9; resetPlay(); shieldT = 0; hp = hpMax; combo = 0; banner.t = 0; flashT = 0; shake = 0; state = 'play'; pendingLv = 0; xp = -1e9;
    const ks: EnemyKind[] = ['mouse', 'roach', 'ant', 'hamster']; for (let i = 0; i < n; i++) { const a = i * 2.4, d = 80 + (i * 37) % 190; spawnMob(ks[i % 4], px + Math.cos(a) * d * 0.85, py + Math.sin(a) * d * 1.2, 60); }
  },
  /** 가장 가까운 지형 바로 왼쪽으로 옮긴다 */
  near: (k: TerKind | 'box') => {
    let best: { x: number; y: number } | null = null, bd = 1e9;
    for (let gx = -14; gx < 14; gx++) for (let gy = -14; gy < 14; gy++) { const c = terCell(gx, gy); const l = k === 'box' ? c.boxes.map((b) => ({ x: b.x - 24, y: b.y + b.h / 2 })) : c.patches.filter((p) => p.k === k).map((p) => ({ x: p.x - p.rx - 10, y: p.y })); for (const q of l) { const d = Math.hypot(q.x, q.y); if (d < bd) { bd = d; best = q; } } }
    if (best) { px = best.x; py = best.y; face = 1; } return best;
  },
  sv: () => ({ px: Math.round(px), py: Math.round(py), fires: fires.length, gems: gems.length, hideT, slip: Math.round(slipX), dashN, dashCd, pending: relicQ }),
  hud: (q = true, b = true) => { if (q) quest = { kind: 'kill', goal: 60, base: kills, life: 25, max: 40 }; if (b) { const m = spawnMob(stage.boss, px + 120, py - 90, 1); m.boss = true; } combo = 1240; comboT = 2.6; runCoins = 128; },
  say: (x: string) => { banner = { ...banner, text: x, t: 2 }; },
  spray: (k: SprayK, dx = 0, dy = 0, r = 100) => spray(k, px + dx, py + dy, r),
  vortex: (life = 0.02) => { pools.push({ x: px + 60, y: py - 40, r: 110, life, tick: 9, dmg: 1, owner: team[0], slow: 0.5, seed: 3, max: 1.7, vortex: true, burst: 1 }); },
  ring: (id: string, r = 120) => { rings.push({ x: px, y: py, r: 0, max: r, t: 0, color: '#fff', img: fxImg(CAT_BY_ID[id]) }); },
  pool: (id: string) => { pools.push({ x: px + 70, y: py + 90, r: 62, life: 2, tick: 9, dmg: 0, owner: newPal(CAT_BY_ID[id]), slow: 0.3, seed: 5, max: 3 }); },
  status: () => mobs.forEach((m, i) => { if (i % 3 === 0) { m.burnT = 9; m.burnD = 0; } else if (i % 3 === 1) stun(m, 9, true, true); }),
  noShow: () => { fuseShow = null; banner.t = 0; },
  lead: (id: string) => { team[0] = newPal(CAT_BY_ID[id]); },
  dash: () => doDash(),
  fuses: () => Object.keys(FUSES), relics: () => Object.keys(RELICS),
  evoPrep: () => { team[0].lv = S.maxLv; pas[EVO[AR(team[0].cat)].pas] = 1; },
  coins: (n: number) => { meta.coins += n; saveMeta(); },
  lv: (n: number) => { team[0].lv = n; openCards(); },
  item: (k: Elem) => elemItem(k),
  cat: (id: string) => { team.push(newPal(CAT_BY_ID[id])); },
  ult: () => { ult = ULT_NEED; },
  die: () => { shieldT = 0; dashT = 0; hurtPlayer(1e9); },
  get state() { return state; },
  gim: (k: GimKind) => { nextGim = t + 60; spawnGim(k); },
  time: (n: number) => { t = n; },
  step: (sec: number) => { for (let i = 0; i < sec * 60 && state === 'play'; i++) update(1 / 60); },
  tele: (k: EnemyKind, left: number) => { const m = spawnMob(k, px - 230, py - 90, 1); m.boss = true; m.stunT = 0; m.tele = { a: 0.28, t: left }; },
  charge: () => { lanes.push({ x: px, y: py, a: 0.35, w: 320, t: 0.55 }); },
  haz: () => { hazards.push({ x: px + 130, y: py + 60, r: 70, t: 0.75, delay: 1.3 }, { x: px - 150, y: py + 90, r: 62, t: 0.2, delay: 1.3 }); },
  boom: () => { explode(px + 170, py + 10, 75); explode(px - 180, py + 40, 75, 0.14); explode(px, py + 170, 75, -0.18); explode(px + 10, py - 190, 75, -0.4); },
  shield: () => { shieldT = 3; },
  clear: () => { state = 'play'; cards = []; pendingLv = 0; xp = -1e9; },
  tp: (x: number, y: number) => { px = x; py = y; },
  /** 느린 기기 점검: 각성 고양이 6마리 + 적 떼 + 이펙트로 가장 무거운 장면을 만든다 */
  heavy: (n = 120) => {
    for (const id of ['godeungeo', 'huindungi', 'chaos', 'bengal', 'siamese']) if (team.length < S.maxTeam) team.push(newPal(CAT_BY_ID[id]));
    for (const p of team) { p.lv = S.maxLv; p.evo = true; }
    const ks = pool(); for (let i = 0; i < n; i++) { const a = i * 2.4, d = 60 + (i * 37) % 420, m = spawnMob(ks[i % ks.length], px + Math.cos(a) * d * 0.6, py + Math.sin(a) * d, 50); m.champ = i % 20 === 0; }
    hp = hpMax = 1e9;
  },
  /** 그리기만 n번 해서 한 장에 걸린 시간(ms)을 잰다: [명령 만들기, 실제로 칠하기까지] */
  perf: (n = 60) => {
    const c = document.createElement('canvas'); c.width = c.height = 1; const g = c.getContext('2d', { willReadFrequently: true })!;
    const flush = () => { g.drawImage(canvas, 0, 0, 1, 1); g.getImageData(0, 0, 1, 1); };
    for (let i = 0; i < 5; i++) draw(i / 60); flush();
    let js = 0; const t0 = performance.now();
    for (let i = 0; i < n; i++) { const a = performance.now(); draw(100 + i / 60); js += performance.now() - a; flush(); }
    return [+(js / n).toFixed(2), +((performance.now() - t0) / n).toFixed(2), mobs.length, floats.length, sparks.length, pops.length, eshots.length];
  },
  /** 계산(움직임·공격)만 n번: 한 장에 걸린 시간(ms) */
  upMs: (n = 120) => { const a = performance.now(); let k = 0; for (; k < n && state === 'play'; k++) update(1 / 60); return [+((performance.now() - a) / Math.max(1, k)).toFixed(2), k, mobs.length]; },
};
