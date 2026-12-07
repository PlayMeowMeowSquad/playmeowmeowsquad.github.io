// 언어 (index.html 의 스크립트가 처음에 정한다: window.__ko)
// 화면 글은 빌드 도구(tools/i18n.mjs)가 한국어/영어로 갈라 두었다. 언어를 바꾸면 새로 고친다.
import { onPortal } from './portal';
import { store } from './store';
declare global { interface Window { __ko?: boolean } }

export const isKo = (): boolean => window.__ko !== false;

export function setLang(ko: boolean): void {
  const l = ko ? 'ko' : 'en';
  try { store.setItem('catwar.lang', l); } catch { /* noop */ }
  const u = new URL(location.href);
  // 포털(CrazyGames) 저장은 SDK가 1~30초 모아서 보내기 때문에 바로 새로 고치면 바뀐 언어를 아직 못 읽는다
  // (그래서 두세 번 눌러야 바뀌었다) → 주소에 언어를 실어 새로 고친다. entry.ts 가 주소의 lang 을 먼저 본다
  if (onPortal) u.searchParams.set('lang', l);
  else u.searchParams.delete('lang');
  location.replace(u.toString());
}
