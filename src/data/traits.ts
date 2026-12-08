// 고양이 성격: 딴짓의 종류와, 딴짓하는 고양이를 '빨리' 깨웠을 때의 각성 효과가 달라진다
import type { MishapKind } from '../game';

export type TraitId = 'scaredy' | 'foodie' | 'sleepy' | 'hunter' | 'sweetie';
export interface TraitDef {
  id: TraitId; name: string; emoji: string;
  /** 자주 하는 딴짓 */
  mishap: MishapKind | null;
  /** 상시 특성 · 각성 설명 */
  passive: string; awaken: string;
  /** 각성 이펙트 그림 */
  fx: string;
}
export const TRAITS: Record<TraitId, TraitDef> = {
  scaredy: { id: 'scaredy', name: '겁쟁이', emoji: '😿', mishap: 'butterfly', passive: '바리케이드가 절반 아래면 공격 속도 +25%', awaken: '깜짝 각성: 5초간 공격력 +80%', fx: 'awaken-paw' },
  foodie: { id: 'foodie', name: '먹보', emoji: '😋', mishap: 'snack', passive: '츄르 도둑쥐에게 피해 3배', awaken: '배부른 각성: 5초간 공격력 +60%, 공격 속도 +30%', fx: 'awaken-rainbow' },
  sleepy: { id: 'sleepy', name: '잠꾸러기', emoji: '😴', mishap: 'sleep', passive: '졸음이 길지만 깨우면 크게 각성', awaken: '번개 각성: 6초간 공격 속도 +90%', fx: 'awaken-bolt' },
  hunter: { id: 'hunter', name: '사냥꾼', emoji: '😼', mishap: 'butterfly', passive: '날짐승에게 피해 +20%', awaken: '사냥 본능 각성: 5초간 공격력 +70%', fx: 'awaken-fire' },
  sweetie: { id: 'sweetie', name: '애교쟁이', emoji: '😻', mishap: null, passive: '딴짓을 절반만 해요', awaken: '애교 각성: 바리케이드 8% 회복, 고양이 모두 회복', fx: 'awaken-heart' },
};
export const TRAIT_IDS = Object.keys(TRAITS) as TraitId[];
/** 고양이별 기본 성격 (대장은 집사가 직접 고를 수 있다) */
export const DEFAULT_TRAIT: Record<string, TraitId> = {
  cheese: 'foodie', godeungeo: 'scaredy', huindungi: 'sweetie', chaos: 'hunter', cheesetabby: 'foodie', tuxedo: 'hunter',
  samsaek: 'sweetie', russianblue: 'scaredy', scottish: 'sleepy', munchkin: 'foodie', persian: 'sleepy', mainecoon: 'sleepy',
  siamese: 'hunter', cow: 'foodie', americanshort: 'scaredy', abyssinian: 'hunter', norwegian: 'sleepy', ragdoll: 'sweetie',
  bengal: 'hunter', sphynx: 'scaredy',
  bombay: 'hunter', havana: 'foodie', mau: 'hunter', lykoi: 'scaredy', turkishvan: 'sweetie', bobtail: 'sweetie', selkirk: 'sleepy',
  devon: 'foodie', curl: 'scaredy', whitemackerel: 'foodie', britgold: 'sleepy', pixiebob: 'hunter', mustache: 'foodie', burmilla: 'sweetie',
  manx: 'scaredy', himalayan: 'sleepy', toyger: 'hunter', snowshoe: 'scaredy', singapura: 'foodie', lioncut: 'sleepy',
};
export function traitOf(id: string, saved?: Record<string, TraitId>): TraitDef {
  return TRAITS[saved?.[id] ?? DEFAULT_TRAIT[id] ?? 'sweetie'];
}
/** 빨리 깨워야 각성 (딴짓 시작 후 이 시간 안에 톡) */
export const AWAKEN_WINDOW = 2.5;
