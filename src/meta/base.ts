// 우리집 방어선 강화 (코인·털실 사용)
import { TURRETS, TURRET_COST, TURRET_MAX, WALL, emptyBase, type BaseState, type TurretId } from '../data/base';
import type { SaveData } from './save';

export function baseOf(s: SaveData): BaseState {
  return (s.base ??= emptyBase());
}

export function wallNext(s: SaveData): (typeof WALL)[number] | null {
  return WALL[baseOf(s).wall + 1] ?? null;
}

export function upWall(s: SaveData): string | null {
  const nx = wallNext(s);
  if (!nx) return '최고 단계예요';
  if (s.coins < nx.coins) return '코인이 모자라요';
  if (s.yarn < nx.yarn) return '털실이 모자라요';
  s.coins -= nx.coins;
  s.yarn -= nx.yarn;
  baseOf(s).wall++;
  return null;
}

export function turretCost(s: SaveData, id: TurretId): { coins: number; yarn: number } | null {
  const lv = baseOf(s)[id];
  return lv >= TURRET_MAX ? null : TURRET_COST[lv];
}

export function upTurret(s: SaveData, id: TurretId): string | null {
  const b = baseOf(s);
  const td = TURRETS.find((x) => x.id === id)!;
  if (b.wall < td.needWall) return `방어선 ${td.needWall}단계가 필요해요`;
  const c = turretCost(s, id);
  if (!c) return '최고 레벨이에요';
  if (s.coins < c.coins) return '코인이 모자라요';
  if (s.yarn < c.yarn) return '털실이 모자라요';
  s.coins -= c.coins;
  s.yarn -= c.yarn;
  b[id]++;
  return null;
}
