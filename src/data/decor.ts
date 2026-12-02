// 우리집 꾸미기: 기능 없이 예쁘게! (테마 색, 소품, 전구줄, 문패) — 소품을 모을수록 낮잠 보상이 조금 늘어요

export interface DecorTheme { id: string; name: string; wall: string; trim: string; glow: string; cost: number; }
export const THEMES: DecorTheme[] = [
  { id: 'wood', name: '포근한 원목', wall: '#e8c79a', trim: '#b98a55', glow: 'rgba(255,230,180,0)', cost: 0 },
  { id: 'sakura', name: '벚꽃 핑크', wall: '#ffd1e0', trim: '#ff8fb4', glow: 'rgba(255,170,200,0.28)', cost: 1200 },
  { id: 'mint', name: '민트 초코', wall: '#c9f0e0', trim: '#6b4a3a', glow: 'rgba(150,240,210,0.26)', cost: 1200 },
  { id: 'sky', name: '하늘 구름', wall: '#d6ecff', trim: '#7fb7f0', glow: 'rgba(170,215,255,0.28)', cost: 1500 },
  { id: 'night', name: '별밤', wall: '#3d3a6b', trim: '#ffd84d', glow: 'rgba(120,110,220,0.3)', cost: 2500 },
  { id: 'gold', name: '황금 왕궁', wall: '#ffe7a0', trim: '#d9a520', glow: 'rgba(255,215,90,0.32)', cost: 5000 },
];

export type DecorCur = 'coins' | 'yarn' | 'tuna';
export interface DecorItem { id: string; name: string; icon: string; cost: number; cur: DecorCur; }
/** 벽 위 자리에 올리는 소품 */
export const DECOR: DecorItem[] = [
  { id: 'plant', name: '몬스테라 화분', icon: '🪴', cost: 400, cur: 'coins' },
  { id: 'tulip', name: '튤립 화분', icon: '🌷', cost: 400, cur: 'coins' },
  { id: 'sunflower', name: '해바라기', icon: '🌻', cost: 500, cur: 'coins' },
  { id: 'ribbon', name: '큰 리본', icon: '🎀', cost: 600, cur: 'coins' },
  { id: 'yarnball', name: '털실 바구니', icon: '🧶', cost: 15, cur: 'yarn' },
  { id: 'fish', name: '생선 모빌', icon: '🐟', cost: 800, cur: 'coins' },
  { id: 'balloon', name: '풍선', icon: '🎈', cost: 700, cur: 'coins' },
  { id: 'teddy', name: '곰돌이 인형', icon: '🧸', cost: 1200, cur: 'coins' },
  { id: 'lamp', name: '고양이 무드등', icon: '🏮', cost: 30, cur: 'yarn' },
  { id: 'cake', name: '생일 케이크', icon: '🎂', cost: 60, cur: 'tuna' },
  { id: 'crown', name: '왕관 장식', icon: '👑', cost: 120, cur: 'tuna' },
  { id: 'castle', name: '미니 성 모형', icon: '🏰', cost: 150, cur: 'tuna' },
  { id: 'catbed', name: '라탄 숨숨 침대', icon: '🧺', cost: 45, cur: 'yarn' },
];
/** 벽 전체에 거는 장식 */
export interface Garland { id: string; name: string; icon: string; cost: number; cur: DecorCur; colors: string[]; }
export const GARLANDS: Garland[] = [
  { id: 'none', name: '없음', icon: '－', cost: 0, cur: 'coins', colors: [] },
  { id: 'lights', name: '알전구 줄', icon: '💡', cost: 900, cur: 'coins', colors: ['#ffe27a', '#ff9ac0', '#9fd8ff', '#b6f09c'] },
  { id: 'flags', name: '삼각 깃발', icon: '🚩', cost: 900, cur: 'coins', colors: ['#ff8fb4', '#ffd84d', '#8fd0ff', '#b8a2ff'] },
  { id: 'hearts', name: '하트 줄', icon: '💗', cost: 40, cur: 'yarn', colors: ['#ff6f9f', '#ffb3cf'] },
];

/** 소품 자리 (화면 가로 비율) */
export const DECOR_SLOTS = [0.06, 0.28, 0.4, 0.6, 0.72, 0.94];

export interface DecorState { theme: string; themes: string[]; owned: string[]; slots: (string | null)[]; garland: string; garlands: string[]; plate: string; }
export const emptyDecor = (): DecorState => ({ theme: 'wood', themes: ['wood'], owned: [], slots: DECOR_SLOTS.map(() => null), garland: 'none', garlands: ['none'], plate: '' });

/** 꾸미기 점수: 모은 소품·테마·장식 수 → 낮잠 보상 +1%씩 (최대 +20%) */
export function decorScore(d?: DecorState): number {
  if (!d) return 0;
  return d.owned.length + (d.themes.length - 1) + (d.garlands.length - 1);
}
export const napDecorBonus = (d?: DecorState): number => Math.min(0.2, decorScore(d) * 0.01);
