// 고양이별 전투 스킬. 전투 중 NEW 카드로 합류한 뒤, 갈래형 강화 카드로 키운다.
export type WeaponKind =
  | 'bolt'      // 가장 앞의 적에게 투사체
  | 'guard'     // 바리케이드 피해 감소 + 반격
  | 'dash'      // 적이 많은 줄로 돌진
  | 'roll'      // 굴러가며 지속 피해
  | 'snipe'     // 체력 높은 적 저격
  | 'heal'      // 바리케이드 수리
  | 'frost'     // 장판 (감속 + 지속 피해)
  | 'quake'     // 바리케이드 앞 충격파
  | 'aura'      // 전체 공격력 증가
  | 'slam'      // 몰린 곳 내려찍기
  | 'beam'      // 세로줄 광선
  | 'lob'       // 포물선 폭탄
  | 'chain'     // 적 사이를 튀는 연쇄 피해
  | 'pounce'    // 덮치기 + 처형
  | 'boomerang' // 갔다가 돌아오는 투사체
  | 'barrier'   // 바리케이드 보호막
  | 'spray'     // 부채꼴 물줄기 + 밀쳐내기
  | 'mine'      // 바닥 덫
  | 'mimic'     // 직전에 공격한 동료 스킬 따라 쓰기
  | 'shred'     // 방어력 없애기
  | 'antiair'   // 나는 적 우선 + 추가 피해
  | 'fear'      // 겁줘서 뒤로 도망
  | 'vortex'    // 빨아들인 뒤 터뜨리기
  | 'fortune'   // 금화: 처치 시 코인
  | 'sleep'     // 화면 전체 재우기
  | 'random'    // 무작위 효과
  | 'wind'      // 한 줄 밀어내기
  | 'weaken'    // 적 공격력 낮추기
  | 'burn'      // 바리케이드 앞 가로 장판
  | 'bite'      // 최대 체력 비례 피해
  | 'split'     // 맞으면 갈라지는 투사체
  | 'mark'      // 표식: 받는 피해 증가
  | 'pop'       // 붙인 뒤 처치되면 폭발
  | 'sweep'     // 벽 앞 휩쓸기 (가까울수록 강함)
  | 'summon'    // 새끼 고양이 출동
  | 'drop'      // 여기저기 떨어뜨리기
  | 'haste'     // 동료 다음 공격 앞당기기
  | 'stack';    // 처치할수록 강해짐

export interface WeaponParams {
  interval: number;
  dmg: number;
  count?: number;
  pierce?: number;
  radius?: number;
  width?: number;
  crit?: number;
  critMul?: number;
  slow?: number;
  stun?: number;
  knock?: number;
  range?: number;
  reduce?: number;
  thorns?: number;
  repair?: number;
  buff?: number;
  speed?: number;
  jumps?: number;
  execute?: number;
  shield?: number;
  cone?: number;
  /** 효과 지속(초) */
  dur?: number;
  /** 최대 체력 비례 피해 비율 */
  pct?: number;
  /** 표식·재운 적 추가 피해 비율 */
  mark?: number;
  /** 적 공격력 감소 비율 */
  weak?: number;
  /** 갈라지는 조각 수 */
  split?: number;
  /** 처치 1번마다 공격력 증가 / 최대 횟수 */
  stack?: number;
  /** 금화 처치 시 추가 코인 */
  coin?: number;
}

export type WeaponFx =
  | 'paw' | 'scratchpost' | 'yarn' | 'scratch' | 'wheel' | 'bell' | 'groom'
  | 'feather' | 'butt' | 'claws' | 'notes' | 'bigpaw' | 'laser'
  | 'churu' | 'zap' | 'pounce' | 'mousetoy' | 'cushion' | 'water' | 'hairball'
  | 'shadow' | 'file' | 'swatter' | 'howl' | 'whirl' | 'coin' | 'sheep' | 'jack' | 'dryer' | 'sand'
  | 'blanket' | 'chomp' | 'kibble' | 'pawstamp' | 'bubble' | 'tail' | 'whistle' | 'cup' | 'bowl' | 'mane';

/** 갈래형 강화: add는 더하고 mul은 곱한다. max번까지 고를 수 있다 */
export interface ModDef {
  id: string;
  name: string;
  desc: string;
  max: number;
  add?: Partial<WeaponParams>;
  mul?: Partial<WeaponParams>;
  /** 진화(★) 이 단계 이상이어야 전투 카드에 나온다 */
  star?: number;
}

export interface WeaponDef {
  kind: WeaponKind;
  fx: WeaponFx;
  icon: string;
  color: string;
  base: WeaponParams;
  intro: string;
  mods: ModDef[];
}

const m = (id: string, name: string, desc: string, max: number, add?: Partial<WeaponParams>, mul?: Partial<WeaponParams>): ModDef => ({ id, name, desc, max, add, mul });

export const WEAPONS: Record<string, WeaponDef> = {
  cheese: {
    kind: 'bolt', fx: 'paw', icon: '🐾', color: '#ffb347',
    base: { interval: 0.55, dmg: 1.5, count: 1, speed: 720 },
    intro: '가장 가까운 적에게 말랑한 젤리 냥냥펀치를 날린다.',
    mods: [
      m('multi', '펀치 연타', '펀치 수 +1, 펀치 피해 -15%', 2, { count: 1 }, { dmg: 0.85 }),
      m('power', '젤리 강화', '냥냥펀치 피해 +35%', 2, undefined, { dmg: 1.35 }),
      m('rapid', '꾹꾹 연사', '펀치 간격 -20%', 2, undefined, { interval: 0.8 }),
      m('pierce', '관통 펀치', '펀치가 적 1마리를 더 뚫고 지나감', 2, { pierce: 1 }),
    ],
  },
  godeungeo: {
    kind: 'guard', fx: 'scratchpost', icon: '🪵', color: '#9a9aa6',
    base: { interval: 0, dmg: 1.0, reduce: 0.15, thorns: 0 },
    intro: '바리케이드에 스크래처를 덧대 받는 피해 15% 감소. 바리케이드에 붙은 적은 방패로 쾅 밀쳐낸다.',
    mods: [
      m('thick', '두꺼운 스크래처', '받는 피해 7% 추가 감소', 3, { reduce: 0.07 }),
      m('thorn', '할퀴기 반격', '바리케이드를 때린 적을 할퀴어 반격 (+공격력 100%)', 3, { thorns: 1.0 }),
    ],
  },
  huindungi: {
    kind: 'bolt', fx: 'yarn', icon: '🧶', color: '#ff7eb6',
    base: { interval: 1.2, dmg: 1.1, count: 1, pierce: 2, speed: 520, radius: 9 },
    intro: '적을 줄줄이 꿰뚫는 털실뭉치를 던진다.',
    mods: [
      m('more', '털실 추가', '털실뭉치 +1개, 피해 -15%', 2, { count: 1 }, { dmg: 0.85 }),
      m('long', '긴 털실', '관통 +3', 2, { pierce: 3 }),
      m('big', '왕털실', '털실뭉치가 커지고 피해 +25%', 2, { radius: 3 }, { dmg: 1.25 }),
      m('fast', '빠른 손놀림', '던지는 간격 -20%', 1, undefined, { interval: 0.8 }),
    ],
  },
  chaos: {
    kind: 'dash', fx: 'scratch', icon: '⚡', color: '#c8742f',
    base: { interval: 4, dmg: 1.7, width: 46, knock: 50, count: 1 },
    intro: '적이 가장 많은 줄로 우다다 달려가며 할퀴고 밀쳐낸다.',
    mods: [
      m('wide', '넓게 우다다', '할퀴는 폭 증가', 2, { width: 26 }),
      m('twin', '분신 우다다', '두 줄 동시 우다다, 피해 -15%', 1, { count: 1 }, { dmg: 0.85 }),
      m('claw', '날카로운 발톱', '할퀴기 피해 +35%', 2, undefined, { dmg: 1.35 }),
      m('often', '새벽 3시', '우다다 간격 -25%', 2, undefined, { interval: 0.75 }),
    ],
  },
  cheesetabby: {
    kind: 'roll', fx: 'wheel', icon: '🎡', color: '#f4a24c',
    base: { interval: 3.4, dmg: 0.4, radius: 36, speed: 150, count: 1 },
    intro: '적이 몰린 줄로 캣휠을 굴린다. 멀리 갈수록 빨라지고 커져서 최대 3배로 깔아뭉갠다!',
    mods: [
      m('big', '대형 캣휠', '캣휠 크기 증가', 2, { radius: 12 }),
      m('heavy', '묵직한 캣휠', '캣휠 피해 +40%', 2, undefined, { dmg: 1.4 }),
      m('twin', '캣휠 두 개', '적이 많은 두 줄로 캣휠 +1개', 1, { count: 1 }),
      m('often', '쉬지 않고 굴리기', '굴리는 간격 -25%', 2, undefined, { interval: 0.75 }),
    ],
  },
  tuxedo: {
    kind: 'snipe', fx: 'bell', icon: '🔔', color: '#e8d23a',
    base: { interval: 1.6, dmg: 7.2, crit: 0.25, critMul: 2.5 },
    intro: '체력이 가장 높은 적에게 방울공을 정확히 꽂는다. (치명타 25%)',
    mods: [
      m('luck', '행운의 방울', '치명타 확률 +15%', 2, { crit: 0.15 }),
      m('gentle', '신사의 일격', '치명타 피해 +60%', 2, { critMul: 0.6 }),
      m('often', '빠른 투구', '던지는 간격 -25%', 2, undefined, { interval: 0.75 }),
      m('heavy', '쇠방울', '방울공 피해 +30%', 1, undefined, { dmg: 1.3 }),
    ],
  },
  samsaek: {
    kind: 'heal', fx: 'groom', icon: '💗', color: '#7dff9a',
    base: { interval: 5, dmg: 0, repair: 0.02 },
    intro: '그루밍하듯 바리케이드를 다듬어 5초마다 2% 수리. 틈틈이 털뭉치를 퉤 뱉어 공격한다.',
    mods: [
      m('more', '꼼꼼한 그루밍', '수리량 +1.2%', 3, { repair: 0.012 }),
      m('often', '부지런한 혀', '수리 간격 -20%', 2, undefined, { interval: 0.8 }),
    ],
  },
  russianblue: {
    kind: 'frost', fx: 'feather', icon: '🎣', color: '#9fe3ff',
    base: { interval: 4, dmg: 0.29, radius: 70, slow: 0.4, range: 3 },
    intro: '적이 몰린 곳에 깃털 낚싯대를 드리워 홀린다. (감속 + 지속 피해)',
    mods: [
      m('charm', '매혹의 깃털', '감속 +10%', 2, { slow: 0.1 }),
      m('wide', '긴 낚싯줄', '홀리는 범위 증가', 2, { radius: 18 }),
      m('long', '끈질긴 낚시', '지속시간 +1초', 1, { range: 1 }),
      m('sting', '따끔한 깃털', '지속 피해 +60%', 2, undefined, { dmg: 1.6 }),
      m('often', '연속 캐스팅', '드리우는 간격 -20%', 1, undefined, { interval: 0.8 }),
    ],
  },
  scottish: {
    kind: 'quake', fx: 'butt', icon: '💫', color: '#e9d3b4',
    base: { interval: 5, dmg: 1.5, range: 120, stun: 1.0 },
    intro: '식빵 자세에서 엉덩방아 쿵! 바리케이드 앞 적들을 기절시킨다.',
    mods: [
      m('dizzy', '어질어질', '기절 시간 +0.4초', 2, { stun: 0.4 }),
      m('wide', '큰 엉덩이', '충격파 범위 증가', 2, { range: 45 }),
      m('heavy', '무거운 엉덩방아', '충격파 피해 +50%', 2, undefined, { dmg: 1.5 }),
      m('often', '자꾸 넘어짐', '발동 간격 -20%', 1, undefined, { interval: 0.8 }),
    ],
  },
  munchkin: {
    kind: 'bolt', fx: 'claws', icon: '✂️', color: '#d9d4cf',
    base: { interval: 0.32, dmg: 0.6, count: 1, speed: 800, radius: 5 },
    intro: '짧은 다리로 쉴 새 없이 할퀴기를 날린다.',
    mods: [
      m('rapid', '짧은 다리 폭주', '할퀴기 간격 -22%', 3, undefined, { interval: 0.78 }),
      m('twin', '양손 할퀴기', '할퀴기 +1발, 피해 -10%', 1, { count: 1 }, { dmg: 0.9 }),
      m('sharp', '발톱 손질', '할퀴기 피해 +30%', 2, undefined, { dmg: 1.3 }),
    ],
  },
  persian: {
    kind: 'aura', fx: 'notes', icon: '🎵', color: '#ffe9a8',
    base: { interval: 0, dmg: 0, buff: 0.08 },
    intro: '골골송을 불러 모든 고양이 공격력 +8%. 음표를 날려 적을 꿰뚫는다.',
    mods: [m('song', '앙코르 골골송', '모든 고양이 공격력 +8%', 4, { buff: 0.08 })],
  },
  mainecoon: {
    kind: 'slam', fx: 'bigpaw', icon: '👊', color: '#9b7350',
    base: { interval: 6, dmg: 4.72, radius: 80, knock: 40, count: 1 },
    intro: '적이 가장 많이 몰린 곳을 거대한 앞발로 쾅 내리친다.',
    mods: [
      m('big', '왕발', '냥펀치 범위 증가', 2, { radius: 22 }),
      m('heavy', '체중 실기', '냥펀치 피해 +40%', 2, undefined, { dmg: 1.4 }),
      m('twin', '양발 냥펀치', '앞발 두 개로 동시에', 1, { count: 1 }),
      m('often', '연속 냥펀치', '내리치는 간격 -20%', 2, undefined, { interval: 0.8 }),
    ],
  },
  siamese: {
    kind: 'beam', fx: 'laser', icon: '🔴', color: '#b18cff',
    base: { interval: 3, dmg: 2.6, width: 30, count: 1 },
    intro: '적이 줄지은 곳을 레이저 포인터로 쭉 긋는다.',
    mods: [
      m('thick', '굵은 레이저', '레이저 굵기 증가', 2, { width: 14 }),
      m('power', '고출력', '레이저 피해 +35%', 2, undefined, { dmg: 1.35 }),
      m('twin', '레이저 두 줄', '레이저 +1줄, 피해 -15%', 1, { count: 1 }, { dmg: 0.85 }),
      m('often', '빠른 충전', '레이저 간격 -20%', 2, undefined, { interval: 0.8 }),
    ],
  },
  // ───────── 새 고양이 ─────────
  cow: {
    kind: 'lob', fx: 'churu', icon: '🍡', color: '#ffb36b',
    base: { interval: 3.2, dmg: 1.54, radius: 60, count: 1 },
    intro: '적이 몰린 곳에 츄르 폭탄을 포물선으로 던져 터뜨린다.',
    mods: [
      m('big', '대용량 츄르', '폭발 범위 증가', 2, { radius: 18 }),
      m('more', '츄르 묶음', '폭탄 +1개, 피해 -15%', 2, { count: 1 }, { dmg: 0.85 }),
      m('often', '츄르 중독', '던지는 간격 -20%', 2, undefined, { interval: 0.8 }),
    ],
  },
  norwegian: {
    kind: 'chain', fx: 'zap', icon: '⚡', color: '#9fd8ff',
    base: { interval: 2.2, dmg: 2.4, jumps: 4 },
    intro: '풍성한 털로 모은 정전기가 적들 사이를 튀어 다닌다.',
    mods: [
      m('more', '겨울 털', '연쇄 +2회', 3, { jumps: 2 }),
      m('power', '찌릿찌릿', '정전기 피해 +30%', 2, undefined, { dmg: 1.3 }),
      m('stun', '감전', '맞은 적 0.4초 기절', 1, { stun: 0.4 }),
      m('often', '털 비비기', '발동 간격 -20%', 1, undefined, { interval: 0.8 }),
    ],
  },
  bengal: {
    kind: 'pounce', fx: 'pounce', icon: '🐆', color: '#e8a040',
    base: { interval: 3.5, dmg: 4.3, radius: 55, execute: 0.15 },
    intro: '사냥 본능! 적에게 덮쳐 주변을 할퀴고, 체력 15% 이하 적은 즉시 처치.',
    mods: [
      m('hunter', '타고난 사냥꾼', '즉시 처치 기준 +8%', 2, { execute: 0.08 }),
      m('wide', '넓은 덮치기', '덮치기 범위 증가', 2, { radius: 20 }),
      m('power', '야생의 발톱', '덮치기 피해 +35%', 2, undefined, { dmg: 1.35 }),
      m('often', '쉬지 않는 사냥', '덮치기 간격 -20%', 1, undefined, { interval: 0.8 }),
    ],
  },
  americanshort: {
    kind: 'boomerang', fx: 'mousetoy', icon: '🐭', color: '#c9ccd2',
    base: { interval: 2.4, dmg: 1.12, count: 1, range: 380, radius: 14, speed: 520 },
    intro: '쥐돌이 장난감을 던지면 적을 훑고 다시 돌아온다. (왕복으로 두 번 타격)',
    mods: [
      m('more', '쥐돌이 추가', '쥐돌이 +1개', 1, { count: 1 }),
      m('far', '멀리 던지기', '사거리 증가', 1, { range: 120 }),
      m('power', '딱딱한 쥐돌이', '피해 +35%', 2, undefined, { dmg: 1.35 }),
      m('big', '왕쥐돌이', '쥐돌이 크기 증가', 1, { radius: 6 }),
    ],
  },
  ragdoll: {
    kind: 'barrier', fx: 'cushion', icon: '☁️', color: '#bfe3ff',
    base: { interval: 8, dmg: 0, shield: 0.06 },
    intro: '꾹꾹이로 폭신한 쿠션을 만들어 바리케이드에 보호막(최대 체력 6%)을 씌운다. 쿠션을 던져 적을 때린다.',
    mods: [
      m('soft', '더 폭신하게', '보호막 +3%', 3, { shield: 0.03 }),
      m('often', '열심히 꾹꾹', '보호막 간격 -20%', 2, undefined, { interval: 0.8 }),
    ],
  },
  sphynx: {
    kind: 'spray', fx: 'water', icon: '💦', color: '#7ec8ff',
    base: { interval: 2.6, dmg: 2.27, range: 400, cone: 0.42, knock: 35 },
    intro: '물을 싫어하는 건 적도 마찬가지! 분무기로 부채꼴 물줄기를 뿌려 밀쳐낸다.',
    mods: [
      m('wide', '넓게 분사', '물줄기 각도 증가', 2, { cone: 0.15 }),
      m('far', '고압 분무기', '사거리 증가', 1, { range: 120 }),
      m('push', '물대포', '밀쳐내기 강화', 2, { knock: 25 }),
      m('power', '얼음물', '피해 +35%', 2, undefined, { dmg: 1.35 }),
      m('often', '연속 분사', '분사 간격 -20%', 1, undefined, { interval: 0.8 }),
    ],
  },
  abyssinian: {
    kind: 'mine', fx: 'hairball', icon: '🧺', color: '#c8834e',
    base: { interval: 2.5, dmg: 4.35, radius: 55, count: 3 },
    intro: '바닥에 털뭉치 덫을 깔아 둔다. 적이 밟으면 펑! (최대 3개)',
    mods: [
      m('more', '털갈이 시즌', '덫 최대 +2개', 2, { count: 2 }),
      m('big', '큰 털뭉치', '폭발 범위 증가', 2, { radius: 15 }),
      m('power', '뭉친 털', '폭발 피해 +35%', 2, undefined, { dmg: 1.35 }),
    ],
  },  // ───────── 새 고양이 20마리 (2026-12) ─────────
  bombay: {
    kind: 'mimic', fx: 'shadow', icon: '🌙', color: '#a77bff',
    base: { interval: 2.4, dmg: 0.75 },
    intro: '직전에 공격한 동료의 스킬을 그림자 분신이 따라 쓴다. (위력 75%)',
    mods: [
      m('deep', '짙은 그림자', '따라 쓰는 위력 +15%', 2, { dmg: 0.15 }),
      m('often', '그림자 걸음', '따라 쓰는 간격 -20%', 2, undefined, { interval: 0.8 }),
      m('power', '밤의 힘', '그림자 피해 +25%', 2, undefined, { dmg: 1.25 }),
    ],
  },
  havana: {
    kind: 'shred', fx: 'file', icon: '💅', color: '#c86b8a',
    base: { interval: 1.4, dmg: 3.0, radius: 40, dur: 5 },
    intro: '발톱 줄로 긁어 적의 방어력을 5초간 없앤다. 단단한 적에게 피해 +50%.',
    mods: [
      m('power', '날 선 줄', '긁기 피해 +35%', 2, undefined, { dmg: 1.35 }),
      m('wide', '넓게 긁기', '긁는 범위 증가', 2, { radius: 20 }),
      m('long', '깊은 상처', '방어력 없애는 시간 +2초', 1, { dur: 2 }),
      m('often', '손질 장인', '긁는 간격 -20%', 2, undefined, { interval: 0.8 }),
    ],
  },
  mau: {
    kind: 'antiair', fx: 'swatter', icon: '🪰', color: '#ff6b6b',
    base: { interval: 1.1, dmg: 2.2, count: 1 },
    intro: '날아다니는 적부터 높이 뛰어 파리채로 때린다. 나는 적에게 피해 3배.',
    mods: [
      m('power', '쇠 파리채', '파리채 피해 +35%', 2, undefined, { dmg: 1.35 }),
      m('often', '가장 빠른 고양이', '점프 간격 -20%', 2, undefined, { interval: 0.8 }),
      m('twin', '연속 점프', '한 번에 1마리 더 때림', 2, { count: 1 }),
    ],
  },
  lykoi: {
    kind: 'fear', fx: 'howl', icon: '🌕', color: '#ffe08a',
    base: { interval: 5, dmg: 1.2, range: 150, dur: 1.5 },
    intro: '보름달 하악질! 바리케이드 앞 적들이 겁먹고 1.5초간 뒤로 도망친다.',
    mods: [
      m('wide', '멀리 울리는 하악', '겁주는 범위 증가', 2, { range: 50 }),
      m('long', '늑대의 눈빛', '도망치는 시간 +0.5초', 2, { dur: 0.5 }),
      m('power', '이빨 드러내기', '하악질 피해 +40%', 2, undefined, { dmg: 1.4 }),
      m('often', '보름달 밤', '하악질 간격 -20%', 1, undefined, { interval: 0.8 }),
    ],
  },
  turkishvan: {
    kind: 'vortex', fx: 'whirl', icon: '🌀', color: '#5fb8ff',
    base: { interval: 5.5, dmg: 0.5, radius: 90, dur: 1.6 },
    intro: '욕조 마개를 휘둘러 소용돌이를 만든다. 적을 한곳으로 빨아들인 뒤 펑!',
    mods: [
      m('big', '큰 욕조', '소용돌이 범위 증가', 2, { radius: 25 }),
      m('power', '거센 물살', '소용돌이 피해 +35%', 2, undefined, { dmg: 1.35 }),
      m('long', '오래 도는 물', '소용돌이 시간 +0.6초', 1, { dur: 0.6 }),
      m('often', '물놀이 중독', '소용돌이 간격 -20%', 2, undefined, { interval: 0.8 }),
    ],
  },
  bobtail: {
    kind: 'fortune', fx: 'coin', icon: '🪙', color: '#ffd84d',
    base: { interval: 1.0, dmg: 1.4, count: 1, speed: 640, crit: 0.15, coin: 1 },
    intro: '금화를 던진다. 금화로 쓰러뜨린 적은 코인을 더 떨어뜨린다. (행운 치명타 15%)',
    mods: [
      m('more', '금화 한 줌', '금화 +1개, 피해 -15%', 2, { count: 1 }, { dmg: 0.85 }),
      m('luck', '복 부르는 손', '행운 치명타 +10%', 2, { crit: 0.1 }),
      m('rich', '부자 고양이', '처치 시 코인 +1', 2, { coin: 1 }),
      m('power', '묵직한 금화', '금화 피해 +30%', 1, undefined, { dmg: 1.3 }),
    ],
  },
  selkirk: {
    kind: 'sleep', fx: 'sheep', icon: '🐑', color: '#d7c8ff',
    base: { interval: 10, dmg: 0, stun: 2.0, mark: 0.5 },
    intro: '양 세기 자장가로 화면의 모든 적을 2초 재운다. 자는 적을 처음 때리면 피해 +50%. 틈틈이 음표를 날린다.',
    mods: [
      m('long', '양 한 마리 더', '재우는 시간 +0.6초', 3, { stun: 0.6 }),
      m('often', '자장가 반복', '자장가 간격 -15%', 2, undefined, { interval: 0.85 }),
      m('deep', '깊은 잠', '자는 적 첫 타 피해 +25%', 2, { mark: 0.25 }),
    ],
  },
  devon: {
    kind: 'random', fx: 'jack', icon: '🎁', color: '#ff9a5a',
    base: { interval: 2.6, dmg: 2.4, radius: 60 },
    intro: '깜짝 상자를 열면 무엇이 나올지 몰라요! 폭발·얼음·돌풍·금화 중 하나.',
    mods: [
      m('power', '큰 선물', '깜짝 피해 +35%', 2, undefined, { dmg: 1.35 }),
      m('big', '커다란 상자', '깜짝 범위 증가', 2, { radius: 18 }),
      m('often', '장난꾸러기', '상자 여는 간격 -20%', 2, undefined, { interval: 0.8 }),
    ],
  },
  curl: {
    kind: 'wind', fx: 'dryer', icon: '💨', color: '#bfe8ff',
    base: { interval: 3.2, dmg: 0.6, width: 90, knock: 90, count: 1 },
    intro: '헤어드라이어 돌풍으로 한 줄의 적을 멀리 날려 버린다.',
    mods: [
      m('wide', '넓은 바람', '바람 폭 증가', 2, { width: 30 }),
      m('push', '태풍 모드', '날려 보내는 힘 증가', 2, { knock: 40 }),
      m('twin', '드라이어 두 대', '두 줄 동시에', 1, { count: 1 }),
      m('often', '머리 말리기', '바람 간격 -20%', 2, undefined, { interval: 0.8 }),
    ],
  },
  whitemackerel: {
    kind: 'weaken', fx: 'sand', icon: '🏖️', color: '#d8b878',
    base: { interval: 3.5, dmg: 1.3, radius: 75, dur: 4, weak: 0.3 },
    intro: '모래를 퍽퍽 뿌려 맞은 적의 공격력을 4초간 30% 낮춘다.',
    mods: [
      m('wide', '모래 폭풍', '뿌리는 범위 증가', 2, { radius: 20 }),
      m('long', '눈에 들어간 모래', '약화 시간 +2초', 2, { dur: 2 }),
      m('more', '굵은 모래', '공격력 감소 +10%', 2, { weak: 0.1 }),
      m('power', '젖은 모래', '모래 피해 +35%', 1, undefined, { dmg: 1.35 }),
    ],
  },
  britgold: {
    kind: 'burn', fx: 'blanket', icon: '🔥', color: '#ff9a3d',
    base: { interval: 6, dmg: 0.55, dur: 4, width: 70 },
    intro: '바리케이드 앞에 뜨끈한 전기장판을 깐다. 위를 지나가는 적은 계속 데어요.',
    mods: [
      m('long', '타이머 연장', '장판 시간 +1.5초', 2, { dur: 1.5 }),
      m('thick', '넓은 장판', '장판 폭 증가', 2, { width: 25 }),
      m('hot', '강 모드', '장판 피해 +40%', 2, undefined, { dmg: 1.4 }),
      m('often', '늘 켜 두기', '장판 간격 -15%', 1, undefined, { interval: 0.85 }),
    ],
  },
  pixiebob: {
    kind: 'bite', fx: 'chomp', icon: '🦷', color: '#e07a4f',
    base: { interval: 2.4, dmg: 3.0, pct: 0.04 },
    intro: '가장 덩치 큰 적을 앙! 적 최대 체력의 4%만큼 피해가 더해져 보스에게 강하다.',
    mods: [
      m('jaw', '튼튼한 턱', '최대 체력 비례 피해 +1.5%', 2, { pct: 0.015 }),
      m('power', '큰 발 누르기', '깨물기 피해 +35%', 2, undefined, { dmg: 1.35 }),
      m('often', '사냥 감각', '깨물기 간격 -20%', 2, undefined, { interval: 0.8 }),
    ],
  },
  mustache: {
    kind: 'split', fx: 'kibble', icon: '🥣', color: '#a86a3a',
    base: { interval: 1.3, dmg: 1.6, count: 1, speed: 600, split: 3 },
    intro: '사료 그릇을 엎어 던진다. 맞으면 사료알 3개로 흩어져 주변 적까지 때린다.',
    mods: [
      m('more', '고봉 사료', '흩어지는 사료알 +1개', 2, { split: 1 }),
      m('power', '딱딱한 사료', '사료 피해 +30%', 2, undefined, { dmg: 1.3 }),
      m('often', '식사 시간', '던지는 간격 -20%', 2, undefined, { interval: 0.8 }),
    ],
  },
  burmilla: {
    kind: 'mark', fx: 'pawstamp', icon: '🐾', color: '#ff6b8a',
    base: { interval: 2.8, dmg: 2.2, count: 1, mark: 0.35, dur: 6 },
    intro: '가장 강한 적에게 발도장을 쾅! 표식이 붙은 적은 6초간 모든 고양이에게 35% 더 아프게 맞는다.',
    mods: [
      m('deep', '진한 잉크', '표식 추가 피해 +10%', 2, { mark: 0.1 }),
      m('more', '도장 두 개', '표식 +1마리', 1, { count: 1 }),
      m('long', '지워지지 않는 도장', '표식 시간 +2초', 1, { dur: 2 }),
      m('power', '꾹 누르기', '도장 피해 +35%', 2, undefined, { dmg: 1.35 }),
    ],
  },
  manx: {
    kind: 'pop', fx: 'bubble', icon: '🫧', color: '#cfe8ff',
    base: { interval: 2.6, dmg: 2.2, count: 2, radius: 60 },
    intro: '적에게 뽁뽁이를 붙인다. 붙은 적이 쓰러지거나 4초가 지나면 펑 터져 주변에 피해. 연쇄 폭발!',
    mods: [
      m('more', '뽁뽁이 한 롤', '붙이는 적 +1마리', 2, { count: 1 }),
      m('big', '왕뽁뽁이', '터지는 범위 증가', 2, { radius: 18 }),
      m('power', '두꺼운 뽁뽁이', '폭발 피해 +35%', 2, undefined, { dmg: 1.35 }),
    ],
  },
  himalayan: {
    kind: 'sweep', fx: 'tail', icon: '🪶', color: '#ffb36b',
    base: { interval: 2.8, dmg: 1.8, range: 140, knock: 30 },
    intro: '풍성한 꼬리로 바리케이드 앞을 휩쓴다. 벽에 가까운 적일수록 더 아프게.',
    mods: [
      m('wide', '긴 꼬리', '휩쓰는 범위 증가', 2, { range: 40 }),
      m('power', '빗질한 꼬리', '휩쓸기 피해 +35%', 2, undefined, { dmg: 1.35 }),
      m('often', '꼬리 살랑', '휩쓸기 간격 -20%', 2, undefined, { interval: 0.8 }),
    ],
  },
  toyger: {
    kind: 'summon', fx: 'whistle', icon: '🐯', color: '#ff9a2a',
    base: { interval: 4.5, dmg: 1.6, count: 2, range: 3 },
    intro: '호루라기를 불면 새끼 호랑이들이 달려 나가 적을 물고 사라진다. (한 마리당 3번)',
    mods: [
      m('more', '형제 출동', '새끼 호랑이 +1마리', 2, { count: 1 }),
      m('fierce', '야생 새끼', '새끼 호랑이 피해 +35%', 2, undefined, { dmg: 1.35 }),
      m('tough', '튼튼한 새끼', '한 마리당 무는 횟수 +2', 1, { range: 2 }),
      m('often', '자주 불기', '부르는 간격 -20%', 1, undefined, { interval: 0.8 }),
    ],
  },
  snowshoe: {
    kind: 'drop', fx: 'cup', icon: '☕', color: '#9fc4ff',
    base: { interval: 2.8, dmg: 1.5, count: 3, radius: 45 },
    intro: '선반 위 컵과 화분을 툭툭 떨어뜨린다. 적이 있는 곳 여기저기에 떨어져 펑.',
    mods: [
      m('more', '선반 정리', '떨어뜨리는 물건 +1개', 2, { count: 1 }),
      m('big', '큰 화분', '떨어지는 범위 증가', 2, { radius: 12 }),
      m('power', '무거운 머그컵', '피해 +30%', 1, undefined, { dmg: 1.3 }),
      m('often', '툭툭 장인', '떨어뜨리는 간격 -20%', 1, undefined, { interval: 0.8 }),
    ],
  },
  singapura: {
    kind: 'haste', fx: 'bowl', icon: '⏰', color: '#ffcf5a',
    base: { interval: 3.5, dmg: 0, buff: 0.3 },
    intro: '빈 밥그릇을 두드려 동료들을 재촉한다. 다른 고양이의 다음 공격이 30% 빨리 찾아온다. 틈틈이 사료알을 던진다.',
    mods: [
      m('loud', '더 시끄럽게', '재촉 효과 +10%', 3, { buff: 0.1 }),
      m('often', '배꼽시계', '재촉 간격 -15%', 2, undefined, { interval: 0.85 }),
    ],
  },
  lioncut: {
    kind: 'stack', fx: 'mane', icon: '🦁', color: '#ffb347',
    base: { interval: 0.9, dmg: 1.3, count: 1, speed: 760, stack: 30 },
    intro: '적을 쓰러뜨릴 때마다 갈기가 자라 이번 전투 공격력 +3% (최대 30번).',
    mods: [
      m('power', '날카로운 발톱', '할퀴기 피해 +30%', 2, undefined, { dmg: 1.3 }),
      m('mane', '풍성한 갈기', '갈기 최대치 +15번', 2, { stack: 15 }),
      m('often', '사자의 걸음', '할퀴기 간격 -20%', 2, undefined, { interval: 0.8 }),
    ],
  },
};


/** 진화 갈래: 진화(★2, ★4)하면 전투 중 새 강화 카드가 열린다. 성장이 '숫자'가 아니라 '선택지'를 늘리게 */
const BRANCH: Record<string, [string, string, Partial<WeaponParams> | undefined, Partial<WeaponParams> | undefined][]> = {
  cheese: [['쌍권총 난사', '젤리탄을 한 발 더 쏴요', { count: 1 }, undefined], ['말랑 젤리 폭탄', '젤리탄 피해 +30%', undefined, { dmg: 1.3 }]],
  godeungeo: [['가시 스크래처', '벽에 붙은 적이 가시에 찔려요', { thorns: 0.4 }, undefined], ['철벽 식빵', '받는 피해가 더 줄어요', { reduce: 0.08 }, undefined]],
  huindungi: [['털실 세 갈래', '털실을 한 개 더 던져요', { count: 1 }, undefined], ['꿰뚫는 털실', '털실이 적을 더 많이 꿰뚫어요', { pierce: 3 }, undefined]],
  chaos: [['쌍둥이 우다다', '한 줄 더 달려가요', { count: 1 }, undefined], ['넓은 우다다', '달리는 폭이 넓어져요', { width: 20 }, undefined]],
  cheesetabby: [['대형 캣휠', '캣휠이 더 커져요', { radius: 10 }, undefined], ['고속 회전', '캣휠이 더 빨리 굴러가요', { speed: 60 }, undefined]],
  tuxedo: [['급소 연구', '치명타가 더 자주 터져요', { crit: 0.15 }, undefined], ['방울 폭탄', '치명타 피해가 커져요', { critMul: 1 }, undefined]],
  samsaek: [['정성 그루밍', '한 번에 더 많이 고쳐요', { repair: 0.01 }, undefined], ['빠른 손길', '더 자주 그루밍해요', undefined, { interval: 0.8 }]],
  russianblue: [['깃털 폭풍', '깃털 장판이 넓어져요', { radius: 20 }, undefined], ['얼음 깃털', '적이 더 느려져요', { slow: 0.15 }, undefined]],
  scottish: [['묵직한 엉덩이', '기절이 더 길어요', { stun: 0.5 }, undefined], ['충격파 확장', '엉덩방아 범위가 넓어져요', { range: 40 }, undefined]],
  munchkin: [['양손 연타', '할퀴기를 한 번 더 해요', { count: 1 }, undefined], ['날카로운 발톱', '할퀴기 피해 +30%', undefined, { dmg: 1.3 }]],
  persian: [['앙코르', '모두의 공격력이 더 올라가요', { buff: 0.04 }, undefined], ['합창', '골골송이 더 우렁차져요', { buff: 0.04 }, undefined]],
  mainecoon: [['더 큰 앞발', '내려치는 범위가 넓어져요', { radius: 20 }, undefined], ['연속 강타', '한 번 더 내려쳐요', { count: 1 }, undefined]],
  siamese: [['레이저 두 줄', '레이저를 한 줄 더 그어요', { count: 1 }, undefined], ['굵은 레이저', '레이저가 굵어져요', { width: 16 }, undefined]],
  cow: [['츄르 두 개', '츄르 폭탄을 하나 더 던져요', { count: 1 }, undefined], ['대형 츄르', '폭발 범위가 넓어져요', { radius: 18 }, undefined]],
  americanshort: [['쥐돌이 둘', '쥐돌이를 하나 더 던져요', { count: 1 }, undefined], ['멀리 던지기', '쥐돌이가 더 멀리 날아가요', { range: 100 }, undefined]],
  abyssinian: [['덫 장인', '덫을 2개 더 깔아요', { count: 2 }, undefined], ['큰 털뭉치', '덫 폭발이 커져요', { radius: 18 }, undefined]],
  norwegian: [['더 튀는 정전기', '정전기가 3번 더 튀어요', { jumps: 3 }, undefined], ['고압 정전기', '정전기 피해 +30%', undefined, { dmg: 1.3 }]],
  ragdoll: [['두꺼운 쿠션', '보호막이 두꺼워져요', { shield: 0.03 }, undefined], ['빠른 꾹꾹이', '더 자주 쿠션을 만들어요', undefined, { interval: 0.8 }]],
  bengal: [['사냥 본능', '더 많은 적을 한 번에 처치해요', { execute: 0.08 }, undefined], ['넓은 덮치기', '덮치는 범위가 넓어져요', { radius: 18 }, undefined]],
  sphynx: [['넓은 분사', '물줄기 각도가 넓어져요', { cone: 0.12 }, undefined], ['고압 물줄기', '물줄기가 더 멀리 가요', { range: 100 }, undefined]],
  bombay: [['그림자 둘', '따라 쓰는 위력이 더 강해져요', { dmg: 0.15 }, undefined], ['어둠 속 질주', '더 자주 따라 써요', undefined, { interval: 0.85 }]],
  havana: [['넓은 줄질', '한 번에 더 넓게 긁어요', { radius: 20 }, undefined], ['명품 손톱', '긁기 피해 +30%', undefined, { dmg: 1.3 }]],
  mau: [['삼단 점프', '한 번에 1마리 더 때려요', { count: 1 }, undefined], ['고대의 파리채', '파리채 피해 +30%', undefined, { dmg: 1.3 }]],
  lykoi: [['늑대 무리', '더 넓은 곳의 적이 겁먹어요', { range: 50 }, undefined], ['악몽', '도망치는 시간이 길어져요', { dur: 0.6 }, undefined]],
  turkishvan: [['쌍둥이 소용돌이', '소용돌이가 더 커져요', { radius: 25 }, undefined], ['해일', '소용돌이 피해 +30%', undefined, { dmg: 1.3 }]],
  bobtail: [['금화 세례', '금화를 하나 더 던져요', { count: 1 }, undefined], ['대박 행운', '행운 치명타가 더 자주 터져요', { crit: 0.12 }, undefined]],
  selkirk: [['꿀잠', '더 오래 재워요', { stun: 0.8 }, undefined], ['잠꼬대 공격', '자는 적 첫 타가 더 아파요', { mark: 0.3 }, undefined]],
  devon: [['선물 폭탄', '깜짝 범위가 넓어져요', { radius: 20 }, undefined], ['깜짝 파티', '깜짝 피해 +30%', undefined, { dmg: 1.3 }]],
  curl: [['드라이어 세 대', '한 줄 더 날려요', { count: 1 }, undefined], ['폭풍 바람', '더 멀리 날려요', { knock: 50 }, undefined]],
  whitemackerel: [['모래성', '약화가 더 오래가요', { dur: 2 }, undefined], ['모래 수렁', '공격력이 더 많이 줄어요', { weak: 0.1 }, undefined]],
  britgold: [['찜질방', '장판이 더 오래 켜져요', { dur: 2 }, undefined], ['온돌', '장판 피해 +30%', undefined, { dmg: 1.3 }]],
  pixiebob: [['맹수의 턱', '최대 체력 비례 피해 +2%', { pct: 0.02 }, undefined], ['연속 깨물기', '더 자주 깨물어요', undefined, { interval: 0.85 }]],
  mustache: [['사료 폭발', '사료알이 2개 더 흩어져요', { split: 2 }, undefined], ['신사의 식사', '사료 피해 +30%', undefined, { dmg: 1.3 }]],
  burmilla: [['도장 세 개', '표식을 하나 더 찍어요', { count: 1 }, undefined], ['빨간 인주', '표식 추가 피해 +15%', { mark: 0.15 }, undefined]],
  manx: [['뽁뽁이 파티', '한 마리 더 붙여요', { count: 1 }, undefined], ['대폭발', '터지는 범위가 넓어져요', { radius: 20 }, undefined]],
  himalayan: [['공작 꼬리', '더 넓게 휩쓸어요', { range: 40 }, undefined], ['불꽃 꼬리', '휩쓸기 피해 +30%', undefined, { dmg: 1.3 }]],
  toyger: [['호랑이 가족', '새끼 호랑이가 한 마리 더 나와요', { count: 1 }, undefined], ['어미의 가르침', '새끼 호랑이 피해 +30%', undefined, { dmg: 1.3 }]],
  snowshoe: [['찬장 털기', '물건을 하나 더 떨어뜨려요', { count: 1 }, undefined], ['무쇠 냄비', '떨어지는 피해 +30%', undefined, { dmg: 1.3 }]],
  singapura: [['알람 폭탄', '재촉 효과가 더 커져요', { buff: 0.1 }, undefined], ['꼬르륵', '더 자주 재촉해요', undefined, { interval: 0.85 }]],
  lioncut: [['밀림의 왕', '갈기 최대치 +20번', { stack: 20 }, undefined], ['사자 발톱', '할퀴기 피해 +30%', undefined, { dmg: 1.3 }]],
};
for (const [id, list] of Object.entries(BRANCH)) {
  const w = WEAPONS[id];
  if (!w) continue;
  list.forEach(([name, desc, add, mul], i) => w.mods.push({ ...m(`star${i ? 4 : 2}`, name, desc, 2, add, mul), star: i ? 4 : 2 }));
}


/** 스킬 레벨 = 1(합류) + 고른 강화 수 */
export function applyMods(w: WeaponDef, picks: Record<string, number>): WeaponParams {
  const p: WeaponParams = { ...w.base };
  for (const mod of w.mods) {
    const n = picks[mod.id] ?? 0;
    for (let i = 0; i < n; i++) {
      for (const [k, v] of Object.entries(mod.add ?? {})) (p as unknown as Record<string, number>)[k] = ((p as unknown as Record<string, number>)[k] ?? 0) + (v as number);
      for (const [k, v] of Object.entries(mod.mul ?? {})) (p as unknown as Record<string, number>)[k] = ((p as unknown as Record<string, number>)[k] ?? 0) * (v as number);
    }
  }
  return p;
}

export function maxPicks(w: WeaponDef): number {
  return w.mods.reduce((s, x) => s + x.max, 0);
}

/** 성급 최대치 (고양이 성장) */
export const MAX_WEAPON_LV = 5;

/** 주인공 치즈의 버튼 스킬 '꾹꾹이 응원' (성급에 따라 강화) */
export function rally(stars: number) {
  return { speed: 0.4 + 0.08 * stars, heal: 0.06 + 0.02 * stars, dur: 6, cd: 30 - 2 * stars };
}

const pct = (v: number) => `${Math.round(v * 100)}%`;

export function rallyDesc(stars: number): string {
  const r = rally(stars);
  return `[버튼 스킬] 바리케이드 ${pct(r.heal)} 수리, ${r.dur}초간 모든 고양이 공격 속도 +${pct(r.speed)} (재사용 ${r.cd}초)`;
}

/** 전투 중 공용 강화 카드 */
export type GenericCard = 'snack' | 'tuna' | 'catnip';
export const GENERIC: Record<GenericCard, { name: string; icon: string; desc: string; max: number }> = {
  snack: { name: '츄르 간식', icon: '🍡', desc: '바리케이드 체력 25% 회복', max: 99 },
  tuna: { name: '참치 파워', icon: '🐟', desc: '모든 고양이 공격력 +12%', max: 5 },
  catnip: { name: '캣닢 흥분', icon: '🌿', desc: '모든 고양이 공격 속도 +12%', max: 5 },
};
