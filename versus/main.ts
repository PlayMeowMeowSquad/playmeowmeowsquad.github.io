// 냥냥 대결 — 화면·조작·대기실·온라인
// 한 화면에 두 진영: 위 = 상대 진영(위아래 뒤집어 보여 줌), 아래 = 내 진영(본 게임 전투 화면 그대로).
// 카드는 전투를 멈추지 않고 실시간으로 고른다. 맨 아래는 쥐 보내기 판(본 게임 적 전부).
import { loadArt, loadWorldArt, loadDeferredArt, loadWorldNow, loadCatArtNow, getArt, drawFaceArtCircle, WORLD_FILES, ART_V } from '../src/art';
import { sound } from '../src/audio';
import { CONFIG } from '../src/data/config';
import { CATS, CAT_BY_ID, RARITY_COLOR, setHero } from '../src/data/cats';
import { ENEMIES } from '../src/data/enemies';
import type { Enemy, Game } from '../src/game';
import { drawScene, drawWorld, drawShots, drawFx, renderOpts, setSpriteScale, prewarmEnemies, chipAt, drawEnemy, cardInfo } from '../src/render';
import { HUD_BUTTONS, buttonKey, hit, layoutButtons, type Button } from '../src/ui';
import { Side, Bot, Mirror, SENDS, VS, ALL_CAT_IDS, BOX_H, setVersusLayout, snapshot, type Ally, type Arrival, type Snap, type Hit } from './core';
import { joinRoom, makeCode, type Room, type Msg } from './net';

const canvas = document.getElementById('game') as HTMLCanvasElement;
const ctx = canvas.getContext('2d')!;
const lobby = document.getElementById('lobby') as HTMLDivElement;
const panel = document.getElementById('panel') as HTMLDivElement;
const banner = document.getElementById('banner') as HTMLDivElement;
const W = CONFIG.width;
const PANEL_H = 96;
/** 화면 전체 (논리 좌표): 위 상대 진영 BOX_H + 아래 내 진영 BOX_H */
const SCREEN_H = BOX_H * 2;
const BLUE = '#3a8dff';
const RED = '#ff4a4a';
renderOpts.versus = true;

// ── 상태 ──
type Mode = 'bot' | 'host' | 'guest';
let mode: Mode = 'bot';
let me: Side | null = null;
/** AI 연습: 상대 진영도 진짜 전투를 돌린다 */
let foe: Side | null = null;
let bot: Bot | null = null;
/** 온라인: 상대가 보내 주는 모습을 그대로 따라 그린다 */
let mirror: Mirror | null = null;
let room: Room | null = null;
let foeLeader = '';
let lastPeer = 0;
let over: 'win' | 'lose' | null = null;
let leader = loadLeader();

function loadLeader(): string {
  try { const v = localStorage.getItem('mms.versus.leader'); if (v && CAT_BY_ID[v]) return v; } catch { /* 처음 */ }
  return 'cheese';
}

const foeGame = (): Game | null => foe?.g ?? mirror?.g ?? null;
const foeAllies = (): Ally[] => foe?.allies ?? mirror?.allies ?? [];
const foeOver = (): boolean => (foe ? foe.g.phase === 'defeat' : !!mirror?.snap?.over);

// ── 화면 크기: 가로 540 기준, 두 진영이 한 화면에 다 들어가게 ──
let dpr = 1, scale = 1, offX = 0, offY = 0;
function resize(): void {
  const w = window.innerWidth;
  const h = window.innerHeight - (panel.hidden ? 0 : PANEL_H);
  setVersusLayout();
  layoutButtons(BOX_H);
  // 오른쪽 응원 버튼 · 위기 종
  const rally = HUD_BUTTONS.find((b) => b.id.type === 'rally');
  if (rally) { rally.rect.x = 462; rally.rect.y = 232; }
  const bell = HUD_BUTTONS.find((b) => b.id.type === 'bell');
  if (bell) { bell.rect.x = 392; bell.rect.y = 236; }
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  canvas.style.width = `${w}px`;
  canvas.style.height = `${h}px`;
  scale = Math.min(w / W, h / SCREEN_H);
  setSpriteScale(dpr * scale);
  offX = (w - W * scale) / 2;
  offY = (h - SCREEN_H * scale) / 2;
}
window.addEventListener('resize', resize);

// ── 실시간 카드 (전투는 계속 진행) ──
const CARD_W = 168, CARD_H = 96;
const CARD_Y = BOX_H - CARD_H - 18;
const cardRect = (i: number) => ({ x: 9 + i * (CARD_W + 7), y: CARD_Y, w: CARD_W, h: CARD_H });

// 역전 버튼 (내 진영 왼쪽, 응원 버튼과 마주 보게)
const LAST_STAND = { x: 10, y: 222, w: 104, h: 64 };

// ── 입력 ──
let pressed: string | null = null;
let aiming: number | null = null;
function toLogical(e: PointerEvent): { x: number; y: number } {
  const r = canvas.getBoundingClientRect();
  return { x: (e.clientX - r.left - offX) / scale, y: (e.clientY - r.top - offY) / scale };
}
for (const ev of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'] as const) document.addEventListener(ev, () => sound.unlock(), { capture: true });

function press(b: Button): void {
  const g = me!.g;
  if (b.id.type === 'rally') g.useRally();
  else if (b.id.type === 'bell') g.useBell();
}
canvas.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  if (!me || over) return;
  const g = me.g;
  const p = toLogical(e);
  // 카드: 가운데 선 바로 위에 떠 있다 (고르는 동안에도 전투는 계속)
  if (g.choice) {
    for (let i = 0; i < g.choice.length; i++) {
      if (hit(cardRect(i), p.x, p.y)) { g.pick(i); g.pickAnim = null; pressed = `card:${i}`; return; }
    }
  }
  // 내 진영 (아래 칸) 좌표로
  const x = p.x, y = p.y - BOX_H;
  if (y < -30) return;
  if (me.canLastStand() && hit(LAST_STAND, x, y)) { pressed = 'last'; me.lastStand(); return; }
  for (const b of HUD_BUTTONS) {
    if (b.id.type !== 'rally' && b.id.type !== 'bell') continue;
    if (b.id.type === 'bell' && !g.bellReady) continue;
    if (hit(b.rect, x, y)) { pressed = buttonKey(b.id); press(b); return; }
  }
  if (g.tapCat(x, y)) return;
  const slot = chipAt(g, x, y);
  if (slot !== null) { g.useUlt(slot); return; }
  if (y > CONFIG.fieldTop - 40 && y < CONFIG.barricadeY + 10) { aiming = e.pointerId; g.setAim(x, Math.max(CONFIG.fieldTop, y), true); }
});
canvas.addEventListener('pointermove', (e) => {
  if (!me || aiming !== e.pointerId) return;
  const p = toLogical(e);
  me.g.setAim(p.x, Math.max(CONFIG.fieldTop, p.y - BOX_H), true);
});
const release = (e?: PointerEvent): void => { pressed = null; if (e && aiming === e.pointerId) { aiming = null; me?.g.releaseAim(); } };
canvas.addEventListener('pointerup', release);
canvas.addEventListener('pointercancel', release);
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

// ── 쥐 보내기 판 (옆으로 밀어서 전부 볼 수 있다) ──
const enemyImg = (k: string) => `art/world/${WORLD_FILES[`enemy-${k}`] ?? `enemies/${k}.webp`}?v=${ART_V}`;
function buildPanel(): void {
  panel.innerHTML = `<div class="res"><i></i><span></span></div><div class="row">${SENDS.map((s, i) =>
    `<button class="s${s.boss ? ' boss' : ''}" data-i="${i}"><em>🍥${s.cost}</em><img src="${enemyImg(s.k)}" alt=""><b>${s.name}${s.n > 1 ? ` ×${s.n}` : ''}</b></button>`).join('')}</div>`;
  panel.querySelectorAll<HTMLButtonElement>('.s').forEach((b) => {
    // click: 옆으로 밀어 넘길 때는 안 눌린다
    b.addEventListener('click', () => {
      if (!me || over) return;
      const i = Number(b.dataset.i);
      if (me.send(i)) { b.animate([{ transform: 'scale(0.9)' }, { transform: 'scale(1)' }], { duration: 150 }); }
      else sound.play('click');
    });
  });
}
let panelT = 0;
function updatePanel(): void {
  if (!me) return;
  const bar = panel.querySelector('.res i') as HTMLElement | null;
  const lab = panel.querySelector('.res span') as HTMLElement | null;
  if (!bar || !lab) return;
  bar.style.width = `${(me.res / VS.resMax) * 100}%`;
  lab.textContent = `츄르 ${Math.floor(me.res)} / ${VS.resMax} · 보낸 쥐 ${me.sent} · 옆으로 밀면 ${SENDS.length}종 전부`;
  panel.querySelectorAll<HTMLButtonElement>('.s').forEach((b) => {
    const i = Number(b.dataset.i);
    const s = SENDS[i];
    b.classList.toggle('off', !me!.canSend(i));
    const lock = (s.after ?? 0) > me!.t;
    const em = b.querySelector('em')!;
    const wait = Math.max(s.after ?? 0, s.boss ? me!.bossReadyAt : 0) - me!.t;
    em.textContent = wait > 0 && (lock || s.boss) ? `${Math.ceil(wait)}초` : `🍥${s.cost}`;
  });
}

// ── 그리기 도구 ──
function roundRect(x: number, y: number, w: number, h: number, r: number): void { ctx.beginPath(); ctx.roundRect(x, y, Math.max(0, w), h, r); }
function txt(s: string, x: number, y: number, size: number, col: string, align: CanvasTextAlign = 'center'): void {
  ctx.font = `${size}px Jua, sans-serif`; ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.strokeText(s, x, y);
  ctx.fillStyle = col; ctx.fillText(s, x, y);
}
function face(id: string, x: number, y: number, r: number): void {
  const img = getArt(id, 'face');
  ctx.save(); ctx.beginPath(); ctx.arc(x, y, r + 2, 0, Math.PI * 2); ctx.fillStyle = '#fff'; ctx.fill(); ctx.restore();
  if (img) drawFaceArtCircle(ctx, id, img, x, y, r);
}
function fitText(s: string, max: number, size: number): number {
  ctx.font = `${size}px Jua, sans-serif`;
  let k = size;
  while (k > 9 && ctx.measureText(s).width > max) { k--; ctx.font = `${k}px Jua, sans-serif`; }
  return k;
}

/** 보낸 쥐 — 파란 발판 = 내 쥐, 빨간 발판 = 상대 쥐 */
function drawAllies(list: Ally[], color: string, flip: boolean): void {
  for (const a of [...list].sort((p, q) => (flip ? q.y - p.y : p.y - q.y))) {
    const d = ENEMIES[a.k];
    const y = flip ? BOX_H - a.y : a.y;
    ctx.save();
    ctx.globalAlpha = 0.75;
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.ellipse(a.x, y + d.size * 0.55, d.size * 1.25, d.size * 0.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    const vy = a.view.y;
    a.view.y = y; a.view.x = a.x;
    drawEnemy(ctx, a.view);
    a.view.y = vy;
    const w = Math.max(24, d.size * 2);
    ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(a.x - w / 2, y - d.size * 1.5 - 6, w, 4);
    ctx.fillStyle = color; ctx.fillRect(a.x - w / 2, y - d.size * 1.5 - 6, w * Math.max(0, a.hp / a.max), 4);
  }
}

/** 상대 진영을 위아래로 뒤집어 그리기: 좌표만 뒤집고(그림은 바로 선 채), 그린 뒤 다시 되돌린다 */
type Obj = Record<string, unknown>;
function flipObj(o: Obj): void {
  for (const k of ['y', 'sy', 'ty', 'ty2', 'y2']) if (typeof o[k] === 'number') o[k] = BOX_H - (o[k] as number);
  if (typeof o.vy === 'number') o.vy = -o.vy;
  if (typeof o.ang === 'number') o.ang = -o.ang;
  for (const k of ['trail', 'pts']) { const arr = o[k] as { y: number }[] | undefined; if (Array.isArray(arr)) for (const p of arr) p.y = BOX_H - p.y; }
}
function flipGame(g: Game): void {
  for (const arr of [g.enemies, g.squad, g.shots, g.fx, g.fields, g.slams, g.decals, g.mines, g.warns, g.particles, g.floats] as unknown as Obj[][]) for (const o of arr) flipObj(o);
}

function drawFoeSide(t: number): void {
  const og = foeGame();
  if (!og) return;
  const rally = og.rallyT;
  og.rallyT = 0;
  flipGame(og);
  renderOpts.flipY = BOX_H;
  renderOpts.mark = (e: Enemy) => ((e as Enemy & { vsFoe?: boolean }).vsFoe ? BLUE : null);
  try {
    drawWorld(ctx, og, t);
    drawAllies(foeAllies(), RED, true);
  } finally {
    flipGame(og);
    renderOpts.flipY = 0;
    og.rallyT = rally;
  }
  // 맨 위: 상대 바리케이드 체력 (맨 아래 내 체력 막대와 위아래 대칭)
  const ratio = Math.max(0, og.hp / Math.max(1, og.maxHp));
  roundRect(62, 8, 420, 22, 11); ctx.fillStyle = 'rgba(40,20,40,0.72)'; ctx.fill();
  if (ratio > 0) { roundRect(64, 10, 416 * ratio, 18, 9); ctx.fillStyle = ratio > 0.5 ? '#ff8a5a' : ratio > 0.25 ? '#ffb84a' : '#ff4a4a'; ctx.fill(); }
  txt(`상대 🛡 ${Math.ceil(og.hp)} / ${Math.round(og.maxHp)}`, W / 2, 19, 13, '#fff');
  if (foeLeader) face(foeLeader, 34, 19, 17);
  txt(`Lv.${og.level}`, 510, 19, 14, '#ffe08a');
}

function drawMid(t: number): void {
  // 가운데 경계선: 이 선을 넘은 쥐는 반대편 진영의 적이 된다
  ctx.save();
  const gl = ctx.createLinearGradient(0, BOX_H - 10, 0, BOX_H + 10);
  gl.addColorStop(0, 'rgba(255,80,80,0)'); gl.addColorStop(0.5, 'rgba(255,255,255,0.85)'); gl.addColorStop(1, 'rgba(80,140,255,0)');
  ctx.fillStyle = gl; ctx.fillRect(0, BOX_H - 10, W, 20);
  ctx.restore();
  const sec = Math.floor(me!.t);
  const rush = sec >= 180;
  roundRect(W / 2 - 46, BOX_H - 14, 92, 28, 14); ctx.fillStyle = rush ? 'rgba(200,30,40,0.92)' : 'rgba(30,15,35,0.85)'; ctx.fill();
  txt(`${rush ? '🔥 ' : ''}${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`, W / 2, BOX_H, 15, '#fff');
  ctx.save(); ctx.globalAlpha = 0.6 + 0.2 * Math.sin(t * 3);
  txt('▲ 상대', 40, BOX_H - 1, 12, '#ffb0b0');
  txt('▼ 우리', W - 40, BOX_H - 1, 12, '#a8ccff');
  ctx.restore();
}

/** 내 레벨 · 경험치 (바리케이드 체력 막대 바로 위) */
function drawLastStand(t: number): void {
  if (!me || !me.canLastStand()) return;
  const r = LAST_STAND, k = 1 + 0.06 * Math.sin(t * 8);
  ctx.save();
  ctx.translate(r.x + r.w / 2, r.y + r.h / 2); ctx.scale(k, k);
  ctx.shadowColor = '#ff4a2a'; ctx.shadowBlur = 18;
  roundRect(-r.w / 2, -r.h / 2, r.w, r.h, 16);
  const gr = ctx.createLinearGradient(0, -r.h / 2, 0, r.h / 2);
  gr.addColorStop(0, '#ff9a3a'); gr.addColorStop(1, '#d8261e');
  ctx.fillStyle = gr; ctx.fill();
  ctx.shadowBlur = 0; ctx.lineWidth = 3; ctx.strokeStyle = '#fff3c4'; ctx.stroke();
  ctx.restore();
  txt('🔥 최후의', r.x + r.w / 2, r.y + 22, 15, '#fff');
  txt('발악!', r.x + r.w / 2, r.y + 44, 17, '#fff');
}

function drawMyXp(): void {
  const g = me!.g;
  const y = BOX_H - 50;
  ctx.fillStyle = 'rgba(0,0,0,0.45)'; roundRect(64, y, 416, 6, 3); ctx.fill();
  ctx.fillStyle = '#ffd84d'; roundRect(64, y, 416 * Math.min(1, g.xp / g.xpNeed), 6, 3); ctx.fill();
  txt(`Lv.${g.level}`, 510, BOX_H - 26, 14, '#ffe08a');
}

let cardsAt = 0;
let hadChoice = false;
function drawCards(): void {
  const g = me!.g;
  if (!g.choice) return;
  const pop = Math.min(1, (performance.now() - cardsAt) / 180);
  ctx.save();
  ctx.globalAlpha = pop;
  txt(`⭐ 레벨 업! 카드를 골라요 · 전투는 계속돼요${g.pendingLevels > 1 ? ` (${g.pendingLevels}장 남음)` : ''}`, W / 2, CARD_Y - 12, 14, '#fff3a0');
  g.choice.forEach((c, i) => {
    const r = cardRect(i);
    const info = cardInfo(g, c);
    const down = pressed === `card:${i}`;
    ctx.save();
    ctx.translate(r.x + r.w / 2, r.y + r.h / 2);
    const s = (0.85 + 0.15 * pop) * (down ? 0.95 : 1);
    ctx.scale(s, s);
    ctx.translate(-r.w / 2, -r.h / 2);
    roundRect(0, 0, r.w, r.h, 14); ctx.fillStyle = 'rgba(255,250,240,0.95)'; ctx.fill();
    ctx.lineWidth = 4; ctx.strokeStyle = info.color ?? '#ffb347'; ctx.stroke();
    // 고양이 얼굴 또는 아이콘
    const slot = 'slot' in c ? c.slot : -1;
    if (slot >= 0) face(g.squad[slot].def.id, 30, 32, 20);
    else txt(String(info.icon ?? '✨'), 30, 32, 26, '#fff');
    if (info.badge) {
      roundRect(r.w - 52, 6, 46, 18, 9); ctx.fillStyle = info.badge === 'NEW' ? '#ff5f9e' : '#7a5cff'; ctx.fill();
      txt(info.badge, r.w - 29, 15, 11, '#fff');
    }
    const title = String(info.title ?? '');
    const ts = fitText(title, r.w - 62, 16);
    ctx.font = `${ts}px Jua, sans-serif`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#3b2228';
    ctx.fillText(title, 56, 38);
    const sub = String(info.sub ?? '');
    const ss = fitText(sub, r.w - 16, 13);
    ctx.font = `${ss}px Jua, sans-serif`; ctx.textAlign = 'center'; ctx.fillStyle = '#b0456a';
    ctx.fillText(sub, r.w / 2, 62);
    const desc = String(info.desc ?? '');
    const ds = fitText(desc, r.w - 14, 11);
    ctx.font = `${ds}px Jua, sans-serif`; ctx.fillStyle = '#6b5560';
    ctx.fillText(desc, r.w / 2, 82);
    ctx.restore();
  });
  ctx.restore();
}

function draw(t: number): void {
  if (!me) return;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#2b1d2e'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * offX, dpr * offY);
  // 위: 상대 진영
  ctx.save();
  ctx.beginPath(); ctx.rect(0, 0, W, BOX_H); ctx.clip();
  try { drawFoeSide(t); } catch (err) { console.error(err); }
  ctx.restore();
  // 아래: 내 진영 (본 게임 전투 화면)
  ctx.save();
  ctx.translate(0, BOX_H);
  ctx.beginPath(); ctx.rect(0, 0, W, BOX_H); ctx.clip();
  renderOpts.mark = (e: Enemy) => ((e as Enemy & { gold?: boolean }).gold ? '#ffd84d' : (e as Enemy & { vsFoe?: boolean }).vsFoe ? RED : null);
  drawScene(ctx, me.g, t, pressed);
  drawAllies(me.allies, BLUE, false);
  drawMyXp();
  drawLastStand(t);
  ctx.restore();
  // 내 고양이 공격이 상대 진영까지 날아가는 모습 (위 칸에 겹쳐 그림)
  ctx.save();
  ctx.beginPath(); ctx.rect(0, 0, W, BOX_H); ctx.clip();
  ctx.translate(0, BOX_H);
  try { drawShots(ctx, me.g); drawFx(ctx, me.g); } catch (err) { console.error(err); }
  ctx.restore();
  // 상대 고양이 공격이 우리 진영까지 오는 모습 (아래 칸에 겹쳐 그림)
  const og = foeGame();
  if (og) {
    ctx.save();
    ctx.beginPath(); ctx.rect(0, BOX_H, W, BOX_H); ctx.clip();
    flipGame(og);
    try { drawShots(ctx, og); drawFx(ctx, og); } catch (err) { console.error(err); } finally { flipGame(og); }
    ctx.restore();
  }
  drawMid(t);
  drawCards();
}

// ── 진행 ──
let last = 0, elapsed = 0, snT = 0, lastClash = 0, clashT = 0;
const outBuf: Arrival[] = [];
function frame(now: number): void {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000 || 0);
  last = now;
  elapsed += dt;
  if (!me) return;
  if (!over) {
    me.update(dt);
    if (bot && foe) { bot.update(dt); foe.update(dt); foe.g.events.length = 0; }
    if (mirror) mirror.tick(dt);
    // 가운데 선을 넘은 우리 쥐 → 상대 진영으로
    const out = me.out.splice(0);
    if (foe) for (const a of out) foe.arrive(a);
    else if (out.length) outBuf.push(...out);
    if (foe) for (const a of foe.out.splice(0)) me.arrive(a);
    // 상대 진영의 상대 쥐도 내 고양이가 때릴 수 있게 (피해는 상대에게 돌려준다)
    const og = foeGame();
    if (og) me.foeRatio = og.hp / Math.max(1, og.maxHp);
    me.syncGhosts(foeAllies());
    if (foe) {
      foe.foeRatio = me.g.hp / Math.max(1, me.g.maxHp);
      foe.syncGhosts(me.allies);
      foe.applyHits(me.hits.splice(0));
      me.applyHits(foe.hits.splice(0));
    } else if (room && me.hits.length) room.send('hit', me.hits.splice(0));
    if (room && outBuf.length) room.send('mob', outBuf.splice(0));
    if (room && (snT += dt) > 0.1) { snT = 0; room.send('sn', snapshot(me)); }
    if (room && now - lastPeer > 8000) showBanner('친구 연결이 끊긴 것 같아요…');
    // 몬스터끼리 맞붙는 소리 (너무 시끄럽지 않게 가끔)
    if (me.clash > lastClash) { lastClash = me.clash; if ((clashT -= dt) <= 0) { clashT = 0.18; sound.play(Math.random() < 0.5 ? 'scratch' : 'thud'); } } else clashT -= dt;
    for (const ev of me.g.events.splice(0)) { try { sound.play(ev); } catch { /* 소리 하나 실패해도 계속 */ } }
    // 카드가 새로 뜨면 살짝 튀어나오게
    if (!!me.g.choice !== hadChoice) { hadChoice = !!me.g.choice; if (hadChoice) cardsAt = performance.now(); }
    // 승패
    if (me.g.phase === 'defeat') end('lose');
    else if (foeOver()) end('win');
  } else if (mirror) mirror.tick(dt);
  if ((panelT += dt) > 0.1) { panelT = 0; updatePanel(); }
  try { draw(elapsed); } catch (err) { console.error(err); }
}
requestAnimationFrame(frame);

function end(r: 'win' | 'lose'): void {
  if (over) return;
  over = r;
  if (room && me) room.send('sn', snapshot(me));
  me!.g.choice = null;
  sound.play(r === 'win' ? 'win' : 'lose');
  sound.music(null);
  const g = me!.g;
  showBanner(r === 'win' ? '승리! 상대 바리케이드를 부쉈어요 🎉' : '패배… 바리케이드가 무너졌어요 😿');
  const joined = g.squad.filter((m) => m.level > 0);
  const mvp = [...joined].sort((a, b) => b.dealt - a.dealt)[0];
  setTimeout(() => showLobby(`<h2>${r === 'win' ? '승리! 🎉' : '패배… 😿'}</h2>
    <p class="note">${Math.floor(me!.t / 60)}분 ${Math.floor(me!.t % 60)}초 · 레벨 ${g.level} · 잡은 쥐 ${g.kills} · 보낸 쥐 ${me!.sent}${mvp ? ` · MVP ${mvp.def.name}` : ''}</p>`), 2400);
}

function showBanner(s: string): void { banner.textContent = s; banner.hidden = false; }

function startBattle(foeLead: string): void {
  setHero(leader);
  me = new Side(leader);
  foeLeader = foeLead;
  if (!foe) mirror = new Mirror(foeLead);
  over = null;
  hadChoice = false;
  lastClash = 0;
  loadCatArtNow(ALL_CAT_IDS);
  loadWorldNow(['bg-living']);
  lobby.hidden = true;
  banner.hidden = true;
  canvas.hidden = false;
  panel.hidden = false;
  buildPanel();
  resize();
  prewarmEnemies(ctx, Object.values(ENEMIES));
  me.g.banner = { text: '⚔️ 위가 상대 진영! 바리케이드를 먼저 부숴요', t: 2.8 };
  lastPeer = performance.now();
  sound.music('battle');
}

// ── 대기실 ──
const faceSrc = (id: string) => `art/cats/${id}-face.jpg?v=${ART_V}`;
function showLobby(head = ''): void {
  room?.close();
  room = null;
  me = null; foe = null; bot = null; mirror = null;
  canvas.hidden = true;
  panel.hidden = true;
  banner.hidden = true;
  lobby.hidden = false;
  const c = CAT_BY_ID[leader];
  lobby.innerHTML = `<div class="in">
    ${head}
    <h1>냥냥 대결 <small>시제품</small></h1>
    <div class="how">
      🐾 한 화면에 <b>위는 상대 진영, 아래는 우리 진영</b>이에요. 대장 고양이 <b>1마리</b>로 시작해요.<br>
      ⭐ 쥐를 잡을수록 레벨이 올라 <b>카드</b>가 떠요. 전투는 멈추지 않으니 싸우면서 바로 골라요. 새 고양이가 합류하고 스킬이 세져요.<br>
      ⚔️ 양쪽 몬스터가 저절로 진격해 가운데서 맞붙어 <b>서로 밀어붙여요</b>. 🐭 아래 판에서 <b>몬스터 ${SENDS.length}종</b>을 골라 더 보낼 수 있어요(파란 발판). 가운데 선을 넘으면 상대 진영의 적이 돼요. 상대가 보낸 건 빨간 발판이에요.<br>
      🎯 고양이 공격은 <b>상대 진영 몬스터</b>까지 닿아요. 일찍 잡을수록 라인이 밀려요.<br>
      🔄 지고 있으면 츄르가 더 빨리 차고, 🌟황금 쥐·🌪돌풍·📣지원군 같은 <b>깜짝 사건</b>이 더 자주 와요. 체력 40% 아래면 한 번 <b>🔥 최후의 발악</b>!<br>
      🔥 3분이 지나면 몬스터가 훨씬 빨리 세져요. <b>상대 바리케이드</b>를 먼저 부수면 승리!
    </div>
    <h3>대장 고양이 고르기 (40마리)</h3>
    <div class="lead"><img src="${faceSrc(c.id)}" alt=""><div><b>${c.name}</b> · ${c.skillName}<p>${c.weapon.intro ?? c.bio}</p></div></div>
    <div class="cats">${CATS.map((x) => `<button class="cat${x.id === leader ? ' on' : ''}" data-id="${x.id}"><i style="background:${RARITY_COLOR[x.rarity]}">${x.rarity}</i><img src="${faceSrc(x.id)}" alt="" loading="lazy">${x.name}</button>`).join('')}</div>
    <button class="big" id="b-bot">AI와 연습</button>
    <button class="big" id="b-host" style="background:#3f7fd0;box-shadow:0 4px 0 #234f8a">방 만들기 (친구 초대)</button>
    <div class="join"><input id="code" maxlength="4" placeholder="방 코드" autocapitalize="characters"><button id="b-join">참가</button></div>
    <p class="note" id="note"></p></div>`;
  lobby.querySelectorAll<HTMLButtonElement>('.cat').forEach((b) => {
    b.onclick = () => {
      leader = b.dataset.id!;
      try { localStorage.setItem('mms.versus.leader', leader); } catch { /* noop */ }
      sound.play('meow');
      const keep = (document.getElementById('code') as HTMLInputElement).value;
      const sc = lobby.scrollTop;
      showLobby(head);
      (document.getElementById('code') as HTMLInputElement).value = keep;
      lobby.scrollTop = sc;
    };
  });
  (document.getElementById('b-bot') as HTMLButtonElement).onclick = startBot;
  (document.getElementById('b-host') as HTMLButtonElement).onclick = () => void startHost();
  (document.getElementById('b-join') as HTMLButtonElement).onclick = () => void startGuest((document.getElementById('code') as HTMLInputElement).value);
  sound.music('lobby');
}
const note = (s: string) => { const n = document.getElementById('note'); if (n) n.innerHTML = s; };

function startBot(): void {
  mode = 'bot';
  const fl = ALL_CAT_IDS[Math.floor(Math.random() * ALL_CAT_IDS.length)];
  foe = new Side(fl);
  bot = new Bot(foe);
  startBattle(fl);
}

async function startHost(): Promise<void> {
  const code = makeCode();
  note('방을 여는 중…');
  try { room = await joinRoom(code, onMsg, () => showBanner('연결이 끊겼어요')); }
  catch (e) { note(`방을 못 열었어요 (${(e as Error).message})`); return; }
  mode = 'host';
  const link = `${location.origin}${location.pathname}?room=${code}`;
  lobby.innerHTML = `<div class="in"><h1>방 코드</h1><div class="code">${code}</div>
    <p>친구에게 코드나 링크를 보내 주세요.<br>친구도 대장 고양이를 고르고 들어와요.</p>
    <button class="big" id="b-copy">링크 보내기</button>
    <p class="note">친구를 기다리는 중…</p>
    <button class="ghost" id="b-cancel">취소</button></div>`;
  (document.getElementById('b-copy') as HTMLButtonElement).onclick = async () => {
    try {
      if (navigator.share) await navigator.share({ title: '냥냥 대결', text: `냥냥 대결 하자! 방 코드 ${code}`, url: link });
      else { await navigator.clipboard.writeText(link); (document.getElementById('b-copy') as HTMLButtonElement).textContent = '복사했어요!'; }
    } catch { /* 취소 */ }
  };
  (document.getElementById('b-cancel') as HTMLButtonElement).onclick = () => showLobby();
}

async function startGuest(raw: string): Promise<void> {
  const code = raw.trim().toUpperCase();
  if (code.length !== 4) { note('4자리 방 코드를 넣어 주세요'); return; }
  note('방에 들어가는 중…');
  try { room = await joinRoom(code, onMsg, () => showBanner('연결이 끊겼어요')); }
  catch (e) { note(`연결하지 못했어요 (${(e as Error).message})`); return; }
  mode = 'guest';
  note(`방 ${code}에서 방장을 기다리는 중…`);
  let tries = 0;
  const knock = (): void => {
    if (me || !room || mode !== 'guest') return;
    room.send('join', { leader });
    if (++tries > 20) { note('방장이 응답하지 않아요. 코드를 확인해 주세요'); return; }
    setTimeout(knock, 1000);
  };
  knock();
}

function onMsg(m: Msg): void {
  lastPeer = performance.now();
  if (me && !over) banner.hidden = true;
  const d = m.data as Record<string, unknown>;
  if (m.ev === 'join' && mode === 'host') {
    room?.send('start', { leader });
    if (!me) startBattle(String(d.leader ?? 'cheese'));
  } else if (m.ev === 'start' && mode === 'guest' && !me) {
    startBattle(String(d.leader ?? 'cheese'));
  } else if (m.ev === 'mob' && me && !over) {
    for (const a of m.data as Arrival[]) me.arrive(a);
  } else if (m.ev === 'hit' && me && !over) {
    me.applyHits(m.data as Hit[]);
  } else if (m.ev === 'sn' && mirror) {
    mirror.apply(m.data as Snap);
  }
}

// ── 시작: 그림 받기 → 대기실 ──
void (async () => {
  await Promise.all([loadArt(ALL_CAT_IDS), loadWorldArt()]);
  loadDeferredArt();
  document.getElementById('load')?.remove();
  showLobby();
  const q = new URLSearchParams(location.search).get('room');
  if (q) {
    (document.getElementById('code') as HTMLInputElement).value = q;
    note('대장 고양이를 고르고 <b>참가</b>를 눌러 주세요');
  }
})();
