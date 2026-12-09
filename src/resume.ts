// 전투 이어하기: 진행 중인 전투를 몇 초마다 기기에 적어 두었다가, 앱을 다시 켜면 그 자리부터 이어 한다
import { store } from './store';
import { CATS } from './data/cats';
import { ENEMIES } from './data/enemies';
import { FEATS } from './data/challenge';
import type { Game } from './game';

const KEY = 'catwar.battle';
/** 이 시간이 지난 전투는 버린다 */
const MAX_AGE = 1000 * 60 * 60 * 24;
/** 화면 연출 등 다시 만들 수 있는 것은 저장하지 않는다 */
const SKIP = new Set(['fx', 'floats', 'particles', 'decals', 'events', 'pickAnim', 'banner', 'bossIntro', 'stage', 'bonus', 'synergies', 'aim', 'aimHint', 'paused', 'hitStop', 'shake', 'speed', 'tutorial']);

export interface BattleSnap { at: number; stageArg: string; best: number; label: string; state: string; }

function refTable(): Map<object, string> {
  const m = new Map<object, string>();
  for (const [k, d] of Object.entries(ENEMIES)) m.set(d, `E:${k}`);
  for (const c of CATS) { m.set(c, `C:${c.id}`); m.set(c.weapon, `W:${c.id}`); }
  // 도전 과제는 판정 함수(check)를 들고 있어서 JSON 으로 저장하면 함수가 사라진다 → 이름으로 다시 연결
  for (const f of FEATS) m.set(f, `F:${f.id}`);
  return m;
}

export function snapBattle(g: Game, stageArg: string, best: number): void {
  if (g.phase !== 'playing' || g.tutorial) return;
  const refs = refTable();
  const src = g as unknown as Record<string, unknown>;
  const obj: Record<string, unknown> = {};
  for (const k of Object.keys(src)) if (!SKIP.has(k) && typeof src[k] !== 'function') obj[k] = src[k];
  const state = JSON.stringify(obj, function (key, v) {
    if (v && typeof v === 'object') {
      const r = refs.get(v);
      if (r) return { __r: r };
      if (v instanceof Set) return { __s: [...v] };
      if (v instanceof Map) return { __m: [...v] };
      // 고양이 보유 정보는 불러올 때 지금 저장에서 다시 연결
      if (key === 'owned') return { __o: 1 };
    }
    return v;
  });
  const label = g.stage.endless ? `무한 모드 WAVE ${g.wave}` : `St.${g.stage.no} ${g.stage.name}`;
  try { store.setItem(KEY, JSON.stringify({ at: Date.now(), stageArg, best, label, state } satisfies BattleSnap)); } catch { /* 저장 공간 부족 */ }
}

export function loadSnap(): BattleSnap | null {
  try {
    const raw = store.getItem(KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as BattleSnap;
    if (!s.state || Date.now() - s.at > MAX_AGE) { clearSnap(); return null; }
    return s;
  } catch { return null; }
}

export function clearSnap(): void {
  try { store.removeItem(KEY); } catch { /* 무시 */ }
}

/** 새로 만든 전투(g)에 저장해 둔 상태를 덮어씌운다 */
export function applySnap(g: Game, snap: BattleSnap): boolean {
  const byRef = new Map<string, unknown>();
  for (const [k, d] of Object.entries(ENEMIES)) byRef.set(`E:${k}`, d);
  for (const c of CATS) { byRef.set(`C:${c.id}`, c); byRef.set(`W:${c.id}`, c.weapon); }
  for (const f of FEATS) byRef.set(`F:${f.id}`, f);
  try {
    const data = JSON.parse(snap.state, (_k, v) => {
      if (v && typeof v === 'object') {
        if ('__r' in v) return byRef.get(v.__r);
        if ('__s' in v) return new Set(v.__s);
        if ('__m' in v) return new Map(v.__m);
      }
      return v;
    }) as Record<string, unknown>;
    const dst = g as unknown as Record<string, unknown>;
    // 고양이 구성이 바뀌었으면(다른 기기 저장을 불러온 경우 등) 이어 할 수 없다
    const squad = data.squad as { def: { id: string }; owned: unknown }[];
    if (!Array.isArray(squad) || squad.length !== g.squad.length || squad.some((m, i) => m.def?.id !== g.squad[i].def.id)) return false;
    squad.forEach((m, i) => { m.owned = g.squad[i].owned; });
    for (const [k, v] of Object.entries(data)) dst[k] = v;
    g.choice = g.choice ?? null;
    g.refreshSynergy();
    g.banner = { text: '▶ 이어서 싸워요!', t: 2 };
    return true;
  } catch { return false; }
}
