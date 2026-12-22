// 냥냥 대결 — 화면·조작·대기실·온라인
// 전투 화면은 본 게임 그대로(render), 그 위에 우리 편 쥐 · 상대 정보 · 아래 쥐 보내기 판을 얹는다.
import { loadArt, loadWorldArt, loadDeferredArt, loadWorldNow, loadCatArtNow, getArt, drawFaceArtCircle, WORLD_FILES, ART_V } from '../src/art';
import { sound } from '../src/audio';
import { CONFIG, applyLayout } from '../src/data/config';
import { CATS, CAT_BY_ID, RARITY_COLOR, setHero } from '../src/data/cats';
import { ENEMIES } from '../src/data/enemies';
import { render, setSpriteScale, prewarmEnemies, chipAt, drawEnemy } from '../src/render';
import { CHOICE_BUTTONS, HUD_BUTTONS, PAUSE_BUTTONS, buttonKey, hit, layoutButtons, type Button } from '../src/ui';
import { Side, Bot, SENDS, ALL_CAT_IDS, type Arrival, type Status } from './core';
import { joinRoom, makeCode, type Room, type Msg } from './net';

const canvas = document.getElementById('game') as HTMLCanvasElement;
const ctx = canvas.getContext('2d')!;
const lobby = document.getElementById('lobby') as HTMLDivElement;
const panel = document.getElementById('panel') as HTMLDivElement;
const banner = document.getElementById('banner') as HTMLDivElement;
const W = CONFIG.width;
const PANEL_H = 100;

// ── 상태 ──
type Mode = 'bot' | 'host' | 'guest';
let mode: Mode = 'bot';
let me: Side | null = null;
/** AI 연습: 상대도 진짜 전투를 돌린다 (화면에는 안 그림) */
let foe: Side | null = null;
let bot: Bot | null = null;
let room: Room | null = null;
let foeStatus: Status | null = null;
let foeLeader = '';
let lastPeer = 0;
let over: 'win' | 'lose' | null = null;
let leader = loadLeader();

function loadLeader(): string {
  try { const v = localStorage.getItem('mms.versus.leader'); if (v && CAT_BY_ID[v]) return v; } catch { /* 처음 */ }
  return 'cheese';
}

// ── 화면 크기 (본 게임과 같은 방식: 가로 540 기준) ──
let dpr = 1, scale = 1, offX = 0, offY = 0;
function resize(): void {
  const w = window.innerWidth;
  const h = window.innerHeight - (panel.hidden ? 0 : PANEL_H);
  applyLayout(w, h);
  layoutButtons(CONFIG.height);
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  canvas.style.width = `${w}px`;
  canvas.style.height = `${h}px`;
  scale = Math.min(w / CONFIG.width, h / CONFIG.height);
  setSpriteScale(dpr * scale);
  offX = (w - CONFIG.width * scale) / 2;
  offY = (h - CONFIG.height * scale) / 2;
}
window.addEventListener('resize', resize);
// 대결에선 배속 버튼을 쓰지 않는다 (서로 같은 빠르기)
const speedBtn = HUD_BUTTONS.find((b) => b.id.type === 'speed');
if (speedBtn) speedBtn.rect.x = -999;

// ── 입력 (본 게임과 같은 조작) ──
let pressed: string | null = null;
let aiming: number | null = null;
function toLogical(e: PointerEvent): { x: number; y: number } {
  const r = canvas.getBoundingClientRect();
  return { x: (e.clientX - r.left - offX) / scale, y: (e.clientY - r.top - offY) / scale };
}
for (const ev of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'] as const) document.addEventListener(ev, () => sound.unlock(), { capture: true });

function press(b: Button): void {
  const g = me!.g;
  switch (b.id.type) {
    case 'pause': g.paused = !g.paused; break;
    case 'rally': g.useRally(); break;
    case 'bell': g.useBell(); break;
    case 'card': g.pick(b.id.index); break;
    case 'reroll': g.reroll(); break;
    case 'resume': g.paused = false; break;
    case 'quit': leave(); break;
    case 'sound': { const on = !(sound.sfxOn || sound.musicOn); sound.setSfx(on); sound.setMusic(on); break; }
  }
}
canvas.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  if (!me || over) return;
  const g = me.g;
  if (g.pickAnim) return;
  const { x, y } = toLogical(e);
  const list = g.choice ? CHOICE_BUTTONS.filter((b) => b.id.type !== 'card' || b.id.index < g.choice!.length) : g.paused ? PAUSE_BUTTONS : HUD_BUTTONS;
  for (const b of list) {
    if (b.id.type === 'bell' && !g.bellReady) continue;
    if (hit(b.rect, x, y)) { pressed = buttonKey(b.id); press(b); return; }
  }
  if (g.choice || g.paused) return;
  if (g.tapCat(x, y)) return;
  const slot = chipAt(g, x, y);
  if (slot !== null) { g.useUlt(slot); return; }
  if (y > CONFIG.fieldTop - 40 && y < CONFIG.barricadeY + 10) { aiming = e.pointerId; g.setAim(x, y, true); }
});
canvas.addEventListener('pointermove', (e) => {
  if (!me || aiming !== e.pointerId || me.g.choice || me.g.paused) return;
  const p = toLogical(e);
  me.g.setAim(p.x, p.y, true);
});
const release = (e?: PointerEvent): void => { pressed = null; if (e && aiming === e.pointerId) { aiming = null; me?.g.releaseAim(); } };
canvas.addEventListener('pointerup', release);
canvas.addEventListener('pointercancel', release);
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

// ── 쥐 보내기 판 ──
const enemyImg = (k: string) => `art/world/${WORLD_FILES[`enemy-${k}`] ?? `enemies/${k}.webp`}?v=${ART_V}`;
function buildPanel(): void {
  panel.innerHTML = `<div class="res"><i></i><span></span></div><div class="row">${SENDS.map((s, i) =>
    `<button class="s${ENEMIES[s.k].boss ? ' boss' : ''}" data-i="${i}"><em>🍥${s.cost}</em><img src="${enemyImg(s.k)}" alt=""><b>${s.name}${s.n > 1 ? ` ×${s.n}` : ''}</b></button>`).join('')}</div>`;
  panel.querySelectorAll<HTMLButtonElement>('.s').forEach((b) => {
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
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
  bar.style.width = `${(me.res / 20) * 100}%`;
  lab.textContent = `츄르 ${Math.floor(me.res)} / 20 · 보낸 쥐 ${me.sent}`;
  panel.querySelectorAll<HTMLButtonElement>('.s').forEach((b) => {
    const i = Number(b.dataset.i);
    const s = SENDS[i];
    b.classList.toggle('off', !me!.canSend(i));
    const lock = (s.after ?? 0) > me!.t;
    const em = b.querySelector('em')!;
    em.textContent = lock ? `${Math.ceil((s.after! - me!.t))}초` : `🍥${s.cost}`;
  });
}

// ── 그리기 ──
function drawAllies(): void {
  if (!me) return;
  for (const a of [...me.allies].sort((p, q) => p.y - q.y)) {
    const d = ENEMIES[a.k];
    // 우리 편 표시: 파란 발판
    ctx.save();
    ctx.globalAlpha = 0.75;
    ctx.fillStyle = '#3a8dff';
    ctx.beginPath(); ctx.ellipse(a.x, a.y + d.size * 0.55, d.size * 1.25, d.size * 0.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    drawEnemy(ctx, a.view);
    const w = Math.max(24, d.size * 2);
    ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(a.x - w / 2, a.y - d.size * 1.5 - 6, w, 4);
    ctx.fillStyle = '#4aa3ff'; ctx.fillRect(a.x - w / 2, a.y - d.size * 1.5 - 6, w * Math.max(0, a.hp / a.max), 4);
  }
}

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

/** 맨 위: 상대 진영 (본 게임의 스테이지 이름 자리를 덮는다) */
function drawFoeBar(): void {
  const st = foeStatus;
  const x0 = 62, y0 = 6, w = W - 62 - 10, h = 50;
  const gr = ctx.createLinearGradient(0, 0, 0, 64);
  gr.addColorStop(0, 'rgba(60,15,25,0.97)'); gr.addColorStop(1, 'rgba(60,15,25,0.9)');
  ctx.fillStyle = gr; roundRect(x0, y0, w, h, 14); ctx.fill();
  if (foeLeader) face(foeLeader, x0 + 26, y0 + 25, 19);
  const pct = st ? Math.max(0, st.hp / st.max) : 1;
  const bx = x0 + 52, bw = w - 60;
  txt(`상대 바리케이드 ${st ? st.hp : '-'}`, bx, y0 + 13, 13, '#ffd0d0', 'left');
  if (st) txt(`Lv${st.lv}`, bx + bw, y0 + 13, 13, '#ffe08a', 'right');
  ctx.fillStyle = 'rgba(0,0,0,0.45)'; roundRect(bx, y0 + 23, bw, 10, 5); ctx.fill();
  ctx.fillStyle = pct > 0.5 ? '#ff8a5a' : pct > 0.25 ? '#ffb84a' : '#ff4a4a'; roundRect(bx, y0 + 23, bw * pct, 10, 5); ctx.fill();
  // 상대가 데려온 고양이
  (st?.cats ?? [foeLeader]).slice(0, 6).forEach((id, i) => { if (id) face(id, bx + 8 + i * 22, y0 + 43, 8); });
  // 위쪽 = 상대 진영 쪽이라는 표시
  ctx.save(); ctx.globalAlpha = 0.35 + 0.15 * Math.sin(performance.now() / 300);
  txt('▲ 상대 진영 ▲', W / 2, CONFIG.fieldTop - 18, 14, '#ffb0b0');
  ctx.restore();
}

function draw(t: number): void {
  if (!me) return;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#2b1d2e'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * offX, dpr * offY);
  ctx.save();
  ctx.beginPath(); ctx.rect(0, 0, CONFIG.width, CONFIG.height); ctx.clip();
  render(ctx, me.g, t, pressed, null);
  const g = me.g;
  if (!g.choice && !g.pickAnim && !g.paused) { drawAllies(); drawFoeBar(); }
  ctx.restore();
}

// ── 진행 ──
let last = 0, elapsed = 0, stT = 0;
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
    // 위 끝까지 간 우리 쥐 → 상대에게
    const out = me.out.splice(0);
    if (foe) for (const a of out) foe.arrive(a);
    else if (out.length) outBuf.push(...out);
    if (foe) { for (const a of foe.out.splice(0)) me.arrive(a); foeStatus = foe.status(); }
    if (room && outBuf.length) room.send('mob', outBuf.splice(0));
    if (room && (stT += dt) > 0.5) { stT = 0; room.send('st', me.status()); }
    if (room && now - lastPeer > 8000) showBanner('친구 연결이 끊긴 것 같아요…');
    for (const ev of me.g.events.splice(0)) { try { sound.play(ev); } catch { /* 소리 하나 실패해도 계속 */ } }
    // 승패
    if (me.g.phase === 'defeat') end('lose');
    else if (foeStatus?.over) end('win');
  }
  if ((panelT += dt) > 0.1) { panelT = 0; updatePanel(); }
  try { draw(elapsed); } catch (err) { console.error(err); }
}
requestAnimationFrame(frame);

function end(r: 'win' | 'lose'): void {
  if (over) return;
  over = r;
  if (r === 'lose' && room) { room.send('st', { ...me!.status(), over: true }); }
  // 본 게임 결과 화면 대신 대결 결과를 띄운다
  me!.g.phase = 'playing';
  me!.g.choice = null;
  sound.play(r === 'win' ? 'win' : 'lose');
  sound.music(null);
  const g = me!.g;
  const joined = g.squad.filter((m) => m.level > 0);
  const mvp = [...joined].sort((a, b) => b.dealt - a.dealt)[0];
  setTimeout(() => showLobby(`<h2>${r === 'win' ? '승리! 🎉' : '패배… 😿'}</h2>
    <p class="note">${Math.floor(me!.t / 60)}분 ${Math.floor(me!.t % 60)}초 · 레벨 ${g.level} · 잡은 쥐 ${g.kills} · 보낸 쥐 ${me!.sent}${mvp ? ` · MVP ${mvp.def.name}` : ''}</p>`), 1600);
}

function showBanner(s: string): void { banner.textContent = s; banner.hidden = false; }

function startBattle(foeLead: string): void {
  setHero(leader);
  me = new Side(leader);
  foeLeader = foeLead;
  foeStatus = null;
  over = null;
  loadCatArtNow(ALL_CAT_IDS);
  loadWorldNow(['bg-living']);
  lobby.hidden = true;
  banner.hidden = true;
  canvas.hidden = false;
  panel.hidden = false;
  buildPanel();
  resize();
  prewarmEnemies(ctx, Object.values(ENEMIES));
  me.g.banner = { text: '⚔️ 냥냥 대결! 상대 바리케이드를 먼저 부숴요', t: 2.8 };
  lastPeer = performance.now();
  sound.music('battle');
}

function leave(): void {
  room?.close();
  room = null;
  showLobby();
}

// ── 대기실 ──
const faceSrc = (id: string) => `art/cats/${id}-face.jpg?v=${ART_V}`;
function showLobby(head = ''): void {
  room?.close();
  room = null;
  me = null; foe = null; bot = null;
  canvas.hidden = true;
  panel.hidden = true;
  banner.hidden = true;
  lobby.hidden = false;
  const c = CAT_BY_ID[leader];
  lobby.innerHTML = `<div class="in">
    ${head}
    <h1>냥냥 대결 <small>시제품</small></h1>
    <div class="how">
      🐾 대장 고양이 <b>1마리</b>로 시작해요. 쥐를 잡을수록 레벨이 올라 <b>카드</b>로 새 고양이가 합류하고 스킬이 세져요.<br>
      🐭 아래 버튼으로 <b>쥐를 보내요</b>. 우리 쥐는 위로 올라가며 상대 쥐와 싸우고, 위 끝을 넘으면 상대 화면에 나타나요.<br>
      🏆 <b>상대 바리케이드</b>를 먼저 부수면 승리!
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
  } else if (m.ev === 'st') {
    foeStatus = m.data as Status;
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
