import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
// @ts-ignore 빌드 도구용 JS 모듈 (타입 선언 없음)
import { i18nPlugin } from './tools/i18n.mjs';

export default defineConfig({
  base: './',
  // fileURLToPath: Windows에서 URL.pathname("/C:/...")을 그대로 쓰면 사전을 못 읽어 영어 번역이 통째로 빠진다
  plugins: [i18nPlugin(fileURLToPath(new URL('./src/i18n/en.json', import.meta.url)))],
  // 그림 파일 이름은 그대로라 브라우저가 예전 그림을 기억할 수 있다: 빌드마다 바뀌는 꼬리표를 붙인다
  define: { __ART_V__: JSON.stringify(Date.now().toString(36)) },
});
