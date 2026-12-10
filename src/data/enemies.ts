export type EnemyKind = 'mouse' | 'roach' | 'ant' | 'mosquito' | 'spider' | 'ratking' | 'fly' | 'shieldmouse' | 'roachgen' | 'spiderqueen'
  | 'slug' | 'centipede' | 'pigeon' | 'wasp' | 'mole' | 'frog' | 'goldmouse' | 'beetle' | 'toadking' | 'crowboss' | 'ratemperor' | 'slingrat' | 'thief' | 'bombmole' | 'webmage'
  | 'ladybug' | 'grasshopper' | 'flea' | 'pillbug' | 'snail' | 'earwig' | 'squirrel' | 'hamster' | 'moth' | 'ninjarat'
  | 'rhinobeetle' | 'bee' | 'gecko' | 'bat' | 'scorpion' | 'hedgehog' | 'cannonrat' | 'balloonrat' | 'antcart' | 'firefly';

export interface EnemyDef {
  id: EnemyKind;
  name: string;
  hp: number;
  /** 바리케이드 공격력 */
  atk: number;
  /** 아래로 이동 속도(px/s) */
  speed: number;
  atkInterval: number;
  /** 몸 반지름 */
  size: number;
  xp: number;
  color: string;
  accent: string;
  /** 원거리: 바리케이드에서 이 거리만큼 떨어져 공격 */
  range?: number;
  flying?: boolean;
  boss?: boolean;
  /** 받는 피해 감소 비율 (방패) */
  armor?: number;
  /** 보스가 주기적으로 부하를 부른다 */
  summon?: { kind: EnemyKind; every: number; count: number };
  /** 도감 설명 */
  desc?: string;
  /** 원거리 공격 모양 */
  shot?: 'web' | 'tongue' | 'pebble' | 'bomb' | 'webcat' | 'acorn' | 'poison' | 'cork';
  /** 원거리 공격이 바리케이드 뒤 고양이를 노리는 확률 (0~1) */
  catShot?: number;
  /** 다른 적의 그림을 빌려 쓴다 */
  look?: EnemyKind;
  /** 땅속으로 다가오다 바리케이드 앞에서 튀어나옴 (그 전엔 공격 불가) */
  burrow?: boolean;
  /** 폴짝폴짝 뛰어서 이동 */
  hop?: boolean;
  /** 보물 적: 공격하지 않고 잠깐 내려왔다 도망감. 잡으면 코인 */
  flee?: boolean;
  /** 주기적으로 바리케이드에 떨어지는 운석 */
  meteor?: { every: number; dmg: number };
  /** 특수 움직임: dash 기 모아 돌진 · leap 멀리뛰기 · roll 몸 말고 굴러오기(단단해짐) · shell 맞으면 껍질에 숨기
   *  grab 세 번째 공격마다 꽉 집기 · bounce 벽에 튕기며 지그재그 · powder 가루로 고양이 재우기 · blink 연막 순간이동
   *  heal 주변 적 치료 · side 옆으로 휙 피하기 · dive 공중에서 급강하 · boom 바리케이드 앞에서 자폭 */
  move?: 'dash' | 'leap' | 'roll' | 'shell' | 'grab' | 'bounce' | 'powder' | 'blink' | 'heal' | 'side' | 'dive' | 'boom';
  /** 쓰러지면 쏟아져 나오는 적 */
  split?: { kind: EnemyKind; count: number };
  /** 처음 만났을 때 알려 주는 한 줄 */
  tip?: string;
}

export const ENEMIES: Record<EnemyKind, EnemyDef> = {
  ant: { id: 'ant', name: '개미', hp: 14, atk: 3, speed: 46, atkInterval: 0.8, size: 9, xp: 1, color: '#3a2a2a', accent: '#c43d3d' },
  mouse: { id: 'mouse', name: '생쥐', hp: 34, atk: 6, speed: 38, atkInterval: 1.0, size: 15, xp: 2, color: '#a8a3b3', accent: '#f4a7b9' },
  roach: { id: 'roach', name: '바퀴벌레', hp: 24, atk: 5, speed: 82, atkInterval: 0.8, size: 13, xp: 2, color: '#7a4a2a', accent: '#4a2a16' },
  mosquito: { id: 'mosquito', name: '모기', hp: 20, atk: 4, speed: 58, atkInterval: 0.8, size: 12, xp: 2, color: '#5b5b6b', accent: '#e05b5b', flying: true },
  spider: { id: 'spider', name: '거미', hp: 90, atk: 12, speed: 26, atkInterval: 2.0, size: 17, xp: 6, color: '#3c3346', accent: '#b07bd6', range: 190, catShot: 0.2 },
  slingrat: { id: 'slingrat', name: '새총 저격쥐', hp: 60, atk: 6, speed: 34, atkInterval: 3.0, size: 15, xp: 6, color: '#8a7f99', accent: '#c0392b', range: 330, shot: 'pebble', catShot: 1, desc: '멀찍이 서서 바리케이드 뒤 고양이를 새총으로 저격해요. 먼저 잡아 주세요!' },
  ratking: { id: 'ratking', name: '대왕쥐', hp: 2600, atk: 50, speed: 14, atkInterval: 1.6, size: 38, xp: 40, color: '#6f6878', accent: '#f4a7b9', boss: true },
  fly: { id: 'fly', name: '파리', hp: 15, atk: 3, speed: 72, atkInterval: 0.6, size: 11, xp: 2, color: '#3f8f5a', accent: '#d04040', flying: true },
  shieldmouse: { id: 'shieldmouse', name: '방패쥐', hp: 110, atk: 9, speed: 24, atkInterval: 1.2, size: 18, xp: 5, color: '#8a6a4a', accent: '#c8c8d0', armor: 0.4 },
  roachgen: { id: 'roachgen', name: '바퀴 장군', hp: 2400, atk: 45, speed: 18, atkInterval: 1.3, size: 36, xp: 40, color: '#6a3a1a', accent: '#5a6a3a', boss: true,
    summon: { kind: 'roach', every: 6, count: 5 } },
  slug: { id: 'slug', name: '해적 민달팽이', hp: 150, atk: 9, speed: 15, atkInterval: 1.4, size: 17, xp: 5, color: '#8fd14f', accent: '#3a6a1a', armor: 0.2 },
  centipede: { id: 'centipede', name: '돌격 지네', hp: 38, atk: 8, speed: 125, atkInterval: 0.7, size: 14, xp: 3, color: '#c8402a', accent: '#5a1a10' },
  pigeon: { id: 'pigeon', name: '복면 비둘기', hp: 110, atk: 10, speed: 40, atkInterval: 1.1, size: 17, xp: 5, color: '#9a9aa8', accent: '#3a3a48', flying: true },
  wasp: { id: 'wasp', name: '비행 말벌', hp: 22, atk: 6, speed: 96, atkInterval: 0.6, size: 12, xp: 2, color: '#e8b830', accent: '#2a2018', flying: true },
  mole: { id: 'mole', name: '광부 두더지', hp: 95, atk: 14, speed: 34, atkInterval: 1.2, size: 17, xp: 6, color: '#7a5034', accent: '#e8b0a0', burrow: true },
  frog: { id: 'frog', name: '깡패 개구리', hp: 60, atk: 9, speed: 48, atkInterval: 0.9, size: 15, xp: 4, color: '#5ab84a', accent: '#c83030', hop: true, catShot: 0.35 },
  bombmole: { id: 'bombmole', name: '폭탄 두더지', hp: 110, atk: 8, speed: 30, atkInterval: 4.2, size: 17, xp: 8, color: '#7a5034', accent: '#ff5f3a', range: 280, shot: 'bomb', desc: '고양이들 사이에 폭탄을 던져요. 바닥의 빨간 원을 보면 서둘러 잡아요!' },
  webmage: { id: 'webmage', name: '거미줄 마법사', hp: 120, atk: 5, speed: 28, atkInterval: 6.5, size: 17, xp: 8, color: '#5a3a7a', accent: '#d6b0ff', range: 300, shot: 'webcat', desc: '고양이 한 마리를 거미줄로 묶어요. 묶인 고양이를 톡 눌러 풀어 주세요.' },
  thief: { id: 'thief', name: '츄르 도둑쥐', hp: 160, atk: 0, speed: 85, atkInterval: 9, size: 15, xp: 10, color: '#a8a3b3', accent: '#ff8fb4', desc: '옆 쥐구멍에서 나와 츄르를 훔쳐 위로 도망가요. 놓치면 보상이 줄어요!' },
  goldmouse: { id: 'goldmouse', name: '황금쥐', hp: 140, atk: 0, speed: 70, atkInterval: 9, size: 15, xp: 12, color: '#f0c040', accent: '#a07010', flee: true },
  beetle: { id: 'beetle', name: '철갑 사슴벌레', hp: 240, atk: 14, speed: 18, atkInterval: 1.5, size: 22, xp: 9, color: '#3a2a20', accent: '#7a6a60', armor: 0.5 },
  toadking: { id: 'toadking', name: '대왕 두꺼비', hp: 3400, atk: 70, speed: 13, atkInterval: 2.6, size: 42, xp: 50, color: '#a08040', accent: '#ff8fa0', boss: true, range: 130, shot: 'tongue',
    summon: { kind: 'frog', every: 10, count: 3 } },
  crowboss: { id: 'crowboss', name: '까마귀 선장', hp: 3300, atk: 45, speed: 22, atkInterval: 1.2, size: 40, xp: 50, color: '#2a2a34', accent: '#c83030', boss: true, flying: true,
    summon: { kind: 'pigeon', every: 9, count: 2 } },
  ratemperor: { id: 'ratemperor', name: '쥐 황제', hp: 7000, atk: 45, speed: 10, atkInterval: 2, size: 46, xp: 80, color: '#6a5878', accent: '#ffd84d', boss: true,
    summon: { kind: 'ratking', every: 24, count: 1 }, meteor: { every: 6, dmg: 1.0 } },
  spiderqueen: { id: 'spiderqueen', name: '거미 여왕', hp: 3600, atk: 34, speed: 12, atkInterval: 1.8, size: 40, xp: 50, color: '#2e2440', accent: '#c890ff', boss: true, range: 210,
    summon: { kind: 'spider', every: 9, count: 2 } },
  // ───── 새 도적단 20종 (움직임이 다 달라요) ─────
  ladybug: { id: 'ladybug', name: '무당벌레 돌격병', hp: 70, atk: 8, speed: 34, atkInterval: 1.0, size: 16, xp: 4, color: '#d83030', accent: '#1a1a2a', move: 'dash', tip: '🐞 콧김을 뿜으면 돌진해요!', desc: '발을 구르며 기를 모았다가 쏜살같이 돌진해요. 들이받으면 두 배로 아파요.' },
  grasshopper: { id: 'grasshopper', name: '메뚜기 멀리뛰기 선수', hp: 46, atk: 7, speed: 26, atkInterval: 0.9, size: 15, xp: 3, color: '#8fd14f', accent: '#ffffff', move: 'leap', tip: '🦗 훌쩍 뛰어서 단숨에 다가와요!', desc: '한 번 뛰면 몇 칸을 훌쩍 넘어와요. 공중에 있을 땐 잘 안 맞아요.' },
  flea: { id: 'flea', name: '벼룩 삼형제', hp: 20, atk: 3, speed: 40, atkInterval: 0.6, size: 12, xp: 1, color: '#b07030', accent: '#d03030', hop: true, desc: '셋이 붙어 다니며 통통 튀어요. 약하지만 떼로 몰려와요.' },
  pillbug: { id: 'pillbug', name: '공벌레 굴렁쇠', hp: 100, atk: 8, speed: 24, atkInterval: 1.1, size: 16, xp: 5, color: '#8a8a98', accent: '#3a6ad0', move: 'roll', tip: '⚙️ 몸을 말면 단단해지고 빨라져요!', desc: '몸을 동그랗게 말고 굴러와요. 굴러올 땐 공격이 잘 안 먹혀요.' },
  snail: { id: 'snail', name: '달팽이 기사', hp: 170, atk: 10, speed: 13, atkInterval: 1.4, size: 17, xp: 6, color: '#e0b070', accent: '#9a9aa8', move: 'shell', tip: '🐌 맞으면 껍질 성에 숨어요. 나올 때 때려요!', desc: '맞으면 성 모양 껍질에 쏙 숨어 피해를 거의 안 받아요.' },
  earwig: { id: 'earwig', name: '집게벌레 레슬러', hp: 90, atk: 10, speed: 36, atkInterval: 1.0, size: 16, xp: 5, color: '#6a3a1a', accent: '#3a6ad0', move: 'grab', tip: '🤼 세 번째 공격마다 집게로 꽉!', desc: '바리케이드를 붙잡고 세 번째 공격마다 집게로 크게 조여요.' },
  squirrel: { id: 'squirrel', name: '도토리 다람쥐', hp: 60, atk: 7, speed: 32, atkInterval: 2.4, size: 16, xp: 5, color: '#c08040', accent: '#5a3010', range: 260, shot: 'acorn', catShot: 0.6, tip: '🌰 도토리를 고양이에게 던져요!', desc: '볼에 가득 문 도토리를 고양이에게 던져요.' },
  hamster: { id: 'hamster', name: '햄스터 볼', hp: 55, atk: 6, speed: 44, atkInterval: 1.0, size: 17, xp: 5, color: '#f0c070', accent: '#9fd0ff', move: 'bounce', tip: '🔵 벽에 튕기며 지그재그로 굴러와요!', desc: '투명 공을 타고 벽에 통통 튕기며 빠르게 굴러와요.' },
  moth: { id: 'moth', name: '가루 나방', hp: 44, atk: 4, speed: 38, atkInterval: 0.9, size: 15, xp: 5, color: '#e8d0a0', accent: '#5a4a3a', flying: true, move: 'powder', tip: '💤 가루를 뿌려 고양이를 재워요. 톡 눌러 깨워요!', desc: '날개 가루를 뿌려 고양이 한 마리를 잠들게 해요.' },
  ninjarat: { id: 'ninjarat', name: '닌자쥐', hp: 70, atk: 9, speed: 34, atkInterval: 0.9, size: 15, xp: 5, color: '#2a2a34', accent: '#d03030', move: 'blink', tip: '🥷 연막을 터뜨리고 순간이동해요!', desc: '연막 속으로 사라졌다가 훨씬 앞에서 나타나요.' },
  rhinobeetle: { id: 'rhinobeetle', name: '장수풍뎅이 챔피언', hp: 300, atk: 15, speed: 15, atkInterval: 1.5, size: 24, xp: 10, color: '#2a2030', accent: '#e8b830', armor: 0.35, move: 'dash', tip: '🦏 뿔을 숙이면 들이받아요!', desc: '단단한 갑옷에 뿔로 들이받아요. 들이받기는 세 배로 아파요.' },
  bee: { id: 'bee', name: '꿀벌 간호병', hp: 55, atk: 0, speed: 34, atkInterval: 9, size: 14, xp: 6, color: '#f0c030', accent: '#d03030', flying: true, range: 230, move: 'heal', tip: '🍯 다른 적을 치료해요. 먼저 잡아요!', desc: '뒤에서 꿀을 뿌려 주변 적의 체력을 채워 줘요.' },
  gecko: { id: 'gecko', name: '도마뱀 도둑', hp: 65, atk: 8, speed: 46, atkInterval: 0.8, size: 15, xp: 5, color: '#8fd14f', accent: '#6a4ad0', move: 'side', tip: '🦎 옆으로 휙 피해요!', desc: '옆으로 재빠르게 피하고, 위험하면 꼬리를 떼고 도망쳐요.' },
  bat: { id: 'bat', name: '박쥐 특공대', hp: 48, atk: 9, speed: 42, atkInterval: 0.8, size: 15, xp: 5, color: '#5a4a6a', accent: '#e8b830', flying: true, move: 'dive', tip: '🦇 공중에서 멈췄다가 급강하해요!', desc: '공중에서 잠깐 멈춰 노리다가 바리케이드로 내리꽂혀요.' },
  scorpion: { id: 'scorpion', name: '전갈 저격수', hp: 90, atk: 8, speed: 24, atkInterval: 3.2, size: 16, xp: 7, color: '#d07020', accent: '#7aff4a', range: 300, shot: 'poison', catShot: 0.8, tip: '🦂 독침으로 고양이를 노려요!', desc: '꼬리를 치켜들고 독을 쏴 고양이를 노려요.' },
  hedgehog: { id: 'hedgehog', name: '사과 고슴도치', hp: 140, atk: 10, speed: 22, atkInterval: 1.2, size: 17, xp: 6, color: '#8a5a30', accent: '#d03030', move: 'roll', tip: '🦔 가시 공이 되어 굴러와요!', desc: '가시 공으로 말려 굴러와요. 굴러올 땐 아주 단단해요.' },
  cannonrat: { id: 'cannonrat', name: '코르크 대포쥐', hp: 120, atk: 20, speed: 20, atkInterval: 5.0, size: 17, xp: 8, color: '#5a5a68', accent: '#d03030', range: 340, shot: 'cork', tip: '💥 멀리서 대포를 쏴요!', desc: '멀찍이 서서 코르크 대포로 바리케이드를 크게 때려요.' },
  balloonrat: { id: 'balloonrat', name: '풍선 폭격쥐', hp: 70, atk: 6, speed: 32, atkInterval: 4.5, size: 16, xp: 7, color: '#8a8a98', accent: '#d03030', flying: true, range: 270, shot: 'bomb', tip: '🎈 하늘에서 고양이에게 폭탄을 떨어뜨려요!', desc: '풍선을 타고 날아와 고양이들 위로 폭탄을 떨어뜨려요.' },
  antcart: { id: 'antcart', name: '개미 해적 수레', hp: 220, atk: 10, speed: 18, atkInterval: 1.2, size: 22, xp: 8, color: '#c09060', accent: '#d03030', split: { kind: 'ant', count: 6 }, tip: '📦 부서지면 개미가 쏟아져요!', desc: '성냥갑 수레가 부서지면 개미 해적들이 우르르 쏟아져요.' },
  firefly: { id: 'firefly', name: '반딧불 폭탄병', hp: 42, atk: 30, speed: 44, atkInterval: 9, size: 15, xp: 6, color: '#f0d030', accent: '#3a2a20', flying: true, move: 'boom', tip: '💡 배가 번쩍이면 곧 터져요! 먼저 잡아요', desc: '바리케이드 앞에서 배를 번쩍이다가 펑 터져요.' },
};
