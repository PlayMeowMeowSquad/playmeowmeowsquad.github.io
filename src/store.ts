// 저장소: 보통은 브라우저 localStorage, CrazyGames 안에서는 SDK 데이터 모듈
// (로그인한 CrazyGames 이용자는 계정에 저장돼 다른 기기에서도 이어 하고, 게스트는 SDK가 알아서 기기에 저장)
import { cg } from './portal';

function data(): { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void } | null {
  return cg()?.data ?? null;
}

export const store = {
  getItem(k: string): string | null {
    const d = data();
    if (d) { try { return d.getItem(k); } catch { /* 아래로 */ } }
    return localStorage.getItem(k);
  },
  setItem(k: string, v: string): void {
    const d = data();
    if (d) {
      try { d.setItem(k, v); return; } catch { /* 용량 초과 등: 이 기기에라도 남긴다 */ }
    }
    localStorage.setItem(k, v);
  },
  removeItem(k: string): void {
    const d = data();
    if (d) { try { d.removeItem(k); } catch { /* noop */ } }
    localStorage.removeItem(k);
  },
};
