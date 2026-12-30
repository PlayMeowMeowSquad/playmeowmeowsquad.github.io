import { CATS, HERO_ID, STARTER_IDS } from './data/cats';
declare const __ART_V__: string;
/** 그림 캐시 꼬리표 (빌드마다 바뀜) */
export const ART_V = __ART_V__;
// 외부 그림(PNG/JPG) 교체 시스템.
// public/art/manifest.json 예시:
//   { "godeungeo": ["back", "face"],                              → godeungeo-back.png, godeungeo-face.png
//     "cheese": { "face": "cheese-face.jpg", "faceFocus": [0.52, 0.6, 0.3] } }
// faceFocus = [얼굴 중심 x, y, 반지름] (그림 가로 대비 비율). 동그란 아이콘으로 자를 때 사용.
export type ArtKind = 'back' | 'face' | 'card' | 'full';

type Entry = ArtKind[] | Partial<Record<ArtKind, string>> & { faceFocus?: [number, number, number]; fullFocus?: [number, number, number] };

const images = new Map<string, HTMLImageElement>();

/** 로딩 화면용 진행도 */
export const artProgress = { done: 0, total: 0 };
function track<T>(p: Promise<T>): Promise<T> {
  artProgress.total++;
  return p.finally(() => { artProgress.done++; });
}
/**
 * 첫 전투 전에 꼭 필요하지 않은 그림 (큰 전신 그림·스토리 컷·뒤쪽 스테이지 배경)은 게임이 시작된 뒤에 받는다.
 * 포털은 '첫 플레이까지 받은 용량'을 보고 노출을 정한다 (모바일 홈 20MB 이하).
 */
const later: (() => void)[] = [];
let laterStarted = false;
// 첫 판(1장 초반)에 안 나오는 그림은 게임 시작 뒤에 받는다 → 첫 화면까지 받는 양을 줄인다
const EARLY_ENEMIES = ['mouse', 'ant', 'roach', 'mosquito', 'spider', 'thief'];
const isLaterWorld = (id: string): boolean => {
  if (id.startsWith('story-') || ['bg-living', 'bg-kitchen', 'bg-attic', 'bg-bathroom', 'bg-balcony', 'bg-garden', 'bg-map', 'badge-ch2'].includes(id)) return true;
  if (id.startsWith('boss-')) return true;
  if (id.startsWith('decor-') || id.startsWith('eq-') || id.startsWith('ch-') || id.startsWith('trait-')) return true;
  const en = /^enemy-([a-z]+)/.exec(id);
  if (en) return !EARLY_ENEMIES.includes(en[1]);
  const cat = /^(?:atk|front)-([a-z]+)$/.exec(id);
  if (cat) return cat[1] !== HERO_ID && !STARTER_IDS.includes(cat[1]);
  return false;
};
/** 미뤄 둔 그림 받기 시작 (한 번만) */
export function loadDeferredArt(): void {
  if (laterStarted) return;
  laterStarted = true;
  for (const f of later.splice(0)) f();
}
/** 미뤄 둔 고양이 그림을 받기 시작하는 함수 (`${id}-${kind}`별) */
const catGo = new Map<string, () => void>();
/** 미뤄 둔 배경·소품 그림을 받기 시작하는 함수 (그림 id별) */
const worldGo = new Map<string, () => void>();
/** 이번 판에 나올 고양이들의 그림은 미루지 않고 지금 받는다 (이어하기로 바로 스킬 카드가 뜰 때 대비) */
export function loadCatArtNow(ids: string[]): void {
  for (const id of ids) for (const k of ['back', 'face', 'full'] as ArtKind[]) catGo.get(`${id}-${k}`)?.();
}
/** 고양이 그림 중 원하는 종류만 지금 받는다 (서바이버: 얼굴만 먼저, 뒷모습은 안 씀) */
export function loadCatKindsNow(ids: string[], kinds: ArtKind[]): void {
  for (const id of ids) for (const k of kinds) catGo.get(`${id}-${k}`)?.();
}
/** 이번 판 배경처럼 당장 필요한 미뤄 둔 그림을 지금 받는다 */
export function loadWorldNow(ids: string[]): void {
  for (const id of ids) worldGo.get(id)?.();
}
/** 그림이 있긴 한데 아직 받는 중인지 (받는 동안 코드 그림 대신 비워 두려고) */
export function artPending(id: string, kind: ArtKind): boolean {
  const img = images.get(`${id}-${kind}`);
  if (!img || img.dataset.err) return false;
  return !img.src || !img.complete || img.naturalWidth === 0;
}
const focus = new Map<string, [number, number, number]>();
const fullFocus = new Map<string, [number, number, number]>();

/** first: 첫 화면까지 꼭 받을 고양이 (대장·처음 고양이·데리고 있는 고양이). 나머지 고양이 그림은 게임에 들어간 뒤 받는다 */
export async function loadArt(first: string[]): Promise<void> {
  const firstSet = new Set(first);
  try {
    const res = await fetch('art/manifest.json', { cache: 'no-cache' });
    if (!res.ok) return;
    const manifest = (await res.json()) as Record<string, Entry>;
    const loads: Promise<void>[] = [];
    for (const [id, entry] of Object.entries(manifest)) {
      const files: [ArtKind, string][] = Array.isArray(entry)
        ? entry.map((k) => [k, `${id}-${k}.png`])
        : (['back', 'face', 'card', 'full'] as ArtKind[]).filter((k) => typeof entry[k] === 'string').map((k) => [k, entry[k] as string]);
      if (!Array.isArray(entry) && entry.faceFocus) focus.set(id, entry.faceFocus);
      if (!Array.isArray(entry) && entry.fullFocus) fullFocus.set(id, entry.fullFocus);
      for (const [kind, file] of files) {
        const img = new Image();
        images.set(`${id}-${kind}`, img);
        const go = (): void => { if (!img.src) img.src = `art/cats/${file}?v=${ART_V}`; };
        if (kind === 'full' || kind === 'card' || !firstSet.has(id)) {
          img.onerror = () => { img.dataset.err = '1'; };
          catGo.set(`${id}-${kind}`, go);
          if (!laterStarted) { later.push(go); continue; }
        }
        loads.push(track(new Promise((ok) => { img.onload = () => ok(); img.onerror = () => { img.dataset.err = '1'; ok(); }; })));
        go();
      }
    }
    await Promise.all(loads);
  } catch {
    /* 그림이 없으면 코드로 그린 그림 사용 */
  }
}

export function getArt(id: string, kind: ArtKind): HTMLImageElement | null {
  const img = images.get(`${id}-${kind}`);
  return img && img.complete && img.naturalWidth > 0 ? img : null;
}

/** 얼굴 그림을 (cx, cy) 중심 반지름 r 원 안에 얼굴이 꽉 차도록 그린다 */
export function drawFaceArtCircle(ctx: CanvasRenderingContext2D, id: string, img: HTMLImageElement, cx: number, cy: number, r: number): void {
  const [fx, fy, fr] = focus.get(id) ?? [0.5, 0.5, 0.5];
  const scale = r / (fr * img.naturalWidth);
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.drawImage(img, cx - fx * img.naturalWidth * scale, cy - fy * img.naturalHeight * scale, img.naturalWidth * scale, img.naturalHeight * scale);
  ctx.restore();
}

export function getFocus(id: string): [number, number, number] {
  return focus.get(id) ?? [0.5, 0.5, 0.5];
}

/** 얼굴 중심으로 정사각형을 잘라 (dx,dy,size) 칸에 그린다 */
export function drawFaceArtSquare(ctx: CanvasRenderingContext2D, id: string, img: HTMLImageElement, dx: number, dy: number, size: number): void {
  const [fx, fy, fr] = getFocus(id);
  const side = Math.min(img.naturalWidth, img.naturalHeight, fr * 2.7 * img.naturalWidth);
  const sx = Math.max(0, Math.min(img.naturalWidth - side, fx * img.naturalWidth - side / 2));
  const sy = Math.max(0, Math.min(img.naturalHeight - side, fy * img.naturalHeight - side / 2));
  ctx.drawImage(img, sx, sy, side, side, dx, dy, size, size);
}

/** 전신 일러스트에서 상반신(얼굴~허리)을 잘라 (dx,dy,dw,dh) 칸에 그린다 */
export function drawBustArt(ctx: CanvasRenderingContext2D, id: string, img: HTMLImageElement, dx: number, dy: number, dw: number, dh: number): void {
  const [fx, fy, fr] = fullFocus.get(id) ?? getFocus(id);
  const W = img.naturalWidth;
  const H = img.naturalHeight;
  let sw = Math.min(W, fr * W * 4.2);
  let sh = (sw * dh) / dw;
  if (sh > H) { sh = H; sw = (sh * dw) / dh; }
  const sx = Math.max(0, Math.min(W - sw, fx * W - sw / 2));
  const sy = Math.max(0, Math.min(H - sh, fy * H - fr * W * 1.25));
  ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
}

// ───────────── 적·배경·아이콘 그림 (public/art/world) ─────────────
// 파일이 없으면 기존처럼 코드로 그린 그림/이모지를 쓴다.
export const WORLD_FILES: Record<string, string> = {};
/** 새 도적단 20종: 걷기 2장 · 특수 동작 · 쓰러짐까지 다 있다 */
/** 보스 6마리: 평소·걷기2·기 모으기·분노·쓰러짐이 한 디자인으로 통일된 세트 */
const BOSS_ART = ['ratking', 'roachgen', 'spiderqueen', 'toadking', 'crowboss', 'ratemperor'];
/** 때리는 순간 그림이 있는 기존 적 */
export const ATK_ART = new Set(['roach', 'mosquito', 'spider', 'centipede', 'wasp', 'mole', 'ant', 'mouse', 'shieldmouse', 'slug', 'pigeon', 'frog', 'beetle', 'goldmouse', 'thief', 'fly']);
const NEW_ENEMIES = ['ladybug', 'grasshopper', 'flea', 'pillbug', 'snail', 'earwig', 'squirrel', 'hamster', 'moth', 'ninjarat', 'rhinobeetle', 'bee', 'gecko', 'bat', 'scorpion', 'hedgehog', 'cannonrat', 'balloonrat', 'antcart', 'firefly'];
const ENEMY_ART = ['ant', 'mouse', 'roach', 'mosquito', 'spider', 'ratking', 'fly', 'shieldmouse', 'roachgen', 'spiderqueen',
  'slug', 'centipede', 'pigeon', 'wasp', 'mole', 'frog', 'goldmouse', 'beetle', 'toadking', 'crowboss', 'ratemperor', 'slingrat', 'thief', 'bombmole', 'webmage', ...NEW_ENEMIES];
/** 걷기 2번째 동작 그림이 있는 적 */
const WALK_B = ['ant', 'mouse', 'roach', 'mosquito', 'spider', 'fly', 'shieldmouse', 'slug', 'centipede', 'pigeon', 'wasp', 'frog', 'goldmouse', 'beetle', 'crowboss', 'slingrat', 'thief', 'bombmole', 'webmage', 'mole', ...NEW_ENEMIES, ...BOSS_ART];
for (const id of ['slingrat', 'bombmole', 'webmage', ...NEW_ENEMIES, ...BOSS_ART]) WORLD_FILES[`enemy-${id}-aim`] = `enemies/${id}-aim.webp`; // 공격 직전 포즈 (보스는 돌진·도약 기 모으기)
for (const id of ATK_ART) WORLD_FILES[`enemy-${id}-atk`] = `enemies/${id}-atk.webp`; // 바리케이드를 때리는 순간
// 생쥐·황금쥐·방패쥐·개미·모기·거미·파리·두더지는 한 장에서 같이 그린 세트(기본·걷기2·쓰러짐)로 통일됨
for (const b of ['ratking', 'roachgen', 'spiderqueen', 'toadking', 'crowboss', 'ratemperor']) WORLD_FILES[`enemy-${b}-rage`] = `enemies/${b}-rage.webp`; // 보스 분노
for (const id of ENEMY_ART) {
  WORLD_FILES[`enemy-${id}`] = `enemies/${id}.webp`;
  if (WALK_B.includes(id)) WORLD_FILES[`enemy-${id}-b`] = `enemies/${id}-b.webp`; // 걷기 2번째 동작
  WORLD_FILES[`enemy-${id}-ko`] = `enemies/${id}-ko.webp`; // 쓰러진 모습
}
for (const id of CATS.map((c) => c.id)) WORLD_FILES[`atk-${id}`] = `attack/${id}.webp`;
for (const id of ['vacuum', 'web', 'girl-happy', 'girl-worried', 'girl-cry', 'barricade', 'barricade-0', 'barricade-1', 'barricade-2',
  'box', 'box-open', 'boss-ratking', 'boss-roachgen', 'boss-spiderqueen',
  'boss-toadking', 'boss-crowboss', 'boss-ratemperor', 'badge-ch2',
  'base-tier-1', 'base-tier-2', 'base-tier-3', 'base-tier-4', 'base-tier-5', 'turret-spray', 'turret-ball', 'turret-feather',
  'mishap-butterfly', 'mishap-sleep', 'mishap-snack', 'pebble', 'aura-gold', 'aura-purple', 'bomb', 'webdome', 'fx-reticle', 'fx-warn', 'fx-blast', 'fx-alert', 'fx-webbreak', 'fx-dizzy', 'fx-poof',
  ...['paw', 'heart', 'bolt', 'fire', 'rainbow'].map((k) => `awaken-${k}`),
  ...['heart', 'sweat', 'anger', 'sparkle', 'question'].map((k) => `emo-${k}`),
  ...['polaroid', 'ribbon', 'medal', 'tape', 'confetti', 'paws', 'footprints', 'fishbone', 'crown', 'heartbubble'].map((k) => `card-${k}`),
  ...['plant', 'tulip', 'sunflower', 'ribbon', 'yarnball', 'fish', 'balloon', 'teddy', 'lamp', 'cake', 'crown', 'castle', 'catbed'].map((d) => `decor-${d}`)]) WORLD_FILES[id] = `props/${id}.webp`;
for (const id of ['claw', 'spark', 'boom', 'poof', 'splash', 'zap', 'heal', 'notes', 'slime', 'sting', 'tongue', 'feather', 'dirt', 'coins', 'ring', 'meteor',
  'shadow', 'file', 'swat', 'moon', 'whirl', 'coin', 'sheep', 'jack', 'gust', 'sand', 'heat', 'chomp', 'kibble', 'stamp', 'bubble', 'tail', 'cub', 'crash', 'bowl', 'mane',
  'pounce', 'bell', 'bigpaw', 'quake', 'laser', 'wheel', 'hairball', 'mouse', 'dome', 'post', 'jelly', 'yarnhit',
  'acorn', 'poison', 'cork', 'fusebomb', 'powder', 'honey', 'smoke', 'flash']) WORLD_FILES[`fx-${id}`] = `fx/${id}.webp`;
for (const id of ['lobby', 'map', 'bathroom', 'balcony', 'garden']) WORLD_FILES[`bg-${id}`] = `bg/${id}.jpg`;
for (const id of CATS.map((c) => c.id)) WORLD_FILES[`front-${id}`] = `front/${id}.webp`;
for (const id of ['1', '2', '3', '4', '5', '6', '7', 'title', 'c2-1', 'c2-2', 'c2-3', 'title-ch2']) WORLD_FILES[`story-${id}`] = `story/${id}.jpg`;
for (const id of ['entrance', 'living', 'kitchen', 'attic']) WORLD_FILES[`bg-${id}`] = `bg/${id}.jpg`;
export const ICON_IDS = [
  'coin', 'tuna', 'yarn', 'chest', 'chest-open', 'chest-royal',
  ...CATS.map((c) => `w-${c.id}`),
  'g-snack', 'g-tuna', 'g-catnip', 'rally', 'atk', 'def',
  'tab-shop', 'tab-bag', 'tab-battle', 'tab-cats', 'tab-map', 'btn-nap', 'btn-settings', 'btn-gift', 'btn-base',
  ...['home', 'gift', 'daily', 'stats', 'invite', 'settings', 'intel', 'smart', 'decor', 'base', 'gear', 'meet', 'nap', 'time', 'ff', 'reroll', 'heal', 'mvp',
    'challenge', 'weekly', 'feat', 'bond', 'alert', 'retreat'].map((k) => `ui-${k}`),
  ...['clear', 'rain', 'blackout', 'cleaning', 'fishparty', 'windy', 'festival'].map((k) => `w-${k}`),
  ...['bug', 'beast', 'flyer', 'heavy'].map((k) => `fam-${k}`), ...['wide', 'left', 'center', 'right'].map((k) => `form-${k}`),
  ...[1, 2, 3, 4, 5, 6, 7, 9, 10].map((k) => `ch-${k}`),
  'trait-scaredy', 'trait-foodie', 'trait-sleepy', 'trait-hunter', 'trait-sweetie', 'emg-bell', 'emg-bomb', 'emg-crisis', 'emg-button', 'emg-trophy',
  'eq-hat-SR', 'eq-hat-SSR', 'eq-toy-N', 'eq-toy-SSR', 'eq-cushion-N', 'eq-cushion-SR', 'eq-cushion-SSR',
  'eq-bowl-N', 'eq-bowl-R', 'eq-bowl-SR', 'eq-bell-N', 'eq-bell-R', 'eq-bell-SR', 'eq-bell-SSR',
  'eq-collar-N', 'eq-collar-R', 'eq-collar-SR', 'eq-collar-SSR', 'eq-hat-N', 'eq-hat-R', 'eq-toy-R', 'eq-toy-SR', 'eq-cushion', 'eq-bowl', 'eq-bell',
];
for (const id of ICON_IDS) WORLD_FILES[id] = `icons/${id}.webp`;

const world = new Map<string, HTMLImageElement>();

const loadWorldFile = (id: string, file: string): Promise<void> => new Promise<void>((ok) => {
  const img = new Image();
  img.onload = () => { world.set(id, img); ok(); };
  img.onerror = () => ok();
  img.src = `art/world/${file}?v=${ART_V}`;
});
/** loadWorldFirst 로 이미 받은 그림 (loadWorldArt 가 다시 받지 않게) */
const worldFirst = new Set<string>();
/** 이 그림들만 먼저 받는다 (서바이버 첫 판: 첫 1분에 보이는 것만 받고 바로 시작) */
export async function loadWorldFirst(ids: string[]): Promise<void> {
  await Promise.all(ids.filter((id) => WORLD_FILES[id] && !worldFirst.has(id)).map((id) => { worldFirst.add(id); return track(loadWorldFile(id, WORLD_FILES[id])); }));
}
export async function loadWorldArt(): Promise<void> {
  const load = loadWorldFile;
  const now = Object.entries(WORLD_FILES).filter(([id, file]) => {
    if (worldFirst.has(id)) return false;
    if (!isLaterWorld(id) || laterStarted) return true;
    let started = false;
    const go = (): void => { if (!started) { started = true; void load(id, file); } };
    worldGo.set(id, go);
    later.push(go);
    return false;
  });
  await Promise.all(now.map(([id, file]) => track(load(id, file))));
}

export function getWorld(id: string): HTMLImageElement | null {
  return world.get(id) ?? null;
}

/** DOM용 아이콘 태그 (그림이 없으면 대신 쓸 이모지) */
export function iconHtml(id: string, fallback: string, cls = 'ico-img'): string {
  return world.has(id) ? `<img class="${cls}" src="art/world/${WORLD_FILES[id]}?v=${ART_V}" alt="">` : fallback;
}
