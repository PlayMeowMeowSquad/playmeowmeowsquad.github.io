// 서바이버 시작점: 포털이면 SDK를 먼저 준비하고(저장·언어가 SDK에 달려 있어서) 게임을 불러온다
import { cg, initPortal, onPortal } from '../src/portal';
import { store } from '../src/store';

function boot(): void { void import('./main'); }

if (!onPortal) boot();
else {
  void initPortal().then(() => {
    // 언어: 직접 고른 언어 > CrazyGames 계정/기기 언어 > 영어
    let l = null as string | null;
    try { l = new URLSearchParams(location.search).get('lang') || store.getItem('catwar.lang'); } catch { /* noop */ }
    if (l !== 'ko' && l !== 'en') {
      const loc = cg()?.user?.systemInfo?.locale ?? navigator.language ?? '';
      l = /^ko/i.test(loc) ? 'ko' : 'en';
    }
    (window as unknown as { __ko: boolean }).__ko = l === 'ko';
    document.documentElement.lang = l;
    document.title = l === 'ko' ? '냥냥 서바이버' : 'Meow Meow Survivors';
    boot();
  });
}
