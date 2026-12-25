// 서바이버 ↔ CrazyGames 포털 연동 (본 게임 src/portal.ts 를 같이 쓴다)
// - 자체 사이트(포털 아님)에서는 아무것도 하지 않는다: 광고 없음, SDK 안 부름
// - 포털: 플레이 중/아님·로딩 알림, 보상형·판 사이 광고, 음소거 설정 따르기
import { initPortal, onPortal } from '../src/portal';
import { sound } from '../src/audio';

export { onPortal };

const ready = initPortal();
let playing = false;

/** CrazyGames 필수 규칙: 실제로 플레이 중일 때만 gameplayStart, 메뉴·일시정지·결과에서는 gameplayStop */
export function cgGameplay(on: boolean): void {
  if (!onPortal || on === playing) return;
  playing = on;
  void ready.then((s) => { try { if (s) { if (on) s.game.gameplayStart(); else s.game.gameplayStop(); } } catch { /* noop */ } });
}
export function cgLoading(on: boolean): void {
  if (!onPortal) return;
  void ready.then((s) => { try { if (s) { if (on) s.game.loadingStart?.(); else s.game.loadingStop?.(); } } catch { /* noop */ } });
}

/** 포털 음소거 설정 따르기 (바뀌면 바로) */
export function cgFollowMute(): void {
  if (!onPortal) return;
  void ready.then((s) => {
    if (!s) return;
    const apply = (st?: { muteAudio?: boolean }): void => sound.setForcedMute(!!st?.muteAudio);
    apply(s.game.settings);
    try { s.game.addSettingsChangeListener?.(apply); } catch { /* noop */ }
  });
}

let busy = false;
let lastAdAt = 0;
let runsSinceAd = 0;

/**
 * 광고 보여 주기. 보상형은 끝까지 봤으면 true.
 * 시험 출시(Basic Launch)처럼 포털이 광고를 꺼 둔 경우(adsDisabled)엔 보상형 보상을 그대로 준다
 * (누르면 아무 일도 없는 버튼이 되지 않게: CrazyGames 광고 규칙)
 */
export function cgAd(type: 'rewarded' | 'midgame'): Promise<boolean> {
  const rewarded = type === 'rewarded';
  if (!onPortal || busy) return Promise.resolve(false);
  busy = true;
  return new Promise<boolean>((done) => {
    let fin = false, muted = false;
    const end = (ok: boolean): void => {
      if (fin) return; fin = true; busy = false;
      if (muted) sound.wake();
      if (ok) { lastAdAt = Date.now(); runsSinceAd = 0; }
      done(ok);
    };
    const tm = window.setTimeout(() => end(false), 8000);
    void ready.then((s) => {
      if (!s) { window.clearTimeout(tm); end(false); return; }
      const was = playing;
      if (was) cgGameplay(false);
      const fin2 = (ok: boolean): void => { window.clearTimeout(tm); if (was) cgGameplay(true); end(ok); };
      try {
        s.ad.requestAd(type, {
          adStarted: () => { window.clearTimeout(tm); if (!muted) { muted = true; sound.sleep(); } },
          adFinished: () => fin2(true),
          adError: (e: unknown) => {
            const code = typeof e === 'string' ? e : (e as { code?: string } | null)?.code;
            fin2(rewarded && code === 'adsDisabled');
          },
        });
      } catch { fin2(false); }
    });
  });
}

/** 신나는 순간(방 탈환·생존 성공)을 포털에 알린다 */
export function cgHappy(): void {
  if (!onPortal) return;
  void ready.then((s) => { try { (s?.game as { happytime?(): void } | undefined)?.happytime?.(); } catch { /* noop */ } });
}

/** 판이 끝날 때마다 */
export function cgRunEnd(): void { runsSinceAd++; }

/** 판 사이 광고: 새 이용자 보호(첫 3판 없음) · 2판마다 · 3분 간격. 조건이 안 맞으면 바로 넘어간다 */
export async function cgBetweenRuns(totalRuns: number): Promise<void> {
  if (!onPortal || totalRuns < 3 || runsSinceAd < 2 || Date.now() - lastAdAt < 180_000) return;
  await cgAd('midgame');
}
