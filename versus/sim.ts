// 냥냥 대결 시제품 — 전투 규칙 (방장 기기에서만 돌아간다)
// 세계 좌표: 가로 W x 세로 H. 진영 0 = 아래(방장), 진영 1 = 위(참가자).
// 각자 바리케이드 뒤에 고른 고양이 3마리. 쥐 군단을 보내 상대 바리케이드를 부수면 승리.
// 승부는 '어떤 고양이를 골랐고, 무슨 스킬을 언제 올렸는지'에서 갈리게 한다.

export const W = 450;
export const H = 800;

/** 숫자 조정은 여기서 (친구랑 해 보면서 바꾸기 쉽게 한곳에) */
export const TUNE = {
  matchTime: 210,          // 이 시간이 지나면 연장전: 수리가 멈추고 양쪽 바리케이드가 점점 빨리 무너진다
  barHp: 1000,              // 바리케이드 기본 체력
  barY: [610, 190],        // 바리케이드 위치 (아래, 위)
  catY: [700, 100],        // 고양이 줄
  catX: [105, 225, 345],
  spawnY: [585, 215],      // 쥐가 나오는 곳 (자기 바리케이드 바로 앞)
  focusRadius: 90,         // 끌어 둔 곳 근처 쥐를 먼저 노림
  resStart: 6,
  resPerSec: 1,
  resMax: 12,
  rampAt: [90, 160],       // 이 시각부터 츄르가 1.5배, 2배로 빨리 찬다
  freeWaveEvery: 10,       // 공짜 쥐가 자동으로 나오는 간격(초)
  killReward: 0.3,         // 내 쥐가 상대 쥐를 잡으면 츄르
  maxLv: 5,
  upCost: [2, 3, 4, 5],    // 1→2, 2→3, 3→4, 4→5단계 비용
};

// ── 쥐 ──
export type Kind = 'mouse' | 'shield' | 'sling';
export const KINDS: Record<Kind, { name: string; cost: number; count: number; hp: number; dmg: number; barDmg: number; cd: number; range: number; speed: number; r: number; sprite: string }> = {
  mouse: { name: '쥐돌이 x3', cost: 2, count: 3, hp: 38, dmg: 6, barDmg: 6, cd: 0.7, range: 18, speed: 48, r: 13, sprite: 'mouse' },
  shield: { name: '방패쥐', cost: 4, count: 1, hp: 170, dmg: 9, barDmg: 14, cd: 0.9, range: 20, speed: 27, r: 17, sprite: 'shieldmouse' },
  sling: { name: '새총쥐 x2', cost: 3, count: 2, hp: 32, dmg: 8, barDmg: 5, cd: 1.1, range: 95, speed: 34, r: 13, sprite: 'slingrat' },
};

// ── 고양이 (본 게임 이름·스킬 이름을 빌려 옴) ──
export type CatId = 'cheese' | 'russianblue' | 'cow' | 'bengal' | 'godeungeo' | 'samsaek' | 'persian' | 'munchkin';
export interface CatSpec {
  name: string; skill: string; role: string; desc: string; up: string;
  shoots: boolean;
  dmg?: (lv: number) => number; cd?: (lv: number) => number; range?: number;
  splash?: (lv: number) => number; slow?: (lv: number) => number;
}
export const CATS: Record<CatId, CatSpec> = {
  cheese: {
    name: '치즈', skill: '냥냥펀치', role: '연사', shoots: true, range: 220,
    desc: '가까운 쥐를 빠르게 연타', up: '공격 속도·공격력',
    dmg: (lv) => 5 + lv * 4, cd: (lv) => 0.6 - lv * 0.06,
  },
  russianblue: {
    name: '블루', skill: '깃털 낚싯대', role: '저격', shoots: true, range: 330,
    desc: '멀리서 한 마리를 강하게. 방패쥐 잡기', up: '공격력',
    dmg: (lv) => 14 + lv * 16, cd: () => 1.7,
  },
  cow: {
    name: '젖소', skill: '츄르 폭탄', role: '광역', shoots: true, range: 230,
    desc: '뭉친 쥐 떼에 펑! 쥐돌이 무리에 강함', up: '폭발 범위·공격력',
    dmg: (lv) => 4 + lv * 4.5, cd: () => 1.5, splash: (lv) => 34 + lv * 8,
  },
  bengal: {
    name: '벵이', skill: '사냥 본능', role: '둔화', shoots: true, range: 240,
    desc: '맞은 쥐가 느려짐. 우리 고양이가 더 오래 때림', up: '느려지는 정도·공격력',
    dmg: (lv) => 4 + lv * 4, cd: () => 0.8, slow: (lv) => 0.3 + lv * 0.08,
  },
  godeungeo: {
    name: '고등어', skill: '스크래처 방벽', role: '방벽', shoots: true, range: 150,
    dmg: (lv) => 6 + lv * 5, cd: () => 0.9,
    desc: '바리케이드 최대 체력↑, 받는 피해↓. 붙은 쥐를 할큄', up: '체력 +260 · 피해 -8%',
  },
  samsaek: {
    name: '삼색이', skill: '그루밍 수선', role: '수리', shoots: true, range: 190,
    dmg: (lv) => 3 + lv * 2.5, cd: () => 0.9,
    desc: '바리케이드를 계속 고침. 약하게 공격도 함', up: '초당 수리량',
  },
  persian: {
    name: '페르', skill: '골골송', role: '츄르', shoots: false,
    desc: '츄르가 더 빨리 참', up: '츄르 +7%',
  },
  munchkin: {
    name: '먼치', skill: '할퀴기 연타', role: '돌격 지휘', shoots: false,
    desc: '우리 쥐 군단이 더 세게 때림', up: '쥐 공격력 +5% · 체력 +3%',
  },
};
export const CAT_IDS = Object.keys(CATS) as CatId[];

// 지원 고양이 효과 (단계 0 = 안 고름)
const has = (s: State, side: 0 | 1, id: CatId) => { const c = s.cats.find((c) => c.side === side && c.id === id); return c ? c.lv : 0; };
export function barMax(s: State, side: 0 | 1): number { const lv = has(s, side, 'godeungeo'); return TUNE.barHp + (lv ? 260 * lv : 0); }
const barArmor = (s: State, side: 0 | 1) => { const lv = has(s, side, 'godeungeo'); return lv ? Math.min(0.55, 0.15 + 0.08 * lv) : 0; };
const barRegen = (s: State, side: 0 | 1) => { const lv = has(s, side, 'samsaek'); return lv ? 2 + lv * 5 : 0; };
const resMul = (s: State, side: 0 | 1) => { const lv = has(s, side, 'persian'); return 1 + (lv ? lv * 0.07 : 0); };
export const mobBuff = (s: State, side: 0 | 1) => { const lv = has(s, side, 'munchkin'); return 1 + (lv ? lv * 0.05 : 0); };
const mobHpBuff = (s: State, side: 0 | 1) => { const lv = has(s, side, 'munchkin'); return 1 + (lv ? lv * 0.03 : 0); };

export interface Mob { id: number; side: 0 | 1; kind: Kind; x: number; y: number; hp: number; max: number; cd: number; atk: number; slow: number; slowT: number }
export interface Cat { side: 0 | 1; i: number; id: CatId; lv: number; x: number; y: number; cd: number }
export type Fx =
  | { t: 'shot'; side: 0 | 1; x1: number; y1: number; x2: number; y2: number; age: number }
  | { t: 'boom'; side: 0 | 1; x: number; y: number; r: number; age: number }
  | { t: 'hit'; x: number; y: number; age: number };

export type Input =
  | { a: 'send'; k: Kind }
  | { a: 'focus'; x: number; y: number }
  | { a: 'unfocus' }
  | { a: 'up'; i: number };

export interface State {
  t: number;
  bar: [number, number];
  res: [number, number];
  focus: [{ x: number; y: number } | null, { x: number; y: number } | null];
  mobs: Mob[];
  cats: Cat[];
  fx: Fx[];
  nextId: number;
  nextWave: number;
  over: -1 | 0 | 1 | 2; // -1 진행 중, 0/1 이긴 진영, 2 무승부
}

export function newState(picks: [CatId[], CatId[]]): State {
  const cats: Cat[] = [];
  for (const side of [0, 1] as const) {
    picks[side].slice(0, 3).forEach((id, i) => {
      const x = side === 0 ? TUNE.catX[i] : W - TUNE.catX[i];
      cats.push({ side, i, id, lv: 1, x, y: TUNE.catY[side], cd: Math.random() * 0.5 });
    });
  }
  const s: State = {
    t: 0, bar: [0, 0], res: [TUNE.resStart, TUNE.resStart],
    focus: [null, null], mobs: [], cats, fx: [], nextId: 1, nextWave: 3, over: -1,
  };
  s.bar = [barMax(s, 0), barMax(s, 1)];
  return s;
}

export const upCost = (lv: number) => TUNE.upCost[lv - 1] ?? 99;

function addMob(s: State, side: 0 | 1, kind: Kind): void {
  const k = KINDS[kind];
  const hp = k.hp * mobHpBuff(s, side);
  const x = 50 + Math.random() * (W - 100);
  const y = TUNE.spawnY[side] + (Math.random() - 0.5) * 16;
  s.mobs.push({ id: s.nextId++, side, kind, x, y, hp, max: hp, cd: 0.3, atk: 0, slow: 0, slowT: 0 });
}

export function applyInput(s: State, side: 0 | 1, inp: Input): void {
  if (s.over !== -1) return;
  if (inp.a === 'send') {
    const k = KINDS[inp.k];
    if (!k || s.res[side] < k.cost) return;
    s.res[side] -= k.cost;
    for (let n = 0; n < k.count; n++) addMob(s, side, inp.k);
  } else if (inp.a === 'focus') {
    s.focus[side] = { x: Math.max(0, Math.min(W, inp.x)), y: Math.max(0, Math.min(H, inp.y)) };
  } else if (inp.a === 'unfocus') {
    s.focus[side] = null;
  } else if (inp.a === 'up') {
    const c = s.cats.find((c) => c.side === side && c.i === inp.i);
    if (!c || c.lv >= TUNE.maxLv) return;
    const cost = upCost(c.lv);
    if (s.res[side] < cost) return;
    s.res[side] -= cost;
    const before = barMax(s, side);
    c.lv++;
    // 고등어: 최대 체력이 늘어난 만큼 지금 체력도
    s.bar[side] += barMax(s, side) - before;
  }
}

export const rampMul = (t: number) => (t >= TUNE.rampAt[1] ? 2 : t >= TUNE.rampAt[0] ? 1.5 : 1);
const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

export function step(s: State, dt: number): void {
  if (s.over !== -1) return;
  s.t += dt;
  const ramp = rampMul(s.t);
  for (const side of [0, 1] as const) {
    s.res[side] = Math.min(TUNE.resMax, s.res[side] + TUNE.resPerSec * ramp * resMul(s, side) * dt);
    if (s.t < TUNE.matchTime) s.bar[side] = Math.min(barMax(s, side), s.bar[side] + barRegen(s, side) * dt);
    else s.bar[side] -= TUNE.barHp * 0.012 * (1 + (s.t - TUNE.matchTime) / 10) * dt;
  }

  // 공짜 쥐
  s.nextWave -= dt;
  if (s.nextWave <= 0) {
    s.nextWave = TUNE.freeWaveEvery;
    for (const side of [0, 1] as const) { addMob(s, side, 'mouse'); addMob(s, side, 'mouse'); }
  }

  // 쥐: 가까운 상대 쥐와 싸우고, 없으면 상대 바리케이드로
  for (const m of s.mobs) {
    const k = KINDS[m.kind];
    const buff = mobBuff(s, m.side);
    m.cd -= dt;
    m.atk = Math.max(0, m.atk - dt);
    if (m.slowT > 0) { m.slowT -= dt; if (m.slowT <= 0) m.slow = 0; }
    const dir = m.side === 0 ? -1 : 1;
    let target: Mob | null = null;
    let td = 1e9;
    for (const o of s.mobs) {
      if (o.side === m.side || o.hp <= 0) continue;
      if ((o.y - m.y) * dir < -25) continue; // 앞쪽(또는 바로 옆) 상대만
      const d = dist(m, o);
      if (d < td && d < 140) { td = d; target = o; }
    }
    const foe = m.side === 0 ? 1 : 0;
    const barY = TUNE.barY[foe];
    const atBar = m.side === 0 ? m.y <= barY + 14 : m.y >= barY - 14;
    if (target && td <= k.range + KINDS[target.kind].r) {
      if (m.cd <= 0) {
        const dmg = k.dmg * buff;
        target.hp -= dmg;
        if (target.hp <= 0 && target.hp + dmg > 0) s.res[m.side] = Math.min(TUNE.resMax, s.res[m.side] + TUNE.killReward);
        m.cd = k.cd; m.atk = 0.18;
        if (k.range > 40) s.fx.push({ t: 'shot', side: m.side, x1: m.x, y1: m.y, x2: target.x, y2: target.y, age: 0 });
      }
    } else if (atBar || (k.range > 40 && Math.abs(m.y - barY) <= k.range)) {
      // 바리케이드에 닿았거나 (새총쥐는) 사거리 안: 바리케이드를 친다
      if (m.cd <= 0) {
        s.bar[foe] -= k.barDmg * buff * (1 - barArmor(s, foe));
        m.cd = k.cd; m.atk = 0.18;
        s.fx.push({ t: 'hit', x: m.x, y: barY, age: 0 });
      }
    } else {
      let vx = 0, vy = dir;
      if (target) { vx = (target.x - m.x) / td; vy = (target.y - m.y) / td; }
      const sp = k.speed * (1 - m.slow);
      m.x += vx * sp * dt;
      m.y += vy * sp * dt;
    }
    // 자기 바리케이드 뒤로는 못 가고, 상대 바리케이드를 넘지 못한다
    m.y = Math.max(TUNE.barY[1] + 6, Math.min(TUNE.barY[0] - 6, m.y));
  }

  // 겹치지 않게 살짝 밀기
  for (let i = 0; i < s.mobs.length; i++) for (let j = i + 1; j < s.mobs.length; j++) {
    const a = s.mobs[i], b = s.mobs[j];
    const min = KINDS[a.kind].r + KINDS[b.kind].r - 6;
    const dx = b.x - a.x, dy = b.y - a.y;
    const d = Math.hypot(dx, dy) || 0.01;
    if (d < min) {
      const p = (min - d) / 2;
      const ky = a.side === b.side ? 1 : 0.2;
      a.x -= (dx / d) * p; a.y -= (dy / d) * p * ky;
      b.x += (dx / d) * p; b.y += (dy / d) * p * ky;
    }
  }
  for (const m of s.mobs) m.x = Math.max(16, Math.min(W - 16, m.x));

  // 고양이: 상대 쥐만 쏜다. 끌어 둔 곳 근처가 먼저, 없으면 우리 바리케이드에 가장 가까운 쥐
  for (const c of s.cats) {
    const spec = CATS[c.id];
    if (!spec.shoots) continue;
    c.cd -= dt;
    if (c.cd > 0) continue;
    const f = s.focus[c.side];
    const range = spec.range ?? 220;
    let best: Mob | null = null;
    let score = 1e9;
    for (const m of s.mobs) {
      if (m.side === c.side || m.hp <= 0 || dist(c, m) > range) continue;
      let sc = Math.abs(m.y - TUNE.barY[c.side]);
      if (c.id === 'russianblue') sc -= m.hp * 2; // 저격: 튼튼한 쥐부터
      if (f && dist(f, m) < TUNE.focusRadius) sc -= 10000;
      if (sc < score) { score = sc; best = m; }
    }
    if (!best) continue;
    const dmg = spec.dmg!(c.lv);
    c.cd = spec.cd!(c.lv);
    s.fx.push({ t: 'shot', side: c.side, x1: c.x, y1: c.y, x2: best.x, y2: best.y, age: 0 });
    if (spec.splash) {
      const r = spec.splash(c.lv);
      for (const m of s.mobs) if (m.side !== c.side && dist(m, best) < r) m.hp -= dmg;
      s.fx.push({ t: 'boom', side: c.side, x: best.x, y: best.y, r, age: 0 });
    } else best.hp -= dmg;
    if (spec.slow) { best.slow = Math.max(best.slow, spec.slow(c.lv)); best.slowT = 1.6; }
  }

  s.mobs = s.mobs.filter((m) => m.hp > 0);
  for (const e of s.fx) e.age += dt;
  s.fx = s.fx.filter((e) => e.age < (e.t === 'boom' ? 0.4 : 0.25));

  if (s.bar[0] <= 0 || s.bar[1] <= 0) {
    // 같은 순간에 둘 다 무너지면 덜 부서진 쪽 승
    s.over = s.bar[0] <= 0 && s.bar[1] <= 0 ? (s.bar[0] === s.bar[1] ? 2 : s.bar[0] > s.bar[1] ? 0 : 1) : s.bar[0] <= 0 ? 1 : 0;
  }
  s.bar = [Math.max(0, s.bar[0]), Math.max(0, s.bar[1])];
}

/** 혼자 연습용 상대. upBias: 스킬 올리기를 얼마나 좋아하는지 (0~1) */
export function botThink(s: State, side: 0 | 1, mem: { next: number; upBias?: number }): Input[] {
  const out: Input[] = [];
  if (s.t < mem.next) return out;
  mem.next = s.t + 0.8 + Math.random() * 1.2;
  const foes = s.mobs.filter((m) => m.side !== side);
  let near: Mob | null = null;
  for (const m of foes) if (!near || Math.abs(m.y - TUNE.barY[side]) < Math.abs(near.y - TUNE.barY[side])) near = m;
  out.push(near ? { a: 'focus', x: near.x, y: near.y } : { a: 'unfocus' });
  let r = s.res[side];
  const bias = mem.upBias ?? 0.35;
  for (let n = 0; n < 4; n++) {
    const mine = s.cats.filter((c) => c.side === side && c.lv < TUNE.maxLv);
    const cheapest = mine.sort((a, b) => a.lv - b.lv)[0];
    const roll = Math.random();
    if (cheapest && r >= upCost(cheapest.lv) && roll < bias) { out.push({ a: 'up', i: cheapest.i }); r -= upCost(cheapest.lv); }
    else if (r >= 4 && roll < bias + 0.25) { out.push({ a: 'send', k: 'shield' }); r -= 4; }
    else if (r >= 3 && roll < bias + 0.45) { out.push({ a: 'send', k: 'sling' }); r -= 3; }
    else if (r >= 2) { out.push({ a: 'send', k: 'mouse' }); r -= 2; }
    else break;
    if (r < 3 && Math.random() < 0.5) break;
  }
  return out;
}

// ── 네트워크로 보낼 짧은 형태 ──
export interface Snap {
  t: number; b: [number, number]; bm: [number, number]; r: [number, number]; o: number;
  m: number[];  // id, side, kind(0~2), x, y, hp%, 공격중, 느려짐
  c: number[];  // 고양이 6마리 단계
  k: CatId[];   // 고양이 6마리 종류
  f: number[];  // fx: type(0 shot,1 boom,2 hit), side, x1, y1, x2, y2 (boom이면 x2 = 반지름)
}
const KIND_I: Kind[] = ['mouse', 'shield', 'sling'];

export function toSnap(s: State): Snap {
  const m: number[] = [];
  for (const x of s.mobs) m.push(x.id, x.side, KIND_I.indexOf(x.kind), Math.round(x.x), Math.round(x.y), Math.round((x.hp / x.max) * 100), x.atk > 0 ? 1 : 0, x.slow > 0 ? 1 : 0);
  const f: number[] = [];
  // 새로 생긴 효과만 (0.1초마다 보내니 같은 효과가 두 번 가지 않게)
  for (const e of s.fx) {
    if (e.age >= 0.1) continue;
    if (e.t === 'shot') f.push(0, e.side, Math.round(e.x1), Math.round(e.y1), Math.round(e.x2), Math.round(e.y2));
    else if (e.t === 'boom') f.push(1, e.side, Math.round(e.x), Math.round(e.y), Math.round(e.r), 0);
    else f.push(2, 0, Math.round(e.x), Math.round(e.y), 0, 0);
  }
  return {
    t: Math.round(s.t * 10) / 10, b: [Math.ceil(s.bar[0]), Math.ceil(s.bar[1])], bm: [barMax(s, 0), barMax(s, 1)],
    r: [Math.round(s.res[0] * 10) / 10, Math.round(s.res[1] * 10) / 10], o: s.over,
    m, c: s.cats.map((c) => c.lv), k: s.cats.map((c) => c.id), f,
  };
}

export interface ViewMob { id: number; side: 0 | 1; kind: Kind; x: number; y: number; hpPct: number; atk: boolean; slow: boolean }
export function snapMobs(sn: Snap): ViewMob[] {
  const out: ViewMob[] = [];
  for (let i = 0; i < sn.m.length; i += 8) out.push({ id: sn.m[i], side: sn.m[i + 1] as 0 | 1, kind: KIND_I[sn.m[i + 2]], x: sn.m[i + 3], y: sn.m[i + 4], hpPct: sn.m[i + 5], atk: !!sn.m[i + 6], slow: !!sn.m[i + 7] });
  return out;
}
export function snapFx(sn: Snap): Fx[] {
  const out: Fx[] = [];
  for (let i = 0; i < sn.f.length; i += 6) {
    const [t, side, a, b, c, d] = sn.f.slice(i, i + 6);
    if (t === 0) out.push({ t: 'shot', side: side as 0 | 1, x1: a, y1: b, x2: c, y2: d, age: 0 });
    else if (t === 1) out.push({ t: 'boom', side: side as 0 | 1, x: a, y: b, r: c, age: 0 });
    else out.push({ t: 'hit', x: a, y: b, age: 0 });
  }
  return out;
}
