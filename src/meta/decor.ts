// 우리집 꾸미기: 사고, 놓고, 바꾸기
import { DECOR, DECOR_SLOTS, GARLANDS, THEMES, emptyDecor, type DecorCur, type DecorState } from '../data/decor';
import type { SaveData } from './save';

export function decorOf(s: SaveData): DecorState {
  const d = (s.decor ??= emptyDecor());
  while (d.slots.length < DECOR_SLOTS.length) d.slots.push(null);
  return d;
}

function pay(s: SaveData, cost: number, cur: DecorCur): string | null {
  const have = s[cur];
  if (have < cost) return cur === 'coins' ? '코인이 모자라요' : cur === 'yarn' ? '털실이 모자라요' : '참치가 모자라요';
  s[cur] -= cost;
  return null;
}

export function buyTheme(s: SaveData, id: string): string | null {
  const d = decorOf(s);
  const th = THEMES.find((x) => x.id === id);
  if (!th) return '없는 테마';
  if (!d.themes.includes(id)) { const e = pay(s, th.cost, 'coins'); if (e) return e; d.themes.push(id); }
  d.theme = id;
  return null;
}

export function buyGarland(s: SaveData, id: string): string | null {
  const d = decorOf(s);
  const g = GARLANDS.find((x) => x.id === id);
  if (!g) return '없는 장식';
  if (!d.garlands.includes(id)) { const e = pay(s, g.cost, g.cur); if (e) return e; d.garlands.push(id); }
  d.garland = id;
  return null;
}

/** 소품: 없으면 사고, 고른 자리에 놓는다 (이미 다른 자리에 있으면 옮김) */
export function placeDecor(s: SaveData, id: string, slot: number): string | null {
  const d = decorOf(s);
  const it = DECOR.find((x) => x.id === id);
  if (!it) return '없는 소품';
  if (!d.owned.includes(id)) { const e = pay(s, it.cost, it.cur); if (e) return e; d.owned.push(id); }
  const prev = d.slots.indexOf(id);
  if (prev >= 0) d.slots[prev] = null;
  d.slots[slot] = id;
  return null;
}
