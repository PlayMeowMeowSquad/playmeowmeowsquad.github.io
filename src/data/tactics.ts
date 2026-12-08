// 전략 요소: 적이 몰려오는 길(레인) · 진형 · 오늘의 날씨/사건 · 적 계열 상성
import { BUGS } from './base';
import type { EnemyDef } from './enemies';
import type { StageDef } from './stages';

// ───────── 레인 & 진형 ─────────
export type Lane = 'wide' | 'left' | 'right' | 'center' | 'split';
export const LANE_INFO: Record<Lane, { name: string; icon: string; desc: string }> = {
  wide: { name: '사방에서', icon: '↔️', desc: '적이 골고루 퍼져서 와요' },
  left: { name: '왼쪽 집중', icon: '⬅️', desc: '적이 주로 왼쪽으로 몰려와요' },
  right: { name: '오른쪽 집중', icon: '➡️', desc: '적이 주로 오른쪽으로 몰려와요' },
  center: { name: '가운데 돌파', icon: '⬇️', desc: '적이 가운데로 파고들어요' },
  split: { name: '양쪽 협공', icon: '↙️↘️', desc: '적이 양 끝으로 갈라져 와요' },
};
/** 스테이지 번호로 정해지는 적의 길 (1~2판은 고르게) */
export function stageLane(st: StageDef): Lane {
  if (st.endless || st.no <= 2) return 'wide';
  const order: Lane[] = ['left', 'center', 'right', 'split', 'wide'];
  return order[(st.no + (st.hard ? 2 : 0)) % order.length];
}
/** 레인에 맞춰 적이 나타날 가로 위치 (0~1) */
export function laneFrac(lane: Lane): number {
  const r = Math.random();
  switch (lane) {
    case 'left': return Math.pow(r, 1.9) * 0.95;
    case 'right': return 1 - Math.pow(r, 1.9) * 0.95;
    case 'center': return 0.5 + (r - 0.5) * 0.55;
    case 'split': return r < 0.5 ? Math.pow(r * 2, 1.6) * 0.35 : 1 - Math.pow((r - 0.5) * 2, 1.6) * 0.35;
    default: return r;
  }
}

export type Formation = 'wide' | 'left' | 'center' | 'right';
export const FORMATIONS: { id: Formation; name: string; icon: string; desc: string; best: Lane[] }[] = [
  { id: 'wide', name: '넓게 펼치기', icon: '↔️', desc: '고르게 서서 어디든 무난 (보너스 없음)', best: ['wide', 'split'] },
  { id: 'left', name: '왼쪽 진형', icon: '⬅️', desc: '왼쪽에 모여 왼쪽 적을 집중 공격', best: ['left'] },
  { id: 'center', name: '가운데 진형', icon: '⬇️', desc: '가운데를 단단히 막아요', best: ['center'] },
  { id: 'right', name: '오른쪽 진형', icon: '➡️', desc: '오른쪽에 모여 오른쪽 적을 집중 공격', best: ['right'] },
];
/** 진형에 따른 고양이 자리 (frac 0~1 → 화면 가로 비율) */
export function formationX(f: Formation, frac: number): number {
  switch (f) {
    case 'left': return 0.08 + frac * 0.55;
    case 'right': return 0.37 + frac * 0.55;
    case 'center': return 0.22 + frac * 0.56;
    default: return frac;
  }
}
/** 한쪽으로 모인 진형일 때, 자기 앞(가로 140px 안)의 적에게 주는 추가 피해 (넓게 펼치면 없음) */
export const ZONE_BONUS = 0.25;
export const ZONE_RANGE = 140;

// ───────── 오늘의 날씨/사건 ─────────
export type WeatherId = 'clear' | 'rain' | 'blackout' | 'cleaning' | 'fishparty' | 'windy' | 'festival';
export interface Weather { id: WeatherId; name: string; icon: string; desc: string; }
export const WEATHERS: Record<WeatherId, Weather> = {
  clear: { id: 'clear', name: '맑음', icon: '☀️', desc: '특별한 일 없는 평화로운 날' },
  rain: { id: 'rain', name: '장마', icon: '🌧️', desc: '적 이동 -15% · 벌레가 더 많이 나와요' },
  blackout: { id: 'blackout', name: '정전', icon: '🌙', desc: '위쪽이 어두워 잘 안 보여요 · 적 체력 -10%' },
  cleaning: { id: 'cleaning', name: '대청소 날', icon: '🧹', desc: '로봇청소기가 두 배로 자주 출동해요' },
  fishparty: { id: 'fishparty', name: '생선 파티', icon: '🐟', desc: '고양이가 딴짓을 자주 해요 · 코인 +30%' },
  windy: { id: 'windy', name: '강풍', icon: '💨', desc: '날아다니는 적이 30% 빨라요 · 경험치 +15%' },
  festival: { id: 'festival', name: '냥냥 축제', icon: '🎉', desc: '경험치 +25% · 적도 조금 더 많아요' },
};
/** 날짜+스테이지로 정해지는 오늘의 날씨 (하루 동안은 같다 → 미리 보고 준비) */
export function stageWeather(st: StageDef, day: string): Weather {
  if (st.no <= 2 && !st.endless) return WEATHERS.clear;
  let h = 0;
  for (const ch of `${day}:${st.id}`) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const pool: WeatherId[] = ['clear', 'clear', 'rain', 'blackout', 'cleaning', 'fishparty', 'windy', 'festival'];
  return WEATHERS[pool[h % pool.length]];
}

// ───────── 적 계열 상성 ─────────
export type Family = 'bug' | 'beast' | 'flyer' | 'heavy';
export const FAMILY_INFO: Record<Family, { name: string; icon: string }> = {
  bug: { name: '벌레', icon: '🐞' },
  beast: { name: '쥐·짐승', icon: '🐭' },
  flyer: { name: '날짐승', icon: '🕊️' },
  heavy: { name: '단단한 적·보스', icon: '🛡️' },
};
export function familyOf(d: EnemyDef): Family {
  if (d.boss || d.armor) return 'heavy';
  if (d.flying) return 'flyer';
  if (BUGS.has(d.id)) return 'bug';
  return 'beast';
}
/** 고양이별 강한 상대 (+30% 피해) */
export const CAT_VS: Record<string, Family> = {
  huindungi: 'bug', chaos: 'bug', cheesetabby: 'bug', abyssinian: 'bug', sphynx: 'bug',
  godeungeo: 'beast', samsaek: 'beast', scottish: 'beast', cow: 'beast', americanshort: 'beast',
  russianblue: 'flyer', persian: 'flyer', siamese: 'flyer', norwegian: 'flyer', ragdoll: 'flyer',
  tuxedo: 'heavy', munchkin: 'heavy', mainecoon: 'heavy', bengal: 'heavy',
  havana: 'heavy', pixiebob: 'heavy', burmilla: 'heavy', lioncut: 'beast',
  mau: 'flyer', bobtail: 'beast', devon: 'beast', toyger: 'beast', turkishvan: 'bug', manx: 'bug', mustache: 'bug', snowshoe: 'bug',
  britgold: 'bug', himalayan: 'beast', whitemackerel: 'beast', curl: 'flyer', lykoi: 'beast', bombay: 'flyer',
};
export const VS_BONUS = 0.3;
