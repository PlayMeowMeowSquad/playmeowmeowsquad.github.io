// 강해진 집사를 위한 장치들: 선택형 도전 단계 · 스테이지별 도전 과제 · 주간 도전(전투력 동기화)
import { STAGES, type StageDef } from './stages';

/** 도전 단계 규칙 (누적). index = 단계 */
export const CH_RULES: { icon: string; name: string; desc: string }[] = [
  { icon: '🙂', name: '기본', desc: '규칙 없음' },
  { icon: '✨', name: '엘리트 출몰', desc: '엘리트 적이 2배 자주 나와요' },
  { icon: '💪', name: '튼튼한 적', desc: '적 체력 +20%' },
  { icon: '🔕', name: '비상벨 고장', desc: '집사 비상벨을 쓸 수 없어요' },
  { icon: '🦋', name: '산만한 날', desc: '고양이 딴짓이 훨씬 잦아요' },
  { icon: '🎯', name: '저격쥐 습격', desc: '새총 저격쥐가 자주 섞여 나와요' },
  { icon: '💢', name: '성난 보스', desc: '보스가 처음부터 분노 상태예요' },
  { icon: '🗡️', name: '날카로운 이빨', desc: '적 공격력 +25%' },
  { icon: '😮‍💨', name: '지친 집사', desc: '응원 버튼 대기 시간 2배' },
  { icon: '🛡️', name: '철갑 도적단', desc: '적 체력 +20% 더' },
  { icon: '💨', name: '전력 질주', desc: '적이 20% 빨라요' },
];
export const CH_MAX = CH_RULES.length - 1;
/** 도전 단계마다 보상 +15% */
export const chRewardMul = (lv: number): number => 1 + 0.15 * lv;

// ───────── 스테이지 도전 과제 (실력으로만 깨는 목표) ─────────
export interface FeatStats { thiefSeen: boolean; thiefLost: boolean; rallyUses: number; awakens: number; maxCombo: number; minHp: number; bellUsed: boolean; timeSaved: number; }
export interface FeatDef { id: string; text: string; check: (f: FeatStats) => boolean; }
export const FEATS: FeatDef[] = [
  { id: 'norally', text: '응원 버튼 없이 이기기', check: (f) => f.rallyUses === 0 },
  { id: 'hp80', text: '바리케이드 80% 이상 지키기', check: (f) => f.minHp >= 0.8 },
  { id: 'combo', text: '콤보 40 이상 달성하기', check: (f) => f.maxCombo >= 40 },
  { id: 'thief', text: '츄르 도둑쥐 놓치지 않기', check: (f) => f.thiefSeen && !f.thiefLost },
  { id: 'awaken', text: '딴짓 고양이 2번 각성시키기', check: (f) => f.awakens >= 2 },
  { id: 'nobell', text: '비상벨 없이 체력 절반 이상으로 이기기', check: (f) => !f.bellUsed && f.minHp >= 0.5 },
  { id: 'fast', text: '빨리 감기로 20초 이상 아끼기', check: (f) => f.timeSaved >= 20 },
];
export function featFor(st: StageDef): FeatDef | null {
  if (st.endless || st.weekly) return null;
  const early = ['norally', 'hp80', 'combo'];
  const pool = st.no < 3 ? FEATS.filter((f) => early.includes(f.id)) : st.no < 5 ? FEATS.filter((f) => f.id !== 'fast' && f.id !== 'awaken') : FEATS;
  return pool[(st.no * 5 + (st.hard ? 3 : 0)) % pool.length];
}
export const FEAT_TUNA = 30;

// ───────── 주간 도전 ─────────
/** ISO 주 번호 (예: 2026-W49) */
export function weekKey(d = new Date()): string {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const y = t.getUTCFullYear();
  const wk = Math.ceil(((t.getTime() - Date.UTC(y, 0, 1)) / 86400000 + 1) / 7);
  return `${y}-W${String(wk).padStart(2, '0')}`;
}
function seed(key: string): number { let h = 7; for (const c of key) h = (h * 131 + c.charCodeAt(0)) >>> 0; return h; }
/** 이번 주 도전: 모든 집사가 같은 판 · 같은 규칙 · 같은 고양이 세기 */
export const WEEKLY_SYNC = { level: 15, stars: 3 };
export function weeklyStage(key = weekKey()): StageDef & { chLv: number } {
  const h = seed(key);
  const base = STAGES[7 + (h % 9)]; // 8~16단계 중 하나
  return { ...base, id: 'week', name: `주간 도전 · ${base.name.replace('[보스] ', '')}`, weekly: true, reward: { coins: 0, tuna: 0 }, chLv: 2 + ((h >>> 4) % 4) };
}
/** 점수: 이기면 1만 + 남은 체력 + 콤보 + 처치, 지면 진행률 + 처치 */
export function weeklyScore(r: { victory: boolean; progress: number; kills: number; maxCombo?: number; minHp: number }): number {
  return r.victory ? 10000 + Math.round(r.minHp * 3000) + (r.maxCombo ?? 0) * 5 + r.kills : Math.round(r.progress * 5000) + r.kills;
}
