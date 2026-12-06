// 게임 포털(CrazyGames) 연동
// - CrazyGames용 빌드(npm run build:crazygames)이거나, 실행 위치가 CrazyGames면 포털 모드
// - 포털 모드: SDK로 광고·저장(계정 동기화)·언어·음소거 설정을 받고, 이메일 로그인·클라우드·외부 링크는 숨긴다
export type Portal = 'crazygames' | null;

export interface CgSdk {
  init(): Promise<void>;
  environment?: string;
  ad: { requestAd(type: 'rewarded' | 'midgame', cb: { adStarted?: () => void; adFinished?: () => void; adError?: (e: unknown) => void }): void };
  game: {
    gameplayStart(): void; gameplayStop(): void; loadingStart?(): void; loadingStop?(): void;
    settings?: { muteAudio?: boolean };
    addSettingsChangeListener?(fn: (s: { muteAudio?: boolean }) => void): void;
  };
  data?: { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void };
  user?: { systemInfo?: { locale?: string; device?: { type?: string } } };
}

function detect(): Portal {
  if (import.meta.env.VITE_PORTAL === 'crazygames') return 'crazygames';
  let ref = '';
  try { ref = document.referrer; } catch { /* noop */ }
  const q = new URLSearchParams(location.search).get('portal');
  if (q === 'crazygames' || /crazygames\./i.test(location.hostname) || /crazygames\./i.test(ref)) return 'crazygames';
  return null;
}

export const portal: Portal = detect();
/** 게임 포털 안에서 실행 중 (포털 규칙: 외부 로그인·외부 링크·자체 초대 숨김) */
export const onPortal = portal !== null;

let sdk: CgSdk | null = null;
let ready: Promise<CgSdk | null> | null = null;

/** SDK 불러오기 + 초기화 (한 번만). 실패하거나 오래 걸리면 null */
export function initPortal(timeoutMs = 8000): Promise<CgSdk | null> {
  if (!onPortal) return Promise.resolve(null);
  if (ready) return ready;
  ready = new Promise<CgSdk | null>((done) => {
    const timer = window.setTimeout(() => done(null), timeoutMs);
    const sc = document.createElement('script');
    sc.async = true;
    sc.src = 'https://sdk.crazygames.com/crazygames-sdk-v3.js';
    sc.onerror = () => { window.clearTimeout(timer); done(null); };
    sc.onload = async () => {
      const w = window as unknown as { CrazyGames?: { SDK: CgSdk } };
      try {
        if (!w.CrazyGames) throw new Error('no sdk');
        await w.CrazyGames.SDK.init();
        sdk = w.CrazyGames.SDK;
        window.clearTimeout(timer);
        done(sdk);
      } catch { window.clearTimeout(timer); done(null); }
    };
    document.head.appendChild(sc);
  });
  return ready;
}

/** 초기화가 끝난 SDK (아직이거나 실패면 null) */
export const cg = (): CgSdk | null => sdk;
export const portalReady = (): Promise<CgSdk | null> => ready ?? Promise.resolve(null);
