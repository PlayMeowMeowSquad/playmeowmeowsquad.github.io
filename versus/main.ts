// 냥냥 대결 시제품 — 화면·조작·대기실
import { W, H, TUNE, KINDS, rampMul, newState, step, applyInput, botThink, toSnap, snapMobs, snapFx, type State, type Snap, type Input, type Kind, type Fx, type ViewMob } from './sim';
import { joinRoom, makeCode, type Room, type Msg } from './net';

const HUD = 110;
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
const TEAM_CATS: [string[], string[]] = [['cheese', 'russianblue', 'persian'], ['bengal', 'ragdoll', 'munchkin']];
const bg = img('art/world/bg/living.jpg');
for (const t of TEAM_CATS) for (const c of t) { img(`art/cats/${c}-back.webp`); img(`art/world/front/${c}.webp`); }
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
// 참가자 화면용: 마지막 두 상태로 부드럽게
let snapPrev: Snap | null = null, snapCur: Snap | null = null, snapAt = 0;
let fxLocal: (Fx & { life: number })[] = [];
let myFocus: { x: number; y: number } | null = null;
let running = false;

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
const BTN: { k: Kind | 'up'; label: string; cost: number }[] = [
  { k: 'mouse', label: KINDS.mouse.name, cost: KINDS.mouse.cost },
  { k: 'sling', label: KINDS.sling.name, cost: KINDS.sling.cost },
  { k: 'shield', label: KINDS.shield.name, cost: KINDS.shield.cost },
  { k: 'up', label: '고양이 강화', cost: TUNE.upgradeCost },
];
const btnRect = (i: number) => ({ x: 8 + i * 109, y: H + 38, w: 102, h: 64 });
let dragging = false;
canvas.addEventListener('pointerdown', (e) => {
  if (!running) return;
  const p = toLogical(e);
  if (p.y > H) {
    BTN.forEach((b, i) => {
      const r = btnRect(i);
      if (p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h) send(b.k === 'up' ? { a: 'up' } : { a: 'send', k: b.k });
    });
    return;
  }
  // 내 고양이를 누르면 궁극기
  for (let i = 0; i < 3; i++) {
    const cx = vx(me === 0 ? TUNE.catX[i] : W - TUNE.catX[i]);
    const cy = vy(TUNE.catY[me]);
    if (Math.hypot(p.x - cx, p.y - (cy - 20)) < 38) { send({ a: 'ult', i }); return; }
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
interface CatView { ult: number; hp: number; down: number }
interface View { t: number; base: [number, number]; res: [number, number]; lv: [number, number]; over: number; mobs: ViewMob[]; cats: CatView[]; push: [number, number] }

function viewFromSim(s: State): View {
  return {
    t: s.t, base: s.base, res: s.res, lv: s.lv, over: s.over,
    mobs: s.mobs.map((m) => ({ id: m.id, side: m.side, kind: m.kind, x: m.x, y: m.y, hpPct: (m.hp / KINDS[m.kind].hp) * 100, atk: m.atk > 0 })),
    cats: s.cats.map((c) => ({ ult: c.ult, hp: (c.hp / TUNE.catHp) * 100, down: c.down })), push: s.push,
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
  const c = snapCur.c;
  const cats: CatView[] = [];
  for (let i = 0; i < c.length; i += 3) cats.push({ ult: c[i], hp: c[i + 1], down: c[i + 2] });
  return { t: snapCur.t, base: snapCur.b, res: snapCur.r, lv: snapCur.lv, over: snapCur.o, mobs, cats, push: snapCur.p };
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
  // 위는 상대(붉은), 아래는 우리(푸른) 땅
  ctx.fillStyle = 'rgba(255,90,90,0.08)'; ctx.fillRect(0, 0, W, H / 2);
  ctx.fillStyle = 'rgba(74,163,255,0.08)'; ctx.fillRect(0, H / 2, W, H / 2);
  // 가운데 선
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.setLineDash([8, 8]);
  ctx.beginPath(); ctx.moveTo(0, H / 2); ctx.lineTo(W, H / 2); ctx.stroke();
  ctx.setLineDash([]);
  // 고양이 사거리 (내 쪽만 은은하게)
  ctx.fillStyle = 'rgba(74,163,255,0.07)';
  ctx.fillRect(0, vy(TUNE.catY[me]) - TUNE.catRange * 0.85, W, TUNE.catRange * 0.85);

  // 진영
  for (const side of [0, 1] as const) {
    const y = vy(TUNE.baseY[side]);
    const top = y < H / 2;
    ctx.fillStyle = side === me ? 'rgba(40,90,160,0.85)' : 'rgba(160,50,50,0.85)';
    roundRect(10, top ? y - 22 : y - 8, W - 20, 30, 10); ctx.fill();
    const hp = v.base[side] / TUNE.baseHp;
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    roundRect(20, top ? y - 14 : y, W - 40, 14, 7); ctx.fill();
    ctx.fillStyle = hp > 0.5 ? '#7ee07a' : hp > 0.25 ? '#ffd24a' : '#ff6b6b';
    roundRect(20, top ? y - 14 : y, (W - 40) * Math.max(0, hp), 14, 7); ctx.fill();
    text(`${side === me ? '우리 진영' : '상대 진영'} ${Math.ceil(v.base[side])}`, W / 2, top ? y - 7 : y + 7, 11, '#fff');
  }

  // 손가락 표시
  if (myFocus) {
    ctx.strokeStyle = 'rgba(255,220,90,0.9)';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(vx(myFocus.x), vy(myFocus.y), TUNE.focusRadius, 0, Math.PI * 2); ctx.stroke();
    ctx.lineWidth = 1;
  }

  // 몹 (화면 위쪽부터 그려서 겹침이 자연스럽게)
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
    const h = k.r * 2.9 * (m.atk ? 1.12 : 1);
    if (m.side === me) {
      // 우리 편 몹은 위로 걸어가니 좌우를 뒤집어 '다른 편'처럼 보이게
      ctx.save(); ctx.translate(x, 0); ctx.scale(-1, 1); drawSprite(ready(spr) ? spr : img(`art/world/enemies/${k.sprite}.webp`), 0, y + 2, h); ctx.restore();
    } else drawSprite(ready(spr) ? spr : img(`art/world/enemies/${k.sprite}.webp`), x, y + 2, h);
    if (m.hpPct < 100) {
      ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(x - 14, y - h - 4, 28, 4);
      ctx.fillStyle = TEAM_COL(m.side); ctx.fillRect(x - 14, y - h - 4, 28 * (m.hpPct / 100), 4);
    }
  }

  // 고양이
  for (const side of [0, 1] as const) {
    TEAM_CATS[side].forEach((name, i) => {
      const wx = side === 0 ? TUNE.catX[i] : W - TUNE.catX[i];
      const x = vx(wx), y = vy(TUNE.catY[side]);
      const mine = side === me;
      const spr = mine ? img(`art/cats/${name}-back.webp`) : img(`art/world/front/${name}.webp`);
      const cv = v.cats[side * 3 + i] ?? { ult: 0, hp: 100, down: 0 };
      if (cv.down > 0) {
        ctx.filter = 'grayscale(1) brightness(0.6)';
        drawSprite(spr, x, mine ? y + 30 : y + 26, mine ? 54 : 44, 0.8);
        ctx.filter = 'none';
        text(`기절 ${Math.ceil(cv.down)}`, x, y - 30, 12, '#ddd');
        return;
      }
      drawSprite(spr, x, mine ? y + 30 : y + 26, mine ? 70 : 56);
      if (cv.hp < 100) {
        const by = mine ? y + 36 : y - 40;
        ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(x - 22, by, 44, 5);
        ctx.fillStyle = TEAM_COL(side); ctx.fillRect(x - 22, by, 44 * (cv.hp / 100), 5);
      }
      const ult = cv.ult;
      if (mine) {
        // 궁극기 준비 표시
        ctx.lineWidth = 4;
        ctx.strokeStyle = ult <= 0 ? '#ffd24a' : 'rgba(255,255,255,0.25)';
        ctx.beginPath();
        ctx.arc(x, y - 6, 30, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - Math.min(1, ult / TUNE.ultCd)));
        ctx.stroke();
        ctx.lineWidth = 1;
        if (ult <= 0) text('필살!', x, y - 44, 12, '#ffd24a');
      }
    });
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
      const r = TUNE.ultRadius * (0.6 + Math.min(1, e.age / 0.5) * 0.4);
      ctx.fillStyle = `rgba(255,210,80,${0.5 * (1 - e.age / 0.5)})`;
      ctx.beginPath(); ctx.arc(vx(e.x), vy(e.y), r, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.fillStyle = 'rgba(255,90,90,0.8)';
      ctx.beginPath(); ctx.arc(vx(e.x), vy(e.y), 9, 0, Math.PI * 2); ctx.fill();
    }
  }

  // 가운데: 시간 + 전선 줄다리기 (깊이 밀고 들어간 쪽이 상대 진영을 깎는다)
  const left = Math.max(0, TUNE.matchTime - v.t);
  text(`${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}`, W / 2, H / 2 - 14, 16, 'rgba(255,255,255,0.8)');
  const pMe = v.push[me], pOp = v.push[me === 0 ? 1 : 0];
  const tug = Math.max(-1, Math.min(1, (pMe - pOp) / 4));
  ctx.fillStyle = 'rgba(0,0,0,0.35)'; roundRect(W / 2 - 80, H / 2 + 6, 160, 10, 5); ctx.fill();
  ctx.fillStyle = tug >= 0 ? '#4aa3ff' : '#ff5a5a';
  if (tug >= 0) { roundRect(W / 2, H / 2 + 6, 80 * tug, 10, 5); ctx.fill(); } else { roundRect(W / 2 + 80 * tug, H / 2 + 6, -80 * tug, 10, 5); ctx.fill(); }
  if (Math.abs(tug) > 0.05) text(tug > 0 ? '우리가 밀고 있어요! 상대 진영이 깎여요' : '밀리고 있어요! 우리 진영이 깎여요', W / 2, H / 2 + 28, 12, tug > 0 ? '#9fd0ff' : '#ffb0b0');
  const rm = rampMul(v.t);
  if (rm > 1) text(`츄르 ${rm}배 속도!`, W / 2, H / 2 - 34, 13, '#ff9fcf');

  // 아래 조작판
  ctx.fillStyle = '#1d1424';
  ctx.fillRect(0, H, CW, HUD);
  const res = v.res[me];
  ctx.fillStyle = 'rgba(255,255,255,0.12)'; roundRect(10, H + 10, W - 20, 20, 10); ctx.fill();
  ctx.fillStyle = '#ff9fcf'; roundRect(10, H + 10, (W - 20) * (res / TUNE.resMax), 20, 10); ctx.fill();
  text(`츄르 ${Math.floor(res)} / ${TUNE.resMax}   ·   고양이 강화 ${v.lv[me]}단계`, W / 2, H + 20, 12, '#fff');
  BTN.forEach((b, i) => {
    const r = btnRect(i);
    const can = res >= b.cost && !(b.k === 'up' && v.lv[me] >= TUNE.catMaxLv);
    ctx.fillStyle = can ? (b.k === 'up' ? '#c98a2a' : '#3f7fd0') : '#3a3340';
    roundRect(r.x, r.y, r.w, r.h, 12); ctx.fill();
    if (b.k !== 'up') drawSprite(img(`art/world/enemies/${KINDS[b.k].sprite}.webp`), r.x + 22, r.y + 46, 36, can ? 1 : 0.5);
    else drawSprite(img(`art/cats/${TEAM_CATS[me][0]}-back.webp`), r.x + 22, r.y + 50, 40, can ? 1 : 0.5);
    text(b.label, r.x + 66, r.y + 22, 11, can ? '#fff' : '#999');
    text(`🍥 ${b.cost}`, r.x + 66, r.y + 44, 14, can ? '#ffe08a' : '#888');
  });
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
    fx = fxLocal.map((e) => ({ ...e, age: (e.t === 'boom' ? 0.5 : 0.25) - e.life }));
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
    <p class="how">쥐 군단을 보내 상대 진영을 무너뜨려요.<br>
    우리 고양이는 상대 쪽에서 오는 쥐를 막아요.<br>
    <b>끌기</b> 그곳 쥐부터 집중 공격 · <b>고양이 누르기</b> 필살기 · <b>아래 버튼</b> 쥐 보내기·고양이 강화</p>
    <button id="b-bot">AI와 연습</button>
    <button id="b-host">방 만들기 (친구 초대)</button>
    <div class="join"><input id="code" maxlength="4" placeholder="방 코드" autocapitalize="characters"><button id="b-join">참가</button></div>
    <p class="note" id="note"></p>`;
  (document.getElementById('b-bot') as HTMLButtonElement).onclick = startBot;
  (document.getElementById('b-host') as HTMLButtonElement).onclick = () => void startHost();
  (document.getElementById('b-join') as HTMLButtonElement).onclick = () => void startGuest((document.getElementById('code') as HTMLInputElement).value);
}
const note = (s: string) => { const n = document.getElementById('note'); if (n) n.innerHTML = s; };

function startBot(): void {
  mode = 'bot'; me = 0; sim = newState(); bot.next = 0;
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
    <p>친구에게 코드나 링크를 보내 주세요.</p>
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
    sim = newState();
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
    room.send('join', {});
    if (++tries > 20) { note('방장이 응답하지 않아요. 코드를 확인해 주세요'); return; }
    setTimeout(knock, 1000);
  };
  knock();
}

function onGuestMsg(m: Msg): void {
  lastPeer = performance.now();
  if (m.ev === 'start' && !running) start();
  else if (m.ev === 'st') {
    if (!running) start();
    banner.hidden = true;
    snapPrev = snapCur;
    snapCur = m.data as Snap;
    snapAt = performance.now();
    for (const e of snapFx(snapCur)) fxLocal.push({ ...e, life: e.t === 'boom' ? 0.5 : 0.25 });
    if (fxLocal.length > 200) fxLocal.splice(0, fxLocal.length - 200);
  }
}

showLobby();
const q = new URLSearchParams(location.search).get('room');
if (q) {
  (document.getElementById('code') as HTMLInputElement).value = q;
  void startGuest(q);
}
