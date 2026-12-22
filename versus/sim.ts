// 냥냥 대결 시제품 — 전투 규칙 (방장 기기에서만 돌아간다)
// 세계 좌표: 가로 W x 세로 H. 진영 0 = 아래(방장), 진영 1 = 위(참가자).
// 몹은 상대 진영 쪽으로 걸어가며 만나는 상대 몹과 싸우고, 진영에 닿으면 진영을 때린다.
// 고양이는 자기 진영 앞에 서서 '상대 몹'만 쏜다.

export const W = 450;
export const H = 800;

/** 숫자 조정은 여기서 (친구랑 해 보면서 바꾸기 쉽게 한곳에) */
export const TUNE = {
  matchTime: 180,          // 한 판 길이(초). 끝나면 진영 체력이 많은 쪽 승
  baseHp: 400,
  baseY: [770, 30],        // 진영 위치 (아래, 위)
  catY: [705, 95],         // 고양이 줄 위치
  catX: [105, 225, 345],
  catRange: 220,
  catDmg: 6,
  catCd: 0.6,
  catUpgrade: 0.2,         // 강화 1단계마다 공격력 +20%
  catMaxLv: 5,
  ultDmg: 70,
  ultRadius: 75,
  ultCd: 14,
  focusRadius: 90,         // 손가락 근처 몹을 먼저 노림
  resStart: 5,
  resPerSec: 1,
  resMax: 10,
  freeWaveEvery: 9,        // 공짜 몹이 자동으로 나오는 간격(초)
  freeWave: ['mouse', 'mouse'] as Kind[],
  upgradeCost: 5,
  rampAt: [60, 120],
  killReward: 0.4,
  catHp: 160,              // 쥐가 고양이 줄까지 오면 고양이를 때린다. 쓰러지면 catDown초 뒤 다시 일어남
  catDown: 10,
  siege: 1.2,              // 가운데 선을 더 깊이 밀고 들어간 쪽이 그 차이 x siege 만큼 매초 상대 진영을 깎는다         // 내 몹이 상대 몹을 잡으면 츄르 (이기는 쪽이 더 밀고 나가게)        // 이 시각부터 츄르가 1.5배, 2배로 빨리 찬다
};

export type Kind = 'mouse' | 'shield' | 'sling';
export const KINDS: Record<Kind, { name: string; cost: number; count: number; hp: number; dmg: number; cd: number; range: number; speed: number; r: number; sprite: string }> = {
  mouse: { name: '쥐돌이 x3', cost: 2, count: 3, hp: 38, dmg: 6, cd: 0.7, range: 18, speed: 46, r: 13, sprite: 'mouse' },
  shield: { name: '방패쥐', cost: 4, count: 1, hp: 160, dmg: 9, cd: 0.9, range: 20, speed: 26, r: 17, sprite: 'shieldmouse' },
  sling: { name: '새총쥐 x2', cost: 3, count: 2, hp: 32, dmg: 8, cd: 1.1, range: 95, speed: 34, r: 13, sprite: 'slingrat' },
};

export interface Mob { id: number; side: 0 | 1; kind: Kind; x: number; y: number; hp: number; cd: number; atk: number }
export interface Cat { side: 0 | 1; i: number; x: number; y: number; cd: number; ult: number; hp: number; down: number }
export type Fx =
  | { t: 'shot'; side: 0 | 1; x1: number; y1: number; x2: number; y2: number; age: number }
  | { t: 'boom'; side: 0 | 1; x: number; y: number; age: number }
  | { t: 'hit'; x: number; y: number; age: number };

export type Input =
  | { a: 'send'; k: Kind }
  | { a: 'focus'; x: number; y: number }
  | { a: 'unfocus' }
  | { a: 'ult'; i: number }
  | { a: 'up' };

export interface State {
  t: number;
  base: [number, number];
  res: [number, number];
  lv: [number, number];
  focus: [{ x: number; y: number } | null, { x: number; y: number } | null];
  mobs: Mob[];
  cats: Cat[];
  fx: Fx[];
  nextId: number;
  nextWave: number;
  over: -1 | 0 | 1 | 2; // -1 진행 중, 0/1 이긴 진영, 2 무승부
  push: [number, number]; // 가운데 선을 넘어간 정도 (시간이 끝났는데 진영 체력이 같으면 이걸로 승부)
}

export function newState(): State {
  const cats: Cat[] = [];
  for (const side of [0, 1] as const) {
    TUNE.catX.forEach((x, i) => cats.push({ side, i, x: side === 0 ? x : W - x, y: TUNE.catY[side], cd: Math.random() * 0.5, ult: 4, hp: TUNE.catHp, down: 0 }));
  }
  return {
    t: 0, base: [TUNE.baseHp, TUNE.baseHp], res: [TUNE.resStart, TUNE.resStart], lv: [0, 0],
    focus: [null, null], mobs: [], cats, fx: [], nextId: 1, nextWave: 3, over: -1, push: [0, 0],
  };
}

function spawn(s: State, side: 0 | 1, kind: Kind): void {
  const k = KINDS[kind];
  for (let n = 0; n < k.count; n++) {
    const x = 60 + Math.random() * (W - 120);
    const y = TUNE.baseY[side] + (side === 0 ? -30 : 30) + (Math.random() - 0.5) * 16;
    s.mobs.push({ id: s.nextId++, side, kind, x, y, hp: k.hp, cd: 0.3, atk: 0 });
  }
}

export function applyInput(s: State, side: 0 | 1, inp: Input): void {
  if (s.over !== -1) return;
  if (inp.a === 'send') {
    const k = KINDS[inp.k];
    if (!k || s.res[side] < k.cost) return;
    s.res[side] -= k.cost;
    spawn(s, side, inp.k);
  } else if (inp.a === 'focus') {
    s.focus[side] = { x: Math.max(0, Math.min(W, inp.x)), y: Math.max(0, Math.min(H, inp.y)) };
  } else if (inp.a === 'unfocus') {
    s.focus[side] = null;
  } else if (inp.a === 'ult') {
    const c = s.cats.find((c) => c.side === side && c.i === inp.i);
    if (!c || c.ult > 0 || c.down > 0) return;
    // 궁극기: 이 고양이 사거리 안에서 상대 몹이 가장 많이 모인 곳에 펑
    const foes = s.mobs.filter((m) => m.side !== side && dist(c, m) < TUNE.catRange * 1.15);
    if (!foes.length) return;
    let best = foes[0], bestN = 0;
    for (const f of foes) {
      const n = foes.filter((g) => dist(f, g) < TUNE.ultRadius).length;
      if (n > bestN) { best = f; bestN = n; }
    }
    c.ult = TUNE.ultCd;
    const dmg = TUNE.ultDmg * (1 + TUNE.catUpgrade * s.lv[side]);
    for (const f of foes) if (dist(best, f) < TUNE.ultRadius) f.hp -= dmg;
    s.fx.push({ t: 'boom', side, x: best.x, y: best.y, age: 0 });
  } else if (inp.a === 'up') {
    if (s.lv[side] >= TUNE.catMaxLv || s.res[side] < TUNE.upgradeCost) return;
    s.res[side] -= TUNE.upgradeCost;
    s.lv[side]++;
  }
}

export const rampMul = (t: number) => (t >= TUNE.rampAt[1] ? 2 : t >= TUNE.rampAt[0] ? 1.5 : 1);

const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

export function step(s: State, dt: number): void {
  if (s.over !== -1) return;
  s.t += dt;
  const rate = TUNE.resPerSec * rampMul(s.t);
  for (const side of [0, 1] as const) s.res[side] = Math.min(TUNE.resMax, s.res[side] + rate * dt);

  // 공짜 몹
  s.nextWave -= dt;
  if (s.nextWave <= 0) {
    s.nextWave = TUNE.freeWaveEvery;
    for (const side of [0, 1] as const) for (const k of TUNE.freeWave) {
      const kk = KINDS[k];
      const x = 60 + Math.random() * (W - 120);
      s.mobs.push({ id: s.nextId++, side, kind: k, x, y: TUNE.baseY[side] + (side === 0 ? -30 : 30), hp: kk.hp, cd: 0.3, atk: 0 });
    }
  }

  // 몹: 가장 가까운 상대 몹을 향해 / 없으면 상대 진영으로
  for (const m of s.mobs) {
    const k = KINDS[m.kind];
    m.cd -= dt;
    m.atk = Math.max(0, m.atk - dt);
    const dir = m.side === 0 ? -1 : 1;
    let target: Mob | null = null;
    let td = 1e9;
    for (const o of s.mobs) {
      if (o.side === m.side || o.hp <= 0) continue;
      // 앞쪽(또는 바로 옆) 상대만 본다
      if ((o.y - m.y) * dir < -25) continue;
      const d = dist(m, o);
      if (d < td && d < 140) { td = d; target = o; }
    }
    const enemyBaseY = TUNE.baseY[m.side === 0 ? 1 : 0];
    // 상대 고양이 줄 근처까지 왔으면, 서 있는 고양이부터 노린다
    let catT: Cat | null = null;
    if (!target || td > k.range + KINDS[target.kind].r) {
      const catLine = TUNE.catY[m.side === 0 ? 1 : 0];
      if (Math.abs(m.y - catLine) < 110) {
        let cd2 = 1e9;
        for (const c of s.cats) if (c.side !== m.side && c.down <= 0) { const d = dist(m, c); if (d < cd2) { cd2 = d; catT = c; } }
        if (catT && cd2 <= k.range + 22) {
          if (m.cd <= 0) {
            catT.hp -= k.dmg;
            if (catT.hp <= 0) { catT.down = TUNE.catDown; catT.hp = 0; s.fx.push({ t: 'boom', side: m.side, x: catT.x, y: catT.y, age: 0 }); }
            m.cd = k.cd; m.atk = 0.18;
            if (k.range > 40) s.fx.push({ t: 'shot', side: m.side, x1: m.x, y1: m.y, x2: catT.x, y2: catT.y, age: 0 });
          }
          continue;
        }
        if (catT) { target = null; td = cd2; }
      }
    }
    if (target && td <= k.range + KINDS[target.kind].r) {
      if (m.cd <= 0) {
        target.hp -= k.dmg;
        if (target.hp <= 0 && target.hp + k.dmg > 0) s.res[m.side] = Math.min(TUNE.resMax, s.res[m.side] + TUNE.killReward);
        m.cd = k.cd;
        m.atk = 0.18;
        if (k.range > 40) s.fx.push({ t: 'shot', side: m.side, x1: m.x, y1: m.y, x2: target.x, y2: target.y, age: 0 });
      }
    } else if (Math.abs(m.y - enemyBaseY) <= 26) {
      // 상대 진영 도착: 진영을 때린다
      if (m.cd <= 0) {
        s.base[m.side === 0 ? 1 : 0] -= k.dmg;
        m.cd = k.cd;
        m.atk = 0.18;
        s.fx.push({ t: 'hit', x: m.x, y: enemyBaseY, age: 0 });
      }
    } else {
      let vx = 0, vy = dir;
      if (target) { vx = (target.x - m.x) / td; vy = (target.y - m.y) / td; }
      else if (catT) { vx = (catT.x - m.x) / td; vy = (catT.y - m.y) / td; }
      m.x += vx * k.speed * dt;
      m.y += vy * k.speed * dt;
      m.y = Math.max(TUNE.baseY[1] + 20, Math.min(TUNE.baseY[0] - 20, m.y));
    }
  }

  // 몹끼리 겹치지 않게 살짝 밀기
  for (let i = 0; i < s.mobs.length; i++) for (let j = i + 1; j < s.mobs.length; j++) {
    const a = s.mobs[i], b = s.mobs[j];
    const min = KINDS[a.kind].r + KINDS[b.kind].r - 6;
    const dx = b.x - a.x, dy = b.y - a.y;
    const d = Math.hypot(dx, dy) || 0.01;
    if (d < min) {
      const p = (min - d) / 2;
      a.x -= (dx / d) * p; a.y -= (dy / d) * p * (a.side === b.side ? 1 : 0.2);
      b.x += (dx / d) * p; b.y += (dy / d) * p * (a.side === b.side ? 1 : 0.2);
    }
  }
  for (const m of s.mobs) m.x = Math.max(16, Math.min(W - 16, m.x));

  // 고양이: 상대 몹만 쏜다. 손가락 근처가 먼저, 없으면 진영에 가장 가까운 몹
  for (const c of s.cats) {
    if (c.down > 0) { c.down -= dt; if (c.down <= 0) { c.down = 0; c.hp = TUNE.catHp; } continue; }
    c.cd -= dt;
    c.ult = Math.max(0, c.ult - dt);
    if (c.cd > 0) continue;
    const f = s.focus[c.side];
    let best: Mob | null = null;
    let score = 1e9;
    for (const m of s.mobs) {
      if (m.side === c.side || m.hp <= 0 || dist(c, m) > TUNE.catRange) continue;
      let sc = Math.abs(m.y - TUNE.baseY[c.side]);
      if (f && dist(f, m) < TUNE.focusRadius) sc -= 10000;
      if (sc < score) { score = sc; best = m; }
    }
    if (best) {
      best.hp -= TUNE.catDmg * (1 + TUNE.catUpgrade * s.lv[c.side]);
      c.cd = TUNE.catCd;
      s.fx.push({ t: 'shot', side: c.side, x1: c.x, y1: c.y, x2: best.x, y2: best.y, age: 0 });
    }
  }

  s.mobs = s.mobs.filter((m) => m.hp > 0);
  for (const e of s.fx) e.age += dt;
  s.fx = s.fx.filter((e) => e.age < (e.t === 'boom' ? 0.5 : 0.25));

  // 가운데 선 너머로 밀고 들어간 정도 (몹 수 x 깊이)
  s.push = [0, 0];
  for (const m of s.mobs) {
    const deep = m.side === 0 ? H / 2 - m.y : m.y - H / 2;
    if (deep > 0) s.push[m.side] += deep / 100;
  }
  // 밀고 있는 쪽이 상대 진영을 조금씩 깎는다 (전선이 곧 점수)
  const pd = s.push[0] - s.push[1];
  if (pd > 0) s.base[1] -= pd * TUNE.siege * dt;
  else if (pd < 0) s.base[0] -= -pd * TUNE.siege * dt;
  if (s.base[0] <= 0 || s.base[1] <= 0) s.over = s.base[0] <= 0 && s.base[1] <= 0 ? 2 : s.base[0] <= 0 ? 1 : 0;
  else if (s.t >= TUNE.matchTime) {
    const d = Math.round(s.base[0]) - Math.round(s.base[1]);
    const p = s.push[0] - s.push[1];
    s.over = d > 0 ? 0 : d < 0 ? 1 : Math.abs(p) < 0.05 ? 2 : p > 0 ? 0 : 1;
  }
  s.base = [Math.max(0, s.base[0]), Math.max(0, s.base[1])];
}

/** 혼자 연습용 상대 */
export function botThink(s: State, side: 0 | 1, mem: { next: number }): Input[] {
  const out: Input[] = [];
  if (s.t < mem.next) return out;
  mem.next = s.t + 0.8 + Math.random() * 1.4;
  const foes = s.mobs.filter((m) => m.side !== side);
  // 가장 앞까지 온 상대 몹에 손가락
  let near: Mob | null = null;
  for (const m of foes) if (!near || Math.abs(m.y - TUNE.baseY[side]) < Math.abs(near.y - TUNE.baseY[side])) near = m;
  out.push(near ? { a: 'focus', x: near.x, y: near.y } : { a: 'unfocus' });
  const cluster = foes.filter((m) => near && dist(m, near) < TUNE.ultRadius).length;
  if (cluster >= 3) for (const c of s.cats) if (c.side === side && c.ult <= 0 && c.down <= 0) { out.push({ a: 'ult', i: c.i }); break; }
  // 가진 츄르를 (조금 남기고) 쓴다
  let r = s.res[side];
  for (let n = 0; n < 4; n++) {
    const roll = Math.random();
    if (r >= TUNE.upgradeCost && s.lv[side] < 3 && roll < 0.15) { out.push({ a: 'up' }); r -= TUNE.upgradeCost; }
    else if (r >= 4 && roll < 0.45) { out.push({ a: 'send', k: 'shield' }); r -= 4; }
    else if (r >= 3 && roll < 0.7) { out.push({ a: 'send', k: 'sling' }); r -= 3; }
    else if (r >= 2) { out.push({ a: 'send', k: 'mouse' }); r -= 2; }
    else break;
    if (r < 3 && Math.random() < 0.5) break;
  }
  return out;
}

// ── 네트워크로 보낼 짧은 형태 ──
export interface Snap {
  t: number; b: [number, number]; r: [number, number]; lv: [number, number]; o: number; p: [number, number];
  m: number[];  // id, side, kind(0~2), x, y, hp%
  c: number[];  // 고양이 6마리: ult 남은 초, 체력%, 기절 남은 초
  f: number[];  // fx: type(0 shot,1 boom,2 hit), side, x1, y1, x2, y2
}
const KIND_I: Kind[] = ['mouse', 'shield', 'sling'];

export function toSnap(s: State): Snap {
  const m: number[] = [];
  for (const x of s.mobs) m.push(x.id, x.side, KIND_I.indexOf(x.kind), Math.round(x.x), Math.round(x.y), Math.round((x.hp / KINDS[x.kind].hp) * 100), x.atk > 0 ? 1 : 0);
  const f: number[] = [];
  // 새로 생긴 효과만 (0.1초마다 보내니 같은 효과가 두 번 가지 않게)
  for (const e of s.fx) {
    if (e.age >= 0.1) continue;
    if (e.t === 'shot') f.push(0, e.side, Math.round(e.x1), Math.round(e.y1), Math.round(e.x2), Math.round(e.y2));
    else if (e.t === 'boom') f.push(1, e.side, Math.round(e.x), Math.round(e.y), 0, 0);
    else f.push(2, 0, Math.round(e.x), Math.round(e.y), 0, 0);
  }
  return {
    t: Math.round(s.t * 10) / 10, b: [Math.ceil(s.base[0]), Math.ceil(s.base[1])],
    r: [Math.round(s.res[0] * 10) / 10, Math.round(s.res[1] * 10) / 10], lv: [...s.lv] as [number, number], o: s.over, p: [Math.round(s.push[0] * 10) / 10, Math.round(s.push[1] * 10) / 10],
    m, c: s.cats.flatMap((c) => [Math.ceil(c.ult), Math.round((c.hp / TUNE.catHp) * 100), Math.ceil(c.down)]), f,
  };
}

export interface ViewMob { id: number; side: 0 | 1; kind: Kind; x: number; y: number; hpPct: number; atk: boolean }
export function snapMobs(sn: Snap): ViewMob[] {
  const out: ViewMob[] = [];
  for (let i = 0; i < sn.m.length; i += 7) out.push({ id: sn.m[i], side: sn.m[i + 1] as 0 | 1, kind: KIND_I[sn.m[i + 2]], x: sn.m[i + 3], y: sn.m[i + 4], hpPct: sn.m[i + 5], atk: !!sn.m[i + 6] });
  return out;
}
export function snapFx(sn: Snap): Fx[] {
  const out: Fx[] = [];
  for (let i = 0; i < sn.f.length; i += 6) {
    const [t, side, a, b, c, d] = sn.f.slice(i, i + 6);
    if (t === 0) out.push({ t: 'shot', side: side as 0 | 1, x1: a, y1: b, x2: c, y2: d, age: 0 });
    else if (t === 1) out.push({ t: 'boom', side: side as 0 | 1, x: a, y: b, age: 0 });
    else out.push({ t: 'hit', x: a, y: b, age: 0 });
  }
  return out;
}
