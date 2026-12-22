// 냥냥 대결 — 본 게임 전투(Game)를 그대로 쓰는 대결 규칙
// 한 화면에 두 진영: 아래 = 내 진영(본 게임 화면 그대로), 위 = 상대 진영(위아래를 뒤집어 보여 줌).
// 가운데 선을 넘은 쥐는 반대편 진영의 적이 된다.
//  · 내가 보낸 쥐(우리 편)는 내 바리케이드 앞에서 나와 위로 걸어 올라가다, 내려오는 상대 쥐와 만나면 싸운다.
//  · 위 끝에 닿으면 상대 화면 맨 위에서 '적'으로 나타나 상대 바리케이드로 내려간다.
//  · 고양이는 본 게임처럼 화면 어디든 적을 공격한다. 적을 잡을수록 경험치 → 카드로 새 고양이 합류·스킬 강화.
//  · 상대 바리케이드를 먼저 부수면 승리.
import { Game, type Enemy, type Fx, type Shot, type SquadEntry } from '../src/game';
import { CATS, CAT_BY_ID } from '../src/data/cats';
import { CONFIG } from '../src/data/config';
import { ENEMIES, type EnemyDef, type EnemyKind } from '../src/data/enemies';
import type { StageDef } from '../src/data/stages';

const W = CONFIG.width;

/** 숫자 조정은 여기서 (친구랑 해 보면서 바꾸기 쉽게 한곳에) */
export const VS = {
  /** 모든 고양이 같은 세기 (주간 도전처럼 레벨·별 고정) */
  catLevel: 12,
  catStars: 2,
  /** 적(쥐) 체력·공격 배율 */
  mul: 2.5,
  /** 쥐가 세지는 속도: 이 초마다 growth배 (본 게임 무한 모드처럼) */
  growEvery: 30,
  growth: 1.15,
  /** 바리케이드 기본 체력 (대장 체력이 더해지고, 고양이가 합류할 때마다 늘어난다) */
  baseHp: 900,
  /** 츄르: 시작 · 초당 · 최대 · 잡은 적 한 마리(몫)당 */
  resStart: 5,
  resPerSec: 0.7,
  resMax: 30,
  /** 보스: 체력 배율 · 한 번 보내면 다시 보낼 때까지(초) */
  bossHp: 0.55,
  bossCd: 75,
  resPerKill: 0.12,
  /** 시간이 갈수록 츄르가 빨리 차고(최대 2.5배), 보내는 쥐도 세진다 */
  rampSec: 300,
  /** 자동 진격대: 몇 초마다, 몇 마리부터 (시간이 갈수록 늘어남). 양쪽 모두 상대 진영으로 밀고 올라간다 */
  freeEvery: 6,
  freeStart: 4,
  freeMax: 10,
  /** 몬스터끼리 부딪쳤을 때 한 대에 밀어내는 거리 */
  push: 7,
  /** 고양이 공격이 상대 진영 쪽으로 닿는 거리 (가운데 선부터) */
  reach: 300,
  /** 역전: 최후의 발악 버튼이 뜨는 내 바리케이드 체력 비율 (상대보다 낮을 때 한 번) */
  lastStandAt: 0.4,
  /** 지고 있으면 츄르가 더 빨리 찬다: 체력 차 × 이 값 만큼 */
  catchUp: 2,
  /** 깜짝 사건 간격 (초) · 지고 있을 때 */
  eventEvery: 55,
  eventEveryBehind: 32,
  /** 우리 편 쥐가 상대 쥐와 싸울 때 공격력 배율 */
  allyDmg: 1.4,
  /** 이 시각(초)부터 쥐가 훨씬 빨리 세진다 (끝장 시간) */
  rushAt: 180,
  rushGrowth: 1.6,
};

/** 한 진영 크기 (가로 540 × 세로 BOX_H). 두 진영을 위아래로 붙여 한 화면에 담는다 */
export const BOX_H = 480;
/** 몬스터 걸음 배율 (대결은 빠르고 박진감 있게 1 그대로) */
export const SPEED_MUL = 1;
for (const d of Object.values(ENEMIES) as EnemyDef[]) d.speed *= SPEED_MUL;
export function setVersusLayout(): void {
  CONFIG.height = BOX_H;
  CONFIG.fieldTop = 20;
  CONFIG.barricadeY = BOX_H - 165;
  CONFIG.squadY = BOX_H - 80;
}

/** 보낼 수 있는 쥐: 본 게임 적 전부 (값·마릿수는 체력·공격력으로 자동 계산) */
export interface SendDef { k: EnemyKind; name: string; cost: number; n: number; w: number; boss: boolean; /** 이 시각(초)부터 보낼 수 있음 */ after?: number }
export const SENDS: SendDef[] = (Object.values(ENEMIES) as EnemyDef[]).map((d) => {
  if (d.boss) return { k: d.id as EnemyKind, name: d.name, cost: Math.min(30, Math.round(24 + d.hp / 1000)), n: 1, w: 1, boss: true, after: d.hp > 5000 ? 210 : 150 };
  const v = Math.sqrt(d.hp * (d.atk + 4));
  const n = d.hp < 30 ? 4 : d.hp < 50 ? 2 : 1;
  const w = d.hp < 30 ? 1 : d.hp < 50 ? 1.3 : 1.6 + Math.min(1, d.hp / 300);
  return { k: d.id as EnemyKind, name: d.name, cost: Math.max(2, Math.min(9, Math.round(1 + (v * n) / 12))), n, w, boss: false };
}).sort((a, b) => Number(a.boss) - Number(b.boss) || a.cost - b.cost);

export const ALL_CAT_IDS = CATS.map((c) => c.id);

export function versusStage(): StageDef {
  return {
    id: 'versus', no: 4, area: 'living', name: '냥냥 대결', mul: VS.mul, duration: 99999, rate: [0, 0],
    early: { mouse: 1 }, late: { mouse: 1 }, bursts: [], baseHp: VS.baseHp, reward: { coins: 0, tuna: 0 },
  };
}

/** 대장 + 나머지 고양이 전부 (대장 말고는 전투 중 NEW 카드로 합류) */
export function versusSquad(leader: string): SquadEntry[] {
  const ids = [leader, ...ALL_CAT_IDS.filter((id) => id !== leader)];
  return ids.filter((id) => CAT_BY_ID[id]).map((id) => ({ def: CAT_BY_ID[id], owned: { level: VS.catLevel, stars: VS.catStars, shards: 0 } }));
}

export function makeGame(leader: string): Game {
  setVersusLayout();
  const g = new Game(versusStage(), versusSquad(leader), undefined, Object.keys(ENEMIES));
  g.speed = 1;
  g.liveChoice = true;
  g.reachUp = VS.reach;
  return g;
}

type Spawner = { spawn(kind: EnemyKind, x?: number, y?: number, worth?: number): Enemy };
export function spawnEnemy(g: Game, kind: EnemyKind, x: number, worth = 1, hpFrac = 1, power = 1): Enemy {
  const e = (g as unknown as Spawner).spawn(kind, Math.max(30, Math.min(W - 30, x)), CONFIG.fieldTop - 20, worth);
  e.hp *= power; e.maxHp *= power; e.atk *= power;
  if (hpFrac < 1) e.hp *= Math.max(0.05, hpFrac);
  return e;
}
/** 시간이 갈수록 쥐가 세진다 (끝장 시간부터는 더 가파르게) */
export const growth = (t: number) => Math.pow(VS.growth, Math.min(t, VS.rushAt) / VS.growEvery) * Math.pow(VS.rushGrowth, Math.max(0, t - VS.rushAt) / VS.growEvery);

/** 엔진이 실제로 쓰는 시간 (본 게임은 2배 빠르기가 기본) */
export const TIME_SCALE = 2;
/** 엔진이 멈춰 있는지 (일시정지·끝남). 카드는 전투 중에 실시간으로 고른다 */
export function engineFrozen(g: Game): boolean { return g.phase !== 'playing' || g.paused; }

export const ramp = (t: number) => 1 + Math.min(1.5, t / VS.rampSec);

/** 우리 편 쥐: 내 화면에서 위로 올라간다 */
export interface Ally {
  id: number; k: EnemyKind; x: number; y: number; hp: number; max: number; w: number; p: number;
  cd: number; fighting: boolean;
  /** 그리기용 (본 게임 적 그리는 함수에 넘길 가짜 적) */
  view: Enemy;
}

export interface Arrival { k: EnemyKind; x: number; w: number; f: number; p: number }

/** 한쪽 진영: 본 게임 전투 + 우리 편 쥐 + 츄르 */
export class Side {
  readonly g: Game;
  allies: Ally[] = [];
  res = VS.resStart;
  private nextId = 1;
  private freeT = 4;
  private lastKills = 0;
  /** 상대에게 보낼 쥐 (main이 꺼내서 보낸다) */
  out: Arrival[] = [];
  /** 보낸 쥐 수 · 위 끝까지 간 쥐 수 (통계) */
  sent = 0;
  crossed = 0;
  /** 몬스터끼리 부딪친 횟수 (효과음용) */
  clash = 0;
  /** 다음 보스를 보낼 수 있는 시각 */
  bossReadyAt = 0;
  /** 상대 진영의 상대 쥐(상대 편 쥐)를 내 고양이가 칠 수 있게 세워 둔 허수아비: 상대 쥐 id → 적 */
  private ghosts = new Map<number, { e: Enemy; last: number }>();
  /** 허수아비에 들어간 피해 (상대 쪽 진짜 쥐에 깎아 줄 몫) */
  hits: Hit[] = [];

  /** 상대 진영 쥐 목록에 맞춰 허수아비를 세운다. 상대 좌표 y → 내 좌표 -y (가운데 선 위쪽) */
  syncGhosts(list: { id: number; k: EnemyKind; x: number; y: number; hp: number; max: number }[]): void {
    const g = this.g;
    // 지난 프레임 이후 들어간 피해
    for (const [id, o] of this.ghosts) {
      if (o.e.dead) { this.hits.push({ id, d: 0, kill: true }); this.ghosts.delete(id); continue; }
      const d = o.last - o.e.hp;
      if (d > 0) this.hits.push({ id, d });
    }
    const seen = new Set<number>();
    for (const a of list) {
      if (a.hp <= 0) continue;
      seen.add(a.id);
      let o = this.ghosts.get(a.id);
      if (!o) {
        const e = spawnEnemy(g, a.k, a.x);
        e.ghost = true; e.atk = 0; e.elite = undefined; e.shield = 0; e.invis = false; e.burrowed = false;
        o = { e, last: 0 };
        this.ghosts.set(a.id, o);
      }
      o.e.maxHp = a.max;
      o.e.hp = Math.min(o.e.hp > 0 && o.last > 0 ? o.e.hp : a.hp, a.hp);
      o.e.x = a.x; o.e.y = -a.y; o.e.baseX = a.x;
      o.last = o.e.hp;
    }
    for (const [id, o] of this.ghosts) if (!seen.has(id)) {
      this.ghosts.delete(id);
      g.enemies = g.enemies.filter((e) => e !== o.e);
    }
  }

  /** 상대 바리케이드 체력 비율 (화면에서 알려 준다) */
  foeRatio = 1;
  lastStandUsed = false;
  private evT = 45;
  private golds: Enemy[] = [];
  /** 지고 있는 정도 (0 = 비기거나 이기는 중) */
  behind(): number { return Math.max(0, this.foeRatio - this.g.hp / Math.max(1, this.g.maxHp)); }
  catchUpMul(): number { return 1 + this.behind() * VS.catchUp; }

  /** 최후의 발악: 지고 있고 체력이 낮을 때 판마다 한 번 */
  canLastStand(): boolean {
    const g = this.g;
    return !this.lastStandUsed && g.phase === 'playing' && g.hp / Math.max(1, g.maxHp) <= VS.lastStandAt && this.behind() > 0.05;
  }
  lastStand(): boolean {
    if (!this.canLastStand()) return false;
    const g = this.g, t = this.t;
    this.lastStandUsed = true;
    // 바리케이드 회복 · 내 진영의 적을 멀리 날려 보내고 기절 · 모든 고양이 필살기 · 반격 부대
    g.hp = Math.min(g.maxHp, g.hp + g.maxHp * 0.3);
    for (const e of g.enemies) if (!e.dead && !e.ghost && !e.def.boss) { e.y = Math.max(CONFIG.fieldTop + 4, e.y - 160); e.stunT = Math.max(e.stunT, 2.5); e.hitFlash = 0.3; }
    for (const m of g.squad) if (m.level > 0) { m.ultCd = 0; g.useUlt(m.slot); }
    const kinds: EnemyKind[] = ['beetle', 'hedgehog', 'shieldmouse', 'centipede'];
    for (let i = 0; i < 10; i++) this.addAlly(kinds[i % kinds.length], 40 + ((i + 0.5) / 10) * (W - 80), 1, growth(t) * 1.6, true);
    this.res = Math.min(VS.resMax, this.res + 12);
    g.banner = { text: '🔥 최후의 발악! 냥냥 대역전 시작!', t: 2.8 };
    g.events.push('boss');
    return true;
  }

  /** 깜짝 사건: 지고 있는 쪽에 더 좋은 일이 잘 생긴다 */
  private surprise(): void {
    const g = this.g, t = this.t;
    const b = this.behind();
    const pool: string[] = ['gold', 'rain', 'gold'];
    if (b > 0.05) pool.push('gust', 'gust', 'help');
    if (b > 0.2) pool.push('help', 'storm');
    const ev = pool[Math.floor(Math.random() * pool.length)];
    if (ev === 'gold') {
      const e = spawnEnemy(g, 'mouse', 60 + Math.random() * (W - 120), 1, 1, 3 * growth(t));
      e.atk = 0; e.elite = undefined; e.shield = 0; e.invis = false;
      e.def = { ...e.def, speed: e.def.speed * 0.6 };
      (e as Enemy & { gold?: boolean }).gold = true;
      this.golds.push(e);
      g.banner = { text: '🌟 황금 쥐 등장! 잡으면 츄르 +10', t: 2.2 };
      g.events.push('gacha');
    } else if (ev === 'rain') {
      this.res = Math.min(VS.resMax, this.res + 6);
      g.banner = { text: '🍥 츄르 비가 내려요! +6', t: 2 };
      g.events.push('coin');
    } else if (ev === 'gust') {
      for (const e of g.enemies) if (!e.dead && !e.ghost && !e.def.boss) { e.y = Math.max(CONFIG.fieldTop + 4, e.y - 90); e.stunT = Math.max(e.stunT, 0.8); }
      for (const a of this.allies) a.y -= 70;
      g.banner = { text: '🌪 돌풍! 몬스터가 상대 쪽으로 날아가요', t: 2.2 };
      g.events.push('thud');
    } else if (ev === 'help') {
      const kinds: EnemyKind[] = t < 120 ? ['shieldmouse', 'centipede', 'frog'] : ['beetle', 'hedgehog', 'ladybug'];
      for (let i = 0; i < 7; i++) this.addAlly(kinds[i % kinds.length], 40 + ((i + 0.5) / 7) * (W - 80), 1, growth(t) * 1.3, true);
      g.banner = { text: '📣 지원군 도착! 반격 부대가 올라가요', t: 2.2 };
      g.events.push('boss');
    } else if (ev === 'storm') {
      for (const m of g.squad) if (m.level > 0) m.ultCd = 0;
      g.banner = { text: '⚡ 냥냥 각성! 모든 필살기가 바로 준비됐어요', t: 2.4 };
      g.events.push('gacha');
    }
  }

  /** 상대 고양이가 내 쥐(상대 진영에 있는)를 때린 피해를 받는다 */
  applyHits(hits: Hit[]): void {
    for (const h of hits) {
      const a = this.allies.find((x) => x.id === h.id);
      if (!a) continue;
      if (h.kill) a.hp = 0; else a.hp -= h.d;
      a.view.hitFlash = 0.12;
    }
  }
  constructor(readonly leader: string) { this.g = makeGame(leader); }

  get t(): number { return this.g.time / TIME_SCALE; }

  canSend(i: number): boolean {
    const s = SENDS[i];
    return !!s && this.res >= s.cost && this.t >= (s.after ?? 0) && !(s.boss && this.t < this.bossReadyAt) && !engineFrozen(this.g);
  }

  send(i: number): boolean {
    const s = SENDS[i];
    if (!this.canSend(i)) return false;
    this.res -= s.cost;
    if (s.boss) this.bossReadyAt = this.t + VS.bossCd;
    for (let n = 0; n < s.n; n++) this.addAlly(s.k, 40 + Math.random() * (W - 80), s.w, growth(this.t));
    this.sent += s.n;
    this.g.events.push('pop');
    return true;
  }

  private addAlly(k: EnemyKind, x: number, w: number, p: number, wave = false): void {
    const def = ENEMIES[k];
    const boss = !!def.boss;
    const hp = def.hp * VS.mul * 1.12 * p * (boss ? VS.bossHp : 0.3 * Math.pow(w, 0.75));
    const y = CONFIG.barricadeY - 40 - Math.random() * (wave ? 50 : 30);
    const view = { uid: -this.nextId, def, x, y, baseX: x, hp, maxHp: hp, atk: 0, atkTimer: 0, attacking: false, slowT: 0, slowAmt: 0, stunT: 0, hitFlash: 0, animT: Math.random() * 10, dead: false, deathT: 0, worth: boss ? 1 : w } as Enemy;
    this.allies.push({ id: this.nextId++, k, x, y, hp, max: hp, w, p, cd: 0.4, fighting: false, view });
  }

  /** 상대가 보낸 쥐가 내 화면 위에 나타난다 */
  arrive(a: Arrival): void {
    const e = spawnEnemy(this.g, a.k, a.x, a.w, a.f, a.p);
    (e as Enemy & { vsFoe?: boolean }).vsFoe = true;
  }

  /** 실제 경과 시간 dt(초)만큼 진행 */
  update(dt: number): void {
    const g = this.g;
    const frozen = engineFrozen(g);
    g.update(dt);
    if (frozen || engineFrozen(g)) return;
    const edt = Math.min(dt, 0.05) * g.speed * TIME_SCALE;
    const t = this.t;
    // 츄르
    const kills = g.kills - this.lastKills;
    this.lastKills = g.kills;
    this.res = Math.min(VS.resMax, this.res + VS.resPerSec * ramp(t) * this.catchUpMul() * Math.min(dt, 0.05) + kills * VS.resPerKill);
    // 깜짝 사건 (지고 있으면 더 자주, 더 좋은 것)
    this.evT -= Math.min(dt, 0.05);
    if (this.evT <= 0) { this.evT = this.behind() > 0.1 ? VS.eventEveryBehind : VS.eventEvery; this.surprise(); }
    // 황금 쥐를 잡았다
    for (const e of this.golds) if (e.dead) { this.res = Math.min(VS.resMax, this.res + 10); g.banner = { text: '🌟 황금 쥐를 잡았어요! 츄르 +10', t: 2 }; g.events.push('gacha'); }
    this.golds = this.golds.filter((e) => !e.dead && g.enemies.includes(e));
    // 자동 진격대: 양쪽 모두 같은 때에 같은 수가 상대 진영으로 밀고 올라간다 (라인 밀기)
    this.freeT -= Math.min(dt, 0.05);
    if (this.freeT <= 0) {
      this.freeT = VS.freeEvery;
      const n = Math.min(VS.freeMax, VS.freeStart + Math.floor(t / 40));
      const kinds: EnemyKind[] = t < 60 ? ['mouse', 'ant', 'roach'] : t < 150 ? ['mouse', 'roach', 'shieldmouse', 'centipede', 'frog'] : ['shieldmouse', 'centipede', 'beetle', 'ladybug', 'hedgehog'];
      for (let i = 0; i < n; i++) this.addAlly(kinds[Math.floor(Math.random() * kinds.length)], 40 + ((i + 0.5) / n) * (W - 80), 1, growth(t), true);
    }
    this.updateAllies(edt);
  }

  private updateAllies(dt: number): void {
    const g = this.g;
    for (const a of this.allies) {
      const def = ENEMIES[a.k];
      a.cd -= dt;
      a.view.animT += dt;
      // 가장 가까운 적과 맞붙는다 (날아다니는 적·땅속 적은 지나친다)
      let target: Enemy | null = null;
      let td = 1e9;
      for (const e of g.enemies) {
        if (e.dead || e.ghost || e.burrowed || e.invis || e.def.flying || e.y < CONFIG.fieldTop - 10) continue;
        const d = Math.hypot(e.x - a.x, e.y - a.y);
        if (d < td) { td = d; target = e; }
      }
      const reach = def.size + (target ? target.def.size : 0) + 8;
      a.fighting = !!target && td <= reach && !def.flying;
      if (a.fighting && target) {
        // 맞붙으면 둘 다 멈춰 서서 싸운다 (상대 몬스터도 못 지나감)
        target.slowAmt = Math.max(target.slowAmt, 1);
        target.slowT = Math.max(target.slowT, 0.12);
        if (a.cd <= 0) {
          a.cd = def.atkInterval;
          const dmg = def.atk * VS.mul * a.p * (def.boss ? 1 : 0.35 * Math.pow(a.w, 0.7)) * VS.allyDmg;
          g.damageEnemy(target, dmg, { quiet: true });
          // 밀어붙이기: 세게 칠수록 상대를 뒤로 민다
          const k = Math.min(2.5, (a.hp / a.max + 0.5) * (def.boss ? 2 : 1));
          if (!target.def.boss) target.y = Math.max(CONFIG.fieldTop - 10, target.y - VS.push * k);
          a.y -= VS.push * 0.4 * k;
          for (let i = 0; i < 3; i++) g.particles.push({ x: (a.x + target.x) / 2, y: (a.y + target.y) / 2, vx: (Math.random() - 0.5) * 260, vy: (Math.random() - 0.5) * 260, t: 0, life: 0.3, color: i ? '#ffe08a' : '#ffffff', r: 2.5 });
          this.clash++;
        }
        // 상대 몬스터의 반격 (맞으면 우리 쪽도 밀린다)
        const hit = (target.atk / Math.max(0.3, target.def.atkInterval)) * dt;
        a.hp -= hit;
        if (!def.boss) a.y += hit * 0.6;
        a.view.hitFlash = 0.1;
      } else {
        // 가까운 적 쪽으로 살짝 붙으며 위로
        let vx = 0;
        if (target && td < 120 && !def.flying) vx = Math.sign(target.x - a.x) * 0.6;
        a.x += vx * def.speed * dt;
        a.y -= def.speed * dt;
      }
      a.view.x = a.x; a.view.y = a.y; a.view.attacking = a.fighting;
      a.view.hp = a.hp;
      if (a.y < CONFIG.fieldTop - 30) {
        this.out.push({ k: a.k, x: Math.round(a.x), w: a.w, f: Math.max(0.05, a.hp / a.max), p: a.p });
        this.crossed++;
        a.hp = -1;
      }
    }
    // 우리 편끼리 겹치지 않게
    for (let i = 0; i < this.allies.length; i++) for (let j = i + 1; j < this.allies.length; j++) {
      const p = this.allies[i], q = this.allies[j];
      const min = (ENEMIES[p.k].size + ENEMIES[q.k].size) * 0.9;
      const dx = q.x - p.x, dy = q.y - p.y;
      const d = Math.hypot(dx, dy) || 0.01;
      if (d < min) { const k = (min - d) / 2 / d; p.x -= dx * k; p.y -= dy * k * 0.3; q.x += dx * k; q.y += dy * k * 0.3; }
    }
    for (const a of this.allies) {
      if (a.hp <= 0 && a.y >= CONFIG.fieldTop - 30) {
        g.particles.push(...Array.from({ length: 6 }, () => ({ x: a.x, y: a.y, vx: (Math.random() - 0.5) * 200, vy: (Math.random() - 0.5) * 200, t: 0, life: 0.4, color: '#7ab8ff', r: 3 })));
      }
      a.x = Math.max(20, Math.min(W - 20, a.x));
    }
    this.allies = this.allies.filter((a) => a.hp > 0);
  }

  /** 상대에게 보여 줄 내 상태 */
  status(): Status {
    const g = this.g;
    return { hp: Math.ceil(g.hp), max: g.maxHp, lv: g.level, cats: g.squad.filter((m) => m.level > 0).map((m) => m.def.id), over: g.phase === 'defeat' };
  }
}

export interface Hit { id: number; d: number; kill?: boolean }

export interface Status { hp: number; max: number; lv: number; cats: string[]; over: boolean }

/** 혼자 연습용 상대: 카드를 대충 고르고, 츄르가 모이면 쥐를 보낸다 */
export class Bot {
  private think = 1.5;
  private cardT = 0;
  private saveBoss = false;
  constructor(readonly side: Side, readonly skill = 1) {}

  update(dt: number): void {
    const s = this.side, g = s.g;
    if (g.choice) {
      this.cardT += dt;
      if (this.cardT > 1.2) {
        this.cardT = 0;
        // 새 고양이 > 각성 > 아무거나 (약간 무작위)
        const cs = g.choice;
        let i = cs.findIndex((c) => c.type === 'evolve');
        if (i < 0 && Math.random() < 0.7) i = cs.findIndex((c) => c.type === 'new');
        if (i < 0) i = Math.floor(Math.random() * cs.length);
        g.pick(i);
        g.pickAnim = null;
      }
    }
    // 필살기·응원은 준비되면 쓴다
    for (const m of g.squad) if (m.level > 0 && g.canUlt(m.slot) && g.enemies.filter((e) => !e.dead && !e.ghost).length > 6) g.useUlt(m.slot);
    if (s.canLastStand() && Math.random() < 0.02) s.lastStand();
    if (g.canRally() && g.hp < g.maxHp * 0.7) g.useRally();
    this.think -= dt;
    if (this.think > 0) return;
    this.think = (1 + Math.random() * 1.5) / this.skill;
    const bosses = SENDS.map((_, i) => i).filter((i) => SENDS[i].boss);
    if (this.saveBoss) {
      const b = bosses.filter((i) => s.canSend(i));
      if (b.length) { s.send(b[Math.floor(Math.random() * b.length)]); this.saveBoss = Math.random() < 0.3; }
      if (s.t >= 150) return;
    }
    if (s.res < 6 && Math.random() < 0.6) return; // 조금 모았다가 몰아서
    const ok = SENDS.map((_, i) => i).filter((i) => !SENDS[i].boss && s.canSend(i));
    if (!ok.length) return;
    s.send(ok[Math.floor(Math.random() * ok.length)]);
    if (s.t > 130 && Math.random() < 0.1) this.saveBoss = true;
  }
}

// ───────────── 온라인: 내 진영 모습을 상대에게 보내고, 상대 진영을 따라 그리기 ─────────────

/** 한 진영 모습 (초당 10번 주고받는다) */
export interface Snap {
  t: number; hp: number; max: number; sh: number; lv: number; over: boolean; ld: string;
  /** 합류한 고양이: id · 레벨 · 각성 · 공격자세 · 폭주 · 맞음 · 기절 · 거미줄 · 딴짓(종류·시간·길이) · 말(내용·시간) · 감정(그림·시간) · 갈기 · 체력% · x */
  c: (string | number)[][];
  /** 적: uid · 종류 · x · y · 체력% · 상대가 보낸 쥐(1) */
  e: [number, string, number, number, number, number][];
  /** 우리 편 쥐: id · 종류 · x · y · 체력% · 최대 체력 */
  a: [number, string, number, number, number, number][];
  /** 탄 */
  s: (string | number)[][];
  /** 효과 */
  f: (string | number | number[])[][];
  /** 떠오르는 숫자 */
  fl: (string | number)[][];
}

const r1 = (v: number | undefined) => Math.round(v ?? 0);
const r2 = (v: number | undefined) => Math.round((v ?? 0) * 100) / 100;

export function snapshot(s: Side): Snap {
  const g = s.g;
  return {
    t: r2(s.t), hp: Math.ceil(g.hp), max: Math.round(g.maxHp), sh: Math.round(g.shield), lv: g.level, over: g.phase === 'defeat', ld: s.leader,
    c: g.squad.filter((m) => m.level > 0).map((m) => [m.def.id, m.level, m.evolved ? 1 : 0, r2(m.swing), r2(m.ultT), r2(m.hitT), r2(m.knockT), r2(m.webT),
      m.mishap?.kind ?? 0, r2(m.mishap?.t), r2(m.mishap?.dur), m.speech?.text ?? 0, r2(m.speech?.t), m.emo?.id ?? 0, r2(m.emo?.t), m.stacks ?? 0, Math.round((m.hp / Math.max(1, m.maxHp)) * 100), r1(m.x)]),
    e: g.enemies.filter((e) => !e.dead).slice(0, 70).map((e) => [e.uid, e.def.id, r1(e.x), r1(e.y), Math.round((e.hp / e.maxHp) * 100), (e as Enemy & { vsFoe?: boolean }).vsFoe ? 1 : 0]),
    a: s.allies.slice(0, 40).map((a) => [a.id, a.k, r1(a.x), r1(a.y), Math.round((a.hp / a.max) * 100), Math.round(a.max)]),
    s: g.shots.filter((x) => !x.done).slice(0, 50).map((x) => [x.kind, r1(x.x), r1(x.y), r1(x.vx), r1(x.vy), r1(x.radius), x.color, x.style ?? 0, r2(x.spin), x.eshot ?? 0, r1(x.sx), r1(x.sy), r1(x.tx), r1(x.ty), r2(x.age), r2(x.dur), x.crit ? 1 : 0]),
    f: g.fx.slice(-30).map((f) => [f.kind, r1(f.x), r1(f.y), f.x2 === undefined ? -9999 : r1(f.x2), f.y2 === undefined ? -9999 : r1(f.y2), r1(f.r), r2(f.t), r2(f.life), f.color, f.style ?? 0, r2(f.ang), f.img ?? 0, f.pts ? f.pts.flatMap((p) => [r1(p.x), r1(p.y)]) : 0]),
    fl: g.floats.slice(-16).map((f) => [r1(f.x), r1(f.y), f.text, f.color, r2(f.t), f.size]),
  };
}

/** 상대 진영 따라 그리기용: 받은 모습을 진짜 Game 그릇에 채워 넣는다 (시뮬레이션은 안 돌림) */
export class Mirror {
  readonly g: Game;
  allies: (Ally & { tx: number; ty: number })[] = [];
  snap: Snap | null = null;
  private byUid = new Map<number, { e: Enemy; tx: number; ty: number }>();
  private byAlly = new Map<number, Ally & { tx: number; ty: number }>();
  private catKey = '';
  private catX = new Map<number, number>();
  constructor(readonly leader: string) {
    this.g = makeGame(leader);
  }

  apply(s: Snap): void {
    const g = this.g;
    this.snap = s;
    g.hp = s.hp; g.maxHp = s.max; g.shield = s.sh; g.level = s.lv;
    // 고양이
    const key = s.c.map((c) => `${c[0]}:${c[1]}:${c[2]}`).join(',');
    if (key !== this.catKey) {
      this.catKey = key;
      for (const m of g.squad) {
        const c = s.c.find((x) => x[0] === m.def.id);
        const was = m.level > 0;
        m.level = c ? +c[1] : 0;
        m.evolved = !!c?.[2];
        if (c && !was) { m.enterT = 0.8; m.wakeFx = 1; }
      }
      (g as unknown as { layout(): void }).layout();
      for (const m of g.squad) { m.x = m.targetX; m.y = CONFIG.squadY; }
    }
    // 고양이 동작 (공격 자세·필살기·맞음·딴짓·말풍선…)
    for (const c of s.c) {
      const m = g.squad.find((x) => x.def.id === c[0]);
      if (!m) continue;
      m.swing = Math.max(m.swing, +c[3]);
      m.ultT = +c[4]; m.hitT = +c[5]; m.knockT = +c[6]; m.webT = +c[7];
      m.mishap = c[8] ? { kind: c[8] as NonNullable<typeof m.mishap>['kind'], t: +c[9], dur: +c[10] || 1 } : null;
      m.speech = c[11] ? { text: String(c[11]), t: +c[12] } : null;
      m.emo = c[13] ? { id: String(c[13]), t: +c[14] } : null;
      m.stacks = +c[15] || 0;
      m.hp = (m.maxHp * +c[16]) / 100;
      this.catX.set(m.slot, +c[17]);
    }
    // 적
    const seen = new Set<number>();
    for (const [uid, k, x, y, hp, flag] of s.e) {
      seen.add(uid);
      let o = this.byUid.get(uid);
      if (!o && ENEMIES[k as EnemyKind]) {
        const e = spawnEnemy(g, k as EnemyKind, x);
        e.y = y;
        o = { e, tx: x, ty: y };
        this.byUid.set(uid, o);
      }
      if (!o) continue;
      o.tx = x; o.ty = y;
      o.e.hp = (o.e.maxHp * hp) / 100;
      (o.e as Enemy & { vsFoe?: boolean }).vsFoe = !!flag;
    }
    for (const [uid, o] of this.byUid) if (!seen.has(uid)) {
      this.byUid.delete(uid);
      o.e.dead = true;
      g.enemies = g.enemies.filter((e) => e !== o.e);
      for (let i = 0; i < 6; i++) g.particles.push({ x: o.e.x, y: o.e.y, vx: (Math.random() - 0.5) * 220, vy: (Math.random() - 0.5) * 220, t: 0, life: 0.4, color: '#ffffff', r: 3 });
    }
    // 우리 편 쥐 (상대가 보낸 쥐: 내 쪽으로 내려온다)
    const seenA = new Set<number>();
    for (const [id, k, x, y, hp, max] of s.a) {
      seenA.add(id);
      let a = this.byAlly.get(id);
      const def = ENEMIES[k as EnemyKind];
      if (!def) continue;
      if (!a) {
        const view = { uid: -id, def, x, y, baseX: x, hp: 1, maxHp: 1, atk: 0, atkTimer: 0, attacking: false, slowT: 0, slowAmt: 0, stunT: 0, hitFlash: 0, animT: Math.random() * 10, dead: false, deathT: 0, worth: 1 } as Enemy;
        a = { id, k: k as EnemyKind, x, y, hp: 1, max: 1, w: 1, p: 1, cd: 0, fighting: false, view, tx: x, ty: y };
        this.byAlly.set(id, a);
      }
      a.tx = x; a.ty = y; a.max = max || 1; a.hp = (a.max * hp) / 100;
    }
    for (const id of [...this.byAlly.keys()]) if (!seenA.has(id)) this.byAlly.delete(id);
    this.allies = [...this.byAlly.values()];
    // 탄 · 효과 · 숫자
    g.shots = s.s.map((v) => ({
      kind: v[0] as Shot['kind'], x: +v[1], y: +v[2], vx: +v[3], vy: +v[4], radius: +v[5], color: String(v[6]), style: (v[7] || undefined) as Shot['style'], spin: +v[8],
      eshot: (v[9] || undefined) as Shot['eshot'], sx: +v[10], sy: +v[11], tx: +v[12], ty: +v[13], age: +v[14], dur: +v[15] || 1, crit: !!v[16],
      dmg: 0, pierce: 0, hit: new Set<number>(), tick: 0, done: false, src: -1,
    }));
    g.fx = s.f.map((v) => {
      const pts = Array.isArray(v[12]) ? (v[12] as number[]) : null;
      return {
        kind: v[0] as Fx['kind'], x: +v[1], y: +v[2], x2: v[3] === -9999 ? undefined : +v[3], y2: v[4] === -9999 ? undefined : +v[4], r: +v[5], t: +v[6], life: +v[7] || 0.3,
        color: String(v[8]), style: (v[9] || undefined) as Fx['style'], ang: +v[10], img: v[11] ? String(v[11]) : undefined,
        pts: pts ? Array.from({ length: pts.length / 2 }, (_, i) => ({ x: pts[i * 2], y: pts[i * 2 + 1] })) : undefined,
      };
    });
    g.floats = s.fl.map((v) => ({ x: +v[0], y: +v[1], text: String(v[2]), color: String(v[3]), t: +v[4], size: +v[5] }));
  }

  /** 받은 모습 사이를 부드럽게 이어 준다 */
  tick(dt: number): void {
    const g = this.g;
    const k = 1 - Math.exp(-dt * 10);
    const edt = dt * TIME_SCALE;
    for (const o of this.byUid.values()) {
      const dx = o.tx - o.e.x, dy = o.ty - o.e.y;
      if (Math.abs(dx) + Math.abs(dy) > 160) { o.e.x = o.tx; o.e.y = o.ty; }
      else { o.e.x += dx * k; o.e.y += dy * k; }
      o.e.animT += edt;
      o.e.hitFlash = Math.max(0, o.e.hitFlash - dt);
    }
    for (const a of this.allies) {
      a.x += (a.tx - a.x) * k; a.y += (a.ty - a.y) * k;
      a.view.x = a.x; a.view.y = a.y; a.view.animT += edt;
    }
    for (const s of g.shots) { if (s.kind !== 'lob') { s.x += s.vx * edt; s.y += s.vy * edt; } else s.age = (s.age ?? 0) + edt; s.spin += edt * 8; }
    for (const f of g.fx) f.t = Math.min(f.life * 0.99, f.t + edt);
    g.fx = g.fx.filter((f) => f.t < f.life * 0.98);
    for (const f of g.floats) { f.t -= edt; f.y -= 30 * edt; }
    g.floats = g.floats.filter((f) => f.t > 0);
    for (const p of g.particles) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; }
    g.particles = g.particles.filter((p) => p.t < p.life);
    for (const m of g.squad) {
      if (m.enterT > 0) m.enterT = Math.max(0, m.enterT - dt);
      if (m.wakeFx > 0) m.wakeFx = Math.max(0, m.wakeFx - dt);
      // 공격 자세는 본 게임과 같은 빠르기로 풀린다
      m.swing = Math.max(0, m.swing - edt * 3);
      const tx = this.catX.get(m.slot);
      if (tx !== undefined) m.x += (tx - m.x) * k;
      if (m.speech) { m.speech.t -= dt; if (m.speech.t <= 0) m.speech = null; }
      if (m.emo) { m.emo.t -= dt; if (m.emo.t <= 0) m.emo = null; }
      if (m.mishap) m.mishap.t = Math.min(m.mishap.dur, m.mishap.t + edt);
    }
    g.events.length = 0;
  }
}

/** AI 연습(한 컴퓨터에서 두 진영): 쥐 넘기기 · 상대 진영 쥐 때리기를 서로 주고받는다 */
export function exchange(a: Side, b: Side): void {
  for (const x of a.out.splice(0)) b.arrive(x);
  for (const x of b.out.splice(0)) a.arrive(x);
  a.syncGhosts(b.allies); b.syncGhosts(a.allies);
  b.applyHits(a.hits.splice(0)); a.applyHits(b.hits.splice(0));
}
