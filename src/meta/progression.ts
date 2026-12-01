// 레벨업 / 성급(별) 성장 규칙
import { CAT_BY_ID, LEADER_BASE, type CatDef } from '../data/cats';
import { MAX_WEAPON_LV } from '../data/weapons';
import type { OwnedCat, SaveData } from './save';

export const MAX_STARS = MAX_WEAPON_LV;
/** 다음 별로 올리는 데 필요한 조각 (index = 현재 별) */
export const STAR_COST = [0, 10, 20, 40, 60];
/** 중복 획득 시 얻는 조각 */
export const DUPE_SHARDS = 10;

export function levelCap(stars: number): number {
  return 10 + stars * 10; // 1성 20, 5성 60
}

export function levelUpCost(def: CatDef, level: number): number {
  void def; // 등급과 상관없이 같은 비용 (등급은 '희귀함'이지 '강함'이 아니다)
  return Math.round(25 * level);
}

/** 친밀도: 함께 출전할수록 쌓이고, 단계마다 공격력·체력 +3% 와 참치 선물 */
export const BOND_NEED = [0, 30, 80, 160, 280, 450, 700];
export const BOND_MAX = BOND_NEED.length;
export const BOND_STAT = 0.03;
export const BOND_TUNA = 25;
export function bondLevel(exp = 0): { level: number; cur: number; need: number } {
  let lv = 1;
  while (lv < BOND_MAX && exp >= BOND_NEED[lv]) lv++;
  const base = BOND_NEED[lv - 1];
  const next = lv < BOND_MAX ? BOND_NEED[lv] : base;
  return { level: lv, cur: exp - base, need: next - base };
}

export function statMul(o: OwnedCat): number {
  return (1 + 0.12 * (o.level - 1)) * (1 + 0.1 * (o.stars - 1)) * (1 + BOND_STAT * (bondLevel(o.bond).level - 1));
}

export function catStats(def: CatDef, o: OwnedCat): { hp: number; atk: number } {
  const m = statMul(o);
  // 대장은 누구를 골라도 같은 기본 능력치 (개성은 공격 방식과 발도장으로)
  const hp = def.hero ? LEADER_BASE.hp : def.hp;
  const atk = def.hero ? LEADER_BASE.atk : def.atk;
  return { hp: Math.round(hp * m), atk: Math.round(atk * m) };
}

export type GrowResult = { ok: true } | { ok: false; reason: string };

export function canLevelUp(save: SaveData, id: string): GrowResult {
  const o = save.cats[id];
  const def = CAT_BY_ID[id];
  if (!o || !def) return { ok: false, reason: '보유하지 않은 고양이' };
  if (o.level >= levelCap(o.stars)) return { ok: false, reason: `레벨 상한 (별을 올리면 상한 증가)` };
  if (save.coins < levelUpCost(def, o.level)) return { ok: false, reason: '코인 부족' };
  return { ok: true };
}

export function levelUp(save: SaveData, id: string): boolean {
  if (!canLevelUp(save, id).ok) return false;
  const o = save.cats[id];
  save.coins -= levelUpCost(CAT_BY_ID[id], o.level);
  o.level++;
  return true;
}

export function canStarUp(save: SaveData, id: string): GrowResult {
  const o = save.cats[id];
  if (!o) return { ok: false, reason: '보유하지 않은 고양이' };
  if (o.stars >= MAX_STARS) return { ok: false, reason: '최대 성급' };
  if (o.shards < STAR_COST[o.stars]) return { ok: false, reason: '조각 부족' };
  return { ok: true };
}

export function starUp(save: SaveData, id: string): boolean {
  if (!canStarUp(save, id).ok) return false;
  const o = save.cats[id];
  o.shards -= STAR_COST[o.stars];
  o.stars++;
  return true;
}

/** 주인공 '치즈'는 뽑기에 나오지 않으므로 스테이지 클리어 시 조각을 얻는다 */
export const HERO_SHARDS_PER_CLEAR = 3;
