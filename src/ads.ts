// 광고 (보상형 + 전면)
// 광고 사업자는 실행 위치에 따라 자동으로 고른다:
//  1) CrazyGames 포털 안에서 실행(또는 ?portal=crazygames) → CrazyGames SDK (수익은 포털과 나눔, 애드센스 승인 불필요)
//  2) ADS.client 에 ca-pub-… 이 있으면 → Google AdSense 'H5 게임 광고(Ad Placement API)'
//  3) 둘 다 아니면 → 테스트 광고 (몇 초 기다리면 보상, 전면 광고는 건너뜀)
// 광고 차단기 등으로 광고 스크립트가 안 뜨면 몇 초 안에 '광고 없음'으로 끝나서 게임이 멈추지 않는다.
import { sound } from './audio';
import { today } from './meta/gacha';
import type { SaveData } from './meta/save';
import { initPortal, onPortal, portal, type CgSdk } from './portal';

export const ADS = {
  /** AdSense 게시자 ID (예: 'ca-pub-1234567890123456'). 비우면 테스트 광고 */
  // CrazyGames 빌드에는 넣지 않는다(외부 광고 금지). vite.config.ts 의 ADSENSE_CLIENT 와 같은 값
  client: import.meta.env.VITE_PORTAL === 'crazygames' ? '' : 'ca-pub-4900004470210546',
  /** 테스트 광고 길이(초) */
  testSeconds: 4,
  /** 전면 광고: 이 스테이지 수를 깨기 전(신규 이용자)에는 안 보여 준다 */
  interstitialAfterCleared: 3,
  /** 전면 광고 최소 간격(초). 보상형 광고를 본 뒤에도 이만큼 쉰다 */
  interstitialGapSec: 180,
  /** 전면 광고: 전투 몇 판마다 한 번 */
  interstitialEveryBattles: 2,
  /** 광고 스크립트가 응답하지 않으면 포기하는 시간(ms) */
  timeoutMs: 6000,
};

/** 하루에 광고로 받을 수 있는 횟수 */
export const AD_LIMIT: Record<AdKind, number> = { revive: 99, double: 5, cat: 3, item: 3, energy: 6 };
export type AdKind = 'revive' | 'double' | 'cat' | 'item' | 'energy';

export type AdProvider = 'crazygames' | 'adsense' | 'test';

type AdBreak = (o: Record<string, unknown>) => void;
interface AdWindow { adsbygoogle?: unknown[]; adBreak?: AdBreak; adConfig?: AdBreak }
const w = window as unknown as AdWindow;

// 포털: 게임에 빠진 뒤(5스테이지)부터, 2판마다, 4분 넘게 지났을 때만 (SDK 자체 제한 3분보다 넉넉히)
if (portal) { ADS.interstitialAfterCleared = 5; ADS.interstitialEveryBattles = 2; ADS.interstitialGapSec = 240; }

export const adProvider: AdProvider = portal === 'crazygames' ? 'crazygames' : ADS.client ? 'adsense' : 'test';
export { onPortal };
export const adsReal = (): boolean => adProvider !== 'test';

/** 마지막 광고 시각(ms): 전면 광고 간격 계산용 */
let lastAdAt = 0;
let battlesSinceAd = 0;
let busy = false;

// ───── 불러오기 ─────
let cg: CgSdk | null = null;
const cgReady: Promise<boolean> = adProvider === 'crazygames' ? initPortal().then((s) => { cg = s; return !!s; }) : Promise.resolve(false);

if (adProvider === 'adsense') {
  // 자체 사이트 빌드는 index.html <head>에 이미 AdSense 코드가 있다(사이트 소유권 확인용). 없을 때만 붙인다
  if (!document.querySelector('script[src*="adsbygoogle.js"]')) {
    const sc = document.createElement('script');
    sc.async = true;
    sc.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${ADS.client}`;
    sc.crossOrigin = 'anonymous';
    sc.dataset.adFrequencyHint = '30s';
    document.head.appendChild(sc);
  }
  w.adsbygoogle = w.adsbygoogle || [];
  w.adBreak = w.adConfig = (o) => { w.adsbygoogle!.push(o); };
  w.adConfig({ preloadAdBreaks: 'on', sound: 'on' });
}

// ───── 게임 상태 알림 (CrazyGames 필수 규칙: 플레이 중/아님, 로딩 중/끝) ─────
let playing = false;
export function adsGameplay(on: boolean): void {
  if (on === playing) return;
  playing = on;
  void cgReady.then((ok) => { if (ok && cg) { try { on ? cg.game.gameplayStart() : cg.game.gameplayStop(); } catch { /* noop */ } } });
}
export function adsLoading(on: boolean): void {
  void cgReady.then((ok) => { if (ok && cg) { try { on ? cg.game.loadingStart?.() : cg.game.loadingStop?.(); } catch { /* noop */ } } });
}

// ───── 소리: 광고가 실제로 시작되면 끄고, 끝나면 되돌린다 ─────
let muteNow: () => void = () => {};
function muteFor<T>(p: () => Promise<T>): Promise<T> {
  let muted = false;
  // 설정값은 건드리지 않고 오디오만 잠깐 재운다 (광고 도중 창을 닫아도 소리 설정이 꺼진 채 남지 않게)
  muteNow = () => { if (muted) return; muted = true; sound.sleep(); };
  return p().finally(() => {
    muteNow = () => {};
    if (muted) sound.wake();
  });
}

// ───── 보상형 ─────
/** 보상형 광고 보여 주기 → 끝까지 봤으면 true */
export async function showRewarded(name: string): Promise<boolean> {
  if (busy) return false;
  busy = true;
  try {
    const ok = adProvider === 'crazygames' ? await muteFor(() => cgAd('rewarded'))
      : adProvider === 'adsense' ? await muteFor(() => adsenseRewarded(name))
      : await testAd();
    lastAdAt = Date.now();
    battlesSinceAd = 0;
    return ok;
  } finally { busy = false; }
}

async function cgAd(type: 'rewarded' | 'midgame'): Promise<boolean> {
  const ready = await Promise.race([cgReady, new Promise<boolean>((r) => setTimeout(() => r(false), ADS.timeoutMs))]);
  const rewarded = type === 'rewarded';
  if (!ready || !cg) { if (rewarded) noAd(); return false; }
  const wasPlaying = playing;
  if (wasPlaying) adsGameplay(false);
  return new Promise((done) => {
    let fin = false;
    const end = (ok: boolean): void => { if (fin) return; fin = true; if (wasPlaying) adsGameplay(true); done(ok); };
    try {
      cg!.ad.requestAd(type, {
        adStarted: () => muteNow(),
        adFinished: () => end(true),
        // CrazyGames 규칙 (docs.crazygames.com/requirements/ads):
        //  - 보상형 광고가 adError 로 끝나면 보상을 주지 않는다 (재고 없음·광고 차단·쿨타임 등)
        //  - 단, 시험 출시(Basic Launch)·키즈 모드처럼 포털이 광고를 꺼 둔 경우(adsDisabled)엔
        //    '눌러도 아무 일 없는 광고 버튼'이 되면 안 되므로 보상을 그대로 준다
        adError: (e: unknown) => {
          const code = typeof e === 'string' ? e : (e as { code?: string } | null)?.code;
          if (!rewarded) return end(false);
          if (code === 'adsDisabled') return end(true);
          noAd();
          end(false);
        },
      });
    } catch { if (rewarded) noAd(); end(false); }
  });
}

function adsenseRewarded(name: string): Promise<boolean> {
  return new Promise((done) => {
    let ok = false;
    let shown = false;
    let fin = false;
    const end = (): void => { if (fin) return; fin = true; window.clearTimeout(tm); if (!shown) noAd(); done(ok); };
    // 광고 차단 등으로 아무 응답이 없으면 포기
    const tm = window.setTimeout(end, ADS.timeoutMs);
    w.adBreak!({
      type: 'reward',
      name,
      beforeAd: () => muteNow(),
      beforeReward: (showAdFn: () => void) => { shown = true; window.clearTimeout(tm); showAdFn(); },
      adDismissed: () => { ok = false; },
      adViewed: () => { ok = true; },
      adBreakDone: end,
    });
  });
}

// ───── 전면 (판과 판 사이) ─────
/** 전투가 끝날 때마다 부른다 */
export function noteBattleEnd(): void { battlesSinceAd++; }

/**
 * 판 사이 전면 광고: 조건이 맞을 때만 보여 주고, 끝나면(또는 건너뛰면) resolve.
 * 신규 이용자 보호 + 간격 + 판 수 조건을 모두 만족해야 한다.
 */
export async function maybeInterstitial(save: SaveData, name: string, won = true): Promise<boolean> {
  const cleared = Object.entries(save.stages ?? {}).filter(([k, v]) => /^s\d+$/.test(k) && (v ?? 0) > 0).length;
  if (busy || adProvider === 'test') return false;
  // 지고 난 직후에는 광고를 띄우지 않는다 (이탈이 커진다)
  if (!won) return false;
  if (cleared < ADS.interstitialAfterCleared) return false;
  if (battlesSinceAd < ADS.interstitialEveryBattles) return false;
  if (Date.now() - lastAdAt < ADS.interstitialGapSec * 1000) return false;
  busy = true;
  try {
    const shown = adProvider === 'crazygames' ? await muteFor(() => cgAd('midgame')) : await muteFor(() => adsenseNext(name));
    if (shown) { lastAdAt = Date.now(); battlesSinceAd = 0; }
    return shown;
  } finally { busy = false; }
}

function adsenseNext(name: string): Promise<boolean> {
  return new Promise((done) => {
    let shown = false;
    let fin = false;
    const end = (): void => { if (fin) return; fin = true; window.clearTimeout(tm); done(shown); };
    const tm = window.setTimeout(end, ADS.timeoutMs);
    w.adBreak!({
      type: 'next',
      name,
      beforeAd: () => { shown = true; window.clearTimeout(tm); muteNow(); },
      adBreakDone: end,
    });
  });
}

// ───── 테스트 광고 ─────
/** 테스트용 가짜 광고: 몇 초 기다리면 보상 */
function testAd(): Promise<boolean> {
  return new Promise((done) => {
    const el = document.createElement('div');
    el.id = 'adtest';
    let left = ADS.testSeconds;
    const paint = (): void => {
      el.innerHTML = `<div class="ad-box"><small>광고 자리 (테스트)</small><b>📺 광고 재생 중…</b>
        <p>실제 출시 땐 여기에 광고가 나와요</p>
        <button class="btn ${left > 0 ? 'off' : 'gold'}" data-ad="close">${left > 0 ? `${left}초 뒤 보상` : '보상 받기'}</button>
        <button class="ad-skip" data-ad="skip">그만 보기 (보상 없음)</button></div>`;
    };
    paint();
    document.body.appendChild(el);
    const timer = window.setInterval(() => { left--; paint(); if (left <= 0) window.clearInterval(timer); }, 1000);
    el.addEventListener('click', (e) => {
      const a = (e.target as HTMLElement).closest<HTMLElement>('[data-ad]')?.dataset.ad;
      if (!a || (a === 'close' && left > 0)) return;
      window.clearInterval(timer);
      el.remove();
      done(a === 'close');
    });
  });
}

function noAd(): void { toast('지금은 볼 수 있는 광고가 없어요. 잠시 뒤 다시 해 주세요'); }

function toast(msg: string): void {
  const t = document.getElementById('toast');
  if (!t) return;
  t.textContent = msg;
  t.classList.add('show');
  window.setTimeout(() => t.classList.remove('show'), 2200);
}

/** 오늘 남은 광고 보상 횟수 */
export function adLeft(save: SaveData, kind: AdKind): number {
  if (save.ads?.day !== today()) return AD_LIMIT[kind];
  return Math.max(0, AD_LIMIT[kind] - (save.ads.n[kind] ?? 0));
}

export function adUse(save: SaveData, kind: AdKind): void {
  if (save.ads?.day !== today()) save.ads = { day: today(), n: {} };
  save.ads.n[kind] = (save.ads.n[kind] ?? 0) + 1;
}
