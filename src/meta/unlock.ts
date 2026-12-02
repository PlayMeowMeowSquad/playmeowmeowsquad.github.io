// 점진적 기능 공개: 깬 스테이지 수(보통)에 맞춰 메뉴와 기능을 하나씩 연다
import { STAGES } from '../data/stages';
import type { SaveData } from './save';

export type Feature = 'cats' | 'rewards' | 'shop' | 'intel' | 'map' | 'base' | 'gear' | 'modes' | 'invite';
const NEED: Record<Feature, number> = { cats: 1, rewards: 1, shop: 2, intel: 3, map: 3, invite: 3, base: 4, gear: 5, modes: 5 };
export const FEATURE_NAME: Record<Feature, string> = {
  cats: '🐱 고양이 강화', rewards: '🎁 보상함', shop: '📦 고양이 만나기', intel: '🔍 작전 회의', map: '🗺️ 지도',
  invite: '💌 친구 초대', base: '🏰 우리집', gear: '🎒 장비', modes: '🔥 어려움·무한 모드',
};

export function clearedCount(s: SaveData): number {
  return STAGES.filter((st) => (s.stages[st.id] ?? 0) > 0).length;
}
export function has(s: SaveData, f: Feature): boolean {
  return clearedCount(s) >= NEED[f];
}
/** 새로 열린 기능 (한 번 알려 주면 save.seenFeat 에 기록) */
export function newlyUnlocked(s: SaveData): Feature[] {
  const seen = new Set(s.seenFeat ?? []);
  const out = (Object.keys(NEED) as Feature[]).filter((f) => has(s, f) && !seen.has(f));
  return out;
}
export function markSeen(s: SaveData, fs: Feature[]): void {
  s.seenFeat = [...new Set([...(s.seenFeat ?? []), ...fs])];
}
