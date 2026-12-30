// 세로형 전투 화면 렌더링 — 모든 그래픽은 코드로 그린다 (외부 에셋 없음)
import { TURRETS } from './data/base';
import { ELITE_INFO } from './game';
import { DECOR, DECOR_SLOTS, GARLANDS, THEMES } from './data/decor';
import { drawCatBackToon, drawCatFaceToon, drawCatLookToon, drawToon, ellipse as vellipse, heart, IDLE_POSE, shadeHex } from './catdraw';
import { ATK_ART, artPending, drawBustArt, drawFaceArtCircle, getArt, getWorld } from './art';
import { sound } from './audio';
import { CAT_BY_ID, HERO_ID, RARITY_COLOR, type CatLook } from './data/cats';
import { CONFIG } from './data/config';
import { ENEMIES, type EnemyDef, type EnemyKind } from './data/enemies';
import { STAGES, type Area, type StageDef } from './data/stages';
const STAGE_COUNT = STAGES.length;
import { GENERIC } from './data/weapons';
import { synergiesOf } from './data/synergy';
import { ULT_CD, ULT_DUR, fmtDmg, type Card, type Decal, type Enemy, Game, type Member } from './game';
import { CHOICE_BUTTONS, HUD_BUTTONS, PAUSE_BUTTONS, RESULT_BUTTONS, buttonKey, type Rect } from './ui';

type Ctx = CanvasRenderingContext2D;
const W = CONFIG.width;
const FONT = '"Jua", "Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR", sans-serif';

export interface RewardView { coins: number; tuna: number; yarn: number; exp: number; heroShards: number; firstClear: boolean; newStars: number; items: { slot: string; rarity: string }[]; discovered: number; attend?: { today: boolean; day: number; label: string }; attendGot?: string; tmr?: string; }

function roundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// ───── 글자 그림 캐시 ─────
// 테두리 글씨(strokeText)는 매 프레임 그리면 아주 비싸다. 같은 글자·크기·색은 한 번만 그려 두고 그림처럼 찍는다.
const textCache = new Map<string, { c: HTMLCanvasElement; w: number; h: number }>();
let textK = 2;
if (typeof document !== 'undefined' && document.fonts) document.fonts.addEventListener?.('loadingdone', () => clearTextCache());

// ───── 캔버스 메모리 ─────
// 아이폰(사파리)은 모든 캔버스를 합친 메모리에 한도가 있다. 넘으면 새 캔버스의 getContext가 null을 돌려줘서
// 그리던 중에 오류가 나고, 결과 화면이 어두운 막만 덮인 채 멈춘 것처럼 보였다.
// → 버린 캔버스는 크기를 0으로 만들어 메모리를 바로 돌려주고, 한도에 걸리면 캐시를 비운 뒤 다시 시도한다.
function releaseCanvas(c: HTMLCanvasElement): void { c.width = 0; c.height = 0; }
function clearTextCache(): void { for (const e of textCache.values()) releaseCanvas(e.c); textCache.clear(); }
function releaseAll(m: Map<unknown, HTMLCanvasElement>): void { for (const c of m.values()) releaseCanvas(c); m.clear(); }
/** 구워 둔 그림을 모두 버린다 (필요하면 다시 굽는다). 판을 시작할 때와 메모리가 모자랄 때 */
export function freeCanvasMemory(): void {
  clearTextCache();
  releaseAll(faceCache);
  releaseAll(floorCache);
  releaseAll(tintCache);
  releaseAll(shadowCache);
  for (const m of scaledCache.values()) releaseAll(m);
  scaledCache.clear();
  for (const sp of enemySprites.values()) releaseCanvas(sp.c);
  enemySprites.clear();
}
function get2d(c: HTMLCanvasElement): CanvasRenderingContext2D {
  let cc = c.getContext('2d');
  if (!cc) { freeCanvasMemory(); cc = c.getContext('2d'); }
  if (!cc) throw new Error('canvas memory full');
  return cc;
}

function bakedText(font: string, s: string, size: number, color: string, stroke: string | null, lw: number) {
  const key = `${font}|${s}|${color}|${stroke ?? ''}|${lw}|${textK}`;
  let e = textCache.get(key);
  if (e) { textCache.delete(key); textCache.set(key, e); return e; } // 최근 사용 순서 유지
  // 글꼴이 아직 안 받아졌으면 굽지 않는다 (엉뚱한 글꼴이 굳어 버리지 않게)
  if (document.fonts && !document.fonts.check(font)) return null;
  const m = measureCtx().measureText((measureCtx().font = font, s));
  const pad = Math.ceil(lw / 2 + 2);
  const w = Math.ceil(m.width) + pad * 2;
  const h = Math.ceil(size * 1.35) + pad * 2;
  const c = document.createElement('canvas');
  c.width = Math.ceil(w * textK);
  c.height = Math.ceil(h * textK);
  let cc: CanvasRenderingContext2D;
  try { cc = get2d(c); } catch { return null; } // 못 구우면 그냥 바로 쓴다 (조금 느려도 화면은 나온다)
  cc.scale(textK, textK);
  cc.font = font;
  cc.textAlign = 'center';
  cc.textBaseline = 'middle';
  if (stroke) { cc.lineJoin = 'round'; cc.lineWidth = lw; cc.strokeStyle = stroke; cc.strokeText(s, w / 2, h / 2); }
  cc.fillStyle = color;
  cc.fillText(s, w / 2, h / 2);
  e = { c, w, h };
  textCache.set(key, e);
  if (textCache.size > 300) {
    const old = textCache.keys().next().value!;
    releaseCanvas(textCache.get(old)!.c);
    textCache.delete(old);
  }
  return e;
}
let _mctx: CanvasRenderingContext2D | null = null;
function measureCtx(): CanvasRenderingContext2D {
  if (!_mctx) _mctx = get2d(document.createElement('canvas'));
  return _mctx;
}

/** 글이 maxW 안에 들어가는 글자 크기 (size보다 커지지 않음, 최소 min) */
function fitSize(ctx: Ctx, s: string, size: number, maxW: number, min = 10): number {
  ctx.font = `bold ${size}px ${FONT}`;
  const w = ctx.measureText(s).width + Math.max(3, size / 4.5);
  return w <= maxW ? size : Math.max(min, Math.floor(size * maxW / w));
}

function text(ctx: Ctx, s: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = 'center', outline = true): void {
  const font = `bold ${size}px ${FONT}`;
  const lw = outline ? Math.max(3, size / 4.5) : 0;
  const b = bakedText(font, s, size, color, outline ? 'rgba(40,20,40,0.85)' : null, lw);
  if (b) {
    const dx = align === 'center' ? x - b.w / 2 : align === 'right' || align === 'end' ? x - b.w + (lw / 2 + 2) : x - (lw / 2 + 2);
    ctx.drawImage(b.c, dx, y - b.h / 2, b.w, b.h);
    return;
  }
  ctx.font = font;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  if (outline) {
    ctx.lineWidth = lw;
    ctx.strokeStyle = 'rgba(40,20,40,0.85)';
    ctx.lineJoin = 'round';
    ctx.strokeText(s, x, y);
  }
  ctx.fillStyle = color;
  ctx.fillText(s, x, y);
}

function ellipse(ctx: Ctx, x: number, y: number, rx: number, ry: number, fill: string, rot = 0): void {
  ctx.beginPath();
  ctx.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), rot, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
}

function vcircle(ctx: Ctx, x: number, y: number, r: number, fill: string): void {
  vellipse(ctx, x, y, r, r, fill);
}

function circle(ctx: Ctx, x: number, y: number, r: number, fill: string): void {
  ellipse(ctx, x, y, r, r, fill);
}

function drawGirl(ctx: Ctx, cx: number, cy: number, mood: number, t: number): void {
  // mood: 1=행복, 0=울음
  const bob = Math.sin(t * 2) * 1.5;
  cy += bob;
  // 머리카락(뒤)
  circle(ctx, cx - 22, cy + 6, 10, '#6b3b2a');
  circle(ctx, cx + 22, cy + 6, 10, '#6b3b2a');
  circle(ctx, cx, cy, 22, '#6b3b2a');
  // 얼굴
  circle(ctx, cx, cy + 4, 18, '#ffe2cf');
  // 앞머리
  ctx.fillStyle = '#6b3b2a';
  ctx.beginPath();
  ctx.ellipse(cx, cy - 8, 20, 11, 0, Math.PI, 0);
  ctx.fill();
  // 리본
  ctx.fillStyle = '#ff5f9e';
  ctx.beginPath();
  ctx.moveTo(cx + 14, cy - 18); ctx.lineTo(cx + 4, cy - 26); ctx.lineTo(cx + 4, cy - 10); ctx.closePath();
  ctx.moveTo(cx + 14, cy - 18); ctx.lineTo(cx + 26, cy - 28); ctx.lineTo(cx + 24, cy - 10); ctx.closePath();
  ctx.fill();
  circle(ctx, cx + 14, cy - 18, 3.5, '#ff2f7e');
  // 볼터치
  ellipse(ctx, cx - 11, cy + 10, 4, 2.5, 'rgba(255,120,150,0.55)');
  ellipse(ctx, cx + 11, cy + 10, 4, 2.5, 'rgba(255,120,150,0.55)');
  // 눈 / 입
  ctx.strokeStyle = '#3a2020';
  ctx.fillStyle = '#3a2020';
  ctx.lineWidth = 2;
  if (mood > 0.6) {
    ctx.beginPath(); ctx.arc(cx - 7, cy + 4, 3, Math.PI, 0); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx + 7, cy + 4, 3, Math.PI, 0); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy + 11, 4, 0, Math.PI); ctx.stroke();
  } else if (mood > 0.25) {
    circle(ctx, cx - 7, cy + 3, 2.5, '#3a2020');
    circle(ctx, cx + 7, cy + 3, 2.5, '#3a2020');
    ctx.beginPath(); ctx.moveTo(cx - 4, cy + 13); ctx.quadraticCurveTo(cx, cy + 10, cx + 4, cy + 13); ctx.stroke();
    // 땀
    ellipse(ctx, cx + 18, cy - 2, 2.5, 4, '#8fd3ff');
  } else {
    ctx.beginPath(); ctx.moveTo(cx - 10, cy + 2); ctx.lineTo(cx - 4, cy + 5); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx + 10, cy + 2); ctx.lineTo(cx + 4, cy + 5); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy + 15, 4, Math.PI, 0); ctx.stroke();
    const tear = (t * 40) % 14;
    ellipse(ctx, cx - 8, cy + 8 + tear, 2, 3, '#8fd3ff');
    ellipse(ctx, cx + 8, cy + 8 + tear, 2, 3, '#8fd3ff');
  }
}


/** 데미지 숫자: 굵은 기울임 + 두꺼운 외곽선 */
function numText(ctx: Ctx, s: string, size: number, color: string): void {
  const font = `italic 900 ${size}px ${FONT}`;
  const lw = Math.max(4, size / 3.2);
  const b = bakedText(font, s, size, color, '#2a1018', lw);
  if (b) { ctx.drawImage(b.c, -b.w / 2, -b.h / 2, b.w, b.h); return; }
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = lw;
  ctx.strokeStyle = '#2a1018';
  ctx.strokeText(s, 0, 0);
  ctx.fillStyle = color;
  ctx.fillText(s, 0, 0);
}

function wrap(ctx: Ctx, s: string, maxW: number, size: number): string[] {
  // 낱말(띄어쓰기) 단위로 줄을 나눈다. 한 낱말이 한 줄보다 길 때만 글자 단위로 자른다.
  ctx.font = `bold ${size}px ${FONT}`;
  const fits = (t: string): boolean => ctx.measureText(t).width <= maxW;
  const lines: string[] = [];
  let cur = '';
  for (const word of s.split(/\s+/).filter(Boolean)) {
    const next = cur ? `${cur} ${word}` : word;
    if (fits(next)) { cur = next; continue; }
    if (cur) lines.push(cur);
    if (fits(word)) { cur = word; continue; }
    cur = '';
    for (const ch of word) {
      if (cur && !fits(cur + ch)) { lines.push(cur); cur = ch; } else cur += ch;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

/** 얼굴 그림(사진)이 있으면 원 안에 그리고, 없으면 코드로 그린 얼굴 */
const faceCache = new Map<string, HTMLCanvasElement>();
function iconFace(ctx: Ctx, id: string, cx: number, cy: number, r: number, fallback: () => void): void {
  const art = getArt(id, 'face');
  if (!art) { fallback(); return; }
  // 동그랗게 자른 얼굴을 크기별로 한 번만 만들어 둔다 (큰 사진을 매 프레임 줄이고 자르면 느림)
  const key = `${id}|${Math.round(r * 2)}|${textK}`;
  let c = faceCache.get(key);
  if (!c) {
    c = document.createElement('canvas');
    const px = Math.ceil(r * 2 * textK);
    c.width = c.height = px;
    let fc: CanvasRenderingContext2D;
    try { fc = get2d(c); } catch { fallback(); return; } // 메모리가 모자라면 코드로 그린 얼굴
    drawFaceArtCircle(fc, id, art, px / 2, px / 2, px / 2);
    faceCache.set(key, c);
  }
  ctx.drawImage(c, cx - r, cy - r, r * 2, r * 2);
}

function drawFaceAt(ctx: Ctx, look: CatLook, x: number, y: number, R: number, t: number): void {
  ctx.save();
  ctx.translate(x, y);
  drawCatFaceToon(ctx, `hud${Math.round(R)}`, { ...look, accessory: look.accessory === 'heart' ? undefined : look.accessory }, R, t, Math.max(1, R * 0.08));
  ctx.restore();
}


// ───────────────────────── 배경 (위에서 내려다본 방 바닥) ─────────────────────────

const FLOORS: Record<Area, { a: string; b: string; tile: boolean; line: string; wall: string }> = {
  entrance: { a: '#d8d2c8', b: '#cbc4b8', tile: true, line: 'rgba(120,100,80,0.18)', wall: '#cdeedd' },
  living: { a: '#d9a874', b: '#cf9c66', tile: false, line: 'rgba(110,60,20,0.22)', wall: '#ffd6e4' },
  kitchen: { a: '#f4efe4', b: '#e6dcc6', tile: true, line: 'rgba(150,120,80,0.2)', wall: '#ffe9ad' },
  attic: { a: '#8f6a48', b: '#836041', tile: false, line: 'rgba(40,20,5,0.3)', wall: '#bfa27c' },
  bathroom: { a: '#dff2f7', b: '#cfe6ee', tile: true, line: 'rgba(80,130,150,0.2)', wall: '#bfe6f2' },
  balcony: { a: '#d8c9b0', b: '#cbbb9f', tile: true, line: 'rgba(110,90,60,0.2)', wall: '#e8f4d8' },
  garden: { a: '#9fd27a', b: '#93c56f', tile: false, line: 'rgba(40,90,20,0.2)', wall: '#c8a878' },
};

/** 새 지역 그림이 아직 없으면 기존 배경을 색만 바꿔서 임시로 쓴다 */
const BG_FALLBACK: Partial<Record<Area, [Area, string]>> = {
  bathroom: ['kitchen', 'hue-rotate(170deg) saturate(0.9) brightness(1.05)'],
  balcony: ['living', 'hue-rotate(-25deg) saturate(1.1) brightness(1.05)'],
  garden: ['entrance', 'hue-rotate(55deg) saturate(1.4)'],
};
function bgArtFor(area: Area): { img: HTMLImageElement; filter: string; layout: BgLayout } | null {
  const own = getWorld(`bg-${area}`);
  if (own) return { img: own, filter: 'none', layout: layoutFor(area, true) };
  const fb = BG_FALLBACK[area];
  const img = fb ? getWorld(`bg-${fb[0]}`) : null;
  return img && fb ? { img, filter: fb[1], layout: BG_DEFAULT } : null;
}

// 바닥은 스테이지마다 한 번만 자세히 그려두고(오프스크린) 매 프레임 그 그림을 찍는다
const floorCache = new Map<string, HTMLCanvasElement>();

function rng(seed: number) {
  return () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
}

const OUT = '#3b2228';

function outlined(ctx: Ctx, draw: () => void, w = 2): void {
  draw();
  ctx.lineWidth = w;
  ctx.strokeStyle = OUT;
  ctx.stroke();
}

function propYarn(ctx: Ctx, x: number, y: number, r: number, col: string, rnd: () => number): void {
  ctx.strokeStyle = col;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x + r * 0.8, y + r * 0.4);
  ctx.bezierCurveTo(x + r * 3, y + r * 2 * rnd(), x + r * 2, y + r * 4, x + r * 5 * rnd(), y + r * 4.5);
  ctx.stroke();
  outlined(ctx, () => { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); vellipse(ctx, x, y, r, r, col); ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); });
  ctx.strokeStyle = '#ffffff99';
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(x, y, r * 0.7, i * 2 + 0.3, i * 2 + 1.6); ctx.stroke(); }
}

function propMouseToy(ctx: Ctx, x: number, y: number, rot: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.strokeStyle = '#d07090';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-12, 0); ctx.quadraticCurveTo(-22, -8, -30, 2); ctx.stroke();
  outlined(ctx, () => { vellipse(ctx, 0, 0, 13, 8, '#a9a3b8'); ctx.beginPath(); ctx.ellipse(0, 0, 13, 8, 0, 0, Math.PI * 2); });
  outlined(ctx, () => { vellipse(ctx, 8, -6, 4, 4, '#f4a7b9'); ctx.beginPath(); ctx.arc(8, -6, 4, 0, Math.PI * 2); }, 1.5);
  ctx.fillStyle = OUT;
  ctx.beginPath(); ctx.arc(11, -1, 1.3, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function propSock(ctx: Ctx, x: number, y: number, rot: number, col: string): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  outlined(ctx, () => {
    ctx.beginPath();
    ctx.moveTo(-8, -22); ctx.lineTo(8, -22); ctx.lineTo(8, 4); ctx.quadraticCurveTo(8, 14, 20, 14); ctx.quadraticCurveTo(26, 22, 14, 24);
    ctx.lineTo(-2, 24); ctx.quadraticCurveTo(-8, 22, -8, 12); ctx.closePath();
    const g = ctx.createLinearGradient(-8, -22, 20, 24); g.addColorStop(0, shadeHex(col, 0.25)); g.addColorStop(1, shadeHex(col, -0.15));
    ctx.fillStyle = g; ctx.fill();
  });
  ctx.fillStyle = '#ffffffaa';
  ctx.fillRect(-8, -22, 16, 5);
  ctx.restore();
}

function propFeather(ctx: Ctx, x: number, y: number, rot: number, col: string): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  outlined(ctx, () => { vellipse(ctx, 0, 0, 5, 16, col); ctx.beginPath(); ctx.ellipse(0, 0, 5, 16, 0, 0, Math.PI * 2); }, 1.5);
  ctx.strokeStyle = '#ffffffaa';
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(0, -16); ctx.lineTo(0, 20); ctx.stroke();
  ctx.restore();
}

// 배경 그림 구성 비율: 위 벽 띠 / 방 / 집 안 바닥 (그림마다 다름)
interface BgLayout { band: number; split: number; holes: number[]; eyeY: number; }
const BG_DEFAULT: BgLayout = { band: 0.12, split: 0.791, holes: [0.172, 0.5, 0.83], eyeY: 0.085 };
const BG_LAYOUT: Partial<Record<Area, BgLayout>> = {
  bathroom: { band: 0.145, split: 0.831, holes: [0.137, 0.519, 0.883], eyeY: 0.088 },
  balcony: { band: 0.145, split: 0.835, holes: [0.128, 0.5, 0.866], eyeY: 0.088 },
  garden: { band: 0.145, split: 0.836, holes: [0.156, 0.487, 0.819], eyeY: 0.088 },
};
function layoutFor(area: Area, own: boolean): BgLayout {
  return (own && BG_LAYOUT[area]) || BG_DEFAULT;
}

const tintCache = new Map<string, HTMLCanvasElement>();
/** 필터를 미리 입혀 둔 그림 (한 번만 만든다) */
function tinted(img: HTMLImageElement | HTMLCanvasElement, filter: string): HTMLCanvasElement {
  const key = `${(img as HTMLImageElement).src ?? ''}|${filter}`;
  let c = tintCache.get(key);
  if (!c) {
    c = document.createElement('canvas');
    c.width = (img as HTMLImageElement).naturalWidth || img.width;
    c.height = (img as HTMLImageElement).naturalHeight || img.height;
    const cc = get2d(c);
    cc.filter = filter;
    cc.drawImage(img, 0, 0);
    tintCache.set(key, c);
  }
  return c;
}

function drawBgArt(ctx: Ctx, img: HTMLImageElement, h: number, L: BgLayout): void {
  ctx.imageSmoothingQuality = 'high';
  const iw = img.naturalWidth;
  const ih = img.naturalHeight;
  const sc = W / iw;
  const band = ih * L.band;
  const split = ih * L.split;
  const roomBottom = CONFIG.barricadeY + 20;
  // 위 벽 띠 (쥐구멍): 비율 그대로
  ctx.drawImage(img, 0, 0, iw, band, 0, 0, W, band * sc);
  // 방 바닥: 화면 높이에 맞춰 위아래로 늘이거나 줄임
  ctx.drawImage(img, 0, band, iw, split - band, 0, band * sc - 0.5, W, roomBottom - band * sc + 1);
  // 집 안 바닥: 모자라면 나무 바닥을 이어 붙인다
  const avail = ih - split;
  let y = roomBottom;
  while (y < h) {
    const take = Math.min(avail, (h - y) / sc);
    ctx.drawImage(img, 0, split, iw, take, 0, y, W, take * sc);
    y += take * sc;
  }
  // 경계 그림자
  const g = ctx.createLinearGradient(0, roomBottom - 6, 0, roomBottom + 18);
  g.addColorStop(0, 'rgba(40,20,20,0)');
  g.addColorStop(1, 'rgba(40,20,20,0.25)');
  ctx.fillStyle = g;
  ctx.fillRect(0, roomBottom - 6, W, 24);
}

function buildFloor(area: Area, h: number, k: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.ceil(W * k);
  c.height = Math.ceil(h * k);
  const ctx = get2d(c);
  ctx.setTransform(k, 0, 0, k, 0, 0);
  const bgArt = bgArtFor(area);
  if (bgArt) {
    ctx.filter = bgArt.filter;
    drawBgArt(ctx, bgArt.img, h, bgArt.layout);
    ctx.filter = 'none';
    return c;
  }
  const f = FLOORS[area];
  const rnd = rng(area.length * 977 + 13);
  ctx.fillStyle = f.a;
  ctx.fillRect(0, 0, W, h);
  if (f.tile) {
    for (let y = 0; y < h; y += 60) for (let x = 0; x < W; x += 60) {
      const alt = ((x + y) / 60) % 2 === 0;
      const g = ctx.createLinearGradient(x, y, x + 60, y + 60);
      const base = alt ? f.a : f.b;
      g.addColorStop(0, shadeHex(base, 0.08 + rnd() * 0.05));
      g.addColorStop(1, shadeHex(base, -0.05 - rnd() * 0.04));
      ctx.fillStyle = g;
      ctx.fillRect(x + 1, y + 1, 58, 58);
    }
    ctx.strokeStyle = 'rgba(90,70,50,0.25)';
    ctx.lineWidth = 2;
    for (let x = 0; x <= W; x += 60) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
    for (let y = 0; y <= h; y += 60) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
  } else {
    // 나무 마루: 판자별 색 차이 + 나뭇결 + 옹이
    for (let x = 0; x < W; x += 54) {
      for (let y = -((x / 54) % 3) * 70; y < h; y += 210) {
        const g = ctx.createLinearGradient(x, 0, x + 54, 0);
        const v = (rnd() - 0.5) * 0.12;
        g.addColorStop(0, shadeHex(f.a, v + 0.06));
        g.addColorStop(1, shadeHex(f.a, v - 0.06));
        ctx.fillStyle = g;
        ctx.fillRect(x, y, 54, 210);
        ctx.strokeStyle = 'rgba(80,40,10,0.13)';
        ctx.lineWidth = 1.2;
        for (let i = 0; i < 4; i++) {
          const gx = x + 8 + rnd() * 38;
          ctx.beginPath();
          ctx.moveTo(gx, y);
          ctx.bezierCurveTo(gx + (rnd() - 0.5) * 14, y + 70, gx + (rnd() - 0.5) * 14, y + 140, gx + (rnd() - 0.5) * 6, y + 210);
          ctx.stroke();
        }
        if (rnd() < 0.35) {
          const kx = x + 12 + rnd() * 30;
          const ky = y + 30 + rnd() * 150;
          ctx.fillStyle = 'rgba(80,40,10,0.25)';
          ctx.beginPath(); ctx.ellipse(kx, ky, 3, 6, 0, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = 'rgba(80,40,10,0.15)';
          ctx.beginPath(); ctx.ellipse(kx, ky, 6, 11, 0, 0, Math.PI * 2); ctx.stroke();
        }
        ctx.strokeStyle = f.line;
        ctx.lineWidth = 2;
        ctx.strokeRect(x, y, 54, 210);
      }
    }
  }
  // 미세한 먼지·질감
  for (let i = 0; i < 2600; i++) {
    ctx.fillStyle = rnd() < 0.5 ? `rgba(0,0,0,${0.03 + rnd() * 0.05})` : `rgba(255,255,255,${0.03 + rnd() * 0.06})`;
    ctx.fillRect(rnd() * W, rnd() * h, 1 + rnd() * 2, 1 + rnd() * 2);
  }
  // 구역별 큰 소품
  ctx.save();
  if (area === 'living') {
    // 러그
    outlined(ctx, () => { vellipse(ctx, W / 2, 440, 220, 155, '#f6a8bc'); ctx.beginPath(); ctx.ellipse(W / 2, 440, 220, 155, 0, 0, Math.PI * 2); }, 3);
    for (const [rx, ry, col] of [[180, 125, '#ffd0dc'], [140, 96, '#f08aa4'], [95, 64, '#ffd0dc']] as const) {
      ctx.strokeStyle = col;
      ctx.lineWidth = 7;
      ctx.beginPath(); ctx.ellipse(W / 2, 440, rx, ry, 0, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.strokeStyle = '#f6a8bc';
    ctx.lineWidth = 2;
    for (let i = 0; i < 70; i++) {
      const a = (i / 70) * Math.PI * 2;
      ctx.beginPath(); ctx.moveTo(W / 2 + Math.cos(a) * 220, 440 + Math.sin(a) * 155); ctx.lineTo(W / 2 + Math.cos(a) * 232, 440 + Math.sin(a) * 166); ctx.stroke();
    }
  } else if (area === 'entrance') {
    outlined(ctx, () => { roundRect(ctx, 140, 410, 260, 160, 14); const g = ctx.createLinearGradient(0, 410, 0, 570); g.addColorStop(0, '#a9d4bc'); g.addColorStop(1, '#7fb49a'); ctx.fillStyle = g; ctx.fill(); roundRect(ctx, 140, 410, 260, 160, 14); }, 3);
    ctx.strokeStyle = '#ffffff55';
    ctx.lineWidth = 4;
    for (let x = 160; x < 390; x += 16) { ctx.beginPath(); ctx.moveTo(x, 420); ctx.lineTo(x, 560); ctx.stroke(); }
    ctx.font = `bold 22px ${FONT}`; ctx.textAlign = 'center'; ctx.fillStyle = '#ffffffcc'; ctx.fillText('어서오냥', W / 2, 498);
    for (const [sx, sy, rot] of [[60, 300, -0.2], [100, 312, 0.15]] as const) {
      ctx.save(); ctx.translate(sx, sy); ctx.rotate(rot);
      outlined(ctx, () => { vellipse(ctx, 0, 0, 20, 38, '#ff8fa8'); ctx.beginPath(); ctx.ellipse(0, 0, 20, 38, 0, 0, Math.PI * 2); }, 2.5);
      vellipse(ctx, 0, -8, 13, 22, '#ffd0dc');
      ctx.restore();
    }
  } else if (area === 'kitchen') {
    outlined(ctx, () => { vellipse(ctx, 440, 330, 46, 46, '#ffffff'); ctx.beginPath(); ctx.arc(440, 330, 46, 0, Math.PI * 2); }, 3);
    vellipse(ctx, 440, 330, 34, 34, '#ffd27a');
    for (let i = 0; i < 14; i++) vellipse(ctx, 440 + (rnd() - 0.5) * 50, 330 + (rnd() - 0.5) * 50, 4, 3, '#b8743a');
    for (let i = 0; i < 9; i++) vellipse(ctx, 380 + rnd() * 120, 380 + rnd() * 80, 4, 3, '#b8743a');
    for (const side of [0, W - 36]) {
      outlined(ctx, () => { roundRect(ctx, side, 120, 36, 620, 6); const g = ctx.createLinearGradient(side, 0, side + 36, 0); g.addColorStop(0, '#d9c39f'); g.addColorStop(1, '#b89f78'); ctx.fillStyle = g; ctx.fill(); roundRect(ctx, side, 120, 36, 620, 6); }, 3);
      for (let y = 180; y < 720; y += 120) vellipse(ctx, side + 18, y, 4, 4, '#8a7050');
    }
  } else {
    for (const [x, y] of [[44, 230], [478, 380], [36, 580]] as const) {
      outlined(ctx, () => { roundRect(ctx, x - 32, y - 32, 64, 64, 4); const g = ctx.createLinearGradient(x - 32, y - 32, x + 32, y + 32); g.addColorStop(0, '#d39b62'); g.addColorStop(1, '#9c6a3a'); ctx.fillStyle = g; ctx.fill(); roundRect(ctx, x - 32, y - 32, 64, 64, 4); }, 3);
      ctx.fillStyle = '#e8c79a'; ctx.fillRect(x - 32, y - 5, 64, 10);
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1;
    for (const [cx, cy, sx, sy] of [[0, 100, 1, 1], [W, 100, -1, 1]] as const) {
      for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + sx * 110 * Math.cos(i * 0.3), cy + sy * 110 * Math.sin(i * 0.3)); ctx.stroke(); }
      for (let r2 = 25; r2 < 110; r2 += 22) { ctx.beginPath(); ctx.arc(cx, cy, r2, sx > 0 ? 0 : Math.PI / 2, sx > 0 ? Math.PI / 2 : Math.PI); ctx.stroke(); }
    }
  }
  ctx.restore();
  // 흩어진 장난감·털·부스러기
  const toyCols = ['#ff7eb6', '#7ec8ff', '#ffd84d', '#9be38a'];
  for (let i = 0; i < 3; i++) propYarn(ctx, 40 + rnd() * (W - 80), 200 + rnd() * 460, 9 + rnd() * 4, toyCols[i % 4], rnd);
  for (let i = 0; i < 2; i++) propMouseToy(ctx, 50 + rnd() * (W - 100), 180 + rnd() * 480, rnd() * 6);
  propSock(ctx, 60 + rnd() * (W - 120), 220 + rnd() * 400, rnd() * 6, toyCols[Math.floor(rnd() * 4)]);
  for (let i = 0; i < 3; i++) propFeather(ctx, 40 + rnd() * (W - 80), 160 + rnd() * 500, rnd() * 6, toyCols[Math.floor(rnd() * 4)]);
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 18; i++) {
    const hx = rnd() * W;
    const hy = 140 + rnd() * 560;
    for (let j = 0; j < 5; j++) { ctx.beginPath(); ctx.moveTo(hx, hy); ctx.quadraticCurveTo(hx + (rnd() - 0.5) * 10, hy + 4, hx + (rnd() - 0.5) * 14, hy + (rnd() - 0.5) * 10); ctx.stroke(); }
  }
  // 바닥 긁힌 자국
  ctx.strokeStyle = 'rgba(60,30,20,0.18)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 4; i++) {
    const sx = 30 + rnd() * (W - 60);
    const sy = 150 + rnd() * 500;
    for (let j = 0; j < 3; j++) { ctx.beginPath(); ctx.moveTo(sx + j * 6, sy); ctx.lineTo(sx + j * 6 + 10, sy + 26); ctx.stroke(); }
  }
  // 창문 햇살
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 3; i++) {
    const x0 = 120 + i * 120;
    const g = ctx.createLinearGradient(x0, 100, x0 + 160, h * 0.75);
    g.addColorStop(0, 'rgba(255,240,200,0.12)');
    g.addColorStop(1, 'rgba(255,240,200,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(x0, 90); ctx.lineTo(x0 + 70, 90); ctx.lineTo(x0 + 250, h * 0.8); ctx.lineTo(x0 + 140, h * 0.8); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  // 가장자리 어둡게
  const vg = ctx.createRadialGradient(W / 2, h * 0.45, h * 0.25, W / 2, h * 0.45, h * 0.75);
  vg.addColorStop(0, 'rgba(30,10,20,0)');
  vg.addColorStop(1, 'rgba(30,10,20,0.35)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, W, h);
  // 위쪽 벽 (벽지 + 걸레받이 + 구멍)
  const wg = ctx.createLinearGradient(0, 0, 0, CONFIG.fieldTop);
  wg.addColorStop(0, shadeHex(f.wall, -0.1));
  wg.addColorStop(1, f.wall);
  ctx.fillStyle = wg;
  ctx.fillRect(0, 0, W, CONFIG.fieldTop - 18);
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  for (let x = 12; x < W; x += 26) for (let y = 10; y < CONFIG.fieldTop - 24; y += 22) { ctx.beginPath(); ctx.arc(x + ((y / 22) % 2) * 13, y, 3, 0, Math.PI * 2); ctx.fill(); }
  const bg = ctx.createLinearGradient(0, CONFIG.fieldTop - 24, 0, CONFIG.fieldTop - 10);
  bg.addColorStop(0, '#fffaf2'); bg.addColorStop(1, '#d8c8b4');
  ctx.fillStyle = bg;
  ctx.fillRect(0, CONFIG.fieldTop - 24, W, 14);
  ctx.fillStyle = 'rgba(40,20,20,0.25)';
  ctx.fillRect(0, CONFIG.fieldTop - 10, W, 6);
  for (const hx of [90, 270, 450]) {
    ctx.fillStyle = '#d8c8b4';
    ctx.beginPath(); ctx.ellipse(hx, CONFIG.fieldTop - 10, 42, 30, 0, Math.PI, 0); ctx.fill();
    const hg = ctx.createRadialGradient(hx, CONFIG.fieldTop - 8, 4, hx, CONFIG.fieldTop - 8, 36);
    hg.addColorStop(0, '#0a0508'); hg.addColorStop(1, '#3a2228');
    ctx.fillStyle = hg;
    ctx.beginPath(); ctx.ellipse(hx, CONFIG.fieldTop - 10, 36, 25, 0, Math.PI, 0); ctx.fill();
    ctx.strokeStyle = OUT; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.ellipse(hx, CONFIG.fieldTop - 10, 36, 25, 0, Math.PI, 0); ctx.stroke();
  }
  // 바리케이드 뒤 집 안
  const g = ctx.createLinearGradient(0, CONFIG.barricadeY, 0, h);
  g.addColorStop(0, '#fff1e0'); g.addColorStop(1, '#ecd0b4');
  ctx.fillStyle = g;
  ctx.fillRect(0, CONFIG.barricadeY + 20, W, h - CONFIG.barricadeY - 20);
  ctx.strokeStyle = 'rgba(150,100,60,0.15)';
  ctx.lineWidth = 2;
  for (let x = 0; x < W; x += 45) { ctx.beginPath(); ctx.moveTo(x, CONFIG.barricadeY + 20); ctx.lineTo(x, h); ctx.stroke(); }
  return c;
}

export function drawField(ctx: Ctx, area: Area, t: number): void {
  const tr = ctx.getTransform();
  const k = Math.min(3, Math.max(1, Math.round(Math.hypot(tr.a, tr.b) * 2) / 2));
  const bga = bgArtFor(area);
  const art = bga?.img ?? null;
  const key = `${area}:${CONFIG.height}:${CONFIG.barricadeY}:${k}:${art ? art.src.length : 0}`;
  let c = floorCache.get(key);
  if (!c) { c = buildFloor(area, CONFIG.height, k); floorCache.set(key, c); }
  if (renderOpts.flipY && art && bga) {
    // 대결 모드 상대 진영: 그림은 바로 선 채, 조각 순서만 뒤집는다 (위: 집 안 바닥 · 가운데: 방 · 아래: 쥐구멍 벽)
    const h = CONFIG.height;
    const band = (art.naturalHeight * bga.layout.band * W) / art.naturalWidth;
    const roomBottom = CONFIG.barricadeY + 20;
    const sk = c.height / h;
    const piece = (sy: number, sh: number, dy: number): void => { if (sh > 0) ctx.drawImage(c!, 0, sy * sk, c!.width, sh * sk, 0, dy, W, sh); };
    piece(roomBottom, h - roomBottom, 0);
    piece(band, roomBottom - band, h - roomBottom);
    piece(0, band, h - band);
    const eyeY2 = h - band + (art.naturalHeight * bga.layout.eyeY * W) / art.naturalWidth;
    for (const hx of bga.layout.holes.map((f) => f * W)) {
      const blink = Math.sin(t * 2 + hx) > 0.9 ? 0.2 : 1;
      ellipse(ctx, hx - 9, eyeY2, 3.5, 3.5 * blink, '#ffdf5e');
      ellipse(ctx, hx + 9, eyeY2, 3.5, 3.5 * blink, '#ffdf5e');
    }
    return;
  }
  ctx.drawImage(c, 0, 0, W, CONFIG.height);
  // 구멍 속 눈빛 (깜빡임)
  const eyeY = art && bga ? (art.naturalHeight * bga.layout.eyeY * W) / art.naturalWidth : CONFIG.fieldTop - 20;
  for (const hx of art && bga ? bga.layout.holes.map((f) => f * W) : [90, 270, 450]) {
    const blink = Math.sin(t * 2 + hx) > 0.9 ? 0.2 : 1;
    ellipse(ctx, hx - 9, eyeY, 3.5, 3.5 * blink, '#ffdf5e');
    ellipse(ctx, hx + 9, eyeY, 3.5, 3.5 * blink, '#ffdf5e');
  }
}

const decalCache = new WeakMap<Decal, HTMLCanvasElement>();
/** 바닥 얼룩: 모양을 한 번만 그려 두고 투명도만 바꿔 찍는다 */
function drawDecals(ctx: Ctx, decals: Decal[]): void {
  for (const d of decals) {
    let c = decalCache.get(d);
    if (!c) {
      const R = d.r * 1.65;
      c = document.createElement('canvas');
      c.width = c.height = Math.ceil(R * 2 * textK);
      const cc = get2d(c);
      cc.scale(textK, textK);
      cc.translate(R, R);
      cc.fillStyle = d.color;
      cc.beginPath();
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2;
        const rr = d.r * (0.7 + 0.35 * Math.sin(d.seed + i * 2.3));
        const px = Math.cos(a) * rr;
        const py = Math.sin(a) * rr * 0.75;
        if (i === 0) cc.moveTo(px, py); else cc.lineTo(px, py);
      }
      cc.closePath();
      cc.fill();
      for (let i = 0; i < 3; i++) {
        const a = d.seed + i * 2.1;
        cc.beginPath(); cc.arc(Math.cos(a) * d.r * 1.4, Math.sin(a) * d.r, d.r * 0.18, 0, Math.PI * 2); cc.fill();
      }
      decalCache.set(d, c);
    }
    const R = d.r * 1.65;
    ctx.globalAlpha = Math.min(1, (12 - d.t) / 3);
    ctx.drawImage(c, d.x - R, d.y - R, R * 2, R * 2);
  }
  ctx.globalAlpha = 1;
}

/** 날씨 연출: 장마 빗줄기 · 정전 어둠 · 강풍 바람줄 */
function drawWeather(ctx: Ctx, game: Game, t: number): void {
  const id = game.weather.id;
  if (id === 'rain') {
    ctx.save();
    ctx.strokeStyle = 'rgba(190,220,255,0.45)'; ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let i = 0; i < 46; i++) {
      const x = ((i * 97.3 + t * 60) % (W + 60)) - 30;
      const y = ((i * 53.7 + t * 620) % (CONFIG.barricadeY + 40)) + 20;
      ctx.moveTo(x, y); ctx.lineTo(x - 5, y + 16);
    }
    ctx.stroke();
    ctx.restore();
  } else if (id === 'blackout') {
    const g = ctx.createLinearGradient(0, CONFIG.fieldTop, 0, CONFIG.barricadeY - 60);
    g.addColorStop(0, 'rgba(8,6,24,0.78)'); g.addColorStop(0.55, 'rgba(8,6,24,0.45)'); g.addColorStop(1, 'rgba(8,6,24,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, CONFIG.fieldTop - 40, W, CONFIG.barricadeY - CONFIG.fieldTop - 20);
  } else if (id === 'windy') {
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 2; ctx.lineCap = 'round';
    for (let i = 0; i < 7; i++) {
      const y = CONFIG.fieldTop + 60 + i * 90 + Math.sin(t + i) * 10;
      const x = ((i * 173 + t * 260) % (W + 200)) - 100;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + 40, y - 8, x + 80, y); ctx.stroke();
    }
    ctx.restore();
  } else if (id === 'festival') {
    for (let i = 0; i < 14; i++) {
      const x = (i * 41.3 + Math.sin(t + i) * 12) % W;
      const y = ((i * 77.1 + t * 50) % (CONFIG.barricadeY - CONFIG.fieldTop)) + CONFIG.fieldTop;
      ctx.fillStyle = ['#ff8fb4', '#ffd84d', '#8fd0ff', '#b6f09c'][i % 4];
      ctx.save(); ctx.translate(x, y); ctx.rotate(t * 2 + i); ctx.fillRect(-3, -1.5, 6, 3); ctx.restore();
    }
  }
}

/** 우리집 꾸미기: 테마 색·전구줄·소품·문패 (능력치 없음, 예쁘게!) */
function drawDecor(ctx: Ctx, game: Game, t: number): void {
  const d = game.decor;
  if (!d) return;
  const y = CONFIG.barricadeY - 6;
  const th = THEMES.find((x) => x.id === d.theme);
  if (th && th.id !== 'wood') {
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.globalAlpha = 0.45;
    ctx.fillStyle = th.wall;
    ctx.fillRect(0, y - 34, W, 88);
    ctx.restore();
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = th.glow;
    ctx.fillRect(0, y - 34, W, 88);
    ctx.restore();
    ctx.fillStyle = th.trim;
    ctx.fillRect(0, y - 36, W, 4);
  }
  // 전구줄 / 깃발 / 하트 줄
  const gl = GARLANDS.find((x) => x.id === d.garland);
  if (gl && gl.colors.length) {
    const sag = (x: number): number => y - 44 + Math.sin((x / W) * Math.PI * 3) ** 2 * 16;
    ctx.strokeStyle = 'rgba(60,40,40,0.7)'; ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let x = 0; x <= W; x += 6) (x ? ctx.lineTo(x, sag(x)) : ctx.moveTo(x, sag(x)));
    ctx.stroke();
    const n = 16;
    for (let i = 0; i < n; i++) {
      const x = ((i + 0.5) / n) * W;
      const yy = sag(x);
      const col = gl.colors[i % gl.colors.length];
      if (gl.id === 'lights') {
        const on = 0.6 + 0.4 * Math.sin(t * 3 + i * 1.7);
        ctx.save(); ctx.globalAlpha = on * 0.5; ellipse(ctx, x, yy + 6, 9, 9, col); ctx.restore();
        ellipse(ctx, x, yy + 6, 4, 5.5, col);
      } else if (gl.id === 'flags') {
        ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(x - 8, yy); ctx.lineTo(x + 8, yy); ctx.lineTo(x, yy + 14); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = OUT; ctx.lineWidth = 1; ctx.stroke();
      } else {
        text(ctx, '♥', x, yy + 6 + Math.sin(t * 2 + i) * 1.5, 13, col, 'center', false);
      }
    }
  }
  // 소품
  d.slots.forEach((id, i) => {
    if (!id) return;
    const it = DECOR.find((x) => x.id === id);
    if (!it) return;
    const x = W * DECOR_SLOTS[i];
    const art = getWorld(`decor-${id}`);
    const bob = Math.sin(t * 2 + i) * 1.5;
    if (art) { const h = 40; const w = (art.naturalWidth / art.naturalHeight) * h; ctx.drawImage(art, x - w / 2, y - 26 - h + bob, w, h); }
    else text(ctx, it.icon, x, y - 46 + bob, 26, '#fff', 'center', false);
  });
  // 문패
  if (d.plate) {
    ctx.font = `bold 12px ${FONT}`;
    const tw = ctx.measureText(d.plate).width + 22;
    const px = W / 2 - tw / 2;
    const py = y - 2;
    roundRect(ctx, px, py, tw, 20, 6);
    ctx.fillStyle = th?.trim ?? '#b98a55'; ctx.fill();
    ctx.strokeStyle = OUT; ctx.lineWidth = 2; ctx.stroke();
    text(ctx, d.plate, W / 2, py + 10, 12, '#fffaf0', 'center', false);
  }
}

/** 우리집 방어선 꾸미기(단계별) + 장난감 포탑. 그림 파일(base-tier-N, turret-ID)이 있으면 그걸 쓴다 */
function drawBase(ctx: Ctx, game: Game, t: number): void {
  const tier = game.base.wall;
  const y = CONFIG.barricadeY - 6;
  const tierArt = tier > 0 ? getWorld(`base-tier-${tier}`) : null;
  if (tierArt) {
    // 그림은 drawBarricade 에서 바리케이드 대신 그린다
  } else if (tier > 0) {
    // 1+: 양 끝 골판지 상자 더미
    const box = (x: number, by: number, w: number, h: number): void => {
      roundRect(ctx, x, by, w, h, 3); ctx.fillStyle = '#c8955a'; ctx.fill(); ctx.strokeStyle = OUT; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = '#e0b47c'; ctx.fillRect(x + 3, by + 3, w - 6, 7);
      ctx.strokeStyle = 'rgba(90,50,20,0.5)'; ctx.beginPath(); ctx.moveTo(x + w / 2, by + 3); ctx.lineTo(x + w / 2, by + h - 3); ctx.stroke();
    };
    if (tier < 3) { box(2, y - 30, 46, 40); box(10, y - 62, 34, 32); box(W - 48, y - 30, 46, 40); box(W - 44, y - 62, 34, 32); }
    // 2+: 스크래처 기둥
    if (tier >= 2) {
      for (const x of [W * 0.3, W * 0.7]) {
        roundRect(ctx, x - 9, y - 40, 18, 56, 4); ctx.fillStyle = '#d9b57c'; ctx.fill(); ctx.strokeStyle = OUT; ctx.lineWidth = 2; ctx.stroke();
        ctx.strokeStyle = 'rgba(120,80,30,0.6)'; ctx.lineWidth = 1.5;
        for (let k = 0; k < 7; k++) { ctx.beginPath(); ctx.moveTo(x - 9, y - 36 + k * 7); ctx.lineTo(x + 9, y - 33 + k * 7); ctx.stroke(); }
        ellipse(ctx, x, y - 42, 14, 5, '#8fd0ff');
      }
    }
    // 3+: 양쪽 캣타워 망루 (4+는 2층, 5는 깃발)
    if (tier >= 3) {
      const tower = (x: number, dir: number): void => {
        const top = y - (tier >= 4 ? 150 : 105);
        ctx.fillStyle = '#e3c493'; ctx.strokeStyle = OUT; ctx.lineWidth = 2;
        roundRect(ctx, x - 7, top + 10, 14, y + 20 - top - 10, 3); ctx.fill(); ctx.stroke();
        const plat = (py: number, w: number): void => { roundRect(ctx, x - w / 2, py, w, 10, 5); ctx.fillStyle = '#9b7bd0'; ctx.fill(); ctx.stroke(); };
        plat(y - 40, 62);
        plat(top + 6, 56);
        if (tier >= 4) plat(y - 92, 50);
        // 꼭대기 집
        roundRect(ctx, x - 20, top - 22, 40, 30, 8); ctx.fillStyle = '#f2a5c0'; ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#3b2228'; ctx.beginPath(); ctx.ellipse(x, top - 4, 8, 9, 0, Math.PI, 0); ctx.fill();
        if (tier >= 5) {
          ctx.strokeStyle = OUT; ctx.beginPath(); ctx.moveTo(x, top - 22); ctx.lineTo(x, top - 52); ctx.stroke();
          ctx.fillStyle = '#ffd84d'; ctx.beginPath(); ctx.moveTo(x, top - 52); ctx.lineTo(x + dir * (22 + Math.sin(t * 4) * 3), top - 45); ctx.lineTo(x, top - 38); ctx.closePath(); ctx.fill(); ctx.stroke();
          text(ctx, '🐾', x + dir * 9, top - 45, 9, '#3b2228', 'center', false);
        }
      };
      tower(26, 1);
      tower(W - 26, -1);
      if (tier >= 4) {
        // 해먹 다리
        ctx.strokeStyle = '#c98a5a'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(50, y - 96); ctx.quadraticCurveTo(W / 2, y - 60, W - 50, y - 96); ctx.stroke();
        ctx.setLineDash([3, 6]); ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(50, y - 90); ctx.quadraticCurveTo(W / 2, y - 54, W - 50, y - 90); ctx.stroke();
        ctx.setLineDash([]);
      }
    }
  }
  drawDecor(ctx, game, t);
  // 장난감 포탑
  for (const td of TURRETS) {
    const lv = game.base[td.id];
    if (lv <= 0) continue;
    const x = W * td.x;
    const by = CONFIG.barricadeY - 50;
    const art = getWorld(`turret-${td.id}`);
    const fl = game.turretFlash[td.id];
    const sc = 1 + fl * 0.6;
    if (art) {
      const h = 58 * sc;
      const w = (art.naturalWidth / art.naturalHeight) * h;
      ctx.drawImage(art, x - w / 2, by + 10 - h, w, h);
    } else {
      roundRect(ctx, x - 20, by - 6, 40, 18, 7); ctx.fillStyle = '#7b5ab8'; ctx.fill(); ctx.strokeStyle = OUT; ctx.lineWidth = 2; ctx.stroke();
      ctx.beginPath(); ctx.arc(x, by - 18, 17 * sc, 0, Math.PI * 2); ctx.fillStyle = '#fff3fa'; ctx.fill(); ctx.stroke();
      text(ctx, td.icon, x, by - 18, 20 * sc, '#fff', 'center', false);
    }
    text(ctx, `Lv${lv}`, x, by + 4, 10, '#fff7d0');
  }
}

function drawBarricade(ctx: Ctx, game: Game, t: number): void {
  const ratio = game.hp / game.maxHp;
  const y = CONFIG.barricadeY - 6;
  const items = ['cushion', 'box', 'books', 'cushion', 'box', 'cushion', 'books', 'box', 'cushion'];
  const w = W / items.length;
  ctx.save();
  if (game.hitFlash > 0) ctx.translate((Math.random() - 0.5) * 3, 0);
  const tierBar = game.base.wall > 0 ? getWorld(`base-tier-${game.base.wall}`) : null;
  const bar = tierBar ?? getWorld(ratio > 0.6 ? 'barricade-0' : ratio > 0.3 ? 'barricade-1' : 'barricade-2');
  if (bar) {
    ctx.fillStyle = 'rgba(40,20,20,0.3)';
    ctx.fillRect(0, y + 44, W, 14);
    const bw = W + 16;
    const bh = (bw * bar.naturalHeight) / bar.naturalWidth;
    ctx.drawImage(bar, -8, y + 54 - bh, bw, bh);
    if (game.hitFlash > 0) { ctx.globalCompositeOperation = 'source-atop'; ctx.fillStyle = 'rgba(255,60,60,0.25)'; ctx.fillRect(0, y + 54 - bh, W, bh); }
    ctx.restore();
    return;
  }
  // 바리케이드 그림자
  ctx.fillStyle = 'rgba(40,20,20,0.3)';
  ctx.fillRect(0, y + 44, W, 14);
  items.forEach((kind, i) => {
    const x = i * w;
    const jitter = Math.sin(i * 7.3) * 4;
    if (kind === 'cushion') {
      const col = ['#ff9fb7', '#a6d8ff', '#ffe08a'][i % 3];
      roundRect(ctx, x + 1, y - 6 + jitter, w - 2, 58, 20);
      const g = ctx.createLinearGradient(0, y - 6 + jitter, 0, y + 52 + jitter);
      g.addColorStop(0, shadeHex(col, 0.35)); g.addColorStop(0.5, col); g.addColorStop(1, shadeHex(col, -0.25));
      ctx.fillStyle = g; ctx.fill();
      ctx.strokeStyle = OUT; ctx.lineWidth = 2.5; ctx.stroke();
      ctx.setLineDash([4, 4]);
      roundRect(ctx, x + 7, y + 1 + jitter, w - 14, 44, 14);
      ctx.strokeStyle = shadeHex(col, -0.35); ctx.lineWidth = 1.5; ctx.stroke();
      ctx.setLineDash([]);
      vellipse(ctx, x + w / 2, y + 23 + jitter, 6, 6, col);
      ctx.fillStyle = '#ffffffaa';
      ctx.beginPath(); ctx.ellipse(x + 16, y + 4 + jitter, 10, 4, -0.3, 0, Math.PI * 2); ctx.fill();
    } else if (kind === 'box') {
      const top = y - 16 + jitter;
      roundRect(ctx, x + 2, top, w - 4, 68, 3);
      const g = ctx.createLinearGradient(x, 0, x + w, 0);
      g.addColorStop(0, '#d9a46a'); g.addColorStop(1, '#a8743f');
      ctx.fillStyle = g; ctx.fill();
      ctx.strokeStyle = OUT; ctx.lineWidth = 2.5; ctx.stroke();
      ctx.fillStyle = '#e6b882';
      ctx.fillRect(x + 4, top + 2, w - 8, 12);
      ctx.fillStyle = 'rgba(255,240,200,0.8)';
      ctx.fillRect(x + w / 2 - 5, top, 10, 68);
      ctx.strokeStyle = 'rgba(90,50,20,0.5)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x + 4, top + 14); ctx.lineTo(x + w - 4, top + 14); ctx.stroke();
      ctx.fillStyle = 'rgba(90,50,20,0.55)';
      ctx.font = `bold 10px ${FONT}`; ctx.textAlign = 'center';
      ctx.fillText('냥', x + w / 2 + 14, top + 46);
      ctx.beginPath(); ctx.arc(x + w / 2 - 15, top + 42, 4, 0, Math.PI * 2); ctx.fill();
      for (const [dx, dy] of [[-4, -5], [0, -7], [4, -5]]) { ctx.beginPath(); ctx.arc(x + w / 2 - 15 + dx, top + 42 + dy, 1.8, 0, Math.PI * 2); ctx.fill(); }
    } else {
      ['#6aa0ff', '#ff7a7a', '#7ad99a'].forEach((c, j) => {
        const by = y + 34 - j * 17 + jitter;
        roundRect(ctx, x + 3 + j * 2, by, w - 8 - j * 3, 17, 3);
        const g = ctx.createLinearGradient(0, by, 0, by + 17);
        g.addColorStop(0, shadeHex(c, 0.3)); g.addColorStop(1, shadeHex(c, -0.2));
        ctx.fillStyle = g; ctx.fill();
        ctx.strokeStyle = OUT; ctx.lineWidth = 2; ctx.stroke();
        ctx.fillStyle = '#fff6e0';
        ctx.fillRect(x + w - 12 - j * 3, by + 2, 4, 13);
        ctx.fillStyle = 'rgba(255,255,255,0.55)';
        ctx.fillRect(x + 8 + j * 2, by + 6, 20, 3);
      });
    }
  });
  if (game.squad.some((m) => m.level > 0 && m.weapon.kind === 'guard')) {
    for (const px of [W * 0.25, W * 0.5, W * 0.75]) {
      roundRect(ctx, px - 11, y - 34, 22, 84, 5);
      ctx.fillStyle = '#3b2228'; ctx.fill();
      roundRect(ctx, px - 9, y - 32, 18, 80, 4);
      ctx.fillStyle = '#e2c38f'; ctx.fill();
      ctx.strokeStyle = '#b8935a';
      ctx.lineWidth = 1.5;
      for (let yy = y - 28; yy < y + 46; yy += 5) { ctx.beginPath(); ctx.moveTo(px - 9, yy); ctx.lineTo(px + 9, yy + 2); ctx.stroke(); }
      ellipse(ctx, px, y - 36, 14, 6, '#3b2228');
      ellipse(ctx, px, y - 37, 12, 4.5, '#9fd8a0');
    }
  }
  // 손상 표시
  if (ratio < 0.6) {
    ctx.strokeStyle = 'rgba(60,30,20,0.55)';
    ctx.lineWidth = 2;
    const n = Math.round((0.6 - ratio) * 20);
    for (let i = 0; i < n; i++) {
      const x = (i * 97) % W + 10;
      ctx.beginPath(); ctx.moveTo(x, y + 4); ctx.lineTo(x + 8, y + 18); ctx.lineTo(x + 2, y + 30); ctx.stroke();
    }
  }
  if (game.hitFlash > 0) { ctx.fillStyle = 'rgba(255,60,60,0.25)'; ctx.fillRect(0, y - 14, W, 66); }
  ctx.restore();
  void t;
}

// ───────────────────────── 적 (위에서 본 모습, 아래로 이동) ─────────────────────────

// 적 그림을 애니메이션 프레임별로 한 번만 만화 스타일로 그려두고 재사용한다
const enemySprites = new Map<string, { c: HTMLCanvasElement; box: { x: number; y: number; w: number; h: number } }>();
/**
 * 적 그림을 구워 둘 해상도. 화면 배율에서 한 번만 정한다.
 * (예전엔 그리는 순간의 확대율로 정해서, 맞고 찌그러질 때마다 새 그림을 굽느라 버벅였다)
 */
let spriteK = 2;
export function setSpriteScale(pxPerUnit: number): void {
  const k = Math.min(4, Math.max(1, Math.round(pxPerUnit * 2) / 2));
  if (k !== spriteK) { spriteK = k; for (const sp of enemySprites.values()) releaseCanvas(sp.c); enemySprites.clear(); }
  if (k !== textK) {
    textK = k;
    clearTextCache(); releaseAll(faceCache); releaseAll(shadowCache); releaseAll(markCache);
    for (const m of scaledCache.values()) releaseAll(m);
    scaledCache.clear();
  }
}

/** 전투 시작 전에 이번 판 적 그림을 미리 구워 둔다 (시작하자마자 버벅이지 않게) */
export function prewarmEnemies(ctx: Ctx, defs: EnemyDef[]): void {
  for (const d of defs) {
    for (let f = 0; f < 6; f++) { enemySprite(ctx, d, f); enemySprite(ctx, d, f, true); }
    if (getWorld(`enemy-${d.look ?? d.id}-b`)) { enemySprite(ctx, d, 6, false, 'b'); enemySprite(ctx, d, 6, true, 'b'); }
    if (getWorld(`enemy-${d.look ?? d.id}-ko`)) enemySprite(ctx, d, 6, false, 'ko');
    enemySprite(ctx, d, 0, 'white');
  }
}

/** tint: false/true(맞음, 붉게) 또는 'white'(쓰러지는 순간 하얗게). variant: 걷기 2번째 동작('b'), 쓰러짐('ko') */
function enemySprite(_ctx: Ctx, d: EnemyDef, frame: number, tint: boolean | 'white' = false, variant: '' | 'b' | 'ko' | 'aim' | 'rage' | 'atk' = '') {
  const k = spriteK;
  const art = (variant && getWorld(`enemy-${d.look ?? d.id}-${variant}`)) || getWorld(`enemy-${d.look ?? d.id}`);
  const key = `${d.id}:${frame}:${k}:${tint === 'white' ? 2 : tint ? 1 : 0}:${art ? 1 : 0}:${variant}`;
  let sp = enemySprites.get(key);
  if (sp) return sp;
  const s = d.size;
  if (art) {
    // 일러스트 적: 프레임마다 뒤뚱뒤뚱(기울기+통통 튐)을 구워 둔다
    const h = s * (d.boss ? 3.6 : d.flying ? 3.4 : 3.3);
    const w = (h * art.naturalWidth) / art.naturalHeight;
    const pad = s * 0.6;
    const foot = s * 1.15;
    const box = { x: -w / 2 - pad, y: foot - h - pad, w: w + pad * 2, h: h + pad * 2 };
    const c = document.createElement('canvas');
    c.width = Math.ceil(box.w * k);
    c.height = Math.ceil(box.h * k);
    const cc = get2d(c);
    cc.imageSmoothingQuality = 'high';
    cc.setTransform(k, 0, 0, k, -box.x * k, -box.y * k);
    const ph = frame >= 6 ? 0 : (frame / 6) * Math.PI * 2;
    if (d.flying) {
      cc.translate(0, Math.sin(ph) * s * 0.18);
    } else {
      cc.translate(0, foot);
      cc.rotate(Math.sin(ph) * 0.09);
      cc.scale(1 + Math.abs(Math.cos(ph)) * 0.03, 1 - Math.abs(Math.cos(ph)) * 0.04 + Math.abs(Math.sin(ph)) * 0.03);
      cc.translate(0, -foot);
    }
    cc.drawImage(art, -w / 2, foot - h, w, h);
    if (tint) {
      cc.setTransform(1, 0, 0, 1, 0, 0);
      cc.globalCompositeOperation = 'source-atop';
      cc.fillStyle = tint === 'white' ? 'rgba(255,255,255,0.92)' : 'rgba(255,70,60,0.55)';
      cc.fillRect(0, 0, c.width, c.height);
      cc.globalCompositeOperation = 'source-over';
    }
    sp = { c, box };
    enemySprites.set(key, sp);
    return sp;
  }
  const box = { x: -s * 2.4, y: -s * 2.5, w: s * 4.8, h: s * 5.1 };
  const c = document.createElement('canvas');
  c.width = Math.ceil(box.w * k + 8);
  c.height = Math.ceil(box.h * k + 8);
  const cc = get2d(c);
  cc.setTransform(k, 0, 0, k, -box.x * k, -box.y * k);
  const period = (Math.PI * 2) / Math.max(1, d.speed / 4);
  const t = frame >= 6 ? 0 : (frame / 6) * period;
  drawToon(cc, 'enemy-build', box, (g) => drawEnemyBody(g, d, t, frame < 6), { width: Math.max(1.1, s * 0.09), outline: '#2b1a22' });
  if (tint) {
    // 맞았을 때: 붉게 빛나는 버전
    cc.setTransform(1, 0, 0, 1, 0, 0);
    cc.globalCompositeOperation = 'source-atop';
    cc.fillStyle = tint === 'white' ? 'rgba(255,255,255,0.92)' : 'rgba(255,70,60,0.62)';
    cc.fillRect(0, 0, c.width, c.height);
    cc.globalCompositeOperation = 'lighter';
    cc.fillStyle = 'rgba(255,200,120,0.18)';
    cc.fillRect(0, 0, c.width, c.height);
    cc.globalCompositeOperation = 'source-over';
  }
  sp = { c, box: { x: box.x, y: box.y, w: c.width / k, h: c.height / k } };
  enemySprites.set(key, sp);
  return sp;
}

function drawEnemyBody(ctx: Ctx, d: EnemyDef, t: number, moving: boolean): void {
  const s = d.size;
  const leg = moving ? Math.sin(t * (d.speed / 4)) : 0;
  // 그림이 없을 때 새 적은 비슷한 적 모양으로
  const shape = ({
    fly: 'mosquito', shieldmouse: 'mouse', roachgen: 'roach', spiderqueen: 'spider', slug: 'mouse', centipede: 'roach', pigeon: 'mosquito', wasp: 'mosquito',
    mole: 'mouse', frog: 'spider', goldmouse: 'mouse', beetle: 'roach', toadking: 'spider', crowboss: 'mosquito', ratemperor: 'ratking',
  } as Record<string, string>)[d.id] ?? d.id;

  switch (shape) {
    case 'mouse':
    case 'ratking': {
      ctx.strokeStyle = d.accent;
      ctx.lineWidth = s * 0.13;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, -s * 0.9);
      ctx.quadraticCurveTo(Math.sin(t * 5) * s * 0.8, -s * 1.6, Math.sin(t * 5 + 1) * s * 0.4, -s * 2.1);
      ctx.stroke();
      for (const dx of [-1, 1]) {
        vellipse(ctx, dx * s * 0.55, -s * 0.3 + leg * dx * 3, s * 0.18, s * 0.12, d.accent);
        vellipse(ctx, dx * s * 0.5, s * 0.45 - leg * dx * 3, s * 0.16, s * 0.11, d.accent);
      }
      vellipse(ctx, 0, 0, s * 0.68, s * 0.95, d.color);
      vellipse(ctx, -s * 0.45, s * 0.45, s * 0.34, s * 0.34, d.color);
      vellipse(ctx, s * 0.45, s * 0.45, s * 0.34, s * 0.34, d.color);
      vellipse(ctx, -s * 0.45, s * 0.45, s * 0.22, s * 0.22, d.accent);
      vellipse(ctx, s * 0.45, s * 0.45, s * 0.22, s * 0.22, d.accent);
      vellipse(ctx, 0, s * 0.8, s * 0.42, s * 0.48, d.color);
      vellipse(ctx, -s * 0.17, s * 0.85, s * 0.09, s * 0.11, '#1e1420');
      vellipse(ctx, s * 0.17, s * 0.85, s * 0.09, s * 0.11, '#1e1420');
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(-s * 0.14, s * 0.81, s * 0.035, 0, Math.PI * 2); ctx.arc(s * 0.2, s * 0.81, s * 0.035, 0, Math.PI * 2); ctx.fill();
      vellipse(ctx, 0, s * 1.22, s * 0.1, s * 0.08, '#ff6f91');
      ctx.strokeStyle = '#5558';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-s * 0.12, s * 1.15); ctx.lineTo(-s * 0.6, s * 1.25);
      ctx.moveTo(s * 0.12, s * 1.15); ctx.lineTo(s * 0.6, s * 1.25);
      ctx.stroke();
      if (d.id === 'ratking') {
        ctx.fillStyle = '#ffd84d';
        const cy = s * 0.42;
        ctx.beginPath();
        ctx.moveTo(-s * 0.35, cy); ctx.lineTo(-s * 0.4, cy - s * 0.35); ctx.lineTo(-s * 0.18, cy - s * 0.15);
        ctx.lineTo(0, cy - s * 0.45); ctx.lineTo(s * 0.18, cy - s * 0.15); ctx.lineTo(s * 0.4, cy - s * 0.35);
        ctx.lineTo(s * 0.35, cy); ctx.closePath(); ctx.fill();
        vcircle(ctx, 0, cy - s * 0.12, s * 0.06, '#e8384f');
        ctx.strokeStyle = '#1e1420';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(-s * 0.3, s * 0.68); ctx.lineTo(-s * 0.08, s * 0.76);
        ctx.moveTo(s * 0.3, s * 0.68); ctx.lineTo(s * 0.08, s * 0.76);
        ctx.stroke();
      }
      break;
    }
    case 'roach': {
      ctx.strokeStyle = d.accent;
      ctx.lineWidth = 1.6;
      for (let i = -1; i <= 1; i++) {
        for (const dx of [-1, 1]) {
          const ph = leg * (i % 2 ? 1 : -1) * dx * 4;
          ctx.beginPath(); ctx.moveTo(dx * s * 0.4, i * s * 0.4); ctx.lineTo(dx * s * 1.0, i * s * 0.55 + ph); ctx.stroke();
        }
      }
      vellipse(ctx, 0, 0, s * 0.62, s * 1.05, d.color);
      ctx.beginPath(); ctx.moveTo(0, -s * 0.95); ctx.lineTo(0, s * 0.5); ctx.stroke();
      vellipse(ctx, 0, s * 0.85, s * 0.36, s * 0.3, d.accent);
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.beginPath(); ctx.ellipse(-s * 0.25, -s * 0.35, s * 0.12, s * 0.45, 0.2, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-s * 0.15, s * 1.05); ctx.quadraticCurveTo(-s * 0.9, s * 1.6, -s * (0.8 + Math.sin(t * 9) * 0.2), s * 2.2);
      ctx.moveTo(s * 0.15, s * 1.05); ctx.quadraticCurveTo(s * 0.9, s * 1.6, s * (0.8 + Math.cos(t * 9) * 0.2), s * 2.2);
      ctx.stroke();
      break;
    }
    case 'ant': {
      ctx.strokeStyle = d.color;
      ctx.lineWidth = 1.4;
      for (let i = -1; i <= 1; i++) {
        for (const dx of [-1, 1]) {
          ctx.beginPath(); ctx.moveTo(0, i * s * 0.25); ctx.lineTo(dx * s * 1.0, i * s * 0.5 + leg * dx * 2); ctx.stroke();
        }
      }
      vcircle(ctx, 0, -s * 0.75, s * 0.58, d.color);
      vcircle(ctx, 0, 0, s * 0.36, d.color);
      vcircle(ctx, 0, s * 0.68, s * 0.46, d.color);
      ctx.beginPath();
      ctx.moveTo(-s * 0.2, s * 1.0); ctx.lineTo(-s * 0.6, s * 1.6);
      ctx.moveTo(s * 0.2, s * 1.0); ctx.lineTo(s * 0.6, s * 1.6);
      ctx.stroke();
      vcircle(ctx, 0, -s * 0.85, s * 0.17, d.accent);
      break;
    }
    case 'mosquito': {
      const flap = Math.sin(t * 50) * 0.35;
      ctx.fillStyle = 'rgba(220,240,255,0.65)';
      ctx.beginPath(); ctx.ellipse(-s * 0.8, -s * 0.1, s * 0.85, s * 0.32, -0.3 + flap, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(s * 0.8, -s * 0.1, s * 0.85, s * 0.32, 0.3 - flap, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = d.color;
      ctx.lineWidth = 1;
      for (const dx of [-1, 1]) for (let i = 0; i < 3; i++) {
        ctx.beginPath(); ctx.moveTo(0, -s * 0.2 + i * s * 0.2); ctx.lineTo(dx * s * 1.1, -s * 0.6 + i * s * 0.7); ctx.stroke();
      }
      vellipse(ctx, 0, -s * 0.5, s * 0.22, s * 0.75, d.color);
      ctx.strokeStyle = d.accent; ctx.lineWidth = 1.5;
      for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(-s * 0.2, -s * 0.9 + i * s * 0.25); ctx.lineTo(s * 0.2, -s * 0.9 + i * s * 0.25); ctx.stroke(); }
      vcircle(ctx, 0, s * 0.35, s * 0.3, d.color);
      vcircle(ctx, -s * 0.12, s * 0.42, s * 0.1, '#e05b5b');
      vcircle(ctx, s * 0.12, s * 0.42, s * 0.1, '#e05b5b');
      ctx.strokeStyle = '#2a2030'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(0, s * 0.6); ctx.lineTo(0, s * 1.5); ctx.stroke();
      break;
    }
    case 'spider': {
      ctx.strokeStyle = d.color;
      ctx.lineWidth = 2.2;
      for (let i = 0; i < 4; i++) {
        for (const dx of [-1, 1]) {
          const a = (-0.6 + i * 0.42) + (moving ? Math.sin(t * 10 + i) * 0.12 : 0);
          const kx = Math.cos(a) * s * 1.0 * dx;
          const ky = Math.sin(a) * s * 1.0;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(kx, ky - s * 0.3);
          ctx.lineTo(kx * 1.6, ky * 1.5 + s * 0.2);
          ctx.stroke();
        }
      }
      vcircle(ctx, 0, -s * 0.55, s * 0.75, d.color);
      vcircle(ctx, 0, -s * 0.6, s * 0.3, d.accent);
      ctx.fillStyle = 'rgba(255,255,255,0.4)';
      ctx.beginPath(); ctx.ellipse(-s * 0.3, -s * 0.85, s * 0.18, s * 0.1, -0.5, 0, Math.PI * 2); ctx.fill();
      vcircle(ctx, 0, s * 0.35, s * 0.48, d.color);
      for (const [ex, ey] of [[-0.18, 0.55], [0.18, 0.55], [-0.3, 0.42], [0.3, 0.42]] as const) vcircle(ctx, s * ex, s * ey, s * 0.08, '#ff5f6d');
      break;
    }
  }
}


const shadowCache = new Map<number, HTMLCanvasElement>();
/** 발밑 그림자 (크기별로 한 번만) */
function shadowSprite(s: number): HTMLCanvasElement {
  const key = Math.round(s * textK);
  let c = shadowCache.get(key);
  if (!c) {
    c = document.createElement('canvas');
    c.width = Math.ceil(s * 1.8 * textK) + 2;
    c.height = Math.ceil(s * 0.9 * textK) + 2;
    const cc = get2d(c);
    cc.fillStyle = 'rgba(40,20,10,0.22)';
    cc.beginPath(); cc.ellipse(c.width / 2, c.height / 2, c.width / 2 - 1, c.height / 2 - 1, 0, 0, Math.PI * 2); cc.fill();
    shadowCache.set(key, c);
  }
  return c;
}

/** 적 그림자만 그린다. 떼로 나올 때 그림자를 먼저 한꺼번에 깔면 그래픽 장치가 그림을 덜 바꿔 끼워 훨씬 빠르다 (서바이버) */
export function drawEnemyShadow(ctx: Ctx, e: Enemy, k = 1): void {
  const s = e.def.size * k * (e.def.boss ? 1 : Math.min(1.3, Math.pow(e.worth ?? 1, 0.2)));
  ctx.drawImage(shadowSprite(e.def.size), e.x + (e.def.flying ? 6 * k : 0) - s * 0.9, e.y + (e.def.flying ? s * 1.4 : s * 0.4) - s * 0.45, s * 1.8, s * 0.9);
}
/** 적 상태 표시(기절 별 · 느려짐 고리와 하트): 움직임을 몇 단계로 나눠 한 장씩 구워 둔다. 떼로 나올 때 적마다 여러 번 그리던 것을 한 번으로 줄인다 */
const markCache = new Map<string, HTMLCanvasElement>();
const MARK_N = 12;
function markSprite(kind: 'stun' | 'slow', s: number, i: number): HTMLCanvasElement | null {
  const key = `${kind}:${s}:${i}:${textK}`;
  let c = markCache.get(key);
  if (c) return c;
  const font = `bold 10px ${FONT}`;
  if (kind === 'stun' && document.fonts && !document.fonts.check(font)) return null;
  c = document.createElement('canvas');
  c.width = Math.ceil((s * 2.4 + 30) * textK); c.height = Math.ceil((s * 3.2 + 30) * textK);
  const g = get2d(c), p = (i / MARK_N) * Math.PI * 2;
  g.scale(textK, textK); g.translate(s * 1.2 + 15, s * 2 + 15);
  if (kind === 'stun') {
    g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#ffe14d';
    for (let k = 0; k < 3; k++) { const a = p / 3 + (k * Math.PI * 2) / 3; g.fillText('★', Math.cos(a) * s * 0.9, -s * 1.2 + Math.sin(a) * 4); }
  } else {
    g.globalAlpha = 0.55; g.strokeStyle = '#9fe3ff'; g.lineWidth = 2.5;
    g.beginPath(); g.ellipse(0, s * 0.4, s * 1.1, s * 0.4, 0, 0, Math.PI * 2); g.stroke();
    g.globalAlpha = 1; heart(g, Math.sin(p) * s * 0.6, -s * 1.5, 9);
  }
  markCache.set(key, c);
  return c;
}
function drawMark(ctx: Ctx, kind: 'stun' | 'slow', e: Enemy, turn: number): void {
  const s = e.def.size, k = turn / (Math.PI * 2), c = markSprite(kind, s, Math.floor((k - Math.floor(k)) * MARK_N) % MARK_N);
  if (c) ctx.drawImage(c, e.x - s * 1.2 - 15, e.y - s * 2 - 15, c.width / textK, c.height / textK);
}

export function drawEnemy(ctx: Ctx, e: Enemy, shadow = true): void {
  const d = e.def;
  const s = d.size;
  const t = e.animT;
  const moving = !e.attacking && e.stunT <= 0;
  ctx.save();
  ctx.translate(e.x, e.y);
  // 여러 마리 몫을 담은 적은 조금 더 크게 (최대 1.3배)
  const big = d.boss ? 1 : Math.min(1.3, Math.pow(e.worth ?? 1, 0.2));
  if (big > 1.01) ctx.scale(big, big);
  if (shadow) ctx.drawImage(shadowSprite(s), (d.flying ? 6 : 0) - s * 0.9, (d.flying ? s * 1.4 : s * 0.4) - s * 0.45, s * 1.8, s * 0.9);
  if (e.dead) {
    // 쓰러짐: 하얗게 번쩍 → 톡 부풀었다가 납작해지며 사라짐
    const k = e.deathT / 0.45;
    const ko = !!getWorld(`enemy-${d.look ?? d.id}-ko`);
    const pop = e.deathT < 0.1 ? 1 + (e.deathT / 0.1) * 0.25 : ko ? 1.05 : 1.25 - (k - 0.22) * 0.6;
    ctx.globalAlpha = e.deathT < 0.1 ? 1 : Math.max(0, 1 - Math.max(0, k - (ko ? 0.55 : 0.22)) / (ko ? 0.45 : 0.78));
    ctx.scale(pop, e.deathT < 0.1 || ko ? pop : pop * (1 - k * 0.5));
  }
  if (e.attacking && !e.dead) ctx.translate(0, Math.sin(t * 18) * 2);
  const frame = moving ? Math.floor(((t * (d.speed / 4)) / (Math.PI * 2)) * 6) % 6 : 6;
  if (e.burrowed) {
    // 땅속: 흙더미만 움직인다
    const dirt = getWorld('fx-dirt');
    const wob = Math.sin(t * 10) * 0.08;
    ctx.rotate(wob);
    if (dirt) drawContain(ctx, dirt, 0, 0, s * 2.6);
    else ellipse(ctx, 0, 0, s, s * 0.5, '#8a6040');
    ctx.restore();
    return;
  }
  if (d.hop && !e.dead) ctx.translate(0, -Math.max(0, Math.sin(t * 4)) * s * 1.2);
  if (e.charge && !e.dead) {
    // 돌진 예고: 바리케이드까지 빨간 길을 깔고 몸을 부르르 / 도약: 공중으로
    if (e.charge.phase === 'wind') {
      const k = e.charge.t / 1.1;
      const len = CONFIG.barricadeY - e.y, half = s * 1.1, pulse = Math.abs(Math.sin(t * 12));
      ctx.fillStyle = `rgba(255,50,50,${0.22 + 0.2 * pulse})`;
      ctx.fillRect(-half, 0, half * 2, len);
      ctx.strokeStyle = `rgba(255,40,40,${0.6 + 0.4 * pulse})`;
      ctx.lineWidth = 3;
      ctx.strokeRect(-half, 0, half * 2, len);
      // 아래로 흐르는 화살표 (어디로 달려올지 한눈에)
      ctx.fillStyle = 'rgba(255,235,235,0.85)';
      const off = (t * 160) % 70;
      for (let y = s + off; y < len - 20; y += 70) {
        ctx.beginPath(); ctx.moveTo(-14, y); ctx.lineTo(14, y); ctx.lineTo(0, y + 16); ctx.closePath(); ctx.fill();
      }
      ctx.translate(Math.sin(t * 70) * (3 + k * 4), 0);
    }
    if (e.jumpH) ctx.translate(0, -e.jumpH);
  }
  if (!e.dead) {
    // 맞는 순간 찌그러졌다 펴짐 + 밀려날 땐 뒤로 젖혀짐
    const hk = Math.max(0, e.hitFlash / 0.12);
    const lean = Math.min(0.35, (e.kbV ?? 0) / 600);
    ctx.translate(0, s * 0.6);
    ctx.rotate((e.uid % 2 ? 1 : -1) * lean);
    ctx.scale(1 + hk * 0.16, 1 - hk * 0.12);
    ctx.translate(0, -s * 0.6);
  }
  // 걷기: 2번째 동작 그림이 있으면 번갈아, 쓰러질 땐 기절한 그림
  const variant: '' | 'b' | 'ko' | 'aim' | 'rage' | 'atk' = e.dead ? (e.deathT >= 0.1 && getWorld(`enemy-${d.look ?? d.id}-ko`) ? 'ko' : '')
    : e.charge?.phase === 'wind' && getWorld(`enemy-${d.id}-aim`) ? 'aim'
    : e.rage && getWorld(`enemy-${d.id}-rage`) ? 'rage'
    : e.attacking && ATK_ART.has(d.id) && (e.atkTimer / d.atkInterval > 0.7 || e.atkTimer < 0.12) && getWorld(`enemy-${d.id}-atk`) ? 'atk'
    : (e.aim || (e.act && e.act > 0) || (e.attacking && d.range && d.id !== 'slingrat' && e.atkTimer / d.atkInterval > 0.7)) && getWorld(`enemy-${d.id}-aim`) ? 'aim'
    : moving && frame % 6 >= 3 && getWorld(`enemy-${d.look ?? d.id}-b`) ? 'b' : '';
  const spr = enemySprite(ctx, d, variant ? 6 : frame, e.dead ? (e.deathT < 0.1 ? 'white' : false) : e.hitFlash > 0, variant);
  ctx.drawImage(spr.c, spr.box.x, spr.box.y, spr.box.w, spr.box.h);
  ctx.restore();
  if (d.id === 'slingrat' && !e.dead && !getWorld('enemy-slingrat')) {
    // 새총 (Y자 막대 + 고무줄)
    const sx = e.x + s * 0.9, sy = e.y - s * 0.2;
    ctx.strokeStyle = '#6b3f1d'; ctx.lineWidth = 3.5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(sx, sy + 12); ctx.lineTo(sx, sy); ctx.lineTo(sx - 6, sy - 9); ctx.moveTo(sx, sy); ctx.lineTo(sx + 6, sy - 9); ctx.stroke();
    ctx.strokeStyle = '#ff5f5f'; ctx.lineWidth = 1.5;
    const pull = e.attacking ? Math.min(1, e.atkTimer / d.atkInterval) * 7 : 0;
    ctx.beginPath(); ctx.moveTo(sx - 6, sy - 9); ctx.lineTo(sx, sy - 3 + pull); ctx.lineTo(sx + 6, sy - 9); ctx.stroke();
    ctx.lineCap = 'butt';
  }

  if (!e.dead) {
    if (e.stunT > 0) drawMark(ctx, 'stun', e, e.animT * 15); // 별 셋이 120도마다 같은 모양이라 3배로 센다
    if (e.slowT > 0) {
      // 느려짐: 발밑 얼음빛 고리 + 하트
      drawMark(ctx, 'slow', e, e.animT * 4);
    }
    if (e.sleepT && e.sleepT > 0) {
      const k = (e.animT * 0.8) % 1;
      ctx.save(); ctx.globalAlpha = 1 - k;
      text(ctx, 'z', e.x + s * 0.5 + k * 8, e.y - s * 1.3 - k * 16, 10 + k * 6, '#d7c8ff', 'center', false);
      ctx.restore();
    }
    if (e.fearT && e.fearT > 0) text(ctx, '!!', e.x + Math.sin(e.animT * 30) * 2, e.y - s * 1.6, 14, '#ffe08a');
    if (e.markT && e.markT > 0) {
      ctx.save();
      ctx.globalAlpha = 0.85;
      const st = getWorld('fx-stamp');
      if (st) drawContain(ctx, st, e.x, e.y - s * 1.9, 24);
      else pawPrint(ctx, e.x, e.y - s * 1.9, 9, '#ff5a7a');
      ctx.strokeStyle = 'rgba(255,90,122,0.7)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(e.x, e.y + s * 0.4, s * 1.05, s * 0.38, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }
    if (e.weakT && e.weakT > 0) text(ctx, '▼', e.x - s * 0.8, e.y - s * 1.2, 11, '#d8b878');
    if (e.shredT && e.shredT > 0 && (e.def.armor || e.def.boss)) text(ctx, '✂', e.x + s * 0.8, e.y - s * 1.2, 11, '#ff8fb0');
    if (e.pop) {
      ctx.save();
      ctx.globalAlpha = 0.55 + Math.sin(e.animT * 10) * 0.2;
      ctx.strokeStyle = '#cfe8ff'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(e.x, e.y - s * 0.2, s * 0.95, 0, Math.PI * 2); ctx.stroke();
      for (let i = 0; i < 4; i++) circle(ctx, e.x + Math.cos(i * 1.6) * s * 0.6, e.y - s * 0.2 + Math.sin(i * 1.6) * s * 0.6, 2.5, '#ffffff');
      ctx.restore();
    }
    if ((e.kbV ?? 0) > 60) {
      // 밀려나는 중: 발밑 먼지
      ctx.save();
      ctx.globalAlpha = Math.min(0.6, (e.kbV ?? 0) / 400);
      for (let i = 0; i < 3; i++) circle(ctx, e.x + (i - 1) * s * 0.6, e.y + s * 0.6 + i * 2, s * 0.25, '#e8dccb');
      ctx.restore();
    }
    if (e.hp < e.maxHp && !e.def.boss) {
      const w = Math.max(20, s * 1.8);
      ctx.fillStyle = 'rgba(30,15,30,0.6)';
      ctx.fillRect(e.x - w / 2, e.y - s * 1.35 - 5, w, 4);
      ctx.fillStyle = '#ff6b6b';
      ctx.fillRect(e.x - w / 2, e.y - s * 1.35 - 5, (w * e.hp) / e.maxHp, 4);
    }
  }
}

// ───────────────────────── 고양이 부대 ─────────────────────────

/** 전투 뒷모습 키 (고양이 크기 s 대비) */
const BACK_H = 4.2;
/** 공격 포즈 몸집 보정 (같은 시트에서 같은 축척으로 그린 공격 포즈 키 ÷ 뒷모습 키) */
const ATK_SCALE: Record<string, number> = {
  cheese: 1.02, godeungeo: 0.989, huindungi: 0.916, chaos: 1.012, cheesetabby: 1.045, tuxedo: 0.98, samsaek: 1.064, russianblue: 1.18, scottish: 1.056, munchkin: 1.155, persian: 1.091, mainecoon: 0.992, siamese: 1.01, cow: 1.042, americanshort: 1.002, abyssinian: 1.006, norwegian: 1.031, ragdoll: 0.992, bengal: 1.012, sphynx: 1.054,
  bombay: 1.018, havana: 1.064, mau: 1.223, lykoi: 1.08, turkishvan: 1.203, bobtail: 1.01, selkirk: 1.147, devon: 0.935, curl: 1.158, whitemackerel: 1.149,
  britgold: 1.041, pixiebob: 0.95, mustache: 0.975, burmilla: 0.99, manx: 0.997, himalayan: 1.03, toyger: 1.003, snowshoe: 0.985, singapura: 0.98, lioncut: 0.971,
};

function drawSquad(ctx: Ctx, game: Game, t: number): void {
  const order = game.squad.filter((m) => m.level > 0).sort((a, b) => a.y - b.y);
  const crowd = order.length >= 6 ? 0.88 : 1;
  for (const m of order) {
    const mh = m.mishap;
    const sleeping = mh?.kind === 'sleep' || !!m.knockT;
    const s = (m.slot === 0 ? 40 : 33) * crowd;
    // 딴짓 연출: 나비를 따라 좌우로 · 간식 냄새에 뒤로 빠짐
    const mk = mh ? Math.min(1, mh.t / 0.6) * Math.min(1, (mh.dur - mh.t) / 0.5) : 0;
    const mox = mh?.kind === 'butterfly' ? Math.sin(mh.t * 2.6) * 26 * mk : 0;
    const moy = mh?.kind === 'snack' ? 46 * mk : 0;
    const enter = m.enterT / 0.8;
    if (enter > 0) {
      // 합류: 아래에서 폴짝 뛰어 들어오며 반짝
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + t * 3;
        const rr = s * (1.2 + (1 - enter) * 1.4);
        text(ctx, '✦', m.x + Math.cos(a) * rr, m.y - s + Math.sin(a) * rr * 0.6, 12 + enter * 8, '#fff3a0', 'center', false);
      }
      ctx.restore();
    }
    ellipse(ctx, m.x, m.y + 2, s * 1.0, s * 0.3, 'rgba(60,30,10,0.2)');
    if (m.evolved) {
      // 각성한 고양이: 발밑 금빛 오라
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.55 + Math.sin(t * 4 + m.slot) * 0.2;
      const ag = ctx.createRadialGradient(m.x, m.y, 2, m.x, m.y, s * 1.5);
      ag.addColorStop(0, 'rgba(255,220,90,0.9)'); ag.addColorStop(1, 'rgba(255,180,40,0)');
      ctx.fillStyle = ag;
      ctx.beginPath(); ctx.ellipse(m.x, m.y, s * 1.5, s * 0.5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    if (m.wakeFx > 0) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, m.wakeFx);
      const g = ctx.createRadialGradient(m.x, m.y - s, 4, m.x, m.y - s, s * 2.4);
      g.addColorStop(0, 'rgba(255,240,150,0.9)'); g.addColorStop(1, 'rgba(255,240,150,0)');
      ctx.fillStyle = g;
      ctx.fillRect(m.x - s * 2.5, m.y - s * 3.5, s * 5, s * 5);
      ctx.restore();
    }
    if (m.awakeT && m.awakeT > 0 && m.trait) {
      const af = getWorld(m.trait.fx);
      if (af) {
        ctx.save(); ctx.globalAlpha = Math.min(1, m.awakeT) * (0.8 + Math.sin(t * 10) * 0.15);
        const aw = s * 3.6, ah = (aw * af.naturalHeight) / af.naturalWidth;
        ctx.drawImage(af, m.x - aw / 2, m.y - s * 1.2 - ah / 2, aw, ah); ctx.restore();
      }
    }
    ctx.save();
    if (mh?.kind === 'snack') ctx.globalAlpha = 1 - 0.45 * mk;
    ctx.translate(m.x + mox, m.y + moy + (enter > 0 ? -Math.sin((1 - enter) * Math.PI) * 60 + enter * enter * 70 : 0));
    if (sleeping) { ctx.rotate(-0.25 * mk); ctx.scale(1 + 0.08 * mk, 1 - 0.12 * mk); }
    if (enter > 0) ctx.scale(1 - enter * 0.3, 1 + enter * 0.2);
    // 대결 모드 상대 진영: 고양이를 위아래로 뒤집어 아래(전장)를 보게
    if (renderOpts.flipY) ctx.scale(1, -1);
    const atkArt = m.swing > 0.35 || m.ultT > 0 && m.swing > 0.1 ? getWorld(`atk-${m.def.id}`) : null;
    const art = getArt(m.def.id, 'back');
    // 크기는 '키' 기준으로 통일 (모든 뒷모습이 귀~발끝 전신이라 키가 같으면 몸집도 같아 보임)
    const backH = s * BACK_H;
    if (atkArt) {
      // 공격 포즈: 웅크리거나 팔을 든 자세라 고양이마다 몸집 보정값을 곱한다
      const h = backH * (ATK_SCALE[m.def.id] ?? 1);
      const w = (atkArt.naturalWidth / atkArt.naturalHeight) * h;
      ctx.drawImage(atkArt, -w / 2, -h + s * 0.25, w, h);
    } else if (art) {
      const h = backH;
      const w = (art.naturalWidth / art.naturalHeight) * h;
      ctx.scale(1 + m.swing * 0.05, 1 - m.swing * 0.04);
      ctx.drawImage(art, -w / 2, -h + s * 0.25 - m.swing * 5, w, h);
    } else {
      // 공격할 때 살짝 찌그러졌다 펴지는 탄성
      ctx.scale(1 + m.swing * 0.1, 1 - m.swing * 0.08);
      drawCatBackToon(ctx, `sq${m.slot}`, m.def.look, s, t + m.slot, { sleep: sleeping, swing: m.swing });
    }
    ctx.restore();
    if (!sleeping && m.swing > 0.6 && !getWorld(`atk-${m.def.id}`)) {
      const fy = renderOpts.flipY ? m.y + s * 2.6 : m.y - s * 2.6;
      ctx.save();
      ctx.globalAlpha = (m.swing - 0.6) * 2.5;
      const g = ctx.createRadialGradient(m.x + s * 0.3, fy, 2, m.x + s * 0.3, fy, s * 0.9);
      g.addColorStop(0, '#fffbe0'); g.addColorStop(0.4, m.weapon.color); g.addColorStop(1, 'rgba(255,200,80,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(m.x + s * 0.3, fy, s * 0.9, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    if (!sleeping && m.weapon.fx === 'notes') {
      for (let i = 0; i < 3; i++) {
        const k = (t * 0.5 + i / 3) % 1;
        ctx.save();
        ctx.globalAlpha = 1 - k;
        text(ctx, i % 2 ? '♪' : '♫', m.x - 20 + i * 20 + Math.sin(t * 3 + i) * 6, m.y - s * 2.6 - k * 50, 16, ['#ff8fb4', '#ffd84d', '#9fd8ff'][i], 'center');
        ctx.restore();
      }
    }
    if (sleeping && !mh) {
      const k = (t * 0.6 + m.slot * 0.3) % 1;
      ctx.save();
      ctx.globalAlpha = 1 - k;
      text(ctx, 'z', m.x + 14 + k * 10, m.y - s * 2.2 - k * 22, 12 + k * 6, '#ffffff');
      ctx.restore();
    } else if (m.slot !== 0 && !mh) {
      text(ctx, `Lv.${m.level}`, m.x, m.y + 12, 12, '#fff7d0');
    }
    if (m.stacks && m.stacks > 0) {
      const mn = getWorld('fx-mane');
      if (mn) { drawContain(ctx, mn, m.x + 16, m.y - s * 2.7, 16 + Math.min(10, m.stacks / 3)); text(ctx, `${m.stacks}`, m.x + 30, m.y - s * 2.7, 11, '#ffcf5a'); }
      else text(ctx, `🦁${m.stacks}`, m.x + 22, m.y - s * 2.7, 11, '#ffcf5a');
    }
    // 고양이 체력 (닳았을 때만)
    if (m.hp < m.maxHp || m.knockT) {
      const bw = 40, by = m.y + 22, r = Math.max(0, m.hp / m.maxHp);
      ctx.fillStyle = 'rgba(30,15,30,0.7)'; ctx.fillRect(m.x - bw / 2 - 1, by - 1, bw + 2, 6);
      ctx.fillStyle = r > 0.5 ? '#7dff9a' : r > 0.25 ? '#ffd84d' : '#ff6b6b';
      ctx.fillRect(m.x - bw / 2, by, bw * r, 4);
      if (m.knockT) { const dz = getWorld('fx-dizzy'); if (dz) { ctx.save(); ctx.translate(m.x, m.y - 110); ctx.rotate(t * 3); ctx.drawImage(dz, -24, -14, 48, 28); ctx.restore(); } text(ctx, `${Math.ceil(m.knockT)}`, m.x, m.y - 92, 14, '#fff'); }
    }
    if (m.hitT) { ctx.save(); ctx.globalAlpha = m.hitT * 2; ellipse(ctx, m.x, m.y - 40, 30, 40, 'rgba(255,80,80,0.35)'); ctx.restore(); }
  }
  // 딴짓 표시: 머리 위 아이콘 + '톡!' 링
  for (const m of game.squad) {
    const mh = m.mishap;
    if (!mh) continue;
    const s = m.slot === 0 ? 40 : 33;
    const cx = m.x + (mh.kind === 'butterfly' ? Math.sin(mh.t * 2.6) * 26 : 0);
    const cy = m.y + (mh.kind === 'snack' ? 46 : 0);
    const mart = getWorld(`mishap-${mh.kind}`);
    if (mh.kind === 'butterfly') {
      const a = t * 3.2;
      const bx = cx + Math.cos(a) * 30, by2 = cy - s * 2.4 + Math.sin(a * 2) * 12;
      if (mart) { const flap = 0.6 + 0.4 * Math.abs(Math.sin(t * 12)); ctx.save(); ctx.translate(bx, by2); ctx.scale(flap, 1); ctx.drawImage(mart, -14, -14, 28, 28); ctx.restore(); }
      else text(ctx, '🦋', bx, by2, 20, '#fff');
    } else if (mh.kind === 'sleep' && mart) {
      const k = (t * 0.5) % 1;
      ctx.save(); ctx.globalAlpha = 0.5 + 0.5 * Math.sin(k * Math.PI);
      ctx.drawImage(mart, cx + 6, cy - s * 2.6 - k * 10, 38, 38);
      ctx.restore();
    } else if (mh.kind === 'sleep') {
      for (let i = 0; i < 3; i++) {
        const k = (t * 0.7 + i / 3) % 1;
        ctx.save(); ctx.globalAlpha = 1 - k;
        text(ctx, 'Z', cx + 16 + k * 16, cy - s * 1.8 - k * 34, 12 + k * 10, '#d8e6ff');
        ctx.restore();
      }
    } else if (mart) {
      ctx.save(); ctx.translate(cx + 28 + Math.sin(t * 6) * 4, cy - s * 1.6); ctx.rotate(0.3 + Math.sin(t * 5) * 0.15);
      ctx.drawImage(mart, -10, -20, 20, 40); ctx.restore();
    } else text(ctx, '🐟', cx + 26 + Math.sin(t * 6) * 4, cy - s * 1.6, 20, '#fff');
    const pulse = (t * 1.6) % 1;
    ctx.save();
    ctx.globalAlpha = 0.9 - pulse * 0.8;
    ctx.strokeStyle = '#ffd84d'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(cx, cy - s * 0.9, s * (0.9 + pulse * 0.5), s * (1.1 + pulse * 0.5), 0, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
    const ly = cy - s * 2.15;
    roundRect(ctx, cx - 20, ly - 10, 40, 20, 10); ctx.fillStyle = '#ffd84d'; ctx.fill();
    ctx.strokeStyle = '#3b2228'; ctx.lineWidth = 2; ctx.stroke();
    text(ctx, '톡!', cx, ly, 13, '#3b2228');
    // 남은 시간 바
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(cx - 18, ly + 13, 36, 4);
    ctx.fillStyle = '#ffd84d'; ctx.fillRect(cx - 18, ly + 13, 36 * (1 - mh.t / mh.dur), 4);
  }
  for (const m of game.squad) {
    if (!m.webT || m.level <= 0) continue;
    const s = m.slot === 0 ? 40 : 33;
    const wi = getWorld('webdome') ?? getWorld('web');
    ctx.save(); ctx.globalAlpha = 0.92;
    if (wi) ctx.drawImage(wi, m.x - s * 1.4, m.y - s * 3.2, s * 2.8, s * 2.8);
    else { ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; ctx.beginPath(); ctx.moveTo(m.x, m.y - s * 1.8); ctx.lineTo(m.x + Math.cos(a) * s * 1.3, m.y - s * 1.8 + Math.sin(a) * s * 1.3); ctx.stroke(); } }
    ctx.restore();
    const ly = m.y - s * 3.4;
    roundRect(ctx, m.x - 20, ly - 10, 40, 20, 10); ctx.fillStyle = '#d6b0ff'; ctx.fill(); ctx.strokeStyle = '#3b2228'; ctx.lineWidth = 2; ctx.stroke();
    text(ctx, '톡!', m.x, ly, 13, '#3b2228');
  }
  for (const m of game.squad) {
    if (!m.emo || m.level <= 0) continue;
    const ei = getWorld(m.emo.id);
    if (!ei) continue;
    const s = m.slot === 0 ? 40 : 33;
    const pop = Math.min(1, (1.4 - m.emo.t) * 6);
    const sz = 30 * (0.6 + 0.4 * pop);
    ctx.save(); ctx.globalAlpha = Math.min(1, m.emo.t * 3);
    ctx.drawImage(ei, m.x + s * 0.7 - sz / 2, m.y - s * 3.4 - sz / 2 - (1 - pop) * 8, sz, sz);
    ctx.restore();
  }
  for (const m of game.squad) {
    if (!m.speech) continue;
    const s = m.slot === 0 ? 40 : 33;
    ctx.save();
    ctx.globalAlpha = Math.min(1, m.speech.t * 3);
    ctx.font = `bold 13px ${FONT}`;
    const tw = ctx.measureText(m.speech.text).width + 20;
    const bx = Math.max(6, Math.min(W - tw - 6, m.x - tw / 2));
    const by = m.y - s * 3.3 - 30;
    roundRect(ctx, bx, by, tw, 28, 8);
    ctx.fillStyle = '#fffdf8';
    ctx.fill();
    ctx.strokeStyle = '#3b2228';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#fffdf8';
    ctx.beginPath(); ctx.moveTo(m.x - 6, by + 27); ctx.lineTo(m.x + 6, by + 27); ctx.lineTo(m.x, by + 36); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(m.x - 6, by + 28); ctx.lineTo(m.x, by + 36); ctx.lineTo(m.x + 6, by + 28); ctx.stroke();
    text(ctx, m.speech.text, bx + tw / 2, by + 14, 13, '#3b2228', 'center', false);
    ctx.restore();
  }
  if (game.rallyT > 0) {
    ctx.save();
    ctx.globalAlpha = 0.25 + 0.1 * Math.sin(t * 10);
    ctx.fillStyle = '#ffcf5a';
    ctx.fillRect(0, CONFIG.barricadeY + 40, W, CONFIG.height - CONFIG.barricadeY);
    ctx.restore();
  }
}

// ───────────────────────── 투사체 / 효과 ─────────────────────────

export function drawShots(ctx: Ctx, game: Game): void {
  for (const s of game.shots) {
    if (s.kind === 'lob') {
      // 츄르 폭탄: 바닥 그림자 + 빙글빙글 도는 츄르 스틱
      const k = Math.min(1, (s.age ?? 0) / (s.dur ?? 1));
      const gx = s.sx! + (s.tx! - s.sx!) * k;
      const gy = s.sy! + (s.ty! - s.sy!) * k;
      ellipse(ctx, gx, gy, 10 + k * 8, 4 + k * 3, 'rgba(40,20,10,0.25)');
      const churu = getWorld(s.style === 'cup' ? 'w-snowshoe' : 'w-cow');
      if (churu) {
        ctx.save();
        ctx.translate(s.x, s.y);
        ctx.rotate(s.spin);
        drawContain(ctx, churu, 0, 0, 40);
        ctx.restore();
        if (k > 0.85) { ctx.strokeStyle = 'rgba(255,90,90,0.6)'; ctx.setLineDash([5, 5]); ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(s.tx!, s.ty!, s.radius, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]); }
        continue;
      }
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.spin);
      roundRect(ctx, -7, -16, 14, 32, 5);
      const g = ctx.createLinearGradient(-7, 0, 7, 0);
      g.addColorStop(0, '#ffd0a0'); g.addColorStop(1, '#ff8a3d');
      ctx.fillStyle = g; ctx.fill();
      ctx.strokeStyle = '#3b2228'; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = '#ff5f6d'; ctx.fillRect(-7, -4, 14, 8);
      ctx.fillStyle = '#fff'; ctx.fillRect(-4, -13, 3, 7);
      ctx.restore();
      if (k > 0.85) { ctx.strokeStyle = 'rgba(255,90,90,0.6)'; ctx.setLineDash([5, 5]); ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(s.tx!, s.ty!, s.radius, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]); }
      continue;
    }
    if (s.kind === 'boomer') {
      ctx.save();
      ctx.globalAlpha = 0.35;
      circle(ctx, s.x, s.y, s.radius * 1.4, '#ffffff');
      ctx.globalAlpha = 1;
      ctx.translate(s.x, s.y);
      ctx.rotate(s.spin * 1.5);
      const bm = getWorld('w-americanshort');
      if (bm) { drawContain(ctx, bm, 0, 0, s.radius * 3.4); ctx.restore(); continue; }
      const k = s.radius / 14;
      ctx.scale(k, k);
      ctx.strokeStyle = '#d07090'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(-12, 0); ctx.quadraticCurveTo(-22, -10, -30, 2); ctx.stroke();
      ellipse(ctx, 0, 0, 14, 9, '#3b2228');
      ellipse(ctx, 0, 0, 12.5, 7.5, '#a9a3b8');
      ellipse(ctx, 8, -6, 5, 5, '#3b2228');
      ellipse(ctx, 8, -6, 4, 4, '#f4a7b9');
      circle(ctx, 11, -1, 1.5, '#3b2228');
      ctx.restore();
      continue;
    }
    if (s.kind === 'vacuum' && getWorld('vacuum')) {
      const R = s.radius;
      const img = getWorld('vacuum')!;
      ellipse(ctx, s.x + 4, s.y + 10, R * 1.1, R * 0.5, 'rgba(30,20,30,0.3)');
      ctx.save();
      ctx.globalAlpha = 0.6;
      for (let i = 0; i < 4; i++) circle(ctx, s.x - Math.sign(s.vx) * (R + 14 + i * 12), s.y + Math.sin(s.spin * 3 + i) * 10, 5 - i, '#e8e0f0');
      ctx.restore();
      ctx.save();
      ctx.translate(s.x, s.y + Math.sin(s.spin * 4) * 1.5);
      ctx.rotate(Math.sin(s.spin * 2) * 0.06);
      const vw = R * 2.5;
      const vh = (vw * img.naturalHeight) / img.naturalWidth;
      ctx.drawImage(img, -vw / 2, -vh / 2, vw, vh);
      ctx.restore();
      continue;
    }
    if (s.kind === 'vacuum') {
      // 집사의 로봇청소기
      const R = s.radius;
      ellipse(ctx, s.x + 4, s.y + 8, R, R * 0.5, 'rgba(30,20,30,0.3)');
      ctx.save();
      ctx.translate(s.x, s.y);
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.translate(R * 0.7 * Math.sign(s.vx), side * R * 0.75);
        ctx.rotate(s.spin * 2 * side);
        ctx.strokeStyle = '#6a6070';
        ctx.lineWidth = 2;
        for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * 14, Math.sin(a) * 14); ctx.stroke(); }
        ctx.restore();
      }
      ellipse(ctx, 0, 0, R + 2.5, R + 2.5, '#3b2228');
      ellipse(ctx, 0, 0, R, R, '#e9e6ef');
      ellipse(ctx, 0, 0, R * 0.78, R * 0.78, '#bdb7c9');
      ellipse(ctx, 0, 0, R * 0.32, R * 0.32, '#5a5468');
      const blink = Math.sin(s.spin * 2) > 0;
      ellipse(ctx, Math.sign(s.vx) * R * 0.55, 0, 4, 4, blink ? '#5fd3ff' : '#2a8fb8');
      ctx.strokeStyle = '#3b2228'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, 0, R * 0.92, Math.sign(s.vx) > 0 ? -0.9 : Math.PI - 0.9, Math.sign(s.vx) > 0 ? 0.9 : Math.PI + 0.9); ctx.stroke();
      ctx.restore();
      ctx.save();
      ctx.globalAlpha = 0.6;
      for (let i = 0; i < 4; i++) circle(ctx, s.x - Math.sign(s.vx) * (R + 10 + i * 12), s.y + Math.sin(s.spin * 3 + i) * 10, 5 - i, '#e8e0f0');
      ctx.restore();
      continue;
    }
    if (s.kind === 'roll' && getWorld('fx-wheel')) {
      const R = s.radius;
      const charge = Math.min(1, (s.travel ?? 0) / 520);
      ctx.save();
      ctx.translate(s.x, s.y);
      if (charge > 0.25) {
        ctx.globalAlpha = charge * 0.55;
        for (let i = 1; i <= 3; i++) circle(ctx, 0, R * 0.55 * i, R * (1 - i * 0.22), i === 1 ? '#ffd84d' : '#ff9f43');
        ctx.globalAlpha = 1;
      }
      ellipse(ctx, 0, R * 0.95, R * 0.9, R * 0.22, 'rgba(60,30,10,0.25)');
      ctx.rotate(Math.sin(s.spin * 8) * 0.06);
      drawContain(ctx, getWorld('fx-wheel')!, 0, 0, R * 2.7);
      ctx.restore();
      continue;
    }
    if (s.kind === 'roll') {
      // 캣휠 (차징될수록 뒤로 불꽃 꼬리 + 주황빛)
      const R = s.radius;
      const charge = Math.min(1, (s.travel ?? 0) / 520);
      ctx.save();
      ctx.translate(s.x, s.y);
      if (charge > 0.25) {
        ctx.globalAlpha = charge * 0.55;
        for (let i = 1; i <= 3; i++) circle(ctx, 0, R * 0.55 * i, R * (1 - i * 0.22), i === 1 ? '#ffd84d' : '#ff9f43');
        ctx.globalAlpha = 1;
      }
      ellipse(ctx, 0, R * 0.95, R * 0.9, R * 0.22, 'rgba(60,30,10,0.25)');
      ctx.lineWidth = R * 0.2;
      ctx.strokeStyle = '#3b2228';
      ctx.beginPath(); ctx.arc(0, 0, R, 0, Math.PI * 2); ctx.stroke();
      ctx.lineWidth = R * 0.14;
      ctx.strokeStyle = '#d9a46a';
      ctx.beginPath(); ctx.arc(0, 0, R, 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha = 0.35;
      circle(ctx, 0, 0, R * 0.9, '#fff3e0');
      ctx.globalAlpha = 1;
      ctx.rotate(-s.spin * 0.6);
      ctx.strokeStyle = '#a8743f';
      ctx.lineWidth = 3;
      for (let i = 0; i < 6; i++) { const a2 = (i / 6) * Math.PI * 2; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a2) * R * 0.9, Math.sin(a2) * R * 0.9); ctx.stroke(); }
      ctx.strokeStyle = '#f4a24c';
      ctx.lineWidth = 2;
      for (let i = 0; i < 12; i++) { const a2 = (i / 12) * Math.PI * 2; ctx.beginPath(); ctx.arc(0, 0, R, a2, a2 + 0.15); ctx.stroke(); }
      circle(ctx, 0, 0, R * 0.22, '#3b2228');
      circle(ctx, 0, 0, R * 0.17, '#ffcf5a');
      ctx.restore();
      continue;
    }
    if (s.kind === 'web' && s.eshot === 'meteor') {
      const img = getWorld('fx-meteor');
      // 떨어질 자리 표시
      ctx.save();
      ctx.globalAlpha = 0.35 + 0.25 * Math.sin(s.y * 0.1);
      ellipse(ctx, s.x, CONFIG.barricadeY + 10, 34, 12, '#ff4d4d');
      ctx.restore();
      if (img) { ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(0.5); drawContain(ctx, img, 0, 0, 70); ctx.restore(); }
      else circle(ctx, s.x, s.y, s.radius, '#ffb000');
      continue;
    }
    if (s.kind === 'web' && (s.eshot === 'acorn' || s.eshot === 'poison' || s.eshot === 'cork') && getWorld(`fx-${s.eshot}`)) {
      // 다람쥐 도토리 · 전갈 독 · 대포 코르크
      ctx.save(); ctx.translate(s.x, s.y);
      ctx.rotate(s.eshot === 'poison' ? Math.atan2(s.vy, s.vx) - Math.PI / 2 : s.eshot === 'acorn' ? s.y * 0.05 : Math.atan2(s.vy, s.vx) + Math.PI);
      drawContain(ctx, getWorld(`fx-${s.eshot}`)!, 0, 0, s.eshot === 'cork' ? 46 : 28); ctx.restore();
      continue;
    }
    if (s.kind === 'web' && s.eshot === 'pebble' && getWorld('pebble')) {
      const pb = getWorld('pebble')!;
      ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(Math.atan2(s.vy, s.vx) + Math.PI);
      ctx.drawImage(pb, -14, -8, 28, 17); ctx.restore();
      continue;
    }
    if (s.kind === 'web' && s.eshot === 'pebble') {
      circle(ctx, s.x, s.y, 5.5, '#9a8f86'); ctx.strokeStyle = '#3b2228'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(s.x, s.y, 5.5, 0, Math.PI * 2); ctx.stroke();
      continue;
    }
    if (s.kind === 'web' && s.eshot === 'tongue') {
      const img = getWorld('fx-tongue');
      if (img) { ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(Math.PI / 2); drawContain(ctx, img, 0, 0, 56); ctx.restore(); }
      else circle(ctx, s.x, s.y, s.radius, '#ff8fa0');
      continue;
    }
    if (s.kind === 'web' && getWorld('web')) {
      const img = getWorld('web')!;
      ctx.strokeStyle = '#ffffffaa';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(s.x, s.y - 30); ctx.lineTo(s.x, s.y); ctx.stroke();
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.y * 0.03);
      const r = s.radius * 3.2;
      ctx.drawImage(img, -r, -r, r * 2, r * 2);
      ctx.restore();
      continue;
    }
    if (s.kind === 'kitten') {
      const img = getWorld('fx-cub') ?? getWorld('front-toyger');
      const bob = Math.abs(Math.sin((s.age ?? 0) * 18)) * 4;
      ellipse(ctx, s.x, s.y + 12, 12, 4, 'rgba(40,20,10,0.25)');
      if (img) {
        ctx.save();
        ctx.translate(s.x, s.y - bob);
        if (s.vx < 0) ctx.scale(-1, 1);
        const h = 40, w = (img.naturalWidth / img.naturalHeight) * h;
        ctx.drawImage(img, -w / 2, -h / 2, w, h);
        ctx.restore();
      } else {
        circle(ctx, s.x, s.y - bob, 11, '#3b2228');
        circle(ctx, s.x, s.y - bob, 9.5, '#ff9a2a');
        for (const dx of [-4, 0, 4]) { ctx.fillStyle = '#4a2a14'; ctx.fillRect(s.x + dx - 1, s.y - bob - 8, 2, 7); }
      }
      continue;
    }
    if (s.kind === 'web') {
      ctx.strokeStyle = '#ffffffaa';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(s.x, s.y - 30); ctx.lineTo(s.x, s.y); ctx.stroke();
      circle(ctx, s.x, s.y, s.radius, '#ffffff');
      continue;
    }
    if (s.trail && s.trail.length) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      const pts = [...s.trail, { x: s.x, y: s.y }];
      for (let i = 1; i < pts.length; i++) {
        const kk = i / pts.length;
        ctx.strokeStyle = s.color;
        ctx.globalAlpha = 0.5 * kk;
        ctx.lineWidth = s.radius * 1.6 * kk;
        ctx.beginPath(); ctx.moveTo(pts[i - 1].x, pts[i - 1].y); ctx.lineTo(pts[i].x, pts[i].y); ctx.stroke();
      }
      const gl = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, s.radius * 2.6);
      gl.addColorStop(0, 'rgba(255,255,230,0.55)'); gl.addColorStop(1, 'rgba(255,255,230,0)');
      ctx.globalAlpha = 1;
      ctx.fillStyle = gl;
      ctx.beginPath(); ctx.arc(s.x, s.y, s.radius * 2.6, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    const a = Math.atan2(s.vy, s.vx);
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(a);
    ctx.globalAlpha = 0.3;
    ellipse(ctx, -s.radius * 1.8, 0, s.radius * 2.2, s.radius * 0.6, s.color);
    ctx.globalAlpha = 1;
    const sideImg = s.style === 'notes' ? getWorld('fx-notes') : s.style === 'cushion' ? getWorld('eq-cushion') : s.style === 'hairball' ? getWorld('fx-poof') : null;
    if (sideImg) {
      // 지원 고양이 보조 공격: 음표 / 쿠션 / 털뭉치
      ctx.rotate(-a + (s.style === 'cushion' ? s.spin * 2 : Math.sin(s.spin * 3) * 0.3));
      // ctx.filter는 매 프레임 쓰면 아주 느려서(특히 아이폰) 색을 입힌 그림을 한 번만 만들어 둔다
      drawContain(ctx, s.style === 'hairball' ? tinted(sideImg, 'sepia(0.6) brightness(0.9)') : sideImg, 0, 0, s.style === 'cushion' ? 34 : 30);
    } else if (s.style === 'coin' && getWorld('fx-coin')) {
      ctx.rotate(-a);
      ctx.scale(0.55 + Math.abs(Math.cos(s.spin * 1.5)) * 0.45, 1);
      drawContain(ctx, getWorld('fx-coin')!, 0, 0, s.radius * 4.2);
    } else if (s.style === 'coin') {
      ctx.rotate(-a);
      const sq = Math.abs(Math.cos(s.spin * 1.5));
      ctx.scale(0.35 + sq * 0.65, 1);
      circle(ctx, 0, 0, s.radius + 2, '#7a5a10');
      circle(ctx, 0, 0, s.radius, '#ffd84d');
      circle(ctx, 0, 0, s.radius * 0.6, '#ffe98a');
      ctx.fillStyle = '#c9961a';
      ctx.fillRect(-1.5, -s.radius * 0.45, 3, s.radius * 0.9);
    } else if (s.style === 'kibble') {
      ctx.rotate(-a + s.spin);
      const bowl = s.radius >= 10 ? getWorld('w-mustache') : null;
      if (bowl) drawContain(ctx, bowl, 0, 0, s.radius * 3.4);
      else {
        ellipse(ctx, 0, 0, s.radius + 1.5, s.radius * 0.8 + 1.5, '#3b2228');
        ellipse(ctx, 0, 0, s.radius, s.radius * 0.8, '#a86a3a');
        circle(ctx, -s.radius * 0.3, -s.radius * 0.25, s.radius * 0.3, '#d49a62');
      }
    } else if (s.style === 'paw' && getWorld('fx-jelly')) {
      // 젤리 발바닥 (그림은 오른쪽을 향함 → 날아가는 방향 그대로)
      drawContain(ctx, getWorld('fx-jelly')!, -s.radius * 0.6, 0, s.radius * 4);
    } else if (s.style === 'paw') {
      // 젤리 발바닥
      ctx.rotate(Math.PI / 2);
      const r = s.radius * 1.5;
      ellipse(ctx, 0, r * 0.25, r * 0.62, r * 0.5, '#3b2228');
      ellipse(ctx, 0, r * 0.25, r * 0.52, r * 0.4, '#ffd9c2');
      ellipse(ctx, 0, r * 0.3, r * 0.3, r * 0.22, '#ff8fab');
      for (const [dx, dy] of [[-0.48, -0.3], [-0.17, -0.6], [0.17, -0.6], [0.48, -0.3]] as const) {
        ellipse(ctx, dx * r, dy * r, r * 0.2, r * 0.24, '#3b2228');
        ellipse(ctx, dx * r, dy * r, r * 0.15, r * 0.18, '#ff8fab');
      }
    } else if (s.style === 'yarn' && getWorld('yarn')) {
      ctx.strokeStyle = s.color;
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(-s.radius, 0); ctx.quadraticCurveTo(-s.radius * 3, s.radius * Math.sin(s.spin), -s.radius * 5, 0); ctx.stroke();
      ctx.rotate(s.spin);
      drawContain(ctx, getWorld('yarn')!, 0, 0, s.radius * 2.8);
    } else if (s.style === 'yarn') {
      ctx.strokeStyle = s.color;
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(-s.radius, 0); ctx.quadraticCurveTo(-s.radius * 3, s.radius * Math.sin(s.spin), -s.radius * 5, 0); ctx.stroke();
      circle(ctx, 0, 0, s.radius + 1.5, '#3b2228');
      circle(ctx, 0, 0, s.radius, s.color);
      ctx.strokeStyle = '#ffffffaa';
      ctx.lineWidth = 1.4;
      for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(0, 0, s.radius * 0.75, s.spin + i * 2.1, s.spin + i * 2.1 + 1.4); ctx.stroke(); }
      ctx.beginPath(); ctx.moveTo(-s.radius * 0.7, -s.radius * 0.5); ctx.lineTo(s.radius * 0.7, s.radius * 0.5); ctx.stroke();
    } else {
      // 할퀴기 (///)
      ctx.globalAlpha = 0.45;
      circle(ctx, 0, 0, s.radius * 1.5, s.color);
      ctx.globalAlpha = 1;
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2.5;
      ctx.lineCap = 'round';
      for (const dy of [-1, 0, 1]) {
        ctx.beginPath(); ctx.moveTo(-s.radius * 0.9, dy * s.radius * 0.75 - s.radius * 0.5); ctx.lineTo(s.radius * 0.9, dy * s.radius * 0.75 + s.radius * 0.5); ctx.stroke();
      }
    }
    ctx.restore();
  }
}

function pawPrint(ctx: Ctx, x: number, y: number, r: number, color: string): void {
  ellipse(ctx, x, y + r * 0.2, r * 0.55, r * 0.45, color);
  for (const [dx, dy] of [[-0.55, -0.35], [-0.2, -0.65], [0.2, -0.65], [0.55, -0.35]] as const) ellipse(ctx, x + dx * r, y + dy * r, r * 0.2, r * 0.24, color);
}

function drawMines(ctx: Ctx, game: Game, t: number): void {
  for (const mn of game.mines) {
    const armed = mn.t >= 0.4;
    ellipse(ctx, mn.x, mn.y + 8, 15, 5, 'rgba(40,20,10,0.25)');
    const trap = getWorld('w-abyssinian');
    if (trap) {
      drawContain(ctx, trap, mn.x, mn.y - 2, 38);
      if (armed && Math.sin(t * 6 + mn.seed) > 0) circle(ctx, mn.x, mn.y - 16, 3, '#ff5a5a');
      continue;
    }
    ctx.save();
    ctx.translate(mn.x, mn.y);
    ctx.rotate(mn.seed);
    ellipse(ctx, 0, 0, 15, 13, '#3b2228');
    ellipse(ctx, 0, 0, 13, 11, '#c8834e');
    ctx.strokeStyle = '#f3d3b0';
    ctx.lineWidth = 1.3;
    for (let i = 0; i < 7; i++) { const a = i * 0.9; ctx.beginPath(); ctx.arc(0, 0, 9, a, a + 1.2); ctx.stroke(); }
    for (let i = 0; i < 8; i++) { const a = i * 0.785; ctx.strokeStyle = '#a9652f'; ctx.beginPath(); ctx.moveTo(Math.cos(a) * 12, Math.sin(a) * 10); ctx.lineTo(Math.cos(a) * 17, Math.sin(a) * 14); ctx.stroke(); }
    ctx.restore();
    if (armed && Math.sin(t * 6 + mn.seed) > 0) circle(ctx, mn.x, mn.y - 12, 3, '#ff5a5a');
  }
}

function drawShield(ctx: Ctx, game: Game, t: number): void {
  if (game.shield <= 0) return;
  const k = Math.min(1, game.shield / (game.maxHp * 0.3));
  ctx.save();
  ctx.globalAlpha = 0.25 + k * 0.35;
  const y = CONFIG.barricadeY;
  const g = ctx.createLinearGradient(0, y - 50, 0, y + 50);
  g.addColorStop(0, 'rgba(160,215,255,0)'); g.addColorStop(0.5, 'rgba(160,215,255,0.9)'); g.addColorStop(1, 'rgba(160,215,255,0.1)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(0, y + 50);
  for (let x = 0; x <= W; x += 30) ctx.lineTo(x, y - 30 - Math.sin(x * 0.03 + t * 2) * 6);
  ctx.lineTo(W, y + 50);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function drawFields(ctx: Ctx, game: Game, t: number): void {
  for (const f of game.fields) {
    const a = Math.min(1, f.t * 4, (f.life - f.t) * 2);
    if (f.kind === 'pull') {
      ctx.save();
      ctx.translate(f.x, f.y);
      ctx.globalAlpha = a * 0.3;
      circle(ctx, 0, 0, f.r, '#5fb8ff');
      const wh = getWorld('fx-whirl');
      if (wh) {
        ctx.globalAlpha = a;
        ctx.scale(1, 0.7);
        ctx.rotate(-t * 6);
        drawContain(ctx, wh, 0, 0, f.r * 2.4);
        ctx.restore();
        continue;
      }
      ctx.globalAlpha = a * 0.85;
      ctx.lineCap = 'round';
      for (let i = 0; i < 4; i++) {
        ctx.strokeStyle = i % 2 ? '#dff4ff' : '#7ec8ff';
        ctx.lineWidth = 4 - i * 0.6;
        const rot = -t * 7 + i * (Math.PI / 2);
        ctx.beginPath();
        for (let j = 0; j <= 24; j++) {
          const k = j / 24;
          const ang = rot + k * Math.PI * 1.6;
          const rr = f.r * (1 - k * 0.85);
          const px = Math.cos(ang) * rr, py = Math.sin(ang) * rr * 0.6;
          if (j) ctx.lineTo(px, py); else ctx.moveTo(px, py);
        }
        ctx.stroke();
      }
      ctx.restore();
      continue;
    }
    if (f.kind === 'burn' && getWorld('fx-heat')) {
      const hi = getWorld('fx-heat')!;
      ctx.save();
      ctx.globalAlpha = a * (0.85 + Math.sin(t * 6) * 0.1);
      const hh = f.r * 2.6;
      const ww = (hi.naturalWidth / hi.naturalHeight) * hh;
      for (let x = -ww * 0.1; x < W; x += ww * 0.82) ctx.drawImage(hi, x, f.y - hh / 2, ww, hh);
      ctx.restore();
      continue;
    }
    if (f.kind === 'burn') {
      ctx.save();
      const g = ctx.createLinearGradient(0, f.y - f.r, 0, f.y + f.r);
      g.addColorStop(0, 'rgba(255,140,40,0)'); g.addColorStop(0.5, 'rgba(255,150,50,0.55)'); g.addColorStop(1, 'rgba(255,120,40,0)');
      ctx.globalAlpha = a;
      ctx.fillStyle = g;
      ctx.fillRect(0, f.y - f.r, W, f.r * 2);
      // 아지랑이
      ctx.strokeStyle = 'rgba(255,220,150,0.7)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 9; i++) {
        const x = (i + 0.5) * (W / 9);
        const k = (t * 0.9 + i * 0.37) % 1;
        ctx.globalAlpha = a * (1 - k);
        ctx.beginPath();
        ctx.moveTo(x, f.y + f.r * 0.4 - k * f.r * 1.4);
        ctx.quadraticCurveTo(x + 6, f.y - k * f.r * 1.4, x, f.y - f.r * 0.4 - k * f.r * 1.4);
        ctx.stroke();
      }
      ctx.restore();
      continue;
    }
    ctx.save();
    ctx.globalAlpha = a * 0.22;
    circle(ctx, f.x, f.y, f.r, '#ff9fd0');
    ctx.globalAlpha = a * 0.7;
    ctx.strokeStyle = '#ffd0ec';
    ctx.setLineDash([6, 8]);
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(f.x, f.y, f.r, t, t + Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
    // 낚싯줄 + 깃털
    const bob = Math.sin(t * 6) * 8;
    const fx = f.x + Math.sin(t * 2.3) * 10;
    const fy = f.y + bob;
    ctx.globalAlpha = a;
    ctx.strokeStyle = '#4a3a40';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(f.sx, f.sy); ctx.quadraticCurveTo((f.sx + fx) / 2 + 30, Math.min(f.sy, fy) - 80, fx, fy - 18); ctx.stroke();
    ctx.translate(fx, fy);
    ctx.rotate(Math.sin(t * 8) * 0.4);
    for (const [col, ang] of [['#ff6fae', -0.5], ['#ffd84d', 0], ['#6fd0ff', 0.5]] as const) {
      ctx.save();
      ctx.rotate(ang);
      ellipse(ctx, 0, 0, 5, 16, '#3b2228');
      ellipse(ctx, 0, 0, 4, 14.5, col);
      ctx.restore();
    }
    circle(ctx, 0, -14, 5, '#3b2228');
    circle(ctx, 0, -14, 4, '#fff');
    ctx.restore();
  }
  for (const s of game.slams) {
    ctx.save();
    ctx.globalAlpha = 0.5;
    ctx.strokeStyle = '#ff5a5a';
    ctx.setLineDash([8, 6]);
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(s.x, s.y, s.r * (0.6 + s.delay * 0.8), 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }
}

const FX_ART: Partial<Record<string, string>> = { boom: 'fx-boom', poof: 'fx-poof', spark: 'fx-spark', feather: 'fx-feather', dirt: 'fx-dirt', coins: 'fx-coins', ring: 'fx-ring', slime: 'fx-slime' };

export function drawFx(ctx: Ctx, game: Game): void {
  for (const f of game.fx) {
    const k = f.t / f.life;
    ctx.save();
    ctx.globalAlpha = 1 - k;
    const fa = FX_ART[f.kind] ? getWorld(FX_ART[f.kind]!) : null;
    if (fa) {
      // 그림 이펙트: 톡 커졌다가 사라짐
      const pop = f.kind === 'spark' ? 0.6 + k * 0.7 : f.kind === 'slime' ? 1 : 0.55 + Math.min(1, k * 3) * 0.6;
      ctx.globalAlpha = k < 0.6 ? 1 : (1 - k) / 0.4;
      ctx.translate(f.x, f.y - (f.kind === 'poof' ? k * 10 : 0));
      ctx.rotate(f.kind === 'spark' ? f.x * 0.37 + k * 0.6 : 0);
      drawContain(ctx, fa, 0, 0, f.r * 2.4 * pop);
      ctx.restore();
      continue;
    }
    switch (f.kind) {
      case 'beam': {
        // 레이저 포인터
        ctx.globalAlpha = (1 - k) * 0.35;
        ctx.fillStyle = '#ff2d55';
        ctx.fillRect(f.x - f.r / 2, 0, f.r, f.y);
        ctx.globalAlpha = 1 - k;
        ctx.fillStyle = '#ff6b81';
        ctx.fillRect(f.x - 4, 0, 8, f.y);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(f.x - 1.5, 0, 3, f.y);
        const dy = f.y * (1 - k);
        const g = ctx.createRadialGradient(f.x, dy, 1, f.x, dy, 18);
        g.addColorStop(0, '#ffffff'); g.addColorStop(0.3, '#ff2d55'); g.addColorStop(1, 'rgba(255,45,85,0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(f.x, dy, 18, 0, Math.PI * 2); ctx.fill();
        break;
      }
      case 'slam':
        pawPrint(ctx, f.x, f.y, f.r * 0.9, 'rgba(120,80,45,0.75)');
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 4;
        ctx.beginPath(); ctx.arc(f.x, f.y, f.r * (0.8 + k * 0.6), 0, Math.PI * 2); ctx.stroke();
        break;
      case 'quake':
        ctx.strokeStyle = '#ffe9b0';
        ctx.lineWidth = 10 * (1 - k) + 2;
        ctx.beginPath(); ctx.ellipse(f.x, f.y, W * 0.7 * (0.4 + k * 0.6), f.r * (0.4 + k * 0.6), 0, Math.PI, 0); ctx.stroke();
        break;
      case 'snipe': {
        // 방울공
        const kk = Math.min(1, (f.t / f.life) * 3);
        ctx.globalAlpha = 0.5 * (1 - k);
        ctx.strokeStyle = f.color;
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 6]);
        ctx.beginPath(); ctx.moveTo(f.x, f.y); ctx.lineTo(f.x2!, f.y2!); ctx.stroke();
        ctx.setLineDash([]);
        ctx.globalAlpha = 1;
        const bx = f.x + (f.x2! - f.x) * kk;
        const by = f.y + (f.y2! - f.y) * kk - Math.sin(kk * Math.PI) * 40;
        const bell = f.style === 'bell' ? getWorld('fx-bell') : null;
        if (bell) {
          ctx.save();
          ctx.translate(bx, by);
          if (f.x2! < f.x) ctx.scale(-1, 1);
          ctx.rotate(Math.atan2(f.y2! - f.y, Math.abs(f.x2! - f.x)));
          drawContain(ctx, bell, -8, 0, 44);
          ctx.restore();
          if (kk >= 1) { ctx.globalAlpha = 1 - k; circle(ctx, f.x2!, f.y2!, 10 + k * 18, 'rgba(255,240,150,0.5)'); }
          break;
        }
        circle(ctx, bx, by, 9, '#3b2228');
        circle(ctx, bx, by, 7.5, '#ffd84d');
        ctx.fillStyle = '#3b2228';
        ctx.fillRect(bx - 4, by + 1, 8, 1.5);
        circle(ctx, bx, by + 4, 1.6, '#3b2228');
        circle(ctx, bx - 2.5, by - 3, 2, '#fff8');
        if (kk >= 1) { ctx.globalAlpha = 1 - k; circle(ctx, f.x2!, f.y2!, 10 + k * 18, 'rgba(255,240,150,0.5)'); }
        break;
      }
      case 'dash': {
        // 우다다 할퀴기: 빛나는 돌진 궤적 + 지나간 자리에 발톱 자국이 연달아 찍힘
        ctx.lineCap = 'round';
        const reach = (f.y - f.y2!) * Math.min(1, k * 2.5);
        const headY = f.y - reach;
        const cl = getWorld('fx-claw');
        if (cl) {
          // 궤적 (아래로 갈수록 흐려지는 가는 빛줄기)
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          const tr = ctx.createLinearGradient(0, headY, 0, f.y);
          tr.addColorStop(0, 'rgba(255,230,200,0.75)');
          tr.addColorStop(1, 'rgba(255,160,90,0)');
          ctx.fillStyle = tr;
          ctx.globalAlpha = 1 - k;
          ctx.beginPath();
          ctx.moveTo(f.x - f.r * 0.22, headY);
          ctx.quadraticCurveTo(f.x, headY - f.r * 0.25, f.x + f.r * 0.22, headY);
          ctx.lineTo(f.x + 3, f.y);
          ctx.lineTo(f.x - 3, f.y);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
          // 지나간 자리의 발톱 자국
          const step = 64;
          for (let d = step * 0.6, i = 0; d < reach - step * 0.4; d += step, i++) {
            ctx.save();
            ctx.globalAlpha = Math.min(1, (1 - k) * 1.4) * (0.55 + 0.45 * (d / Math.max(1, reach)));
            ctx.translate(f.x + (i % 2 ? 10 : -10), f.y - d);
            ctx.rotate(i % 2 ? 0.35 : -0.35);
            drawContain(ctx, cl, 0, 0, f.r * 1.05);
            ctx.restore();
          }
          // 선두의 큰 발톱
          ctx.globalAlpha = 1 - k * 0.6;
          drawContain(ctx, cl, f.x, headY, f.r * 1.5);
          break;
        }
        ctx.globalAlpha = 1 - k;
        for (const dx of [-0.32, 0, 0.32]) {
          ctx.strokeStyle = '#3b2228';
          ctx.lineWidth = 9;
          ctx.beginPath(); ctx.moveTo(f.x + dx * f.r - 8, f.y); ctx.quadraticCurveTo(f.x + dx * f.r + 12, f.y - reach / 2, f.x + dx * f.r - 4, f.y - reach); ctx.stroke();
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 5;
          ctx.beginPath(); ctx.moveTo(f.x + dx * f.r - 8, f.y); ctx.quadraticCurveTo(f.x + dx * f.r + 12, f.y - reach / 2, f.x + dx * f.r - 4, f.y - reach); ctx.stroke();
        }
        break;
      }
      case 'spark': {
        ctx.globalCompositeOperation = 'lighter';
        const rr = f.r * (0.5 + k);
        for (let i = 0; i < 6; i++) {
          const a = i * 1.05 + f.x;
          ctx.strokeStyle = f.color;
          ctx.lineWidth = 3 * (1 - k) + 1;
          ctx.beginPath(); ctx.moveTo(f.x + Math.cos(a) * rr * 0.3, f.y + Math.sin(a) * rr * 0.3); ctx.lineTo(f.x + Math.cos(a) * rr, f.y + Math.sin(a) * rr); ctx.stroke();
        }
        const g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r * 0.8);
        g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(f.x, f.y, f.r * 0.8, 0, Math.PI * 2); ctx.fill();
        break;
      }
      case 'boom': {
        // 겹겹의 불꽃 + 연기
        const grow = 0.45 + Math.min(1, k * 2.2) * 0.75;
        ctx.globalAlpha = 1;
        if (k > 0.35) {
          ctx.globalAlpha = (1 - k) * 0.7;
          for (let i = 0; i < 6; i++) {
            const a = i * 1.1 + f.x * 0.1;
            ellipse(ctx, f.x + Math.cos(a) * f.r * 0.7 * grow, f.y + Math.sin(a) * f.r * 0.55 * grow - k * 10, f.r * 0.45 * grow, f.r * 0.4 * grow, 'rgba(90,80,90,0.55)');
          }
        }
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = Math.max(0, 1 - k * 1.3);
        for (let i = 0; i < 7; i++) {
          const a = i * 0.9 + f.y * 0.05;
          const d = f.r * 0.45 * grow;
          const g = ctx.createRadialGradient(f.x + Math.cos(a) * d, f.y + Math.sin(a) * d, 0, f.x + Math.cos(a) * d, f.y + Math.sin(a) * d, f.r * 0.55 * grow);
          g.addColorStop(0, 'rgba(255,220,120,0.95)'); g.addColorStop(0.5, 'rgba(255,120,40,0.7)'); g.addColorStop(1, 'rgba(200,40,20,0)');
          ctx.fillStyle = g;
          ctx.beginPath(); ctx.arc(f.x + Math.cos(a) * d, f.y + Math.sin(a) * d, f.r * 0.55 * grow, 0, Math.PI * 2); ctx.fill();
        }
        const core = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r * 0.6 * grow);
        core.addColorStop(0, 'rgba(255,255,240,1)'); core.addColorStop(1, 'rgba(255,200,100,0)');
        ctx.fillStyle = core;
        ctx.beginPath(); ctx.arc(f.x, f.y, f.r * 0.6 * grow, 0, Math.PI * 2); ctx.fill();
        break;
      }
      case 'poof': {
        // 뿅! 먼지구름
        const grow = 0.6 + k * 0.9;
        for (let i = 0; i < 6; i++) {
          const a = i * 1.05 + f.y;
          ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.85)' : 'rgba(225,215,230,0.85)';
          ctx.beginPath();
          ctx.arc(f.x + Math.cos(a) * f.r * 0.6 * grow, f.y + Math.sin(a) * f.r * 0.45 * grow - k * 8, f.r * 0.42 * (1 - k * 0.5), 0, Math.PI * 2);
          ctx.fill();
        }
        if (k < 0.6) {
          ctx.fillStyle = '#ffe14d';
          for (let i = 0; i < 3; i++) {
            const a = i * 2.1 + f.x;
            text(ctx, '✦', f.x + Math.cos(a) * f.r * 1.3 * grow, f.y + Math.sin(a) * f.r * grow, 10, '#ffe14d', 'center', false);
          }
        }
        break;
      }
      case 'zap': {
        if (!f.pts || f.pts.length < 2) break;
        ctx.globalCompositeOperation = 'lighter';
        for (const [w, col] of [[7, 'rgba(120,200,255,0.5)'], [2.5, '#ffffff']] as const) {
          ctx.strokeStyle = col;
          ctx.lineWidth = w;
          ctx.lineJoin = 'round';
          ctx.beginPath();
          ctx.moveTo(f.pts[0].x, f.pts[0].y);
          for (let i = 1; i < f.pts.length; i++) {
            const a = f.pts[i - 1];
            const b = f.pts[i];
            for (let j = 1; j <= 4; j++) {
              const q = j / 4;
              const jit = j < 4 ? (Math.sin((f.t + j) * 40 + i) * 9) : 0;
              ctx.lineTo(a.x + (b.x - a.x) * q + jit, a.y + (b.y - a.y) * q - jit * 0.6);
            }
          }
          ctx.stroke();
        }
        for (const p of f.pts.slice(1)) circle(ctx, p.x, p.y, 10 * (1 - k) + 3, 'rgba(180,230,255,0.6)');
        break;
      }
      case 'pounce': {
        const q = Math.min(1, k * 1.2);
        const px = f.x + (f.x2! - f.x) * q;
        const py = f.y + (f.y2! - f.y) * q - Math.sin(q * Math.PI) * 70;
        ctx.globalAlpha = 1;
        ctx.strokeStyle = 'rgba(232,160,64,0.5)';
        ctx.lineWidth = 6;
        ctx.setLineDash([2, 10]);
        ctx.beginPath(); ctx.moveTo(f.x, f.y); ctx.quadraticCurveTo((f.x + f.x2!) / 2, Math.min(f.y, f.y2!) - 140, px, py); ctx.stroke();
        ctx.setLineDash([]);
        const pim = getWorld('fx-pounce');
        if (pim) {
          ctx.save();
          ctx.translate(px, py);
          const dx = f.x2! - f.x, dy = f.y2! - f.y;
          if (dx < 0) ctx.scale(-1, 1);
          ctx.rotate(Math.max(-0.9, Math.min(0.9, Math.atan2(dy, Math.abs(dx)) * 0.6)));
          drawContain(ctx, pim, 0, 0, 64);
          ctx.restore();
          break;
        }
        ellipse(ctx, px, py, 18, 13, '#3b2228');
        ellipse(ctx, px, py, 16, 11, '#e2a24e');
        for (const [dx, dy] of [[-6, -3], [4, 2], [8, -5], [-2, 5]]) circle(ctx, px + dx, py + dy, 2.2, '#5a3a1e');
        ellipse(ctx, px, py - 13, 9, 8, '#e2a24e');
        break;
      }
      case 'spray': {
        const a0 = (f.ang ?? -Math.PI / 2) - (f.x2 ?? 0.45);
        const a1 = (f.ang ?? -Math.PI / 2) + (f.x2 ?? 0.45);
        const rr = f.r * Math.min(1, k * 2.5);
        const g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, rr);
        g.addColorStop(0, 'rgba(190,235,255,0.75)'); g.addColorStop(1, 'rgba(120,200,255,0.05)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.moveTo(f.x, f.y); ctx.arc(f.x, f.y, rr, a0, a1); ctx.closePath(); ctx.fill();
        const sp = getWorld('fx-splash');
        if (sp && k > 0.25) { const am = f.ang ?? -Math.PI / 2; drawContain(ctx, sp, f.x + Math.cos(am) * rr * 0.85, f.y + Math.sin(am) * rr * 0.85, f.r * 0.7); }
        for (let i = 0; i < 16; i++) {
          const a = a0 + ((a1 - a0) * ((i * 7) % 16)) / 15;
          const d = rr * (0.3 + ((i * 13) % 10) / 14);
          ellipse(ctx, f.x + Math.cos(a) * d, f.y + Math.sin(a) * d, 4, 5.5, 'rgba(225,245,255,0.9)');
        }
        break;
      }
      case 'shield': {
        ctx.globalCompositeOperation = 'lighter';
        const g = ctx.createLinearGradient(0, f.y - 60, 0, f.y + 50);
        g.addColorStop(0, 'rgba(150,210,255,0)'); g.addColorStop(0.5, 'rgba(150,210,255,0.6)'); g.addColorStop(1, 'rgba(150,210,255,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, f.y - 60 - k * 20, W, 110);
        break;
      }
      case 'stamp': {
        // 대장의 발도장: 위에서 쿵 내려찍는 금빛 발바닥 + 퍼지는 고리
        const drop = Math.min(1, k / 0.18);
        ctx.globalAlpha = k < 0.6 ? 1 : (1 - k) / 0.4;
        if (k > 0.15) {
          ctx.strokeStyle = 'rgba(255,216,77,0.8)';
          ctx.lineWidth = 6 * (1 - k);
          ctx.beginPath(); ctx.ellipse(f.x, f.y, f.r * (0.6 + k), f.r * (0.6 + k) * 0.55, 0, 0, Math.PI * 2); ctx.stroke();
        }
        ctx.translate(f.x, f.y - (1 - drop) * 80);
        const sc = 1.6 - drop * 0.6;
        ctx.scale(sc, sc);
        ctx.globalAlpha *= 0.9;
        pawPrint(ctx, 0, 0, f.r * 0.62, '#3b2228');
        pawPrint(ctx, 0, 0, f.r * 0.55, '#ffd84d');
        pawPrint(ctx, -f.r * 0.05, -f.r * 0.05, f.r * 0.32, '#fff3b0');
        break;
      }
      case 'heal': {
        const hi = getWorld('fx-heal');
        if (hi) for (let i = 0; i < 5; i++) drawContain(ctx, hi, (i + 0.5) * (W / 5), f.y - k * 40 - (i % 2) * 12, 54);
        else for (let i = 0; i < 10; i++) text(ctx, '+', (i + 0.5) * (W / 10), f.y - k * 30 - (i % 2) * 8, 18, f.color, 'center', false);
        break;
      }
      case 'icon': {
        const im = f.img ? getWorld(f.img) : null;
        if (!im) break;
        const pop = 0.6 + Math.min(1, k * 4) * 0.55;
        ctx.globalAlpha = k < 0.6 ? 1 : (1 - k) / 0.4;
        drawContain(ctx, im, f.x, f.y - k * 8, f.r * 2 * pop);
        break;
      }
      case 'gust': {
        // 돌풍: 바리케이드에서 위로 쭉 불어 올라가는 바람줄기
        const reach = (f.y - f.y2!) * Math.min(1, k * 2.2);
        ctx.globalAlpha = (1 - k) * 0.35;
        ctx.fillStyle = f.color;
        ctx.fillRect(f.x - f.r / 2, f.y - reach, f.r, reach);
        ctx.globalAlpha = 1 - k;
        const tor = getWorld('fx-gust');
        if (tor) {
          ctx.save();
          ctx.translate(f.x + Math.sin(k * 20) * 4, f.y - reach);
          drawContain(ctx, tor, 0, 0, f.r * 1.5);
          ctx.restore();
        }
        ctx.strokeStyle = '#ffffff';
        ctx.lineCap = 'round';
        for (let i = 0; i < 5; i++) {
          const x = f.x + (i - 2) * f.r * 0.2;
          const y0 = f.y - reach * ((i * 0.23) % 1);
          ctx.lineWidth = 2.5;
          ctx.beginPath(); ctx.moveTo(x, y0); ctx.quadraticCurveTo(x + 10, y0 - 30, x, y0 - 60); ctx.stroke();
        }
        break;
      }
      case 'lullaby': {
        // 자장가: 화면 위로 둥실 떠가는 양 구름
        const sh = getWorld('fx-sheep') ?? getWorld('w-selkirk');
        ctx.globalAlpha = k < 0.7 ? 0.9 : (1 - k) / 0.3 * 0.9;
        ctx.fillStyle = 'rgba(80,60,140,0.18)';
        ctx.fillRect(0, CONFIG.fieldTop, W, CONFIG.barricadeY - CONFIG.fieldTop);
        for (let i = 0; i < 6; i++) {
          const x = ((i + 0.5) / 6) * W + Math.sin(k * 6 + i) * 14;
          const y = CONFIG.fieldTop + 80 + ((i * 97) % 300) - k * 60;
          if (sh) drawContain(ctx, sh, x, y, 64);
          else text(ctx, 'Zz', x, y, 20, '#d7c8ff');
        }
        break;
      }
      case 'thorns':
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 2;
        for (let i = 0; i < 4; i++) { const a = -Math.PI / 2 + (i - 1.5) * 0.4; ctx.beginPath(); ctx.moveTo(f.x, f.y); ctx.lineTo(f.x + Math.cos(a) * f.r * 1.5, f.y + Math.sin(a) * f.r * 1.5); ctx.stroke(); }
        break;
    }
    ctx.restore();
  }
}

// ───────────────────────── HUD ─────────────────────────

function drawButtonBase(ctx: Ctx, r: Rect, enabled: boolean, base: string, radius = 14): void {
  roundRect(ctx, r.x, r.y + 4, r.w, r.h, radius);
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.fill();
  roundRect(ctx, r.x, r.y, r.w, r.h, radius);
  ctx.fillStyle = enabled ? base : '#8a8090';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = enabled ? '#fff8' : '#fff3';
  ctx.stroke();
}

function fmtTime(sec: number): string {
  const s = Math.ceil(sec);
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

/** 대결 모드(versus.html): 위쪽 띠(시간·스테이지 이름·일시정지·배속)를 그리지 않는다 */
export const renderOpts: { versus: boolean; flipY: number; mark: ((e: Enemy) => string | null) | null } = { versus: false, flipY: 0, mark: null };
/** 대결 모드: 고양이 스킬 칩 세로 위치 */
const chipY0 = () => (renderOpts.versus ? 14 : 130);
const chipStep = () => (renderOpts.versus ? 50 : 58);

function drawHud(ctx: Ctx, game: Game, t: number, pressed: string | null): void {
  if (!renderOpts.versus) drawHudTop(ctx, game);
  drawHudRest(ctx, game, t, pressed);
}

function drawHudTop(ctx: Ctx, game: Game): void {
  const g = ctx.createLinearGradient(0, 0, 0, 64);
  g.addColorStop(0, 'rgba(30,15,30,0.85)'); g.addColorStop(1, 'rgba(30,15,30,0.4)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, 64);
  roundRect(ctx, 60, 14, 78, 32, 16); ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.fill();
  if (game.stage.endless) text(ctx, `🌊 ${game.wave}`, 99, 30, 17, '#9fe3ff');
  else text(ctx, game.time >= game.stage.duration ? '보스' : fmtTime(game.timeLeft), 99, 30, 17, game.timeLeft < 15 ? '#ff8a8a' : '#fff');
  const title = game.stage.endless ? '♾️ 무한 모드' : `${game.stage.hard ? "🔥" : ""}${game.stage.no}단계 · ${game.stage.name.replace("[보스] ", "")}`;
  text(ctx, title, 334, 30, fitSize(ctx, title, 17, 292, 11), game.stage.hard ? "#ffb3a8" : game.stage.endless ? '#9fe3ff' : "#fff");
  if (game.ffT > 0) {
    roundRect(ctx, 142, 18, 40, 24, 12); ctx.fillStyle = 'rgba(120,200,255,0.75)'; ctx.fill();
    const ffi = getWorld('ui-ff');
    if (ffi) ctx.drawImage(ffi, 148, 19, 28, 22); else text(ctx, '⏩', 162, 30, 14, '#fff', 'center', false);
  }
  if (game.comboLive) {
    const k = 1 - (game.time - game.lastKillT) / 2.5;
    const big = Math.min(1.3, 1 + game.combo / 300);
    // 오른쪽 위 (조합 칩 위쪽 칸): 글자는 오른쪽 끝에 맞춰 커져도 화면 밖/칩과 겹치지 않게
    const ctext = `콤보 ${game.combo}`;
    text(ctx, ctext, W - 10, 82, fitSize(ctx, ctext, 18 * big, 150, 12), game.combo >= 50 ? '#ff8a3d' : '#ffd84d', 'right');
    ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.fillRect(W - 110, 98, 100, 4);
    ctx.fillStyle = '#ffd84d'; ctx.fillRect(W - 110, 98, 100 * Math.max(0, k), 4);
  }
  if (game.weather.id !== 'clear') {
    roundRect(ctx, W / 2 - 52, 68, 104, 22, 11); ctx.fillStyle = 'rgba(20,30,60,0.55)'; ctx.fill();
    const wi = getWorld(`w-${game.weather.id}`);
    if (wi) { ctx.drawImage(wi, W / 2 - 48, 67, 24, 24); text(ctx, game.weather.name, W / 2 + 10, 79, 12, '#d6ecff'); }
    else text(ctx, `${game.weather.icon} ${game.weather.name}`, W / 2, 79, 12, '#d6ecff');
  }
  if (game.heatLv > 0) {
    const hy = game.weather.id !== 'clear' ? 94 : 68;
    roundRect(ctx, W / 2 - 60, hy, 120, 24, 12); ctx.fillStyle = 'rgba(120,30,0,0.6)'; ctx.fill();
    const ht = `🔥 경보 ${game.heatLv}단계`;
    text(ctx, ht, W / 2, hy + 12, fitSize(ctx, ht, 13, 112, 10), '#ffc27a');
  }
  // 진행 바
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.fillRect(10, 56, W - 20, 6);
  ctx.fillStyle = '#ffcf5a';
  ctx.fillRect(10, 56, (W - 20) * game.progress, 6);
}

function drawHudRest(ctx: Ctx, game: Game, t: number, pressed: string | null): void {
  for (const b of HUD_BUTTONS) {
    const r = b.rect;
    if (renderOpts.versus && (b.id.type === 'pause' || b.id.type === 'speed')) continue;
    ctx.save();
    if (pressed === buttonKey(b.id)) ctx.translate(0, 3);
    if (b.id.type === 'pause') {
      drawButtonBase(ctx, r, true, '#9b7bd6');
      text(ctx, 'Ⅱ', r.x + r.w / 2, r.y + r.h / 2, 18, '#fff');
    } else if (b.id.type === 'speed') {
      drawButtonBase(ctx, r, true, game.speed > 1 ? '#ff9f43' : '#9b7bd6');
      text(ctx, `x${game.speed}`, r.x + r.w / 2, r.y + r.h / 2, 15, '#fff');
    } else if (b.id.type === 'bell') {
      if (!game.bellReady) { ctx.restore(); continue; }
      const cx = r.x + r.w / 2, cy = r.y + r.h / 2, p = 1 + Math.sin(t * 8) * 0.08;
      circle(ctx, cx, cy, r.w / 2 * p + 4, 'rgba(255,80,80,0.35)');
      const bi = getWorld('emg-bell');
      if (bi) ctx.drawImage(bi, cx - r.w / 2 * p, cy - r.h / 2 * p, r.w * p, r.h * p);
      else text(ctx, '🔔', cx, cy, 30 * p, '#fff');
      text(ctx, '비상벨!', cx, r.y + r.h + 8, 12, '#ffd84d');
    } else if (b.id.type === 'rally') {
      const cx = r.x + r.w / 2;
      const cy = r.y + r.h / 2;
      const ready = game.canRally();
      circle(ctx, cx, cy + 3, r.w / 2, 'rgba(0,0,0,0.3)');
      circle(ctx, cx, cy, r.w / 2, ready ? '#ffcf5a' : '#8a8090');
      ctx.save();
      ctx.beginPath(); ctx.arc(cx, cy, r.w / 2 - 3, 0, Math.PI * 2); ctx.clip();
      iconFace(ctx, game.hero.def.id, cx, cy, r.w / 2 - 3, () => drawFaceAt(ctx, game.hero.def.look, cx, cy + 4, 20, t));
      if (game.rallyCd > 0) {
        ctx.fillStyle = 'rgba(30,15,30,0.6)';
        ctx.beginPath(); ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, r.w / 2, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (game.rallyCd / game.heroRally.cd));
        ctx.closePath(); ctx.fill();
      }
      ctx.restore();
      ctx.lineWidth = 3;
      ctx.strokeStyle = ready ? `rgba(255,255,220,${0.6 + 0.4 * Math.sin(t * 6)})` : '#fff4';
      ctx.beginPath(); ctx.arc(cx, cy, r.w / 2, 0, Math.PI * 2); ctx.stroke();
      text(ctx, game.rallyCd > 0 ? `${Math.ceil(game.rallyCd)}` : '응원!', cx, r.y + r.h + 4, 13, '#fff');
    }
    ctx.restore();
  }

  // 레벨 / 경험치
  if (!renderOpts.versus) {
  roundRect(ctx, 10, 72, 170, 46, 10);
  ctx.fillStyle = 'rgba(140,40,60,0.85)';
  ctx.fill();
  ctx.save();
  roundRect(ctx, 12, 74, 44, 42, 8); ctx.clip();
  ctx.fillStyle = '#ffe1c2'; ctx.fillRect(12, 74, 44, 42);
  iconFace(ctx, game.hero.def.id, 34, 95, 22, () => drawFaceAt(ctx, game.hero.def.look, 34, 100, 15, t));
  ctx.restore();
  text(ctx, `Lv.${game.level}`, 62, 88, 15, '#fff', 'left');
  text(ctx, `${Math.floor(game.xp)}/${game.xpNeed}`, 172, 88, 12, '#ffe0e8', 'right');
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.fillRect(62, 102, 110, 8);
  ctx.fillStyle = '#ffd84d';
  ctx.fillRect(62, 102, (110 * game.xp) / game.xpNeed, 8);
  }

  // 왼쪽: 깨어난 고양이 스킬 목록
  const active = game.squad.filter((m) => m.level > 0);
  active.forEach((m, i) => drawSkillChip(ctx, m, 12, chipY0() + i * chipStep(), t));
  const gens = (Object.keys(game.generic) as (keyof typeof game.generic)[]).filter((k) => k !== 'snack' && game.generic[k] > 0 && !renderOpts.versus);
  gens.forEach((k, i) => {
    const y = 130 + (active.length + i) * 58;
    circle(ctx, 36, y + 22, 22, 'rgba(30,15,30,0.7)');
    text(ctx, GENERIC[k].icon, 36, y + 22, 20, '#fff', 'center', false);
    text(ctx, `${game.generic[k]}`, 52, y + 38, 12, '#ffe98a');
  });

  // 보스 체력
  const boss = game.enemies.find((e) => e.def.boss && !e.dead);
  if (boss) {
    roundRect(ctx, 120, 126, 300, 18, 9); ctx.fillStyle = 'rgba(30,15,30,0.75)'; ctx.fill();
    roundRect(ctx, 122, 128, 296 * (boss.hp / boss.maxHp), 14, 7); ctx.fillStyle = '#ff5a6e'; ctx.fill();
    text(ctx, `👑 ${boss.def.name}`, W / 2, 135, 12, '#fff');
  }

  // 하단 바리케이드 체력
  const ratio = Math.max(0, game.hp / game.maxHp);
  roundRect(ctx, 62, CONFIG.height - 38, 420, 24, 12); ctx.fillStyle = 'rgba(40,20,40,0.7)'; ctx.fill();
  if (ratio > 0) {
    roundRect(ctx, 64, CONFIG.height - 36, 416 * ratio, 20, 10);
    ctx.fillStyle = ratio > 0.5 ? '#6fd67a' : ratio > 0.25 ? '#ffc94d' : '#ff6b6b';
    ctx.fill();
  }
  if (game.shield > 0) {
    roundRect(ctx, 64, CONFIG.height - 36, Math.min(416, 416 * (game.shield / game.maxHp)), 20, 10);
    ctx.fillStyle = 'rgba(140,200,255,0.75)';
    ctx.fill();
  }
  text(ctx, `🛡 ${Math.ceil(game.hp)} / ${game.maxHp}${game.shield > 0 ? ` (+${Math.ceil(game.shield)})` : ''}`, W / 2, CONFIG.height - 26, 13, '#fff');
  ctx.save();
  ctx.beginPath(); ctx.arc(34, CONFIG.height - 28, 24, 0, Math.PI * 2);
  ctx.fillStyle = '#bfe6ff'; ctx.fill();
  ctx.clip();
  const girl = getWorld(ratio > 0.6 ? 'girl-happy' : ratio > 0.3 ? 'girl-worried' : 'girl-cry');
  if (girl) {
    const gw = 54;
    const gh = (gw * girl.naturalHeight) / girl.naturalWidth;
    const bob = Math.sin(t * 2) * 1;
    ctx.drawImage(girl, 34 - gw / 2, CONFIG.height - 28 - 23 + bob, gw, gh);
  } else {
    ctx.translate(34, CONFIG.height - 24);
    ctx.scale(0.7, 0.7);
    drawGirl(ctx, 0, 0, ratio, t);
  }
  ctx.restore();
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(34, CONFIG.height - 28, 24, 0, Math.PI * 2); ctx.stroke();

  if (game.banner && game.banner.t > 0) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, game.banner.t * 2);
    const bs = fitSize(ctx, game.banner.text, 19, W - 190, 12);
    ctx.font = `bold ${bs}px ${FONT}`;
    const bw = Math.min(W - 150, ctx.measureText(game.banner.text).width + 48);
    roundRect(ctx, W / 2 - bw / 2, 180, bw, 48, 24);
    ctx.fillStyle = 'rgba(255,95,158,0.92)';
    ctx.fill();
    text(ctx, game.banner.text, W / 2, 204, bs, '#fff');
    ctx.restore();
  }
}

/** 말풍선 + 손가락 안내 */
function tutBubble(ctx: Ctx, x: number, y: number, w: number, lines: string[], t: number): void {
  const h = 18 + lines.length * 24;
  const bob = Math.sin(t * 3) * 3;
  ctx.save();
  ctx.translate(0, bob);
  roundRect(ctx, x, y, w, h, 16);
  ctx.fillStyle = 'rgba(255,250,240,0.97)';
  ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = '#3b2228'; ctx.stroke();
  lines.forEach((ln, i) => text(ctx, ln, x + w / 2, y + 21 + i * 24, i === 0 ? 17 : 14, i === 0 ? '#ff5f8a' : '#3b2228', 'center', false));
  ctx.restore();
}

function tutFinger(ctx: Ctx, x: number, y: number, t: number, up = true): void {
  const d = Math.abs(Math.sin(t * 4)) * 12;
  ctx.save();
  ctx.translate(x, y + (up ? d : -d));
  if (!up) ctx.rotate(Math.PI);
  text(ctx, '👆', 0, 0, 42, '#fff', 'center', false);
  ctx.restore();
}

/** 첫 판 튜토리얼 안내 */
function drawTutorial(ctx: Ctx, game: Game, t: number): void {
  if (game.pickAnim) return;
  if (game.tutStep === 0 && game.choice) {
    const off = (CONFIG.height - 960) / 2;
    tutBubble(ctx, 40, 740 + off, W - 80, ['레벨업! 카드 1장을 골라요', 'NEW 카드를 고르면 고양이 친구가 합류해요'], t);
    const ni = Math.max(0, game.choice.findIndex((c) => c.type === 'new'));
    const r = CHOICE_BUTTONS[ni].rect;
    tutFinger(ctx, r.x + r.w / 2, r.y + r.h + 4, t);
    return;
  }
  if (game.tutStep === 0 && !game.choice && game.time < 5) {
    tutBubble(ctx, 40, CONFIG.height * 0.4, W - 80, ['🎯 목표: 시간이 끝날 때까지', '바리케이드(아래 초록 막대)를 지켜요!'], t);
    return;
  }
  if (game.tutStep === 0 && !game.choice && game.time < 11) {
    tutBubble(ctx, 50, CONFIG.height * 0.42, W - 100, ['고양이들은 자동으로 공격해요!', '적을 물리치면 경험치가 쌓여 레벨업해요'], t);
    return;
  }
  if (game.tutStep === 3 && !game.choice) {
    // 조준 배우기: 손가락이 전장 위를 좌우로 끄는 시늉
    const fx = W / 2 + Math.sin(t * 1.6) * 120;
    const fy = CONFIG.height * 0.45;
    tutBubble(ctx, 40, CONFIG.height * 0.25, W - 80, ['화면을 꾹 누르고 끌어 봐요!', '대장이 그곳을 집중 공격해요 (공격력 UP)'], t);
    ctx.save();
    ctx.globalAlpha = 0.5;
    ctx.strokeStyle = '#ffd84d'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(fx, fy, 30, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
    tutFinger(ctx, fx, fy + 10, t);
    return;
  }
  if (game.tutStep === 2 && !game.choice) {
    const active = game.squad.filter((m) => m.level > 0);
    const i = active.findIndex((m) => game.canUlt(m.slot));
    if (i >= 0) {
      tutBubble(ctx, 80, 130 + i * 58 - 8, 270, ['고양이 얼굴을 눌러봐요!', '필살기: 4초 동안 폭주 공격'], t);
      tutFinger(ctx, 36, 130 + i * 58 + 62, t);
    }
    return;
  }
  if (game.tutStep === 1 && !game.choice && game.time > 16 && game.canRally()) {
    const rb = HUD_BUTTONS.find((b) => b.id.type === 'rally')!.rect;
    tutBubble(ctx, W - 300, rb.y - 120, 280, ['응원 버튼을 눌러봐요!', '바리케이드 회복 + 모두 공격 UP'], t);
    tutFinger(ctx, rb.x + rb.w / 2, rb.y - 20, t, false);
  }
}

/** 보스 등장 컷인: 얼굴 그림이 옆에서 미끄러져 들어오는 띠 */
function drawBossIntro(ctx: Ctx, game: Game): void {
  const bi = game.bossIntro!;
  const e = game.time - bi.at;
  if (e > 2.6) return;
  const inK = Math.min(1, e / 0.35);
  const outK = e > 2.2 ? (e - 2.2) / 0.4 : 0;
  const ease = 1 - Math.pow(1 - inK, 3);
  const cy = CONFIG.height * 0.36;
  const bh = 150;
  ctx.save();
  ctx.globalAlpha = 1 - outK;
  // 띠
  ctx.save();
  ctx.translate(0, cy);
  ctx.transform(1, -0.08, 0, 1, 0, 0);
  ctx.fillStyle = 'rgba(20,8,16,0.85)';
  ctx.fillRect(-20, -bh / 2, (W + 40) * ease, bh);
  ctx.fillStyle = '#ff4d6d';
  ctx.fillRect(-20, -bh / 2 - 6, (W + 40) * ease, 6);
  ctx.fillRect(W + 20 - (W + 40) * ease, bh / 2, (W + 40) * ease, 6);
  ctx.restore();
  // 얼굴들
  const n = bi.kinds.length;
  bi.kinds.forEach((kd, i) => {
    const img = getWorld(`boss-${kd}`);
    const size = n > 1 ? 120 : 140;
    const x = W - 20 - size / 2 - i * (size + 10) + (1 - ease) * 300;
    const y = cy - 10 + i * 6;
    if (img) {
      ctx.save();
      ctx.beginPath(); ctx.arc(x, y, size / 2, 0, Math.PI * 2); ctx.closePath();
      ctx.fillStyle = '#fff'; ctx.fill();
      ctx.clip();
      ctx.drawImage(img, x - size / 2, y - size / 2, size, size);
      ctx.restore();
      ctx.strokeStyle = '#ff4d6d'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(x, y, size / 2, 0, Math.PI * 2); ctx.stroke();
    }
  });
  const names = bi.kinds.map((kd) => ENEMIES[kd].name).join(' & ');
  const tx = 24 - (1 - ease) * 200;
  text(ctx, '⚠ 경고', tx + 70, cy - 36, 22, '#ff8fa3', 'center');
  text(ctx, names, tx, cy + 4, n > 1 ? 24 : 30, '#fff', 'left');
  text(ctx, '쓰러뜨리면 승리!', tx, cy + 40, 16, '#ffe98a', 'left');
  ctx.restore();
}

/** 그림을 (cx, cy) 중심, 긴 변 size 크기로 비율 유지해서 그린다 */
const scaledCache = new Map<HTMLImageElement | HTMLCanvasElement, Map<number, HTMLCanvasElement>>();
/** 큰 그림을 작게 그릴 때: 그 크기로 줄인 그림을 한 번만 만들어 둔다 */
function scaledTo(img: HTMLImageElement | HTMLCanvasElement, w: number, h: number): HTMLCanvasElement | HTMLImageElement {
  const px = Math.ceil(Math.max(w, h) * textK);
  const iw = (img as HTMLImageElement).naturalWidth || img.width;
  if (px * 1.5 >= iw) return img; // 원본이 이미 작으면 그대로
  let m = scaledCache.get(img);
  if (!m) { m = new Map(); scaledCache.set(img, m); }
  const bucket = Math.ceil(px / 8) * 8;
  let c = m.get(bucket);
  if (!c) {
    const ih = (img as HTMLImageElement).naturalHeight || img.height;
    const k = bucket / Math.max(iw, ih);
    c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(iw * k));
    c.height = Math.max(1, Math.round(ih * k));
    let cc: CanvasRenderingContext2D;
    try { cc = get2d(c); } catch { return img; } // 메모리가 모자라면 원본 그림을 그대로 쓴다
    cc.imageSmoothingQuality = 'high';
    cc.drawImage(img, 0, 0, c.width, c.height);
    scaledCache.get(img)?.set(bucket, c);
  }
  return c;
}

function drawContain(ctx: Ctx, img: HTMLImageElement | HTMLCanvasElement, cx: number, cy: number, size: number): void {
  const iw = (img as HTMLImageElement).naturalWidth || img.width;
  const ih = (img as HTMLImageElement).naturalHeight || img.height;
  const k = size / Math.max(iw, ih);
  const w = iw * k;
  const h = ih * k;
  ctx.drawImage(scaledTo(img, w, h), cx - w / 2, cy - h / 2, w, h);
}

function drawSkillChip(ctx: Ctx, m: Member, x: number, y: number, t: number): void {
  const col = RARITY_COLOR[m.def.rarity];
  circle(ctx, x + 24, y + 22, 24, col);
  ctx.save();
  ctx.beginPath(); ctx.arc(x + 24, y + 22, 21, 0, Math.PI * 2); ctx.clip();
  ctx.fillStyle = '#3d2a40'; ctx.fillRect(x, y, 48, 48);
  iconFace(ctx, m.def.id, x + 24, y + 22, 21, () => drawFaceAt(ctx, m.def.look, x + 24, y + 28, 14, t));
  ctx.restore();
  // 필살기 쿨타임 / 준비 완료 / 폭주 중
  const cx = x + 24;
  const cy = y + 22;
  if (m.ultT > 0) {
    ctx.save();
    ctx.strokeStyle = `hsl(${(t * 400) % 360}, 100%, 60%)`;
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(cx, cy, 26, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (m.ultT / ULT_DUR)); ctx.stroke();
    ctx.restore();
  } else if (m.ultCd > 0) {
    ctx.save();
    ctx.fillStyle = 'rgba(20,10,20,0.55)';
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, 21, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (m.ultCd / ULT_CD)); ctx.closePath(); ctx.fill();
    ctx.restore();
  } else {
    const pulse = 0.6 + Math.sin(t * 6) * 0.4;
    ctx.save();
    // 그림자 흐림(shadowBlur) 대신 반투명 굵은 선으로 빛나는 느낌
    ctx.strokeStyle = `rgba(255,216,77,${0.25 * pulse})`; ctx.lineWidth = 12;
    ctx.beginPath(); ctx.arc(cx, cy, 26, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = '#ffd84d'; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.arc(cx, cy, 26, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
    text(ctx, '탭!', x + 66, y + 22, 13, '#ffd84d', 'center', false);
  }
  circle(ctx, x + 42, y + 38, 10, '#2a1a22');
  text(ctx, `${m.level}`, x + 42, y + 38, 12, '#ffe98a', 'center', false);
}

/** 왼쪽 고양이 얼굴(필살기 버튼) 위치: 누른 곳에 있는 고양이 슬롯 */
export function chipAt(game: Game, x: number, y: number): number | null {
  const active = game.squad.filter((m) => m.level > 0);
  for (let i = 0; i < active.length; i++) {
    const cx = 12 + 24;
    const cy = chipY0() + i * chipStep() + 22;
    if (Math.hypot(x - cx, y - cy) <= 30) return active[i].slot;
  }
  return null;
}

// ───────────────────────── 스킬 선택 / 오버레이 ─────────────────────────

export function cardInfo(game: Game, c: Card) {
  if (c.type === 'new') {
    const m = game.squad[c.slot];
    return { title: m.def.name, sub: m.guest && game.tmrCat === m.def.id ? '🎁 내일 또 오면 진짜 식구!' : m.def.skillName, desc: m.weapon.intro, badge: m.guest ? '체험' : 'NEW', color: RARITY_COLOR[m.def.rarity], look: m.def.look as CatLook | null, icon: m.weapon.icon, iconId: `w-${m.def.id}` };
  }
  if (c.type === 'mod') {
    const m = game.squad[c.slot];
    const mod = m.weapon.mods.find((x) => x.id === c.mod)!;
    return { title: mod.name, sub: `${m.def.name} · ${m.def.skillName}`, desc: mod.desc, badge: '', color: RARITY_COLOR[m.def.rarity], look: m.def.look as CatLook | null, icon: m.weapon.icon, iconId: `w-${m.def.id}` };
  }
  if (c.type === 'evolve') {
    const m = game.squad[c.slot];
    return { title: `${m.def.skillName} 각성`, sub: `${m.def.name} · EVOLUTION`, desc: '스킬이 각성! 피해 +60%, 공격 속도 +33%, 투사체·범위도 늘어나요.', badge: '각성', color: '#ffd84d', look: m.def.look as CatLook | null, icon: m.weapon.icon, iconId: `w-${m.def.id}` };
  }
  const g = GENERIC[c.id];
  return { title: g.name, sub: c.id === 'snack' ? '회복' : `${game.generic[c.id] + 1}단계`, desc: g.desc, badge: '강화', color: '#7ad99a', look: null as CatLook | null, icon: g.icon, iconId: `g-${c.id}` };
}

function drawChoice(ctx: Ctx, game: Game, t: number, pressed: string | null): void {
  const off = (CONFIG.height - 960) / 2;
  ctx.fillStyle = 'rgba(25,12,25,0.78)';
  ctx.fillRect(0, 0, W, CONFIG.height);
  const band = ctx.createLinearGradient(0, 0, W, 0);
  band.addColorStop(0, 'rgba(160,100,20,0)'); band.addColorStop(0.5, 'rgba(200,140,40,0.95)'); band.addColorStop(1, 'rgba(160,100,20,0)');
  ctx.fillStyle = band;
  ctx.fillRect(0, 128 + off, W, 46);
  ctx.fillStyle = '#ffdc7a';
  ctx.fillRect(0, 128 + off, W, 2); ctx.fillRect(0, 172 + off, W, 2);
  text(ctx, '스킬 선택', W / 2, 151 + off, 26, '#fff');
  if (game.pendingLevels > 1) text(ctx, `남은 선택 ${game.pendingLevels}`, W / 2, 112 + off, 14, '#ffe98a');

  const pa = game.pickAnim;
  const cards = pa ? [] : game.choice ?? [];
  cards.forEach((c, i) => {
    const r = CHOICE_BUTTONS[i].rect;
    ctx.save();
    if (pressed === `card:${i}`) ctx.translate(0, 4);
    drawCard(ctx, game, c, r, t, 1);
    ctx.restore();
  });

  if (pa) {
    // 고른 카드가 가운데로 커지는 연출
    const k = 1 - pa.t / 0.7;
    const from = CHOICE_BUTTONS[pa.index].rect;
    const ease = 1 - Math.pow(1 - Math.min(1, k * 2.2), 3);
    const sc = 1 + 0.35 * ease;
    const cx = from.x + from.w / 2 + (W / 2 - from.x - from.w / 2) * ease;
    const cy = from.y + from.h / 2;
    ctx.save();
    ctx.globalAlpha = k > 0.8 ? (1 - k) * 5 : 1;
    ctx.translate(cx, cy);
    ctx.scale(sc, sc);
    const glow = ctx.createRadialGradient(0, 0, 20, 0, 0, 260);
    glow.addColorStop(0, 'rgba(255,230,150,0.55)'); glow.addColorStop(1, 'rgba(255,230,150,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(-260, -260, 520, 520);
    drawCard(ctx, game, pa.card, { x: -from.w / 2, y: -from.h / 2, w: from.w, h: from.h }, t, 1);
    ctx.restore();
    return;
  }

  const rb = CHOICE_BUTTONS[3].rect;
  text(ctx, `이번 전투 갱신 횟수: ${game.rerolls}/${CONFIG.rerolls}`, W / 2, rb.y - 16, 13, '#d9c9d6');
  ctx.save();
  if (pressed === 'reroll') ctx.translate(0, 3);
  drawButtonBase(ctx, rb, game.rerolls > 0, '#3d8fe0', 31);
  ctx.strokeStyle = '#ffffff55';
  ctx.lineWidth = 6;
  for (const dx of [26, 44]) { ctx.beginPath(); ctx.moveTo(rb.x + dx, rb.y + rb.h - 6); ctx.lineTo(rb.x + dx + 18, rb.y + 6); ctx.stroke(); }
  for (const dx of [rb.w - 62, rb.w - 44]) { ctx.beginPath(); ctx.moveTo(rb.x + dx, rb.y + rb.h - 6); ctx.lineTo(rb.x + dx + 18, rb.y + 6); ctx.stroke(); }
  text(ctx, '🔄 스킬 갱신', rb.x + rb.w / 2, rb.y + rb.h / 2, 21, '#fff');
  ctx.restore();
}

function drawCard(ctx: Ctx, game: Game, c: Card, r: Rect, t: number, _glow: number): void {
  const info = cardInfo(game, c);
  if (c.type === 'evolve') {
    // 각성 카드: 뒤에서 금빛 햇살이 돈다
    ctx.save();
    ctx.translate(r.x + r.w / 2, r.y + r.h / 2 - 40);
    ctx.rotate(t * 0.8);
    ctx.globalAlpha = 0.55;
    for (let i = 0; i < 12; i++) {
      ctx.rotate(Math.PI / 6);
      ctx.fillStyle = i % 2 ? '#ffd84d' : '#fff3b0';
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-18, -190); ctx.lineTo(18, -190); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
  // 카드 위로 튀어나오는 캐릭터
  if (info.look) {
    ctx.save();
    const g = ctx.createRadialGradient(r.x + r.w / 2, r.y - 10, 10, r.x + r.w / 2, r.y - 10, 110);
    g.addColorStop(0, info.color + 'aa'); g.addColorStop(1, info.color + '00');
    ctx.fillStyle = g;
    ctx.fillRect(r.x - 30, r.y - 130, r.w + 60, 200);
    const cid = c.type !== 'generic' ? game.squad[c.slot].def.id : '';
    const art = cid ? getArt(cid, 'card') : null;
    const full = cid && !art ? getArt(cid, 'full') : null;
    if (full) {
      // 일러스트 상반신을 카드 위에 액자처럼
      const bx = r.x + 6;
      const by = r.y - 124;
      const bw = r.w - 12;
      const bh = 170;
      ctx.save();
      roundRect(ctx, bx, by, bw, bh, 12);
      ctx.clip();
      drawBustArt(ctx, cid, full, bx, by, bw, bh);
      const fade = ctx.createLinearGradient(0, by + bh - 50, 0, by + bh);
      fade.addColorStop(0, 'rgba(0,0,0,0)'); fade.addColorStop(1, 'rgba(20,10,20,0.45)');
      ctx.fillStyle = fade;
      ctx.fillRect(bx, by, bw, bh);
      ctx.restore();
      roundRect(ctx, bx, by, bw, bh, 12);
      ctx.strokeStyle = '#2a1420';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.strokeStyle = info.color;
      ctx.lineWidth = 1.5;
      roundRect(ctx, bx + 3, by + 3, bw - 6, bh - 6, 10);
      ctx.stroke();
    } else if (art) {
      const h = 150;
      const w = (art.naturalWidth / art.naturalHeight) * h;
      ctx.drawImage(art, r.x + r.w / 2 - w / 2, r.y + 40 - h, w, h);
    } else if (cid && artPending(cid, 'full')) {
      // 일러스트를 아직 받는 중: 옛 코드 그림을 잠깐 보여 주지 말고 빛만 (받으면 바로 그려진다)
    } else {
      ctx.translate(r.x + r.w / 2 - 14, r.y + 40);
      ctx.scale(2.9, 2.9);
      drawCatLookToon(ctx, 'card', info.look, 20, { ...IDLE_POSE, t, attacking: true, swing: 0 }, 1.1);
    }
    ctx.restore();
  } else {
    const gi = info.iconId ? getWorld(info.iconId) : null;
    if (gi) drawContain(ctx, gi, r.x + r.w / 2, r.y - 30, 96);
    else text(ctx, info.icon, r.x + r.w / 2, r.y - 30, 72, '#fff', 'center', false);
  }
  // 카드 본체 (왼쪽 위가 잘린 종이 카드)
  const cut = 54;
  const shape = () => {
    ctx.beginPath();
    ctx.moveTo(r.x, r.y + cut);
    ctx.lineTo(r.x + cut, r.y);
    ctx.lineTo(r.x + r.w, r.y);
    ctx.lineTo(r.x + r.w, r.y + r.h);
    ctx.lineTo(r.x, r.y + r.h);
    ctx.closePath();
  };
  ctx.save();
  ctx.translate(0, 6); shape(); ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fill();
  ctx.restore();
  shape();
  ctx.fillStyle = '#fbf6ef';
  ctx.fill();
  ctx.save();
  shape(); ctx.clip();
  const top = ctx.createLinearGradient(0, r.y, 0, r.y + 96);
  top.addColorStop(0, info.color); top.addColorStop(1, '#fbf6ef');
  ctx.fillStyle = top;
  ctx.fillRect(r.x, r.y, r.w, 96);
  ctx.restore();
  // 스킬 아이콘
  const ix = r.x + r.w - 42;
  const iy = r.y + 48;
  circle(ctx, ix, iy, 34, '#2a1a22');
  const ig = ctx.createRadialGradient(ix - 8, iy - 10, 4, ix, iy, 32);
  ig.addColorStop(0, '#ffffff'); ig.addColorStop(1, info.color);
  circle(ctx, ix, iy, 30, '#000');
  ctx.fillStyle = ig;
  ctx.beginPath(); ctx.arc(ix, iy, 30, 0, Math.PI * 2); ctx.fill();
  const wimg = info.iconId ? getWorld(info.iconId) : null;
  if (wimg) {
    ctx.save();
    ctx.beginPath(); ctx.arc(ix, iy, 30, 0, Math.PI * 2); ctx.clip();
    drawContain(ctx, wimg, ix, iy, 50);
    ctx.restore();
  } else text(ctx, info.icon, ix, iy + 1, 30, '#fff', 'center', false);
  if (c.type === 'mod') {
    circle(ctx, ix + 24, iy + 24, 12, '#1d3b22');
    text(ctx, `${c.next}`, ix + 24, iy + 24, 14, '#ffffff', 'center', false);
  }
  // 배지
  if (info.badge === 'NEW' || info.badge === '체험' || info.badge === '강화' || info.badge === '각성') {
    const bx = r.x - 6;
    const by = r.y + 84;
    ctx.fillStyle = info.badge === 'NEW' ? '#ffcf3a' : info.badge === '체험' ? '#5fc8ff' : info.badge === '각성' ? '#ff5fa0' : '#7ad99a';
    ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + 70, by); ctx.lineTo(bx + 84, by + 13); ctx.lineTo(bx + 70, by + 26); ctx.lineTo(bx, by + 26); ctx.closePath(); ctx.fill();
    text(ctx, info.badge, bx + 36, by + 13, 16, info.badge === 'NEW' ? '#7a3a00' : info.badge === '체험' ? '#0b3a5a' : info.badge === '각성' ? '#fff' : '#1d3b22', 'center', false);
  }
  // 이름 띠
  ctx.fillStyle = '#5a2c1c';
  ctx.fillRect(r.x, r.y + 112, r.w, 50);
  ctx.fillStyle = '#7a4430';
  ctx.fillRect(r.x, r.y + 112, r.w, 3);
  text(ctx, info.title, r.x + r.w / 2, r.y + 131, fitSize(ctx, info.title, 17, r.w - 12, 12), '#fff', 'center', false);
  text(ctx, info.sub, r.x + r.w / 2, r.y + 151, fitSize(ctx, info.sub, 11, r.w - 10, 9), '#ffd9a8', 'center', false);
  const tags = c.type === 'new' ? synergiesOf(game.squad[c.slot].def.id) : [];
  // 설명: 아래 조합 띠와 겹치지 않는 칸 안에 다 들어가도록 글자를 줄인다
  const descTop = r.y + 172;
  const descBottom = tags.length ? r.y + r.h - 20 - (tags.length - 1) * 24 - 14 : r.y + r.h - 8;
  let ds = 14;
  let lines = wrap(ctx, info.desc, r.w - 18, ds);
  while (ds > 10 && lines.length * ds * 1.45 > descBottom - descTop) { ds -= 1; lines = wrap(ctx, info.desc, r.w - 16, ds); }
  const lh = ds * 1.45;
  lines.slice(0, Math.floor((descBottom - descTop) / lh)).forEach((ln, i) => text(ctx, ln, r.x + r.w / 2, descTop + lh / 2 + 2 + i * lh, ds, '#4a3a40', 'center', false));
  // 새 고양이가 합류하면 채워지는 조합
  tags.forEach((def, i) => {
    const st = game.synergies.find((x) => x.def.id === def.id)!;
    const next = st.count + 1;
    const need = def.tiers.find(([n]) => n > st.count)?.[0] ?? def.tiers[def.tiers.length - 1][0];
    const reach = def.tiers.some(([n]) => n === next);
    const y = r.y + r.h - 20 - (tags.length - 1 - i) * 24;
    ctx.fillStyle = reach ? '#ffe9a8' : '#efe6dc';
    roundRect(ctx, r.x + 8, y - 10, r.w - 16, 20, 10);
    ctx.fill();
    const tg = `${def.icon} ${def.name} ${next}/${need}${reach ? ' 달성!' : ''}`;
    text(ctx, tg, r.x + r.w / 2, y, fitSize(ctx, tg, 12, r.w - 22, 9), reach ? '#c25a00' : '#6b5560', 'center', false);
  });
}

/** 전투 중 오른쪽: 지금 팀의 조합 (달성한 것은 진하게) */
function drawSynergyHud(ctx: Ctx, game: Game): void {
  const list = game.synergies.filter((s) => s.count > 0).sort((a, b) => b.tier - a.tier || b.count - a.count).slice(0, 5);
  let y = renderOpts.versus ? 28 : 132;
  for (const st of list) {
    const need = st.def.tiers.find(([n]) => n > st.count)?.[0] ?? st.def.tiers[st.def.tiers.length - 1][0];
    const on = st.tier >= 0;
    ctx.save();
    ctx.globalAlpha = on ? 0.95 : 0.55;
    ctx.fillStyle = on ? '#2a1420dd' : '#2a142088';
    roundRect(ctx, W - 74, y - 15, 66, 30, 15);
    ctx.fill();
    if (on) { ctx.strokeStyle = st.def.color; ctx.lineWidth = 2; ctx.stroke(); }
    text(ctx, st.def.icon, W - 58, y, 15, '#fff', 'center', false);
    text(ctx, `${st.count}/${need}`, W - 30, y, 13, on ? st.def.color : '#d9c9d6', 'center', false);
    ctx.restore();
    y += 36;
  }
}

function drawPause(ctx: Ctx, pressed: string | null): void {
  ctx.fillStyle = 'rgba(25,12,25,0.7)';
  ctx.fillRect(0, 0, W, CONFIG.height);
  text(ctx, '일시정지', W / 2, 340 + (CONFIG.height - 960) / 2, 44, '#fff');
  for (const b of PAUSE_BUTTONS) {
    const r = b.rect;
    ctx.save();
    if (pressed === buttonKey(b.id)) ctx.translate(0, 3);
    const on = sound.sfxOn || sound.musicOn;
    const [col, label] = b.id.type === 'quit' ? ['#c06080', '포기하고 나가기'] : b.id.type === 'sound' ? ['#6aa0e0', on ? '🔊 소리 끄기' : '🔇 소리 켜기'] : ['#8fcf7a', '계속하기'];
    drawButtonBase(ctx, r, true, col);
    text(ctx, label, r.x + r.w / 2, r.y + r.h / 2, 20, '#fff');
    ctx.restore();
  }
}

let pressedKey: string | null = null;

/** 결과 화면 비상용: 기본 글자와 사각형만 쓴다 (버튼 위치는 평소와 같아서 그대로 누를 수 있다) */
function drawResultPlain(ctx: Ctx, game: Game, reward: RewardView | null, err: unknown): void {
  const res = game.result;
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = 'rgba(25,12,25,0.85)';
  ctx.fillRect(0, 0, W, CONFIG.height);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `bold 48px ${FONT}`;
  ctx.fillStyle = res?.victory ? '#ffe98a' : '#ff8a8a';
  ctx.fillText(res?.victory ? '승리! 🎉' : '패배...', W / 2, (CONFIG.height - 960) / 2 + 260);
  if (reward) {
    for (const b of RESULT_BUTTONS) {
      if (b.id.type === 'stats') continue;
      const r = b.rect;
      ctx.fillStyle = b.id.type === 'lobby' ? '#9b7bd6' : '#ffb000';
      ctx.fillRect(r.x, r.y, r.w, r.h);
      ctx.fillStyle = '#fff';
      ctx.font = `bold 22px ${FONT}`;
      ctx.fillText(b.id.type === 'lobby' ? '🏠 홈으로' : '🔁 다시 하기', r.x + r.w / 2, r.y + r.h / 2);
    }
  }
  const msg = String((err as Error)?.message ?? err).slice(0, 70);
  ctx.font = `12px ${FONT}`;
  ctx.fillStyle = '#c9a9c0';
  ctx.fillText(`err: ${msg}`, W / 2, CONFIG.height - 24);
}

/** 처음 1~3단계 결과 화면은 간단하게: 보상·다음 버튼·내일 약속만 (정보가 많으면 첫 판에서 이탈이 커진다) */
export function resultNovice(game: Game): boolean {
  return !game.stage.weekly && !game.stage.endless && !game.stage.hard && game.stage.no > 0 && game.stage.no <= 3;
}

function drawResult(ctx: Ctx, game: Game, t: number, reward: RewardView | null): void {
  const novice = resultNovice(game);
  ctx.fillStyle = 'rgba(25,12,25,0.72)';
  ctx.fillRect(0, 0, W, CONFIG.height);
  ctx.save();
  ctx.translate(0, (CONFIG.height - 960) / 2);
  const res = game.result!;
  // 대장 고양이 앞모습: 이기면 콩콩 뛰고, 지면 기울어져 축 처진다
  const pose = getWorld(`front-${game.squad[0].def.id}`);
  if (pose) {
    const ph = res.victory ? 175 : 150;
    const pw = (pose.naturalWidth / pose.naturalHeight) * ph;
    const hop = res.victory ? Math.abs(Math.sin(t * 4)) * 10 : 0;
    const footY = res.victory ? 212 : 242;
    ellipse(ctx, W / 2, footY + 2, pw * 0.35, 10, 'rgba(0,0,0,0.3)');
    ctx.save();
    ctx.translate(W / 2, footY - hop);
    if (!res.victory) { ctx.rotate(-0.12); ctx.scale(1.04, 0.92); ctx.filter = 'grayscale(0.6) brightness(0.8)'; }
    ctx.drawImage(pose, -pw / 2, -ph, pw, ph);
    ctx.restore();
  }
  if (res.victory) {
    text(ctx, '승리! 🎉', W / 2, 250, 56, '#ffe98a');
    for (let i = 0; i < 3; i++) {
      const on = i < res.stars;
      text(ctx, '★', W / 2 - 80 + i * 80, 330, on ? 60 : 48, on ? '#ffd84d' : '#6b5a66');
    }
    const ex: string[] = [];
    if (res.heat) ex.push(`🔥 경보 ${res.heat}단계`);
    if (res.ffCoins) ex.push(`⏩ 빠른 클리어 +${res.ffCoins}`);
    if ((res.maxCombo ?? 0) >= 25) ex.push(`💥 최대 콤보 ${res.maxCombo}`);
    if (res.thiefLost) ex.push('😾 츄르 도둑 놓침 -15%');
    if (res.awakens) ex.push(`✨ 각성 ${res.awakens}회`);
    if (res.challenge) ex.push(`🔥 도전 Lv.${res.challenge}`);
    if (res.featDone) ex.push('🎖 도전 과제 달성!');
    if (res.comeback) {
      const tr = getWorld('emg-trophy');
      if (tr) ctx.drawImage(tr, W / 2 + 120, 196, 64, 64);
      text(ctx, '역전승!', W / 2 + 152, 270, 16, '#ffd84d');
    }
    if (ex.length && !novice) text(ctx, ex.join(' · '), W / 2, 372, 13, '#ffc27a');
  } else if (game.stage.weekly) {
    text(ctx, '아쉬워요!', W / 2, 268, 44, '#ffb3a8');
  } else if (game.stage.endless) {
    const rv = reward as (RewardView & { wave?: number; newBest?: boolean }) | null;
    text(ctx, `🌊 WAVE ${res.wave ?? game.wave}`, W / 2, 270, 52, '#9fe3ff');
    text(ctx, rv?.newBest ? '🏆 최고 기록 갱신!' : `이번에 버틴 웨이브`, W / 2, 335, 20, rv?.newBest ? '#ffd84d' : '#fff');
  } else {
    text(ctx, '패배...', W / 2, 268, 52, '#ff8a8a');
    const tips = (reward as { tips?: string[] } | null)?.tips ?? [];
    if (tips.length) {
      text(ctx, '💡 다음엔 이렇게 해 봐요', W / 2, 318, 16, '#ffe98a');
      tips.forEach((tp, i) => text(ctx, `· ${tp}`, W / 2, 344 + i * 24, 15, '#fff'));
    } else text(ctx, '고양이를 키우고 새 고양이를 모아서 다시 도전!', W / 2, 345, 17, '#fff');
  }
  text(ctx, `처치 ${res.kills} · 레벨 ${game.level} · ${Math.round(res.progress * 100)}% 진행`, W / 2, 400, 16, '#ffd6e4');
  const wkv = (reward as { weekly?: { score: number; best: number; newBest: boolean } } | null)?.weekly;
  if (wkv) text(ctx, `🏅 점수 ${wkv.score.toLocaleString()}${wkv.newBest ? ' · 이번 주 최고!' : ` · 최고 ${wkv.best.toLocaleString()}`}`, W / 2, 126, 20, '#ffd84d');
  if (reward) {
    roundRect(ctx, 50, 425, W - 100, 132, 18);
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fill();
    text(ctx, reward.firstClear ? '첫 클리어 보상' : '보상', W / 2, 452, 15, '#ffe98a');
    const parts: [string, string, number][] = [['coin', '🪙', reward.coins]];
    if (reward.tuna > 0) parts.push(['tuna', '🥫', reward.tuna]);
    if (reward.yarn > 0) parts.push(['yarn', '🧶', reward.yarn]);
    const pw = 120;
    parts.forEach(([id, emo, n], i) => {
      const px = W / 2 + (i - (parts.length - 1) / 2) * pw;
      const img = getWorld(id);
      if (img) drawContain(ctx, img, px - 26, 495, 34);
      else text(ctx, emo, px - 26, 497, 22, '#fff');
      text(ctx, `${n}`, px - 6, 497, 22, '#fff', 'left');
    });
    const extra = [`집사 경험치 +${reward.exp}`];
    if (reward.heroShards > 0) extra.push(`${CAT_BY_ID[HERO_ID].name} 조각 +${reward.heroShards}`);
    if (reward.items.length) extra.push(`장비 ${reward.items.length}개 획득!`);
    if (reward.discovered > 0) extra.push(`첫 발견 ${reward.discovered}종 🥫+${reward.discovered * 10}`);
    if (!novice) text(ctx, extra.join(' · '), W / 2, 527, 13, '#ffe0ec');
    const bu = (reward as { bondUps?: [string, number][] }).bondUps;
    if (!novice) text(ctx, bu?.length ? `💞 ${bu.map(([n, l]) => `${n} 친밀도 Lv.${l}`).join(' · ')}` : '💞 출전한 고양이들 친밀도 +8~18', W / 2, 546, 12, '#ff9ac0');
  }
  // 고양이별 피해 통계 (기본은 접어 두고 '자세히 보기'로)
  const rows = game.squad.filter((m) => m.dealt > 0).sort((a, b) => b.dealt - a.dealt);
  if (rows.length && !game.showStats && !novice) {
    const sb = RESULT_BUTTONS.find((b) => b.id.type === 'stats')!.rect;
    roundRect(ctx, sb.x, sb.y, sb.w, sb.h, 20); ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fill();
    text(ctx, `📊 고양이별 활약 보기 · MVP ${rows[0].def.name}`, sb.x + sb.w / 2, sb.y + sb.h / 2, 13, '#ffe98a');
  }
  if (rows.length && game.showStats) {
    const top = 572;
    roundRect(ctx, 40, top, W - 80, 30 + rows.length * 30, 12);
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.fill();
    text(ctx, '스킬', 70, top + 15, 12, '#ffe98a', 'left', false);
    text(ctx, '총 피해', 360, top + 15, 12, '#ffe98a', 'right', false);
    text(ctx, '초당 공격력', W - 60, top + 15, 12, '#ffe98a', 'right', false);
    const maxD = rows[0].dealt;
    rows.forEach((m, i) => {
      const y = top + 44 + i * 30;
      ctx.fillStyle = 'rgba(255,207,90,0.18)';
      ctx.fillRect(64, y - 11, (W - 128) * (m.dealt / maxD), 22);
      const wi = getWorld(`w-${m.def.id}`);
      if (wi) drawContain(ctx, wi, 80, y, 22);
      else text(ctx, m.weapon.icon, 80, y, 13, '#fff', 'center', false);
      if (i === 0) { const cr = getWorld('card-crown'); if (cr) ctx.drawImage(cr, 50, y - 22, 22, 20); }
      text(ctx, `${m.def.name} · ${m.def.skillName}`, 96, y, 13, '#fff', 'left', false);
      text(ctx, fmtDmg(m.dealt), 360, y, 14, '#fff', 'right', false);
      text(ctx, `${Math.round(m.dealt / Math.max(1, res.time))}`, W - 60, y, 14, '#fff', 'right', false);
    });
  }
  // 출석 예고: 내일 다시 올 이유를 결과 화면에서 바로 보여 준다
  const at = reward?.attend;
  if (at && !game.showStats && reward?.tmr) {
    // 내일 선물 예고: '내일 또 오면 범이가 우리 식구가 돼요!' + 오늘 받은 출석과 내일 출석
    const y = 616;
    roundRect(ctx, 50, y, W - 100, 62, 16);
    ctx.fillStyle = 'rgba(255,176,0,0.30)';
    ctx.fill();
    const tid = reward.tmr;
    const fx = 86;
    if (tid !== 'tuna' && CAT_BY_ID[tid]) {
      const bob = Math.sin(t * 4) * 2;
      iconFace(ctx, tid, fx, y + 31 + bob, 24, () => drawFaceAt(ctx, CAT_BY_ID[tid].look as CatLook, fx, y + 31 + bob, 22, t));
    } else text(ctx, '🐟', fx, y + 31, 30, '#fff');
    const pulse = 1 + Math.sin(t * 5) * 0.04;
    const cx = (fx + 26 + W - 60) / 2;
    ctx.save();
    ctx.translate(cx, y + 21); ctx.scale(pulse, pulse); ctx.translate(-cx, -(y + 21));
    text(ctx, tid === 'toyger' ? '내일 또 오면 범이가 우리 식구가 돼요!' : tid === 'turkishvan' ? '내일 또 오면 반달이 우리 식구가 돼요!' : '내일 또 오면 참치 300 선물!', cx, y + 21, 15, '#ffe98a');
    ctx.restore();
    text(ctx, reward.attendGot ? `출석 ${reward.attendGot} 받았어요 · 내일은 ${at.label}` : `내일 출석 보상: ${at.label}`, cx, y + 45, 12, '#fff');
  } else if (at && !game.showStats) {
    const y = 622;
    roundRect(ctx, 50, y, W - 100, 52, 16);
    ctx.fillStyle = at.today ? 'rgba(255,176,0,0.28)' : 'rgba(155,123,214,0.32)';
    ctx.fill();
    const pulse = at.today ? 1 + Math.sin(t * 5) * 0.04 : 1;
    ctx.save();
    ctx.translate(W / 2, y + 18); ctx.scale(pulse, pulse); ctx.translate(-W / 2, -(y + 18));
    text(ctx, at.today ? `📅 오늘 출석 보상: ${at.label}` : `📅 내일 출석 보상: ${at.label}`, W / 2, y + 18, 17, '#ffe98a');
    ctx.restore();
    text(ctx, at.today ? '홈 화면 보상 탭에서 받아요!' : reward?.attendGot ? `오늘 출석 ${reward.attendGot} 받았어요 · 내일 또 오면 ${at.day}일째!` : `내일 또 오면 ${at.day}일째 출석!`, W / 2, y + 38, 12, '#fff');
  }
  ctx.restore();
  if (!reward) return;
  // 결과 버튼
  const hasNext = res.victory && !!game.nextId;
  for (const b of RESULT_BUTTONS) {
    const r = b.rect;
    ctx.save();
    if (pressedKey === buttonKey(b.id)) ctx.translate(0, 3);
    if (b.id.type === 'stats') { ctx.restore(); continue; }
    if (b.id.type === 'lobby') {
      drawButtonBase(ctx, r, true, res.victory ? '#9b7bd6' : '#ff7aa8', 32);
      text(ctx, res.victory ? '🏠 홈으로' : '💪 강화하기', r.x + r.w / 2, r.y + r.h / 2, 21, '#fff');
    } else {
      const label = hasNext ? `${nextStageNo(game)}단계로 ▶` : res.victory ? '🔁 다시 하기' : '🔁 다시 도전';
      const pulse = 1 + Math.sin(t * 5) * 0.03;
      ctx.translate(r.x + r.w / 2, r.y + r.h / 2);
      ctx.scale(pulse, pulse);
      ctx.translate(-(r.x + r.w / 2), -(r.y + r.h / 2));
      drawButtonBase(ctx, r, true, hasNext ? '#ffb000' : '#ff7a6b', 32);
      text(ctx, label, r.x + r.w / 2, r.y + r.h / 2, 22, '#fff');
    }
    ctx.restore();
  }
}

/** 대장 조준 표시: 누르고 있는 곳에 과녁 + 대장에서 이어지는 점선 */
function drawAim(ctx: Ctx, game: Game, t: number): void {
  const a = game.aim;
  if (!a || game.phase !== 'playing') return;
  const alpha = a.down ? 1 : Math.max(0, a.hold / 1.4);
  const R = 34 + Math.sin(t * 8) * 3;
  const hero = game.squad[0];
  ctx.save();
  ctx.globalAlpha = alpha * 0.5;
  ctx.strokeStyle = '#ffd84d';
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 8]);
  ctx.lineDashOffset = -t * 40;
  ctx.beginPath(); ctx.moveTo(hero.x, hero.y - 60); ctx.lineTo(a.x, a.y); ctx.stroke();
  ctx.setLineDash([]);
  // 노리는 범위 (은은하게)
  ctx.globalAlpha = alpha * 0.12;
  ctx.fillStyle = '#ffd84d';
  ctx.beginPath(); ctx.arc(a.x, a.y, Game.AIM_R, 0, Math.PI * 2); ctx.fill();
  // 과녁
  ctx.globalAlpha = alpha;
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#2a1018';
  ctx.beginPath(); ctx.arc(a.x, a.y, R, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = '#ffd84d';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(a.x, a.y, R, 0, Math.PI * 2); ctx.stroke();
  for (let i = 0; i < 4; i++) {
    const ang = (i * Math.PI) / 2 + t * 1.5;
    ctx.beginPath();
    ctx.moveTo(a.x + Math.cos(ang) * (R - 10), a.y + Math.sin(ang) * (R - 10));
    ctx.lineTo(a.x + Math.cos(ang) * (R + 10), a.y + Math.sin(ang) * (R + 10));
    ctx.stroke();
  }
  text(ctx, '🐾', a.x, a.y, 18, '#fff', 'center', false);
  ctx.restore();
}

/** 다음 스테이지 번호 (없으면 null) */
export function nextStageNo(game: Game): number | null {
  return game.stage.no < STAGE_COUNT ? game.stage.no + 1 : null;
}

export function render(ctx: Ctx, game: Game, t: number, pressed: string | null, reward: RewardView | null): void {
  const tf = ctx.getTransform();
  try {
    drawScene(ctx, game, t, pressed);
  } catch (err) {
    // 전투가 끝난 뒤엔 배경이 못 그려져도 결과 화면(버튼)은 꼭 보여 준다 (안 그러면 멈춘 것처럼 보인다)
    if (game.phase === 'playing') throw err;
    console.error(err);
    ctx.setTransform(tf);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.filter = 'none';
  }
  pressedKey = pressed;
  if (game.phase !== 'playing') {
    try {
      drawResult(ctx, game, t, reward);
    } catch (err) {
      // 결과 화면이 어떤 이유로든 실패하면: 그림·글자 굽기 없이 아주 단순하게라도 그리고, 오류 문구를 작게 보여 준다
      ctx.setTransform(tf);
      drawResultPlain(ctx, game, reward, err);
    }
  } else if (game.choice || game.pickAnim) drawChoice(ctx, game, t, pressed);
  else if (game.paused) drawPause(ctx, pressed);
  drawOverlays(ctx, game, t);
}

/** 전투 화면 (바닥·적·고양이·HUD) */
export function drawScene(ctx: Ctx, game: Game, t: number, pressed: string | null): void {
  drawWorld(ctx, game, t);
  drawAim(ctx, game, t);
  drawWeather(ctx, game, t);
  drawHud(ctx, game, t, pressed);
  if (!game.choice && !game.pickAnim) drawSynergyHud(ctx, game);
  if (game.bossIntro && game.phase === 'playing') drawBossIntro(ctx, game);
}

/** 바닥·적·고양이·탄·효과 (HUD 없이) */
export function drawWorld(ctx: Ctx, game: Game, t: number): void {
  ctx.save();
  if (game.shake > 0) ctx.translate((Math.random() - 0.5) * 8 * game.shake * 2, (Math.random() - 0.5) * 8 * game.shake * 2);
  drawField(ctx, game.stage.area, t);
  drawDecals(ctx, game.decals);
  drawFields(ctx, game, t);
  drawMines(ctx, game, t);
  const sorted = [...game.enemies].sort((a, b) => (a.def.flying ? 1 : 0) - (b.def.flying ? 1 : 0) || a.y - b.y);
  // 폭탄 경고 원 · 저격 조준선
  for (const w of game.warns) {
    const k = w.t / w.life;
    ctx.save();
    ctx.globalAlpha = 0.35 + 0.35 * Math.abs(Math.sin(w.t * (6 + k * 14)));
    ellipse(ctx, w.x, w.y + 20, w.r, w.r * 0.36, 'rgba(255,60,40,0.45)');
    ctx.globalAlpha = 1; ctx.strokeStyle = '#ff3b2a'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(w.x, w.y + 20, w.r * (1 - k * 0.15), w.r * 0.36 * (1 - k * 0.15), 0, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
    const bi = getWorld('bomb');
    if (bi) { const bs = 30; ctx.save(); ctx.translate(w.x, w.y - 30 - (1 - k) * 90); ctx.rotate(w.t * 6); ctx.drawImage(bi, -bs / 2, -bs / 2, bs, bs); ctx.restore(); }
    else text(ctx, '💣', w.x, w.y - 40 - (1 - k) * 60, 22, '#fff', 'center', false);
  }
  for (const e of game.enemies) {
    if (!e.aim || e.dead) continue;
    const m = game.squad[e.aim.slot];
    if (!m) continue;
    const k = Math.min(1, e.aim.t / 1.6);
    ctx.save(); ctx.strokeStyle = `rgba(255,50,50,${0.4 + 0.5 * k})`; ctx.lineWidth = 2; ctx.setLineDash([8, 6]); ctx.lineDashOffset = -e.aim.t * 40;
    ctx.beginPath(); ctx.moveTo(e.x, e.y); ctx.lineTo(m.x, m.y - 40); ctx.stroke(); ctx.restore();
    const rr = 26 - 10 * k;
    const ret = getWorld('fx-reticle');
    if (ret) { ctx.save(); ctx.globalAlpha = 0.6 + 0.4 * k; ctx.drawImage(ret, m.x - rr * 1.3, m.y - 40 - rr * 1.3, rr * 2.6, rr * 2.6); ctx.restore(); }
    else { ctx.save(); ctx.strokeStyle = '#ff3b3b'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(m.x, m.y - 40, rr, 0, Math.PI * 2); ctx.moveTo(m.x - rr - 6, m.y - 40); ctx.lineTo(m.x + rr + 6, m.y - 40); ctx.moveTo(m.x, m.y - 40 - rr - 6); ctx.lineTo(m.x, m.y - 40 + rr + 6); ctx.stroke(); ctx.restore(); }
  }
  for (const e of sorted) {
    // 천장 낙하: 거미줄
    if (e.dropTo && !e.dead) { ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(e.x, CONFIG.fieldTop - 40); ctx.lineTo(e.x, e.y - e.def.size); ctx.stroke(); }
    if (e.elite && !e.dead && !e.invis) {
      // 엘리트: 발밑 빛 고리
      const ei = ELITE_INFO[e.elite];
      const au = getWorld(e.elite === 'invis' ? 'aura-purple' : 'aura-gold');
      ctx.save(); ctx.globalAlpha = 0.75 + Math.sin(e.animT * 5) * 0.2;
      if (au) { const aw = e.def.size * 4.2; const ah = (aw * au.naturalHeight) / au.naturalWidth; ctx.drawImage(au, e.x - aw / 2, e.y + e.def.size * 0.9 - ah * 0.8, aw, ah); }
      else { ctx.strokeStyle = ei.color; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(e.x, e.y + e.def.size * 0.5, e.def.size * 1.5, e.def.size * 0.55, 0, 0, Math.PI * 2); ctx.stroke(); }
      ctx.restore();
    }
    const mk = renderOpts.mark && !e.dead ? renderOpts.mark(e) : null;
    if (mk) { ctx.save(); ctx.globalAlpha = 0.7; ellipse(ctx, e.x, e.y + e.def.size * 0.55, e.def.size * 1.25, e.def.size * 0.5, mk); ctx.restore(); }
    if (e.invis && !e.dead) { ctx.save(); ctx.globalAlpha = 0.22; drawEnemy(ctx, e); ctx.restore(); }
    else drawEnemy(ctx, e);
    if (e.dead) continue;
    if (e.elite) {
      const ei = ELITE_INFO[e.elite];
      text(ctx, ei.icon, e.x + e.def.size * 1.1, e.y - e.def.size * 1.6, 14, '#fff', 'center', false);
      if (e.shield && e.shield > 0) {
        const w = Math.max(24, e.def.size * 2);
        ctx.fillStyle = '#8fd0ff'; ctx.fillRect(e.x - w / 2, e.y - e.def.size * 1.35 - 11, w * Math.min(1, e.shield / (e.maxHp * 0.4)), 4);
      }
    }
    if (e.def.id === 'thief' && !getWorld('enemy-thief')) {
      // 훔친 츄르를 머리 위로 들고 뛴다
      ctx.save(); ctx.translate(e.x, e.y - e.def.size * 1.5); ctx.rotate(Math.sin(e.animT * 8) * 0.3);
      roundRect(ctx, -4, -12, 8, 24, 3); ctx.fillStyle = '#ff9ac0'; ctx.fill(); ctx.strokeStyle = '#3b2228'; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.restore();
      text(ctx, '🍥', e.x, e.y - e.def.size * 2.6, 12, '#fff', 'center', false);
    }
  }
  if (renderOpts.flipY) {
    // 상대 진영 바리케이드: 뒤집지 않고 바로 선 채로, 뒤집힌 자리(가운데 높이 기준)로 옮겨 그린다
    const bar = getWorld('barricade-0');
    const bh = bar ? ((W + 16) * bar.naturalHeight) / bar.naturalWidth : 60;
    const cy = CONFIG.barricadeY + 48 - bh / 2;
    ctx.save(); ctx.translate(0, renderOpts.flipY - 2 * cy);
    drawBarricade(ctx, game, t); drawBase(ctx, game, t); drawShield(ctx, game, t);
    ctx.restore();
  } else { drawBarricade(ctx, game, t); drawBase(ctx, game, t); drawShield(ctx, game, t); }
  drawSquad(ctx, game, t);
  drawShots(ctx, game);
  drawFx(ctx, game);
  for (const p of game.particles) {
    ctx.globalAlpha = 1 - p.t / p.life;
    circle(ctx, p.x, p.y, p.r, p.color);
  }
  ctx.globalAlpha = 1;
  for (const f of game.floats) {
    const age = 0.8 - f.t;
    const pop = age < 0.12 ? 1 + ((0.12 - age) / 0.12) * 0.9 : 1;
    ctx.save();
    ctx.globalAlpha = Math.min(1, f.t * 2.5);
    ctx.translate(f.x, f.y);
    ctx.scale(pop, pop);
    numText(ctx, f.text, f.size, f.color);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}

/** 맨 위에 얹는 안내 (튜토리얼·새 기능 힌트) */
function drawOverlays(ctx: Ctx, game: Game, t: number): void {
  if (game.tutorial && game.phase === 'playing' && !game.paused) drawTutorial(ctx, game, t);
  else if (game.aimHint && !game.aimUsed && game.phase === 'playing' && !game.paused && !game.choice && game.time > 3 && game.time < 14) {
    tutBubble(ctx, 40, CONFIG.height * 0.3, W - 80, ['✨ 새 기능: 화면을 꾹 누르고 끌어 봐요!', '대장이 그곳을 집중 공격해요 (공격력 UP)'], t);
    tutFinger(ctx, W / 2 + Math.sin(t * 1.6) * 120, CONFIG.height * 0.48, t);
  }
}

/** 로비용 스테이지 미리보기: 그 스테이지 바닥과 몰려오는 적들 */
export function drawStagePreview(ctx: Ctx, stage: StageDef, w: number, h: number, t: number, locked: boolean): void {
  const sc = w / W;
  const viewH = h / sc;
  ctx.save();
  ctx.scale(sc, sc);
  ctx.translate(0, -30);
  drawField(ctx, stage.area, t);
  let seed = stage.no * 7919 + 13;
  const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
  const kinds = [...new Set([...Object.keys(stage.early), ...Object.keys(stage.late)])] as EnemyKind[];
  const list: { d: EnemyDef; x: number; y: number; ph: number }[] = [];
  for (let i = 0; i < 16 + stage.no * 2; i++) {
    const d = ENEMIES[kinds[Math.floor(rnd() * kinds.length)]];
    const sp = d.speed * 0.25;
    const y0 = 110 + rnd() * (viewH - 60);
    list.push({ d, x: 30 + rnd() * (W - 60), y: 110 + ((y0 - 110 + t * sp) % (viewH - 40)), ph: rnd() * 6 });
  }
  if (stage.boss) list.push({ d: ENEMIES[stage.boss.kind], x: W / 2, y: 110 + viewH * 0.38, ph: 0 });
  list.sort((a, b) => a.y - b.y);
  for (const e of list) {
    const frame = Math.floor(t * 6 + e.ph) % 6;
    const spr = enemySprite(ctx, e.d, frame);
    ellipse(ctx, e.x, e.y + e.d.size * 0.4, e.d.size * 0.9, e.d.size * 0.4, 'rgba(40,20,10,0.22)');
    ctx.drawImage(spr.c, e.x + spr.box.x, e.y + spr.box.y, spr.box.w, spr.box.h);
  }
  ctx.restore();
  const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.max(w, h) * 0.75);
  g.addColorStop(0, 'rgba(20,10,20,0)');
  g.addColorStop(1, 'rgba(20,10,20,0.55)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  if (locked) {
    ctx.fillStyle = 'rgba(20,10,20,0.6)';
    ctx.fillRect(0, 0, w, h);
  }
}
