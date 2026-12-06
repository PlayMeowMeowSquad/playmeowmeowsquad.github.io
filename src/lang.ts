// 언어 (index.html 의 스크립트가 처음에 정한다: window.__ko)
// 화면 글은 빌드 도구(tools/i18n.mjs)가 한국어/영어로 갈라 두었다. 언어를 바꾸면 새로 고친다.
import { store } from './store';
declare global { interface Window { __ko?: boolean } }

export const isKo = (): boolean => window.__ko !== false;

export function setLang(ko: boolean): void {
  try { store.setItem('catwar.lang', ko ? 'ko' : 'en'); } catch { /* noop */ }
  const u = new URL(location.href);
  u.searchParams.delete('lang');
  location.replace(u.toString());
}
