// 골판지 상자 뽑기
import { CATS, CAT_BY_ID, type CatDef, type Rarity } from '../data/cats';
import { DUPE_SHARDS } from './progression';
import { SLOTS } from '../data/items';
import { newItem, rollRarity as rollItemRarity } from './items';
import type { Item, SaveData } from './save';

export const PULL_COST = 100;
export const PULL10_COST = 900;
export const RATES: Record<Rarity, number> = { N: 0.5, R: 0.35, SR: 0.12, SSR: 0.03 };

export interface PullResult { def: CatDef; isNew: boolean; shards: number; }

/** 뽑기 대상: 대장을 뺀 고양이 (대장은 바뀔 수 있어서 매번 계산) */
const pool = (): typeof CATS => CATS.filter((c) => !c.hero);

function rollRarity(rng: () => number, minSR: boolean): Rarity {
  let r = rng();
  if (minSR) {
    // 10연차 마지막 칸: SR 이상 확정
    return r < RATES.SSR / (RATES.SSR + RATES.SR) ? 'SSR' : 'SR';
  }
  for (const rar of ['SSR', 'SR', 'R'] as Rarity[]) {
    if (r < RATES[rar]) return rar;
    r -= RATES[rar];
  }
  return 'N';
}

export function pull(save: SaveData, count: 1 | 10, rng: () => number = Math.random, exclude: string[] = []): PullResult[] | null {
  const cost = count === 10 ? PULL10_COST : PULL_COST;
  if (save.tuna < cost) return null;
  save.tuna -= cost;
  const results: PullResult[] = [];
  for (let i = 0; i < count; i++) {
    const rarity = rollRarity(rng, count === 10 && i === 9);
    const all = pool().filter((c) => c.rarity === rarity);
    const kept = all.filter((c) => !exclude.includes(c.id));
    const candidates = kept.length ? kept : all;
    const def = candidates[Math.floor(rng() * candidates.length)];
    const owned = save.cats[def.id];
    if (owned) {
      owned.shards += DUPE_SHARDS;
      results.push({ def, isNew: false, shards: DUPE_SHARDS });
    } else {
      save.cats[def.id] = { level: 1, stars: 1, shards: 0 };
      results.push({ def, isNew: true, shards: 0 });
    }
  }
  save.pulls += count;
  return results;
}

// ───────────── 장비 상자 ─────────────
export const ITEM_BOX_COST = 60;
export const ITEM_BOX10_COST = 540;

export function pullItems(save: SaveData, count: 1 | 10): Item[] | null {
  const cost = count === 10 ? ITEM_BOX10_COST : ITEM_BOX_COST;
  if (save.tuna < cost) return null;
  save.tuna -= cost;
  const best = Math.max(1, ...Object.keys(save.stages).map((id) => Number(id.slice(1))));
  return Array.from({ length: count }, (_, i) => {
    const slot = SLOTS[Math.floor(Math.random() * SLOTS.length)];
    const r = count === 10 && i === 9 ? (Math.random() < 0.2 ? 'SSR' : 'SR') : rollItemRarity(best + 3);
    return newItem(save, slot, r);
  });
}

/** 2단계를 깼는데 아직 한 번도 안 뽑아 본 사람에게 선물 상자를 준다 ('다음 단계'만 누르면 뽑기를 모르고 지나가던 문제) */
export function starterBoxDue(save: SaveData): boolean {
  return !save.starterBox && save.pulls === 0 && (save.stages.s2 ?? 0) > 0;
}

/** 선물 상자: 참치를 쓰지 않고 10마리 (마지막 칸 SR 이상) */
export function claimStarterBox(save: SaveData): PullResult[] | null {
  if (!starterBoxDue(save)) return null;
  save.starterBox = true;
  save.tuna += PULL10_COST;
  // '내일 범이(반달)' 약속을 지키려고 선물 상자에서는 약속한 고양이를 빼고 뽑는다
  return pull(save, 10, Math.random, save.tmrGiftDone ? [] : TMR_GIFT_IDS);
}

// ───────────── 내일 선물: 첫 판을 끝낸 날 '내일 또 오면 범이가 식구가 돼요'를 약속하고, 다음 날 들어오면 준다 (한 번만) ─────────────
export const TMR_GIFT_IDS = ['toyger', 'turkishvan'];
export const TMR_GIFT_TUNA = 300;
/** 줄 고양이: 범이 → (이미 있으면) 반달 → 둘 다 있으면 null (참치) */
export function tmrGiftCat(save: SaveData): CatDef | null {
  const id = TMR_GIFT_IDS.find((x) => !save.cats[x] && CAT_BY_ID[x]);
  return id ? CAT_BY_ID[id] : null;
}
/** 판이 끝날 때: 아직 약속하지 않았으면 오늘 약속한다 */
export function promiseTmrGift(save: SaveData): void {
  if (!save.tmrGiftDone && !save.tmrGift) save.tmrGift = today();
}
/** 오늘 약속했고 내일 받을 차례 (예고를 보여 줄 때) */
export function tmrGiftPending(save: SaveData): boolean {
  return !save.tmrGiftDone && save.tmrGift === today();
}
/** 약속한 날이 지났으니 받을 수 있다 */
export function tmrGiftDue(save: SaveData): boolean {
  return !save.tmrGiftDone && !!save.tmrGift && save.tmrGift !== today();
}
export function claimTmrGift(save: SaveData): { def: CatDef | null; tuna: number } | null {
  if (!tmrGiftDue(save)) return null;
  save.tmrGiftDone = true;
  const def = tmrGiftCat(save);
  if (def) { save.cats[def.id] = { level: 1, stars: 1, shards: 0 }; return { def, tuna: 0 }; }
  save.tuna += TMR_GIFT_TUNA;
  return { def: null, tuna: TMR_GIFT_TUNA };
}

/** 하루 한 번 무료: 고양이 1회 + 장비 1개 */
export function today(): string {
  const d = new Date();
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

export function claimFree(save: SaveData): { cat: PullResult; item: Item } | null {
  if (save.freeDay === today()) return null;
  save.freeDay = today();
  save.tuna += PULL_COST;
  const cat = pull(save, 1)![0];
  const slot = SLOTS[Math.floor(Math.random() * SLOTS.length)];
  const item = newItem(save, slot, rollItemRarity(3));
  return { cat, item };
}
