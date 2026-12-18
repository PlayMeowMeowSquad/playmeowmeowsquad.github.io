// 플레이어 진행 상황 (브라우저 localStorage에 저장)
import { store } from '../store';
import { CAT_BY_ID, HERO_ID, STARTER_IDS, type Rarity } from '../data/cats';
import { SLOTS, type Slot } from '../data/items';

export interface OwnedCat { level: number; stars: number; shards: number; /** 친밀도 경험치 (출전할수록 쌓임) */ bond?: number; /** 출전 기록 */ rec?: CatRecord; }

/** 고양이별 출전 기록: 출전·승리·총 피해·한 판 최고 피해·MVP 횟수 */
export interface CatRecord { n: number; w: number; dmg: number; best: number; mvp: number; }

export interface Item {
  uid: number;
  slot: Slot;
  rarity: Rarity;
  level: number;
}

export interface DailyState {
  day: string;
  missions: { id: string; prog: number; done: boolean }[];
  bonusDone: boolean;
  /** 출석: 받은 날 수 (7일 주기) 와 마지막으로 받은 날 */
  att: number;
  attDay: string;
}

export interface SaveData {
  version: 1;
  /** 친구 초대: 나를 초대한 친구 / 초대 보상 받았는지 / 내가 초대해서 받은 보상 수 */
  invitedBy?: string;
  /** 도전 단계 선택값 · 스테이지별 최고 도전 단계 · 달성한 도전 과제 */
  challenge?: number;
  chBest?: Record<string, number>;
  feats?: Record<string, boolean>;
  /** 주간 도전: 주 · 최고 점수 · 보상 받음 · 로비에서 선택 */
  weekly?: { week: string; best: number; rewarded: boolean };
  weeklySel?: boolean;
  /** 이미 알려 준 새 기능 */
  seenFeat?: string[];
  /** 고양이 성격 (대장만 직접 고름, 나머지는 기본값) */
  traits?: Record<string, import('../data/traits').TraitId>;
  /** 출전 진형 */
  formation?: import('../data/tactics').Formation;
  /** 우리집 방어선 (바리케이드 단계·포탑 레벨) */
  base?: import('../data/base').BaseState;
  /** 우리집 꾸미기 (테마·소품·장식·문패) */
  decor?: import('../data/decor').DecorState;
  /** 사냥본능(전투 에너지): 개수, 마지막으로 계산한 시각(ms) */
  energy?: { n: number; at: number };
  inviteSent?: boolean;
  inviteRewards?: number;
  coins: number;   // 🪙 레벨업 재화
  tuna: number;    // 🥫 참치캔: 뽑기 재화
  yarn: number;    // 🧶 털실: 장비 강화 재료
  exp: number;     // 집사 경험치
  cats: Record<string, OwnedCat>;
  deck: string[];  // 주인공 제외 최대 4마리
  stages: Record<string, number>; // 스테이지 id → 최고 별 개수
  pulls: number;
  starterBox?: boolean; // 2단계 클리어 선물 상자(10마리)를 받았는지
  tmrGift?: string; // '내일 오면 식구가 돼요' 약속을 한 날 (today() 형식)
  tmrGiftDone?: boolean; // 그 선물을 받았는지
  items: Item[];
  equip: Partial<Record<Slot, number>>; // 부위 → 아이템 uid
  nextItemUid: number;
  napAt: number;       // 낮잠 보상 마지막 수령 시각(ms)
  freeDay: string;     // 무료 상자를 받은 날짜 (YYYY-MM-DD)
  selectedStage: string;
  seen: string[];      // 발견한 적 종류
  introSeen?: boolean; // 시작 스토리를 봤는지
  tutorialDone?: boolean; // 첫 판 안내를 끝냈는지
  hardMode?: boolean;  // 로비에서 어려움 모드 선택
  ch2Seen?: boolean;   // 2장 컷씬을 봤는지
  cloudAsked?: boolean; // 첫 승리 뒤 '이메일로 저장 지키기'를 권했는지
  guide?: number;       // 첫 승리 뒤 로비 안내 단계 (0=끝)
  ads?: { day: string; n: Record<string, number> }; // 오늘 광고로 받은 횟수
  daily?: DailyState;   // 출석·일일 미션
  endlessBest?: number; // 무한 모드 최고 웨이브
  endlessSel?: boolean; // 로비에서 무한 모드 선택
  endlessHellBest?: number; // 지옥 무한 최고 웨이브
  endlessHell?: boolean; // 지옥 무한 선택
  endlessStart?: number; // 무한 모드 시작 웨이브
  aimLearned?: boolean; // 대장 조준을 한 번이라도 써 봤는지
  heroId?: string;     // 대장 고양이 (없으면 치즈)
  heroName?: string;   // 대장 고양이에게 붙인 이름
  savedAt?: number;    // 마지막 저장 시각 (클라우드와 비교용)
}

const KEY = 'catwar.save.v1';

/** 처음 고른 대장 고양이를 저장에 반영: 보유시키고, 시작 고양이 3마리는 유지 */
export function chooseHero(save: SaveData, id: string, name: string): void {
  save.heroId = id;
  save.heroName = name.trim().slice(0, 8) || undefined;
  if (!save.cats[id]) save.cats[id] = { level: 1, stars: 1, shards: 0 };
  // 시작 고양이 중 하나를 골랐으면 그 자리는 치즈가 채운다
  if (id !== 'cheese' && !save.cats.cheese) save.cats.cheese = { level: 1, stars: 1, shards: 0 };
}

/** 저장 코드 (다른 기기로 옮기기) */
export function exportSave(save: SaveData): string {
  return 'CATWAR1:' + btoa(unescape(encodeURIComponent(JSON.stringify(save))));
}

/** 저장 코드를 읽어 이 기기에 덮어쓴다. 성공하면 true */
export function importSave(code: string): boolean {
  try {
    const body = code.trim().replace(/^CATWAR1:/, '');
    const data = JSON.parse(decodeURIComponent(escape(atob(body))));
    if (!data || typeof data !== 'object' || !data.cats || !data.cats.cheese) return false;
    store.setItem(KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}
export const DECK_SIZE = 5;

export function newSave(): SaveData {
  const cats: Record<string, OwnedCat> = {};
  for (const id of [HERO_ID, ...STARTER_IDS]) cats[id] = { level: 1, stars: 1, shards: 0 };
  return {
    version: 1, coins: 300, tuna: 300, yarn: 0, exp: 0, cats, deck: [...STARTER_IDS], stages: {}, pulls: 0,
    // 시작 장비: 기본 목걸이와 장난감
    items: [{ uid: 1, slot: 'collar', rarity: 'N', level: 1 }, { uid: 2, slot: 'toy', rarity: 'N', level: 1 }],
    equip: { collar: 1, toy: 2 }, nextItemUid: 3, napAt: Date.now(), freeDay: '', selectedStage: 's1', seen: [],
  };
}

export function loadSave(): SaveData {
  try {
    const raw = store.getItem(KEY);
    if (raw) {
      const data = JSON.parse(raw) as SaveData;
      if (data && data.version === 1 && data.cats && data.cats[data.heroId ?? HERO_ID]) {
        // 예전 저장 데이터에 새 항목 채우기
        const base = newSave();
        data.yarn ??= 0;
        data.exp ??= 0;
        if (!Array.isArray(data.items)) { data.items = base.items; data.equip = base.equip; data.nextItemUid = base.nextItemUid; }
        data.equip ??= {};
        data.nextItemUid ??= Math.max(0, ...data.items.map((i) => i.uid)) + 1;
        data.napAt ??= Date.now();
        data.freeDay ??= '';
        data.selectedStage ??= 's1';
        data.seen ??= [];
        for (const id of Object.keys(data.cats)) if (!CAT_BY_ID[id]) delete data.cats[id];
        data.deck = data.deck.filter((id) => data.cats[id] && id !== HERO_ID).slice(0, DECK_SIZE);
        for (const s of SLOTS) if (data.equip[s] !== undefined && !data.items.some((i) => i.uid === data.equip[s])) delete data.equip[s];
        return data;
      }
    }
  } catch {
    /* 저장소를 쓸 수 없으면 새로 시작 */
  }
  return newSave();
}

/** 저장할 때마다 불리는 콜백 (클라우드 저장) */
let onWrite: ((data: SaveData) => void) | null = null;
export function setOnWrite(fn: (data: SaveData) => void): void { onWrite = fn; }

export function writeSave(data: SaveData): void {
  data.savedAt = Date.now();
  try {
    store.setItem(KEY, JSON.stringify(data));
  } catch {
    /* 사생활 보호 모드 등 */
  }
  onWrite?.(data);
}

/** 다른 곳(클라우드)에서 받은 저장으로 이 기기 저장을 바꾼다 */
export function replaceLocalSave(data: SaveData): void {
  try { store.setItem(KEY, JSON.stringify(data)); } catch { /* */ }
}

export function resetSave(): SaveData {
  try { store.removeItem(KEY); } catch { /* noop */ }
  return newSave();
}
