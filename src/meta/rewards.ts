import { HERO_ID } from '../data/cats';
import { STAGES, type StageDef } from '../data/stages';
import type { BattleResult } from '../game';
import { bonuses, playerLevel, randomItem } from './items';
import { BOND_TUNA, HERO_SHARDS_PER_CLEAR, bondLevel } from './progression';
import { CAT_BY_ID } from '../data/cats';
import { FEAT_TUNA, chRewardMul, weekKey, weeklyScore } from '../data/challenge';
import type { Item, SaveData } from './save';

export interface Reward {
  coins: number; tuna: number; yarn: number; exp: number; heroShards: number;
  firstClear: boolean; newStars: number; items: Item[];
  discovered: number;
  /** 집사 레벨이 올랐으면 [이전, 이후] */
  levelUp: [number, number] | null;
  levelTuna: number;
  /** 무한 모드: 이번 웨이브와 최고 기록 갱신 여부 */
  wave?: number;
  newBest?: boolean;
  /** 도전 과제 달성 참치 · 주간 도전 점수 */
  featTuna?: number;
  weekly?: { score: number; best: number; newBest: boolean; firstWin: boolean };
  /** 친밀도 단계가 오른 고양이 [이름, 새 단계] */
  bondUps?: [string, number][];
  bondTuna?: number;
}

export const DISCOVER_TUNA = 10;

export function isUnlocked(save: SaveData, stage: StageDef): boolean {
  if (stage.hard) {
    // 어려움: 같은 스테이지 보통을 깼고, 이전 스테이지 어려움도 깼어야 함
    const base = STAGES[stage.no - 1];
    if ((save.stages[base.id] ?? 0) <= 0) return false;
    return stage.no === 1 || (save.stages[`${STAGES[stage.no - 2].id}h`] ?? 0) > 0;
  }
  if (stage.no === 1) return true;
  const prev = STAGES[stage.no - 2];
  return (save.stages[prev.id] ?? 0) > 0;
}

/** 출전한 고양이에게 친밀도: 합류 +8, 이기면 +4, 가장 많이 때린 고양이 +6 */
function grantBond(save: SaveData, res: BattleResult): { bondUps: [string, number][]; bondTuna: number } {
  const ups: [string, number][] = [];
  let tuna = 0;
  for (const id of res.joined ?? []) {
    const o = save.cats[id];
    if (!o) continue;
    const r = (o.rec ??= { n: 0, w: 0, dmg: 0, best: 0, mvp: 0 });
    const d = res.dealt?.[id] ?? 0;
    r.n++;
    if (res.victory) r.w++;
    r.dmg += d;
    r.best = Math.max(r.best, d);
    if (id === res.mvp) r.mvp++;
    const before = bondLevel(o.bond).level;
    o.bond = (o.bond ?? 0) + 8 + (res.victory ? 4 : 0) + (id === res.mvp ? 6 : 0);
    const after = bondLevel(o.bond).level;
    if (after > before) { ups.push([CAT_BY_ID[id]?.name ?? id, after]); tuna += BOND_TUNA * (after - before); }
  }
  save.tuna += tuna;
  return { bondUps: ups, bondTuna: tuna };
}

export function applyResult(save: SaveData, stage: StageDef, res: BattleResult): Reward {
  const coinMul = 1 + bonuses(save).coin;
  const exp = Math.round(10 + res.kills * 0.3 + (res.victory ? 20 + stage.no * 5 : 0));
  const lvBefore = playerLevel(save.exp).level;
  save.exp += exp;
  const lvAfter = playerLevel(save.exp).level;
  const levelUp: [number, number] | null = lvAfter > lvBefore ? [lvBefore, lvAfter] : null;
  let levelTuna = 0;
  for (let l = lvBefore + 1; l <= lvAfter; l++) levelTuna += 30 + l * 10;
  save.tuna += levelTuna;
  const newSeen = res.discovered.filter((k) => !save.seen.includes(k));
  save.seen.push(...newSeen);
  save.tuna += newSeen.length * DISCOVER_TUNA;
  const bond = grantBond(save, res);
  const extra = { discovered: newSeen.length, levelUp, levelTuna, ...bond };
  if (stage.endless) {
    // 무한 모드: 버틴 웨이브만큼 보상, 최고 기록을 넘으면 참치 보너스
    // 체크포인트에서 시작했으면 '직접 버틴 웨이브'만큼만 기본 보상 (지옥 무한은 1.6배)
    const wave = res.wave ?? 1;
    const played = Math.max(1, wave - (res.startWave ?? 1) + 1);
    const hk = res.hell ? 1.6 : 1;
    const best = (res.hell ? save.endlessHellBest : save.endlessBest) ?? 0;
    const newBest = wave > best;
    const coins = Math.round((120 * played + 40 * wave) * hk * coinMul) + (res.bonusCoins ?? 0);
    const tuna = Math.round(6 * played * hk) + (newBest ? Math.round(30 * (wave - best) * hk) : 0);
    const yarn = Math.round(2 * played * hk);
    save.coins += coins;
    save.tuna += tuna;
    save.yarn += yarn;
    if (newBest) { if (res.hell) save.endlessHellBest = wave; else save.endlessBest = wave; }
    return { coins, tuna, yarn, exp, heroShards: 0, firstClear: false, newStars: 0, items: [], ...extra, wave, newBest };
  }
  if (stage.weekly) {
    // 주간 도전: 점수 기록 + 이번 주 첫 승리 보상 (스테이지 기록에는 남기지 않음)
    const wk = weekKey();
    if (save.weekly?.week !== wk) save.weekly = { week: wk, best: 0, rewarded: false };
    const score = weeklyScore({ victory: res.victory, progress: res.progress, kills: res.kills, maxCombo: res.maxCombo, minHp: res.minHp ?? 0 });
    const newBest = score > save.weekly.best;
    if (newBest) save.weekly.best = score;
    const firstWin = res.victory && !save.weekly.rewarded;
    if (firstWin) save.weekly.rewarded = true;
    const coins = Math.round((res.victory ? 800 : 150) * coinMul) + (res.bonusCoins ?? 0);
    const tuna = firstWin ? 150 : 0;
    const yarn = res.victory ? 15 : 3;
    save.coins += coins; save.tuna += tuna; save.yarn += yarn;
    return { coins, tuna, yarn, exp, heroShards: 0, firstClear: false, newStars: 0, items: [], ...extra, weekly: { score, best: save.weekly.best, newBest, firstWin } };
  }
  const prevStars = save.stages[stage.id] ?? 0;
  const bonus = res.bonusCoins ?? 0; // 황금쥐 코인 (아래 coins에 포함)
  if (!res.victory) {
    const coins = Math.round(stage.reward.coins * 0.2 * res.progress * coinMul) + bonus;
    const yarn = Math.round(res.progress * 3);
    save.coins += coins;
    save.yarn += yarn;
    return { coins, tuna: 0, yarn, exp, heroShards: 0, firstClear: false, newStars: 0, items: [], ...extra };
  }
  const firstClear = prevStars === 0;
  const newStars = Math.max(0, res.stars - prevStars);
  const chMul = chRewardMul(res.challenge ?? 0);
  const coins = Math.round((firstClear ? stage.reward.coins : stage.reward.coins * 0.4) * coinMul * (res.thiefLost ? 0.85 : 1) * chMul) + bonus;
  // 도전 과제: 처음 달성하면 참치
  const feats = (save.feats ??= {});
  const featTuna = res.featDone && res.feat && !feats[stage.id] ? FEAT_TUNA * (stage.hard ? 2 : 1) : 0;
  if (featTuna) feats[stage.id] = true;
  if ((res.challenge ?? 0) > 0) { const cb = (save.chBest ??= {}); cb[stage.id] = Math.max(cb[stage.id] ?? 0, res.challenge ?? 0); }
  const tuna = Math.round(((firstClear ? stage.reward.tuna : 0) + newStars * 20) * chMul) + featTuna + Math.round(10 * (res.challenge ?? 0));
  const yarn = 3 + stage.no + res.stars;
  const heroShards = HERO_SHARDS_PER_CLEAR;
  save.coins += coins;
  save.tuna += tuna;
  save.yarn += yarn;
  save.cats[HERO_ID].shards += heroShards;
  save.stages[stage.id] = Math.max(prevStars, res.stars);
  // 장비 드롭: 1개 + 별 3개면 1개 더 + 첫 클리어 1개 더
  const n = 1 + (res.stars >= 3 ? 1 : 0) + (firstClear ? 1 : 0);
  const items = Array.from({ length: n }, () => randomItem(save, stage.no + (stage.hard ? 6 : 0)));
  return { coins, tuna, yarn, exp, heroShards, firstClear, newStars, items, ...extra, featTuna };
}
