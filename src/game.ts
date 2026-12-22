// 세로형 서바이버 디펜스 전투 시뮬레이션 (렌더링과 분리)
import { CAT_BY_ID, HERO_ID, type CatDef } from './data/cats';
import { synergyState, type ActiveSynergy, type SynergyId } from './data/synergy';
import { CONFIG } from './data/config';
import { BATTLE_LINES, JOIN_LINES, RALLY_LINE } from './data/lines';
import { ENEMIES, type EnemyDef, type EnemyKind } from './data/enemies';
import { HELL_GROWTH, WAVE_BOSSES, WAVE_GROWTH, WAVE_MIX, WAVE_SEC, type Mix, type StageDef } from './data/stages';
import { GENERIC, applyMods, rally, type GenericCard, type WeaponDef, type WeaponFx, type WeaponParams } from './data/weapons';
import type { Bonus } from './meta/items';
import { bondLevel, catStats } from './meta/progression';
import type { DecorState } from './data/decor';
import { featFor, type FeatDef } from './data/challenge';
import { AWAKEN_WINDOW, traitOf, type TraitDef, type TraitId } from './data/traits';
import { CAT_VS, VS_BONUS, WEATHERS, ZONE_BONUS, ZONE_RANGE, familyOf, formationX, laneFrac, stageLane, type Formation, type Lane, type Weather } from './data/tactics';
import { BUGS, TURRETS, WALL, emptyBase, turretMul, type BaseState, type TurretId } from './data/base';
import type { OwnedCat } from './meta/save';

const W = CONFIG.width;
/** 많은 수의 약한 적 = 무리 느낌. 보스는 제외 */
const HORDE = { hp: 0.3, atk: 0.35 };

export interface Enemy {
  /** 대결 모드: 상대 진영 쥐를 칠 수 있게 세운 허수아비 (스스로 움직이거나 분열하지 않는다) */
  ghost?: boolean;
  uid: number;
  def: EnemyDef;
  x: number;
  y: number;
  baseX: number;
  hp: number;
  maxHp: number;
  atk: number;
  atkTimer: number;
  attacking: boolean;
  slowT: number;
  slowAmt: number;
  stunT: number;
  hitFlash: number;
  animT: number;
  dead: boolean;
  deathT: number;
  summonT?: number;
  meteorT?: number;
  fleeT?: number;
  /** 엘리트: 보호막 · 투명 · 분열 · 순간이동 */
  elite?: EliteKind;
  shield?: number;
  invis?: boolean;
  cycT?: number;
  /** 옆 쥐구멍에서 나올 때 가로 속도 / 천장에서 실 타고 내려올 목표 높이 / 땅굴로 오는 일반 적 */
  vx?: number;
  dropTo?: number;
  dig?: boolean;
  /** 저격쥐 조준 중: 노리는 고양이 칸 · 경과 시간 */
  aim?: { slot: number; t: number } | null;
  /** 보스 분노(체력 절반 아래): 빨라지고 공격·소환이 잦아짐 */
  rage?: boolean;
  /** 보스 돌진·도약 중 (wind: 기 모으기 → go: 달려들기/뛰어들기) */
  charge?: { kind: 'run' | 'leap'; phase: 'wind' | 'go'; t: number; y0: number };
  /** 보스가 위에 묶여 있던 시간 (돌진 타이머) · 돌진 횟수 · 도약 높이(그리기용) */
  chargeT?: number;
  chargeN?: number;
  jumpH?: number;
  /** 땅속 (공격 불가) */
  burrowed?: boolean;
  /** 맞고 뒤로 밀려나는 속도 (px/s, 점점 줄어듦) */
  kbV?: number;
  /** 몇 마리 몫인지 (후반엔 1보다 큼: 경험치·처치 수도 그만큼) */
  worth?: number;
  /** 새 도적단 특수 움직임: 특수 포즈 남은 시간 · 다음 기술까지 · 지금 동작과 경과 · 지그재그 속도 · 공격 횟수 · 꼬리 뗌 · 급강하 끝 */
  act?: number;
  actCd?: number;
  mv?: 'wind' | 'go' | 'air' | 'roll' | 'hide' | 'smoke' | 'side' | 'hover' | 'glow';
  mvT?: number;
  mvY?: number;
  bvx?: number;
  hits?: number;
  tail?: boolean;
  dived?: boolean;
  /** 새 고양이 효과: 방어력 없음 · 겁먹음 · 잠듦(+첫 타 추가 피해) · 공격력 약화 · 표식 · 뽁뽁이 */
  shredT?: number;
  fearT?: number;
  sleepT?: number;
  sleepMark?: number;
  weakT?: number;
  weakAmt?: number;
  markT?: number;
  markAmt?: number;
  pop?: { dmg: number; r: number; src: number; t: number } | null;
}

export interface Member {
  slot: number;
  def: CatDef;
  owned: OwnedCat;
  /** 체험 고양이 (보유하지 않음) */
  guest?: boolean;
  weapon: WeaponDef;
  /** 전투 중 스킬 레벨 (0 = 아직 합류 안 함) */
  level: number;
  /** 고른 갈래형 강화 */
  picks: Record<string, number>;
  joinOrder: number;
  targetX: number;
  /** 합류 등장 연출 남은 시간 */
  enterT: number;
  power: number;
  /** 스킬 각성 (갈래 강화를 다 찍으면 열림) */
  evolved?: boolean;
  /** 지원형 고양이의 보조 공격 타이머 */
  sideT?: number;
  /** 대장 전용 공격 타이머 */
  stampT?: number;
  /** 필살기(폭주) 쿨타임 남은 시간 / 폭주 남은 시간 */
  ultCd: number;
  ultT: number;
  timer: number;
  x: number;
  y: number;
  swing: number;
  wakeFx: number;
  /** 이번 전투에서 준 피해 */
  dealt: number;
  speech: { text: string; t: number } | null;
  /** 돌발 상황: 나비 쫓기·졸음·간식 냄새 (그동안 공격을 쉰다. 톡 누르면 정신 차림) */
  mishap?: { kind: MishapKind; t: number; dur: number } | null;
  /** 고양이 체력: 원거리 적에게 맞으면 줄고, 0이 되면 후퇴(대장은 잠깐 기절) */
  hp: number;
  maxHp: number;
  /** 후퇴한 뒤 다시 부를 수 있는 시각 / 대장 기절 남은 시간 */
  backAt?: number;
  knockT?: number;
  hitT?: number;
  /** 거미줄에 묶임 (톡 눌러 풀기) */
  webT?: number;
  /** 성격 · 각성 남은 시간 · 감정 말풍선 */
  trait?: TraitDef;
  awakeT?: number;
  emo?: { id: string; t: number } | null;
  lastHitAt?: number;
  /** 라이언컷: 이번 전투에서 쌓은 갈기 */
  stacks?: number;
}

export interface Shot {
  kind: 'bolt' | 'roll' | 'web' | 'lob' | 'boomer' | 'vacuum' | 'kitten';
  /** 맞으면 갈라지는 조각 수 / 새끼 호랑이가 더 물 수 있는 횟수 */
  split?: number; bites?: number;
  /** 캣휠: 굴러간 거리(차징), 처음 크기 */
  travel?: number; r0?: number;
  sx?: number; sy?: number; tx?: number; ty?: number; age?: number; dur?: number; back?: boolean; range?: number;
  x: number; y: number; vx: number; vy: number;
  dmg: number; radius: number; pierce: number;
  color: string; crit: boolean;
  hit: Set<number>;
  /** 캣휠: 적별로 맞힌 횟수 (같은 적을 무한히 갈지 않게) */
  hitN?: Map<number, number>;
  tick: number;
  done: boolean;
  spin: number;
  style?: WeaponFx;
  /** 적 탄 모양 */
  eshot?: 'web' | 'tongue' | 'meteor' | 'pebble' | 'acorn' | 'poison' | 'cork';
  /** 고양이를 노린 적 탄: 목표 고양이 칸과 도착 지점 · 고양이 최대 체력 대비 피해 */
  tcat?: number;
  pct?: number;
  ty2?: number;
  src: number;
  trail?: { x: number; y: number }[];
}

export type FxKind = 'beam' | 'slam' | 'quake' | 'snipe' | 'dash' | 'heal' | 'thorns' | 'spark' | 'boom' | 'poof' | 'zap' | 'pounce' | 'spray' | 'shield' | 'feather' | 'dirt' | 'coins' | 'ring' | 'slime' | 'stamp' | 'icon' | 'gust' | 'lullaby';
export interface ZapPoint { x: number; y: number; }
export interface Fx { kind: FxKind; x: number; y: number; x2?: number; y2?: number; r: number; t: number; life: number; color: string; style?: WeaponFx; pts?: ZapPoint[]; ang?: number; img?: string; }
export interface Mine { x: number; y: number; r: number; dmg: number; src: number; t: number; seed: number; }

export interface Field { x: number; y: number; r: number; t: number; life: number; slow: number; dmg: number; tick: number; sx: number; sy: number; src: number;
  /** pull: 소용돌이(빨아들이고 끝에 펑) · burn: 바리케이드 앞 가로 장판 (r = 띠 두께의 절반) */
  kind?: 'pull' | 'burn'; }
export interface PendingSlam { x: number; y: number; r: number; delay: number; dmg: number; knock: number; src: number; execute?: number; pounce?: boolean; }

export interface Decal { x: number; y: number; r: number; color: string; t: number; seed: number; }

export interface FloatText { x: number; y: number; text: string; color: string; t: number; size: number; }
export interface Particle { x: number; y: number; vx: number; vy: number; t: number; life: number; color: string; r: number; }

export type Card =
  | { type: 'new'; slot: number }
  | { type: 'mod'; slot: number; mod: string; next: number }
  | { type: 'evolve'; slot: number }
  | { type: 'generic'; id: GenericCard };

export type Phase = 'playing' | 'victory' | 'defeat';
export interface BattleResult { victory: boolean; stars: number; kills: number; time: number; progress: number; discovered: string[]; bonusCoins?: number; challenge?: number; feat?: string; featDone?: boolean; minHp?: number; comeback?: boolean; awakens?: number; startWave?: number; hell?: boolean; heat?: number; maxCombo?: number; ffCoins?: number; thiefLost?: boolean; wave?: number; joined?: string[]; mvp?: string; dealt?: Record<string, number>; }

/** 필살기: 쿨타임(초), 폭주 지속(초), 공격 속도 배율, 피해 배율 */
export const ULT_CD = 32;
export const ULT_DUR = 4;
const ULT_RATE = 2.2;
const ULT_DMG = 1.3;
/** 기본 게임 속도: 예전 2배속을 지금의 1배속으로 */
const TIME_SCALE = 2;
/** 레벨당 공격력 보너스 */
const LEVEL_ATK = 0.1;

/** 혼자서는 약한 고양이(지원·느린 공격형)가 대장이 되면 발도장을 더 세게 (대장끼리 비슷한 힘이 되게) */
/** [피해 배율, 빈도 배율] */
/** 대장으로 세웠을 때 화력 보정: 누구를 대장으로 골라도 비슷하게 (지원형·방어형 대장은 조금 낮게) */
export const LEADER_K: Partial<Record<string, number>> = {
  cheese: 0.75, cheesetabby: 0.83, russianblue: 0.89, siamese: 0.9, cow: 0.94, tuxedo: 0.95, mainecoon: 0.97,
  norwegian: 1.18, chaos: 1.19, abyssinian: 1.4, sphynx: 1.5, scottish: 1.25, huindungi: 1.25, americanshort: 1.8,
  persian: 1.35, samsaek: 1.36, godeungeo: 1.38, ragdoll: 1.39,
};

export const LEADER_STAMP: Partial<Record<string, [number, number]>> = {
  sphynx: [1.6, 3], abyssinian: [1.6, 3], tuxedo: [1.6, 3],
  bengal: [1.5, 2.5], russianblue: [1.5, 2.5], scottish: [1.5, 2.5],
  samsaek: [1.4, 2], cheesetabby: [1.4, 2],
  persian: [1.3, 1.3], ragdoll: [1.3, 1.3],
  cow: [1.5, 2.5], godeungeo: [1.3, 1.8], americanshort: [1.3, 1.8],
};

/** 공격 종류별 밀려나는 거리 (px). 보스는 15%만 */
const KNOCK_BY_KIND: Partial<Record<string, number>> = {
  bolt: 4, guard: 6, dash: 10, roll: 9, snipe: 14, frost: 3, quake: 12, slam: 18, beam: 1,
  lob: 11, chain: 2, pounce: 12, boomerang: 5, spray: 14,
  shred: 4, antiair: 6, fortune: 4, random: 8, weaken: 6, bite: 10, split: 4, mark: 6, summon: 4, drop: 10, stack: 4,
};

export function fmtDmg(v: number): string {
  return v >= 10000 ? `${(v / 1000).toFixed(0)}K` : v >= 1000 ? `${(v / 1000).toFixed(1)}K` : `${Math.round(v)}`;
}

export type EliteKind = 'shield' | 'invis' | 'split' | 'blink';
export const ELITE_INFO: Record<EliteKind, { icon: string; name: string; color: string }> = {
  shield: { icon: '🛡️', name: '보호막', color: '#8fd0ff' },
  invis: { icon: '👻', name: '투명', color: '#d6c8ff' },
  split: { icon: '✂️', name: '분열', color: '#b6f09c' },
  blink: { icon: '⚡', name: '순간이동', color: '#ffd84d' },
};

export type MishapKind = 'butterfly' | 'sleep' | 'snack';
export const MISHAP: Record<MishapKind, { dur: number; line: string; icon: string; back: string }> = {
  butterfly: { dur: 6, line: '앗 나비다냥!', icon: '🦋', back: '앗! 다시 싸울게냥!' },
  sleep: { dur: 7, line: '졸려냥… zZ', icon: '💤', back: '헉! 안 잤다냥!' },
  snack: { dur: 6, line: '츄르 냄새다냥?!', icon: '🐟', back: '츄르는 이따가냥!' },
};

export interface SquadEntry { def: CatDef; owned: OwnedCat; /** 아직 없는 고양이를 초반 판에서 미리 써 보기 */ guest?: boolean; }

/** 전투에 한 번에 설 수 있는 고양이 수 (치즈 포함) */
export const MAX_JOIN = 6;

/** 치즈 + 보유한 모든 고양이. 치즈 말고는 전투 중 NEW 카드로 랜덤하게 합류한다 */
export function buildSquad(cats: Record<string, OwnedCat>): SquadEntry[] {
  const others = Object.keys(cats).filter((id) => id !== HERO_ID && CAT_BY_ID[id]);
  return [HERO_ID, ...others].map((id) => ({ def: CAT_BY_ID[id], owned: cats[id] }));
}

/** 발사체 모양별로 맞을 때 뜨는 이펙트 그림 */
const HIT_IMG: Partial<Record<string, string>> = { yarn: 'fx-yarnhit', coin: 'fx-coin' };

export class Game {
  phase: Phase = 'playing';
  paused = false;
  speed = 1;
  time = 0;

  enemies: Enemy[] = [];
  squad: Member[] = [];
  shots: Shot[] = [];
  fx: Fx[] = [];
  fields: Field[] = [];
  slams: PendingSlam[] = [];
  floats: FloatText[] = [];
  particles: Particle[] = [];
  decals: Decal[] = [];
  /** 카드를 고른 직후 확대 연출 */
  pickAnim: { card: Card; index: number; t: number } | null = null;

  maxHp: number;
  hp: number;
  hitFlash = 0;

  level = 1;
  xp = 0;
  pendingLevels = 0;
  choice: Card[] | null = null;
  rerolls = CONFIG.rerolls;
  generic: Record<GenericCard, number> = { snack: 0, tuna: 0, catnip: 0 };

  rallyCd = 0;
  rallyT = 0;

  kills = 0;
  banner: { text: string; t: number } | null = null;
  /** 타격감: 잠깐 멈춤 */
  hitStop = 0;
  private lastStopAt = -9;
  /** 이번 전투에서 바리케이드 체력이 가장 낮았던 비율 (밸런스 측정용) */
  minHpRatio = 1;
  /** 냥냥 경보: 여유 있게 막고 있으면 오르고(적 강화·증가, 보상 증가), 밀리면 내려간다. 0~HEAT_MAX */
  heat = 0;
  heatMax = 0;
  private lastHurtT = -99;
  static readonly HEAT_MAX = 3;
  get heatLv(): number { return Math.floor(this.heat); }
  /** 대장 발도장이 준 피해 (밸런스 측정용) */
  stampDealt = 0;
  /** 황금쥐로 번 코인 */
  bonusCoins = 0;
  /** 결과 화면 '다음' 버튼으로 이어 할 스테이지 */
  nextId: string | null = null;
  /** 첫 판 튜토리얼 (0: 카드 고르기 안내, 1: 응원 버튼 안내, 2: 끝) */
  tutorial = false;
  tutStep = 0;
  /** 보스 등장 컷인 (등장 시각) */
  bossIntro: { kinds: EnemyKind[]; at: number } | null = null;
  result: BattleResult | null = null;
  bossSpawned = false;
  shake = 0;

  private nextUid = 1;
  private joinCount = 0;
  /** 바리케이드 보호막 */
  shield = 0;
  mines: Mine[] = [];
  supportT = 22;
  private spawnAcc = 0;
  private burstsDone = new Set<number>();
  /** 첫 판(튜토리얼) 연출 중 이미 일어난 것 */
  private tutBeats = new Set<string>();

  readonly bonus: Bonus;
  /** 효과음 이벤트 (main에서 꺼내 재생) */
  events: string[] = [];
  /** 이번 전투에서 처음 본 적 */
  discovered: string[] = [];
  private seen: Set<string>;

  readonly base: BaseState;
  /** 전략: 적의 길 · 내 진형 · 오늘의 날씨 */
  lane: Lane = 'wide';
  formation: Formation = 'wide';
  weather: Weather = WEATHERS.clear;
  /** 지금 배너가 끝나면 띄울 배너 */
  nextBanner: { text: string; t: number } | null = null;
  /** 도전 단계 (0~10, 누적 규칙) · 경보 최고 단계 · 이 판의 도전 과제 */
  challenge = 0;
  heatCap = 3;
  feat: FeatDef | null = null;
  featDone = false;
  ch(n: number): boolean { return this.challenge >= n; }
  /** 결과 화면: 고양이별 피해 표 펼침 */
  showStats = false;
  /** 내일 선물로 약속한 고양이 (체험 카드에 '내일 오면 진짜 식구' 표시) */
  tmrCat: string | null = null;
  /** 고양이 성격 붙이기 (main에서 저장값으로) */
  setTraits(saved?: Record<string, TraitId>): void {
    for (const m of this.squad) m.trait = traitOf(m.def.id, saved);
  }
  emote(m: Member, id: string): void { m.emo = { id, t: 1.4 }; }
  setTactics(f: Formation, w: Weather): void {
    this.formation = f;
    this.weather = w;
    this.layout(true);
    if (w.id !== 'clear') this.nextBanner = { text: `${w.icon} 오늘은 ${w.name}! ${w.desc}`, t: 2.6 };
  }
  /** 우리집 꾸미기 (그림만, 능력치 없음) */
  decor?: DecorState;
  /** 포탑 타이머 / 포탑이 준 피해 */
  turretT: Record<TurretId, number> = { spray: 1, ball: 1, feather: 2 };
  turretDealt = 0;
  turretFlash: Record<TurretId, number> = { spray: 0, ball: 0, feather: 0 };

  constructor(readonly stage: StageDef, entries: SquadEntry[], bonus?: Bonus, seen: string[] = [], base?: BaseState) {
    this.base = base ?? emptyBase();
    this.lane = stageLane(stage);
    this.feat = featFor(stage);
    this.seen = new Set(seen);
    this.bonus = bonus ?? { atk: 0, hp: 0, speed: 0, reduce: 0, xp: 0, coin: 0, collection: 0 };
    let hp = stage.baseHp;
    this.squad = entries.map((e, i) => {
      const s = catStats(e.def, e.owned);
      if (i === 0) hp += s.hp; // 다른 고양이는 합류할 때 바리케이드 체력에 더해진다
      return {
        slot: i, def: e.def, owned: e.owned, guest: e.guest, weapon: e.def.weapon,
        level: i === 0 ? 1 : 0, picks: {}, joinOrder: i === 0 ? 0 : -1, targetX: W / 2, enterT: 0, power: s.atk * (i === 0 ? LEADER_K[e.def.id] ?? 1 : 1), timer: 0, ultCd: i === 0 ? ULT_CD * 0.6 : ULT_CD, ultT: 0,
        x: W / 2, y: CONFIG.squadY + 6, swing: 0, wakeFx: 0, dealt: 0, speech: null,
        hp: Math.round(s.hp * 1.2 + 150), maxHp: Math.round(s.hp * 1.2 + 150),
      };
    });
    this.maxHp = Math.round(hp * (1 + this.bonus.hp) * (1 + (WALL[this.base.wall]?.hp ?? 0)));
    this.hp = this.maxHp;
    this.banner = { text: stage.endless ? '♾️ 무한 모드 · 얼마나 버틸 수 있을까?' : `${stage.hard ? "🔥 어려움 · " : ""}STAGE ${stage.no} · ${stage.name}`, t: 2.5 };
    this.layout(true);
    this.refreshSynergy();
  }

  /** 합류한 고양이를 바리케이드 뒤에 고르게 배치 (치즈는 가운데) */
  private layout(snap = false): void {
    const act = this.squad.filter((m) => m.level > 0).sort((a, b) => a.joinOrder - b.joinOrder);
    const n = act.length;
    const order: Member[] = new Array(n);
    const mid = Math.floor((n - 1) / 2);
    let l = mid - 1;
    let r = mid + 1;
    order[mid] = act[0];
    for (let i = 1; i < n; i++) {
      if (i % 2 === 1 && r < n) order[r++] = act[i];
      else if (l >= 0) order[l--] = act[i];
      else order[r++] = act[i];
    }
    order.forEach((m, i) => {
      m.targetX = W * formationX(this.formation, (i + 0.5) / n);
      m.y = CONFIG.squadY + (m.slot === 0 ? 8 : (i % 2) * -8);
      if (snap) m.x = m.targetX;
    });
  }

  get hero(): Member { return this.squad[0]; }
  get heroRally() { return rally(this.hero.owned.stars); }
  get xpNeed(): number {
    const n = CONFIG.xpBase + CONFIG.xpPerLevel * this.level;
    // 첫 판: 새 고양이가 합류하는 첫 카드를 10초 안에 보여 준다
    // 첫 판 전체: 카드가 자주 나와 체험 고양이까지 다 합류하고 강화·필살기를 맛보게
    return this.tutorial ? Math.round(n * (this.level === 1 ? 0.25 : 0.5)) : n;
  }
  get progress(): number {
    if (this.stage.endless) return (this.time % WAVE_SEC) / WAVE_SEC;
    return Math.min(1, this.time / this.stage.duration);
  }
  /** 무한 모드 웨이브 (1부터) */
  get wave(): number { return Math.floor(this.time / WAVE_SEC) + 1; }
  private get waveMul(): number { return this.stage.endless ? Math.pow(this.stage.hell ? HELL_GROWTH : WAVE_GROWTH, this.wave - 1) : 1; }
  /** 무한 모드 시작 웨이브 (체크포인트) */
  startWave = 1;
  /** 체크포인트에서 시작: 그 웨이브 시각으로 건너뛰고, 그만큼 카드 선택 기회를 준다 */
  startAtWave(w: number): void {
    if (!this.stage.endless || w <= 1) return;
    this.startWave = w;
    this.time = (w - 1) * WAVE_SEC;
    this.lastWave = w;
    // 처음부터 왔다면 이쯤 골랐을 카드 수 (웨이브당 약 2.5장). 대부분 자동으로 고르고 마지막 5장은 직접
    const k = Math.round(w * 2.5);
    this.level += k;
    this.pendingLevels += k;
    this.choice = this.rollCards();
    for (let guard = 0; guard < 400 && this.choice && this.pendingLevels > 5; guard++) {
      this.pick(this.autoPickIndex(this.choice));
      this.pickAnim = null;
    }
    this.events.length = 0;
    this.floats.length = 0;
    for (const m of this.squad) { m.speech = null; m.enterT = 0; }
    this.layout(true);
    this.banner = { text: `🚩 WAVE ${w}부터 시작! 자동 준비 완료 · 마지막 카드 ${Math.min(5, this.pendingLevels)}장은 직접`, t: 2.8 };
  }
  /** 자동 카드 고르기: 각성 > 새 고양이(빈자리) > 가장 많이 키운 고양이 강화 > 공용 */
  private autoPickIndex(cs: Card[]): number {
    let k = cs.findIndex((c) => c.type === 'evolve');
    if (k >= 0) return k;
    k = cs.findIndex((c) => c.type === 'new');
    if (k >= 0) return k;
    let best = -1, bv = -1;
    cs.forEach((c, i) => { if (c.type === 'mod') { const v = this.squad[c.slot].level; if (v > bv) { bv = v; best = i; } } });
    return best >= 0 ? best : 0;
  }
  private lastWave = 1;
  get timeLeft(): number { return Math.max(0, this.stage.duration - this.time); }
  /** 대결 모드: 카드를 고르는 동안에도 전투가 멈추지 않는다 */
  liveChoice = false;
  /** 대결 모드: 고양이 공격이 전장 위쪽(상대 진영)까지 닿는 거리 */
  reachUp = 0;
  private get top(): number { return CONFIG.fieldTop - this.reachUp; }
  private get active(): boolean { return this.phase === 'playing' && !this.paused && (this.liveChoice || (!this.choice && !this.pickAnim)); }

  /** 지금 출전 중인 고양이들의 조합 효과 (합류할 때마다 다시 계산) */
  synergies: ActiveSynergy[] = [];
  private syn(id: SynergyId): number { return this.synergies.find((s) => s.def.id === id)?.value ?? 0; }
  refreshSynergy(): void {
    const before = new Map(this.synergies.map((s) => [s.def.id, s.tier]));
    this.synergies = synergyState(this.squad.filter((m) => m.level > 0).map((m) => m.def.id));
    for (const s of this.synergies) {
      if (s.tier > (before.get(s.def.id) ?? -1) && this.time > 0) {
        this.banner = { text: `${s.def.icon} 조합 「${s.def.name}」 ${s.def.tiers[s.tier][2]}`, t: 2.2 };
        this.sfx('discover');
      }
    }
  }

  get dmgMul(): number {
    let m = 1 + 0.12 * this.generic.tuna + this.bonus.atk + this.bonus.collection + this.syn('kosho');
    for (const s of this.squad) if (s.level > 0 && s.weapon.kind === 'aura') m += (this.params(s).buff ?? 0) * (s.ultT > 0 ? 2.5 : 1);
    // 레벨마다 공격력 +10%: 카드 수를 줄인 만큼 한 번의 레벨업을 더 든든하게
    return m * (1 + LEVEL_ATK * (this.level - 1));
  }
  get speedMul(): number {
    return (1 + 0.12 * this.generic.catnip + this.bonus.speed + this.syn('hunter')) * (1 + (this.rallyT > 0 ? this.heroRally.speed : 0));
  }
  private get guard(): { reduce: number; thorns: number; power: number; slot: number } {
    const g = this.squad.find((s) => s.level > 0 && s.weapon.kind === 'guard');
    if (!g) return { reduce: 0, thorns: 0, power: 0, slot: -1 };
    const p = this.params(g);
    const boost = g.ultT > 0 ? 2 : 1;
    return { reduce: Math.min(0.8, (p.reduce ?? 0) * boost), thorns: (p.thorns ?? 0) * boost, power: g.power, slot: g.slot };
  }

  params(m: Member): WeaponParams {
    const p = applyMods(m.weapon, m.picks);
    if (m.evolved) {
      // 각성: 피해 +60%, 공격 간격 -25%, 개수형 스킬은 +1
      p.dmg *= 1.6;
      p.interval *= 0.75;
      if (p.count) p.count += 1;
      if (p.radius) p.radius *= 1.15;
    }
    return p;
  }

  // ───────────── 플레이어 조작 ─────────────

  /** 히트스톱 (너무 자주 걸리지 않게) */
  private stop(sec: number, shake = 0): void {
    if (this.time - this.lastStopAt < 0.3) return;
    this.lastStopAt = this.time;
    this.hitStop = Math.max(this.hitStop, sec);
    this.shake = Math.max(this.shake, shake);
  }

  canUlt(slot: number): boolean {
    const m = this.squad[slot];
    return !!m && m.level > 0 && m.ultCd <= 0 && this.active;
  }

  /** 필살기: 고양이 얼굴을 누르면 몇 초간 폭주 */
  useUlt(slot: number): boolean {
    if (!this.canUlt(slot)) return false;
    const m = this.squad[slot];
    this.ultUses++;
    m.ultT = ULT_DUR;
    m.ultCd = ULT_CD;
    m.wakeFx = 1.2;
    m.timer = 9999; // 바로 한 번 공격
    if (this.tutorial && this.tutStep === 2) this.tutStep = 3;
    this.banner = { text: `🔥 ${m.def.name} 필살! ${m.def.skillName} 폭주!`, t: 1.5 };
    this.fx.push({ kind: 'boom', x: m.x, y: m.y - 40, r: 50, t: 0, life: 0.5, color: '#ffb000' });
    this.say(m, '냥냥냥냥!');
    this.sfx('levelup');
    this.sfx('meow-hi');
    this.stop(0.08, 0.2);
    return true;
  }

  canRally(): boolean { return this.active && this.rallyCd <= 0; }

  /**
   * 조준: 화면을 누르고 있는 곳. 대장의 기본 공격과 발도장이 그 근처 적을 노린다.
   * 손을 떼면 잠깐(hold) 유지되다 자동 조준으로 돌아간다.
   */
  aim: { x: number; y: number; hold: number; down: boolean } | null = null;
  /** 조준해서 쏠 때 대장 공격력 보너스 */
  static readonly AIM_BONUS = 1.25;
  static readonly AIM_R = 150;
  /** 보스 돌진: 위에 묶여 있은 지 이만큼(초) 지나면 기를 모으고, 기 모으는 시간 */
  static readonly CHARGE_EVERY = 8;
  static readonly CHARGE_WIND = 1.1;

  /** 이미 튜토리얼을 끝낸 플레이어에게 조준을 한 번 알려 줄지 */
  aimHint = false;
  aimUsed = false;

  setAim(x: number, y: number, down: boolean): void {
    this.aimUsed = true;
    const yy = Math.max(CONFIG.fieldTop, Math.min(CONFIG.barricadeY - 30, y));
    this.aim = { x, y: yy, hold: 1.4, down };
    if (this.tutorial && this.tutStep === 3) this.tutStep = 4;
  }
  releaseAim(): void { if (this.aim) this.aim.down = false; }
  /** 조준점 근처 적 (없으면 null) */
  private aimed(list: Enemy[]): Enemy[] | null {
    if (!this.aim) return null;
    const a = this.aim;
    const near = list.filter((e) => Math.hypot(e.x - a.x, e.y - a.y) < Game.AIM_R + e.def.size);
    return near.length ? near : null;
  }

  /** 이번 판 필살기 사용 횟수 (일일 미션용) */
  ultUses = 0;
  /** 광고 부활을 이미 썼는지 (한 판에 한 번) */
  revived = false;

  /** 패배 직후 부활: 바리케이드 60% 회복 + 가까운 적을 뒤로 날려 보냄 */
  revive(): void {
    if (this.phase !== 'defeat' || this.revived) return;
    this.revived = true;
    this.phase = 'playing';
    this.result = null;
    this.hp = this.maxHp * 0.6;
    for (const e of this.enemies) {
      if (e.dead) continue;
      if (e.y > CONFIG.barricadeY - 260) { e.kbV = 900; e.stunT = Math.max(e.stunT, 1.5); }
    }
    this.banner = { text: '💖 다시 일어났다냥!', t: 1.6 };
    this.fx.push({ kind: 'heal', x: W / 2, y: CONFIG.barricadeY + 20, r: W / 2, t: 0, life: 0.8, color: '#ff9ac0' });
    this.sfx('heal');
    this.sfx('meow-hi');
    this.shake = 0.3;
  }

  /** 이번 판 응원 사용 횟수 (패배 조언용) */
  rallyUses = 0;
  useRally(): boolean {
    if (!this.canRally()) return false;
    this.rallyUses++;
    if (this.tutorial && this.tutStep === 1) this.tutStep = 2;
    const r = this.heroRally;
    this.rallyCd = r.cd * (this.ch(8) ? 2 : 1);
    this.rallyT = r.dur;
    this.repair(this.maxHp * r.heal);
    this.banner = { text: `📣 ${this.hero.def.name}의 꾹꾹이 응원!`, t: 1.4 };
    this.say(this.hero, RALLY_LINE);
    this.sfx('meow-hi');
    this.sfx('heal');
    for (const s of this.squad) if (s.level > 0) s.wakeFx = 0.8;
    return true;
  }

  pick(i: number): void {
    const c = this.choice?.[i];
    if (!c) return;
    this.pickAnim = { card: c, index: i, t: 0.7 };
    if (this.tutorial && this.tutStep === 0) this.tutStep = 1;
    if (c.type === 'new') {
      const m = this.squad[c.slot];
      m.level = 1;
      m.joinOrder = ++this.joinCount;
      this.refreshSynergy();
      const add = Math.round(catStats(m.def, m.owned).hp * (1 + this.bonus.hp));
      this.maxHp += add;
      this.hp += add;
      m.enterT = 0.8;
      m.wakeFx = 1;
      m.timer = this.params(m).interval * 0.5;
      this.layout();
      m.x = m.targetX;
      this.say(m, JOIN_LINES[m.def.id] ?? '냥!');
      this.emote(m, 'emo-heart');
      this.sfx('meow');
      this.sfx('card');
      this.addFloat(m.targetX, m.y - 90, `${m.def.name} 합류!`, '#ffe98a', 18);
    } else if (c.type === 'mod') {
      const m = this.squad[c.slot];
      m.picks[c.mod] = (m.picks[c.mod] ?? 0) + 1;
      m.level++;
      m.wakeFx = 0.8;
      const mod = m.weapon.mods.find((x) => x.id === c.mod)!;
      this.sfx('card');
      this.addFloat(m.x, m.y - 90, `${mod.name}!`, '#ffe98a', 18);
    } else if (c.type === 'evolve') {
      const m = this.squad[c.slot];
      m.evolved = true;
      m.level++;
      m.wakeFx = 1.6;
      this.sfx('levelup');
      this.sfx('meow-hi');
      this.banner = { text: `✨ ${m.def.name}의 ${m.def.skillName} 각성!`, t: 2 };
      this.fx.push({ kind: 'boom', x: m.x, y: m.y - 40, r: 60, t: 0, life: 0.6, color: '#ffd84d' });
      this.addFloat(m.x, m.y - 90, '각성!', '#ffd84d', 24);
    } else {
      this.generic[c.id]++;
      if (c.id === 'snack') this.repair(this.maxHp * 0.25);
    }
    this.choice = null;
    this.pendingLevels--;
    if (this.pendingLevels > 0) this.openChoice();
  }

  reroll(): boolean {
    if (!this.choice || this.rerolls <= 0) return false;
    this.rerolls--;
    this.choice = this.rollCards();
    return true;
  }

  private rollCards(): Card[] {
    const pool: { card: Card; w: number }[] = [];
    const joined = this.squad.filter((m) => m.level > 0).length;
    const waiting = this.squad.filter((m) => m.level === 0);
    // 새 고양이 카드: 보유 수와 상관없이 전체 확률은 비슷하게 (한 마리당 최대 3)
    const newW = Math.min(3, 6 / Math.max(1, waiting.length));
    for (const m of this.squad) {
      // 체험 고양이는 더 자주 나와서 꼭 한 번은 써 보게
      if (m.level === 0) { if (joined < MAX_JOIN && (m.backAt ?? 0) <= this.time) pool.push({ card: { type: 'new', slot: m.slot }, w: m.guest ? newW * 2.5 : newW }); continue; }
      const open = m.weapon.mods.filter((x) => (m.picks[x.id] ?? 0) < x.max && (x.star ?? 0) <= m.owned.stars);
      // 갈래 강화를 전부 찍으면 각성 카드 (나오면 꼭 눈에 띄게 높은 확률)
      if (!open.length && !m.evolved) { pool.push({ card: { type: 'evolve', slot: m.slot }, w: 6 }); continue; }
      for (const mod of open) pool.push({ card: { type: 'mod', slot: m.slot, mod: mod.id, next: (m.picks[mod.id] ?? 0) + 1 }, w: 2.4 / Math.max(1.5, open.length) + 0.3 });
    }
    for (const id of Object.keys(GENERIC) as GenericCard[]) {
      if (this.generic[id] >= GENERIC[id].max) continue;
      if (id === 'snack' && this.hp / this.maxHp > 0.85) continue;
      pool.push({ card: { type: 'generic', id }, w: id === 'snack' ? (this.hp / this.maxHp < 0.5 ? 2.5 : 0.8) : 0.9 });
    }
    const out: Card[] = [];
    while (out.length < 3 && pool.length) {
      const total = pool.reduce((s, p) => s + p.w, 0);
      let r = Math.random() * total;
      let idx = 0;
      for (; idx < pool.length - 1; idx++) { r -= pool[idx].w; if (r <= 0) break; }
      out.push(pool[idx].card);
      pool.splice(idx, 1);
    }
    if (!out.length) out.push({ type: 'generic', id: 'snack' });
    return out;
  }

  private openChoice(): void {
    this.choice = this.rollCards();
    this.sfx('levelup');
  }

  // ───────────── 메인 업데이트 ─────────────

  update(rawDt: number): void {
    // 카드 고르는 연출은 일시정지와 상관없이 끝까지 흘러가야 한다
    // (예전엔 연출 중에 앱을 전환하면 '일시정지 + 연출 중'에 갇혀 화면이 멈췄다)
    if (this.pickAnim) {
      this.pickAnim.t -= Math.min(rawDt, 0.05);
      if (this.pickAnim.t <= 0) this.pickAnim = null;
      return;
    }
    if (!this.active) return;
    if (this.hitStop > 0) { this.hitStop -= Math.min(rawDt, 0.05); return; }
    // 배속일 때도 한 번에 너무 많이 움직이지 않게 잘게 나눠 계산 (빠른 투사체가 적을 뚫고 지나가지 않게)
    const total = Math.min(rawDt, 0.05) * this.speed * TIME_SCALE;
    const n = Math.max(1, Math.ceil(total / 0.034));
    for (let i = 0; i < n; i++) {
      if (!this.active || this.hitStop > 0) break;
      this.step(total / n);
    }
  }

  private step(dt: number): void {
    this.time += dt;
    if (this.aim && !this.aim.down) { this.aim.hold -= dt; if (this.aim.hold <= 0) this.aim = null; }
    this.rallyCd = Math.max(0, this.rallyCd - dt);
    this.rallyT = Math.max(0, this.rallyT - dt);
    this.hitFlash = Math.max(0, this.hitFlash - dt);
    const regen = this.syn('fluffy');
    if (regen > 0 && this.hp < this.maxHp) this.hp = Math.min(this.maxHp, this.hp + this.maxHp * regen * dt);
    this.shake = Math.max(0, this.shake - dt);

    this.updateHeat(dt);
    this.updatePressure(dt);
    if (this.nextBanner && (!this.banner || this.banner.t <= 0)) { this.banner = this.nextBanner; this.nextBanner = null; }
    this.updateSpawns(dt);
    this.updateEnemies(dt);
    this.updateSquad(dt);
    this.updateTurrets(dt);
    for (const w of this.warns) {
      w.t += dt;
      if (w.t < w.life) continue;
      this.fx.push({ kind: 'boom', x: w.x, y: w.y, r: w.r, t: 0, life: 0.5, color: '#ff7a3a' });
      this.sfx('boom'); this.shake = Math.max(this.shake, 0.25);
      for (const m of this.squad) if (m.level > 0 && Math.abs(m.x - w.x) < w.r) this.hurtCat(m, m.maxHp * 0.3);
    }
    this.warns = this.warns.filter((w) => w.t < w.life);
    this.updateShots(dt);
    this.updateFields(dt);
    this.updateFx(dt);

    if (this.hp <= 0) {
      this.hp = 0;
      this.finish(false);
    } else if (this.time >= this.stage.duration && this.bossSpawned) {
      const left = this.enemies.filter((e) => !e.dead);
      if (!left.length) this.finish(true);
      else if (!left.some((e) => e.def.boss)) {
        // 안전장치: 보스까지 쓰러뜨렸는데 졸개가 끝나지 않으면(화면 위로 밀려나 공격이 안 닿거나 숨은 채로 남는 등)
        // 클리어가 영영 안 되어 멈춘 것처럼 보인다 → 8초 기다렸다가 남은 졸개를 정리하고 승리
        this.mopT += dt;
        if (this.mopT > 8) {
          for (const e of left) { e.dead = true; e.deathT = 0; this.kills += Math.round(e.worth ?? 1); }
          this.finish(true);
        }
      } else this.mopT = 0;
    }
  }
  /** 보스를 쓰러뜨린 뒤 졸개만 남아 있는 시간 (안전장치) */
  private mopT = 0;

  private updateHeat(dt: number): void {
    const st = this.stage;
    if (this.tutorial || st.endless || st.no < 3) return;
    const ratio = this.hp / this.maxHp;
    const before = this.heatLv;
    // 초반(20%)이 지난 뒤, 체력 80% 이상이고 6초 동안 안 맞았으면 여유 → 20초마다 한 단계
    // 맞기 시작하면 바로 식고, 절반 아래로 밀리면 빠르게 식는다 (못하는 사람을 더 괴롭히지 않게)
    if (ratio < 0.5) this.heat -= dt / 3;
    else if (ratio < 0.8 || this.time - this.lastHurtT < 3) this.heat -= dt / 8;
    else if (this.progress > 0.2 && this.time - this.lastHurtT > 6) this.heat += dt / 20;
    this.heat = Math.max(0, Math.min(this.heatCap, this.heat));
    const lv = this.heatLv;
    if (lv > before) {
      this.banner = { text: `🔥 냥냥 경보 ${lv}단계! 적 강화 · 코인 +${lv * 15}%`, t: 2.2 };
      this.sfx('boss');
    }
    if (lv > this.heatMax) this.heatMax = lv;
  }

  /** 전투가 끝났는데 결과가 비어 있으면 아는 것만으로 채운다 (결과 화면·보상 계산이 null 로 멈추지 않게) */
  ensureResult(): void {
    if (this.phase === 'playing' || this.result) return;
    const victory = this.phase === 'victory';
    this.result = { victory, stars: victory ? 1 : 0, kills: this.kills, time: this.time, progress: this.progress, discovered: [], bonusCoins: this.bonusCoins, minHp: this.minHpRatio, startWave: this.startWave, hell: !!this.stage.hell, wave: this.stage.endless ? this.wave : undefined };
  }

  private finish(victory: boolean): void {
    this.phase = victory ? 'victory' : 'defeat';
    this.result = null;
    // 결과부터 최소한으로 채워 둔다: 아래 계산 중 무엇이 오류를 내도 결과 화면이 '빈 결과'로 깨지지 않게
    this.ensureResult();
    this.sfx(victory ? 'win' : 'lose');
    this.choice = null;
    if (victory && typeof this.feat?.check === 'function') this.featDone = this.feat.check({ thiefSeen: this.thiefDone, thiefLost: this.thiefLost, rallyUses: this.rallyUses, awakens: this.awakens, maxCombo: this.maxCombo, minHp: this.minHpRatio, bellUsed: this.bellUsed, timeSaved: this.timeSaved });
    if (victory && this.timeSaved > 1) { this.ffCoins = Math.round(this.timeSaved * this.stage.reward.coins / 300); this.bonusCoins += this.ffCoins; }
    if (victory && this.weather.id === 'fishparty') this.bonusCoins += Math.round(this.stage.reward.coins * 0.3);
    if (victory && this.heatMax > 0) this.bonusCoins += Math.round(this.stage.reward.coins * 0.15 * this.heatMax);
    const ratio = this.hp / this.maxHp;
    const stars = !victory ? 0 : ratio >= 0.7 ? 3 : ratio >= 0.35 ? 2 : 1;
    this.result = { victory, stars, kills: this.kills, time: this.time, progress: this.progress, discovered: [...this.discovered], bonusCoins: this.bonusCoins, challenge: this.challenge, feat: this.feat?.id, featDone: this.featDone, minHp: this.minHpRatio, comeback: victory && this.bellUsed, awakens: this.awakens, startWave: this.startWave, hell: !!this.stage.hell, heat: this.heatMax, maxCombo: this.maxCombo, ffCoins: this.ffCoins, thiefLost: this.thiefLost, joined: this.squad.filter((m) => m.level > 0).map((m) => m.def.id), mvp: [...this.squad].sort((a, b) => b.dealt - a.dealt)[0]?.def.id, dealt: Object.fromEntries(this.squad.filter((m) => m.level > 0).map((m) => [m.def.id, Math.round(m.dealt)])), wave: this.stage.endless ? this.wave : undefined };
  }

  // ───────────── 출현 ─────────────

  /** 날씨에 따른 적 이동 속도 */
  private weatherSpeed(d: EnemyDef): number {
    const k = this.ch(10) ? 1.2 : 1;
    if (this.weather.id === 'rain') return 0.85 * k;
    if (this.weather.id === 'windy' && d.flying) return 1.3 * k;
    return k;
  }

  private pickKind(mix: Mix): EnemyKind {
    const entries = (Object.entries(mix) as [EnemyKind, number][]).map(([k, w]): [EnemyKind, number] => [k, this.weather.id === 'rain' && BUGS.has(k) ? w * 1.6 : w]);
    const total = entries.reduce((s, [, w]) => s + w, 0);
    let r = Math.random() * total;
    for (const [k, w] of entries) { r -= w; if (r <= 0) return k; }
    return entries[0][0];
  }

  /**
   * 한 마리에 몇 마리 몫을 담을지: 적이 너무 많으면 폰이 멈추니,
   * 후반 스테이지는 숫자를 줄이고 그만큼 한 마리를 튼튼하게 만든다.
   */
  private get pack(): number {
    return Math.max(1, this.stage.rate[1] / 6);
  }
  /** 화면에 동시에 있을 수 있는 최대 적 수 (넘치면 다음 적에 체력을 몰아준다) */
  private static readonly MAX_ALIVE = 60;
  private overflow = 0;

  private spawn(kind: EnemyKind, x = 30 + laneFrac(this.lane) * (W - 60), y = CONFIG.fieldTop - 20, worth = this.pack): Enemy {
    const def = ENEMIES[kind];
    const hk = this.heatLv;
    const mul = this.stage.mul * (1 + this.progress * 1.1) * this.waveMul * (1 + (def.boss ? 0 : 0.12) * hk) * (this.weather.id === 'blackout' ? 0.9 : 1) * 1.12 * (this.ch(2) ? 1.2 : 1) * (this.ch(9) ? 1.2 : 1); // 1.12: 상성(+30%) 도입만큼 적도 조금 단단하게 // 시간이 갈수록, 경보가 오를수록 강해짐
    const w = def.boss ? 1 : worth;
    const e: Enemy = {
      uid: this.nextUid++, def, x, y, baseX: x,
      hp: def.hp * mul * HORDE.hp * Math.pow(w, 0.75), maxHp: def.hp * mul * HORDE.hp * Math.pow(w, 0.75), atk: def.atk * this.stage.mul * (def.boss ? Math.pow(this.waveMul, 0.6) : this.waveMul) * (1 + 0.04 * hk) * (this.ch(7) ? 1.25 : 1) * HORDE.atk * Math.pow(w, 0.7),
      atkTimer: 0, attacking: false, slowT: 0, slowAmt: 0, stunT: 0, hitFlash: 0,
      animT: Math.random() * 10, dead: false, deathT: 0,
    };
    e.worth = w;
    // 엘리트: 5스테이지부터 가끔 (체력 2.5배 + 특수 능력)
    if (!def.boss && !def.flee && kind !== 'thief' && (this.stage.endless ? (this.stage.hell ? Math.random() < Math.min(0.2, 0.05 + this.wave * 0.012) : this.wave >= 3 && Math.random() < 0.08) : (this.stage.no >= 5 || this.ch(1)) && Math.random() < (this.ch(1) ? 0.12 : 0.06))) {
      const ks: EliteKind[] = ['shield', 'invis', 'split', 'blink'];
      e.elite = ks[Math.floor(Math.random() * ks.length)];
      e.hp *= 2.5; e.maxHp *= 2.5;
      if (e.elite === 'shield') e.shield = e.maxHp * 0.4;
      if (!this.eliteSeen) { this.eliteSeen = true; this.nextBanner = { text: `✨ 엘리트 등장! ${ELITE_INFO[e.elite].icon} ${ELITE_INFO[e.elite].name} 능력이 있어요`, t: 2.4 }; }
    }
    // 땅굴로 오는 일반 적 (9스테이지부터)
    if (!def.flying && !def.boss && (kind === 'mouse' || kind === 'centipede' || kind === 'beetle') && this.stage.no >= 9 && Math.random() < 0.12) e.dig = true;
    if (def.boss) { e.hp /= HORDE.hp; e.maxHp /= HORDE.hp; e.atk /= HORDE.atk; }
    // 무한 모드 보스: 한 방에 바리케이드를 날리지 않게 (최대 체력의 7%까지)
    if (def.boss && this.stage.endless) e.atk = Math.min(e.atk, this.maxHp * 0.07);
    if (def.boss && this.ch(6)) e.rage = true;
    if (!this.seen.has(kind)) {
      this.seen.add(kind);
      this.discovered.push(kind);
      this.banner = kind === 'slingrat' ? { text: '🎯 새총 저격쥐! 화면을 꾹 눌러 먼저 잡아요', t: 3 } : { text: `🔍 첫 발견! ${def.name}`, t: 2 };
      if (def.tip) this.nextBanner = { text: def.tip, t: 2.4 };
      this.sfx('discover');
    }
    this.enemies.push(e);
    return e;
  }

  /** 무한 모드: 웨이브마다 구성이 바뀌고, 3웨이브마다 보스 */
  private updateEndless(dt: number): void {
    const w = this.wave;
    if (w !== this.lastWave) {
      // 막 끝난 웨이브가 3의 배수였으면 보스
      if (this.lastWave % 3 === 0) {
        const kind = WAVE_BOSSES[(this.lastWave / 3 - 1) % WAVE_BOSSES.length];
        this.spawn(kind, W / 2, CONFIG.fieldTop - 40);
        this.bossIntro = { kinds: [kind], at: this.time };
        this.sfx('boss');
      }
      this.lastWave = w;
      this.banner = { text: `🌊 WAVE ${w}`, t: 1.8 };
      this.sfx('levelup');
      this.coinsBonus(20 * w);
    }
    const k = this.progress;
    const mix = WAVE_MIX[Math.min(WAVE_MIX.length - 1, Math.floor((w - 1) / 2))];
    const rate = this.stage.rate[0] + (this.stage.rate[1] - this.stage.rate[0]) * Math.min(1, (w - 1) / 8) * (0.5 + k * 0.5);
    this.spawnAcc += (rate / this.pack) * dt;
    while (this.spawnAcc >= 1) {
      this.spawnAcc -= 1;
      this.spawnCapped(this.pickKind(mix));
    }
  }
  private coinsBonus(n: number): void { this.bonusCoins += n; }

  /** 최대 수를 넘으면 지금 나올 적의 몫을 쌓아 두었다가 다음 적에 얹는다 */
  private spawnCapped(kind: EnemyKind, x?: number, y?: number, worth = this.pack): void {
    let alive = 0;
    for (const e of this.enemies) if (!e.dead) alive++;
    if (alive >= Game.MAX_ALIVE) { this.overflow += worth * 0.4; return; }
    const extra = Math.min(this.overflow, worth * 2);
    this.overflow -= extra;
    this.spawn(kind, x, y, worth + extra);
  }

  /** 첫 판 첫 1분: 빨리 쓸어 버리는 손맛 → 2배속 → 바리케이드를 한 번 위협하는 돌격 */
  private tutorialBeats(): void {
    const st = this.stage;
    const beat = (id: string, at: number): boolean => {
      if (this.tutBeats.has(id) || this.time < at) return false;
      this.tutBeats.add(id);
      return true;
    };
    const pack = (n: number, y: number): void => {
      for (let j = 0; j < n; j++) this.spawnCapped(this.pickKind(st.early), 40 + ((j + 0.5) / n) * (W - 80), y - (j % 2) * 24);
    };
    if (beat('pack1', 2.5)) pack(6, CONFIG.fieldTop - 20);
    if (beat('pack2', 6.5)) pack(6, CONFIG.fieldTop - 20);
    if (beat('rush', 40)) {
      // 바리케이드 가까이에서, 평소보다 세게: 처음으로 체력이 깎이는 긴장감 (아래 damageBarricade에서 절반 밑으로는 안 내려감)
      const y = CONFIG.fieldTop + (CONFIG.barricadeY - CONFIG.fieldTop) * 0.75;
      for (let j = 0; j < 16; j++) {
        const e = this.spawn('roach', 40 + ((j + 0.5) / 16) * (W - 80), y - (j % 3) * 30);
        e.atk *= 6;
        e.hp *= 1.5;
        e.maxHp = e.hp;
      }
      // 첫 발견 알림보다 이 알림이 먼저 보이게 (스폰 뒤에 건다)
      this.banner = { text: '⚠ 바퀴벌레 돌격대가 바리케이드로 돌진!', t: 2.2 };
      this.sfx('discover');
    }
  }

  private updateSpawns(dt: number): void {
    const st = this.stage;
    if (st.endless) { this.updateEndless(dt); return; }
    if (this.tutorial && st.no === 1) this.tutorialBeats();
    if (this.time < st.duration) {
      const k = this.progress;
      // 레퍼런스처럼: 처음엔 한두 마리씩, 후반엔 폭발적으로
      const rate = (st.rate[1] * (0.05 + Math.pow(k, 1.8) * 1.35) + st.rate[0] * 0.15) * (1 + 0.08 * this.heatLv) * (this.weather.id === 'festival' ? 1.1 : 1);
      this.spawnAcc += (rate / this.pack) * dt;
      while (this.spawnAcc >= 1) {
        this.spawnAcc -= 1;
        const kind = this.pickKind(k < 0.5 ? st.early : st.late);
        if (!this.specialSpawn(kind)) this.spawnCapped(kind);
      }
      // 츄르 도둑: 첫 판부터 한 판에 한 번, 중반에 옆 구멍에서 나와 위로 도망
      if (!this.thiefDone && k > 0.42) {
        this.thiefDone = true;
        const left = Math.random() < 0.5;
        const t = this.spawn('thief', left ? 20 : W - 20, CONFIG.barricadeY - 110, 1);
        t.vx = (left ? 1 : -1) * 150;
        this.banner = { text: '🍥 츄르 도둑쥐 출현! 도망가기 전에 잡아요', t: 2.2 };
        this.sfx('discover');
      }
      st.bursts.forEach((bu, i) => {
        if (this.burstsDone.has(i) || this.time < bu.t) return;
        this.burstsDone.add(i);
        this.banner = { text: `⚠ ${ENEMIES[bu.kind].name} 떼가 몰려온다!`, t: 1.8 };
        const n = Math.max(1, Math.round(bu.count / this.pack));
        for (let j = 0; j < n; j++) {
          this.spawnCapped(bu.kind, 30 + ((j + 0.5) / n) * (W - 60), CONFIG.fieldTop - 20 - (j % 3) * 22, (bu.count / n) * this.pack);
        }
      });
    } else if (!this.bossSpawned) {
      this.bossSpawned = true;
      if (st.boss) {
        const kinds: EnemyKind[] = [];
        for (let i = 0; i < st.boss.count; i++) kinds.push(st.boss.kind);
        if (st.boss.with) kinds.push(st.boss.with);
        kinds.forEach((kd, i) => {
          const e = this.spawn(kd, W / 2 + (i - (kinds.length - 1) / 2) * 180, CONFIG.fieldTop - 40);
          // 곁다리 보스는 주인공 보스보다 약하게 때린다 (둘이 같이 때리면 한두 방에 무너지지 않게)
          if (i >= st.boss!.count) e.atk *= st.boss!.sideAtk ?? 1;
          // 맛보기 보스 (첫 판): 체력·공격을 줄여 겁만 준다
          else if (st.boss!.taste) { e.atk *= st.boss!.taste; e.hp *= st.boss!.taste; e.maxHp = e.hp; e.chargeT = Game.CHARGE_EVERY - 3; }
        });
        this.bossIntro = { kinds: [...new Set(kinds)], at: this.time };
        this.banner = { text: `👑 ${ENEMIES[st.boss.kind].name}${st.boss.with ? `와 ${ENEMIES[st.boss.with].name}` : ''} 등장!`, t: 2.5 };
        this.sfx('boss');
      } else {
        const kind = this.pickKind(st.late);
        for (let j = 0; j < 24; j++) this.spawn(kind, 30 + ((j + 0.5) / 24) * (W - 60), CONFIG.fieldTop - 20 - (j % 2) * 26);
        this.banner = { text: '마지막 무리! 모두 물리치면 승리!', t: 2.2 };
      }
    }
  }

  // ───────────── 적 ─────────────

  private updateEnemies(dt: number): void {
    const g = this.guard;
    for (const e of this.enemies) {
      e.animT += dt;
      e.hitFlash = Math.max(0, e.hitFlash - dt);
      e.slowT = Math.max(0, e.slowT - dt);
      if (e.dead) { e.deathT += dt; continue; }
      if (e.ghost) continue;
      if (e.shredT) e.shredT = Math.max(0, e.shredT - dt);
      if (e.weakT) e.weakT = Math.max(0, e.weakT - dt);
      if (e.markT) e.markT = Math.max(0, e.markT - dt);
      if (e.pop) { e.pop.t -= dt; if (e.pop.t <= 0) this.popBurst(e); if (e.dead) continue; }
      if (e.def.boss && this.bossCharge(e, dt)) continue;
      if (e.stunT > 0) { e.stunT -= dt; continue; }
      // 잠듦: 멈춰서 공격도 안 함 (맞으면 깸) · 겁먹음: 뒤로 도망
      if (e.sleepT && e.sleepT > 0) { e.sleepT = Math.max(0, e.sleepT - dt); e.attacking = false; continue; }
      if (e.fearT && e.fearT > 0) {
        e.fearT = Math.max(0, e.fearT - dt);
        e.attacking = false;
        e.y = Math.max(CONFIG.fieldTop + 10, e.y - (e.def.speed * 1.2 + 40) * dt);
        continue;
      }
      if (e.kbV && e.kbV > 0) {
        e.y = Math.max(CONFIG.fieldTop - 10, e.y - e.kbV * dt);
        e.kbV *= Math.exp(-7 * dt);
        if (e.kbV < 6) e.kbV = 0;
        if (e.kbV > 25 && !e.def.boss) { e.attacking = false; continue; }
      }
      if (e.def.boss && !e.rage && e.hp < e.maxHp * 0.5) {
        e.rage = true;
        this.banner = { text: `💢 ${e.def.name} 분노! 더 빨라지고 사나워져요`, t: 2.2 };
        this.shake = 0.5; this.hitStop = 0.12;
        this.fx.push({ kind: 'boom', x: e.x, y: e.y, r: 110, t: 0, life: 0.6, color: '#ff3b3b' });
        this.sfx('boss');
      }
      const slow = e.slowT > 0 ? 1 - e.slowAmt : 1;
      const stopY = CONFIG.barricadeY - e.def.size * 0.6 - (e.def.range ?? 0);
      // 천장에서 실 타고 툭
      if (e.dropTo) {
        e.y += 520 * dt;
        if (e.y >= e.dropTo) { e.y = e.dropTo; e.dropTo = undefined; this.fx.push({ kind: 'poof', x: e.x, y: e.y, r: 24, t: 0, life: 0.3, color: '#ffffff' }); }
        continue;
      }
      // 옆 쥐구멍에서 나와 안쪽으로 비스듬히
      if (e.vx) {
        e.baseX = Math.max(20, Math.min(W - 20, e.baseX + e.vx * dt));
        e.vx *= Math.exp(-1.4 * dt);
        if (Math.abs(e.vx) < 4) e.vx = 0;
      }
      // 엘리트 능력
      if (e.elite === 'invis' || e.elite === 'blink') {
        e.cycT = (e.cycT ?? 0) + dt;
        if (e.elite === 'invis') e.invis = e.cycT % 4 > 2.6;
        else if (e.cycT >= 4) { e.cycT = 0; const ny = Math.min(stopY - 10, e.y + 110); this.fx.push({ kind: 'zap', x: e.x, y: e.y, r: 20, t: 0, life: 0.3, color: '#ffd84d' }); e.y = ny; this.fx.push({ kind: 'poof', x: e.x, y: e.y, r: 24, t: 0, life: 0.3, color: '#ffd84d' }); }
      }
      if (e.def.move && this.enemyMove(e, dt, stopY, slow)) continue;
      // 츄르 도둑: 위로 도망. 화면 밖으로 나가면 보상 깎임
      if (e.def.id === 'thief') {
        e.attacking = false;
        e.y -= e.def.speed * slow * dt;
        e.x = Math.max(20, Math.min(W - 20, e.baseX + Math.sin(e.animT * 4) * 30));
        if (e.y < CONFIG.fieldTop - 40) { e.dead = true; e.deathT = 1; this.thiefLost = true; this.banner = { text: '😾 츄르를 빼앗겼어요… 승리 보상 -15%', t: 2.2 }; this.sfx('hurt'); }
        continue;
      }
      if (e.def.flee) {
        // 황금쥐: 5초 내려왔다가 도망. 화면 밖으로 나가면 사라짐
        e.fleeT = (e.fleeT ?? 0) + dt;
        e.attacking = false;
        if (e.fleeT < 5) e.y = Math.min(stopY - 120, e.y + e.def.speed * slow * dt);
        else e.y -= e.def.speed * 1.5 * slow * dt;
        e.x = Math.max(20, Math.min(W - 20, e.baseX + Math.sin(e.animT * 3) * 40));
        if (e.fleeT > 5 && e.y < CONFIG.fieldTop - 50) { e.dead = true; e.deathT = 1; }
        continue;
      }
      if (e.def.burrow || e.dig) {
        const was = e.burrowed;
        e.burrowed = e.y < stopY - 70;
        if (was && !e.burrowed) { this.fx.push({ kind: 'dirt', x: e.x, y: e.y, r: 34, t: 0, life: 0.5, color: '#a07050' }); this.sfx('thud'); }
      }
      const hopK = e.def.hop ? Math.max(0, Math.sin(e.animT * 4)) * 2.4 : 1;
      if (e.y < stopY) {
        e.attacking = false;
        e.y = Math.min(stopY, e.y + e.def.speed * slow * hopK * this.weatherSpeed(e.def) * (e.rage ? 1.3 : 1) * dt);
        const wob = e.def.flying ? 26 : e.def.boss ? 4 : 8;
        e.x = Math.max(20, Math.min(W - 20, e.baseX + Math.sin(e.animT * (e.def.flying ? 2.2 : 1.3)) * wob));
      } else {
        e.attacking = true;
        e.atkTimer += dt * slow * (e.rage ? 1.3 : 1);
      }
      if (e.def.meteor) {
        e.meteorT = (e.meteorT ?? 0) + dt;
        if (e.meteorT >= e.def.meteor.every) {
          e.meteorT = 0;
          const mx = 40 + Math.random() * (W - 80);
          this.shots.push({ kind: 'web', eshot: 'meteor', x: mx, y: CONFIG.fieldTop, vx: 0, vy: 420, dmg: e.atk * e.def.meteor.dmg, radius: 16, pierce: 0, color: '#ffb000', crit: false, hit: new Set(), tick: 0, done: false, spin: 0, src: -1 });
        }
      }
      if (e.def.summon) {
        e.summonT = (e.summonT ?? 0) + dt * (e.rage ? 1.4 : 1);
        if (e.summonT >= e.def.summon.every) {
          e.summonT = 0;
          const sm = e.def.summon;
          for (let j = 0; j < sm.count; j++) {
            const s = this.spawn(sm.kind, Math.max(30, Math.min(W - 30, e.x + (j - (sm.count - 1) / 2) * 36)), e.y + 10);
            if (s.def.boss) s.atk *= this.stage.boss?.sideAtk ?? 1;
          }
          this.fx.push({ kind: e.def.id === 'ratemperor' ? 'ring' : 'poof', x: e.x, y: e.y + 20, r: e.def.id === 'ratemperor' ? 80 : 40, t: 0, life: 0.5, color: '#ffffff' });
        }
      }
      if (e.aim) {
        e.aim.t += dt;
        const m = this.squad[e.aim.slot];
        if (!m || m.level <= 0 || e.stunT > 0) e.aim = null;
        else if (e.aim.t >= 1.6) {
          const ty = m.y - 30, sp = 620, a = Math.atan2(ty - (e.y + e.def.size), m.x - e.x);
          this.shots.push({ kind: 'web', eshot: 'pebble', x: e.x, y: e.y + e.def.size, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, dmg: e.atk, pct: 0.4, radius: 6, pierce: 0, color: '#ffffff', crit: false, hit: new Set(), tick: 0, done: false, spin: 0, src: -1, tcat: m.slot, ty2: ty });
          e.aim = null; e.atkTimer = 0;
          this.sfx('throw');
        }
      }
      if (e.attacking && e.def.atk > 0) {
        if (e.atkTimer >= e.def.atkInterval && !e.aim) {
          e.atkTimer = 0;
          if (e.def.range) {
            // 일부 원거리 적은 바리케이드 너머 고양이를 직접 노린다 (대장보다 다른 고양이를 먼저)
            const cats = this.squad.filter((m) => m.level > 0 && !m.knockT);
            const pool = cats.filter((m) => m.slot !== 0);
            const tgt = Math.random() < (e.def.catShot ?? 0) && cats.length ? (pool.length ? pool : cats)[Math.floor(Math.random() * (pool.length || cats.length))] : null;
            // 고양이 위협은 한 번에 하나씩 (화면이 위협으로 도배되지 않게, 그리고 대응할 시간이 있게)
            const busy = this.time < this.threatCd;
            if ((e.def.shot === 'bomb' || e.def.shot === 'webcat') && this.time < this.aoeCd) {
              // 쉰다
            } else if (e.def.shot === 'bomb' && cats.length) {
              this.aoeCd = this.time + 5;
              // 폭탄 두더지: 고양이가 가장 몰린 곳에 경고 원 → 1.5초 뒤 펑
              const c = cats.reduce((best, m) => { const n = cats.filter((o) => Math.abs(o.x - m.x) < 90).length; return n > best.n ? { m, n } : best; }, { m: cats[0], n: 0 }).m;
              this.warns.push({ x: c.x, y: c.y - 20, r: 85, t: 0, life: 1.5 });
            } else if (e.def.shot === 'webcat' && pool.length) {
              this.aoeCd = this.time + 5;
              const free = pool.filter((m) => !m.webT);
              const m = (free.length ? free : pool)[Math.floor(Math.random() * (free.length || pool.length))];
              this.fx.push({ kind: 'zap', x: e.x, y: e.y, r: 4, t: 0, life: 0.35, color: '#d6b0ff', pts: [{ x: e.x, y: e.y }, { x: (e.x + m.x) / 2 + 12, y: (e.y + m.y) / 2 }, { x: m.x, y: m.y - 40 }] as ZapPoint[] });
              m.webT = 5; m.mishap = null;
              this.say(m, '거미줄이다냥! 풀어줘!');
              this.emote(m, 'emo-sweat');
              if (!this.webSeen) { this.webSeen = true; this.nextBanner = { text: '🕸️ 거미줄에 묶인 고양이를 톡 눌러 풀어요!', t: 2.6 }; }
            } else if (tgt && e.def.shot === 'pebble' && !busy && !this.enemies.some((o) => o.aim && !o.dead)) {
              this.threatCd = this.time + 1.2;
              // 저격쥐: 빨간 조준선으로 1.6초 겨눈 뒤 강하게 (고양이 최대 체력의 30%)
              e.aim = { slot: tgt.slot, t: 0 };
            } else if (e.def.shot === 'bomb' || e.def.shot === 'webcat') {
              // 노릴 고양이가 없으면 쉰다
            } else if (tgt && e.def.shot !== 'pebble') {
              const ty = tgt.y - 30;
              const sp = 380;
              const a = Math.atan2(ty - (e.y + e.def.size), tgt.x - e.x);
              const es = e.def.shot === 'acorn' || e.def.shot === 'poison' ? e.def.shot : 'web';
              this.shots.push({ kind: 'web', eshot: es, pct: es === 'poison' ? 0.2 : undefined, x: e.x, y: e.y + e.def.size, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, dmg: this.eAtk(e), radius: 6, pierce: 0, color: '#ffffff', crit: false, hit: new Set(), tick: 0, done: false, spin: 0, src: -1, tcat: tgt.slot, ty2: ty });
            } else
            this.shots.push({ kind: 'web', eshot: e.def.shot === 'tongue' || e.def.shot === 'pebble' || e.def.shot === 'acorn' || e.def.shot === 'poison' || e.def.shot === 'cork' ? e.def.shot : 'web', x: e.x, y: e.y + e.def.size, vx: 0, vy: e.def.shot === 'tongue' ? 900 : e.def.shot === 'cork' ? 520 : 360, dmg: this.eAtk(e), radius: e.def.shot === 'tongue' ? 10 : e.def.shot === 'cork' ? 9 : 5, pierce: 0, color: '#ffffff', crit: false, hit: new Set(), tick: 0, done: false, spin: 0, src: -1 });
          } else {
            // 집게벌레: 세 번째 공격마다 꽉 집기 (3배)
            const pinch = e.def.move === 'grab' && (e.hits = (e.hits ?? 0) + 1) % 3 === 0;
            this.damageBarricade(this.eAtk(e) * (pinch ? 3 : 1), e.x);
            if (pinch) { e.act = 0.5; this.shake = Math.max(this.shake, 0.2); this.fx.push({ kind: 'boom', x: e.x, y: CONFIG.barricadeY - 8, r: 30, t: 0, life: 0.35, color: '#ffd84d' }); }
            if (g.thorns > 0) {
              this.damageEnemy(e, g.power * g.thorns * this.dmgMul, { color: '#c9c9d6', src: g.slot });
              if (Math.random() < 0.3) this.fx.push({ kind: 'thorns', x: e.x, y: CONFIG.barricadeY, r: 14, t: 0, life: 0.25, color: '#ffffff' });
            }
          }
        }
      }
    }
    this.separate();
    this.enemies = this.enemies.filter((e) => !(e.dead && e.deathT > 0.45));
  }

  /** 새 도적단의 특수 움직임. true를 돌려주면 이번 프레임의 이동·공격을 이 함수가 대신했다 */
  private enemyMove(e: Enemy, dt: number, stopY: number, slow: number): boolean {
    const d = e.def;
    e.act = Math.max(0, (e.act ?? 0) - dt);
    if (e.actCd === undefined) e.actCd = 1 + Math.random() * 2.5;
    e.actCd -= dt;
    const far = stopY - e.y;
    const inField = e.y > CONFIG.fieldTop + 20;
    const poof = (img: string, r: number, x = e.x, y = e.y): void => { this.fx.push({ kind: 'icon', img, x, y, r, t: 0, life: 0.5, color: '#ffffff' }); };
    switch (d.move) {
      case 'dash': {
        // 콧김 뿜으며 기 모으기(0.7초) → 쏜살같이 돌진 → 바리케이드를 들이받는다 (2배, 장수풍뎅이 3배)
        if (e.mv === 'wind') {
          e.act = 0.1;
          e.mvT = (e.mvT ?? 0) + dt;
          if (e.mvT >= 0.7) { e.mv = 'go'; e.mvT = 0; }
          return true;
        }
        if (e.mv === 'go') {
          e.act = 0.1;
          e.mvT = (e.mvT ?? 0) + dt;
          e.y = Math.min(stopY, e.y + d.speed * 7 * slow * dt);
          e.x = e.baseX;
          if (e.y >= stopY) {
            e.mv = undefined; e.actCd = 4 + Math.random() * 2; e.atkTimer = 0;
            const big = d.id === 'rhinobeetle';
            this.damageBarricade(this.eAtk(e) * (big ? 3 : 2), e.x);
            this.shake = Math.max(this.shake, big ? 0.35 : 0.18);
            this.fx.push({ kind: 'boom', x: e.x, y: CONFIG.barricadeY - 10, r: d.size * 2.4, t: 0, life: 0.4, color: '#ffd84d' });
            this.sfx('thud');
          } else if (e.mvT > 1.8) { e.mv = undefined; e.actCd = 3; }
          return true;
        }
        if (inField && e.actCd <= 0 && far > 90) { e.mv = 'wind'; e.mvT = 0; poof('fx-poof', 18, e.x, e.y + d.size * 0.6); }
        return false;
      }
      case 'leap': {
        // 메뚜기: 훌쩍 뛰어 몇 칸을 넘어온다 (공중에선 반만 맞음)
        if (e.mv === 'air') {
          e.act = 0.1;
          e.mvT = (e.mvT ?? 0) + dt;
          const k = Math.min(1, e.mvT / 0.6);
          const to = Math.min(stopY, (e.mvY ?? e.y) + 130);
          e.y = (e.mvY ?? e.y) + (to - (e.mvY ?? e.y)) * k;
          e.jumpH = Math.sin(k * Math.PI) * 55;
          if (k >= 1) { e.mv = undefined; e.jumpH = 0; e.actCd = 1.8 + Math.random(); poof('fx-poof', 16, e.x, e.y + d.size * 0.6); }
          return true;
        }
        if (inField && e.actCd <= 0 && far > 60) { e.mv = 'air'; e.mvT = 0; e.mvY = e.y; }
        return false;
      }
      case 'roll': {
        // 공벌레·고슴도치: 몸을 말고 굴러온다 (빠르고 단단). 닿으면 쿵
        if (e.mv === 'roll') {
          e.act = 0.1;
          e.mvT = (e.mvT ?? 0) + dt;
          e.y = Math.min(stopY, e.y + d.speed * 3 * slow * dt);
          e.x = e.baseX;
          if (e.y >= stopY) {
            e.mv = undefined; e.actCd = 3;
            this.damageBarricade(this.eAtk(e) * 1.5, e.x);
            this.fx.push({ kind: 'boom', x: e.x, y: CONFIG.barricadeY - 8, r: d.size * 1.8, t: 0, life: 0.35, color: '#ffffff' });
            this.sfx('thud');
          } else if (e.mvT > 2.2) { e.mv = undefined; e.actCd = 2.5; }
          return true;
        }
        if (inField && e.actCd <= 0 && far > 80) { e.mv = 'roll'; e.mvT = 0; }
        return false;
      }
      case 'shell': {
        // 달팽이: 맞으면 껍질 성에 2.2초 숨는다 (숨으면 피해 10%)
        if (e.mv === 'hide') {
          e.act = 0.1; e.attacking = false;
          e.mvT = (e.mvT ?? 0) + dt;
          if (e.mvT > 2.2) { e.mv = undefined; e.actCd = 4; }
          return true;
        }
        return false;
      }
      case 'bounce': {
        // 햄스터 볼: 벽에 튕기며 지그재그
        if (e.bvx === undefined) e.bvx = (Math.random() < 0.5 ? -1 : 1) * (90 + Math.random() * 60);
        if (far > 4) {
          e.baseX += e.bvx * slow * dt;
          if (e.baseX < 26 || e.baseX > W - 26) {
            e.bvx = -e.bvx; e.baseX = Math.max(26, Math.min(W - 26, e.baseX)); e.act = 0.3;
            this.fx.push({ kind: 'spark', x: e.x, y: e.y, r: 18, t: 0, life: 0.2, color: '#ffffff' });
          }
        }
        return false;
      }
      case 'powder': {
        // 가루 나방: 고양이 한 마리를 재운다 (톡 눌러 깨우기)
        if (inField && e.actCd <= 0 && e.y > CONFIG.fieldTop + (CONFIG.barricadeY - CONFIG.fieldTop) * 0.3 && this.time >= this.powderCd) {
          const cand = this.squad.filter((m) => m.slot !== 0 && m.level > 0 && !m.mishap && !m.webT && m.ultT <= 0);
          if (cand.length) {
            const m = cand[Math.floor(Math.random() * cand.length)];
            m.mishap = { kind: 'sleep', t: 0, dur: MISHAP.sleep.dur };
            this.emote(m, 'emo-question');
            this.say(m, '나방 가루… 졸려냥…');
            this.fx.push({ kind: 'icon', img: 'fx-powder', x: m.x, y: m.y - 50, r: 46, t: 0, life: 0.9, color: '#ffffff' });
            poof('fx-powder', 30, e.x, e.y + 16);
            e.act = 0.8; e.actCd = 10; this.powderCd = this.time + 6;
            this.sfx('discover');
          } else e.actCd = 2;
        }
        return false;
      }
      case 'blink': {
        // 닌자쥐: 연막(0.45초 동안 안 맞음) → 훨씬 앞쪽 다른 자리에서 나타난다
        if (e.mv === 'smoke') {
          e.act = 0.1;
          e.mvT = (e.mvT ?? 0) + dt;
          if (e.mvT >= 0.45) {
            e.mv = undefined; e.invis = false; e.actCd = 3.2 + Math.random();
            e.y = Math.min(stopY - 10, e.y + 150);
            e.baseX = e.x = 40 + Math.random() * (W - 80);
            poof('fx-smoke', 30);
          }
          return true;
        }
        if (inField && e.actCd <= 0 && far > 150) { e.mv = 'smoke'; e.mvT = 0; e.invis = true; poof('fx-smoke', 34); this.sfx('pop'); }
        return false;
      }
      case 'heal': {
        // 꿀벌 간호병: 주변 적의 체력을 채운다
        if (e.actCd <= 0 && inField) {
          const hurt = this.enemies.filter((o) => o !== e && !o.dead && o.hp < o.maxHp && Math.hypot(o.x - e.x, o.y - e.y) < 150);
          if (hurt.length) {
            for (const o of hurt) {
              const h = o.maxHp * (o.def.boss ? 0.03 : 0.18);
              o.hp = Math.min(o.maxHp, o.hp + h);
              this.fx.push({ kind: 'heal', x: o.x, y: o.y, r: o.def.size * 1.2, t: 0, life: 0.5, color: '#ffd84d' });
            }
            poof('fx-honey', 34, e.x, e.y + 20);
            e.act = 0.6; e.actCd = 4;
          } else e.actCd = 1;
        }
        return false;
      }
      case 'side': {
        if (e.mv === 'side') {
          e.act = 0.1;
          e.mvT = (e.mvT ?? 0) + dt;
          e.baseX = Math.max(24, Math.min(W - 24, e.baseX + (e.bvx ?? 0) * dt));
          e.x = e.baseX;
          if (e.mvT > 0.35) { e.mv = undefined; e.actCd = 2.4 + Math.random(); }
          return true;
        }
        if (inField && e.actCd <= 0 && far > 30) this.sideDash(e);
        return false;
      }
      case 'dive': {
        // 박쥐: 공중에서 1.2초 멈춰 노리다가 바리케이드로 급강하 (2배)
        if (e.mv === 'hover') {
          e.act = 0.1;
          e.mvT = (e.mvT ?? 0) + dt;
          e.x = e.baseX + Math.sin(e.animT * 9) * 4;
          if (e.mvT >= 1.2) { e.mv = 'go'; e.mvT = 0; }
          return true;
        }
        if (e.mv === 'go') {
          e.act = 0.1;
          e.y = Math.min(stopY, e.y + 460 * dt);
          e.x = e.baseX;
          if (e.y >= stopY) {
            e.mv = undefined; e.dived = true; e.atkTimer = 0;
            this.damageBarricade(this.eAtk(e) * 2, e.x);
            this.fx.push({ kind: 'boom', x: e.x, y: CONFIG.barricadeY - 10, r: 34, t: 0, life: 0.35, color: '#c8a0ff' });
            this.sfx('thud');
          }
          return true;
        }
        if (!e.dived && e.y > CONFIG.fieldTop + (CONFIG.barricadeY - CONFIG.fieldTop) * 0.3 && far > 100) { e.mv = 'hover'; e.mvT = 0; }
        return false;
      }
      case 'boom': {
        // 반딧불: 바리케이드에 닿으면 1초 번쩍이다 펑 (먼저 잡으면 안 터짐)
        if (e.mv === 'glow') {
          e.act = 0.1; e.attacking = false;
          e.mvT = (e.mvT ?? 0) + dt;
          if (e.mvT >= 1) {
            this.damageBarricade(this.eAtk(e), e.x);
            this.fx.push({ kind: 'icon', img: 'fx-flash', x: e.x, y: e.y, r: 60, t: 0, life: 0.5, color: '#ffffff' });
            this.fx.push({ kind: 'boom', x: e.x, y: e.y, r: 60, t: 0, life: 0.45, color: '#fff27a' });
            this.sfx('boom'); this.shake = Math.max(this.shake, 0.3);
            e.dead = true; e.deathT = 1;
          }
          return true;
        }
        if (far <= 2) { e.mv = 'glow'; e.mvT = 0; return true; }
        return false;
      }
    }
    return false;
  }

  /** 도마뱀: 옆으로 휙 (가운데 쪽으로) */
  private sideDash(e: Enemy): void {
    const dir = e.x < 70 ? 1 : e.x > W - 70 ? -1 : Math.random() < 0.5 ? -1 : 1;
    e.mv = 'side'; e.mvT = 0; e.bvx = dir * 330;
    this.fx.push({ kind: 'poof', x: e.x, y: e.y + e.def.size * 0.5, r: 18, t: 0, life: 0.3, color: '#ffffff' });
  }

  /** 적끼리 겹치지 않게 밀어내서 바리케이드 앞에 무리가 쌓이게 한다 */
  private separate(): void {
    const list = this.enemies.filter((e) => !e.dead && !e.def.flying);
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const min = (a.def.size + b.def.size) * 0.75;
        if (Math.abs(dx) > min || Math.abs(dy) > min) continue;
        const d = Math.hypot(dx, dy) || 0.01;
        if (d >= min) continue;
        const push = (min - d) * 0.5;
        const nx = dx / d;
        const ny = dy / d;
        const wa = a.def.boss ? 0.1 : 1;
        const wb = b.def.boss ? 0.1 : 1;
        a.x -= nx * push * wa; a.baseX -= nx * push * wa;
        b.x += nx * push * wb; b.baseX += nx * push * wb;
        // 아래(앞) 쪽 적은 그대로 두고, 뒤쪽 적만 위로 밀린다
        if (dy > 0) a.y -= Math.abs(ny) * push * wa; else b.y -= Math.abs(ny) * push * wb;
      }
    }
    for (const e of list) { e.x = Math.max(16, Math.min(W - 16, e.x)); e.baseX = Math.max(16, Math.min(W - 16, e.baseX)); }
  }

  private damageBarricade(dmg: number, x: number): void {
    this.sfx('hurt');
    let real = dmg * (1 - this.guard.reduce) * (1 - this.bonus.reduce) * (1 - this.syn('guard'));
    if (this.shield > 0) {
      const absorbed = Math.min(this.shield, real);
      this.shield -= absorbed;
      real -= absorbed;
      if (real <= 0) return;
    }
    this.hp -= real;
    // 첫 판(튜토리얼) 첫 1분(대본 돌격)만 지켜 준다. 그 뒤로는 잘못하면 진짜 무너진다
    if (this.tutorial && this.stage.no === 1 && this.time < 60) this.hp = Math.max(this.hp, this.maxHp * 0.5);
    this.lastHurtT = this.time;
    this.minHpRatio = Math.min(this.minHpRatio, Math.max(0, this.hp / this.maxHp));
    this.hitFlash = 0.12;
    if (Math.random() < 0.35) this.addFloat(x, CONFIG.barricadeY + 18, `-${Math.round(real)}`, '#ff6b6b', 13);
  }

  private repair(amount: number): void {
    // 바리케이드를 고치는 힘으로 고양이들도 조금 회복
    const k = (amount / this.maxHp) * 0.75;
    for (const m of this.squad) if (m.level > 0) m.hp = Math.min(m.maxHp, m.hp + m.maxHp * k);
    const before = this.hp;
    this.hp = Math.min(this.maxHp, this.hp + amount);
    const healed = Math.round(this.hp - before);
    if (healed > 0) {
      this.addFloat(W / 2, CONFIG.barricadeY + 30, `+${healed}`, '#7dff9a', 18);
      this.fx.push({ kind: 'heal', x: W / 2, y: CONFIG.barricadeY + 20, r: W / 2, t: 0, life: 0.6, color: '#7dff9a' });
    }
  }

  damageEnemy(e: Enemy, dmg: number, o: { crit?: boolean; color?: string; slow?: number; slowDur?: number; stun?: number; knock?: number; quiet?: boolean; src?: number } = {}): void {
    if (e.dead || e.burrowed) return;
    if (e.def.armor && !(e.shredT && e.shredT > 0)) dmg *= 1 - e.def.armor;
    if (e.invis) return;
    // 새 도적단: 굴러올 땐 단단 · 껍질에 숨으면 거의 안 들어감 · 공중·옆걸음 중엔 반만
    if (e.mv === 'roll') dmg *= e.def.id === 'hedgehog' ? 0.3 : 0.4;
    else if (e.mv === 'hide') dmg *= 0.1;
    else if (e.mv === 'air' || e.mv === 'side') dmg *= 0.5;
    if (e.markT && e.markT > 0) dmg *= 1 + (e.markAmt ?? 0);
    if (e.sleepT && e.sleepT > 0) { dmg *= 1 + (e.sleepMark ?? 0); e.sleepT = 0; }
    if (o.src !== undefined && o.src >= 0) {
      const m = this.squad[o.src];
      // 상성: 강한 상대 +30% · 진형: 자기 앞 적 +20%
      if (CAT_VS[m.def.id] && CAT_VS[m.def.id] === familyOf(e.def)) dmg *= 1 + VS_BONUS;
      dmg *= this.traitDmg(m, e);
      if (this.formation !== 'wide' && Math.abs(e.x - m.x) < ZONE_RANGE) dmg *= 1 + ZONE_BONUS;
    }
    if (e.shield && e.shield > 0) {
      const ab = Math.min(e.shield, dmg);
      e.shield -= ab; dmg -= ab;
      e.hitFlash = 0.12;
      if (e.shield <= 0) { this.fx.push({ kind: 'ring', x: e.x, y: e.y, r: e.def.size * 2, t: 0, life: 0.4, color: '#8fd0ff' }); this.sfx('shield'); }
      if (dmg <= 0) return;
    }
    if (o.src !== undefined && o.src >= 0) this.squad[o.src].dealt += Math.min(dmg, e.hp);
    else if (o.src === -2) this.turretDealt += Math.min(dmg, e.hp);
    e.hp -= dmg;
    if (e.hp > 0 && e.def.move === 'shell' && !e.mv && (e.actCd ?? 0) <= 0) { e.mv = 'hide'; e.mvT = 0; e.actCd = 5; }
    if (e.hp > 0 && e.def.move === 'side' && !e.tail && e.hp < e.maxHp * 0.5) {
      // 도마뱀: 꼬리를 떼고 옆으로 휙
      e.tail = true;
      this.fx.push({ kind: 'icon', img: 'fx-tail', x: e.x, y: e.y, r: 22, t: 0, life: 0.8, color: '#8fd14f' });
      this.sideDash(e);
    }
    if (o.crit) this.stop(0.035, 0.06);
    else if (!o.quiet && dmg > e.maxHp * 0.3) this.stop(0.03);
    if (o.crit) { this.sfx('crit'); this.fx.push({ kind: 'boom', x: e.x, y: e.y - e.def.size * 0.3, r: 16 + e.def.size * 0.4, t: 0, life: 0.35, color: '#ffb347' }); }
    else if (!o.quiet) this.sfx('hit');
    e.hitFlash = 0.12;
    if (o.slow) { e.slowAmt = Math.max(e.def.boss ? o.slow * 0.5 : o.slow, e.slowT > 0 ? e.slowAmt : 0); e.slowT = Math.max(e.slowT, o.slowDur ?? 1); }
    if (o.stun) e.stunT = Math.max(e.stunT, e.def.boss ? o.stun * 0.3 : o.stun);
    // 넉백: 공격 종류에 따라 뒤로 '스윽' 밀려남 (속도로 주고 점점 감속)
    const kindKnock = o.src !== undefined && o.src >= 0 ? KNOCK_BY_KIND[this.squad[o.src].weapon.kind] ?? 0 : 0;
    const knock = (o.knock ?? 0) + kindKnock * (o.crit ? 1.6 : 1);
    if (knock > 0) {
      const resist = e.def.boss ? 0.15 : e.def.armor ? 1 - e.def.armor * 0.8 : 1;
      e.kbV = Math.min(900, (e.kbV ?? 0) + knock * resist * 7);
    }
    if (!o.quiet && Math.random() < 0.4) this.fx.push({ kind: 'spark', x: e.x + (Math.random() - 0.5) * e.def.size, y: e.y - e.def.size * 0.4, r: 8 + e.def.size * 0.5, t: 0, life: 0.18, color: o.color ?? '#fff3b0' });
    if (!o.quiet || o.crit || Math.random() < 0.3) {
      this.addFloat(e.x + (Math.random() - 0.5) * 16, e.y - e.def.size - 6, o.crit ? `${fmtDmg(dmg)}!` : fmtDmg(dmg),
        o.crit ? '#ff4d5e' : o.color ?? '#ffffff', o.crit ? 28 : dmg > 300 ? 22 : 17);
    }
    if (e.hp <= 0) {
      e.hp = 0;
      e.dead = true;
      e.deathT = 0;
      this.kills += Math.round(e.worth ?? 1);
      this.onKillCombo(e);
      if (o.src !== undefined && o.src >= 0) this.onCatKill(this.squad[o.src], e);
      if (e.pop) this.popBurst(e);
      if (e.elite) {
        const c = 2 + this.stage.no;
        this.bonusCoins += c;
        this.addFloat(e.x, e.y - 30, `✨ 엘리트 +${c}`, '#ffd84d', 16);
        if (e.elite === 'split' && !e.ghost) for (let j = 0; j < 2; j++) { const sm = this.spawn('mouse', Math.max(30, Math.min(W - 30, e.x + (j ? 26 : -26))), e.y, Math.max(1, (e.worth ?? 1) * 0.4)); sm.kbV = 80; }
      }
      if (e.def.split && !e.ghost) {
        const sp = e.def.split;
        for (let j = 0; j < sp.count; j++) {
          const a = (j / sp.count) * Math.PI * 2;
          const sm = this.spawn(sp.kind, Math.max(30, Math.min(W - 30, e.x + Math.cos(a) * 30)), e.y + Math.sin(a) * 14, Math.max(1, (e.worth ?? 1) * 0.35));
          sm.kbV = 60 + Math.random() * 60;
        }
        this.fx.push({ kind: 'icon', img: 'fx-poof', x: e.x, y: e.y, r: 40, t: 0, life: 0.5, color: '#ffffff' });
      }
      if (e.def.id === 'thief') {
        const c = Math.round(30 + this.stage.no * 10);
        this.bonusCoins += c;
        this.banner = { text: `🍥 츄르를 되찾았어요! 코인 +${c}`, t: 2 };
        this.sfx('gacha');
      }
      this.burst(e.x, e.y, e.def.color, e.def.boss ? 24 : 4);
      this.fx.push({ kind: 'poof', x: e.x, y: e.y, r: e.def.size * 1.5, t: 0, life: 0.45, color: '#ffffff' });
      this.sfx(e.def.boss ? 'boom' : 'kill');
      if (e.def.boss) this.fx.push({ kind: 'boom', x: e.x, y: e.y, r: 90, t: 0, life: 0.6, color: '#ff8a3d' });
      if (e.def.id === 'pigeon' || e.def.id === 'crowboss') this.fx.push({ kind: 'feather', x: e.x, y: e.y, r: e.def.size * 1.6, t: 0, life: 0.6, color: '#fff' });
      if (e.def.id === 'slug') this.fx.push({ kind: 'slime', x: e.x, y: e.y, r: 26, t: 0, life: 3, color: '#8fd14f' });
      if (e.def.flee) {
        const bonus = Math.round(30 + this.stage.no * 12);
        this.bonusCoins += bonus;
        this.fx.push({ kind: 'coins', x: e.x, y: e.y, r: 40, t: 0, life: 0.8, color: '#ffd84d' });
        this.addFloat(e.x, e.y - 30, `+${bonus} 코인!`, '#ffd84d', 20);
        this.sfx('gacha');
      }
      const goo = e.def.id === 'mouse' || e.def.id === 'ratking' ? 'rgba(200,195,210,0.55)' : e.def.id === 'spider' ? 'rgba(150,110,200,0.45)' : 'rgba(150,190,60,0.42)';
      this.decals.push({ x: e.x, y: e.y, r: e.def.size * (e.def.boss ? 2.2 : 1.4), color: goo, t: 0, seed: Math.random() * 10 });
      if (this.decals.length > 70) this.decals.shift();
      this.gainXp(e.def.xp * (e.worth ?? 1) * (e.elite ? 3 : 1) * (1 + Math.min(0.5, this.combo / 200)));
      if (e.def.boss) { this.hitStop = 0.18; this.shake = 0.6; this.banner = { text: `${e.def.name} 격파!`, t: 1.8 }; }
    }
  }

  private gainXp(n: number): void {
    if (this.phase !== 'playing') return;
    this.xp += n * (1 + this.bonus.xp + (this.weather.id === 'festival' ? 0.25 : this.weather.id === 'windy' ? 0.15 : 0));
    while (this.xp >= this.xpNeed) {
      this.xp -= this.xpNeed;
      this.level++;
      this.pendingLevels++;
    }
    if (this.pendingLevels > 0 && !this.choice) this.openChoice();
  }

  // ───────────── 고양이 스킬 ─────────────

  private alive(): Enemy[] { return this.enemies.filter((e) => !e.dead && !e.burrowed && !e.invis && !e.dropTo && e.y > this.top - 30); }

  private frontmost(list: Enemy[]): Enemy | null {
    let best: Enemy | null = null;
    for (const e of list) if (!best || e.y > best.y) best = e;
    return best;
  }

  /** 반경 r 안에 적이 가장 많이 모인 지점 */
  private densest(list: Enemy[], r: number): { x: number; y: number } | null {
    if (!list.length) return null;
    let best = list[0];
    let bestN = -1;
    const sample = list.length > 40 ? list.filter(() => Math.random() < 40 / list.length) : list;
    for (const c of sample) {
      let n = 0;
      for (const e of list) if (Math.hypot(e.x - c.x, e.y - c.y) <= r) n += e.def.boss ? 3 : 1;
      n += c.y / 1000; // 동점이면 앞쪽 우선
      if (n > bestN) { bestN = n; best = c; }
    }
    return { x: best.x, y: best.y };
  }

  /** 폭 w의 세로줄에 적이 가장 많은 x */
  private bestColumn(list: Enemy[], w: number, exclude?: number): number | null {
    if (!list.length) return null;
    let bestX = list[0].x;
    let bestN = -1;
    for (const c of list) {
      if (exclude !== undefined && Math.abs(c.x - exclude) < w) continue;
      let n = 0;
      for (const e of list) if (Math.abs(e.x - c.x) <= w / 2 + e.def.size * 0.5) n++;
      if (n > bestN) { bestN = n; bestX = c.x; }
    }
    return bestN < 0 ? null : bestX;
  }

  sfx(name: string): void {
    if (this.events.length < 40) this.events.push(name);
  }

  say(m: Member, text: string): void {
    m.speech = { text, t: 2.4 };
  }

  private chatterT = 8;

  private updateSquad(dt: number): void {
    const spd = this.speedMul;
    this.chatterT -= dt;
    if (this.chatterT <= 0) {
      this.chatterT = 9 + Math.random() * 8;
      const awake = this.squad.filter((m) => m.level > 0 && !m.speech);
      if (awake.length) this.say(awake[Math.floor(Math.random() * awake.length)], BATTLE_LINES[Math.floor(Math.random() * BATTLE_LINES.length)]);
    }
    // 집사 지원 출동: 로봇청소기
    if (this.time > 12) {
      this.supportT -= dt;
      if (this.supportT <= 0) {
        this.supportT = this.weather.id === 'cleaning' ? 13 : 26;
        const y = CONFIG.fieldTop + 140 + Math.random() * (CONFIG.barricadeY - CONFIG.fieldTop - 320);
        const fromLeft = Math.random() < 0.5;
        this.shots.push({ kind: 'vacuum', x: fromLeft ? -50 : W + 50, y, vx: fromLeft ? 230 : -230, vy: 0, dmg: this.hero.power * 1.3 * this.dmgMul, radius: 36, pierce: 999, color: '#9fd8ff', crit: false, hit: new Set(), tick: 0, done: false, spin: 0, src: -1 });
        this.banner = { text: '🤖 집사의 로봇청소기 출동!', t: 1.6 };
        this.sfx('vacuum');
      }
    }
    this.updateMishaps(dt);
    for (const m of this.squad) {
      m.x += (m.targetX - m.x) * Math.min(1, dt * 6);
      m.enterT = Math.max(0, m.enterT - dt);
      if (m.speech) { m.speech.t -= dt; if (m.speech.t <= 0) m.speech = null; }
      m.swing = Math.max(0, m.swing - dt * 3);
      m.wakeFx = Math.max(0, m.wakeFx - dt);
      if (m.level <= 0) continue;
      m.ultCd = Math.max(0, m.ultCd - dt / (1 - this.syn('rush')));
      m.ultT = Math.max(0, m.ultT - dt);
      if (m.hitT) m.hitT = Math.max(0, m.hitT - dt);
      if (m.awakeT) m.awakeT = Math.max(0, m.awakeT - dt);
      if (m.emo) { m.emo.t -= dt; if (m.emo.t <= 0) m.emo = null; }
      // 한동안 안 맞으면 조금씩 회복 (초당 2%)
      m.lastHitAt ??= -99;
      if (this.time - m.lastHitAt > 8 && m.hp < m.maxHp && !m.knockT) m.hp = Math.min(m.maxHp, m.hp + m.maxHp * 0.01 * dt);
      if (m.knockT) {
        m.knockT = Math.max(0, m.knockT - dt);
        if (m.knockT <= 0) { m.knockT = 0; m.hp = m.maxHp * 0.5; this.say(m, '다시 간다냥!'); }
        continue;
      }
      if (m.webT) { m.webT = Math.max(0, m.webT - dt); if (m.webT > 0) continue; }
      if (m.mishap) {
        m.mishap.t += dt;
        if (m.mishap.t >= m.mishap.dur) { m.mishap = null; this.say(m, '다시 집중!'); }
        continue;
      }
      const frenzy = m.ultT > 0 ? ULT_RATE : 1;
      this.sideAttack(m, dt * frenzy);
      if (m.slot === 0) this.leaderStamp(m, dt * frenzy);
      const p = this.params(m);
      if (p.interval <= 0) continue;
      m.timer += dt * (m.weapon.kind === 'heal' ? 1 : spd) * frenzy * this.traitSpeed(m);
      if (m.timer < p.interval) continue;
      if (this.fire(m, p)) {
        m.timer = 0;
        m.swing = 1;
      } else {
        m.timer = p.interval; // 대상이 생길 때까지 대기
      }
    }
  }

  /** 고양이가 맞음: 0이 되면 후퇴 (대장은 6초 기절 뒤 절반 체력으로 복귀) */
  catsLost = 0;
  /**
   * 보스 돌진: 고양이들에게 밀려 위쪽에 묶여 있으면 몇 초마다 기를 모았다가
   * 바리케이드까지 달려들거나(돌진) 뛰어든다(도약). 이때는 밀치기·기절이 안 먹힌다.
   * 도착하면 바리케이드와 근처 고양이를 함께 친다 → 보스만 남아도 끝까지 긴장되게.
   * 돌진 중이면 true (이번 프레임의 다른 움직임은 건너뜀)
   */
  private bossCharge(e: Enemy, dt: number): boolean {
    const stopY = CONFIG.barricadeY - e.def.size * 0.6 - (e.def.range ?? 0);
    const c = e.charge;
    if (!c) {
      // 이미 바리케이드 가까이 있으면 돌진할 필요가 없다 (위에 밀려 묶여 있을수록 돌진한다)
      if (e.y >= stopY - 70) return false;
      e.chargeT = (e.chargeT ?? 0) + dt * (e.rage ? 1.35 : 1);
      if (e.chargeT < Game.CHARGE_EVERY) return false;
      e.chargeT = 0;
      e.chargeN = (e.chargeN ?? 0) + 1;
      const leap = !!(e.def.flying || e.def.hop) || e.chargeN % 2 === 0;
      e.charge = { kind: leap ? 'leap' : 'run', phase: 'wind', t: 0, y0: e.y };
      e.kbV = 0;
      e.attacking = false;
      this.banner = { text: leap ? `⚠ ${e.def.name}가 뛰어들려 해요!` : `⚠ ${e.def.name} 돌진 준비!`, t: 1.3 };
      this.sfx('boss');
      return true;
    }
    c.t += dt;
    e.kbV = 0;
    if (c.phase === 'wind') {
      e.hitFlash = Math.max(e.hitFlash, 0.05);
      if (c.t >= Game.CHARGE_WIND) { c.phase = 'go'; c.t = 0; c.y0 = e.y; this.sfx('pounce'); }
      return true;
    }
    if (c.kind === 'run') {
      e.y = Math.min(stopY, e.y + 560 * dt);
      e.x = Math.max(20, Math.min(W - 20, e.baseX));
      if (e.y >= stopY) this.bossSlam(e);
    } else {
      const k = Math.min(1, c.t / 0.75);
      e.y = c.y0 + (stopY - c.y0) * k;
      e.jumpH = Math.sin(k * Math.PI) * 150;
      if (k >= 1) this.bossSlam(e);
    }
    return true;
  }

  /** 돌진·도약 착지: 바리케이드를 세게 치고, 근처 고양이도 휘청 (최대 체력의 55%, 분노 땐 70%: 이미 다친 고양이는 후퇴할 수 있다) */
  private bossSlam(e: Enemy): void {
    e.charge = undefined;
    e.jumpH = 0;
    e.attacking = true;
    e.atkTimer = 0;
    this.damageBarricade(this.eAtk(e), e.x);
    for (const m of this.squad) if (m.level > 0 && !m.knockT && Math.abs(m.x - e.x) < 150) this.hurtCat(m, m.maxHp * (e.rage ? 0.7 : 0.55));
    this.fx.push({ kind: 'boom', x: e.x, y: CONFIG.barricadeY, r: 150, t: 0, life: 0.6, color: '#ff7a3a' });
    this.sfx('boom');
    this.shake = Math.max(this.shake, 0.6);
    this.hitStop = Math.max(this.hitStop, 0.08);
  }

  private hurtCat(m: Member, dmg: number): void {
    const real = dmg * (1 - this.guard.reduce * 0.5) * (1 - this.bonus.reduce) * (1 - this.syn('guard'));
    m.hp -= real;
    m.hitT = 0.25;
    m.lastHitAt = this.time;
    this.addFloat(m.x, m.y - 70, `-${Math.round(real)}`, '#ff9a9a', 12);
    if (!m.emo) this.emote(m, m.hp - real < m.maxHp * 0.3 ? 'emo-anger' : 'emo-sweat');
    this.sfx('hurt');
    if (m.hp > 0) { if (m.hp < m.maxHp * 0.3 && !m.speech) this.say(m, '아야… 아파냥!'); return; }
    if (m.slot === 0) {
      m.hp = 0;
      m.knockT = 6;
      this.say(m, '어지러워냥…');
      this.banner = { text: `😵 ${m.def.name} 기절! 6초 뒤 일어나요`, t: 1.8 };
      return;
    }
    // 후퇴: 자리를 비우고, 25초 뒤에야 다시 부를 수 있다. 대신 바로 다른 고양이를 부를 기회
    this.say(m, '후퇴할게냥…');
    this.fx.push({ kind: 'poof', x: m.x, y: m.y - 30, r: 40, t: 0, life: 0.5, color: '#ffffff' });
    m.level = 0; m.picks = {}; m.evolved = false; m.ultT = 0; m.mishap = null; m.joinOrder = -1;
    m.hp = m.maxHp; m.backAt = this.time + 25;
    this.catsLost++;
    this.layout();
    this.refreshSynergy();
    this.banner = { text: `😿 ${m.def.name} 후퇴! 새 고양이를 불러요`, t: 2 };
    this.pendingLevels++;
    if (!this.choice) this.openChoice();
  }

  /** 장난감 포탑: 바리케이드 위에서 알아서 쏜다 (피해는 대장 공격력에 비례) */
  private updateTurrets(dt: number): void {
    for (const td of TURRETS) {
      const lv = this.base[td.id];
      this.turretFlash[td.id] = Math.max(0, this.turretFlash[td.id] - dt);
      if (lv <= 0) continue;
      this.turretT[td.id] -= dt;
      if (this.turretT[td.id] > 0) continue;
      const list = this.alive().filter((e) => e.y > this.top);
      if (!list.length) { this.turretT[td.id] = 0.3; continue; }
      const dmg = this.hero.power * td.dmgK * turretMul(lv) * this.dmgMul;
      const ox = W * td.x;
      const oy = CONFIG.barricadeY - 70;
      let fired = false;
      if (td.id === 'spray') {
        const range = 240;
        const near = list.filter((e) => e.y > CONFIG.barricadeY - range);
        if (near.length) {
          const tx = this.bestColumn(near, 90) ?? W / 2;
          const ang = Math.atan2(-range, tx - ox);
          const cone = 0.5;
          for (const e of near) {
            const da = Math.atan2(e.y - oy, e.x - ox) - ang;
            if (Math.hypot(e.x - ox, e.y - oy) <= range && Math.abs(Math.atan2(Math.sin(da), Math.cos(da))) <= cone) this.damageEnemy(e, dmg * (BUGS.has(e.def.id) ? 2 : 1), { quiet: true, src: -2, color: '#c8f0ff', knock: 8 });
          }
          this.fx.push({ kind: 'spray', x: ox, y: oy, r: range, t: 0, life: 0.45, color: '#d8f4ff', ang, x2: cone });
          fired = true;
        }
      } else if (td.id === 'ball') {
        const t = list.reduce((a, b) => (b.hp > a.hp ? b : a));
        const a = Math.atan2(t.y - oy, t.x - ox);
        const sp = 640;
        this.shots.push({ kind: 'bolt', x: ox, y: oy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, dmg, radius: 9, pierce: 0, color: '#d7f04a', crit: false, hit: new Set(), tick: 0, done: false, spin: 0, style: 'bell', src: -2 });
        fired = true;
      } else {
        const c = this.densest(list, 90);
        if (c) {
          for (const e of list) if (Math.hypot(e.x - c.x, e.y - c.y) <= 95 + e.def.size * 0.5) this.damageEnemy(e, dmg, { quiet: true, src: -2, slow: 0.4, slowDur: 2.2, color: '#ffd1e6' });
          this.fx.push({ kind: 'feather', x: c.x, y: c.y, r: 95, t: 0, life: 0.6, color: '#ffd1e6' });
          fired = true;
        }
      }
      this.turretT[td.id] = fired ? td.every : 0.3;
      if (fired) { this.turretFlash[td.id] = 0.25; this.sfx(td.id === 'spray' ? 'splash' : td.id === 'ball' ? 'pop' : 'yarn'); }
    }
  }

  /** 집사 비상벨: 바리케이드가 25% 아래로 떨어지면 판마다 한 번. 참치캔 폭탄으로 화면 정리 + 회복 */
  bellUsed = false;
  bellAt = -1;
  get bellReady(): boolean { return !this.ch(3) && !this.bellUsed && this.phase === 'playing' && this.hp > 0 && this.hp < this.maxHp * 0.25; }
  useBell(): boolean {
    if (!this.bellReady) return false;
    this.bellUsed = true;
    this.bellAt = this.time;
    for (const e of this.alive()) {
      this.damageEnemy(e, e.def.boss ? e.maxHp * 0.08 : e.maxHp * 0.45, { quiet: true, knock: 220, stun: 0.6 });
    }
    this.repair(this.maxHp * 0.15);
    for (const m of this.squad) if (m.level > 0) m.hp = Math.min(m.maxHp, m.hp + m.maxHp * 0.4);
    this.warns = [];
    this.fx.push({ kind: 'boom', x: W / 2, y: CONFIG.barricadeY - 260, r: 260, t: 0, life: 0.8, color: '#ffd84d' });
    this.shake = 0.8; this.hitStop = 0.2;
    this.banner = { text: '🔔 집사 비상벨! 참치캔 폭탄 투하!', t: 2.2 };
    this.sfx('boom'); this.sfx('meow-hi');
    for (const m of this.squad) if (m.level > 0) this.emote(m, 'emo-sparkle');
    return true;
  }

  /** 성격에 따른 공격 속도 */
  private traitSpeed(m: Member): number {
    const t = m.trait?.id;
    let k = 1;
    if (t === 'scaredy' && this.hp < this.maxHp * 0.5) k *= 1.25;
    if (m.awakeT && m.awakeT > 0) k *= t === 'sleepy' ? 1.9 : t === 'foodie' ? 1.3 : 1;
    return k;
  }
  /** 성격에 따른 피해 */
  private traitDmg(m: Member, e: Enemy): number {
    const t = m.trait?.id;
    let k = 1;
    if (t === 'hunter' && e.def.flying) k *= 1.2;
    if (t === 'foodie' && e.def.id === 'thief') k *= 3;
    if (m.awakeT && m.awakeT > 0) k *= t === 'scaredy' ? 1.8 : t === 'hunter' ? 1.7 : t === 'foodie' ? 1.6 : 1;
    return k;
  }

  /** 화면이 비면 시간을 앞당겨(⏩) 다음 적을 빨리 부른다. 아낀 시간만큼 승리 때 코인 */
  timeSaved = 0;
  ffCoins = 0;
  ffT = 0;
  private updatePressure(dt: number): void {
    this.ffT = Math.max(0, this.ffT - dt);
    if (this.tutorial || this.bossSpawned || this.time < 8 || this.phase !== 'playing') return;
    let n = 0;
    for (const e of this.enemies) if (!e.dead && e.y > this.top - 30) n++;
    const want = 4 + Math.min(8, this.stage.no * 0.35);
    if (n >= want) return;
    const k = 0.9 * (1 - n / want);
    this.time += dt * k;
    if (!this.stage.endless) this.timeSaved += dt * k;
    this.ffT = 0.4;
  }

  /** 연속 처치 콤보: 2.5초 안에 다음 처치. 25마다 코인 */
  combo = 0;
  maxCombo = 0;
  lastKillT = -9;
  private onKillCombo(e: Enemy): void {
    const before = this.combo;
    this.combo = this.time - this.lastKillT <= 2.5 ? this.combo + Math.round(e.worth ?? 1) : Math.round(e.worth ?? 1);
    this.lastKillT = this.time;
    this.maxCombo = Math.max(this.maxCombo, this.combo);
    if (Math.floor(this.combo / 25) > Math.floor(before / 25)) {
      const c = Math.round(2 + this.stage.no * 0.5); // 25콤보마다 조금씩 (콤보가 길어도 폭주하지 않게)
      this.bonusCoins += c;
      this.addFloat(W / 2, CONFIG.fieldTop + 120, `🔥 COMBO ${this.combo}! +${c}`, '#ffb347', 22);
      this.sfx('levelup');
    }
  }
  get comboLive(): boolean { return this.combo >= 5 && this.time - this.lastKillT <= 2.5; }

  /** 옆 쥐구멍 기습(4판~) · 천장 낙하 거미(5판~) */
  private specialSpawn(kind: EnemyKind): boolean {
    const st = this.stage;
    const d = ENEMIES[kind];
    if (st.endless || this.tutorial) return false;
    if (this.ch(5) && !d.boss && kind !== 'slingrat' && Math.random() < 0.1) { this.spawnCapped('slingrat'); return true; }
    if (kind === 'spider' && st.no >= 5 && Math.random() < 0.35) {
      const e = this.spawn(kind, 40 + Math.random() * (W - 80), CONFIG.fieldTop - 30);
      e.dropTo = CONFIG.barricadeY - 260 - Math.random() * 160;
      if (!this.dropSeen) { this.dropSeen = true; this.nextBanner = { text: '🕸️ 천장에서 거미가 툭 떨어져요!', t: 2 }; }
      return true;
    }
    if (!d.flying && !d.boss && st.no >= 4 && Math.random() < 0.12) {
      const left = Math.random() < 0.5;
      const y = CONFIG.fieldTop + (CONFIG.barricadeY - CONFIG.fieldTop) * (0.3 + Math.random() * 0.3);
      const e = this.spawn(kind, left ? 14 : W - 14, y);
      e.vx = (left ? 1 : -1) * (110 + Math.random() * 60);
      this.fx.push({ kind: 'dirt', x: left ? 10 : W - 10, y, r: 26, t: 0, life: 0.4, color: '#5a3a2a' });
      if (!this.sideSeen) { this.sideSeen = true; this.nextBanner = { text: '🕳️ 옆 쥐구멍에서 기습!', t: 2 }; }
      return true;
    }
    return false;
  }
  eliteSeen = false;
  webSeen = false;
  /** 다음 고양이 위협(저격·폭탄·거미줄)을 할 수 있는 시각 */
  threatCd = 0;
  aoeCd = 0;
  /** 가루 나방이 다시 고양이를 재울 수 있는 시각 */
  private powderCd = 0;
  /** 폭탄 경고 원 */
  warns: { x: number; y: number; r: number; t: number; life: number }[] = [];
  dropSeen = false;
  sideSeen = false;
  thiefLost = false;
  thiefDone = false;

  /** 돌발 상황: 18~30초마다 합류한 고양이(대장 제외) 하나가 딴짓을 한다. 친밀도가 높을수록 덜, 짧게 */
  mishapT = 20;
  mishapSeen = false;
  private updateMishaps(dt: number): void {
    if (this.tutorial || this.stage.no < 2 || this.bossIntro && this.time - this.bossIntro.at < 3) return;
    this.mishapT -= dt;
    if (this.mishapT > 0) return;
    this.mishapT = (18 + Math.random() * 12) * (this.weather.id === 'fishparty' ? 0.5 : 1) * (this.ch(4) ? 0.55 : 1);
    const cand = this.squad.filter((m) => m.slot !== 0 && m.level > 0 && !m.mishap && m.ultT <= 0);
    if (!cand.length || this.squad.some((m) => m.mishap)) return;
    const m = cand[Math.floor(Math.random() * cand.length)];
    const bond = m.owned.bond ? bondLevel(m.owned.bond).level : 1;
    if (Math.random() < (bond - 1) * 0.08) return; // 친한 고양이는 집사 말을 잘 듣는다
    if (m.trait?.id === 'sweetie' && Math.random() < 0.5) return;
    const kinds: MishapKind[] = ['butterfly', 'sleep', 'snack'];
    const fav = m.trait?.mishap;
    const kind = fav && Math.random() < 0.6 ? fav : kinds[Math.floor(Math.random() * kinds.length)];
    m.mishap = { kind, t: 0, dur: MISHAP[kind].dur * (1 - (bond - 1) * 0.07) * (m.trait?.id === 'sleepy' && kind === 'sleep' ? 1.3 : 1) };
    this.emote(m, 'emo-question');
    this.say(m, MISHAP[kind].line);
    this.sfx('discover');
    if (!this.mishapSeen) { this.mishapSeen = true; this.banner = { text: `${MISHAP[kind].icon} 딴짓하는 고양이를 톡 눌러 깨워요!`, t: 2.4 }; }
  }

  /** 딴짓하는 고양이를 눌렀으면 정신 차리게 하고 true (바로 한 방 + 필살기 3초 단축) */
  tapCat(x: number, y: number): boolean {
    for (const m of this.squad) {
      if (!m.webT || Math.abs(x - m.x) > 46 || y < m.y - 110 || y > m.y + 30) continue;
      m.webT = 0; m.timer = 1e9;
      this.say(m, '고마워냥!'); this.emote(m, 'emo-heart');
      this.fx.push({ kind: 'poof', x: m.x, y: m.y - 40, r: 34, t: 0, life: 0.35, color: '#ffffff' });
      this.sfx('card');
      return true;
    }
    for (const m of this.squad) {
      if (!m.mishap) continue;
      if (Math.abs(x - m.x) > 46 || y < m.y - 110 || y > m.y + 30) continue;
      const fast = m.mishap.t <= AWAKEN_WINDOW;
      this.say(m, fast ? `${m.trait?.name ?? ''} 각성이다냥!` : MISHAP[m.mishap.kind].back);
      m.mishap = null;
      m.timer = 1e9;
      if (fast && m.trait) {
        m.awakeT = m.trait.id === 'sleepy' ? 6 : 5;
        this.emote(m, 'emo-sparkle');
        this.awakens++;
        if (m.trait.id === 'sweetie') { this.repair(this.maxHp * 0.08); for (const x of this.squad) if (x.level > 0) x.hp = Math.min(x.maxHp, x.hp + x.maxHp * 0.3); }
        this.fx.push({ kind: 'ring', x: m.x, y: m.y - 40, r: 70, t: 0, life: 0.5, color: '#ffd84d' });
        if (!this.awakenSeen) { this.awakenSeen = true; this.nextBanner = { text: `✨ 빨리 깨우면 성격 각성! (${m.trait.name}: ${m.trait.awaken})`, t: 3 }; }
      } else this.emote(m, 'emo-heart');
      m.ultCd = Math.max(0, m.ultCd - 3);
      m.wakeFx = 0.8;
      this.sfx('levelup');
      this.mishapSaves++;
      return true;
    }
    return false;
  }
  mishapSaves = 0;
  awakens = 0;
  awakenSeen = false;

  /** 지원·수비형 고양이도 직접 싸우게 하는 보조 공격 (기본 스킬과 따로 돈다) */
  private static SIDE: Partial<Record<string, { every: number; dmg: number; style: 'bash' | WeaponFx; pierce?: number }>> = {
    godeungeo: { every: 2.2, dmg: 1.7, style: 'bash' },
    samsaek: { every: 1.5, dmg: 1.0, style: 'hairball' },
    persian: { every: 1.3, dmg: 0.8, style: 'notes', pierce: 3 },
    ragdoll: { every: 1.7, dmg: 1.1, style: 'cushion', pierce: 1 },
    selkirk: { every: 1.6, dmg: 1.0, style: 'notes', pierce: 2 },
    singapura: { every: 1.4, dmg: 0.9, style: 'hairball' },
  };

  /** 대장 전용 공격 '대장의 발도장': 적이 가장 몰린 곳에 거대한 금빛 발바닥을 찍는다 */
  static readonly STAMP_EVERY = 3.4;
  private leaderStamp(m: Member, dt: number): void {
    const [dmgK, freqK] = LEADER_STAMP[m.def.id] ?? [1, 1];
    m.stampT = (m.stampT ?? 0) + dt * this.speedMul * freqK;
    if (m.stampT < Game.STAMP_EVERY) return;
    const list = this.alive().filter((e) => e.y > this.top + 20);
    const near = this.aimed(list);
    const c = this.densest(near ?? list, 70);
    if (!c) return;
    m.stampT = 0;
    const grow = (1 + 0.12 * (m.level - 1)) * (m.evolved ? 1.6 : 1);
    const r = 62 + Math.min(40, m.level * 3);
    const dmg = m.power * 1.0 * dmgK * grow * this.dmgMul;
    for (const e of list) {
      if (Math.hypot(e.x - c.x, e.y - c.y) <= r + e.def.size * 0.5) { this.stampDealt += Math.min(dmg, e.hp); this.damageEnemy(e, dmg, { src: m.slot, knock: 16, stun: 0.25, quiet: true, color: '#ffd84d' }); }
    }
    this.fx.push({ kind: 'stamp', x: c.x, y: c.y, r, t: 0, life: 0.55, color: '#ffd84d' });
    this.sfx('thud');
    this.shake = Math.max(this.shake, 0.12);
  }

  private sideAttack(m: Member, dt: number): void {
    const sd = Game.SIDE[m.def.id];
    if (!sd) return;
    m.sideT = (m.sideT ?? 0) + dt * this.speedMul;
    if (m.sideT < sd.every) return;
    const grow = (1 + 0.12 * (m.level - 1)) * (m.evolved ? 1.6 : 1);
    const dmg = m.power * sd.dmg * grow * this.dmgMul * (Game.DMG_TUNE[m.def.id] ?? 1);
    const list = this.alive();
    if (sd.style === 'bash') {
      // 스크래처 방패로 앞에 붙은 적들을 밀쳐낸다
      const near = list.filter((e) => e.y > CONFIG.barricadeY - 160 && Math.abs(e.x - m.x) < 110);
      if (!near.length) return;
      for (const e of near) this.damageEnemy(e, dmg, { src: m.slot, knock: 38, quiet: true });
      this.fx.push({ kind: 'icon', img: 'fx-post', x: m.x, y: CONFIG.barricadeY - 80, r: 46, t: 0, life: 0.4, color: '#c9c9d6' });
      this.sfx('thud');
    } else {
      const t = this.frontmost(list.filter((e) => e.y > this.top));
      if (!t) return;
      const ox = m.x;
      const oy = m.y - 46;
      const a = Math.atan2(t.y - oy, t.x - ox);
      const sp = 560;
      this.shots.push({ kind: 'bolt', x: ox, y: oy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, dmg, radius: 10, pierce: sd.pierce ?? 0, color: m.weapon.color, crit: false, hit: new Set(), tick: 0, done: false, spin: 0, style: sd.style, src: m.slot });
      this.sfx('throw');
    }
    m.sideT = 0;
    m.swing = Math.max(m.swing, 0.6);
  }

  private static FIRE_SFX: Partial<Record<WeaponFx, string>> = {
    paw: 'pop', yarn: 'yarn', claws: 'scratch', scratch: 'scratch', wheel: 'wheel', bell: 'bell', feather: 'yarn', butt: 'thud', laser: 'laser', groom: 'heal',
    churu: 'throw', zap: 'zap', pounce: 'pounce', mousetoy: 'throw', water: 'splash', hairball: 'throw',
    shadow: 'zap', file: 'scratch', swatter: 'pounce', howl: 'thud', whirl: 'splash', coin: 'bell', sheep: 'heal', jack: 'pop',
    dryer: 'splash', sand: 'throw', blanket: 'heal', chomp: 'pounce', kibble: 'throw', pawstamp: 'thud', bubble: 'pop', tail: 'scratch',
    whistle: 'bell', cup: 'throw', bowl: 'bell', mane: 'scratch',
  };

  private fire(m: Member, p: WeaponParams): boolean {
    const ok = m.weapon.kind === 'mimic' ? this.fireMimic(m, p) : this.fireInner(m, p);
    if (ok) {
      const n = Game.FIRE_SFX[m.weapon.fx]; if (n) this.sfx(n);
      if (Game.MIMIC_OK.has(m.weapon.kind)) this.lastFire = m.slot;
    }
    return ok;
  }

  /** 먹물(봄베이)이 따라 쓸 수 있는 공격 (지원·흉내 스킬은 제외) · 마지막으로 공격한 고양이 칸 */
  private static MIMIC_OK = new Set(['bolt', 'dash', 'roll', 'snipe', 'frost', 'quake', 'slam', 'beam', 'lob', 'chain', 'pounce', 'boomerang', 'spray', 'mine',
    'shred', 'antiair', 'fear', 'vortex', 'fortune', 'random', 'wind', 'weaken', 'burn', 'bite', 'split', 'mark', 'pop', 'sweep', 'summon', 'drop', 'stack']);
  private lastFire = -1;
  static readonly STACK_STEP = 0.03;

  /** 그림자 분신: 직전에 공격한 동료 스킬을 (그 고양이 강화 그대로) 내 힘으로 따라 쓴다 */
  private fireMimic(m: Member, p: WeaponParams): boolean {
    const o = this.lastFire >= 0 ? this.squad[this.lastFire] : null;
    if (!o || o.level <= 0 || o === m) {
      // 따라 할 동료가 없으면 그림자 할퀴기
      const t = this.frontmost(this.alive());
      if (!t) return false;
      const dmg = m.power * 2.2 * p.dmg * this.dmgMul * (m.ultT > 0 ? ULT_DMG : 1) * (Game.DMG_TUNE[m.def.id] ?? 1);
      this.fx.push({ kind: 'snipe', x: m.x, y: m.y - 46, x2: t.x, y2: t.y, r: 3, t: 0, life: 0.3, color: '#a77bff' });
      this.fx.push({ kind: 'icon', img: 'fx-shadow', x: t.x, y: t.y - 10, r: 26, t: 0, life: 0.35, color: '#a77bff' });
      this.damageEnemy(t, dmg, { src: m.slot, color: '#d6c8ff' });
      return true;
    }
    const op = this.params(o);
    // 내 힘 × 그 스킬 계수 × 따라 쓰는 위력. 피해는 내 몫으로 센다
    // 그 스킬은 원래 주인의 간격에 맞춘 위력이라, 내 간격만큼 한 번에 몰아서 쓴다 (0.5~4배)
    const pace = Math.max(0.5, Math.min(4, (p.interval ?? 2.4) / Math.max(0.1, op.interval ?? 1)));
    const ghost: Member = { ...m, def: o.def, weapon: o.weapon, power: m.power * p.dmg * pace * ((Game.DMG_TUNE[m.def.id] ?? 1) / (Game.DMG_TUNE[o.def.id] ?? 1)), stacks: o.stacks };
    const ok = this.fireInner(ghost, op);
    if (ok) this.fx.push({ kind: 'icon', img: 'fx-shadow', x: m.x + 34, y: m.y - 70, r: 38, t: 0, life: 0.55, color: '#a77bff' });
    return ok;
  }

  /** 고양이가 적을 쓰러뜨림: 갈기(성장) · 금화(코인) */
  private onCatKill(m: Member | undefined, e: Enemy): void {
    if (!m) return;
    if (m.weapon.kind === 'stack') {
      const cap = this.params(m).stack ?? 30;
      if ((m.stacks ?? 0) < cap) {
        m.stacks = (m.stacks ?? 0) + 1;
        if (m.stacks % 5 === 0) this.addFloat(m.x, m.y - 90, `🦁 갈기 ×${m.stacks}`, '#ffcf5a', 15);
      }
    } else if (m.weapon.kind === 'fortune') {
      const c = Math.round((this.params(m).coin ?? 1) * (e.def.boss ? 10 : 1));
      this.bonusCoins += c;
      if (Math.random() < 0.35 || e.def.boss) { this.fx.push({ kind: 'coins', x: e.x, y: e.y, r: 22, t: 0, life: 0.6, color: '#ffd84d' }); this.addFloat(e.x, e.y - 20, `+${c}`, '#ffd84d', 14); }
    }
  }

  /** 뽁뽁이 폭발 (붙은 적이 쓰러지거나 시간이 다 되면) */
  private popBurst(e: Enemy): void {
    const pb = e.pop;
    if (!pb) return;
    e.pop = null;
    this.fx.push({ kind: 'icon', img: 'fx-bubble', x: e.x, y: e.y, r: pb.r * 0.85, t: 0, life: 0.4, color: '#cfe8ff' });
    this.fx.push({ kind: 'ring', x: e.x, y: e.y, r: pb.r, t: 0, life: 0.4, color: '#cfe8ff' });
    this.sfx('pop');
    for (const o of this.enemies) if (o !== e && !o.dead && Math.hypot(o.x - e.x, o.y - e.y) <= pb.r + o.def.size * 0.5) this.damageEnemy(o, pb.dmg, { src: pb.src, quiet: true, color: '#cfe8ff' });
    if (!e.dead) this.damageEnemy(e, pb.dmg, { src: pb.src, quiet: true, color: '#cfe8ff' });
  }

  /** 약화된 적의 공격력 */
  private eAtk(e: Enemy): number {
    return e.atk * (e.weakT && e.weakT > 0 ? 1 - (e.weakAmt ?? 0) : 1);
  }


  /**
   * 고양이별 피해 보정 (등급마다 비슷한 세기가 되도록 시뮬레이션으로 맞춘 값)
   * 목표: N 650 · R 950 · SR 1350 · SSR 2100 (St.18, Lv.15 기준 초당 피해). 지원형은 낮게 대신 효과가 있다.
   */
  static readonly ROLL_HITS = 3;

  /** 고양이별 피해 보정: 등급과 상관없이 공격형은 비슷한 화력이 나오게 맞춘 값 (지원형은 효과로 승부) */
  static readonly DMG_TUNE: Record<string, number> = {
    huindungi: 1.48, chaos: 0.89, godeungeo: 1.12, cheesetabby: 0.8,
    tuxedo: 2.03, cow: 0.88, americanshort: 1.7, abyssinian: 8.2, samsaek: 17.25,
    russianblue: 1.25, scottish: 1.57, munchkin: 2.89, norwegian: 1.89, persian: 4.02, ragdoll: 11.19,
    mainecoon: 0.316, siamese: 0.7, bengal: 0.5, sphynx: 1.55,
    havana: 0.8, mau: 1.9, turkishvan: 0.45, devon: 0.5, britgold: 1.1, pixiebob: 1.3, mustache: 2.6, manx: 0.32,
    himalayan: 0.2, toyger: 1.95, snowshoe: 1.0, lioncut: 2.5,
    lykoi: 0.7, bobtail: 2.0, selkirk: 3.0, curl: 1.5, whitemackerel: 1.2, burmilla: 3.0, singapura: 4.0, bombay: 1.8,
  };

  private fireInner(m: Member, p: WeaponParams): boolean {
    const all = this.alive();
    // 대장은 조준점 근처 적을 우선 노리고, 조준 중엔 더 세게 친다
    const aimedList = m.slot === 0 ? this.aimed(all) : null;
    const list = aimedList ?? all;
    const dmg = m.power * p.dmg * this.dmgMul * (m.ultT > 0 ? ULT_DMG : 1) * (aimedList ? Game.AIM_BONUS : 1) * (Game.DMG_TUNE[m.def.id] ?? 1)
      * (m.weapon.kind === 'stack' ? 1 + Game.STACK_STEP * (m.stacks ?? 0) : 1);
    const ox = m.x;
    const oy = m.y - 46;
    const color = m.weapon.color;
    switch (m.weapon.kind) {
      case 'bolt': {
        const t = this.frontmost(list.filter((e) => e.y > this.top));
        if (!t) return false;
        const n = p.count ?? 1;
        const base = Math.atan2(t.y - oy, t.x - ox);
        for (let i = 0; i < n; i++) {
          const a = base + (i - (n - 1) / 2) * 0.12;
          const sp = p.speed ?? 700;
          this.shots.push({ kind: 'bolt', x: ox, y: oy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, dmg, radius: p.radius ?? 7, pierce: p.pierce ?? 0, color, crit: false, hit: new Set(), tick: 0, done: false, spin: 0, style: m.weapon.fx, src: m.slot });
        }
        return true;
      }
      case 'roll': {
        if (!list.length) return false;
        // 적이 가장 많은 줄부터 차례로 (2개면 서로 다른 줄)
        const n = p.count ?? 1;
        let prev: number | undefined;
        for (let i = 0; i < n; i++) {
          const x = this.bestColumn(list, (p.radius ?? 40) * 1.6, prev) ?? (prev !== undefined ? W - prev : W / 2);
          prev = x;
          this.shots.push({ kind: 'roll', x, y: CONFIG.barricadeY - 20, vx: 0, vy: -(p.speed ?? 90), dmg, radius: p.radius ?? 40, r0: p.radius ?? 40, travel: 0, pierce: 999, color, crit: false, hit: new Set(), tick: 0, done: false, spin: 0, style: m.weapon.fx, src: m.slot });
        }
        return true;
      }
      case 'snipe': {
        let t: Enemy | null = null;
        for (const e of list) if (!t || e.hp > t.hp) t = e;
        if (!t) return false;
        const crit = Math.random() < (p.crit ?? 0);
        this.fx.push({ kind: 'snipe', x: ox, y: oy, x2: t.x, y2: t.y, r: 3, t: 0, life: 0.35, color: crit ? '#ffd84d' : '#ffffff', style: m.weapon.fx });
        this.damageEnemy(t, crit ? dmg * (p.critMul ?? 2) : dmg, { crit, src: m.slot });
        return true;
      }
      case 'dash': {
        const n = p.count ?? 1;
        let prev: number | undefined;
        let any = false;
        for (let i = 0; i < n; i++) {
          const x = this.bestColumn(list, p.width ?? 46, prev);
          if (x === null) break;
          prev = x;
          any = true;
          this.fx.push({ kind: 'dash', x, y: CONFIG.barricadeY, y2: CONFIG.fieldTop, r: p.width ?? 46, t: 0, life: 0.45, color });
          for (const e of list) {
            if (Math.abs(e.x - x) <= (p.width ?? 46) / 2 + e.def.size * 0.5) this.damageEnemy(e, dmg, { knock: p.knock, quiet: true, src: m.slot });
          }
        }
        return any;
      }
      case 'frost': {
        const c = this.densest(list, p.radius ?? 70);
        if (!c) return false;
        this.fields.push({ x: c.x, y: c.y, r: p.radius ?? 70, t: 0, life: p.range ?? 3, slow: p.slow ?? 0.4, dmg, tick: 0, sx: m.x + 14, sy: m.y - 70, src: m.slot });
        return true;
      }
      case 'quake': {
        const range = p.range ?? 120;
        const hits = list.filter((e) => e.y >= CONFIG.barricadeY - range && !e.def.flying);
        this.fx.push({ kind: 'quake', x: W / 2, y: CONFIG.barricadeY, r: range, t: 0, life: 0.5, color });
        for (const qx of [W * 0.2, W * 0.5, W * 0.8]) this.fx.push({ kind: 'icon', img: 'fx-quake', x: qx, y: CONFIG.barricadeY - range * 0.35, r: Math.min(90, range * 0.6), t: 0, life: 0.5, color });
        this.shake = Math.max(this.shake, 0.2);
        for (const e of hits) this.damageEnemy(e, dmg, { stun: p.stun, quiet: true, src: m.slot });
        return true;
      }
      case 'slam': {
        const n = p.count ?? 1;
        let any = false;
        let remaining = list;
        for (let i = 0; i < n; i++) {
          const c = this.densest(remaining, p.radius ?? 80);
          if (!c) break;
          any = true;
          this.slams.push({ x: c.x, y: c.y, r: p.radius ?? 80, delay: 0.5, dmg, knock: p.knock ?? 0, src: m.slot });
          remaining = remaining.filter((e) => Math.hypot(e.x - c.x, e.y - c.y) > (p.radius ?? 80) * 1.5);
          if (!remaining.length) remaining = list;
        }
        return any;
      }
      case 'beam': {
        const n = p.count ?? 1;
        let prev: number | undefined;
        let any = false;
        for (let i = 0; i < n; i++) {
          const x = this.bestColumn(list, p.width ?? 30, prev);
          if (x === null) break;
          prev = x;
          any = true;
          this.fx.push({ kind: 'beam', x, y: CONFIG.barricadeY - 10, y2: 0, r: p.width ?? 30, t: 0, life: 0.4, color });
          let ly = -1;
          for (const e of list) if (Math.abs(e.x - x) <= (p.width ?? 30) / 2 + e.def.size * 0.6) { ly = Math.max(ly, e.y); this.damageEnemy(e, dmg, { color: '#e6d6ff', src: m.slot }); }
          if (ly > 0) this.fx.push({ kind: 'icon', img: 'fx-laser', x: x - 14, y: ly - 12, r: 30, t: 0, life: 0.35, color });
        }
        return any;
      }
      case 'heal': {
        if (this.hp >= this.maxHp) return false;
        this.repair(this.maxHp * (p.repair ?? 0.02));
        return true;
      }
      case 'lob': {
        const n = p.count ?? 1;
        let rest = list;
        let any = false;
        for (let i = 0; i < n; i++) {
          const c = this.densest(rest, p.radius ?? 60);
          if (!c) break;
          any = true;
          this.shots.push({ kind: 'lob', x: ox, y: oy, sx: ox, sy: oy, tx: c.x, ty: c.y, age: 0, dur: 0.75, vx: 0, vy: 0, dmg, radius: p.radius ?? 60, pierce: 0, color, crit: false, hit: new Set(), tick: 0, done: false, spin: 0, style: m.weapon.fx, src: m.slot });
          rest = rest.filter((e) => Math.hypot(e.x - c.x, e.y - c.y) > (p.radius ?? 60) * 1.4);
          if (!rest.length) rest = list;
        }
        return any;
      }
      case 'chain': {
        let cur = this.frontmost(list);
        if (!cur) return false;
        const pts = [{ x: ox, y: oy }];
        const hit = new Set<number>();
        let d = dmg;
        for (let j = 0; j <= (p.jumps ?? 3) && cur; j++) {
          hit.add(cur.uid);
          pts.push({ x: cur.x, y: cur.y });
          this.damageEnemy(cur, d, { stun: p.stun, src: m.slot, color: '#bfe8ff' });
          d *= 0.88;
          let next: Enemy | null = null;
          let bd = 130;
          for (const e of list) {
            if (e.dead || hit.has(e.uid)) continue;
            const dd = Math.hypot(e.x - cur.x, e.y - cur.y);
            if (dd < bd) { bd = dd; next = e; }
          }
          cur = next;
        }
        this.fx.push({ kind: 'zap', x: ox, y: oy, r: 0, t: 0, life: 0.3, color, pts });
        return true;
      }
      case 'pounce': {
        // 체력 비율이 낮은 적이 많은 곳으로 덮친다
        const c = this.densest(list.filter((e) => e.y > this.top + 40), p.radius ?? 55);
        if (!c) return false;
        this.fx.push({ kind: 'pounce', x: ox, y: oy, x2: c.x, y2: c.y, r: p.radius ?? 55, t: 0, life: 0.35, color });
        this.slams.push({ x: c.x, y: c.y, r: p.radius ?? 55, delay: 0.3, dmg, knock: 0, src: m.slot, execute: p.execute ?? 0, pounce: true });
        return true;
      }
      case 'boomerang': {
        const t = this.frontmost(list);
        if (!t) return false;
        const n = p.count ?? 1;
        const base = Math.atan2(t.y - oy, t.x - ox);
        for (let i = 0; i < n; i++) {
          const a = base + (i - (n - 1) / 2) * 0.35;
          const sp = p.speed ?? 520;
          this.shots.push({ kind: 'boomer', x: ox, y: oy, sx: ox, sy: oy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, range: p.range ?? 380, back: false, dmg, radius: p.radius ?? 14, pierce: 999, color, crit: false, hit: new Set(), tick: 0, done: false, spin: 0, style: m.weapon.fx, src: m.slot });
        }
        return true;
      }
      case 'barrier': {
        const cap = this.maxHp * 0.3;
        if (this.shield >= cap) return false;
        this.shield = Math.min(cap, this.shield + this.maxHp * (p.shield ?? 0.06));
        this.fx.push({ kind: 'shield', x: W / 2, y: CONFIG.barricadeY, r: W / 2, t: 0, life: 0.7, color });
        this.fx.push({ kind: 'icon', img: 'fx-dome', x: m.x, y: CONFIG.barricadeY - 40, r: 80, t: 0, life: 0.6, color });
        this.sfx('shield');
        return true;
      }
      case 'spray': {
        const range = p.range ?? 260;
        const sx = m.x;
        const sy = CONFIG.barricadeY - 10;
        const cone = p.cone ?? 0.45;
        // 사거리 안의 적만 보고, 가장 많이 맞힐 수 있는 방향으로 뿌린다
        const near = list.filter((e) => e.y < sy && Math.hypot(e.x - sx, e.y - sy) <= range);
        if (!near.length) return false;
        let ang = -Math.PI / 2;
        let bestN = -1;
        for (const t of near) {
          const a = Math.atan2(t.y - sy, t.x - sx);
          let n = 0;
          for (const e of near) { const da = Math.atan2(e.y - sy, e.x - sx) - a; if (Math.abs(Math.atan2(Math.sin(da), Math.cos(da))) <= cone) n++; }
          if (n > bestN) { bestN = n; ang = a; }
        }
        for (const e of near) {
          const da = Math.atan2(e.y - sy, e.x - sx) - ang;
          const dd = Math.hypot(e.x - sx, e.y - sy);
          if (dd <= range && Math.abs(Math.atan2(Math.sin(da), Math.cos(da))) <= cone) this.damageEnemy(e, dmg, { knock: p.knock, quiet: true, src: m.slot, color: '#bfe8ff' });
        }
        this.fx.push({ kind: 'spray', x: sx, y: sy, r: range, t: 0, life: 0.45, color, ang, x2: cone });
        return true;
      }
      case 'mine': {
        if (this.mines.filter((x) => x.src === m.slot).length >= (p.count ?? 3)) return false;
        // 적이 지나갈 길목(바리케이드 앞 중간쯤)에 깐다
        const col = this.bestColumn(list, 70) ?? 60 + Math.random() * (W - 120);
        const y = CONFIG.barricadeY - 120 - Math.random() * 220;
        this.mines.push({ x: Math.max(30, Math.min(W - 30, col + (Math.random() - 0.5) * 60)), y, r: p.radius ?? 55, dmg, src: m.slot, t: 0, seed: Math.random() * 10 });
        return true;
      }
      case 'shred': {
        // 단단한 적(방어력·보호막·보스)부터, 없으면 가장 앞의 적
        const hard = list.filter((e) => e.def.armor || e.shield || e.def.boss);
        const t = hard.length ? hard.reduce((a, b) => (b.y > a.y ? b : a)) : this.frontmost(list.filter((e) => e.y > this.top));
        if (!t) return false;
        this.fx.push({ kind: 'icon', img: 'fx-file', x: t.x, y: t.y - t.def.size * 0.3, r: 32 + (p.radius ?? 40) * 0.3, t: 0, life: 0.35, color });
        for (const e of list) {
          if (Math.hypot(e.x - t.x, e.y - t.y) > (p.radius ?? 40) + e.def.size * 0.5) continue;
          const hardOne = !!(e.def.armor || e.shield || e.def.boss);
          e.shredT = Math.max(e.shredT ?? 0, p.dur ?? 5);
          this.damageEnemy(e, dmg * (hardOne ? 1.5 : 1) * (e === t ? 1 : 0.6), { src: m.slot, color: '#ffb0c8', quiet: e !== t });
        }
        return true;
      }
      case 'antiair': {
        const n = p.count ?? 1;
        const fly = list.filter((e) => e.def.flying).sort((a, b) => b.y - a.y);
        const ground = list.filter((e) => !e.def.flying && e.y > this.top).sort((a, b) => b.y - a.y);
        const tg = [...fly, ...ground].slice(0, n);
        if (!tg.length) return false;
        for (const t of tg) {
          this.fx.push({ kind: 'pounce', x: ox, y: oy, x2: t.x, y2: t.y, r: 26, t: 0, life: 0.3, color });
          this.fx.push({ kind: 'icon', img: 'fx-swat', x: t.x, y: t.y - 10, r: 32, t: 0, life: 0.3, color });
          this.damageEnemy(t, dmg * (t.def.flying ? 3 : 1), { src: m.slot, color: '#ffd0d0' });
        }
        return true;
      }
      case 'fear': {
        const range = p.range ?? 150;
        const hits = list.filter((e) => e.y >= CONFIG.barricadeY - range);
        if (!hits.length) return false;
        this.fx.push({ kind: 'icon', img: 'fx-moon', x: m.x, y: m.y - 120, r: 44, t: 0, life: 0.7, color });
        this.fx.push({ kind: 'quake', x: W / 2, y: CONFIG.barricadeY, r: range, t: 0, life: 0.5, color: '#ffe08a' });
        for (const e of hits) {
          this.damageEnemy(e, dmg, { src: m.slot, quiet: true, color: '#ffe08a' });
          if (!e.dead) e.fearT = Math.max(e.fearT ?? 0, (p.dur ?? 1.5) * (e.def.boss ? 0.3 : 1));
        }
        return true;
      }
      case 'vortex': {
        const c = this.densest(list, p.radius ?? 90);
        if (!c) return false;
        this.fields.push({ kind: 'pull', x: c.x, y: c.y, r: p.radius ?? 90, t: 0, life: p.dur ?? 1.6, slow: 0, dmg, tick: 0, sx: m.x, sy: m.y - 70, src: m.slot });
        return true;
      }
      case 'fortune': {
        const t = this.frontmost(list.filter((e) => e.y > this.top));
        if (!t) return false;
        const n = p.count ?? 1;
        const base = Math.atan2(t.y - oy, t.x - ox);
        for (let i = 0; i < n; i++) {
          const a = base + (i - (n - 1) / 2) * 0.14;
          const sp = p.speed ?? 640;
          const crit = Math.random() < (p.crit ?? 0);
          this.shots.push({ kind: 'bolt', x: ox, y: oy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, dmg: crit ? dmg * 3 : dmg, radius: 9, pierce: 0, color, crit, hit: new Set(), tick: 0, done: false, spin: 0, style: m.weapon.fx, src: m.slot });
        }
        return true;
      }
      case 'sleep': {
        if (!list.length) return false;
        const dur = p.stun ?? 2;
        for (const e of list) {
          e.sleepT = Math.max(e.sleepT ?? 0, dur * (e.def.boss ? 0.35 : 1));
          e.sleepMark = p.mark ?? 0.5;
          e.attacking = false;
        }
        this.fx.push({ kind: 'lullaby', x: W / 2, y: (CONFIG.fieldTop + CONFIG.barricadeY) / 2, r: W / 2, t: 0, life: 1.4, color });
        return true;
      }
      case 'random': {
        const c = this.densest(list, p.radius ?? 60);
        if (!c) return false;
        const r = p.radius ?? 60;
        const roll = Math.floor(Math.random() * 4);
        this.fx.push({ kind: 'icon', img: 'fx-jack', x: c.x, y: c.y - 30, r: 38, t: 0, life: 0.5, color });
        const near = list.filter((e) => Math.hypot(e.x - c.x, e.y - c.y) <= r + e.def.size * 0.5);
        if (roll === 0) {
          // 폭발
          this.fx.push({ kind: 'boom', x: c.x, y: c.y, r: r * 0.9, t: 0, life: 0.45, color: '#ffb347' });
          this.sfx('boom');
          for (const e of near) this.damageEnemy(e, dmg * 1.5, { src: m.slot, knock: 15 });
        } else if (roll === 1) {
          // 얼음: 피해 + 강한 감속
          this.fx.push({ kind: 'ring', x: c.x, y: c.y, r, t: 0, life: 0.5, color: '#9fe3ff' });
          for (const e of near) this.damageEnemy(e, dmg, { src: m.slot, slow: 0.6, slowDur: 3, color: '#bfe8ff' });
        } else if (roll === 2) {
          // 돌풍: 크게 밀어냄
          this.fx.push({ kind: 'gust', x: c.x, y: CONFIG.barricadeY, y2: CONFIG.fieldTop, r: r * 1.4, t: 0, life: 0.45, color: '#dff4ff' });
          for (const e of near) this.damageEnemy(e, dmg * 0.8, { src: m.slot, knock: 80, color: '#dff4ff' });
        } else {
          // 금화: 피해 + 코인
          this.fx.push({ kind: 'coins', x: c.x, y: c.y, r: r * 0.7, t: 0, life: 0.6, color: '#ffd84d' });
          this.bonusCoins += 1 + Math.floor(this.stage.no / 6);
          for (const e of near) this.damageEnemy(e, dmg * 1.1, { src: m.slot, color: '#ffd84d' });
        }
        return true;
      }
      case 'wind': {
        const n = p.count ?? 1;
        const w = p.width ?? 90;
        let prev: number | undefined;
        let any = false;
        for (let i = 0; i < n; i++) {
          const x = this.bestColumn(list, w, prev);
          if (x === null) break;
          prev = x;
          any = true;
          this.fx.push({ kind: 'gust', x, y: CONFIG.barricadeY, y2: CONFIG.fieldTop, r: w, t: 0, life: 0.5, color: '#dff4ff' });
          for (const e of list) if (Math.abs(e.x - x) <= w / 2 + e.def.size * 0.5) this.damageEnemy(e, dmg, { knock: p.knock, quiet: true, src: m.slot, color: '#dff4ff' });
        }
        return any;
      }
      case 'weaken': {
        const c = this.densest(list, p.radius ?? 75);
        if (!c) return false;
        const r = p.radius ?? 75;
        this.fx.push({ kind: 'dirt', x: c.x, y: c.y, r: r * 0.8, t: 0, life: 0.55, color: '#d8b878' });
        this.fx.push({ kind: 'icon', img: 'fx-sand', x: c.x, y: c.y, r: r * 0.85, t: 0, life: 0.5, color: '#d8b878' });
        for (const e of list) {
          if (Math.hypot(e.x - c.x, e.y - c.y) > r + e.def.size * 0.5) continue;
          this.damageEnemy(e, dmg, { src: m.slot, quiet: true, color: '#e8d0a0' });
          e.weakAmt = Math.max(e.weakT && e.weakT > 0 ? e.weakAmt ?? 0 : 0, Math.min(0.7, p.weak ?? 0.3));
          e.weakT = Math.max(e.weakT ?? 0, p.dur ?? 4);
        }
        return true;
      }
      case 'burn': {
        if (!list.some((e) => e.y > CONFIG.barricadeY - 420)) return false;
        if (this.fields.some((f) => f.kind === 'burn' && f.src === m.slot && f.life - f.t > 0.8)) return false;
        const half = (p.width ?? 70) / 2;
        this.fields.push({ kind: 'burn', x: W / 2, y: CONFIG.barricadeY - 40 - half, r: half, t: 0, life: p.dur ?? 4, slow: 0, dmg, tick: 0, sx: m.x, sy: m.y, src: m.slot });
        return true;
      }
      case 'bite': {
        let t: Enemy | null = null;
        for (const e of list) if (e.y > this.top && (!t || e.maxHp > t.maxHp || (e.maxHp === t.maxHp && e.y > t.y))) t = e;
        if (!t) return false;
        const extra = Math.min(t.maxHp * (p.pct ?? 0.04), dmg * 8);
        this.fx.push({ kind: 'pounce', x: ox, y: oy, x2: t.x, y2: t.y, r: 30, t: 0, life: 0.3, color });
        this.fx.push({ kind: 'icon', img: 'fx-chomp', x: t.x, y: t.y - t.def.size * 0.3, r: 26 + t.def.size * 0.45, t: 0, life: 0.35, color });
        this.damageEnemy(t, dmg + extra, { src: m.slot, color: '#ffcfb0' });
        return true;
      }
      case 'split': {
        const t = this.frontmost(list.filter((e) => e.y > this.top));
        if (!t) return false;
        const a = Math.atan2(t.y - oy, t.x - ox);
        const sp = p.speed ?? 600;
        this.shots.push({ kind: 'bolt', x: ox, y: oy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, dmg, radius: 11, pierce: 0, color, crit: false, hit: new Set(), tick: 0, done: false, spin: 0, style: m.weapon.fx, src: m.slot, split: Math.round(p.split ?? 3) });
        return true;
      }
      case 'mark': {
        const n = p.count ?? 1;
        // 아직 표식이 없는 적 중 체력이 가장 많은 적부터
        const tg = list.filter((e) => e.y > this.top).sort((a, b) => Number((a.markT ?? 0) > 0) - Number((b.markT ?? 0) > 0) || b.hp - a.hp).slice(0, n);
        if (!tg.length) return false;
        for (const t of tg) {
          t.markT = p.dur ?? 6;
          t.markAmt = p.mark ?? 0.35;
          this.fx.push({ kind: 'icon', img: 'fx-stamp', x: t.x, y: t.y - t.def.size * 0.5, r: 26 + t.def.size * 0.3, t: 0, life: 0.45, color });
          this.damageEnemy(t, dmg, { src: m.slot, color: '#ff9ab0' });
        }
        return true;
      }
      case 'pop': {
        const n = p.count ?? 2;
        const free = list.filter((e) => !e.pop && e.y > this.top).sort((a, b) => b.y - a.y);
        if (!free.length) return false;
        for (const t of free.slice(0, n)) {
          t.pop = { dmg: dmg * 1.6, r: p.radius ?? 60, src: m.slot, t: 4 };
          this.fx.push({ kind: 'icon', img: 'fx-bubble', x: t.x, y: t.y, r: 22, t: 0, life: 0.3, color });
          this.damageEnemy(t, dmg * 0.4, { src: m.slot, quiet: true, color: '#cfe8ff' });
        }
        return true;
      }
      case 'sweep': {
        const range = p.range ?? 140;
        const hits = list.filter((e) => e.y >= CONFIG.barricadeY - range && !e.def.flying);
        if (!hits.length) return false;
        this.fx.push({ kind: 'quake', x: W / 2, y: CONFIG.barricadeY, r: range, t: 0, life: 0.45, color: '#ffb36b' });
        this.fx.push({ kind: 'icon', img: 'fx-tail', x: m.x, y: CONFIG.barricadeY - 50, r: 64, t: 0, life: 0.4, color });
        for (const e of hits) {
          const close = 1 - Math.max(0, Math.min(1, (CONFIG.barricadeY - e.y) / range));
          this.damageEnemy(e, dmg * (0.6 + close * 0.9), { src: m.slot, knock: p.knock, quiet: true, color: '#ffd0a0' });
        }
        return true;
      }
      case 'summon': {
        if (!list.length) return false;
        const n = p.count ?? 2;
        for (let i = 0; i < n; i++) {
          this.shots.push({ kind: 'kitten', x: m.x + (i - (n - 1) / 2) * 24, y: CONFIG.barricadeY - 20, vx: 0, vy: -240, dmg, radius: 16, pierce: 999, color, crit: false, hit: new Set(), tick: 0.2 * i, done: false, spin: Math.random() * 6, style: m.weapon.fx, src: m.slot, bites: Math.round(p.range ?? 3), age: 0 });
        }
        return true;
      }
      case 'drop': {
        const n = p.count ?? 3;
        const pool = list.filter((e) => e.y > this.top + 30);
        if (!pool.length) return false;
        for (let i = 0; i < n; i++) {
          const t = pool[Math.floor(Math.random() * pool.length)];
          const tx = Math.max(24, Math.min(W - 24, t.x + (Math.random() - 0.5) * 40));
          const ty = t.y + 10;
          this.shots.push({ kind: 'lob', x: tx, y: ty - 320, sx: tx, sy: ty - 320, tx, ty, age: -i * 0.12, dur: 0.45, vx: 0, vy: 0, dmg, radius: p.radius ?? 45, pierce: 0, color, crit: false, hit: new Set(), tick: 0, done: false, spin: Math.random() * 6, style: m.weapon.fx, src: m.slot });
        }
        return true;
      }
      case 'haste': {
        const others = this.squad.filter((o) => o !== m && o.level > 0 && !o.knockT && this.params(o).interval > 0);
        if (!others.length || !list.length) return false;
        const k = Math.min(0.9, p.buff ?? 0.3);
        for (const o of others) {
          const iv = this.params(o).interval;
          o.timer = Math.min(iv, o.timer + iv * k);
          this.fx.push({ kind: 'icon', img: 'w-singapura', x: o.x, y: o.y - 100, r: 14, t: 0, life: 0.5, color });
        }
        this.fx.push({ kind: 'ring', x: m.x, y: m.y - 40, r: 60, t: 0, life: 0.45, color: '#ffcf5a' });
        this.fx.push({ kind: 'icon', img: 'fx-bowl', x: m.x, y: m.y - 110, r: 34, t: 0, life: 0.5, color: '#ffcf5a' });
        return true;
      }
      case 'stack': {
        const t = this.frontmost(list.filter((e) => e.y > this.top));
        if (!t) return false;
        const a = Math.atan2(t.y - oy, t.x - ox);
        const sp = p.speed ?? 760;
        this.shots.push({ kind: 'bolt', x: ox, y: oy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, dmg, radius: 8 + Math.min(6, (m.stacks ?? 0) / 5), pierce: 0, color, crit: false, hit: new Set(), tick: 0, done: false, spin: 0, style: m.weapon.fx, src: m.slot });
        return true;
      }
      default:
        return false;
    }
  }


  private updateShots(dt: number): void {
    const list = this.enemies;
    for (const s of this.shots) {
      s.spin += dt * 12;
      if (s.kind === 'bolt') { (s.trail ??= []).push({ x: s.x, y: s.y }); if (s.trail.length > 6) s.trail.shift(); }
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      if (s.kind === 'lob') {
        s.age! += dt;
        const k = Math.max(0, Math.min(1, s.age! / s.dur!));
        s.x = s.sx! + (s.tx! - s.sx!) * k;
        s.y = s.sy! + (s.ty! - s.sy!) * k - (s.style === 'cup' ? 0 : Math.sin(k * Math.PI) * 140);
        if (k >= 1) {
          s.done = true;
          if (s.style === 'cup') this.fx.push({ kind: 'icon', img: 'fx-crash', x: s.tx!, y: s.ty! - 10, r: s.radius * 0.95, t: 0, life: 0.45, color: s.color });
          else this.fx.push({ kind: 'boom', x: s.tx!, y: s.ty!, r: s.radius * 0.9, t: 0, life: 0.45, color: '#ffb347' });
          this.sfx('boom');
          for (const e of list) if (!e.dead && Math.hypot(e.x - s.tx!, e.y - s.ty!) <= s.radius + e.def.size * 0.5) this.damageEnemy(e, s.dmg, { src: s.src });
        }
        continue;
      }
      if (s.kind === 'kitten') {
        // 새끼 호랑이: 가장 가까운 적에게 달려가 문다. 정해진 횟수만큼 물면 퐁 사라짐
        s.age = (s.age ?? 0) + dt;
        s.tick -= dt;
        let tg: Enemy | null = null;
        let bd = 1e9;
        for (const e of list) {
          if (e.dead || e.burrowed || e.invis || e.y < this.top - 20) continue;
          const d = Math.hypot(e.x - s.x, e.y - s.y);
          if (d < bd) { bd = d; tg = e; }
        }
        if (tg) {
          const sp = 300;
          const a = Math.atan2(tg.y - s.y, tg.x - s.x);
          s.vx += (Math.cos(a) * sp - s.vx) * Math.min(1, dt * 8);
          s.vy += (Math.sin(a) * sp - s.vy) * Math.min(1, dt * 8);
          if (bd <= s.radius + tg.def.size * 0.6 && s.tick <= 0) {
            s.tick = 0.35;
            this.damageEnemy(tg, s.dmg, { src: s.src, knock: 6 });
            this.fx.push({ kind: 'icon', img: 'fx-claw', x: tg.x, y: tg.y, r: 16, t: 0, life: 0.2, color: s.color });
            s.bites = (s.bites ?? 1) - 1;
          }
        }
        if ((s.bites ?? 0) <= 0 || s.age > 5 || (!tg && s.age > 1)) {
          s.done = true;
          this.fx.push({ kind: 'poof', x: s.x, y: s.y, r: 20, t: 0, life: 0.3, color: '#fff' });
        }
        continue;
      }
      if (s.kind === 'vacuum') {
        s.tick -= dt;
        if (s.tick <= 0) {
          s.tick = 0.2;
          for (const e of list) {
            if (e.dead || Math.abs(e.x - s.x) > s.radius + e.def.size || Math.abs(e.y - s.y) > s.radius + e.def.size) continue;
            this.damageEnemy(e, s.dmg, { quiet: true, knock: 6 });
            if (Math.random() < 0.3) this.particles.push({ x: e.x, y: e.y, vx: (s.x - e.x) * 3, vy: (s.y - e.y) * 3, t: 0, life: 0.3, color: '#d8d0e0', r: 3 });
          }
        }
        if (s.x < -80 || s.x > W + 80) s.done = true;
        continue;
      }
      if (s.kind === 'boomer') {
        s.age = (s.age ?? 0) + dt;
        if (!s.back && (Math.hypot(s.x - s.sx!, s.y - s.sy!) >= s.range! || s.y < this.top)) { s.back = true; s.hit.clear(); }
        if (s.back) {
          // 돌아올 땐 던진 고양이에게 곧장 날아온다 (예전엔 빙빙 돌며 안 사라지는 경우가 있었음)
          const dx = s.sx! - s.x;
          const dy = s.sy! - s.y;
          const d = Math.hypot(dx, dy);
          const sp = Math.hypot(s.vx, s.vy);
          const turn = Math.min(1, dt * 14);
          s.vx += ((dx / Math.max(1, d)) * sp - s.vx) * turn;
          s.vy += ((dy / Math.max(1, d)) * sp - s.vy) * turn;
          if (d < 30 + sp * dt) { s.done = true; continue; }
        }
        // 안전장치: 오래 떠 있으면 사라짐
        if (s.age > 3) { s.done = true; this.fx.push({ kind: 'poof', x: s.x, y: s.y, r: 20, t: 0, life: 0.3, color: '#fff' }); continue; }
        for (const e of list) {
          if (e.dead || s.hit.has(e.uid)) continue;
          if (Math.hypot(e.x - s.x, e.y - s.y) <= s.radius + e.def.size) {
            s.hit.add(e.uid);
            this.damageEnemy(e, s.dmg, { src: s.src });
          }
        }
        continue;
      }
      if (s.kind === 'web' && s.tcat !== undefined) {
        if (s.y >= (s.ty2 ?? CONFIG.squadY)) {
          s.done = true;
          const m = this.squad[s.tcat];
          if (m && m.level > 0 && Math.abs(m.x - s.x) < 60) this.hurtCat(m, s.pct ? m.maxHp * s.pct : s.dmg);
          else this.burst(s.x, s.y, '#ffffff', 2);
        }
        continue;
      }
      if (s.kind === 'web') {
        if (s.y >= CONFIG.barricadeY) {
          s.done = true;
          this.damageBarricade(s.dmg, s.x);
          if (s.eshot === 'meteor') { this.fx.push({ kind: 'boom', x: s.x, y: CONFIG.barricadeY, r: 70, t: 0, life: 0.6, color: '#ffb000' }); this.sfx('boom'); this.shake = 0.3; }
          else if (s.eshot === 'cork') { this.fx.push({ kind: 'boom', x: s.x, y: CONFIG.barricadeY, r: 48, t: 0, life: 0.45, color: '#ffcf8a' }); this.sfx('boom'); this.shake = Math.max(this.shake, 0.2); }
          else this.burst(s.x, CONFIG.barricadeY, '#ffffff', 3);
        }
        continue;
      }
      if (s.y < this.top - 60 || s.x < -40 || s.x > W + 40) { s.done = true; continue; }
      if (s.kind === 'roll') {
        // 차징: 굴러갈수록 빨라지고 커지고 세진다 (최대 피해 3배)
        s.travel = (s.travel ?? 0) + Math.abs(s.vy) * dt;
        const charge = Math.min(1, s.travel / 520);
        s.vy *= 1 + dt * 0.9;
        if (s.vy < -520) s.vy = -520;
        s.radius = (s.r0 ?? s.radius) * (1 + 0.4 * charge);
        s.tick -= dt;
        if (s.tick <= 0) {
          s.tick = 0.2;
          const mul = 1 + 2 * charge;
          const hn = (s.hitN ??= new Map());
          for (const e of list) {
            if (e.dead || Math.hypot(e.x - s.x, e.y - s.y) > s.radius + e.def.size * 0.5) continue;
            // 한 바퀴가 같은 적을 때리는 건 최대 ROLL_HITS번 (넉백으로 밀어 올린 적을 계속 갈아 버리지 않게)
            const k = hn.get(e.uid) ?? 0;
            if (k >= Game.ROLL_HITS) continue;
            hn.set(e.uid, k + 1);
            this.damageEnemy(e, s.dmg * mul, { quiet: charge < 0.6, src: s.src, knock: 10 + 18 * charge, crit: charge >= 1 && Math.random() < 0.15 });
          }
        }
        continue;
      }
      for (const e of list) {
        if (e.dead || s.hit.has(e.uid)) continue;
        if (Math.hypot(e.x - s.x, e.y - s.y) <= s.radius + e.def.size) {
          s.hit.add(e.uid);
          this.damageEnemy(e, s.dmg, { crit: s.crit, src: s.src });
          this.fx.push({ kind: 'spark', x: s.x, y: s.y, r: 14 + s.radius, t: 0, life: 0.18, color: s.color });
          const hitImg = HIT_IMG[s.style ?? ''];
          if (hitImg && s.radius >= 6) this.fx.push({ kind: 'icon', img: hitImg, x: s.x, y: s.y, r: 14 + s.radius * 1.2, t: 0, life: 0.28, color: s.color });
          if (s.split) {
            this.fx.push({ kind: 'icon', img: 'fx-kibble', x: e.x, y: e.y, r: 34, t: 0, life: 0.35, color: s.color });
            // 사료알로 흩어짐: 맞은 적 주변 위쪽으로 부채꼴
            const n = s.split;
            for (let j = 0; j < n; j++) {
              const a = -Math.PI / 2 + (j - (n - 1) / 2) * (1.6 / Math.max(1, n - 1)) + (Math.random() - 0.5) * 0.2;
              this.shots.push({ kind: 'bolt', x: e.x, y: e.y, vx: Math.cos(a) * 420, vy: Math.sin(a) * 420, dmg: s.dmg * 0.5, radius: 5, pierce: 0, color: s.color, crit: false, hit: new Set([e.uid]), tick: 0, done: false, spin: 0, style: 'kibble', src: s.src });
            }
          }
          if (s.pierce-- <= 0) { s.done = true; break; }
        }
      }
    }
    this.shots = this.shots.filter((s) => !s.done);
  }

  private updateFields(dt: number): void {
    for (const mn of this.mines) {
      mn.t += dt;
      if (mn.t < 0.4) continue;
      const trig = this.enemies.some((e) => !e.dead && !e.def.flying && Math.hypot(e.x - mn.x, e.y - mn.y) <= mn.r * 0.55 + e.def.size * 0.5);
      if (!trig) continue;
      mn.t = -1;
      this.fx.push({ kind: 'boom', x: mn.x, y: mn.y, r: mn.r * 0.7, t: 0, life: 0.45, color: '#ffb347' });
      this.fx.push({ kind: 'icon', img: 'fx-hairball', x: mn.x, y: mn.y - 6, r: mn.r * 0.85, t: 0, life: 0.45, color: '#c8834e' });
      this.sfx('boom');
      for (const e of this.enemies) if (!e.dead && Math.hypot(e.x - mn.x, e.y - mn.y) <= mn.r + e.def.size * 0.5) this.damageEnemy(e, mn.dmg, { src: mn.src, knock: 20 });
    }
    this.mines = this.mines.filter((mn) => mn.t >= 0);
    for (const f of this.fields) {
      f.t += dt;
      f.tick -= dt;
      if (f.kind === 'pull') {
        // 소용돌이: 빨아들이며 조금씩 피해, 끝날 때 펑
        for (const e of this.enemies) {
          if (e.dead || e.def.boss) continue;
          const dx = f.x - e.x, dy = f.y - e.y, d = Math.hypot(dx, dy);
          if (d > f.r * 1.25 || d < 4) continue;
          const pull = Math.min(d, 150 * dt);
          e.baseX += (dx / d) * pull; e.x += (dx / d) * pull; e.y += (dy / d) * pull;
        }
        if (f.tick <= 0) {
          f.tick = 0.3;
          for (const e of this.enemies) if (!e.dead && Math.hypot(e.x - f.x, e.y - f.y) <= f.r + e.def.size * 0.5) this.damageEnemy(e, f.dmg, { quiet: true, src: f.src, color: '#bfe8ff' });
        }
        if (f.t >= f.life) {
          this.fx.push({ kind: 'boom', x: f.x, y: f.y, r: f.r * 0.8, t: 0, life: 0.45, color: '#7ec8ff' });
          this.fx.push({ kind: 'icon', img: 'fx-splash', x: f.x, y: f.y, r: f.r * 0.8, t: 0, life: 0.4, color: '#7ec8ff' });
          this.sfx('splash');
          for (const e of this.enemies) if (!e.dead && Math.hypot(e.x - f.x, e.y - f.y) <= f.r * 0.9 + e.def.size * 0.5) this.damageEnemy(e, f.dmg * 6, { src: f.src, knock: 20, color: '#bfe8ff' });
        }
        continue;
      }
      if (f.kind === 'burn') {
        if (f.tick <= 0) {
          f.tick = 0.4;
          for (const e of this.enemies) if (!e.dead && !e.def.flying && Math.abs(e.y - f.y) <= f.r + e.def.size * 0.5) this.damageEnemy(e, f.dmg, { quiet: true, src: f.src, color: '#ffb36b' });
        }
        continue;
      }
      if (f.tick <= 0) {
        f.tick = 0.5;
        for (const e of this.enemies) {
          if (!e.dead && Math.hypot(e.x - f.x, e.y - f.y) <= f.r + e.def.size * 0.5) this.damageEnemy(e, f.dmg, { slow: f.slow, slowDur: 0.8, quiet: true, src: f.src });
        }
      }
    }
    this.fields = this.fields.filter((f) => f.t < f.life);

    for (const s of this.slams) {
      s.delay -= dt;
      if (s.delay <= 0) {
        if (s.pounce) {
          this.fx.push({ kind: 'dash', x: s.x, y: s.y + 30, y2: s.y - 30, r: s.r * 1.2, t: 0, life: 0.35, color: '#e8a040' });
          this.sfx('scratch');
        } else {
          this.fx.push({ kind: 'slam', x: s.x, y: s.y, r: s.r, t: 0, life: 0.5, color: '#9b7350' });
          this.fx.push({ kind: 'icon', img: 'fx-bigpaw', x: s.x, y: s.y - s.r * 0.25, r: s.r * 0.85, t: 0, life: 0.5, color: '#9b7350' });
          this.fx.push({ kind: 'boom', x: s.x, y: s.y, r: s.r * 0.7, t: 0, life: 0.45, color: '#ffb347' });
          this.sfx('boom');
          this.shake = Math.max(this.shake, 0.25);
        }
        for (const e of this.enemies) {
          if (e.dead || Math.hypot(e.x - s.x, e.y - s.y) > s.r + e.def.size * 0.5) continue;
          if (s.execute && !e.def.boss && e.hp / e.maxHp <= s.execute) { this.addFloat(e.x, e.y - 24, '사냥!', '#ffcf5a', 16); this.damageEnemy(e, e.hp + 1, { src: s.src, quiet: true }); continue; }
          this.damageEnemy(e, s.dmg, { knock: s.knock, src: s.src });
        }
        this.burst(s.x, s.y, '#d9b48a', 16);
      }
    }
    this.slams = this.slams.filter((s) => s.delay > 0);
  }

  // ───────────── 연출 ─────────────

  addFloat(x: number, y: number, text: string, color: string, size: number): void {
    // 글자(테두리 글씨)는 그리기 비싸서 개수를 제한: 작은 숫자는 많으면 그냥 생략
    if (this.floats.length > 28 && size < 16) return;
    if (this.floats.length > 40) this.floats.shift();
    this.floats.push({ x, y, text, color, t: 0.8, size });
  }

  private burst(x: number, y: number, color: string, n: number): void {
    if (this.particles.length > 120) return;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = 40 + Math.random() * 100;
      this.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, t: 0, life: 0.3 + Math.random() * 0.3, color, r: 2 + Math.random() * 3 });
    }
  }

  private updateFx(dt: number): void {
    for (const d of this.decals) d.t += dt;
    this.decals = this.decals.filter((d) => d.t < 12);
    for (const f of this.fx) f.t += dt;
    this.fx = this.fx.filter((f) => f.t < f.life);
    for (const f of this.floats) { f.t -= dt; f.y -= 34 * dt; }
    this.floats = this.floats.filter((f) => f.t > 0);
    for (const p of this.particles) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.94; p.vy *= 0.94; }
    this.particles = this.particles.filter((p) => p.t < p.life);
    if (this.banner) { this.banner.t -= dt; if (this.banner.t <= 0) this.banner = null; }
  }
}
