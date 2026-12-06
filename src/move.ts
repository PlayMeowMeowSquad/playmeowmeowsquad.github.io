// 주소 이사: francisp1569.github.io/Catwar → playmeowmeowsquad.github.io
// - 옛 주소: 새 주소가 열려 있으면 이 기기의 저장(catwar.*)을 주소 뒤(#)에 실어 새 주소로 보낸다
// - 새 주소: 실려 온 저장을 받아 둔다 (이 기기에 이미 저장이 있으면 덮어쓰지 않음)
// 브라우저 저장은 주소(도메인)마다 따로라서, 이렇게 옮기지 않으면 옛 이용자의 진행이 사라진다.
export const NEW_HOME = 'https://playmeowmeowsquad.github.io/';
const OLD_HOST = 'francisp1569.github.io';
const KEY = 'move=';

function pack(): string {
  const o: Record<string, string> = {};
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k && k.startsWith('catwar')) o[k] = localStorage.getItem(k) ?? '';
  }
  const bytes = new TextEncoder().encode(JSON.stringify(o));
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function unpack(t: string): Record<string, string> {
  const s = atob(t.replace(/-/g, '+').replace(/_/g, '/'));
  const bytes = Uint8Array.from(s, c => c.charCodeAt(0));
  return JSON.parse(new TextDecoder().decode(bytes)) as Record<string, string>;
}

/** 저장의 진행 정도 (없으면 -1): 깬 스테이지·별 > 경험치 > 뽑기 수 */
function progress(raw: string | null): number {
  if (!raw) return -1;
  try {
    const d = JSON.parse(raw) as { stages?: Record<string, number>; exp?: number; pulls?: number };
    const stars = Object.values(d.stages ?? {}).reduce((a, b) => a + (Number(b) || 0), 0);
    return Object.keys(d.stages ?? {}).length * 1e7 + stars * 1e5 + (Number(d.exp) || 0) * 10 + (Number(d.pulls) || 0);
  } catch { return -1; }
}

/** 새 주소에서: 실려 온 저장 받기 */
function receive(): void {
  const h = location.hash;
  const i = h.indexOf(KEY);
  if (i < 0) return;
  try {
    const data = unpack(h.slice(i + KEY.length));
    // 이 기기의 새 주소 저장보다 진행이 많을 때만 옮긴다 (새 주소를 먼저 열어 생긴 빈 저장은 덮어씀)
    if (progress(data['catwar.save.v1'] ?? null) > progress(localStorage.getItem('catwar.save.v1'))) {
      for (const [k, v] of Object.entries(data)) if (k.startsWith('catwar')) localStorage.setItem(k, v);
    }
  } catch { /* 깨진 주소: 무시 */ }
  history.replaceState(null, '', location.pathname + location.search);
}

/** 옛 주소에서: 새 주소가 살아 있으면 저장을 싣고 이사. 이사하면 true */
async function leave(): Promise<boolean> {
  if (location.hostname !== OLD_HOST) return false;
  try {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 2500);
    const r = await fetch(NEW_HOME + 'manifest.webmanifest', { cache: 'no-store', signal: ctl.signal });
    clearTimeout(t);
    if (!r.ok) return false;
    location.replace(NEW_HOME + location.search + '#' + KEY + pack());
    return true;
  } catch { return false; }
}

/** 게임 시작 전에 부른다. false면 그대로 게임을 띄운다 */
export async function moveHome(): Promise<boolean> {
  receive();
  return leave();
}
