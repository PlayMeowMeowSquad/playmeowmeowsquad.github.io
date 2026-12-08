// 수집 가능한 고양이 도감
import { WEAPONS, type WeaponDef } from './weapons';

export type Rarity = 'N' | 'R' | 'SR' | 'SSR';
export const RARITY_ORDER: Rarity[] = ['N', 'R', 'SR', 'SSR'];
export const RARITY_COLOR: Record<Rarity, string> = { N: '#9aa5b1', R: '#4fa3ff', SR: '#b06bff', SSR: '#ffb800' };

export type Pattern = 'solid' | 'bicolor' | 'tabby' | 'tuxedo' | 'calico' | 'tortie' | 'point' | 'spotted';

/** 코드로 그리는 고양이 외형 */
export interface CatLook {
  base: string;
  pattern: Pattern;
  patch?: string;     // bicolor/calico/tortie 무늬색
  patch2?: string;    // calico 두번째 무늬색
  stripe?: string;    // tabby 줄무늬색
  belly?: string;     // 배/턱 색 (없으면 base)
  eye: string;
  fold?: boolean;     // 접힌 귀
  shortLegs?: boolean;
  fluffy?: boolean;
  scale?: number;
  accessory?: 'scarf' | 'bell' | 'ribbon' | 'crown' | 'heart';
  /** 아기 고양이 비율: 큰 귀, 큰 눈 */
  kitten?: boolean;
}

export interface CatDef {
  id: string;
  name: string;
  breed: string;
  rarity: Rarity;
  role: string;
  hero?: boolean;
  /** 바리케이드 체력 기여 */
  hp: number;
  /** 스킬 공격력 기준값 */
  atk: number;
  skillName: string;
  weapon: WeaponDef;
  look: CatLook;
  bio: string;
}

const WHITE = '#fffaf2';
const ORANGE = '#f4a24c';

export const CATS: CatDef[] = [
  {
    id: 'cheese', name: '치즈', breed: '반치즈 코리안숏헤어', rarity: 'SSR', role: '리더', hero: true,
    hp: 420, atk: 20, skillName: '냥냥펀치', weapon: WEAPONS.cheese,
    // 실제 반치즈 코숏 '혜옹이'를 모델로: 연한 치즈색 + 은은한 줄무늬, 이마에서 턱까지 흰 ㅅ자, 큰 귀와 초록빛 눈
    look: { base: WHITE, pattern: 'bicolor', patch: '#eeb47c', stripe: '#d8925a', belly: WHITE, eye: '#a8a86c', accessory: 'heart', kitten: true },
    bio: '소녀가 길에서 데려온 반치즈 코숏. 집을 지키는 냥냥 방위대의 대장이다.',
  },
  {
    id: 'godeungeo', name: '고등어', breed: '고등어태비 코숏', rarity: 'N', role: '탱커',
    hp: 450, atk: 14, skillName: '스크래처 방벽', weapon: WEAPONS.godeungeo,
    look: { base: '#9a9aa6', pattern: 'tabby', stripe: '#55556a', belly: '#e9e6e2', eye: '#9ccf5a' },
    bio: '어디서든 식빵 자세로 버티는 든든한 동네 대장.',
  },
  {
    id: 'huindungi', name: '흰둥이', breed: '흰 코숏', rarity: 'N', role: '원거리',
    hp: 120, atk: 24, skillName: '털실뭉치 던지기', weapon: WEAPONS.huindungi,
    look: { base: WHITE, pattern: 'solid', eye: '#5aa9ff' },
    bio: '털뭉치 던지기를 좋아하는 하얀 코숏. 털이 많이 빠진다.',
  },
  {
    id: 'chaos', name: '카오스', breed: '카오스 코숏', rarity: 'N', role: '돌격',
    hp: 110, atk: 24, skillName: '우다다 할퀴기', weapon: WEAPONS.chaos,
    look: { base: '#3a2e2a', pattern: 'tortie', patch: '#c8742f', eye: '#e8b83a' },
    bio: '새벽 3시만 되면 우다다를 시작하는 카오스 무늬 코숏.',
  },
  {
    id: 'cheesetabby', name: '치즈태비', breed: '치즈태비 코숏', rarity: 'R', role: '근접',
    hp: 220, atk: 24, skillName: '캣휠 굴리기', weapon: WEAPONS.cheesetabby,
    look: { base: ORANGE, pattern: 'tabby', stripe: '#d0702a', belly: '#ffe3c2', eye: '#7cc36b' },
    bio: '온몸이 치즈색인 먹보. 치즈의 먼 친척이라는 소문이 있다.',
  },
  {
    id: 'tuxedo', name: '턱시도', breed: '턱시도 코숏', rarity: 'R', role: '암살',
    hp: 140, atk: 24, skillName: '방울공 저격', weapon: WEAPONS.tuxedo,
    look: { base: '#2e2e38', pattern: 'tuxedo', belly: WHITE, eye: '#e8d23a', accessory: 'bell' },
    bio: '언제나 정장 차림인 신사 고양이. 일격이 매섭다.',
  },
  {
    id: 'samsaek', name: '삼색이', breed: '삼색 코숏', rarity: 'R', role: '지원',
    hp: 200, atk: 10, skillName: '그루밍 수선', weapon: WEAPONS.samsaek,
    look: { base: WHITE, pattern: 'calico', patch: ORANGE, patch2: '#3a3038', eye: '#c9a227', accessory: 'ribbon' },
    bio: '다친 친구를 핥아주는 다정한 삼색 고양이.',
  },
  {
    id: 'russianblue', name: '블루', breed: '러시안 블루', rarity: 'SR', role: '원거리',
    hp: 180, atk: 24, skillName: '깃털 낚싯대', weapon: WEAPONS.russianblue,
    look: { base: '#8c9bb3', pattern: 'solid', eye: '#4fc27a' },
    bio: '낯을 가리지만 실력은 확실한 은빛 저격수.',
  },
  {
    id: 'scottish', name: '폴드', breed: '스코티시 폴드', rarity: 'SR', role: '탱커',
    hp: 650, atk: 24, skillName: '식빵 엉덩방아', weapon: WEAPONS.scottish,
    look: { base: '#e9d3b4', pattern: 'tabby', stripe: '#c39a68', belly: WHITE, eye: '#d98b2b', fold: true },
    bio: '동그란 얼굴과 접힌 귀. 박치기 한 방이면 벌레가 기절한다.',
  },
  {
    id: 'munchkin', name: '먼치', breed: '먼치킨', rarity: 'SR', role: '돌격',
    hp: 160, atk: 24, skillName: '할퀴기 연타', weapon: WEAPONS.munchkin,
    look: { base: WHITE, pattern: 'bicolor', patch: '#8f8a86', belly: WHITE, eye: '#5aa9ff', shortLegs: true },
    bio: '다리는 짧아도 누구보다 빠르다. 궁지에 몰리면 폭주한다.',
  },
  {
    id: 'persian', name: '페르', breed: '페르시안', rarity: 'SR', role: '지원',
    hp: 420, atk: 10, skillName: '골골송', weapon: WEAPONS.persian,
    look: { base: '#fbf3ea', pattern: 'solid', belly: WHITE, eye: '#f5a742', fluffy: true, accessory: 'crown' },
    bio: '곁에 있기만 해도 모두가 힘이 나는 공주님 고양이.',
  },
  {
    id: 'mainecoon', name: '쿤', breed: '메인쿤', rarity: 'SSR', role: '광역 탱커',
    hp: 450, atk: 24, skillName: '거대 냥펀치', weapon: WEAPONS.mainecoon,
    look: { base: '#9b7350', pattern: 'tabby', stripe: '#5e4128', belly: '#f1e3cf', eye: '#e8b83a', fluffy: true },
    bio: '집채만 한 순둥이. 냥펀치 한 번에 벌레 떼가 날아간다.',
  },
  {
    id: 'siamese', name: '샴', breed: '샴', rarity: 'SSR', role: '저격',
    hp: 200, atk: 24, skillName: '레이저 포인터', weapon: WEAPONS.siamese,
    look: { base: '#f3e6cf', pattern: 'point', patch: '#5a4034', eye: '#4aa3ff' },
    bio: '푸른 눈의 명사수. 말이 많고 한 번 노린 벌레는 놓치지 않는다.',
  },
  {
    id: 'cow', name: '젖소', breed: '젖소무늬 코숏', rarity: 'R', role: '폭격',
    hp: 200, atk: 24, skillName: '츄르 폭탄', weapon: WEAPONS.cow,
    look: { base: WHITE, pattern: 'calico', patch: '#2e2e38', patch2: '#2e2e38', belly: WHITE, eye: '#c9a227' },
    bio: '흑백 얼룩이 젖소를 닮은 코숏. 츄르를 아껴 먹다 폭탄처럼 던진다.',
  },
  {
    id: 'americanshort', name: '은비', breed: '아메리칸 숏헤어', rarity: 'R', role: '원거리',
    hp: 180, atk: 24, skillName: '쥐돌이 부메랑', weapon: WEAPONS.americanshort,
    look: { base: '#c9ccd2', pattern: 'tabby', stripe: '#3e4250', belly: '#f2f2f2', eye: '#e8b83a' },
    bio: '은빛 소용돌이 무늬. 쥐돌이 장난감을 던지면 꼭 다시 받아낸다.',
  },
  {
    id: 'abyssinian', name: '아비', breed: '아비시니안', rarity: 'R', role: '함정',
    hp: 170, atk: 24, skillName: '털뭉치 덫', weapon: WEAPONS.abyssinian,
    look: { base: '#c8834e', pattern: 'tabby', stripe: '#a9652f', belly: '#f3d3b0', eye: '#d9b030' },
    bio: '호기심 많은 탐험가. 집안 곳곳에 털뭉치를 숨겨 둔다.',
  },
  {
    id: 'norwegian', name: '노르', breed: '노르웨이숲', rarity: 'SR', role: '연쇄',
    hp: 300, atk: 24, skillName: '정전기 쓰다듬기', weapon: WEAPONS.norwegian,
    look: { base: '#a88a68', pattern: 'tabby', stripe: '#6a5038', belly: WHITE, eye: '#9ccf5a', fluffy: true },
    bio: '겨울에 쓰다듬으면 찌릿! 털 속에 정전기가 가득하다.',
  },
  {
    id: 'ragdoll', name: '구름', breed: '랙돌', rarity: 'SR', role: '보호막',
    hp: 450, atk: 10, skillName: '꾹꾹이 쿠션', weapon: WEAPONS.ragdoll,
    look: { base: '#f6efe6', pattern: 'point', patch: '#8a7a70', belly: WHITE, eye: '#5aa9ff', fluffy: true },
    bio: '안으면 축 늘어지는 구름 같은 고양이. 꾹꾹이로 폭신한 쿠션을 만든다.',
  },
  {
    id: 'bengal', name: '벵이', breed: '벵갈', rarity: 'SSR', role: '사냥꾼',
    hp: 220, atk: 24, skillName: '사냥 본능', weapon: WEAPONS.bengal,
    look: { base: '#e2a24e', pattern: 'spotted', patch: '#5a3a1e', belly: '#fff1d8', eye: '#7cc36b' },
    bio: '작은 표범. 사냥감을 보면 눈빛이 달라진다.',
  },
  {
    id: 'sphynx', name: '스피', breed: '스핑크스', rarity: 'SSR', role: '물대포',
    hp: 200, atk: 24, skillName: '분무기 물총', weapon: WEAPONS.sphynx,
    look: { base: '#f2c4b8', pattern: 'solid', eye: '#7ad0a0', kitten: true },
    bio: '털이 없어 물이 묻어도 끄떡없다. 분무기는 이 고양이의 무기.',
  },  // ───────── 새 고양이 20마리 (2026-12) ─────────
  {
    id: 'bombay', name: '먹물', breed: '봄베이', rarity: 'SSR', role: '흉내쟁이',
    hp: 220, atk: 24, skillName: '그림자 분신', weapon: WEAPONS.bombay,
    look: { base: '#1e1a22', pattern: 'solid', eye: '#e8a23a' },
    bio: '어둠 속에서 눈만 반짝이는 작은 흑표범. 그림자가 동료를 흉내 낸다.',
  },
  {
    id: 'havana', name: '초코', breed: '하바나 브라운', rarity: 'R', role: '방어 파괴',
    hp: 180, atk: 24, skillName: '발톱 갈기', weapon: WEAPONS.havana,
    look: { base: '#6a3e26', pattern: 'solid', eye: '#7cc36b' },
    bio: '외알 안경을 쓴 멋쟁이. 손톱 손질에 진심이라 갑옷도 갈아 버린다.',
  },
  {
    id: 'mau', name: '마우', breed: '이집션 마우', rarity: 'SR', role: '대공',
    hp: 200, atk: 24, skillName: '파리채 점프', weapon: WEAPONS.mau,
    look: { base: '#d6d6d8', pattern: 'spotted', patch: '#3a3a40', belly: '#f2f2f2', eye: '#9ccf5a' },
    bio: '고양이 중 가장 빠른 발. 날벌레만 보면 천장까지 뛰어오른다.',
  },
  {
    id: 'lykoi', name: '늑대', breed: '라이코이', rarity: 'SR', role: '공포',
    hp: 260, atk: 24, skillName: '보름달 하악질', weapon: WEAPONS.lykoi,
    look: { base: '#4a4448', pattern: 'tabby', stripe: '#a8a2a6', belly: '#d9c8c4', eye: '#e8b83a' },
    bio: '듬성듬성한 털 때문에 늑대 고양이라 불린다. 하악! 한 번이면 다들 도망.',
  },
  {
    id: 'turkishvan', name: '반달', breed: '터키시 반', rarity: 'SSR', role: '소용돌이',
    hp: 260, atk: 24, skillName: '욕조 소용돌이', weapon: WEAPONS.turkishvan,
    look: { base: WHITE, pattern: 'bicolor', patch: '#c8742f', belly: WHITE, eye: '#5aa9ff' },
    bio: '물놀이를 사랑하는 오드아이 고양이. 욕조 마개만 보면 신이 난다.',
  },
  {
    id: 'bobtail', name: '복순', breed: '재패니즈 밥테일', rarity: 'R', role: '행운',
    hp: 170, atk: 24, skillName: '복 부르는 손짓', weapon: WEAPONS.bobtail,
    look: { base: WHITE, pattern: 'calico', patch: '#e0803a', patch2: '#2e2a2e', eye: '#e8b83a', accessory: 'bell' },
    bio: '방울 같은 짧은 꼬리. 앞발을 흔들면 금화가 굴러온다는 소문.',
  },
  {
    id: 'selkirk', name: '몽실', breed: '셀커크 렉스', rarity: 'SR', role: '재우기',
    hp: 320, atk: 10, skillName: '양 세기 자장가', weapon: WEAPONS.selkirk,
    look: { base: '#b8b8c4', pattern: 'calico', patch: '#f1d2a4', patch2: WHITE, eye: '#7cc36b', fluffy: true },
    bio: '양털처럼 곱슬곱슬한 고양이. 같이 있으면 누구든 꾸벅꾸벅.',
  },
  {
    id: 'devon', name: '요정', breed: '데본 렉스', rarity: 'R', role: '깜짝',
    hp: 160, atk: 24, skillName: '깜짝 상자', weapon: WEAPONS.devon,
    look: { base: '#d9a66a', pattern: 'tabby', stripe: '#b98448', belly: '#f1d8b4', eye: '#e8b83a', kitten: true },
    bio: '박쥐 같은 큰 귀의 장난꾸러기. 상자 속에 뭘 숨겼는지 아무도 모른다.',
  },
  {
    id: 'curl', name: '또르', breed: '아메리칸 컬', rarity: 'N', role: '바람',
    hp: 140, atk: 20, skillName: '드라이어 바람', weapon: WEAPONS.curl,
    look: { base: '#9a94a8', pattern: 'solid', eye: '#e8c23a' },
    bio: '귀가 뒤로 동글 말린 멋쟁이. 드라이어 바람을 무서워하지 않는다.',
  },
  {
    id: 'whitemackerel', name: '얼룩', breed: '흰고등어 코리안숏헤어', rarity: 'N', role: '약화',
    hp: 160, atk: 20, skillName: '모래 뿌리기', weapon: WEAPONS.whitemackerel,
    look: { base: WHITE, pattern: 'bicolor', patch: '#8a8a94', stripe: '#4a4a56', belly: WHITE, eye: '#e8b83a' },
    bio: '모래 파기 대장. 화장실 청소를 하면 꼭 와서 다시 판다.',
  },
  {
    id: 'britgold', name: '골디', breed: '브리티시 숏헤어 골든', rarity: 'SR', role: '장판',
    hp: 380, atk: 24, skillName: '전기장판 깔기', weapon: WEAPONS.britgold,
    look: { base: '#efc27a', pattern: 'solid', belly: '#fbe7c4', eye: '#7cc36b', scale: 1.08 },
    bio: '하루 20시간 전기장판 위에서 지내는 통통한 금빛 고양이.',
  },
  {
    id: 'pixiebob', name: '밥', breed: '픽시밥', rarity: 'SSR', role: '보스 사냥',
    hp: 300, atk: 24, skillName: '앙 깨물기', weapon: WEAPONS.pixiebob,
    look: { base: '#a07a54', pattern: 'spotted', patch: '#5a4030', belly: '#e8d6bc', eye: '#e8b83a' },
    bio: '살쾡이를 닮은 숲의 고양이. 발가락이 많아서 한 번 잡으면 안 놓는다.',
  },
  {
    id: 'mustache', name: '수염', breed: '콧수염 코리안숏헤어', rarity: 'N', role: '산탄',
    hp: 150, atk: 20, skillName: '사료 그릇 엎기', weapon: WEAPONS.mustache,
    look: { base: WHITE, pattern: 'tuxedo', belly: WHITE, eye: '#e8b83a' },
    bio: '코 밑 검은 무늬가 신사의 콧수염 같다. 밥그릇을 엎는 게 취미.',
  },
  {
    id: 'burmilla', name: '은실', breed: '버밀라', rarity: 'R', role: '표식',
    hp: 170, atk: 24, skillName: '발도장 찍기', weapon: WEAPONS.burmilla,
    look: { base: '#ecebef', pattern: 'tabby', stripe: '#a8a8b2', belly: WHITE, eye: '#7cc36b', accessory: 'ribbon' },
    bio: '은빛 끝털과 짙은 아이라인. 마음에 드는 곳엔 꼭 발도장을 남긴다.',
  },
  {
    id: 'manx', name: '동글', breed: '맹크스', rarity: 'R', role: '연쇄 폭발',
    hp: 190, atk: 24, skillName: '뽁뽁이 터뜨리기', weapon: WEAPONS.manx,
    look: { base: '#9aa0b4', pattern: 'tortie', patch: '#f1c28e', eye: '#9ccf5a' },
    bio: '꼬리가 없어 토끼처럼 폴짝 뛴다. 뽁뽁이 터뜨리는 소리를 제일 좋아한다.',
  },
  {
    id: 'himalayan', name: '불꽃', breed: '히말라얀', rarity: 'SR', role: '근접 수비',
    hp: 360, atk: 24, skillName: '꼬리 휩쓸기', weapon: WEAPONS.himalayan,
    look: { base: '#f8efe2', pattern: 'point', patch: '#d8803a', belly: WHITE, eye: '#5aa9ff', fluffy: true },
    bio: '얼굴과 꼬리 끝이 불꽃색인 공주님. 꼬리 한 번이면 벽 앞이 깨끗해진다.',
  },
  {
    id: 'toyger', name: '범이', breed: '토이거', rarity: 'SSR', role: '소환',
    hp: 280, atk: 24, skillName: '새끼 호랑이 출동', weapon: WEAPONS.toyger,
    look: { base: '#f0902a', pattern: 'tabby', stripe: '#4a2a14', belly: '#fff1d8', eye: '#e8b83a' },
    bio: '작은 호랑이. 호루라기를 불면 줄무늬 새끼들이 우르르 달려 나온다.',
  },
  {
    id: 'snowshoe', name: '장화', breed: '스노우슈', rarity: 'N', role: '낙하',
    hp: 150, atk: 20, skillName: '선반 물건 떨구기', weapon: WEAPONS.snowshoe,
    look: { base: '#efe9e2', pattern: 'point', patch: '#6a6070', belly: WHITE, eye: '#5aa9ff' },
    bio: '흰 장화를 신은 듯한 발. 선반 위 물건을 하나씩 밀어 떨어뜨린다.',
  },
  {
    id: 'singapura', name: '콩알', breed: '싱가푸라', rarity: 'SR', role: '재촉',
    hp: 220, atk: 10, skillName: '아침밥 재촉', weapon: WEAPONS.singapura,
    look: { base: '#d8c0a0', pattern: 'tabby', stripe: '#a0805a', belly: '#f4e6d0', eye: '#c9a227', kitten: true, scale: 0.85 },
    bio: '세상에서 가장 작은 고양이. 밥때가 되면 세상에서 가장 시끄럽다.',
  },
  {
    id: 'lioncut', name: '사자', breed: '라이언컷 장모', rarity: 'R', role: '성장',
    hp: 200, atk: 24, skillName: '갈기 자라기', weapon: WEAPONS.lioncut,
    look: { base: '#f0b46a', pattern: 'solid', belly: '#fbe2c0', eye: '#e8b83a', fluffy: true },
    bio: '여름 미용으로 사자가 되었다. 싸울수록 갈기가 다시 자란다.',
  },
];

export const CAT_BY_ID: Record<string, CatDef> = Object.fromEntries(CATS.map((c) => [c.id, c]));
/** 대장(주인공) 고양이. 처음 시작할 때 고르거나 설정에서 바꿀 수 있다 */
export let HERO_ID = 'cheese';
/** 대장은 등급과 상관없이 같은 기본 능력치 (외모로 골라도 손해 없게) */
export const LEADER_BASE = { hp: 420, atk: 20 };
const ORIGINAL_NAME = new Map(CATS.map((c) => [c.id, c.name]));
export function originalName(id: string): string { return ORIGINAL_NAME.get(id) ?? id; }

/** 대장 고양이와 이름 정하기 (이름은 그 고양이 표시 이름을 바꾼다) */
export function setHero(id: string, name?: string): void {
  if (!CAT_BY_ID[id]) id = 'cheese';
  HERO_ID = id;
  for (const c of CATS) { c.hero = c.id === id; c.name = ORIGINAL_NAME.get(c.id)!; }
  const n = name?.trim();
  if (n) CAT_BY_ID[id].name = n.slice(0, 8);
}
export const STARTER_IDS = ['godeungeo', 'huindungi', 'chaos'];
