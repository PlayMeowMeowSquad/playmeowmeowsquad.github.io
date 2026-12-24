import './style.css';
import { artProgress, loadArt, loadCatArtNow, loadDeferredArt, loadWorldArt, loadWorldNow } from './art';
import { sound } from './audio';
import { CONFIG, applyLayout } from './data/config';
import { STAGES, endlessStage, getStage, type StageDef } from './data/stages';
import { Game, buildSquad, type SquadEntry } from './game';
import { Menu } from './menu';
import { bonuses } from './meta/items';
import { promiseTmrGift, starterBoxDue, tmrGiftCat, tmrGiftDue, tmrGiftPending } from './meta/gacha';
import { applyResult, isUnlocked } from './meta/rewards';
import { INVITE, UUID_RE } from './meta/invite';
import { stageWeather } from './data/tactics';
import { WEEKLY_SYNC, weeklyStage } from './data/challenge';
import { today } from './meta/gacha';
import { applySnap, clearSnap, loadSnap, snapBattle, type BattleSnap } from './resume';
import { loadSave, writeSave, type SaveData } from './meta/save';
import { chipAt, freeCanvasMemory, prewarmEnemies, render, resultNovice, setSpriteScale, type RewardView } from './render';
import { ENEMIES } from './data/enemies';
import { ART_V } from './art';
import { powerSave } from './perf';
import { ch2Cuts, story } from './story';
import { isKo } from './lang';
import { store } from './store';
import { initFullscreen } from './fullscreen';
import { cg, onPortal } from './portal';
import { adLeft, adUse, adsGameplay, adsLoading, maybeInterstitial, noteBattleEnd, showRewarded } from './ads';
import { cloud, cloudEnabled, cloudFlush, cloudInit, cloudPush, track, sendInvite, claimInvites } from './cloud';
import * as gacha from './meta/gacha';
import * as baseMeta from './meta/base';
import * as items from './meta/items';
import * as progression from './meta/progression';
import { playerLevel } from './meta/items';
import { ATTEND, attend, attendPreview, bump } from './meta/daily';
import { energyNow, spendEnergy } from './meta/energy';
import { defeatAdvice } from './meta/advice';
import * as rewards from './meta/rewards';
import * as saveMod from './meta/save';
import * as stagesMod from './data/stages';
import { CAT_BY_ID, HERO_ID, STARTER_IDS, setHero } from './data/cats';
import { openHeroPicker } from './heroPick';
import { CHOICE_BUTTONS, HUD_BUTTONS, PAUSE_BUTTONS, RESULT_BUTTONS, buttonKey, hit, layoutButtons, type Button } from './ui';

const canvas = document.getElementById('game') as HTMLCanvasElement;
const ctx = canvas.getContext('2d')!;

let save: SaveData = loadSave();
// 예전 안내 단계(4·5)는 새 안내와 번호가 달라 끈다
if (save.guide === 4 || save.guide === 5) save.guide = 0;
setHero(save.heroId ?? 'cheese', save.heroName);
let game: Game | null = null;
let reward: RewardView | null = null;

const menu = new Menu(save, requestBattle);
// 설정의 '진행 상황 초기화': 여기 저장·대장·하던 전투도 함께 비운다 (집·고양이가 예전 것으로 남던 문제)
menu.onReset = (fresh) => {
  save = fresh;
  setHero(save.heroId ?? 'cheese', save.heroName);
  clearSnap();
};

/** 지금 전투를 다시 만들 때 필요한 정보 (이어하기 저장용) */
let battleArg = '';
let battleBest = 0;
let snapT = 0;

/** 사냥본능을 1 쓰고 전투를 시작한다. 모자라면 로비로 나가 충전 창을 띄운다 */
/** 초반 1~3판(보통)에서는 아직 없는 인기 고양이를 '체험'으로 함께 데려간다 (캣휠·새끼 호랑이·욕조 소용돌이) */
const GUEST_IDS = ['cheesetabby', 'toyger', 'turkishvan'];
function withGuests(stage: StageDef, squad: SquadEntry[]): SquadEntry[] {
  if (stage.hard || stage.endless || stage.weekly || stage.no > 3) return squad;
  const have = new Set(squad.map((e) => e.def.id));
  const add = GUEST_IDS.filter((id) => !have.has(id) && CAT_BY_ID[id]).map((id) => ({ def: CAT_BY_ID[id], owned: { level: 1, stars: 1, shards: 0 }, guest: true }));
  return [...squad, ...add];
}

function requestBattle(stageId: string): void {
  if (spendEnergy(save)) { writeSave(save); startBattle(stageId); return; }
  track('energy_empty', { stage: stageId, lv: playerLevel(save.exp).level, n: energyNow(save).n });
  if (game) endBattle();
  menu.openEnergy(stageId);
}

function startBattle(stageId: string, resume?: BattleSnap): void {
  const best = resume ? resume.best : Math.max(0, ...Object.keys(save.stages).filter((k) => !k.endsWith('h')).map((k) => Number(k.slice(1)) || 0));
  // 'inf' / 'infh' (지옥) 뒤에 ':시작웨이브'
  const [sid, startW] = stageId.split(':');
  const wk = sid === 'weekly' ? weeklyStage() : null;
  const stage = wk ?? (sid === 'inf' || sid === 'infh' ? endlessStage(best, sid === 'infh') : getStage(sid));
  if (!stage) return;
  // 2장에 처음 들어가면 짧은 컷씬
  if (stage.no >= 11 && !save.ch2Seen && !stage.weekly) {
    canvas.hidden = true;
    game = null;
    story.play(() => { save.ch2Seen = true; writeSave(save); startBattle(stageId); }, ch2Cuts());
    return;
  }
  applyLayout(window.innerWidth, window.innerHeight);
  layoutButtons(CONFIG.height);
  if (!stage.endless && !stage.weekly) save.selectedStage = stage.id.replace(/h$/, '');
  if (wk) {
    // 주간 도전: 모두 같은 세기 (레벨·진화 고정, 장비·우리집·친밀도 없음) → 실력과 조합으로만 겨룬다
    const synced = Object.fromEntries(Object.keys(save.cats).map((id) => [id, { level: WEEKLY_SYNC.level, stars: WEEKLY_SYNC.stars, shards: 0 }]));
    game = new Game(stage, buildSquad(synced), undefined, save.seen, undefined);
    game.challenge = wk.chLv;
  } else {
    game = new Game(stage, withGuests(stage, buildSquad(save.cats)), bonuses(save), save.seen, save.base);
    game.tmrCat = save.tmrGiftDone ? null : tmrGiftCat(save)?.id ?? null;
    // 도전 단계: 한 번 깬 판에서만, 그 판 최고 기록 +1까지
    if (!stage.endless && (save.stages[stage.id] ?? 0) > 0) game.challenge = Math.min(save.challenge ?? 0, (save.chBest?.[stage.id] ?? 0) + 1);
    // 별 3개 받은 판을 다시 하면 냥냥 경보가 5단계까지 오른다 (강한 팀일수록 더 바쁘고 보상도 크게)
    if ((save.stages[stage.id] ?? 0) >= 3) game.heatCap = 5;
  }
  // 스킬 카드에 쓰는 큰 그림: 미뤄 두지 말고 이번 판 고양이 것부터 지금 받는다
  loadCatArtNow(game.squad.map((m) => m.def.id));
  loadWorldNow([`bg-${stage.area}`]);
  game.tutorial = !save.tutorialDone;
  // 처음부터 기본 2배 (바꾼 값은 기억)
  game.speed = savedSpeed();
  game.aimHint = !!save.tutorialDone && !save.aimLearned;
  game.decor = save.decor;
  if (stage.endless && Number(startW) > 1 && !resume) game.startAtWave(Number(startW));
  game.setTactics(save.formation ?? 'wide', stageWeather(stage, today()));
  game.setTraits(save.traits);
  battleArg = stageId;
  battleBest = best;
  snapT = 0;
  if (resume) {
    if (applySnap(game, resume)) { game.speed = savedSpeed(); game.paused = true; } // 바로 맞지 않게 일시정지 상태로 시작
    else { clearSnap(); menu.toastMsg('이어 할 수 없는 전투라 처음부터 시작해요'); }
  } else clearSnap();
  track('stage_start', { stage: stage.id, lv: playerLevel(save.exp).level });
  adsGameplay(true);
  reward = null;
  adPending = false;
  reviveAsked = false;
  clearAdUi();
  menu.hide();
  canvas.hidden = false;
  resize();
  graceT = 4;
  avgDt = 1 / 60;
  slowT = 0;
  // 이번 판에 나올 적 그림을 미리 구워 둔다
  const kinds = new Set<string>([...Object.keys(stage.early), ...Object.keys(stage.late), ...stage.bursts.map((b) => b.kind)]);
  if (stage.boss) { kinds.add(stage.boss.kind); if (stage.boss.with) kinds.add(stage.boss.with); }
  for (const k of [...kinds]) { const ed = ENEMIES[k as keyof typeof ENEMIES]; if (ed?.summon) kinds.add(ed.summon.kind); if (ed?.split) kinds.add(ed.split.kind); }
  freeCanvasMemory(); // 지난 판에 구워 둔 그림을 버린다: 여러 판을 이어 해도 아이폰 캔버스 메모리가 쌓이지 않게
  prewarmEnemies(ctx, [...kinds].map((k) => ENEMIES[k as keyof typeof ENEMIES]).filter(Boolean));
  sound.music('battle');
}

/** 승리 → 다음 스테이지, 패배 → 같은 스테이지 다시 */
/** 첫 승리 뒤 한 번은 로비로 돌아가 이메일 저장을 권한다 */
function wantsCloudAsk(g: Game): boolean {
  const lv = reward && (reward as { levelUp?: [number, number] | null }).levelUp;
  return !lv && !!g.result?.victory && cloudEnabled() && cloud.status === 'on' && !cloud.email && !save.cloudAsked;
}

/** 결과 화면에서 나갈 때: 조건이 맞으면 판 사이 전면 광고를 먼저 보여 준다 */
let leaving = false;
async function leaveResult(g: Game, toLobby: boolean): Promise<void> {
  if (leaving) return;
  leaving = true;
  try {
    clearAdUi();
    // 포털 규칙: 메뉴로 나가는 버튼에는 광고를 걸지 않는다 (다음 판·다시 하기 때만)
    const shown = onPortal && toLobby ? false : await maybeInterstitial(save, toLobby ? 'result_lobby' : 'result_next', !!g.result?.victory);
    if (shown) track('ad', { kind: 'interstitial', ok: true, stage: g.stage.id });
    if (game !== g) return;
    if (toLobby) { const grow = !g.result?.victory && !starterBoxDue(save); endBattle(); if (grow) menu.openGrow(); }
    else afterResult(g);
  } finally { leaving = false; }
}

function afterResult(g: Game): void {
  clearAdUi();
  // 첫 승리 뒤엔 로비로: 이메일 저장 권유 + 입양 안내
  // 2단계를 깬 뒤 아직 뽑아 본 적이 없으면 로비에서 선물 상자를 연다 (새 친구들과 바로 다음 판으로)
  if (wantsCloudAsk(g) || (g.result?.victory && (save.guide === undefined || starterBoxDue(save)))) { endBattle(); return; }
  const lv = reward && (reward as { levelUp?: [number, number] | null }).levelUp;
  const target = (g.result?.victory && g.nextId ? getStage(g.nextId) : null) ?? g.stage;
  pressed = null;
  requestBattle(target.id);
  if (lv) setTimeout(() => sound.play('levelup'), 200);
}

// ───────────── 보상형 광고: 패배 시 부활, 승리 시 보상 2배 ─────────────
let adPending = false;
let reviveAsked = false;

function clearAdUi(): void {
  document.querySelectorAll('.adoffer').forEach((n) => n.remove());
}

/** 바리케이드가 무너졌을 때: 광고 보고 부활할지 묻는다 (한 판에 한 번) */
function offerRevive(g: Game): void {
  adPending = true;
  const el = document.createElement('div');
  el.className = 'adoffer revive';
  el.innerHTML = `<div class="ao-card">
      <h2>💥 바리케이드가 무너졌어요!</h2>
      <p>광고를 끝까지 보면 <b>바리케이드 60% 회복</b>,<br>가까이 온 적은 멀리 날려 보내요.</p>
      <div class="row center gap">
        <button class="btn off" data-ao="no">포기하기</button>
        <button class="btn gold" data-ao="yes">📺 광고 보고 부활</button>
      </div></div>`;
  document.body.appendChild(el);
  el.addEventListener('click', async (e) => {
    const a = (e.target as HTMLElement).closest<HTMLElement>('[data-ao]')?.dataset.ao;
    if (!a) return;
    sound.play('click');
    el.remove();
    const ok = a === 'yes' && (await showRewarded('revive'));
    track('ad', { kind: 'revive', asked: a === 'yes', ok, stage: g.stage.id });
    if (ok) bump(save, 'ad');
    if (ok && game === g) {
      adUse(save, 'revive');
      g.revive();
    }
    adPending = false;
  });
}

/** 승리 결과 화면: 광고 보고 보상 2배 (하루 몇 번) */
function offerDouble(g: Game, r: { coins: number; tuna: number; yarn: number }): void {
  if (!(r.coins || r.tuna || r.yarn) || adLeft(save, 'double') <= 0) return;
  const el = document.createElement('button');
  el.className = 'adoffer double btn gold';
  el.innerHTML = `📺 광고 보고 보상 2배 <small>오늘 ${adLeft(save, 'double')}회 남음</small>`;
  // 결과 화면 버튼 바로 위에 놓는다
  const y = offY + (RESULT_BUTTONS[0].rect.y - 74) * scale;
  Object.assign(el.style, { top: `${y}px`, transform: `translateX(-50%) scale(${Math.min(1.2, scale)})` });
  document.body.appendChild(el);
  el.addEventListener('click', async () => {
    sound.play('click');
    el.disabled = true;
    const ok = await showRewarded('double');
    track('ad', { kind: 'double', ok, stage: g.stage.id });
    el.remove();
    if (!ok || game !== g) return;
    adUse(save, 'double');
    bump(save, 'ad');
    save.coins += r.coins;
    save.tuna += r.tuna;
    save.yarn += r.yarn;
    r.coins *= 2; r.tuna *= 2; r.yarn *= 2;
    writeSave(save);
    sound.play('levelup');
  });
}

function endBattle(): void {
  clearAdUi();
  adsGameplay(false);
  clearSnap();
  const lv = reward && (reward as { levelUp?: [number, number] | null }).levelUp;
  const lt = reward ? (reward as { levelTuna?: number }).levelTuna ?? 0 : 0;
  const bu = (reward as { bondUps?: [string, number][]; bondTuna?: number } | null);
  game = null;
  canvas.hidden = true;
  menu.show(save);
  sound.music('lobby');
  // 로비로 돌아오는 터치가 모달 바깥 클릭으로 이어져 바로 닫히지 않게 조금 뒤에 띄운다
  const cleared = Object.keys(save.stages).filter((k) => !k.endsWith('h')).length;
  // 선물 상자가 있으면 그것만 띄운다 (안내·레벨 업 창과 겹치지 않게)
  const gift = starterBoxDue(save);
  if (gift) { menu.openStarterBox(); if (lv) setTimeout(() => menu.toastMsg(`🎉 집사 레벨 ${lv[1]}! 참치 +${lt}`), 1800); return; }
  if (cleared > 0) menu.startGuide();
  if (bu?.bondUps?.length) setTimeout(() => menu.toastMsg(`💞 ${bu.bondUps!.map(([n, l]) => `${n} 친밀도 Lv.${l}`).join(', ')}! 참치 +${bu.bondTuna}`), 1800);
  // 팝업은 한 번에 하나만: 안내 중이면 레벨 업은 짧은 알림으로
  const guiding = !!save.guide;
  if (lv) { if (guiding) setTimeout(() => menu.toastMsg(`🎉 집사 레벨 ${lv[1]}! 참치 +${lt}`), 900); else setTimeout(() => menu.celebrateLevel(lv[1], lt), 400); }
  else if (cleared >= 2 && !guiding) setTimeout(() => menu.askCloudAfterWin(), 400);
}

// ───────────── 화면 스케일 (세로 540x960을 화면에 맞춤) ─────────────
let scale = 1;
let offX = 0;
let offY = 0;
let dpr = 1;
/**
 * 화면 선명도 상한: 처음엔 최대 2배(휴대폰 1.5배), 프레임이 버벅이면 스스로 낮춘다 (1배까지, 그래도 버벅이면 초당 30번).
 * 폰 화면은 픽셀이 아주 많아서(아이폰 3배) 그대로 그리면 GPU가 힘들어한다.
 */
// 휴대폰(손가락 터치)은 1.5배에서 시작: 픽셀이 2배일 때보다 약 44% 적어 후반 난전에서도 덜 버벅인다
let dprCap = matchMedia('(pointer: coarse)').matches ? 1.5 : 2;
/** 선명도를 최저(1배)까지 낮춰도 버벅이면 이번 실행 동안 초당 30번만 그린다 (절전 모드와 같은 효과) */
let autoLow = false;
let avgDt = 1 / 60;
let slowT = 0;
let fastT = 0;
/** 전투 시작 직후(그림 준비 등)는 원래 잠깐 느리니 판단하지 않는다 */
let graceT = 4;
function adaptQuality(dt: number): void {
  if (dt > 0.25) return; // 탭 전환 등으로 생긴 큰 간격은 무시
  if (graceT > 0) { graceT -= dt; return; }
  avgDt += (dt - avgDt) * 0.05; // 순간 튐이 아니라 평균으로 판단
  const fps = targetFps() || 60;
  if (avgDt > 1.45 / fps) { slowT += dt; fastT = 0; } else { fastT += dt; slowT = Math.max(0, slowT - dt); }
  if (slowT > 3 && dprCap > 1) {
    dprCap -= 0.25;
    slowT = 0;
    graceT = 2;
    resize();
  } else if (slowT > 3 && !autoLow) {
    autoLow = true;
    slowT = 0;
    graceT = 2;
  } else if (fastT > 15 && dprCap < 2 && !autoLow) {
    dprCap = Math.min(2, dprCap + 0.25);
    fastT = 0;
    graceT = 2;
    resize();
  }
}

function resize(): void {
  dpr = Math.min(window.devicePixelRatio || 1, dprCap, powerSave() ? 1.5 : 9);
  const w = window.innerWidth;
  const h = window.innerHeight;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  scale = Math.min(w / CONFIG.width, h / CONFIG.height);
  setSpriteScale(dpr * scale);
  offX = (w - CONFIG.width * scale) / 2;
  offY = (h - CONFIG.height * scale) / 2;
}
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', () => setTimeout(resize, 100));
resize();

function toLogical(e: PointerEvent): { x: number; y: number } {
  const rect = canvas.getBoundingClientRect();
  return { x: (e.clientX - rect.left - offX) / scale, y: (e.clientY - rect.top - offY) / scale };
}

// ───────────── 입력 ─────────────
let pressed: string | null = null;

/** 배속: 기본 1배 (예전 2배속 빠르기), 바꾼 값은 기억한다. 예전 저장값(1~3배)과 섞이지 않게 키를 새로 쓴다 */
function savedSpeed(): number {
  try { const v = Number(store.getItem('catwar.speed2')); return v === 1 || v === 1.5 || v === 2 ? v : 1; } catch { return 1; }
}
/** 1배 → 1.5배 → 2배 → 1배 */
function cycleSpeed(g: Game): void {
  g.speed = g.speed >= 2 ? 1 : g.speed >= 1.5 ? 2 : 1.5;
  try { store.setItem('catwar.speed2', String(g.speed)); } catch { /* noop */ }
}

function press(g: Game, b: Button): void {
  switch (b.id.type) {
    case 'pause': g.paused = !g.paused; break;
    case 'speed': cycleSpeed(g); break;
    case 'rally': g.useRally(); break;
    case 'bell': if (g.useBell()) track('bell', { stage: g.stage.id, t: Math.round(g.time) }); break;
    case 'card': g.pick(b.id.index); break;
    case 'reroll': g.reroll(); break;
    case 'resume': g.paused = false; break;
    case 'quit': endBattle(); break;
    case 'sound': { const on = !(sound.sfxOn || sound.musicOn); sound.setSfx(on); sound.setMusic(on); break; }
  }
}

canvas.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  const g = game;
  if (!g) return;
  if (g.phase !== 'playing') {
    if (!reward) return;
    const p = toLogical(e);
    for (const b of RESULT_BUTTONS) {
      if (!hit(b.rect, p.x, p.y)) continue;
      pressed = buttonKey(b.id);
      if (b.id.type === 'stats') { if (!resultNovice(g)) g.showStats = !g.showStats; return; }
      void leaveResult(g, b.id.type === 'lobby');
      return;
    }
    return;
  }
  if (g.pickAnim) return;
  const { x, y } = toLogical(e);
  let list: Button[];
  if (g.choice) list = CHOICE_BUTTONS.filter((b) => b.id.type !== 'card' || b.id.index < g.choice!.length);
  else if (g.paused) list = PAUSE_BUTTONS;
  else list = HUD_BUTTONS;
  for (const b of list) {
    if (b.id.type === 'bell' && !g.bellReady) continue;
    if (hit(b.rect, x, y)) {
      pressed = buttonKey(b.id);
      press(g, b);
      return;
    }
  }
  // 왼쪽 고양이 얼굴 = 필살기
  if (!g.choice && !g.paused) {
    if (g.tapCat(x, y)) return; // 딴짓하는 고양이 깨우기
    const slot = chipAt(g, x, y);
    if (slot !== null) { g.useUlt(slot); return; }
    // 그 밖의 전장 = 대장 조준 (누르고 끌면 따라온다)
    if (y > CONFIG.fieldTop - 40 && y < CONFIG.barricadeY + 10) {
      aiming = e.pointerId;
      g.setAim(x, y, true);
    }
  }
});
let aiming: number | null = null;
canvas.addEventListener('pointermove', (e) => {
  if (aiming !== e.pointerId || !game || game.phase !== 'playing' || game.choice || game.paused) return;
  const p = toLogical(e);
  game.setAim(p.x, p.y, true);
});
const release = (e?: PointerEvent): void => {
  pressed = null;
  if (e && aiming === e.pointerId) { aiming = null; game?.releaseAim(); }
};
canvas.addEventListener('pointerup', release);
canvas.addEventListener('pointercancel', release);
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

window.addEventListener('keydown', (e) => {
  const g = game;
  if (!g) return;
  if (g.phase !== 'playing') {
    if (!reward) return;
    if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowRight') afterResult(g);
    else if (e.key === 'Escape') endBattle();
    return;
  }
  if (g.pickAnim) return;
  if (g.choice) {
    const n = Number(e.key);
    if (n >= 1 && n <= g.choice.length) g.pick(n - 1);
    else if (e.key === 'r' || e.key === 'R') g.reroll();
    return;
  }
  const n = Number(e.key);
  if (n >= 1 && n <= 6) { const act = g.squad.filter((m) => m.level > 0)[n - 1]; if (act) g.useUlt(act.slot); return; }
  if (e.key === 'q' || e.key === 'Q' || e.key === ' ') g.useRally();
  else if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') g.paused = !g.paused;
  else if (e.key === 'f' || e.key === 'F') cycleSpeed(g);
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden && game && game.phase === 'playing') game.paused = true;
});

// ───────────── 루프 ─────────────
let last = performance.now();
let elapsed = 0;
/**
 * 배터리·발열: 120Hz 화면에서도 초당 최대 60번만 그린다.
 * 절전 모드면 30번, 일시정지·카드 선택·결과 화면처럼 거의 안 움직일 땐 20번.
 */
let lastDraw = 0;
function targetFps(): number {
  const g = game;
  if (!g) return 0; // 로비는 메뉴가 따로 그린다
  if (g.paused || g.phase !== 'playing') return 20;
  if (g.choice) return 30;
  return powerSave() || autoLow ? 30 : 60;
}

function frame(now: number): void {
  // 어떤 오류가 나도 다음 프레임은 꼭 예약한다 (오류 한 번에 게임 전체가 멈추지 않게)
  requestAnimationFrame(frame);
  const fps = targetFps();
  if (!fps) { last = now; return; }
  if (now - lastDraw < 1000 / fps - 2) return;
  lastDraw = now;
  try {
    frameBody(now);
  } catch (err) {
    reportError(err);
  }
}

/** 최근 오류 기록 (설정 화면에서 복사해 보낼 수 있게) */
function reportError(err: unknown): void {
  const e = err as Error;
  const line = `${new Date().toISOString()} ${e?.message ?? String(err)} | ${(e?.stack ?? '').split('\n').slice(0, 3).join(' / ')}`;
  console.error(err);
  try {
    const list: string[] = JSON.parse(localStorage.getItem('catwar.errors') ?? '[]');
    if (list[list.length - 1]?.slice(25) === line.slice(25)) return;
    list.push(line);
    localStorage.setItem('catwar.errors', JSON.stringify(list.slice(-20)));
  } catch { /* noop */ }
}
window.addEventListener('error', (ev) => reportError(ev.error ?? ev.message));
window.addEventListener('unhandledrejection', (ev) => reportError(ev.reason));

function frameBody(now: number): void {
  const dt = (now - last) / 1000;
  last = now;
  elapsed += Math.min(dt, 0.1);
  const g = game;
  if (g) {
    if (g.phase === 'playing' && !g.paused) adaptQuality(dt);
    g.update(dt);
    // 몇 초마다 전투 상황을 적어 둔다 (앱을 꺼도 이어 할 수 있게)
    if (g.phase === 'playing' && (snapT += dt) > 3) { snapT = 0; snapBattle(g, battleArg, battleBest); }
    // 효과음 하나가 오류를 내도 목록은 꼭 비운다: 안 비우면 매 프레임 같은 오류가 나서 그림이 그 자리에 멈춘다
    for (const ev of g.events.splice(0)) { try { sound.play(ev); } catch (err) { reportError(err); } }
    adsGameplay(g.phase === 'playing' && !g.paused && !g.choice);
    g.ensureResult();
    if (g.phase === 'defeat' && !reward && !adPending && !reviveAsked && !g.tutorial) { reviveAsked = true; offerRevive(g); }
    if (g.phase !== 'playing' && !reward && !adPending) {
      clearSnap();
      adsGameplay(false);
      noteBattleEnd();
      try {
        reward = applyResult(save, g.stage, g.result!);
      } catch (err) {
        // 보상 계산이 실패해도 결과 화면으로는 넘어가야 한다 (안 그러면 매 프레임 다시 시도하다 클리어 순간에 멈춘다)
        reportError(err);
        reward = { coins: 0, tuna: 0, yarn: 0, exp: 0, heroShards: 0, firstClear: false, newStars: 0, items: [], discovered: 0, levelUp: null, levelTuna: 0 } as unknown as RewardView;
      }
      try {
        // 판이 끝나면 오늘 출석은 자동으로 받고 (홈 보상 탭까지 안 가도 되게), 띠에는 항상 내일 보상을 보여 준다
        const rv = reward as RewardView;
        const ai = attend(save);
        if (ai !== null) { rv.attendGot = ATTEND[ai].label; track('attend', { day: ai + 1, auto: 1 }); }
        // 처음 판을 끝낸 날: '내일 또 오면 범이가 식구가 돼요' 약속
        promiseTmrGift(save);
        if (tmrGiftPending(save)) rv.tmr = tmrGiftCat(save)?.id ?? 'tuna';
        rv.attend = attendPreview(save);
        writeSave(save);
      } catch (err) { reportError(err); }
      try { afterBattle(g); } catch (err) { reportError(err); }
    }
    try { drawFrame(g); lastFrameOk = performance.now(); } catch (err) { reportError(err); }
  }
}

// ───── 마지막 안전장치: 전투가 끝났는데 화면이 몇 초째 새로 그려지지 않으면 ─────
// (그리기 오류든 루프가 멈췄든) 캔버스와 상관없는 HTML 버튼을 따로 띄워서 빠져나갈 수 있게 한다.
let lastFrameOk = 0;
let rescueEl: HTMLElement | null = null;
setInterval(() => {
  const g = game;
  if (!g || g.phase === 'playing' || document.visibilityState !== 'visible') return;
  if (rescueEl?.isConnected || performance.now() - lastFrameOk < 3000) return;
  let last = '';
  try { const list: string[] = JSON.parse(localStorage.getItem('catwar.errors') ?? '[]'); last = list[list.length - 1] ?? ''; } catch { /* noop */ }
  track('result_rescue', { stage: g.stage.id, err: last.slice(25, 120) });
  const el = document.createElement('div');
  el.className = 'adoffer revive';
  el.innerHTML = `<div class="ao-card">
      <h2>${g.result?.victory ? '승리! 🎉' : '전투 끝!'}</h2>
      <p>결과 화면을 그리지 못했어요. 보상은 저장됐어요.</p>
      <div class="row center gap">
        <button class="btn off" data-rs="lobby">🏠 홈으로</button>
        <button class="btn gold" data-rs="next">🔁 다시 하기</button>
      </div>
      <p style="font-size:11px;opacity:.6;word-break:break-all">${last.slice(25, 160).replace(/[<>&]/g, '')}</p></div>`;
  el.addEventListener('click', (e) => {
    const a = (e.target as HTMLElement).closest<HTMLElement>('[data-rs]')?.dataset.rs;
    if (!a) return;
    el.remove();
    if (game !== g) return;
    if (a === 'lobby') endBattle(); else afterResult(g);
  });
  document.body.appendChild(el);
  rescueEl = el;
}, 1000);

/** 전투가 끝난 직후 한 번: 통계·초대·다음 판 준비·저장 (중간에 오류가 나도 저장은 한다) */
function afterBattle(g: Game): void {
  try {
    // 초대받은 친구: 3스테이지를 깨면 초대한 친구에게 알리고 참치 선물
    if (g.result!.victory && !g.stage.endless && g.stage.no >= INVITE.inviteeStage && save.invitedBy && !save.inviteSent) {
      const from = save.invitedBy;
      void sendInvite(from).then((ok) => {
        if (!ok || save.inviteSent) return;
        save.inviteSent = true;
        save.tuna += INVITE.inviteeTuna;
        writeSave(save);
        menu.toastMsg(`💌 친구 초대 보상! 참치 +${INVITE.inviteeTuna}`);
      });
    }
    if (g.aimUsed) save.aimLearned = true;
    // 졌을 때 다음에 해 볼 것 (결과 화면에 표시)
    if (!g.result!.victory && !g.stage.endless) (reward as { tips?: string[] }).tips = defeatAdvice(save, { ultUses: g.ultUses, rallyUses: g.rallyUses, aimUsed: g.aimUsed, progress: g.result!.progress });
    bump(save, 'battle');
    if (g.result!.victory) bump(save, 'win');
    bump(save, 'kill', g.result!.kills);
    bump(save, 'ult', g.ultUses);
    track('stage_end', { stage: g.stage.id, win: g.result!.victory, stars: g.result!.stars, prog: Math.round(g.result!.progress * 100) / 100, time: Math.round(g.time), lv: g.level, revived: g.revived, minHp: Math.round(g.minHpRatio * 100) / 100 });
    if (g.result!.victory) offerDouble(g, reward as unknown as { coins: number; tuna: number; yarn: number });
    if (g.tutorial && g.tutStep >= 1) save.tutorialDone = true;
    // 승리하면 로비에서도 다음 스테이지가 선택되어 있게
    if (g.result!.victory) {
      const next = STAGES.find((s) => s.no === g.stage.no + 1);
      if (next) {
        save.selectedStage = next.id;
        // 같은 모드(보통/어려움)의 다음 판이 열려 있으면 결과 화면에서 바로 이어 하기
        const cand = getStage(next.id + (g.stage.hard ? 'h' : ''));
        g.nextId = cand && isUnlocked(save, cand) ? cand.id : null;
      }
    }
  } finally {
    writeSave(save);
  }
}

/** 전투 화면 그리기 */
function drawFrame(g: Game): void {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (offX > 24) ctx.clearRect(0, 0, canvas.width, canvas.height); // 넓은 화면(PC): 양옆은 투명 → 뒤 배경 그림이 보인다
  else { ctx.fillStyle = '#2b1d2e'; ctx.fillRect(0, 0, canvas.width, canvas.height); }
  ctx.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * offX, dpr * offY);
  ctx.save();
  try {
    ctx.beginPath();
    ctx.rect(0, 0, CONFIG.width, CONFIG.height);
    ctx.clip();
    render(ctx, g, elapsed, pressed, reward);
  } finally {
    ctx.restore();
  }
}
requestAnimationFrame(frame);

canvas.hidden = true;
menu.show(save);

// ───────────── 로딩 화면 → 터치해서 시작 ─────────────
const loading = document.createElement('div');
loading.id = 'loading';
loading.innerHTML = `
  <div class="ld-art"></div>
  <div class="ld-logo"><b>냥냥 방위대</b><small>${isKo() ? 'MEOW MEOW SQUAD' : 'Cats vs the Squeak Gang'}</small></div>
  <div class="ld-bottom">
    <div class="ld-bar"><i></i></div>
    <p class="ld-msg">고양이들이 출동 준비 중…</p>
  </div>
  <p class="ld-links">${onPortal ? '' : '<a href="#" data-load="1">📥 다른 기기 저장 불러오기</a> · '}${isKo() && !onPortal ? '<a href="about.html">게임 소개</a> · ' : ''}<a href="privacy.html${isKo() ? '' : '#en'}">개인정보처리방침</a></p>`;
document.body.appendChild(loading);
const titleImg = new Image();
titleImg.onload = () => { (loading.querySelector('.ld-art') as HTMLElement).style.backgroundImage = `url(${titleImg.src})`; loading.classList.add('has-art'); };
titleImg.src = `art/world/story/key-v.jpg?v=${ART_V}`;
const bar = loading.querySelector('.ld-bar i') as HTMLElement;
let loaded = false;
const tickLoad = (): void => {
  const k = artProgress.total ? artProgress.done / artProgress.total : 0;
  bar.style.width = `${Math.round((loaded ? 1 : Math.min(0.97, k)) * 100)}%`;
  if (!loaded) requestAnimationFrame(tickLoad);
};
requestAnimationFrame(tickLoad);
initFullscreen();

let wantLoad = false;
function enterGame(): void {
  if (loading.classList.contains('out')) return;
  // 미뤄 둔 큰 그림은 게임에 들어간 뒤 조금 있다가 받는다 (첫 전투 시작을 방해하지 않게)
  setTimeout(loadDeferredArt, 1500);
  loading.classList.add('out');
  setTimeout(() => loading.remove(), 500);
  sound.music('lobby');
  // 처음 켜면: 대장 고양이 고르기 → 스토리 컷씬 → (아직 아무 판도 안 깼으면) 바로 1스테이지
  const playIntro = (): void => {
    story.play(() => {
      save.introSeen = true;
      writeSave(save);
      if (!Object.keys(save.stages).length) startBattle('s1');
    });
  };
  if (wantLoad) {
    // 로딩 화면의 '다른 기기 저장 불러오기'
    menu.show(save);
    menu.openCloud('login');
  } else if (!save.introSeen && !save.heroId && !Object.keys(save.stages).length) {
    // 처음 온 사람: 설명 없이 바로 첫 집 지키기 (대장 꾸미기·스토리는 첫 승리 뒤에 원할 때)
    save.introSeen = true;
    writeSave(save);
    startBattle('s1');
  } else if (!save.introSeen) playIntro();
  else {
    const snap = loadSnap();
    if (snap) offerResume(snap);
    else if (tmrGiftDue(save)) setTimeout(() => menu.openTmrGift(), 400);
    else setTimeout(() => menu.maybeDaily(), 500);
  }
}

/** 앱을 껐다 켰을 때 하던 전투가 있으면 이어 할지 묻는다 */
function offerResume(snap: BattleSnap): void {
  const el = document.createElement('div');
  el.id = 'welcome';
  el.innerHTML = `
    <div class="wl-card">
      <h2>⚔️ 하던 전투가 있어요!</h2>
      <p><b>${snap.label.replace(/[<>&]/g, '')}</b><br>멈춘 자리부터 이어서 싸울까요?</p>
      <button class="btn gold" data-w="go">▶ 이어하기</button>
      <button class="btn" data-w="drop">그만두기 (진행 버림)</button>
    </div>`;
  document.body.appendChild(el);
  el.addEventListener('click', (e) => {
    const w = (e.target as HTMLElement).closest<HTMLElement>('[data-w]')?.dataset.w;
    if (!w) return;
    sound.play('click');
    el.remove();
    if (w === 'go') startBattle(snap.stageArg, snap);
    else { clearSnap(); setTimeout(() => menu.maybeDaily(), 300); }
  });
}

/** 맨 처음: 새로 시작할지, 다른 기기에서 하던 저장을 불러올지 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function openWelcome(onNew: () => void): void {
  const el = document.createElement('div');
  el.id = 'welcome';
  el.innerHTML = `
    <div class="wl-card">
      <h2>냥냥 방위대에 온 걸 환영해요!</h2>
      <p>진행은 자동으로 저장돼요.<br><b>첫 판을 깬 뒤</b> 이메일을 연결하면<br>폰을 바꿔도 이어 할 수 있어요.</p>
      <button class="btn gold" data-w="new">🐾 처음부터 시작할래요</button>
      <button class="btn" data-w="load">📥 다른 기기에서 하던 저장이 있어요</button>
      <small class="muted">비밀번호 없이 이메일로 받은 숫자 코드만 있으면 돼요.</small>
    </div>`;
  document.body.appendChild(el);
  el.addEventListener('click', (e) => {
    const w = (e.target as HTMLElement).closest<HTMLElement>('[data-w]')?.dataset.w;
    if (!w) return;
    sound.play('click');
    el.remove();
    if (w === 'new') onNew();
    else {
      // 불러오기 창을 닫으면(취소) 다시 이 화면으로
      menu.show(save);
      menu.openCloud('login');
      const back = (): void => { if (!document.querySelector('#modal:not([hidden])')) { obs.disconnect(); if (!save.heroId) openWelcome(onNew); } };
      const obs = new MutationObserver(back);
      obs.observe(document.getElementById('modal')!, { attributes: true, attributeFilter: ['hidden'] });
    }
  });
}

export function pickHero(): void {
  const playIntro = (): void => {
    story.play(() => {
      save.introSeen = true;
      writeSave(save);
      if (!Object.keys(save.stages).length) startBattle('s1');
    });
  };
  {
    openHeroPicker({
      onPick: (id, name) => {
        saveMod.chooseHero(save, id, name);
        setHero(id, name);
        writeSave(save);
        menu.show(save);
        playIntro();
      },
    });
  }
}
// 브라우저 정책: 첫 터치/키 입력 때 소리를 켠다
// 브라우저마다 '사용자 동작'으로 인정하는 이벤트가 달라서 여러 개에 건다 (구형 iOS는 touchend/click만 인정)
for (const ev of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'] as const) document.addEventListener(ev, () => sound.unlock(), { capture: true });
document.addEventListener('visibilitychange', () => { if (document.hidden) sound.sleep(); else sound.wake(); });
window.addEventListener('pageshow', () => sound.wake());
window.addEventListener('focus', () => sound.wake());
// 클라우드 저장: 저장할 때마다 서버로 (설정이 비어 있으면 아무것도 안 함)
saveMod.setOnWrite((d) => cloudPush(d));
window.addEventListener('pagehide', () => { cloudFlush(); if (game) snapBattle(game, battleArg, battleBest); });
document.addEventListener('visibilitychange', () => { if (document.hidden && game) snapBattle(game, battleArg, battleBest); });
document.addEventListener('visibilitychange', () => { if (document.hidden) cloudFlush(); });
// 로딩하는 동안 게스트 로그인 + 서버 저장 확인 (최대 5초만 기다림)
const cloudReady = Promise.race([
  cloudInit(save).then((remote) => {
    const sv = remote ?? save;
    track('session', { hero: sv.heroId ?? 'cheese', lv: playerLevel(sv.exp).level, cleared: Object.keys(sv.stages ?? {}).length, cats: Object.keys(sv.cats ?? {}).length, mobile: /Mobi|Android|iPhone/i.test(navigator.userAgent), standalone: matchMedia('(display-mode: standalone)').matches });
    if (remote) {
      // 서버 저장이 더 최근: 이 기기 저장을 바꾼다
      save = remote;
      saveMod.replaceLocalSave(save);
      setHero(save.heroId ?? 'cheese', save.heroName);
      menu.show(save);
    }
  }),
  new Promise<void>((ok) => setTimeout(ok, 5000)),
]);
// 초대 링크로 처음 들어온 사람 (이미 진행한 기록이 있으면 초대로 치지 않는다)
{
  const from = new URLSearchParams(location.search).get('from');
  if (from) {
    if (UUID_RE.test(from) && !save.invitedBy && !save.inviteSent && !Object.keys(save.stages).length) { save.invitedBy = from; writeSave(save); }
    history.replaceState(null, '', location.pathname);
  }
}
// 내가 초대한 친구가 들어왔으면 보상
void cloudReady.then(() => checkInvites());
function checkInvites(): void {
  void claimInvites().then((n) => {
    const left = INVITE.maxRewards - (save.inviteRewards ?? 0);
    const k = Math.min(n, Math.max(0, left));
    if (k <= 0) return;
    save.inviteRewards = (save.inviteRewards ?? 0) + k;
    save.tuna += INVITE.inviterTuna * k;
    writeSave(save);
    menu.show(save);
    setTimeout(() => menu.toastMsg(`💌 초대한 친구 ${k}명이 왔어요! 참치 +${INVITE.inviterTuna * k}`), 1500);
  });
}

adsLoading(true);
// 포털 음소거 설정 따르기 (바뀌면 바로 반영)
{
  const sdk = cg();
  const apply = (st?: { muteAudio?: boolean }): void => sound.setForcedMute(!!st?.muteAudio);
  apply(sdk?.game.settings);
  try { sdk?.game.addSettingsChangeListener?.(apply); } catch { /* noop */ }
}
void Promise.all([loadArt([HERO_ID, ...STARTER_IDS, ...Object.keys(save.cats)]), loadWorldArt(), cloudReady]).then(() => {
  loaded = true;
  adsLoading(false);
  bar.style.width = '100%';
  menu.refresh();
  (loading.querySelector('.ld-msg') as HTMLElement).textContent = '화면을 터치해서 시작!';
  loading.classList.add('ready');
  // 터치(소리 켜기에도 필요) 한 번으로 시작
  loading.querySelectorAll<HTMLAnchorElement>('.ld-links a').forEach((a) => a.addEventListener('pointerdown', (e) => e.stopPropagation()));
  loading.querySelector<HTMLAnchorElement>('[data-load]')?.addEventListener('click', (e) => { e.preventDefault(); wantLoad = true; enterGame(); });
  loading.addEventListener('pointerdown', enterGame, { once: true });
  // 포털 규칙: 새 이용자는 바로 게임으로 (터치 한 번도 기다리지 않는다)
  if (onPortal) setTimeout(enterGame, 300);
});

// 디버그/테스트용 훅
Object.assign(window as object, {
  __catwar: {
    get game() { return game; },
    get save() { return save; },
    setSave(s: SaveData) { save = s; setHero(save.heroId ?? 'cheese', save.heroName); writeSave(save); menu.show(save); },
    start: startBattle,
    sound,
    hero: () => HERO_ID,
    /** 성능 측정용: 지금 화면을 n번 그리는 데 걸린 시간(ms) */
    bench(n = 30) {
      if (!game) return -1;
      const t0 = performance.now();
      for (let i = 0; i < n; i++) {
        ctx.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * offX, dpr * offY);
        render(ctx, game, elapsed, null, reward);
      }
      ctx.getImageData(0, 0, 1, 1); // 그리기를 실제로 끝내게 한다
      return (performance.now() - t0) / n;
    },
    cloud,
    meta: { gacha, items, progression, rewards, save: saveMod, stages: stagesMod, cats: CAT_BY_ID, base: baseMeta },
  },
});
