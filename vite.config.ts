import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
// @ts-ignore 빌드 도구용 JS 모듈 (타입 선언 없음)
import { i18nPlugin } from './tools/i18n.mjs';

/** Google AdSense 게시자 ID (src/ads.ts 의 ADS.client 와 같아야 한다) */
const ADSENSE_CLIENT = 'ca-pub-4900004470210546';

/**
 * AdSense 코드는 자체 사이트 빌드에만 넣는다.
 * - 자체 사이트: <head>에 AdSense 코드(사이트 소유권 확인 + H5 게임 광고 로더), public/ads.txt 그대로
 * - CrazyGames 빌드: 외부 광고 금지 규칙 → <head> 코드 없음, ads.txt 도 빌드 결과에서 뺀다
 */
function adsensePlugin(portal: boolean, survivor = false): Plugin {
  let outDir = '';
  return {
    name: 'catwar-adsense',
    configResolved(c) { outDir = c.build.outDir; },
    // 대결·서바이버 시제품에는 광고를 넣지 않는다
    transformIndexHtml: (_html, c) => portal || (c.filename.endsWith('versus.html') || c.filename.endsWith('survivor.html')) ? [] : [{
      tag: 'script',
      attrs: {
        async: true,
        src: `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${ADSENSE_CLIENT}`,
        crossorigin: 'anonymous',
        'data-ad-frequency-hint': '30s',
      },
      injectTo: 'head',
    }],
    closeBundle() {
      if (portal) fs.rmSync(path.resolve(outDir, 'ads.txt'), { force: true });
      if (portal) fs.rmSync(path.resolve(outDir, 'og-survivor.jpg'), { force: true }); // 자체 사이트 링크 표지
      // 서바이버 CrazyGames 빌드: survivor.html 을 index.html 로 (포털은 index.html 로 시작), 본 게임 소개 페이지는 뺀다
      if (survivor) {
        fs.renameSync(path.resolve(outDir, 'survivor.html'), path.resolve(outDir, 'index.html'));
        fs.rmSync(path.resolve(outDir, 'about.html'), { force: true });
      }
    },
  };
}

export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [
    // fileURLToPath: Windows에서 URL.pathname("/C:/...")을 그대로 쓰면 사전을 못 읽어 영어 번역이 통째로 빠진다
    i18nPlugin(fileURLToPath(new URL('./src/i18n/en.json', import.meta.url))),
    // 서바이버는 사전을 따로 둔다 (본 게임 사전 정리 도구와 섞이지 않게)
    i18nPlugin(fileURLToPath(new URL('./survivor/en.json', import.meta.url)), /\/survivor\/.*\.ts$/),
    adsensePlugin(mode === 'crazygames' || mode === 'crazygames-surv', mode === 'crazygames-surv'),
  ],
  // 대결 시제품 페이지는 자체 사이트 빌드에만 (CrazyGames 빌드에는 넣지 않는다)
  // 서바이버 CrazyGames 빌드(npm run build:crazygames-surv): 서바이버 페이지 하나만
  build: mode === 'crazygames-surv' ? {
    rollupOptions: { input: { survivor: fileURLToPath(new URL('./survivor.html', import.meta.url)) } },
  } : mode === 'crazygames' ? {} : {
    rollupOptions: { input: { main: fileURLToPath(new URL('./index.html', import.meta.url)), versus: fileURLToPath(new URL('./versus.html', import.meta.url)), survivor: fileURLToPath(new URL('./survivor.html', import.meta.url)) } },
  },
  // 그림 파일 이름은 그대로라 브라우저가 예전 그림을 기억할 수 있다: 빌드마다 바뀌는 꼬리표를 붙인다
  define: {
    __ART_V__: JSON.stringify(Date.now().toString(36)),
    // 서바이버 CrazyGames 빌드는 포털 모드 고정 (본 게임은 .env.crazygames 로 같은 값을 준다)
    ...(mode === 'crazygames-surv' ? { 'import.meta.env.VITE_PORTAL': JSON.stringify('crazygames') } : {}),
  },
}));
