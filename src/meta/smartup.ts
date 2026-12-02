// 원터치 추천 강화: 진화(조각) → 장비 자동 장착 → 코인으로 레벨 업. 참치캔·털실·장비는 쓰지 않는다
import { CATS, CAT_BY_ID, HERO_ID } from '../data/cats';
import { SLOTS } from '../data/items';
import { equip, itemStat } from './items';
import { levelUp, starUp } from './progression';
import type { SaveData } from './save';

export interface SmartPlan { levels: number; stars: number; equips: number; coins: number; cats: string[] }

/** 실제로 적용하고 무엇을 했는지 돌려준다 (dry 이면 사본에서만) */
export function smartUp(s: SaveData, dry = false): SmartPlan {
  const sv: SaveData = dry ? JSON.parse(JSON.stringify(s)) : s;
  const coins0 = sv.coins;
  const touched = new Set<string>();
  let stars = 0, levels = 0, equips = 0;
  for (const c of CATS) { while (sv.cats[c.id] && starUp(sv, c.id)) { stars++; touched.add(c.id); } }
  // 부위마다 가장 좋은 장비 끼우기 (아무것도 사라지지 않음)
  for (const slot of SLOTS) {
    const best = sv.items.filter((i) => i.slot === slot).sort((a, b) => itemStat(b) - itemStat(a))[0];
    if (best && sv.equip[slot] !== best.uid) { equip(sv, best); equips++; }
  }
  // 레벨 업: 대장 + 가장 자주 데려간 고양이 5마리를 고르게
  const others = Object.keys(sv.cats).filter((id) => id !== HERO_ID && CAT_BY_ID[id])
    .sort((a, b) => (sv.cats[b].rec?.n ?? 0) - (sv.cats[a].rec?.n ?? 0) || sv.cats[b].level - sv.cats[a].level).slice(0, 5);
  const core = [HERO_ID, ...others];
  for (let guard = 0; guard < 2000; guard++) {
    const ids = core.slice().sort((a, b) => sv.cats[a].level - (a === HERO_ID ? 1 : 0) - (sv.cats[b].level - (b === HERO_ID ? 1 : 0)));
    let did = false;
    for (const id of ids) if (levelUp(sv, id)) { did = true; levels++; touched.add(id); break; }
    if (!did) break;
  }
  return { levels, stars, equips, coins: coins0 - sv.coins, cats: [...touched] };
}
export function smartCount(s: SaveData): number {
  const p = smartUp(s, true);
  return p.levels + p.stars + p.equips;
}
