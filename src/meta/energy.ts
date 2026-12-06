// 사냥본능(에너지): 시간이 지나면 차고, 전투 한 판에 1씩 쓴다. 광고나 참치캔으로 채울 수 있다.
// - 처음 하는 이용자는 ENERGY.freeUntilCleared 스테이지를 깰 때까지 공짜 (게임에 빠지기 전에 막히지 않게)
// - 게임 포털(CrazyGames)에서는 끔: 포털은 플레이 시간·전면 광고로 수익이 나고, 대기 시간을 싫어한다
// - 이어하기(새로고침 후 복구)·부활은 쓰지 않는다
import { onPortal } from '../portal';
import type { SaveData } from './save';

export const ENERGY = {
  /** 켜기/끄기 */
  enabled: !onPortal,
  /** 최대치 (시간으로 차는 한도) */
  max: 5,
  /** 1 차는 데 걸리는 시간(분) */
  regenMin: 20,
  /** 광고 한 번에 채워 주는 양 */
  adGain: 3,
  /** 참치캔으로 가득 채우는 값 */
  tunaCost: 60,
  /** 광고·참치로는 최대치를 넘어 이만큼까지 쌓을 수 있다 */
  overCap: 10,
  /** 이 수만큼 (보통) 스테이지를 깨기 전에는 공짜 */
  freeUntilCleared: 5,
};

const PERIOD = (): number => ENERGY.regenMin * 60_000;

function cleared(s: SaveData): number {
  return Object.keys(s.stages).filter((k) => /^s\d+$/.test(k) && (s.stages[k] ?? 0) > 0).length;
}

/** 이 이용자에게 사냥본능이 적용되는지 (꺼져 있거나 신규 기간이면 false) */
export function energyActive(s: SaveData): boolean {
  return ENERGY.enabled && !!s.tutorialDone && cleared(s) >= ENERGY.freeUntilCleared;
}

/** 시간으로 찬 만큼 반영 */
function settle(s: SaveData, now = Date.now()): { n: number; at: number } {
  const e = (s.energy ??= { n: ENERGY.max, at: now });
  if (e.n >= ENERGY.max) { e.at = now; return e; }
  if (e.at > now) e.at = now; // 기기 시계가 뒤로 간 경우
  const gained = Math.floor((now - e.at) / PERIOD());
  if (gained > 0) {
    e.n = Math.min(ENERGY.max, e.n + gained);
    e.at = e.n >= ENERGY.max ? now : e.at + gained * PERIOD();
  }
  return e;
}

/** 지금 사냥본능과 다음 1이 차기까지 남은 초 (가득이면 0) */
export function energyNow(s: SaveData): { n: number; max: number; nextSec: number; fullSec: number } {
  const now = Date.now();
  const e = settle(s, now);
  if (e.n >= ENERGY.max) return { n: e.n, max: ENERGY.max, nextSec: 0, fullSec: 0 };
  const next = Math.ceil((e.at + PERIOD() - now) / 1000);
  return { n: e.n, max: ENERGY.max, nextSec: next, fullSec: next + (ENERGY.max - e.n - 1) * ENERGY.regenMin * 60 };
}

/** 전투 시작에 1 쓰기. 모자라면 false (쓰지 않음) */
export function spendEnergy(s: SaveData): boolean {
  if (!energyActive(s)) return true;
  const e = settle(s);
  if (e.n < 1) return false;
  if (e.n >= ENERGY.max) e.at = Date.now(); // 가득 찬 상태에서 쓰면 그때부터 충전 시작
  e.n -= 1;
  return true;
}

/** 광고·참치로 채우기 (최대치를 넘어 overCap까지) */
export function addEnergy(s: SaveData, k: number): void {
  const e = settle(s);
  const wasFull = e.n >= ENERGY.max;
  e.n = Math.min(ENERGY.overCap, e.n + k);
  if (wasFull) e.at = Date.now();
}

/** 참치캔으로 가득 채우기 */
export function refillWithTuna(s: SaveData): boolean {
  if (s.tuna < ENERGY.tunaCost) return false;
  const e = settle(s);
  if (e.n >= ENERGY.max) return false;
  s.tuna -= ENERGY.tunaCost;
  e.n = ENERGY.max;
  e.at = Date.now();
  return true;
}

/** 12:34 / 1:02:03 */
export function fmtWait(sec: number): string {
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), x = sec % 60;
  const mm = String(m).padStart(h ? 2 : 1, '0'), ss = String(x).padStart(2, '0');
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}
