// 냥냥 대결 시제품 — 화면·조작·대기실
import { W, H, TUNE, KINDS, CATS, CAT_IDS, rampMul, upCost, newState, step, applyInput, botThink, toSnap, snapMobs, snapFx, type State, type Snap, type Input, type Kind, type Fx, type ViewMob, type CatId } from './sim';
import { joinRoom, makeCode, type Room, type Msg } from './net';

const HUD = 176;
const CW = W, CH = H + HUD;
const canvas = document.getElementById('c') as HTMLCanvasElement;
const ctx = canvas.getContext('2d')!;
const lobby = document.getElementById('lobby') as HTMLDivElement;
const banner = document.getElementById('banner') as HTMLDivElement;

// ── 그림 ──
const IMG: Record<string, HTMLImageElement> = {};
function img(path: string): HTMLImageElement {
  if (!IMG[path]) { const i = new Image(); i.src = path; IMG[path] = i; }
  return IMG[path];
}
const bg = img('art/world/bg/living.jpg');
const BAR_IMG = [0, 1, 2].map((n) => img(`art/world/props/barricade-${n}.webp`));
for (const c of CAT_IDS) { img(`art/cats/${c}-back.webp`); img(`art/world/front/${c}.webp`); img(`art/cats/${c}-face.jpg`); }
for (const k of Object.values(KINDS)) { img(`art/world/enemies/${k.sprite}.webp`); img(`art/world/enemies/${k.sprite}-b.webp`); }
const ready = (i: HTMLImageElement) => i.complete && i.naturalWidth > 0;

// ── 상태 ──
type Mode = 'bot' | 'host' | 'guest';
let mode: Mode = 'bot';
let me: 0 | 1 = 0;
let sim: State | null = null;
let room: Room | null = null;
const bot = { next: 0 };
let botTakesOver = false;
let lastPeer = 0;
let myPicks: CatId[] = loadPicks();
// 참가자 화면용: 마지막 두 상태로 부드럽게
let snapPrev: Snap | null = null, snapCur: Snap | null = null, snapAt = 0;
let fxLocal: (Fx & { life: number })[] = [];
let myFocus: { x: number; y: number } | null = null;
let running = false;

function loadPicks(): CatId[] {
  try {
    const p = JSON.parse(localStorage.getItem('mms.versus.picks') || '[]') as CatId[];
    if (p.length === 3 && p.every((c) => CAT_IDS.includes(c))) return p;
  } catch { /* 처음 */ }
  return ['cheese', 'cow', 'samsaek'];
}
const savePicks = () => localStorage.setItem('mms.versus.picks', JSON.stringify(myPicks));
const validPicks = (p: unknown): p is CatId[] => Array.isArray(p) && p.length === 3 && p.every((c) => CAT_IDS.includes(c));
function randomPicks(): CatId[] {
  const a = [...CAT_IDS].sort(() => Math.random() - 0.5);
  return a.slice(0, 3);
}

// ── 화면 크기 ──
let scale = 1;
function resize(): void {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  scale = Math.min(window.innerWidth / CW, window.innerHeight / CH);
  canvas.style.width = `${CW * scale}px`;
  canvas.style.height = `${CH * scale}px`;
  canvas.width = Math.round(CW * scale * dpr);
  canvas.height = Math.round(CH * scale * dpr);
  ctx.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0);
}
window.addEventListener('resize', resize);
resize();

// 내 진영이 늘 아래에 보이게: 진영 1이면 화면을 180도 돌려서 본다
const vx = (x: number) => (me === 0 ? x : W - x);
const vy = (y: number) => (me === 0 ? y : H - y);

// ── 입력 ──
function send(inp: Input): void {
  if (mode === 'guest') room?.send('in', inp);
  else if (sim) applyInput(sim, me, inp);
}
function toLogical(e: PointerEvent): { x: number; y: number } {
  const r = canvas.getBoundingClientRect();
  return { x: ((e.clientX - r.left) / r.width) * CW, y: ((e.clientY - r.top) / r.height) * CH };
}
const MOB_BTN: Kind[] = ['mouse', 'sling', 'shield'];
const mobRect = (i: number) => ({ x: 8 + i * 147, y: H + 36, w: 140, h: 60 });
const upRect = (i: number) => ({ x: 8 + i * 147, y: H + 104, w: 140, h: 64 });
const inRect = (p: { x: number; y: number }, r: { x: number; y: number; w: number; h: number }) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
let dragging = false;
canvas.addEventListener('pointerdown', (e) => {
  if (!running) return;
  const p = toLogical(e);
  if (p.y > H) {
    MOB_BTN.forEach((k, i) => { if (inRect(p, mobRect(i))) send({ a: 'send', k }); });
    for (let i = 0; i < 3; i++) if (inRect(p, upRect(i))) send({ a: 'up', i });
    return;
  }
  // 내 고양이를 눌러도 스킬 올리기
  for (let i = 0; i < 3; i++) {
    const cx = vx(me === 0 ? TUNE.catX[i] : W - TUNE.catX[i]);
    const cy = vy(TUNE.catY[me]);
    if (Math.hypot(p.x - cx, p.y - (cy - 10)) < 34) { send({ a: 'up', i }); return; }
  }
  dragging = true;
  canvas.setPointerCapture(e.pointerId);
  focusAt(p);
});
canvas.addEventListener('pointermove', (e) => { if (dragging) focusAt(toLogical(e)); });
const endDrag = () => { if (!dragging) return; dragging = false; myFocus = null; send({ a: 'unfocus' }); };
canvas.addEventListener('pointerup', endDrag);
canvas.addEventListener('pointercancel', endDrag);
let lastFocusSend = 0;
function focusAt(p: { x: number; y: number }): void {
  const wx = me === 0 ? p.x : W - p.x;
  const wy = me === 0 ? Math.min(p.y, H) : H - Math.min(p.y, H);
  myFocus = { x: wx, y: wy };
  const now = performance.now();
  if (mode !== 'guest' || now - lastFocusSend > 90) { lastFocusSend = now; send({ a: 'focus', x: Math.round(wx), y: Math.round(wy) }); }
}

// ── 그리기 ──
interface View { t: number; bar: [number, number]; barMax: [number, number]; res: [number, number]; over: number; mobs: ViewMob[]; picks: CatId[]; lv: number[] }

function viewFromSim(s: State): View {
  return {
    t: s.t, bar: s.bar, barMax: [toSnap(s).bm[0], toSnap(s).bm[1]], res: s.res, over: s.over,
    mobs: s.mobs.map((m) => ({ id: m.id, side: m.side, kind: m.kind, x: m.x, y: m.y, hpPct: (m.hp / m.max) * 100, atk: m.atk > 0, slow: m.slow > 0 })),
    picks: s.cats.map((c) => c.id), lv: s.cats.map((c) => c.lv),
  };
}
function viewFromSnaps(): View | null {
  if (!snapCur) return null;
  const k = snapPrev ? Math.min(1, (performance.now() - snapAt) / 100) : 1;
  const prev = new Map((snapPrev ? snapMobs(snapPrev) : []).map((m) => [m.id, m]));
  const mobs = snapMobs(snapCur).map((m) => {
    const p = prev.get(m.id);
    return p ? { ...m, x: p.x + (m.x - p.x) * k, y: p.y + (m.y - p.y) * k } : m;
  });
  return { t: snapCur.t, bar: snapCur.b, barMax: snapCur.bm, res: snapCur.r, over: snapCur.o, mobs, picks: snapCur.k, lv: snapCur.c };
}

function drawSprite(i: HTMLImageElement, x: number, y: number, h: number, alpha = 1): void {
  if (!ready(i)) return;
  const w = (h * i.naturalWidth) / i.naturalHeight;
  ctx.globalAlpha = alpha;
  ctx.drawImage(i, x - w / 2, y - h, w, h);
  ctx.globalAlpha = 1;
}
const TEAM_COL = (side: number) => (side === me ? '#4aa3ff' : '#ff5a5a');

function draw(v: View, fx: Fx[]): void {
  // 배경
  ctx.fillStyle = '#2b1d2e';
  ctx.fillRect(0, 0, CW, CH);
  if (ready(bg)) {
    const s = Math.max(W / bg.naturalWidth, H / bg.naturalHeight);
    ctx.globalAlpha = 0.3;
    ctx.drawImage(bg, (W - bg.naturalWidth * s) / 2, (H - bg.naturalHeight * s) / 2, bg.naturalWidth * s, bg.naturalHeight * s);
    ctx.globalAlpha = 1;
  }
  ctx.fillStyle = 'rgba(255,90,90,0.08)'; ctx.fillRect(0, 0, W, H / 2);
  ctx.fillStyle = 'rgba(74,163,255,0.08)'; ctx.fillRect(0, H / 2, W, H / 2);
  ctx.strokeStyle = 'rgba(255,255,255,0.2)';
  ctx.setLineDash([8, 8]);
  ctx.beginPath(); ctx.moveTo(0, H / 2); ctx.lineTo(W, H / 2); ctx.stroke();
  ctx.setLineDash([]);

  // 바리케이드 (부서질수록 그림이 바뀜)
  for (const side of [0, 1] as const) {
    const y = vy(TUNE.barY[side]);
    const pct = v.bar[side] / v.barMax[side];
    const bi = BAR_IMG[pct > 0.6 ? 0 : pct > 0.3 ? 1 : 2];
    if (ready(bi)) {
      const h = (W * bi.naturalHeight) / bi.naturalWidth;
      ctx.drawImage(bi, 0, y - h / 2, W, h);
    } else { ctx.fillStyle = '#8a5a34'; ctx.fillRect(0, y - 18, W, 36); }
    const top = y < H / 2;
    const by = top ? y - 40 : y + 26;
    ctx.fillStyle = 'rgba(0,0,0,0.5)'; roundRect(30, by, W - 60, 14, 7); ctx.fill();
    ctx.fillStyle = side === me ? (pct > 0.3 ? '#7ee07a' : '#ff6b6b') : '#ff8a5a';
    roundRect(30, by, (W - 60) * Math.max(0, pct), 14, 7); ctx.fill();
    text(`${side === me ? '우리' : '상대'} 바리케이드 ${Math.ceil(v.bar[side])}`, W / 2, by + 7, 11, '#fff');
  }

  // 손가락 표시
  if (myFocus) {
    ctx.strokeStyle = 'rgba(255,220,90,0.9)';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(vx(myFocus.x), vy(myFocus.y), TUNE.focusRadius, 0, Math.PI * 2); ctx.stroke();
    ctx.lineWidth = 1;
  }

  // 고양이 (바리케이드 뒤)
  for (let n = 0; n < v.picks.length; n++) {
    const side: 0 | 1 = n < 3 ? 0 : 1;
    const i = n % 3;
    const id = v.picks[n];
    const wx = side === 0 ? TUNE.catX[i] : W - TUNE.catX[i];
    const x = vx(wx), y = vy(TUNE.catY[side]);
    const mine = side === me;
    const spr = mine ? img(`art/cats/${id}-back.webp`) : img(`art/world/front/${id}.webp`);
    drawSprite(spr, x, mine ? y + 34 : y + 24, mine ? 66 : 54);
    const lv = v.lv[n];
    const ly = mine ? y + 44 : y - 38;
    ctx.fillStyle = 'rgba(0,0,0,0.55)'; roundRect(x - 34, ly - 8, 68, 16, 8); ctx.fill();
    text(`${CATS[id].name} Lv${lv}`, x, ly, 11, lv >= TUNE.maxLv ? '#ffd24a' : '#fff');
  }

  // 쥐 (화면 위쪽부터 그려서 겹침이 자연스럽게)
  const mobs = [...v.mobs].sort((a, b) => vy(a.y) - vy(b.y));
  const walk = Math.floor(performance.now() / 220) % 2;
  for (const m of mobs) {
    const k = KINDS[m.kind];
    const x = vx(m.x), y = vy(m.y);
    ctx.fillStyle = TEAM_COL(m.side);
    ctx.globalAlpha = 0.85;
    ctx.beginPath(); ctx.ellipse(x, y, k.r + 3, (k.r + 3) * 0.45, 0, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
    const spr = img(`art/world/enemies/${k.sprite}${walk && !m.atk ? '-b' : ''}.webp`);
    const use = ready(spr) ? spr : img(`art/world/enemies/${k.sprite}.webp`);
    const h = k.r * 2.9 * (m.atk ? 1.12 : 1);
    if (m.slow) ctx.filter = 'hue-rotate(160deg) saturate(1.4)';
    if (m.side === me) { ctx.save(); ctx.translate(x, 0); ctx.scale(-1, 1); drawSprite(use, 0, y + 2, h); ctx.restore(); }
    else drawSprite(use, x, y + 2, h);
    ctx.filter = 'none';
    if (m.hpPct < 100) {
      ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(x - 14, y - h - 4, 28, 4);
      ctx.fillStyle = TEAM_COL(m.side); ctx.fillRect(x - 14, y - h - 4, 28 * (m.hpPct / 100), 4);
    }
  }

  // 효과
  for (const e of fx) {
    if (e.t === 'shot') {
      ctx.strokeStyle = e.side === me ? 'rgba(140,210,255,0.95)' : 'rgba(255,150,150,0.95)';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(vx(e.x1), vy(e.y1)); ctx.lineTo(vx(e.x2), vy(e.y2)); ctx.stroke();
      ctx.lineWidth = 1;
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(vx(e.x2), vy(e.y2), 4, 0, Math.PI * 2); ctx.fill();
    } else if (e.t === 'boom') {
      const r = e.r * (0.6 + Math.min(1, e.age / 0.4) * 0.4);
      ctx.fillStyle = `rgba(255,210,80,${0.5 * (1 - e.age / 0.4)})`;
      ctx.beginPath(); ctx.arc(vx(e.x), vy(e.y), r, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.fillStyle = 'rgba(255,90,90,0.8)';
      ctx.beginPath(); ctx.arc(vx(e.x), vy(e.y), 9, 0, Math.PI * 2); ctx.fill();
    }
  }

  // 가운데: 남은 시간
  const left = Math.max(0, TUNE.matchTime - v.t);
  if (left > 0) text(`${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}`, W / 2, H / 2, 16, 'rgba(255,255,255,0.8)');
  else text('연장전! 바리케이드가 무너지고 있어요', W / 2, H / 2, 15, '#ffb0b0');
  const rm = rampMul(v.t);
  if (rm > 1) text(`츄르 ${rm}배 속도!`, W / 2, H / 2 + 20, 13, '#ff9fcf');

  // 아래 조작판
  ctx.fillStyle = '#1d1424';
  ctx.fillRect(0, H, CW, HUD);
  const res = v.res[me];
  ctx.fillStyle = 'rgba(255,255,255,0.12)'; roundRect(10, H + 8, W - 20, 20, 10); ctx.fill();
  ctx.fillStyle = '#ff9fcf'; roundRect(10, H + 8, (W - 20) * (res / TUNE.resMax), 20, 10); ctx.fill();
  text(`츄르 ${Math.floor(res)} / ${TUNE.resMax}`, W / 2, H + 18, 12, '#fff');
  MOB_BTN.forEach((kind, i) => {
    const r = mobRect(i), k = KINDS[kind];
    const can = res >= k.cost;
    ctx.fillStyle = can ? '#3f7fd0' : '#3a3340';
    roundRect(r.x, r.y, r.w, r.h, 12); ctx.fill();
    drawSprite(img(`art/world/enemies/${k.sprite}.webp`), r.x + 26, r.y + 50, 40, can ? 1 : 0.5);
    text(k.name, r.x + 90, r.y + 20, 13, can ? '#fff' : '#999');
    text(`🍥 ${k.cost}`, r.x + 90, r.y + 42, 14, can ? '#ffe08a' : '#888');
  });
  for (let i = 0; i < 3; i++) {
    const r = upRect(i);
    const n = me * 3 + i;
    const id = v.picks[n];
    if (!id) continue;
    const lv = v.lv[n], max = lv >= TUNE.maxLv, cost = upCost(lv);
    const can = !max && res >= cost;
    ctx.fillStyle = max ? '#5a4a20' : can ? '#c98a2a' : '#3a3340';
    roundRect(r.x, r.y, r.w, r.h, 12); ctx.fill();
    const face = img(`art/cats/${id}-face.jpg`);
    if (ready(face)) {
      ctx.save(); ctx.beginPath(); ctx.arc(r.x + 26, r.y + 32, 20, 0, Math.PI * 2); ctx.clip();
      ctx.globalAlpha = can || max ? 1 : 0.5;
      ctx.drawImage(face, r.x + 6, r.y + 12, 40, 40);
      ctx.restore(); ctx.globalAlpha = 1;
    }
    text(`${CATS[id].skill}`, r.x + 92, r.y + 15, 11, can || max ? '#fff' : '#999');
    text(max ? `Lv${lv} 최고!` : `Lv${lv}→${lv + 1}`, r.x + 92, r.y + 33, 13, can || max ? '#fff' : '#999');
    if (!max) text(`🍥 ${cost}`, r.x + 92, r.y + 52, 13, can ? '#ffe08a' : '#888');
  }
}

function roundRect(x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.roundRect(x, y, Math.max(0, w), h, Math.min(r, h / 2, Math.max(0, w) / 2));
}
function text(s: string, x: number, y: number, size: number, col: string): void {
  ctx.font = `${size}px Jua, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(0,0,0,0.55)';
  ctx.strokeText(s, x, y);
  ctx.fillStyle = col;
  ctx.fillText(s, x, y);
}

// ── 게임 진행 ──
let acc = 0, last = 0, lastSnapSend = 0, lastPing = 0;
function loop(now: number): void {
  if (!running) return;
  const dt = Math.min(0.1, (now - last) / 1000 || 0);
  last = now;
  let view: View | null = null;
  let fx: Fx[] = [];

  if (sim) {
    acc += dt;
    while (acc >= 1 / 30) {
      acc -= 1 / 30;
      if (mode === 'bot' || botTakesOver) for (const i of botThink(sim, 1, bot)) applyInput(sim, 1, i);
      step(sim, 1 / 30);
    }
    view = viewFromSim(sim);
    fx = sim.fx;
    if (mode === 'host') {
      if (now - lastSnapSend > 100) { lastSnapSend = now; room?.send('st', toSnap(sim)); }
      if (!botTakesOver && now - lastPeer > 6000) { botTakesOver = true; showBanner('친구 연결이 끊겼어요. AI가 대신 싸워요'); }
    }
  } else if (mode === 'guest') {
    view = viewFromSnaps();
    for (const e of fxLocal) e.life -= dt;
    fxLocal = fxLocal.filter((e) => e.life > 0);
    fx = fxLocal.map((e) => ({ ...e, age: (e.t === 'boom' ? 0.4 : 0.25) - e.life }));
    if (now - lastPing > 1000) { lastPing = now; room?.send('ping', {}); }
    if (now - lastPeer > 5000) showBanner('방장과 연결이 끊긴 것 같아요…');
  }
  if (view) {
    draw(view, fx);
    if (view.over !== -1) { finish(view.over); return; }
  }
  requestAnimationFrame(loop);
}

function start(): void {
  lobby.hidden = true;
  canvas.hidden = false;
  running = true;
  last = performance.now();
  lastPeer = performance.now();
  requestAnimationFrame(loop);
}

function finish(over: number): void {
  running = false;
  const msg = over === 2 ? '무승부!' : over === me ? '승리! 🎉' : '패배… 😿';
  showLobby(`<h2>${msg}</h2>`);
}

function showBanner(s: string): void {
  banner.textContent = s;
  banner.hidden = false;
}

// ── 대기실 ──
function pickerHtml(): string {
  return `<div class="picks">${CAT_IDS.map((id) => {
    const c = CATS[id];
    const on = myPicks.includes(id);
    return `<button class="pick${on ? ' on' : ''}" data-id="${id}"><img src="art/cats/${id}-face.jpg" alt=""><b>${c.name}</b><span class="role">${c.role}</span><span class="d">${c.desc}</span><span class="u">강화: ${c.up}</span></button>`;
  }).join('')}</div>`;
}
function bindPicker(): void {
  lobby.querySelectorAll<HTMLButtonElement>('.pick').forEach((b) => {
    b.onclick = () => {
      const id = b.dataset.id as CatId;
      if (myPicks.includes(id)) myPicks = myPicks.filter((c) => c !== id);
      else if (myPicks.length < 3) myPicks = [...myPicks, id];
      else myPicks = [...myPicks.slice(1), id];
      savePicks();
      lobby.querySelectorAll<HTMLButtonElement>('.pick').forEach((x) => x.classList.toggle('on', myPicks.includes(x.dataset.id as CatId)));
      const cnt = document.getElementById('pick-n');
      if (cnt) cnt.textContent = `${myPicks.length}/3`;
    };
  });
}
const needPicks = (): boolean => { if (myPicks.length === 3) return true; note('고양이 3마리를 골라 주세요'); return false; };

function showLobby(head = ''): void {
  running = false;
  canvas.hidden = true;
  banner.hidden = true;
  room?.close();
  room = null;
  sim = null;
  snapPrev = snapCur = null;
  botTakesOver = false;
  lobby.hidden = false;
  lobby.innerHTML = `
    ${head}
    <h1>냥냥 대결 <small>시제품</small></h1>
    <p class="how">쥐 군단을 보내 <b>상대 바리케이드</b>를 부수면 승리!<br>
    고양이는 바리케이드 뒤에서 상대 쥐를 막아요.<br>
    <b>아래 버튼</b> 쥐 보내기 · 고양이 스킬 올리기 · <b>끌기</b> 그곳 쥐부터 공격</p>
    <h3>고양이 3마리 고르기 <span id="pick-n">${myPicks.length}/3</span></h3>
    ${pickerHtml()}
    <button id="b-bot">AI와 연습</button>
    <button id="b-host">방 만들기 (친구 초대)</button>
    <div class="join"><input id="code" maxlength="4" placeholder="방 코드" autocapitalize="characters"><button id="b-join">참가</button></div>
    <p class="note" id="note"></p>`;
  bindPicker();
  (document.getElementById('b-bot') as HTMLButtonElement).onclick = () => { if (needPicks()) startBot(); };
  (document.getElementById('b-host') as HTMLButtonElement).onclick = () => { if (needPicks()) void startHost(); };
  (document.getElementById('b-join') as HTMLButtonElement).onclick = () => { if (needPicks()) void startGuest((document.getElementById('code') as HTMLInputElement).value); };
}
const note = (s: string) => { const n = document.getElementById('note'); if (n) n.innerHTML = s; };

function startBot(): void {
  mode = 'bot'; me = 0; sim = newState([myPicks, randomPicks()]); bot.next = 0;
  start();
}

async function startHost(): Promise<void> {
  const code = makeCode();
  note('방을 여는 중…');
  try {
    room = await joinRoom(code, onHostMsg, () => showBanner('연결이 끊겼어요'));
  } catch (e) {
    note(`방을 못 열었어요 (${(e as Error).message})`);
    return;
  }
  mode = 'host'; me = 0;
  const link = `${location.origin}${location.pathname}?room=${code}`;
  lobby.innerHTML = `<h1>방 코드</h1><div class="code">${code}</div>
    <p>친구에게 코드나 링크를 보내 주세요.<br>친구도 고양이 3마리를 고르고 들어와요.</p>
    <button id="b-copy">링크 복사</button>
    <p class="note">친구를 기다리는 중…</p>
    <button id="b-cancel" class="ghost">취소</button>`;
  (document.getElementById('b-copy') as HTMLButtonElement).onclick = async () => {
    try {
      if (navigator.share) await navigator.share({ title: '냥냥 대결', text: `냥냥 대결 하자! 방 코드 ${code}`, url: link });
      else { await navigator.clipboard.writeText(link); (document.getElementById('b-copy') as HTMLButtonElement).textContent = '복사했어요!'; }
    } catch { /* 취소 */ }
  };
  (document.getElementById('b-cancel') as HTMLButtonElement).onclick = () => showLobby();
}

function onHostMsg(m: Msg): void {
  lastPeer = performance.now();
  if (m.ev === 'join' && !sim) {
    const theirs = (m.data as { picks?: unknown })?.picks;
    sim = newState([myPicks, validPicks(theirs) ? theirs : randomPicks()]);
    room?.send('start', {});
    start();
  } else if (m.ev === 'join' && sim) {
    room?.send('start', {});
  } else if (m.ev === 'in' && sim) {
    if (botTakesOver) { botTakesOver = false; banner.hidden = true; }
    applyInput(sim, 1, m.data as Input);
  } else if (m.ev === 'ping' && botTakesOver && sim) {
    botTakesOver = false; banner.hidden = true;
  }
}

async function startGuest(raw: string): Promise<void> {
  const code = raw.trim().toUpperCase();
  if (code.length !== 4) { note('4자리 방 코드를 넣어 주세요'); return; }
  note('방에 들어가는 중…');
  try {
    room = await joinRoom(code, onGuestMsg, () => showBanner('연결이 끊겼어요'));
  } catch (e) {
    note(`연결하지 못했어요 (${(e as Error).message})`);
    return;
  }
  mode = 'guest'; me = 1;
  note(`방 ${code}에서 방장을 기다리는 중…`);
  let tries = 0;
  const knock = () => {
    if (running || !room || mode !== 'guest') return;
    room.send('join', { picks: myPicks });
    if (++tries > 20) { note('방장이 응답하지 않아요. 코드를 확인해 주세요'); return; }
    setTimeout(knock, 1000);
  };
  knock();
}

function onGuestMsg(m: Msg): void {
  lastPeer = performance.now();
  if (m.ev === 'st') {
    // 첫 상태가 와야 고양이 정보를 알 수 있으니 그때 시작
    snapPrev = snapCur;
    snapCur = m.data as Snap;
    snapAt = performance.now();
    if (!running) start();
    banner.hidden = true;
    for (const e of snapFx(snapCur)) fxLocal.push({ ...e, life: e.t === 'boom' ? 0.4 : 0.25 });
    if (fxLocal.length > 200) fxLocal.splice(0, fxLocal.length - 200);
  }
}

showLobby();
const q = new URLSearchParams(location.search).get('room');
if (q) {
  (document.getElementById('code') as HTMLInputElement).value = q;
  note('고양이를 고르고 <b>참가</b>를 눌러 주세요');
}
