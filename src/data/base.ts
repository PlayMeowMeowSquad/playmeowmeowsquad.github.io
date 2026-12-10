// 우리집 방어선: 바리케이드를 고양이 물건으로 꾸미고, 장난감 포탑을 단다 (전투 밖에서 영구 강화)

export interface WallTier { name: string; desc: string; hp: number; coins: number; yarn: number; }
/** 방어선 단계 (index = 단계). hp = 바리케이드 최대 체력 보너스 */
export const WALL: WallTier[] = [
  { name: '쿠션 바리케이드', desc: '쿠션과 상자를 쌓은 임시 방어선', hp: 0, coins: 0, yarn: 0 },
  { name: '골판지 성벽', desc: '튼튼한 골판지 상자로 벽을 세웠어요', hp: 0.1, coins: 600, yarn: 10 },
  { name: '스크래처 방벽', desc: '스크래처를 덧대 발톱 자국도 끄떡없어요', hp: 0.2, coins: 1600, yarn: 25 },
  { name: '캣타워 요새', desc: '양쪽에 캣타워 망루가 섰어요', hp: 0.32, coins: 3800, yarn: 50 },
  { name: '2층 캣타워 성', desc: '해먹 다리로 이어진 2층 성벽', hp: 0.46, coins: 7500, yarn: 90 },
  { name: '캣타워 왕궁', desc: '깃발이 펄럭이는 냥냥 왕궁!', hp: 0.62, coins: 13000, yarn: 140 },
];

export type TurretId = 'spray' | 'ball' | 'feather';
export interface TurretDef {
  id: TurretId; name: string; icon: string; desc: string;
  /** 필요한 방어선 단계 */
  needWall: number;
  /** 공격 간격(초) / 대장 공격력 대비 피해 배율 */
  every: number; dmgK: number;
  /** 놓이는 자리 (화면 가로 비율) */
  x: number;
}
export const TURRETS: TurretDef[] = [
  { id: 'spray', name: '에프킬라 분사기', icon: '🧴', desc: '벽 앞으로 몰려온 적에게 칙칙! 벌레는 두 배로 아파요', needWall: 1, every: 4, dmgK: 1.1, x: 0.14 },
  { id: 'ball', name: '테니스공 발사기', icon: '🎾', desc: '가장 튼튼한 적에게 공을 퐁퐁 쏴요', needWall: 2, every: 1.5, dmgK: 0.9, x: 0.86 },
  { id: 'feather', name: '깃털 낚싯대 포탑', icon: '🎣', desc: '적이 몰린 곳을 깃털로 홀려 느리게 만들어요', needWall: 3, every: 5, dmgK: 0.6, x: 0.5 },
];
export const TURRET_MAX = 5;
/** 포탑 레벨업 비용 (index = 현재 레벨) */
export const TURRET_COST: { coins: number; yarn: number }[] = [
  { coins: 800, yarn: 10 }, { coins: 1800, yarn: 20 }, { coins: 3500, yarn: 35 }, { coins: 6500, yarn: 60 }, { coins: 11000, yarn: 100 },
];
/** 포탑 레벨당 피해 배율 */
export const turretMul = (lv: number): number => (lv <= 0 ? 0 : 1 + 0.35 * (lv - 1));

/** 벌레 종류 (에프킬라 추가 피해) */
export const BUGS = new Set(['ant', 'roach', 'mosquito', 'fly', 'wasp', 'spider', 'centipede', 'beetle', 'roachgen', 'slug',
  'ladybug', 'grasshopper', 'flea', 'pillbug', 'snail', 'earwig', 'moth', 'bee', 'scorpion', 'antcart', 'firefly']);

export interface BaseState { wall: number; spray: number; ball: number; feather: number; }
export const emptyBase = (): BaseState => ({ wall: 0, spray: 0, ball: 0, feather: 0 });
