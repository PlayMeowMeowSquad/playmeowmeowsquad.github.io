// 로비 (DOM): 하단 5탭 — 상점 · 가방 · 전투 · 고양이 · 지도
import { drawFaceArtCircle, drawFaceArtSquare, getArt, getWorld, iconHtml } from './art';
import { sound } from './audio';
import { story } from './story';
import { openHeroPicker } from './heroPick';
import { adLeft, adUse, onPortal, showRewarded } from './ads';
import { isKo, setLang } from './lang';
import { inviteLink, track } from './cloud';
import { ENERGY, addEnergy, energyActive, energyNow, fmtWait, refillWithTuna } from './meta/energy';
import { powerSave, setPowerSave } from './perf';
import { lobbyAdvice } from './meta/advice';
import { synergiesOf } from './data/synergy';
import { STRENGTHS } from './data/strengths';
import { TRAITS, TRAIT_IDS, traitOf, type TraitId } from './data/traits';
import { INVITE } from './meta/invite';
import { FEATURE_NAME, has, markSeen, newlyUnlocked } from './meta/unlock';
import { smartCount, smartUp } from './meta/smartup';
import { CH_MAX, CH_RULES, FEAT_TUNA, WEEKLY_SYNC, chRewardMul, featFor, weekKey, weeklyStage } from './data/challenge';
import { CAT_VS, FAMILY_INFO, FORMATIONS, LANE_INFO, familyOf, stageLane, stageWeather, type Family, type Formation } from './data/tactics';
import { ENEMIES, type EnemyKind } from './data/enemies';
import { TURRETS, WALL, turretMul, type TurretId } from './data/base';
import { baseOf, turretCost, upTurret, upWall, wallNext } from './meta/base';
import { DECOR, DECOR_SLOTS, GARLANDS, THEMES, decorScore, napDecorBonus } from './data/decor';
import { buyGarland, buyTheme, decorOf, placeDecor } from './meta/decor';

/** 지옥 무한이 열리는 일반 무한 최고 웨이브 */
const HELL_UNLOCK = 15;

/** 소품·포탑 그림 (없으면 이모지) */
function propImg(id: string, emoji: string): string {
  const src = getWorld(id)?.src;
  return src ? `<img class="prop-img" src="${src}" alt="">` : emoji;
}

/** 방어선이나 포탑을 지금 올릴 수 있는지 (로비 버튼 빨간 점) */
function baseUpReady(s: SaveData): boolean {
  const nx = wallNext(s);
  if (nx && s.coins >= nx.coins && s.yarn >= nx.yarn) return true;
  const b = baseOf(s);
  return TURRETS.some((td) => { const c = turretCost(s, td.id); return b.wall >= td.needWall && !!c && s.coins >= c.coins && s.yarn >= c.yarn; });
}
import { BOND_STAT, bondLevel } from './meta/progression';

/** 역할별 아이콘과 전투에서 하는 일 */
const ROLE_INFO: Record<string, [string, string]> = {
  리더: ['👑', '팀의 대장이에요. 화면을 꾹 누른 곳을 집중 공격하고, 「대장의 발도장」으로 적이 몰린 곳을 쾅 내리쳐요. 응원으로 바리케이드도 고쳐요.'],
  탱커: ['🛡️', '바리케이드 앞에서 버티는 수비수예요. 받는 피해를 줄이고, 바짝 붙은 적을 밀쳐 내요. 적이 많이 몰려오는 판에서 든든해요.'],
  '광역 탱커': ['🛡️', '커다란 몸으로 넓은 범위를 한꺼번에 막아요. 몰려오는 떼를 상대로 강해요.'],
  보호막: ['🫧', '바리케이드에 보호막을 씌워 피해를 막아 주고, 쿠션을 던져 반격해요. 오래 버텨야 하는 보스전에 좋아요.'],
  지원: ['💚', '바리케이드를 고치거나 팀 전체 공격력을 올려요. 직접 공격도 하지만, 같이 있으면 팀 전체가 강해져요.'],
  원거리: ['🏹', '멀리 있는 적부터 차근차근 맞혀요. 꾸준한 피해로 어떤 판에서나 무난해요.'],
  저격: ['🎯', '체력이 가장 많은 적을 골라 강하게 한 방! 보스와 단단한 적에게 특히 강해요.'],
  돌격: ['⚡', '앞으로 돌진하며 줄지어 선 적을 한꺼번에 할퀴어요. 적이 줄지어 올 때 시원해요.'],
  근접: ['🐾', '가까이 온 적을 묵직하게 공격해요. 바리케이드 앞을 지키는 데 좋아요.'],
  암살: ['🗡️', '약해진 적을 빠르게 마무리하고 치명타가 잘 터져요.'],
  폭격: ['💥', '적이 가장 많이 모인 곳에 터지는 공격을 던져요. 떼로 몰려오는 판에서 최고예요.'],
  함정: ['🪤', '바닥에 덫을 깔아 지나가는 적을 묶고 다치게 해요. 길목을 막아 줘요.'],
  연쇄: ['🔗', '맞은 적 옆으로 전기가 튀어 여러 마리를 한꺼번에 공격해요.'],
  사냥꾼: ['🐆', '가장 위험한 적에게 몸을 날려 덮쳐요. 빠르고 강한 적을 잡는 데 좋아요.'],
  물대포: ['💦', '물을 뿌려 적을 밀어내고 느리게 만들어요. 바리케이드에 붙은 적을 떼어 내요.'],
};
import { ATTEND, ALL_CLEAR_TUNA, MISSION_BY_ID, attend, bump, canAttend, canClaimBonus, canClaimMission, claimBonus, claimMission, daily, dailyPending } from './meta/daily';
import { cloudReset, pushNow } from './cloud';
import { EMAIL_TAKEN, cloud, cloudEnabled, linkEmailStart, linkEmailVerify, loginEmailStart, loginEmailVerify } from './cloud';
import { drawCatLookToon, drawCatPortrait, IDLE_POSE } from './catdraw';
import { CATS, CAT_BY_ID, HERO_ID, RARITY_COLOR, originalName, setHero, type CatDef, type CatLook } from './data/cats';
import { SLOTS, SLOT_INFO, ITEM_MAX_LV, type Slot } from './data/items';
import { AREA_NAME, CHAPTERS, ENDLESS_UNLOCK, STAGES, WAVE_SEC, getStage, type StageDef, endlessCheckpoints } from './data/stages';
import { rallyDesc } from './data/weapons';
import {
  ITEM_BOX10_COST, ITEM_BOX_COST, PULL10_COST, PULL_COST, RATES, claimFree, claimStarterBox, claimTmrGift, tmrGiftCat, tmrGiftPending, TMR_GIFT_TUNA, pull, pullItems, today, type PullResult,
} from './meta/gacha';
import {
  NAP_MAX_HOURS, bonuses, canItemUp, claimNap, collectionBonus, dismantle, dismantleValue, equip, fmtStat, isEquipped,
  itemName, itemStat, itemUp, itemUpCost, mergeAll, napPending, napRate, playerLevel, unequip,
} from './meta/items';
import {
  MAX_STARS, STAR_COST, canLevelUp, canStarUp, catStats, levelCap, levelUp, levelUpCost, starUp,
} from './meta/progression';
import { isUnlocked } from './meta/rewards';
import { exportSave, importSave, replaceLocalSave, resetSave, writeSave, type Item, type SaveData } from './meta/save';
import { drawStagePreview } from './render';

// 그림 아이콘 (없으면 이모지)
const COIN = (): string => iconHtml('coin', '🪙');
const TUNA = (): string => iconHtml('tuna', '🥫');
const YARN = (): string => iconHtml('yarn', '🧶');
const CHEST = (): string => iconHtml('chest', '🎁');
const wIcon = (c: CatDef): string => iconHtml(`w-${c.id}`, c.weapon.icon);
const EQ_DEFAULT: Record<Slot, string> = { collar: 'eq-collar-R', hat: 'eq-hat-R', toy: 'eq-toy-R', cushion: 'eq-cushion', bowl: 'eq-bowl', bell: 'eq-bell-R' };
const EQ_RARITY: Partial<Record<string, string>> = {
  'collar-N': 'eq-collar-N', 'collar-R': 'eq-collar-R', 'collar-SR': 'eq-collar-SR', 'collar-SSR': 'eq-collar-SSR',
  'hat-N': 'eq-hat-N', 'hat-R': 'eq-hat-R', 'hat-SR': 'eq-hat-SR', 'hat-SSR': 'eq-hat-SSR',
  'toy-N': 'eq-toy-N', 'toy-R': 'eq-toy-R', 'toy-SR': 'eq-toy-SR', 'toy-SSR': 'eq-toy-SSR',
  'cushion-N': 'eq-cushion-N', 'cushion-R': 'eq-cushion', 'cushion-SR': 'eq-cushion-SR', 'cushion-SSR': 'eq-cushion-SSR',
  'bowl-N': 'eq-bowl-N', 'bowl-R': 'eq-bowl-R', 'bowl-SR': 'eq-bowl-SR', 'bowl-SSR': 'eq-bowl',
  'bell-N': 'eq-bell-N', 'bell-R': 'eq-bell-R', 'bell-SR': 'eq-bell-SR', 'bell-SSR': 'eq-bell-SSR',
};
const eqIcon = (slot: Slot, rarity?: string): string => iconHtml((rarity && EQ_RARITY[`${slot}-${rarity}`]) || EQ_DEFAULT[slot], SLOT_INFO[slot].icon);


type Tab = 'shop' | 'bag' | 'battle' | 'cats' | 'map' | 'rewards';

const SILHOUETTE: CatLook = { base: '#4a3d55', pattern: 'solid', eye: '#4a3d55' };
const RARITY_LIST = ['SSR', 'SR', 'R', 'N'] as const;

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
const fmt = (n: number) => (n >= 10000 ? `${(n / 1000).toFixed(1)}K` : n.toLocaleString());

function power(def: CatDef, save: SaveData): number {
  const o = save.cats[def.id];
  if (!o) return 0;
  const s = catStats(def, o);
  return Math.round(s.hp / 3 + s.atk * 6 + o.stars * 20);
}

const STAMP_DESC = '대장이 되면 자기 스킬과 함께 쓰는 전용 공격. 약 3초마다 적이 가장 몰린 곳에 거대한 금빛 발바닥을 찍어 범위 피해 + 잠깐 기절 + 밀쳐내기. 전투 중 레벨·각성·폭주로 강해짐.';

function chapterOf(no: number): string {
  return [...CHAPTERS].reverse().find((c) => no >= c.from)!.name.split(' · ')[0];
}

function teamPower(save: SaveData): number {
  const b = bonuses(save);
  // 치즈 + 가장 강한 고양이 5마리 (전투에서 최대 6마리까지 합류)
  const others = Object.keys(save.cats).filter((id) => id !== HERO_ID && CAT_BY_ID[id]).map((id) => power(CAT_BY_ID[id], save)).sort((a, b) => b - a).slice(0, 5);
  const base = power(CAT_BY_ID[HERO_ID], save) + others.reduce((a, b) => a + b, 0);
  return Math.round(base * (1 + b.atk + b.collection + b.hp * 0.5 + b.speed));
}

function stars(n: number, max = MAX_STARS): string {
  return `<span class="stars">${'★'.repeat(n)}<span class="off">${'★'.repeat(Math.max(0, max - n))}</span></span>`;
}

function rarityBadge(r: string): string {
  return `<span class="rarity" style="background:${RARITY_COLOR[r as keyof typeof RARITY_COLOR]}">${r}</span>`;
}

function fmtTime(sec: number): string {
  return sec >= 60 ? `${Math.floor(sec / 60)}분${sec % 60 ? ` ${sec % 60}초` : ''}` : `${sec}초`;
}

export class Menu {
  private tab: Tab = 'battle';
  private catIdx = 0;
  private bagFilter: 'all' | Slot = 'all';
  private bagTab: 'equip' | 'mat' = 'equip';
  private resetArmed = false;
  /** 진행 초기화 뒤 main의 저장도 새것으로 바꾸게 알린다 (안 그러면 전투가 예전 저장으로 돌아간다) */
  onReset: ((save: SaveData) => void) | null = null;
  /** 이메일 로그인으로 받아 온, 아직 적용하지 않은 저장 */
  private pendingRemote: SaveData | null = null;
  private takenEmail = '';
  private root: HTMLElement;
  private modal: HTMLElement;
  private toastTimer = 0;
  private raf = 0;

  constructor(private save: SaveData, private onStart: (stageId: string) => void) {
    this.root = document.getElementById('menu')!;
    this.modal = document.getElementById('modal')!;
    this.root.addEventListener('click', (e) => this.onClick(e));
    this.modal.addEventListener('click', (e) => this.onClick(e));
    window.setInterval(() => this.tickEnergy(), 1000);
  }

  /** 전투 후 집사 레벨업 연출 */
  celebrateLevel(level: number, tuna: number): void {
    sound.play('levelup');
    this.openModal(`
      <div class="lvup">
        <div class="lvup-band">집사 레벨 업!</div>
        <div class="lvup-num">${level}</div>
        <small class="muted">획득 보상</small>
        <div class="lvup-reward">${TUNA()} ${tuna}</div>
        <button class="btn gold" data-act="close">확인</button>
      </div>`, 'celebrate');
  }

  refresh(): void {
    if (!this.root.hidden) this.render();
  }

  show(save: SaveData): void {
    this.save = save;
    this.root.hidden = false;
    this.render();
    this.startAnim();
  }

  /** 이메일 저장 창 바로 열기 (첫 화면의 '불러오기' 등) */
  openCloud(mode: 'link' | 'login'): void {
    const b = document.createElement('button');
    b.dataset.act = mode === 'link' ? 'cloud-link' : 'cloud-login';
    void this.onClick({ target: b } as unknown as MouseEvent);
  }

  /** 출석·일일 미션 창 */
  private openDaily(): void {
    this.openModal(`<button class="x" data-act="close">✕</button>${this.dailyBody()}`, 'daily');
  }

  /** 출석 + 오늘의 미션 (보상 탭과 창에서 함께 씀) */
  private dailyBody(): string {
    const s = this.save;
    const st = daily(s);
    const got = st.att % ATTEND.length; // 이번 주기에서 받은 칸 수
    const todayDone = !canAttend(s);
    const cells = ATTEND.map((r, i) => {
      const done = i < got || (todayDone && got === 0 && st.att > 0); // 7일째까지 받은 직후엔 한 바퀴 다 받은 것
      const isNext = !todayDone && i === got;
      return `<div class="att ${done ? 'done' : ''} ${isNext ? 'next' : ''} ${i === 6 ? 'big' : ''}"><small>${i + 1}일</small><b>${r.tuna ? '🐟' : r.yarn ? '🧶' : '🪙'}</b><span>${r.label}</span></div>`;
    }).join('');
    const ms = st.missions.map((m, i) => {
      const def = MISSION_BY_ID[m.id];
      const can = canClaimMission(s, i);
      return `<div class="mission ${m.done ? 'done' : ''}">
        <div class="m-body"><b>${def.text}</b><div class="m-bar"><i style="width:${(m.prog / def.goal) * 100}%"></i></div><small>${m.prog}/${def.goal} · 🐟${def.tuna}${def.coins ? ` 🪙${def.coins}` : ''}</small></div>
        <button class="btn small ${can ? 'gold' : 'off'}" data-act="mission" data-arg="${i}" ${can ? '' : 'disabled'}>${m.done ? '완료' : can ? '받기' : '진행 중'}</button>
      </div>`;
    }).join('');
    return `
      <h2>📅 출석 체크</h2>
      <div class="att-grid">${cells}</div>
      <div class="row center"><button class="btn ${todayDone ? 'off' : 'gold'}" data-act="attend" ${todayDone ? 'disabled' : ''}>${todayDone ? '오늘 출석 완료! 내일 또 와요' : '출석 보상 받기'}</button></div>
      <h2>${iconHtml('ui-daily', '📋')} 오늘의 미션</h2>
      ${ms}
      <div class="row center"><button class="btn ${canClaimBonus(s) ? 'gold' : 'off'}" data-act="mission-bonus" ${canClaimBonus(s) ? '' : 'disabled'}>${st.bonusDone ? '올클리어 보상 받음 ✓' : `3개 모두 완료하면 🐟${ALL_CLEAR_TUNA}`}</button></div>
      <p class="muted">미션은 매일 자정에 바뀌어요.</p>
      ${has(s, 'invite') && !onPortal ? `<button class="btn invite-cta" data-act="invite"><span>${iconHtml('ui-invite', '💌')} 친구 초대하고 참치 ${INVITE.inviterTuna}개 받기</span></button>` : ''}`;
  }

  // ── 보상 탭: 쉬는 동안 보상 + 출석 + 미션 (+ 친구 초대)
  private rewardsView(): string {
    const s = this.save;
    const nap = napPending(s);
    return `
      <section class="reward-nap">
        <div class="rn-ico">${iconHtml('ui-nap', '💤')}</div>
        <div class="rn-body"><b>쉬는 동안 모은 보상</b><small>고양이들이 낮잠 자며 모았어요 · 최대 ${NAP_MAX_HOURS}시간</small>
          <span class="rn-amt">${COIN()} ${fmt(nap.coins)}${nap.yarn ? ` · ${YARN()} ${nap.yarn}` : ''}</span></div>
        <button class="btn ${nap.coins > 0 ? 'gold' : 'off'}" data-act="nap">${nap.coins > 0 ? '받기' : '모으는 중'}</button>
      </section>
      <section class="reward-daily">${this.dailyBody()}</section>`;
  }

  /** 로비에 들어올 때: 오늘 출석을 아직 안 받았으면 창을 띄운다 (첫날 안내가 끝난 뒤부터) */
  maybeDaily(): void {
    // 첫날 팝업을 줄이기 위해 자동으로 띄우지 않는다 (보상 탭의 빨간 점으로 알림)
    return;
  }

  /** 첫 승리 뒤 한 번: 진행을 이메일로 지켜 두라고 권한다 */
  askCloudAfterWin(): void {
    if (!cloudEnabled() || cloud.email || this.save.cloudAsked) return;
    this.save.cloudAsked = true;
    this.commit();
    this.openModal(`
      <h2>🎉 첫 승리 축하해요!</h2>
      <p>지금 진행은 <b>이 브라우저</b>에만 묶여 있어요.<br>브라우저 기록을 지우거나 폰을 바꾸면 사라질 수 있어요.</p>
      <p class="muted">이메일을 연결해 두면 어느 기기에서든 숫자 코드로 이어 할 수 있어요. (비밀번호 없음)</p>
      <div class="row center gap">
        <button class="btn off" data-act="cloud-later">나중에</button>
        <button class="btn gold" data-act="cloud-link">📧 이메일로 저장 지키기</button>
      </div>`);
  }

  hide(): void {
    this.root.hidden = true;
    this.closeModal();
    document.querySelectorAll('.guide-ring, .guide-tip').forEach((n) => n.remove());
    cancelAnimationFrame(this.raf);
  }

  private commit(): void {
    writeSave(this.save);
    this.render();
  }

  // ── 사냥본능(전투 에너지)
  private energyPending: string | null = null;

  private energyText(): { n: string; t: string } {
    const e = energyNow(this.save);
    return { n: `${e.n}/${e.max}`, t: e.nextSec ? `${fmtWait(e.nextSec)} 후 +1` : '가득!' };
  }

  private energyRow(): string {
    const t = this.energyText();
    return `<button class="energy-pill" data-act="energy" aria-label="사냥본능"><b>⚡<span data-en-n>${t.n}</span></b><small data-en-t>${t.t}</small><i>＋</i></button>`;
  }

  /** 사냥본능 충전 창. pending이 있으면 충전 뒤 그 판을 바로 시작 */
  openEnergy(pending: string | null = null): void {
    const s = this.save;
    this.energyPending = pending;
    const e = energyNow(s);
    const t = this.energyText();
    const left = adLeft(s, 'energy');
    this.openModal(`
      <button class="x" data-act="close">✕</button>
      <h2>⚡ 사냥본능</h2>
      <div class="en-big"><b data-en-n>${t.n}</b><small data-en-t>${t.t}</small></div>
      <p class="muted center">${e.n < 1 ? '사냥본능이 바닥났어요! 고양이들이 잠깐 쉬어야 해요.' : `전투 한 판에 ⚡1을 써요. ${ENERGY.regenMin}분마다 ⚡1씩 저절로 차요.`}</p>
      <div class="en-actions">
        <button class="btn ${left ? 'gold' : 'off'}" data-act="energy-ad">📺 광고 보고 ⚡+${ENERGY.adGain}<small>오늘 ${left}회 남음</small></button>
        <button class="btn ${s.tuna >= ENERGY.tunaCost && e.n < ENERGY.max ? 'blue' : 'off'}" data-act="energy-tuna"><span>${TUNA()} ${ENERGY.tunaCost}개로 가득 채우기</span><small>보유 ${fmt(s.tuna)}</small></button>
      </div>
      <p class="muted center">${e.fullSec ? `기다리면 ${fmtWait(e.fullSec)} 뒤에 가득 차요` : ''}</p>`, 'energy-sheet');
  }

  private afterRefill(): void {
    const go = this.energyPending;
    this.energyPending = null;
    this.closeModal();
    this.render();
    if (go && energyNow(this.save).n >= 1) this.onStart(go);
  }

  /** 1초마다 남은 시간 표시만 바꾼다 (화면 전체를 다시 그리지 않음) */
  private tickEnergy(): void {
    const els = document.querySelectorAll<HTMLElement>('[data-en-n], [data-en-t]');
    if (!els.length) return;
    const t = this.energyText();
    els.forEach((el) => { el.textContent = el.hasAttribute('data-en-n') ? t.n : t.t; });
  }

  toastMsg(msg: string): void { this.toast(msg); }
  private toast(msg: string): void {
    const el = document.getElementById('toast')!;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => el.classList.remove('show'), 1800);
  }

  private get stage(): StageDef {
    const base = STAGES.find((s) => s.id === this.save.selectedStage) ?? STAGES[0];
    return (this.save.hardMode && getStage(`${base.id}h`)) || base;
  }

  private cloudModal(login: boolean): void {
    this.openModal(`
      <button class="x" data-act="settings">✕</button>
      <h2>${login ? '📥 다른 기기 저장 불러오기' : '📧 이메일로 저장 지키기'}</h2>
      <p class="muted">${login ? '저장을 지켜 둔 이메일을 넣으면 숫자 코드를 보내 드려요. 지금 이 기기의 진행은 그 저장으로 바뀌어요.' : '이메일을 연결해 두면 브라우저 기록을 지워도, 다른 기기에서도 이어 할 수 있어요. 메일로 온 숫자 코드를 넣거나, 메일 속 링크를 누른 뒤 게임을 다시 열어 주세요.'}</p>
      <input class="hp-name cloud-email" type="email" placeholder="이메일 주소" autocomplete="email">
      <div class="row center"><button class="btn gold" data-act="${login ? 'cloud-login-send' : 'cloud-link-send'}">코드 받기</button></div>
      <div class="cloud-code" hidden>
        <input class="hp-name cloud-otp" inputmode="numeric" maxlength="10" placeholder="메일로 온 숫자 코드">
        <div class="row center"><button class="btn gold" data-act="${login ? 'cloud-login-ok' : 'cloud-link-ok'}">확인</button></div>
      </div>`);
  }

  // ───────────── 이벤트 ─────────────

  private async onClick(e: MouseEvent): Promise<void> {
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-act]');
    if (!el) {
      if (e.target === this.modal) this.closeModal();
      return;
    }
    const act = el.dataset.act!;
    const arg = el.dataset.arg ?? '';
    const s = this.save;
    sound.play('click');
    this.guideStep(act, arg);
    switch (act) {
      case 'toggle-sfx': sound.setSfx(!sound.sfxOn); this.openSettings(); break;
      case 'toggle-music': sound.setMusic(!sound.musicOn); this.openSettings(); break;
      case 'tab': this.tab = arg as Tab; this.closeModal(); this.render(); break;
      case 'challenge': this.openChallenge(); break;
      case 'ch-set': s.challenge = Number(arg); this.commit(); this.openChallenge(); break;
      case 'start': {
        if (arg === 'weekly') { this.onStart('weekly'); break; }
        if (arg === 'inf') {
          const hell = !!s.endlessHell && (s.endlessBest ?? 0) >= HELL_UNLOCK;
          const cps = endlessCheckpoints((hell ? s.endlessHellBest : s.endlessBest) ?? 0);
          const st0 = cps.includes(s.endlessStart ?? 1) ? s.endlessStart ?? 1 : 1;
          this.onStart(`${hell ? 'infh' : 'inf'}:${st0}`);
          break;
        }
        const st = getStage(arg)!;
        if (!isUnlocked(s, st)) { this.toast(st.hard ? '보통을 깨고, 이전 판 어려움도 깨야 열려요' : '이전 스테이지를 먼저 클리어해요'); break; }
        this.onStart(arg);
        break;
      }
      case 'stage-prev':
      case 'stage-next': {
        const i = STAGES.findIndex((x) => x.id === s.selectedStage);
        const ni = Math.max(0, Math.min(STAGES.length - 1, i + (act === 'stage-next' ? 1 : -1)));
        s.selectedStage = STAGES[ni].id;
        this.commit();
        break;
      }
      case 'inf-hell':
        if (arg === '1' && (s.endlessBest ?? 0) < HELL_UNLOCK) { this.toast(`무한 모드 WAVE ${HELL_UNLOCK}을 넘으면 지옥 무한이 열려요!`); break; }
        s.endlessHell = arg === '1'; s.endlessStart = 1; this.commit(); break;
      case 'inf-start': s.endlessStart = Number(arg); this.commit(); break;
      case 'select-stage': s.selectedStage = arg; this.tab = 'battle'; this.commit(); break;
      case 'mode':
        if (arg === 'inf') {
          if ((s.stages[ENDLESS_UNLOCK] ?? 0) <= 0) { this.toast('5단계를 깨면 무한 모드가 열려요!'); break; }
          s.endlessSel = true; s.weeklySel = false;
        } else if (arg === 'weekly') { s.weeklySel = true; s.endlessSel = false; }
        else {
          s.endlessSel = false; s.weeklySel = false; s.hardMode = arg === 'hard';
          // 난이도를 바꿨는데 고른 판이 그 난이도에서 잠겨 있으면, 그 난이도에서 이어 할 판(열린 판 중 안 깬 첫 판)으로 옮긴다
          if (!isUnlocked(s, this.stage)) {
            const open = STAGES.map((b) => (s.hardMode && getStage(`${b.id}h`)) || b).filter((x) => isUnlocked(s, x));
            const next = open.find((x) => (s.stages[x.id] ?? 0) <= 0) ?? open[open.length - 1];
            if (next) s.selectedStage = STAGES[next.no - 1].id;
          }
        }
        this.commit();
        break;
      case 'cat-prev': this.catIdx = (this.catIdx + CATS.length - 1) % CATS.length; this.render(); break;
      case 'cat-next': this.catIdx = (this.catIdx + 1) % CATS.length; this.render(); break;
      case 'cat-pick': this.catIdx = CATS.findIndex((c) => c.id === arg); this.render(); break;
      case 'goto-cat': this.catIdx = CATS.findIndex((c) => c.id === arg); this.tab = 'cats'; this.closeModal(); this.render(); break;
      case 'levelup': {
        const r = canLevelUp(s, arg);
        if (!r.ok) { this.toast(r.reason); break; }
        levelUp(s, arg);
        bump(s, 'levelup');
        sound.play('card');
        this.commit();
        break;
      }
      case 'starup': {
        const r = canStarUp(s, arg);
        if (!r.ok) { this.toast(r.reason); break; }
        starUp(s, arg);
        sound.play('levelup');
        sound.play('meow');
        this.commit();
        this.toast(`${CAT_BY_ID[arg].name} 성급 상승! ✨`);
        break;
      }
      case 'starup-all': {
        // 올릴 수 있는 고양이를 전부, 조각이 남는 만큼 여러 단계까지
        const ups: string[] = [];
        for (const c of CATS) {
          let n = 0;
          while (starUp(s, c.id)) n++;
          if (n) ups.push(`${c.name} +${n}`);
        }
        if (!ups.length) { this.toast('지금 성급을 올릴 수 있는 고양이가 없어요'); break; }
        sound.play('levelup');
        sound.play('meow');
        track('starup_all', { n: ups.length });
        this.commit();
        this.toast(`✨ 일괄 성급 업! ${ups.slice(0, 3).join(', ')}${ups.length > 3 ? ` 외 ${ups.length - 3}마리` : ''}`);
        break;
      }
      case 'trait': this.openTrait(arg); break;
      case 'trait-set': {
        const [cid, tid] = arg.split(':');
        if (cid !== HERO_ID) break;
        (s.traits ??= {})[cid] = tid as TraitId;
        sound.play('meow');
        this.toast(`${CAT_BY_ID[cid].name}의 성격: ${TRAITS[tid as TraitId].name}!`);
        this.commit(); this.openTrait(cid); break;
      }
      case 'skills': this.openSkills(arg); break;
      case 'cat-stats': this.openCatStats(arg); break;
      case 'base': this.openBase(); break;
      case 'intel': this.openIntel(); break;
      case 'formation': s.formation = arg as Formation; this.commit(); this.openIntel(); break;
      case 'intel-go': this.closeModal(); this.onStart(this.stage.id); break;
      case 'decor': this.openDecor(); break;
      case 'decor-slot': this.decorSlot = Number(arg); this.openDecor(); break;
      case 'decor-clear': decorOf(s).slots[this.decorSlot] = null; this.commit(); this.openDecor(); break;
      case 'decor-item': {
        const err = placeDecor(s, arg, this.decorSlot);
        if (err) { this.toast(err); break; }
        sound.play('gacha');
        // 다음 빈 자리로 자동 이동
        const d = decorOf(s);
        const next = d.slots.findIndex((x, i) => !x && i !== this.decorSlot);
        if (next >= 0) this.decorSlot = next;
        this.commit(); this.openDecor(); break;
      }
      case 'decor-theme': { const err = buyTheme(s, arg); if (err) { this.toast(err); break; } sound.play('levelup'); this.commit(); this.openDecor(); break; }
      case 'decor-garland': { const err = buyGarland(s, arg); if (err) { this.toast(err); break; } sound.play('click'); this.commit(); this.openDecor(); break; }
      case 'decor-plate': {
        const v = (this.modal.querySelector('.decor-plate') as HTMLInputElement).value.trim().slice(0, 14);
        decorOf(s).plate = v;
        this.toast(v ? `문패를 달았어요: ${v}` : '문패를 뗐어요');
        this.commit(); this.openDecor(); break;
      }
      case 'base-wall': {
        const err = upWall(s);
        if (err) { this.toast(err); break; }
        sound.play('levelup');
        this.toast(`🏰 ${WALL[baseOf(s).wall].name}(으)로 업그레이드!`);
        track('base', { wall: baseOf(s).wall });
        this.commit();
        this.openBase();
        break;
      }
      case 'base-turret': {
        const err = upTurret(s, arg as TurretId);
        if (err) { this.toast(err); break; }
        sound.play('levelup');
        track('base', { turret: arg, lv: baseOf(s)[arg as TurretId] });
        this.commit();
        this.openBase();
        break;
      }
      case 'album': this.openAlbum(arg); break;
      case 'rename':
        this.openModal(`
          <button class="x" data-act="close">✕</button>
          <h2>✏️ 대장 이름 짓기</h2>
          <p class="muted">우리 집 고양이 이름을 붙여 주세요. 스토리와 전투에서 이 이름으로 불려요. (최대 8글자, 비우면 원래 이름)</p>
          <input class="hp-name rename-input" maxlength="8" placeholder="${esc(originalName(HERO_ID))}" value="${esc(s.heroName ?? '')}">
          <div class="row center"><button class="btn gold" data-act="rename-ok">저장</button></div>`);
        (this.modal.querySelector('.rename-input') as HTMLInputElement).focus();
        break;
      case 'rename-ok': {
        const v = (this.modal.querySelector('.rename-input') as HTMLInputElement).value.trim().slice(0, 8);
        s.heroName = v || undefined;
        s.heroId = HERO_ID;
        setHero(HERO_ID, v);
        this.closeModal();
        this.commit();
        this.toast(`이제부터 「${CAT_BY_ID[HERO_ID].name}」라고 불러요!`);
        break;
      }
      case 'energy': this.openEnergy(); break;
      case 'energy-ad': {
        if (adLeft(s, 'energy') <= 0) { this.toast('오늘 광고 충전은 다 썼어요. 시간이 지나면 다시 차요!'); break; }
        const ok = await showRewarded('energy');
        track('ad', { kind: 'energy', ok, n: energyNow(s).n });
        if (!ok) break;
        adUse(s, 'energy');
        bump(s, 'ad');
        addEnergy(s, ENERGY.adGain);
        writeSave(s);
        this.toast(`⚡ 사냥본능 +${ENERGY.adGain}!`);
        this.afterRefill();
        break;
      }
      case 'energy-tuna': {
        if (!refillWithTuna(s)) { this.toast(s.tuna < ENERGY.tunaCost ? '참치캔이 모자라요' : '이미 가득 찼어요'); break; }
        track('energy_tuna', {});
        writeSave(s);
        this.toast('⚡ 사냥본능이 가득 찼어요!');
        this.afterRefill();
        break;
      }
      case 'pull': track('gacha', { type: 'cat', n: Number(arg) }); bump(s, 'gacha'); this.doPull(arg === '10' ? 10 : 1); break;
      case 'ad-cat':
      case 'ad-item': {
        const kind = act === 'ad-cat' ? 'cat' : 'item';
        if (adLeft(s, kind) <= 0) { this.toast('오늘은 다 받았어요. 내일 또 와요!'); break; }
        const ok = await showRewarded(kind);
        track('ad', { kind, ok });
        if (!ok) break;
        adUse(s, kind);
        bump(s, 'ad');
        // 광고 보상 = 그 뽑기 1회 비용만큼 참치를 주고 바로 뽑는다
        if (kind === 'cat') { s.tuna += PULL_COST; this.doPull(1); } else { s.tuna += ITEM_BOX_COST; this.doPullItems(1); }
        break;
      }
      case 'pull-item': track('gacha', { type: 'item', n: Number(arg) }); bump(s, 'gacha'); this.doPullItems(arg === '10' ? 10 : 1); break;
      case 'free': {
        const r = claimFree(s);
        if (!r) { this.toast('오늘은 이미 받았어요. 내일 또 와요!'); break; }
        this.commit();
        this.openPullResult([r.cat], [r.item]);
        break;
      }
      case 'nap': {
        const p = napPending(s);
        if (p.coins <= 0) { this.toast('고양이들이 아직 낮잠 중이에요 💤'); break; }
        const got = claimNap(s);
        this.commit();
        this.toast(`낮잠 보상 🪙${got.coins}${got.yarn ? ` 🧶${got.yarn}` : ''} 받았어요`);
        break;
      }
      case 'bag-filter': this.bagFilter = arg as 'all' | Slot; this.render(); break;
      case 'bag-tab': this.bagTab = arg as 'equip' | 'mat'; this.render(); break;
      case 'item': this.openItem(Number(arg)); break;
      case 'slot': {
        const uid = s.equip[arg as Slot];
        if (uid !== undefined) this.openItem(uid);
        else { this.bagFilter = arg as Slot; this.render(); this.toast(`${SLOT_INFO[arg as Slot].name} 장비가 없어요. 스테이지나 상점에서 얻어요`); }
        break;
      }
      case 'item-up':
      case 'item-up5': {
        const it = s.items.find((i) => i.uid === Number(arg));
        if (!it) break;
        let n = 0;
        while (n < (act === 'item-up5' ? 5 : 1) && itemUp(s, it)) n++;
        if (!n) { const r = canItemUp(s, it); if (!r.ok) this.toast(r.reason); break; }
        this.commit();
        this.openItem(it.uid);
        break;
      }
      case 'item-equip': {
        const it = s.items.find((i) => i.uid === Number(arg));
        if (!it) break;
        if (isEquipped(s, it)) unequip(s, it); else equip(s, it);
        this.commit();
        this.openItem(it.uid);
        break;
      }
      case 'item-break': {
        const it = s.items.find((i) => i.uid === Number(arg));
        if (!it) break;
        if (isEquipped(s, it)) { this.toast('장착 중인 장비는 분해할 수 없어요'); break; }
        const v = dismantle(s, it);
        this.closeModal();
        this.commit();
        this.toast(`분해해서 🧶 털실 ${v}개를 얻었어요`);
        break;
      }
      case 'merge': {
        // 미리 계산해서 무엇이 사라지고 무엇이 생기는지 알려 준다
        const dry: SaveData = JSON.parse(JSON.stringify(s));
        const before = dry.items.length;
        const made = mergeAll(dry);
        if (!made.length) { this.toast('업그레이드할 장비가 없어요 (같은 부위·같은 등급 3개가 필요해요)'); break; }
        this.openModal(`
          <h2>🎒 장비 업그레이드</h2>
          <p>안 쓰는 같은 장비 3개를 합쳐 한 단계 좋은 장비로 만들어요.</p>
          <p class="confirm-line">사라지는 장비 <b>${before - dry.items.length + made.length}개</b> → 새 장비 <b>${made.length}개</b></p>
          <p class="muted">끼고 있는 장비는 건드리지 않아요.</p>
          <div class="row center gap"><button class="btn off" data-act="close">취소</button><button class="btn gold" data-act="merge-go">업그레이드</button></div>`);
        break;
      }
      case 'merge-go': {
        const made = mergeAll(s);
        this.commit();
        if (made.length) this.openItemsResult(made, '업그레이드 완료!'); else this.closeModal();
        break;
      }
      case 'auto-equip': {
        const n = smartUp({ ...JSON.parse(JSON.stringify(s)), coins: 0, cats: Object.fromEntries(Object.entries(s.cats).map(([k, v]) => [k, { ...v, shards: 0 }])) }, true).equips;
        if (!n) { this.toast('이미 가장 좋은 장비를 끼고 있어요'); break; }
        for (const slot of SLOTS) { const best = s.items.filter((i) => i.slot === slot).sort((a, b) => itemStat(b) - itemStat(a))[0]; if (best) equip(s, best); }
        this.commit();
        this.toast(`가장 좋은 장비 ${n}개를 끼웠어요`);
        break;
      }
      case 'smart-up': {
        const p = smartUp(s, true);
        if (!p.levels && !p.stars && !p.equips) { this.toast('지금은 더 강해질 수 없어요. 전투로 코인을 모아 오세요!'); break; }
        const before = teamPower(s);
        const dry: SaveData = JSON.parse(JSON.stringify(s)); smartUp(dry);
        this.openModal(`
          <h2>✨ 추천 강화</h2>
          <p>지금 가진 것으로 가장 효과 좋게 강하게 만들어요.</p>
          <ul class="confirm-list">
            ${p.stars ? `<li>★ 진화 <b>${p.stars}번</b> <small>(진화 조각 사용)</small></li>` : ''}
            ${p.levels ? `<li>⬆️ 레벨 업 <b>${p.levels}번</b> <small>(${COIN()} ${fmt(p.coins)} 사용)</small></li>` : ''}
            ${p.equips ? `<li>🎒 더 좋은 장비로 <b>${p.equips}개</b> 바꿔 끼기</li>` : ''}
          </ul>
          <p class="confirm-line">팀 전투력 <b>${fmt(before)}</b> → <b class="up">${fmt(teamPower(dry))}</b></p>
          <p class="muted">참치캔·털실은 쓰지 않고, 장비도 없애지 않아요.</p>
          <div class="row center gap"><button class="btn off" data-act="close">취소</button><button class="btn gold" data-act="smart-go">강화하기</button></div>`);
        break;
      }
      case 'smart-go': {
        const p = smartUp(s);
        sound.play('levelup'); sound.play('meow');
        track('smart_up', { levels: p.levels, stars: p.stars, equips: p.equips });
        this.closeModal();
        this.commit();
        this.toast(`✨ 강화 완료! 레벨 업 ${p.levels} · 진화 ${p.stars} · 장비 ${p.equips}`);
        break;
      }
      case 'gift-go': {
        const p = smartUp(s);
        track('smart_up', { levels: p.levels, stars: p.stars, equips: p.equips });
        sound.play('levelup');
        this.closeModal();
        this.commit();
        this.onStart(arg);
        break;
      }
      case 'settings': this.resetArmed = false; this.openSettings(); break;
      case 'story': this.closeModal(); story.play(() => {}); break;
      case 'hero':
        this.closeModal();
        openHeroPicker({
          title: '대장 고양이 바꾸기',
          ids: CATS.filter((c) => s.cats[c.id]).map((c) => c.id),
          current: HERO_ID,
          currentName: s.heroName ?? '',
          onPick: (id, name) => {
            s.heroId = id;
            s.heroName = name || undefined;
            setHero(id, name);
            this.commit();
            this.toast(`이제 ${CAT_BY_ID[id].name}가 대장이에요!`);
          },
          onCancel: () => {},
        });
        break;
      case 'save-export': {
        const code = exportSave(this.save);
        this.openModal(`
          <button class="x" data-act="settings">✕</button>
          <h2>💾 저장 코드</h2>
          <p class="muted">이 코드를 다른 기기의 「저장 코드 불러오기」에 붙여 넣으면 진행이 그대로 옮겨져요.</p>
          <textarea class="save-code" readonly>${code}</textarea>`);
        const ta = this.modal.querySelector('textarea') as HTMLTextAreaElement;
        ta.select();
        navigator.clipboard?.writeText(code).then(() => this.toast('저장 코드를 복사했어요'), () => {});
        break;
      }
      case 'save-import':
        this.openModal(`
          <button class="x" data-act="settings">✕</button>
          <h2>📥 저장 코드 불러오기</h2>
          <p class="muted">지금 이 기기의 진행은 덮어써져요.</p>
          <textarea class="save-code" placeholder="CATWAR1:로 시작하는 코드를 붙여 넣어요"></textarea>
          <div class="row center"><button class="btn gold" data-act="save-import-go">불러오기</button></div>`);
        break;
      case 'cloud-link':
      case 'cloud-login': {
        this.cloudModal(act === 'cloud-login');
        break;
      }
      case 'cloud-login-taken': {
        // 이메일을 채운 불러오기 화면을 열고 바로 코드를 보낸다
        const email = this.takenEmail;
        this.cloudModal(true);
        (this.modal.querySelector('.cloud-email') as HTMLInputElement).value = email;
        const err = await loginEmailStart(email);
        if (err) { this.toast(`보내지 못했어요: ${err}`); break; }
        (this.modal.querySelector('.cloud-code') as HTMLElement).hidden = false;
        this.toast('메일로 코드를 보냈어요 (스팸함도 확인해 주세요)');
        break;
      }
      case 'cloud-reset': {
        const err = await cloudReset(s);
        this.toast(err ? `연결하지 못했어요: ${err}` : '클라우드에 다시 연결했어요! 이제 이메일을 연결해 보세요');
        this.openSettings();
        break;
      }
      case 'cloud-link-send':
      case 'cloud-login-send': {
        const email = (this.modal.querySelector('.cloud-email') as HTMLInputElement).value.trim();
        if (!/^\S+@\S+\.\S+$/.test(email)) { this.toast('이메일 주소를 확인해 주세요'); break; }
        const err = act === 'cloud-link-send' ? await linkEmailStart(email) : await loginEmailStart(email);
        if (err === EMAIL_TAKEN) {
          // 이미 예전 저장이 있는 이메일 → 연결 대신 '다른 기기 저장 불러오기'로 안내
          this.takenEmail = email;
          this.openModal(`
            <button class="x" data-act="settings">✕</button>
            <h2>📧 이미 등록된 이메일이에요</h2>
            <p class="muted"><b>${email.replace(/[<>&"]/g, '')}</b> 에는 예전에 지켜 둔 저장이 있어요.<br>
            「📥 다른 기기 저장 불러오기」로 그 이메일에 들어가면, 예전 저장과 지금 진행 중 남길 쪽을 고를 수 있어요.</p>
            <div class="row center"><button class="btn gold" data-act="cloud-login-taken">📥 다른 기기 저장 불러오기</button></div>`);
          break;
        }
        if (err) { this.toast(`보내지 못했어요: ${err}`); break; }
        (this.modal.querySelector('.cloud-code') as HTMLElement).hidden = false;
        this.toast('메일로 코드를 보냈어요 (스팸함도 확인해 주세요)');
        break;
      }
      case 'cloud-link-ok': {
        const email = (this.modal.querySelector('.cloud-email') as HTMLInputElement).value.trim();
        const code = (this.modal.querySelector('.cloud-otp') as HTMLInputElement).value.replace(/\D/g, '');
        const err = await linkEmailVerify(email, code);
        if (err) { this.toast(`코드가 맞지 않아요: ${err}`); break; }
        this.toast('이메일로 저장을 지켰어요!');
        track('cloud_link');
        this.commit();
        this.openSettings();
        break;
      }
      case 'cloud-login-ok': {
        const email = (this.modal.querySelector('.cloud-email') as HTMLInputElement).value.trim();
        const code = (this.modal.querySelector('.cloud-otp') as HTMLInputElement).value.replace(/\D/g, '');
        const r = await loginEmailVerify(email, code);
        if (r.error) { this.toast(`불러오지 못했어요: ${r.error}`); break; }
        // 이메일 계정 저장과 이 기기 저장 중 무엇을 쓸지 고르게 한다 (실수로 최신 진행을 덮어쓰지 않게)
        this.pendingRemote = r.save;
        if (!r.save) { await pushNow(s); this.toast('이 이메일로 지금 진행을 지켰어요!'); this.openSettings(); break; }
        const sum = (v: SaveData) => `집사 Lv.${playerLevel(v.exp).level} · 깬 스테이지 ${Object.keys(v.stages ?? {}).filter((k) => !k.endsWith('h')).length}개 · 고양이 ${Object.keys(v.cats ?? {}).length}마리`;
        const remoteNewer = (r.save.savedAt ?? 0) > (s.savedAt ?? 0);
        this.openModal(`
          <h2>📥 어떤 저장을 쓸까요?</h2>
          <p class="muted">이 이메일 계정에 저장된 진행과 지금 이 기기의 진행이 달라요.</p>
          <button class="btn ${remoteNewer ? 'gold' : ''} save-pick" data-act="cloud-use-remote"><b>☁️ 이메일 계정 저장</b><small>${sum(r.save)}</small></button>
          <button class="btn ${remoteNewer ? '' : 'gold'} save-pick" data-act="cloud-use-local"><b>📱 이 기기 저장</b><small>${sum(s)}</small></button>
          <p class="muted">고르지 않은 쪽은 사라져요. 어느 쪽이든 앞으로 이 이메일에 저장돼요.</p>`);
        break;
      }
      case 'cloud-use-remote': {
        if (!this.pendingRemote) break;
        replaceLocalSave(this.pendingRemote);
        this.toast('불러왔어요! 다시 시작합니다');
        setTimeout(() => location.reload(), 600);
        break;
      }
      case 'cloud-use-local': {
        await pushNow(s);
        this.pendingRemote = null;
        this.toast('이 기기 진행을 이메일 계정에 저장했어요!');
        this.openSettings();
        break;
      }
      case 'save-import-go': {
        const v = (this.modal.querySelector('textarea') as HTMLTextAreaElement).value;
        if (!importSave(v)) { this.toast('코드가 올바르지 않아요'); break; }
        this.toast('불러왔어요! 다시 시작합니다');
        setTimeout(() => location.reload(), 600);
        break;
      }
      case 'reset':
        if (!this.resetArmed) { this.resetArmed = true; this.openSettings(); break; }
        this.save = resetSave();
        this.resetArmed = false;
        this.tab = 'battle';
        this.onReset?.(this.save);
        this.closeModal();
        this.commit();
        this.toast('처음부터 다시 시작해요');
        break;
      case 'close': this.closeModal(); break;
      case 'daily': this.openDaily(); break;
      case 'lang': setLang(!isKo()); break;
      case 'toggle-power': setPowerSave(!powerSave()); window.dispatchEvent(new Event('resize')); this.openSettings(); break;
      case 'invite': {
        const link = inviteLink();
        const got = s.inviteRewards ?? 0;
        this.openModal(`
          <button class="x" data-act="close">✕</button>
          <h2>💌 친구 초대</h2>
          <div class="str-box">
            <p>🎁 <b>친구</b>가 내 링크로 시작해서 ${INVITE.inviteeStage}스테이지를 깨면 → 친구에게 참치 <b>${INVITE.inviteeTuna}</b></p>
            <p>🐟 그러면 <b>나</b>에게도 참치 <b>${INVITE.inviterTuna}</b> (최대 ${INVITE.maxRewards}명)</p>
          </div>
          <p class="invite-count">지금까지 초대 보상 <b>${got}</b> / ${INVITE.maxRewards}명</p>
          ${link ? `<div class="row center gap"><button class="btn gold" data-act="invite-share">📤 초대 링크 보내기</button><button class="btn" data-act="invite-copy">🔗 링크 복사</button></div>
            <p class="muted">카톡·인스타 DM 등으로 보내 주세요. 친구가 게임을 다시 열면 보상이 자동으로 들어와요.</p>`
            : '<p class="muted">초대 링크를 만들려면 클라우드 저장에 연결돼 있어야 해요. 인터넷 연결을 확인하고 잠시 뒤 다시 열어 주세요.</p>'}`);
        break;
      }
      case 'invite-share':
      case 'invite-copy': {
        const link = inviteLink();
        if (!link) break;
        const text = '고양이들과 우리 집을 지키는 디펜스 게임 「냥냥 방위대」! 내 링크로 시작하면 참치캔을 선물로 받아요 🐟';
        track('invite', { via: act });
        if (act === 'invite-share' && navigator.share) {
          try { await navigator.share({ title: '냥냥 방위대', text, url: link }); } catch { /* 취소 */ }
          break;
        }
        try { await navigator.clipboard.writeText(`${text}\n${link}`); this.toast('초대 링크를 복사했어요!'); }
        catch { prompt('이 링크를 복사해 친구에게 보내 주세요', link); }
        break;
      }
      case 'role-info': {
        const d = CAT_BY_ID[arg];
        const ri = ROLE_INFO[d.role];
        const syn = synergiesOf(d.id).map((x) => `<div class="syn-row" style="--sc:${x.color}"><b>${x.icon} ${x.name}</b>${x.tiers.map(([n, , t]) => `<small>${n}마리: ${t}</small>`).join('')}<em>${x.members.map((m) => esc(CAT_BY_ID[m].name)).join(' · ')}</em></div>`).join('');
        this.openModal(`
          <button class="x" data-act="close">✕</button>
          <h2>${ri?.[0] ?? '🐾'} ${esc(d.name)} · ${esc(d.role)}</h2>
          <p>${ri?.[1] ?? ''}</p>
          <p class="muted">스킬 「${esc(d.skillName)}」: ${esc(d.weapon.intro)}</p>
          ${STRENGTHS[d.id] ? `<div class="str-box"><p>👍 <b>잘해요</b> ${STRENGTHS[d.id].good.join(' · ')}</p><p>🤔 <b>아쉬워요</b> ${STRENGTHS[d.id].weak}</p><p>💡 ${STRENGTHS[d.id].tip}</p>${CAT_VS[d.id] ? `<p>⚔️ <b>상성</b> ${FAMILY_INFO[CAT_VS[d.id]].icon} ${FAMILY_INFO[CAT_VS[d.id]].name}에게 피해 +30%</p>` : ''}</div>` : ''}
          <h3>함께 출전하면 좋은 조합</h3>
          ${syn || '<p class="muted">특별한 조합은 없지만 어떤 팀과도 잘 어울려요.</p>'}
          <p class="muted">조합은 전투 중 같은 무리 고양이가 함께 합류하면 켜져요. 레벨업 카드의 NEW 고양이 아래에 표시돼요.</p>`);
        break;
      }
      case 'attend': {
        const i = attend(s);
        if (i === null) break;
        sound.play('gacha');
        this.toast(`출석 ${i + 1}일째! ${ATTEND[i].label} 받았어요`);
        track('attend', { day: i + 1 });
        this.commit();
        this.openDaily();
        break;
      }
      case 'mission': {
        const def = claimMission(s, Number(arg));
        if (!def) break;
        sound.play('card');
        this.toast(`미션 완료! 참치 ${def.tuna}${def.coins ? ` · 코인 ${def.coins}` : ''}`);
        track('mission', { id: def.id });
        this.commit();
        this.openDaily();
        break;
      }
      case 'mission-bonus': {
        if (!claimBonus(s)) break;
        sound.play('levelup');
        this.toast(`오늘 미션 올클리어! 참치 ${ALL_CLEAR_TUNA}`);
        this.commit();
        this.openDaily();
        break;
      }
      case 'copy-errors': {
        const txt = `${navigator.userAgent}\n${errorLog().join('\n')}`;
        try { await navigator.clipboard.writeText(txt); this.toast('오류 기록을 복사했어요. 그대로 보내 주세요!'); } catch { this.toast('복사하지 못했어요'); }
        break;
      }
      case 'cloud-later':
        this.closeModal();
        this.toast('설정 ⚙️ 에서 언제든 연결할 수 있어요');
        break;
    }
  }

  private doPull(n: 1 | 10): void {
    const res = pull(this.save, n);
    if (!res) { this.toast('참치캔이 부족해요 🥫'); return; }
    this.commit();
    this.openPullResult(res, []);
  }

  private doPullItems(n: 1 | 10): void {
    const res = pullItems(this.save, n);
    if (!res) { this.toast('참치캔이 부족해요 🥫'); return; }
    this.commit();
    this.openItemsResult(res, '장비 상자에서 나온 것들!');
  }

  // ───────────── 애니메이션 (스테이지 미리보기, 큰 고양이) ─────────────

  private startAnim(): void {
    cancelAnimationFrame(this.raf);
    let last = 0;
    const loop = (now: number) => {
      this.raf = requestAnimationFrame(loop);
      if (this.root.hidden || now - last < (powerSave() ? 66 : 33)) return;
      last = now;
      const t = now / 1000;
      this.root.querySelectorAll<HTMLCanvasElement>('canvas[data-anim]').forEach((c) => this.drawAnim(c, t));
    };
    this.raf = requestAnimationFrame(loop);
  }

  private fit(c: HTMLCanvasElement): CanvasRenderingContext2D | null {
    const ctx = c.getContext('2d');
    if (!ctx) return null;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.round(c.clientWidth * dpr);
    const h = Math.round(c.clientHeight * dpr);
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, c.clientWidth, c.clientHeight);
    return ctx;
  }

  private drawAnim(c: HTMLCanvasElement, t: number): void {
    const ctx = this.fit(c);
    if (!ctx) return;
    const w = c.clientWidth;
    const h = c.clientHeight;
    if (!w || !h) return;
    if (c.dataset.anim === 'stage') {
      const st = getStage(c.dataset.stage ?? '') ?? STAGES[0];
      drawStagePreview(ctx, st, w, h, t, !isUnlocked(this.save, st));
    } else if (c.dataset.anim === 'cat') {
      const id = c.dataset.id!;
      const owned = !!this.save.cats[id];
      const full = owned ? getArt(id, 'full') : null;
      if (full) {
        // 일러스트가 있으면 전신 그림을 크게 (숨쉬듯 살짝 움직임)
        const sc = Math.min((h * 1.02) / full.naturalHeight, (w * 0.95) / full.naturalWidth);
        const dw = full.naturalWidth * sc;
        const dh = full.naturalHeight * sc;
        const breathe = 1 + Math.sin(t * 2) * 0.008;
        ctx.save();
        ctx.translate(w / 2, h);
        ctx.scale(breathe, breathe);
        const g = ctx.createRadialGradient(0, -dh * 0.5, 10, 0, -dh * 0.5, dh * 0.7);
        g.addColorStop(0, 'rgba(255,255,255,0.5)'); g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g;
        ctx.fillRect(-w, -h, w * 2, h);
        ctx.beginPath();
        ctx.roundRect(-dw / 2, -dh, dw, dh, 16);
        ctx.clip();
        ctx.drawImage(full, -dw / 2, -dh, dw, dh);
        ctx.restore();
        return;
      }
      // 아직 못 만난 고양이: 새 그림의 실루엣(그림자) + 물음표
      const front = owned ? null : getWorld(`front-${id}`);
      if (front) {
        const sil = silhouette(front);
        const sc = Math.min((h * 0.9) / sil.height, (w * 0.8) / sil.width);
        const dw = sil.width * sc;
        const dh = sil.height * sc;
        ctx.save();
        ctx.translate(w / 2, h * 0.97 + Math.sin(t * 2) * 2);
        ellipse(ctx, 0, 0, dw * 0.4, dh * 0.04, 'rgba(60,20,40,0.18)');
        ctx.drawImage(sil, -dw / 2, -dh, dw, dh);
        ctx.font = `bold ${Math.round(dh * 0.22)}px Jua, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 6;
        ctx.strokeStyle = '#3b2a3f';
        ctx.fillStyle = '#ffffff';
        ctx.strokeText('?', 0, -dh * 0.62);
        ctx.fillText('?', 0, -dh * 0.62);
        ctx.restore();
        return;
      }
      const look = owned ? CAT_BY_ID[id].look : SILHOUETTE;
      const s = Math.min(h * 0.27, w / 5.2);
      ctx.save();
      ctx.translate(w / 2 - s * 0.15, h * 0.9 + Math.sin(t * 2) * 2);
      ellipse(ctx, s * 0.1, 0, s * 1.6, s * 0.28, 'rgba(60,20,40,0.18)');
      drawCatLookToon(ctx, 'menu-big', look, s, { ...IDLE_POSE, t }, Math.max(2, s * 0.06));
      ctx.restore();
    }
  }

  // ───────────── 렌더링 ─────────────

  private render(): void {
    // 다시 그려도 스크롤 위치가 맨 처음으로 돌아가지 않게
    const keepScroll = new Map<string, number>();
    this.root.querySelectorAll<HTMLElement>('.prow, .view').forEach((el) => keepScroll.set(el.className, el.scrollLeft * 1e6 + el.scrollTop));
    this.renderInner();
    this.root.querySelectorAll<HTMLElement>('.prow, .view').forEach((el) => {
      const v = keepScroll.get(el.className);
      if (v !== undefined) { el.scrollLeft = Math.floor(v / 1e6); el.scrollTop = v % 1e6; }
    });
    // 고른 고양이 얼굴이 화면 밖이면 보이게 (가운데 쪽으로)
    const sel = this.root.querySelector<HTMLElement>('.prow .pchip.sel');
    const row = sel?.parentElement;
    if (sel && row) {
      const l = sel.offsetLeft - row.offsetLeft;
      if (l < row.scrollLeft || l + sel.offsetWidth > row.scrollLeft + row.clientWidth) row.scrollLeft = l - (row.clientWidth - sel.offsetWidth) / 2;
    }
  }

  private renderInner(): void {
    const s = this.save;
    const pl = playerLevel(s.exp);
    // 하단 메뉴는 4개: 홈 · 고양이 · 상점 · 보상 (아직 안 열린 건 숨김)
    const activeTab: Tab = this.tab === 'map' ? 'battle' : this.tab === 'bag' ? 'cats' : this.tab;
    const tabs = ([['battle', iconHtml('ui-home', '🏠', 'tab-img'), '홈'], ['cats', iconHtml('tab-cats', '🐱', 'tab-img'), '고양이'], ['shop', iconHtml('tab-shop', '🏪', 'tab-img'), '상점'], ['rewards', iconHtml('ui-gift', '🎁', 'tab-img'), '보상']] as [Tab, string, string][])
      // 아직 안 열린 탭이라도 지금 보고 있는 탭은 보여 준다 (홈의 '함께 싸울 고양이'로 들어왔을 때 홈으로 돌아갈 길이 없던 문제)
      .filter(([id]) => id === 'battle' || id === activeTab || has(s, id === 'cats' ? 'cats' : id === 'shop' ? 'shop' : 'rewards'));
    const freeReady = s.freeDay !== today();
    const rewardDot = canAttend(s) || dailyPending(s) || napPending(s).coins >= napRate(s);
    const growDot = has(s, 'cats') && smartCount(s) > 0;
    // 빨간 점은 한 번에 하나만: 보상 > 강화 > 무료 상자
    const dotTab: Tab | '' = rewardDot && tabs.some(([t]) => t === 'rewards') ? 'rewards' : growDot ? 'cats' : freeReady && tabs.some(([t]) => t === 'shop') ? 'shop' : '';
    let body = '';
    if (this.tab === 'battle') body = this.battleView();
    else if (this.tab === 'cats') body = this.catsView();
    else if (this.tab === 'bag') body = this.bagView();
    else if (this.tab === 'shop') body = this.shopView();
    else if (this.tab === 'rewards') body = this.rewardsView();
    else body = this.mapView();
    this.root.innerHTML = `
      <header class="topbar">
        <div class="profile">
          <canvas class="avatar" data-face="${HERO_ID}"></canvas>
          <div class="pinfo">
            <b><small>Lv.</small>${pl.level} <span>집사</span></b>
            <div class="xpbar"><i style="width:${(pl.cur / pl.need) * 100}%"></i></div>
          </div>
        </div>
        <div class="res">
          <span title="코인">${COIN()} ${fmt(s.coins)}</span>
          <span title="참치캔">${TUNA()} ${fmt(s.tuna)}</span>
          ${has(s, 'shop') ? `<span title="털실">${YARN()} ${fmt(s.yarn)}</span>` : ''}
        </div>
        <button class="gear-btn" data-act="settings" aria-label="설정">${iconHtml('ui-settings', '⚙️')}</button>
      </header>
      <main class="view tab-${this.tab}">${body}</main>
      ${tabs.length > 1 ? `<nav class="tabs4">
        ${tabs.map(([id, icon, label]) => `
          <button data-act="tab" data-arg="${id}" class="${activeTab === id ? 'on' : ''}">
            <span class="ti">${icon}</span><span class="tl">${label}</span>
            ${id === dotTab ? '<i class="dot"></i>' : ''}
          </button>`).join('')}
      </nav>` : ''}`;
    this.root.classList.toggle('no-nav', tabs.length <= 1);
    this.paintPortraits(this.root);
    this.root.querySelectorAll<HTMLCanvasElement>('canvas[data-anim]').forEach((c) => this.drawAnim(c, performance.now() / 1000));
    requestAnimationFrame(() => this.drawGuide());
  }


  private paintPortraits(scope: HTMLElement): void {
    scope.querySelectorAll<HTMLCanvasElement>('canvas[data-look]').forEach((c) => {
      const id = c.dataset.look!;
      const art = id === '?' ? null : getArt(id, 'face');
      if (art) {
        const ctx = this.fit(c);
        if (!ctx) return;
        const w = c.clientWidth;
        const h = c.clientHeight;
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(0, 0, w, h, w * 0.14);
        ctx.clip();
        drawFaceArtSquare(ctx, id, art, (w - Math.max(w, h)) / 2, (h - Math.max(w, h)) / 2, Math.max(w, h));
        ctx.restore();
        return;
      }
      drawCatPortrait(c, id === '?' ? SILHOUETTE : CAT_BY_ID[id].look);
    });
    // 동그란 얼굴 (사진이 있으면 얼굴 중심으로 자름)
    scope.querySelectorAll<HTMLCanvasElement>('canvas[data-face]').forEach((c) => {
      const id = c.dataset.face!;
      const art = getArt(id, 'face');
      if (art) {
        const ctx = this.fit(c);
        if (!ctx) return;
        const r = c.clientWidth / 2;
        drawFaceArtCircle(ctx, id, art, r, r, r);
      } else {
        drawCatPortrait(c, CAT_BY_ID[id].look);
      }
    });
  }

  // ── 전투 탭
  private battleView(): string {
    const s = this.save;
    const st = this.stage;
    const unlocked = isUnlocked(s, st);
    const best = s.stages[st.id] ?? 0;
    const isBoss = !!st.boss;
    const chest = (n: number, label: string) => `
      <div class="chest ${best >= n ? 'got' : ''}">
        <div class="box">${best >= n ? '✔' : CHEST()}</div>
        <small>${stars(n, n)}</small>
        <small class="muted">${label}</small>
      </div>`;
    const team = [HERO_ID, ...CATS.filter((c) => !c.hero && s.cats[c.id]).map((c) => c.id)];
    const infOpen = (s.stages[ENDLESS_UNLOCK] ?? 0) > 0;
    const inf = !!s.endlessSel && infOpen;
    const wkSel = !!s.weeklySel && has(s, 'modes') && !inf;
    const wst = weeklyStage();
    const wkRec = s.weekly?.week === weekKey() ? s.weekly : null;
    const head = wkSel ? `
        <div class="area">🏆 ${weekKey()} · 이번 주 모두 같은 판 · 같은 규칙</div>
        <div class="stage-title"><h1>${esc(wst.name)}</h1></div>
        <div class="pill">🐾 모든 고양이 Lv.${WEEKLY_SYNC.level} ★${WEEKLY_SYNC.stars}로 맞춤 · 장비·우리집 없음 · 실력 승부!</div>
        <div class="wk-rules">${CH_RULES.slice(1, wst.chLv + 1).map((r, i) => `<span>${iconHtml(`ch-${i + 1}`, r.icon)} ${r.name}</span>`).join('')}</div>
        <div class="pill wk-best">🏅 이번 주 최고 점수 ${fmt(wkRec?.best ?? 0)}${wkRec?.rewarded ? ' · 첫 승리 보상 받음' : ' · 첫 승리 🐟150'}</div>` : inf ? `
        <div class="area">♾️ 끝없이 몰려오는 찍찍 도적단 · ${WAVE_SEC}초마다 다음 웨이브</div>
        ${((hell, best) => `
        <div class="inf-modes">
          <button class="${hell ? '' : 'on'}" data-act="inf-hell" data-arg="0">♾️ 일반 무한</button>
          <button class="${hell ? 'on' : ''} ${(s.endlessBest ?? 0) >= HELL_UNLOCK ? '' : 'locked'}" data-act="inf-hell" data-arg="1">${(s.endlessBest ?? 0) >= HELL_UNLOCK ? '🔥 지옥 무한' : `🔒 지옥 (W${HELL_UNLOCK})`}</button>
        </div>
        <div class="stage-title"><h1>${hell ? '🔥 지옥 무한' : '무한 모드'}</h1></div>
        <div class="pill">🏆 최고 WAVE ${best} · 3웨이브마다 보스${hell ? ' · 엘리트 가득 · 보상 1.6배' : ''}</div>
        <div class="inf-ckpt">🚩 시작 ${endlessCheckpoints(best).map((w) => `<button class="${(s.endlessStart ?? 1) === w ? 'on' : ''}" data-act="inf-start" data-arg="${w}">W${w}</button>`).join('')}${best < 10 ? '<small>WAVE 10을 넘기면 그곳부터 시작할 수 있어요</small>' : ''}</div>`)(!!s.endlessHell && (s.endlessBest ?? 0) >= HELL_UNLOCK, ((s.endlessHell && (s.endlessBest ?? 0) >= HELL_UNLOCK) ? s.endlessHellBest : s.endlessBest) ?? 0)}` : `
        <div class="area">${chapterOf(st.no)} · ${AREA_NAME[st.area]} · ${best ? stars(best, 3) : '미클리어'}</div>
        <div class="stage-title">
          <button class="stage-arrow" data-act="stage-prev" ${st.no === 1 ? 'disabled' : ''}>◀</button>
          <h1>${st.no}단계 · ${esc(st.name.replace('[보스] ', ''))}${isBoss ? ' <span class="skull">💀</span>' : ''}</h1>
          <button class="stage-arrow" data-act="stage-next" ${st.no === STAGES.length ? 'disabled' : ''}>▶</button>
        </div>
        <div class="pill">⏱ ${fmtTime(st.duration)} 버티기${isBoss ? ' · 💀 마지막에 보스' : ''}</div>
        ${((f) => f ? `<div class="feat-line ${s.feats?.[st.id] ? 'done' : ''}">${iconHtml('ui-feat', '🎖')} ${f.text} ${s.feats?.[st.id] ? '✅' : `<small>🐟${FEAT_TUNA * (st.hard ? 2 : 1)}</small>`}</div>` : '')(featFor(st))}
        ${has(s, 'modes') && best > 0 ? `<button class="ch-chip" data-act="challenge">${iconHtml('ui-challenge', '🔥')} 도전 Lv.${Math.min(s.challenge ?? 0, (s.chBest?.[st.id] ?? 0) + 1)} <small>${(s.chBest?.[st.id] ?? 0) ? `최고 Lv.${s.chBest![st.id]}` : '더 어렵게, 보상은 더 많이'}</small></button>` : ''}
        ${!has(s, 'intel') ? '' : ((w, ln, fm) => `<button class="intel-chip" data-act="intel">${iconHtml('ui-intel', '🔍')} 작전 회의 <span>${iconHtml(`w-${w.id}`, w.icon)} ${w.name}</span><span>${ln.icon} ${ln.name}</span><span>${iconHtml(`form-${fm.id}`, '🧭')} ${fm.name}</span></button>`)(stageWeather(st, today()), LANE_INFO[stageLane(st)], FORMATIONS.find((f) => f.id === (s.formation ?? 'wide'))!)}`;
    return `
      <section class="stage-head ${st.hard && !inf ? 'hard' : ''} ${inf ? 'endless' : ''}">
        <div class="mode-toggle" ${has(s, 'modes') ? '' : 'hidden'}>
          <button class="${st.hard || inf || wkSel ? '' : 'on'}" data-act="mode" data-arg="normal">보통</button>
          <button class="${st.hard && !inf && !wkSel ? 'on' : ''}" data-act="mode" data-arg="hard">🔥 어려움</button>
          <button class="${inf ? 'on' : ''} ${infOpen ? '' : 'locked'}" data-act="mode" data-arg="inf">${infOpen ? '♾️ 무한' : '🔒 무한'}</button>
          <button class="${wkSel ? 'on' : ''}" data-act="mode" data-arg="weekly">${iconHtml('ui-weekly', '🏆')} 주간</button>
        </div>${head}
      </section>
      <section class="diorama">
        <canvas data-anim="stage" data-stage="${st.id}"></canvas>
        ${unlocked || inf || wkSel ? '' : `<div class="lock-cover">🔒<small>${st.hard ? '보통을 깨고 이전 판 어려움도 깨면 열려요' : '이전 스테이지를 클리어하면 열려요'}</small></div>`}
        ${getWorld(`front-${HERO_ID}`) ? `<img class="home-hero" src="${getWorld(`front-${HERO_ID}`)!.src}" alt="">` : ''}
        <div class="side left">
          ${has(s, 'base') ? `<button class="side-btn" data-act="base"><span>${iconHtml('btn-base', '🏰')}</span><small>우리집</small>${baseUpReady(s) ? '<i class="dot"></i>' : ''}</button>` : ''}
        </div>
        <div class="side right">
          ${has(s, 'map') ? `<button class="side-btn" data-act="tab" data-arg="map"><span>${iconHtml('tab-map', '🗺️')}</span><small>지도</small></button>` : ''}
        </div>
      </section>
      ${inf ? `<section class="chests endless-note"><small>버틴 웨이브만큼 코인·참치·털실을 받아요. 최고 기록을 넘으면 참치 보너스!</small></section>` : `<section class="chests">
        ${chest(1, `${COIN()}${st.reward.coins}`)}
        <div class="chest-line"></div>
        ${chest(2, `${TUNA()}20 · 장비`)}
        <div class="chest-line"></div>
        ${chest(3, `${TUNA()}20 · 장비+1`)}
      </section>`}
 ${tmrGiftPending(s) ? ((c) => `<div class="tmr-gift">${c ? `<canvas class="mini-face" data-face="${c.id}"></canvas>` : '<span class="tg-ic">🐟</span>'}<span><b>🎁 내일의 선물</b><small>${c?.id === 'toyger' ? '내일 또 오면 범이가 우리 식구가 돼요' : c?.id === 'turkishvan' ? '내일 또 오면 반달이 우리 식구가 돼요' : '내일 또 오면 참치 300을 받아요'}</small></span></div>`)(tmrGiftCat(s)) : ''}
 ${(() => { const a = lobbyAdvice(s)[0]; return a ? `<button class="next-step" data-act="${a.act}" data-arg="${a.arg ?? ''}"><span>다음 할 일</span>${a.text}<b>›</b></button>` : ''; })()}
      <div class="start-wrap">${energyActive(s) ? this.energyRow() : ''}
      <button class="start-btn" data-act="start" data-arg="${wkSel ? 'weekly' : inf ? 'inf' : st.id}" ${unlocked || inf || wkSel ? '' : 'disabled'}>
        <span>${wkSel ? '주간 도전!' : inf ? '도전!' : '집 지키러 출동!'}</span><small>🐾 ${esc(CAT_BY_ID[HERO_ID].name)}${team.length > 1 ? ` 외 ${team.length - 1}마리` : ''}${energyActive(s) ? ' · ⚡1' : ''}</small>
      </button></div>
      ${team.length <= 1 ? '' : `<button class="team-strip" data-act="tab" data-arg="cats">
        <canvas class="mini-face" data-face="${HERO_ID}"></canvas>
        <span class="team-note"><b>함께 싸울 고양이</b><small>싸우다가 카드로 한 마리씩 합류해요</small></span>
        ${team.slice(1, 5).map((id) => `<canvas class="mini-face small" data-face="${id}"></canvas>`).join('')}${team.length > 5 ? `<span class="mini-more">+${team.length - 5}</span>` : ''}
      </button>`}`;
  }

  // ── 고양이 탭
  private catsView(): string {
    const s = this.save;
    const def = CATS[this.catIdx];
    const o = s.cats[def.id];
    const owned = CATS.filter((c) => s.cats[c.id]).length;
    const coll = collectionBonus(s);
    const row = CATS.map((c, i) => {
      const oc = s.cats[c.id];
      return `<button class="pchip ${i === this.catIdx ? 'sel' : ''} ${oc ? '' : 'locked'}" data-act="cat-pick" data-arg="${c.id}" style="--rc:${RARITY_COLOR[c.rarity]}">
        ${oc ? `<canvas data-face="${c.id}"></canvas>` : '<span class="q">?</span>'}
        ${oc ? `<em>${oc.level}</em>` : ''}${oc && c.hero ? '<b class="in">리더</b>' : ''}
        ${oc && canStarUp(s, c.id).ok ? '<i class="dot"></i>' : ''}
      </button>`;
    }).join('');
    let main: string;
    if (!o) {
      main = `
        <div class="cat-title"><div>${rarityBadge(def.rarity)}</div><h2>???</h2><div class="lv">아직 만나지 못한 고양이</div></div>
        <div class="cat-stage"><canvas class="bigcat" data-anim="cat" data-id="${def.id}"></canvas>
        <button class="nav-arrow left" data-act="cat-prev">◀</button>
        <button class="nav-arrow right" data-act="cat-next">▶</button></div>
        <div class="cat-actions"><button class="btn gold" data-act="tab" data-arg="shop">📦 상자 뽑기에서 만나기</button></div>`;
    } else {
      const st = catStats(def, o);
      const cap = levelCap(o.stars);
      const lvCost = levelUpCost(def, o.level);
      const need = o.stars < MAX_STARS ? STAR_COST[o.stars] : 0;
      main = `
        <div class="cat-title">
          <div>${rarityBadge(def.rarity)} <span class="breed">${esc(def.breed)}</span></div>
          <h2>${esc(def.name)}${def.hero ? ' <button class="rename-btn" data-act="rename">✏️ 이름</button>' : ''}</h2>
          <div class="lv">Lv.${o.level}<small>/${cap}</small> ${stars(o.stars)}</div>
          ${((b) => `<div class="bond" title="함께 출전할수록 올라요">${iconHtml('ui-bond', '💞')} 친밀도 Lv.${b.level}${b.need ? `<span class="bond-bar"><i style="width:${Math.round((b.cur / b.need) * 100)}%"></i></span>` : ' <small>MAX</small>'}<small>공·체 +${Math.round((b.level - 1) * BOND_STAT * 100)}%</small></div>`)(bondLevel(o.bond))}
          <button class="role-chip" data-act="role-info" data-arg="${def.id}">${ROLE_INFO[def.role]?.[0] ?? '🐾'} ${esc(def.role)} <small>${synergiesOf(def.id).map((x) => x.icon).join('')} ⓘ</small></button>
          ${((tr) => `<button class="trait-chip" data-act="trait" data-arg="${def.id}">${iconHtml(`trait-${tr.id}`, tr.emoji)} ${tr.name}${def.hero ? ' ✏️' : ''}</button>`)(traitOf(def.id, s.traits))}
          ${STRENGTHS[def.id] ? `<div class="str-tags">${CAT_VS[def.id] ? `<span class="vs">${iconHtml(`fam-${CAT_VS[def.id]}`, FAMILY_INFO[CAT_VS[def.id]].icon)} ${FAMILY_INFO[CAT_VS[def.id]].name} +30%</span>` : ''}${STRENGTHS[def.id].good.map((g) => `<span>👍 ${g}</span>`).join('')}</div>` : ''}
        </div>
        <div class="cat-stage">
        <canvas class="bigcat" data-anim="cat" data-id="${def.id}"></canvas>
        <div class="side left">
          ${getArt(def.id, 'face') || getArt(def.id, 'full') ? `<button class="side-btn" data-act="album" data-arg="${def.id}"><span>📷</span><small>앨범</small></button>` : ''}
          ${has(s, 'gear') ? `<button class="side-btn" data-act="tab" data-arg="bag"><span>${iconHtml('ui-gear', '🎒')}</span><small>장비</small></button>` : ''}
        </div>
        <div class="side right">
          <button class="side-btn" data-act="skills" data-arg="${def.id}"><span>${wIcon(def)}</span><small>스킬</small></button>
          <button class="side-btn" data-act="cat-stats" data-arg="${def.id}"><span>${iconHtml('ui-stats', '📊')}</span><small>기록</small></button>
        </div>
        <button class="nav-arrow left" data-act="cat-prev">◀</button>
        <button class="nav-arrow right" data-act="cat-next">▶</button>
        </div>
        <div class="skill-badge"><span class="ic">${wIcon(def)}</span>${esc(def.skillName)}<small>${iconHtml('atk', '⚔️')} ${st.atk} · ${iconHtml('def', '🛡')} +${st.hp}</small></div>
        <div class="cat-actions">
          <button class="btn ${canLevelUp(s, def.id).ok ? 'pink' : 'off'}" data-act="levelup" data-arg="${def.id}">레벨 업 <small class="delta">⚔️ ${st.atk} → ${catStats(def, { ...o, level: o.level + 1 }).atk}</small><small>${o.level >= cap ? '최대 레벨 (진화하면 올라가요)' : `${COIN()} ${fmt(lvCost)}`}</small></button>
          <button class="btn ${canStarUp(s, def.id).ok ? 'gold' : 'off'}" data-act="starup" data-arg="${def.id}">★ 진화<small>${o.stars >= MAX_STARS ? '최고 단계' : `진화 조각 ${o.shards}/${need}`}</small></button>
        </div>`;
    }
    return `
      <section class="showcase" style="--rc:${RARITY_COLOR[def.rarity]}">
        ${main}
      </section>
      <div class="collect-banner"><span>도감 보너스</span><b>${fmtStat(coll)}</b><small>${owned}/${CATS.length}</small>
        ${smartCount(s) ? `<button class="starall-btn" data-act="smart-up">${iconHtml('ui-smart', '✨')} 추천 강화</button>` : ''}</div>
      <div class="prow">${row}</div>`;
  }

  // ── 가방 탭
  private itemCard(it: Item, extra = ''): string {
    const eq = isEquipped(this.save, it);
    return `<button class="item r-${it.rarity}" data-act="item" data-arg="${it.uid}" ${extra}>
      <span class="ico">${eqIcon(it.slot, it.rarity)}</span>
      <span class="ilv">Lv.${it.level}</span>
      <span class="irar">${it.rarity}</span>
      ${eq ? '<span class="eq">E</span>' : ''}
    </button>`;
  }

  private bagView(): string {
    const s = this.save;
    const b = bonuses(s);
    const slots = SLOTS.map((slot) => {
      const it = s.items.find((i) => i.uid === s.equip[slot]);
      if (!it) return `<button class="item empty" data-act="slot" data-arg="${slot}"><span class="ico">${eqIcon(slot)}</span><span class="ilv">${SLOT_INFO[slot].name}</span></button>`;
      return this.itemCard(it);
    }).join('');
    const statLine = ([
      ['공격력', b.atk + b.collection], ['체력', b.hp], ['공속', b.speed], ['피해감소', b.reduce], ['경험치', b.xp], ['코인', b.coin],
    ] as [string, number][]).filter(([, v]) => v > 0).map(([k, v]) => `<span>${k} <b>${fmtStat(v)}</b></span>`).join('');
    let inv = '';
    if (this.bagTab === 'equip') {
      const list = s.items
        .filter((i) => this.bagFilter === 'all' || i.slot === this.bagFilter)
        .sort((a, c) => RARITY_LIST.indexOf(a.rarity) - RARITY_LIST.indexOf(c.rarity) || c.level - a.level || SLOTS.indexOf(a.slot) - SLOTS.indexOf(c.slot));
      inv = `
        <div class="inv-head">
          <div class="filters">
            <button class="${this.bagFilter === 'all' ? 'on' : ''}" data-act="bag-filter" data-arg="all">ALL</button>
            ${SLOTS.map((sl) => `<button class="${this.bagFilter === sl ? 'on' : ''}" data-act="bag-filter" data-arg="${sl}">${eqIcon(sl)}</button>`).join('')}
          </div>
          <button class="btn small" data-act="auto-equip">자동 장착</button>
          <button class="btn small gold" data-act="merge">장비 업그레이드</button>
        </div>
        <div class="inv-grid">${list.map((it) => this.itemCard(it)).join('') || '<p class="muted empty-msg">장비가 없어요. 스테이지를 클리어하거나 상점에서 얻어요.</p>'}</div>`;
    } else {
      const mats = [
        [YARN(), '털실', s.yarn],
        [TUNA(), '참치캔', s.tuna],
        [COIN(), '코인', s.coins],
        ...CATS.filter((c) => s.cats[c.id] && s.cats[c.id].shards > 0).map((c) => [wIcon(c), `${c.name} 조각`, s.cats[c.id].shards]),
      ] as [string, string, number][];
      inv = `<div class="inv-grid mats">${mats.map(([ic, name, n]) => `
        <div class="item mat"><span class="ico">${ic}</span><span class="ilv">${fmt(n)}</span><span class="mname">${esc(name)}</span></div>`).join('')}</div>
        <p class="muted">${YARN()} 털실은 장비 강화 재료예요. 장비 분해, 스테이지 보상, 낮잠 보상으로 얻어요.</p>`;
    }
    return `
      <button class="back-chip" data-act="tab" data-arg="cats">← 고양이로</button>
      <section class="equip-panel">
        <canvas class="bigcat small" data-anim="cat" data-id="${HERO_ID}"></canvas>
        <div class="power"><small>전투력</small>${fmt(teamPower(s))}</div>
        <div class="eslots">${slots}</div>
        <div class="statline">${statLine || '<span>장비를 장착하면 모든 고양이가 강해져요</span>'}</div>
      </section>
      <section class="inventory">
        ${inv}
      </section>
      <nav class="subtabs">
        <button class="${this.bagTab === 'equip' ? 'on' : ''}" data-act="bag-tab" data-arg="equip">장비 가방 <small>${s.items.length}</small></button>
        <button class="${this.bagTab === 'mat' ? 'on' : ''}" data-act="bag-tab" data-arg="mat">재료 가방</button>
      </nav>`;
  }

  // ── 상점 탭
  private shopView(): string {
    const s = this.save;
    const freeReady = s.freeDay !== today();
    const rates = RARITY_LIST.map((r) => `<span><i style="background:${RARITY_COLOR[r]}"></i>${r} ${Math.round(RATES[r] * 100)}%</span>`).join('');
    return `
      <section class="shop-card free ${freeReady ? '' : 'done'}">
        <div class="sc-ico">${iconHtml('chest-open', '🎁')}</div>
        <div class="sc-body"><b>오늘의 무료 상자</b><small>매일 고양이 뽑기 1회 + 장비 1개</small></div>
        <button class="btn ${freeReady ? 'gold' : 'off'}" data-act="free">${freeReady ? '받기' : '내일 또!'}</button>
      </section>
      <section class="shop-card ad">
        <div class="sc-ico">📺</div>
        <div class="sc-body"><b>광고 보고 무료로 열기</b><small>광고를 끝까지 보면 바로 열어 드려요 (매일 초기화)</small></div>
        <div class="ad-btns">
          <button class="btn ${adLeft(s, 'cat') ? 'pink' : 'off'}" data-act="ad-cat">🐱 고양이 1회<small>${adLeft(s, 'cat')}/3</small></button>
          <button class="btn ${adLeft(s, 'item') ? 'blue' : 'off'}" data-act="ad-item">🎒 장비 1개<small>${adLeft(s, 'item')}/3</small></button>
        </div>
      </section>
      <section class="shop-card big">
        ${iconHtml('box', '<div class="box"><div class="box-lid"></div><div class="box-body">📦<span>FRAGILE · 냥</span></div><div class="ears"><i></i><i></i></div></div>', 'box-img')}
        <b class="sc-title">${iconHtml('ui-meet', '🐱')} 고양이 만나기</b>
        <small class="muted">골판지 상자에서 새 고양이가 나와요. 이미 있는 고양이면 진화 조각 +10</small>
        <div class="rates">${rates}</div>
        <p class="muted rate-note">등급은 얼마나 귀한지일 뿐! 모든 고양이가 비슷하게 세고, 싸우는 방식이 달라요</p>
        <div class="pull-buttons">
          <button class="btn" data-act="pull" data-arg="1">1회<br><small>${TUNA()} ${PULL_COST}</small></button>
          <button class="btn gold" data-act="pull" data-arg="10">10회<br><small>${TUNA()} ${PULL10_COST} · SR 이상 확정</small></button>
        </div>
      </section>
      <section class="shop-card big gear">
        <div class="gear-ico">${SLOTS.map((sl) => `<span>${eqIcon(sl)}</span>`).join('')}</div>
        <b class="sc-title">🎒 장비 상자</b>
        <small class="muted">목걸이·모자·장난감·방석·밥그릇·방울 중 하나. 스테이지를 깰수록 좋은 장비가 잘 나와요</small>
        <div class="pull-buttons">
          <button class="btn" data-act="pull-item" data-arg="1">1개<br><small>${TUNA()} ${ITEM_BOX_COST}</small></button>
          <button class="btn gold" data-act="pull-item" data-arg="10">10개<br><small>${TUNA()} ${ITEM_BOX10_COST} · SR 이상 확정</small></button>
        </div>
      </section>`;
  }

  // ── 지도 탭
  private mapView(): string {
    const s = this.save;
    let lastArea = '';
    return `<h2 class="map-title">지도 <small>스테이지를 골라 출전해요</small></h2>` + STAGES.map((st) => {
      const unlocked = isUnlocked(s, st);
      const best = s.stages[st.id] ?? 0;
      const ch = CHAPTERS.find((c) => c.from === st.no);
      const chDone = ch ? STAGES.filter((x) => x.no >= ch.from && x.no < ch.from + 10).every((x) => (s.stages[x.id] ?? 0) > 0) : false;
      const header = (ch ? `<h2 class="chapter">${ch.name}${chDone ? iconHtml(ch.from === 11 ? 'badge-ch2' : 'chest-royal', '🏅', 'badge') : ''}</h2>` : '') + (st.area !== lastArea ? `<h3 class="area">${AREA_NAME[st.area]}</h3>` : '');
      lastArea = st.area;
      const hardBest = s.stages[`${st.id}h`] ?? 0;
      return `${header}
        <button class="stage ${unlocked ? '' : 'locked'} ${st.boss ? 'boss' : ''} ${st.id === s.selectedStage ? 'sel' : ''}" data-act="select-stage" data-arg="${st.id}">
          <div class="no">${st.no}</div>
          <div class="info">
            <b>${esc(st.name)}</b>
            <small>${fmtTime(st.duration)} 버티기 · 적 강함 x${st.mul.toFixed(1)}</small>
          </div>
          ${unlocked ? (best ? stars(best, 3) : '<span class="newtag">NEW</span>') : '<span class="lock">🔒</span>'}
          ${hardBest ? `<span class="hardstars">🔥${hardBest}</span>` : ''}
        </button>`;
    }).join('');
  }

  // ───────────── 모달 ─────────────

  private openModal(html: string, cls = ''): void {
    this.modal.innerHTML = `<div class="sheet ${cls}">${html}</div>`;
    this.modal.hidden = false;
    this.paintPortraits(this.modal);
    this.drawGuide();
  }

  private closeModal(): void {
    this.modal.hidden = true;
    this.modal.innerHTML = '';
    this.drawGuide();
  }

  // ───────────── 첫 승리 뒤 로비 안내 (입양 → 성장 → 다시 전투) ─────────────

  /** 첫 승리 뒤 한 번 시작 */
  /** 패배 후 '강화하기': 고양이 화면으로 가서 추천 강화를 바로 보여 준다 */
  openGrow(): void {
    this.tab = 'cats';
    this.catIdx = Math.max(0, CATS.findIndex((c) => c.id === HERO_ID));
    this.render();
    if (smartCount(this.save) > 0) setTimeout(() => { const b = document.createElement('button'); b.dataset.act = 'smart-up'; void this.onClick({ target: b } as unknown as MouseEvent); }, 250);
    else this.toast('코인이 모자라요. 쉬운 단계를 다시 깨서 코인을 모아 보세요!');
  }

  startGuide(): void {
    const s = this.save;
    // 새로 열린 기능을 짧게 알리고, 처음 한 번은 손가락으로 안내
    const fresh = newlyUnlocked(s);
    if (fresh.length) {
      markSeen(s, fresh);
      setTimeout(() => this.toast(`🎉 새로 열렸어요: ${fresh.map((f) => FEATURE_NAME[f]).join(', ')}`), 300);
    }
    if (fresh.includes('cats') && (s.guide === undefined || s.guide === 0)) s.guide = 1;
    else if (fresh.includes('shop') && !s.guide) {
      s.guide = 11;
      if (s.tuna < PULL_COST) s.tuna = PULL_COST; // 첫 만남 비용 선물
    }
    writeSave(s);
    this.render();
  }

  private guideStep(act: string, arg: string): void {
    const g = this.save.guide;
    if (!g) return;
    let next = g;
    if (g === 1 && act === 'tab' && arg === 'cats') { next = 2; this.catIdx = Math.max(0, CATS.findIndex((c) => c.id === HERO_ID)); }
    else if (g === 2 && (act === 'smart-go' || act === 'levelup')) next = 3;
    else if (g === 3 && act === 'tab' && arg === 'battle') next = 0;
    else if (g === 11 && act === 'tab' && arg === 'shop') next = 12;
    else if (g === 12 && act === 'pull') next = 0;
    else if (act === 'guide-skip') next = 0;
    if (next !== g) { this.save.guide = next; writeSave(this.save); track('guide', { step: next, skip: act === 'guide-skip' }); }
  }

  private drawGuide(): void {
    document.querySelectorAll('.guide-ring, .guide-tip').forEach((n) => n.remove());
    const g = this.save.guide;
    if (!g || this.root.hidden || !this.modal.hidden) return;
    const steps: Record<number, [string, string]> = {
      1: ['nav.tabs4 [data-arg="cats"]', '이긴 보상으로 고양이를 <b>강하게</b> 만들 수 있어요!<br>아래 <b>고양이</b>를 눌러 보세요'],
      2: ['[data-act="smart-up"], [data-act="levelup"]', '<b>✨ 추천 강화</b>를 누르면<br>알아서 가장 좋게 강해져요'],
      3: ['nav.tabs4 [data-arg="battle"]', '강해졌어요! <b>홈</b>에서<br>다음 집을 지키러 가요'],
      11: ['nav.tabs4 [data-arg="shop"]', '🐱 새 고양이 친구를 <b>만날</b> 수 있어요!<br>아래 <b>상점</b>을 눌러 보세요'],
      12: ['[data-act="pull"][data-arg="1"]', '참치캔으로 상자를 열면 새 고양이가 나와요.<br><b>1회</b>를 눌러 보세요!'],
    };
    const st = steps[g];
    if (!st) return;
    const el = this.root.querySelector<HTMLElement>(st[0]);
    if (!el) { if (g === 2 && this.tab === 'cats') { this.save.guide = 3; writeSave(this.save); } return; }
    // 아래 메뉴가 아닌 버튼(상점의 '1회' 등)은 목록 아래쪽에 숨어 있을 수 있다 → 먼저 화면 가운데로 굴려 온다
    // (예전엔 안 보이는 자리를 그대로 표시해서, 링이 엉뚱하게 아래 메뉴 '고양이' 위에 떴다)
    if (!el.closest('nav')) el.scrollIntoView({ block: 'center', behavior: 'instant' as ScrollBehavior });
    const ring = document.createElement('div');
    ring.className = 'guide-ring';
    const tip = document.createElement('div');
    tip.className = 'guide-tip';
    tip.innerHTML = `${st[1]}<button data-gskip>안내 끄기</button>`;
    const place = (): void => {
      if (!ring.isConnected) { window.removeEventListener('scroll', place, true); window.removeEventListener('resize', place); return; }
      const r = el.getBoundingClientRect();
      Object.assign(ring.style, { left: `${r.left - 6}px`, top: `${r.top - 6}px`, width: `${r.width + 12}px`, height: `${r.height + 12}px` });
      const below = r.top + r.height / 2 < window.innerHeight / 2;
      tip.style.top = below ? `${r.bottom + 16}px` : '';
      tip.style.bottom = below ? '' : `${window.innerHeight - r.top + 16}px`;
      tip.classList.toggle('below', below);
      tip.classList.toggle('above', !below);
    };
    tip.querySelector('[data-gskip]')!.addEventListener('click', () => { this.guideStep('guide-skip', ''); this.drawGuide(); });
    document.body.append(ring, tip);
    place();
    // 굴리거나 화면 크기가 바뀌어도 링·말풍선이 버튼을 따라간다 (그림이 늦게 떠서 자리가 밀리는 경우 포함)
    window.addEventListener('scroll', place, true);
    window.addEventListener('resize', place);
    setTimeout(place, 300);
  }

  private openSkills(id: string): void {
    const def = CAT_BY_ID[id];
    const o = this.save.cats[id];
    const w = def.weapon;
    this.openModal(`
      <button class="x" data-act="close">✕</button>
      <h2>${wIcon(def)} ${esc(def.skillName)} <small>${def.name}</small></h2>
      <p class="muted">${esc(w.intro)}</p>
      <p class="muted">전투 중 NEW 카드로 합류한 뒤, 아래 강화 중에서 골라 키워요. 고양이 레벨과 진화(★)는 기본 위력을 올리고, 진화하면 새 강화 갈래가 열려요.</p>
      <ul class="skill">${w.mods.map((x) => { const locked = (x.star ?? 0) > (o?.stars ?? 0); return `<li class="${locked ? 'locked' : 'cur'}">${x.star ? `<span class="star-tag">★${x.star} 진화 갈래</span> ` : ''}${esc(x.name)} <small>(최대 ${x.max}회)</small><br><span class="muted">${esc(x.desc)}${locked ? ` · 🔒 ★${x.star} 진화하면 전투 카드에 나와요` : ''}</span></li>`; }).join('')}</ul>
      ${def.hero && o ? `<h3>🐾 대장의 발도장 <small>대장 전용</small></h3><ul class="skill"><li class="cur">${STAMP_DESC}</li></ul>` : ''}
      ${def.hero && o ? `<h3>📣 꾹꾹이 응원 <small>★${o.stars}</small></h3><ul class="skill"><li class="cur">${esc(rallyDesc(o.stars))}</li></ul>` : ''}
      <p class="muted">${esc(def.bio)}</p>`);
  }

  private openAlbum(id: string): void {
    const def = CAT_BY_ID[id];
    this.openModal(`
      <button class="x" data-act="close">✕</button>
      <h2>📷 ${def.name}의 앨범</h2>
      ${getArt(id, 'full') ? `<img class="album-full" src="${getArt(id, 'full')!.src}" alt="${def.name} 일러스트">` : `<canvas class="album-photo" data-look="${id}"></canvas>`}
      <p class="muted center">${esc(def.bio)}</p>`, 'album');
  }

  /** 도전 단계 고르기: 그 판 최고 기록 +1까지 */
  private openChallenge(): void {
    const s = this.save;
    const st = this.stage;
    const best = s.chBest?.[st.id] ?? 0;
    const cur = Math.min(s.challenge ?? 0, best + 1);
    this.openModal(`
      <button class="x" data-act="close">✕</button>
      <h2>🔥 도전 단계 <small class="muted">${st.no}단계</small></h2>
      <p class="muted">강해졌다면 규칙을 하나씩 더해 보세요. <b>한 단계마다 보상 +15%</b>, 깨면 다음 단계가 열려요.</p>
      <div class="ch-list">${CH_RULES.map((r, i) => {
        const lock = i > best + 1;
        return `<button class="ch-row ${i === cur ? 'on' : ''} ${lock ? 'locked' : ''}" ${lock ? 'disabled' : `data-act="ch-set" data-arg="${i}"`}>
          <b>Lv.${i}</b><span><i class="ch-t">${iconHtml(`ch-${i}`, r.icon)} ${r.name}</i><small>${r.desc}</small></span><em>${i ? `보상 x${chRewardMul(i).toFixed(2)}` : ''}${i <= best && i ? ' ✅' : ''}${lock ? ' 🔒' : ''}</em></button>`;
      }).join('')}</div>
      <p class="muted">규칙은 쌓여요. Lv.${CH_MAX}은 모든 규칙이 한꺼번에! 고른 단계는 다른 판에서도 (열린 만큼) 적용돼요.</p>`);
  }

  /** 성격 설명 (대장은 직접 고를 수 있음) */
  private openTrait(id: string): void {
    const s = this.save;
    const def = CAT_BY_ID[id];
    const cur = traitOf(id, s.traits);
    const card = (t: (typeof TRAITS)[TraitId], on: boolean, pick: boolean): string => `
      <${pick ? 'button' : 'div'} class="tr-card ${on ? 'on' : ''}" ${pick ? `data-act="trait-set" data-arg="${id}:${t.id}"` : ''}>
        <span class="tr-ic">${iconHtml(`trait-${t.id}`, t.emoji)}</span>
        <div><b>${t.name}</b><small>상시: ${t.passive}</small><small>✨ ${t.awaken}</small></div>
      </${pick ? 'button' : 'div'}>`;
    this.openModal(`
      <button class="x" data-act="close">✕</button>
      <h2>${esc(def.name)}의 성격</h2>
      <p class="muted">딴짓하는 고양이를 <b>${'2.5'}초 안에</b> 톡 깨우면 성격대로 <b>각성</b>해요! 늦게 깨우면 그냥 돌아와요.</p>
      ${def.hero ? `<p class="muted">대장은 우리 고양이처럼 성격을 직접 골라 주세요 🐾</p>${TRAIT_IDS.map((t) => card(TRAITS[t], t === cur.id, true)).join('')}` : card(cur, true, false)}`);
  }

  /** 작전 회의: 날씨 · 적의 길 · 나올 적 · 추천 고양이 · 진형 고르기 */
  private openIntel(): void {
    const s = this.save;
    const st = this.stage;
    const w = stageWeather(st, today());
    const lane = stageLane(st);
    const li = LANE_INFO[lane];
    // 나올 적 (비중 합산)
    const weight = new Map<EnemyKind, number>();
    for (const mix of [st.early, st.late]) for (const [k, v] of Object.entries(mix) as [EnemyKind, number][]) weight.set(k, (weight.get(k) ?? 0) + v);
    for (const bu of st.bursts) weight.set(bu.kind, (weight.get(bu.kind) ?? 0) + 1);
    const famW: Record<Family, number> = { bug: 0, beast: 0, flyer: 0, heavy: 0 };
    let tot = 0;
    for (const [k, v] of weight) { famW[familyOf(ENEMIES[k])] += v; tot += v; }
    const fams = (Object.keys(famW) as Family[]).filter((f) => famW[f] > 0).sort((a, b) => famW[b] - famW[a]);
    const trait = (k: EnemyKind): string => {
      const d = ENEMIES[k];
      const t: string[] = [];
      if (d.catShot && d.range) t.push('🎯 고양이 저격');
      else if (d.range) t.push('🏹 원거리');
      if (d.flying) t.push('🕊️ 비행');
      if (d.armor) t.push('🛡️ 방패');
      if (d.burrow) t.push('⛏️ 땅굴');
      if (d.hop) t.push('🐸 점프');
      const MOVE: Record<string, string> = { dash: '💨 돌진', leap: '🦗 멀리뛰기', roll: '⚙️ 굴러오기', shell: '🐌 껍질 숨기', grab: '🤼 집게', bounce: '🔵 지그재그',
        powder: '💤 재우기', blink: '🥷 순간이동', heal: '🍯 치료', side: '🦎 옆걸음', dive: '🦇 급강하', boom: '💥 자폭' };
      if (d.move) t.push(MOVE[d.move]);
      if (d.split) t.push('📦 분열');
      return t.join(' ');
    };
    const face = (k: EnemyKind): string => { const src = getWorld(`enemy-${ENEMIES[k].look ?? k}`)?.src; return src ? `<img src="${src}" alt="">` : '👾'; };
    const kinds = [...weight.keys()].sort((a, b) => (weight.get(b) ?? 0) - (weight.get(a) ?? 0));
    const bossK = st.boss ? [st.boss.kind, ...(st.boss.with ? [st.boss.with] : [])] : [];
    const top = fams[0];
    const recs = Object.keys(s.cats).filter((id) => CAT_VS[id] === top).slice(0, 5);
    const fm = s.formation ?? 'wide';
    this.openModal(`
      <button class="x" data-act="close">✕</button>
      <h2>🔍 St.${st.no} 작전 회의</h2>
      <div class="intel-row">
        <div class="intel-box"><b>${iconHtml(`w-${w.id}`, w.icon)} 오늘의 날씨: ${w.name}</b><small>${w.desc}</small></div>
        <div class="intel-box"><b>${li.icon} 적의 길: ${li.name}</b><small>${li.desc}</small></div>
      </div>
      <h3>👾 나올 적 <small class="muted">${fams.map((f) => `${iconHtml(`fam-${f}`, FAMILY_INFO[f].icon)}${FAMILY_INFO[f].name} ${Math.round((famW[f] / tot) * 100)}%`).join(' · ')}</small></h3>
      <div class="intel-enemies">
        ${kinds.map((k) => `<div class="ie"><span class="ie-face">${face(k)}</span><b>${ENEMIES[k].name}</b><small>${iconHtml(`fam-${familyOf(ENEMIES[k])}`, FAMILY_INFO[familyOf(ENEMIES[k])].icon)} ${trait(k)}</small></div>`).join('')}
        ${bossK.map((k) => `<div class="ie boss"><span class="ie-face">${face(k)}</span><b>👑 ${ENEMIES[k].name}</b><small>보스 · ${trait(k) || '마지막에 등장'}</small></div>`).join('')}
      </div>
      <h3>🐱 추천 고양이 <small class="muted">${FAMILY_INFO[top].icon} ${FAMILY_INFO[top].name}에 강한 고양이 (+30%)</small></h3>
      <div class="intel-recs">${recs.length ? recs.map((id) => `<span class="ir">${getWorld(`front-${id}`) ? `<img src="${getWorld(`front-${id}`)!.src}" alt="">` : ''}<small>${esc(CAT_BY_ID[id].name)}</small></span>`).join('') : '<p class="muted">아직 이 적에 강한 고양이가 없어요. 상자를 열어 만나 보세요!</p>'}</div>
      <p class="muted">추천 고양이는 전투 중 NEW 카드로 나오면 먼저 데려가 주세요.</p>
      <h3>🧭 진형 고르기 <small class="muted">모인 쪽 앞 적에게 +25% (반대쪽은 약해져요)</small></h3>
      <div class="intel-forms">${FORMATIONS.map((f) => `<button class="if ${f.id === fm ? 'on' : ''}" data-act="formation" data-arg="${f.id}"><span>${iconHtml(`form-${f.id}`, f.icon)}</span><b>${f.name}</b><small>${f.desc}</small>${f.best.includes(lane) ? '<em>👍 추천</em>' : ''}</button>`).join('')}</div>
      <button class="btn gold intel-go" data-act="intel-go" ${isUnlocked(s, st) ? '' : 'disabled'}>⚔️ 이 작전으로 출전!</button>`);
  }

  private decorSlot = 0;
  /** 우리집 꾸미기: 미리보기 띠 + 테마 · 장식 줄 · 소품 · 문패 */
  private openDecor(): void {
    const s = this.save;
    const d = decorOf(s);
    const th = THEMES.find((x) => x.id === d.theme) ?? THEMES[0];
    const gl = GARLANDS.find((x) => x.id === d.garland);
    const cur = (c: string): string => (c === 'coins' ? COIN() : c === 'yarn' ? '🧶' : TUNA());
    const slots = DECOR_SLOTS.map((x, i) => {
      const it = DECOR.find((k) => k.id === d.slots[i]);
      return `<button class="dc-slot ${i === this.decorSlot ? 'sel' : ''} ${it ? 'has' : ''}" style="left:${x * 100}%" data-act="decor-slot" data-arg="${i}">${it ? propImg(`decor-${it.id}`, it.icon) : '＋'}</button>`;
    }).join('');
    const garlandDots = gl && gl.colors.length ? `<div class="dc-garland">${Array.from({ length: 14 }, (_, i) => `<i style="--c:${gl.colors[i % gl.colors.length]}" class="g-${gl.id}"></i>`).join('')}</div>` : '';
    const score = decorScore(d);
    this.openModal(`
      <button class="x" data-act="base">✕</button>
      <h2>🎀 우리집 꾸미기</h2>
      <div class="dc-preview" style="--wall:${th.wall};--trim:${th.trim}">
        ${garlandDots}
        ${slots}
        ${((wsrc) => wsrc ? `<img class="dc-wallimg" src="${wsrc}" alt=""><div class="dc-tint"></div>` : '<div class="dc-wall"></div>')(baseOf(s).wall > 0 ? getWorld(`base-tier-${baseOf(s).wall}`)?.src : undefined)}
        ${[HERO_ID, ...Object.keys(s.cats).filter((id) => id !== HERO_ID).sort((a, b) => (s.cats[b].bond ?? 0) - (s.cats[a].bond ?? 0)).slice(0, 3)].map((id, i) => {
          const src = getWorld(`front-${id}`)?.src;
          return src ? `<img class="dc-cat" src="${src}" style="left:${[50, 22, 78, 36][i]}%;animation-delay:${i * 0.4}s" alt="">` : '';
        }).join('')}
        ${d.plate ? `<div class="dc-plate">${esc(d.plate)}</div>` : ''}
      </div>
      <p class="muted center">자리(＋)를 고르고 아래 소품을 누르면 놓여요 · 꾸미기 점수 <b>${score}</b> → 낮잠 보상 +${Math.round(napDecorBonus(d) * 100)}%</p>
      <h3>🧸 소품 <small class="muted">${this.decorSlot + 1}번 자리에 놓기</small> ${d.slots[this.decorSlot] ? '<button class="btn small off" data-act="decor-clear">비우기</button>' : ''}</h3>
      <div class="dc-grid">${DECOR.map((it) => {
        const own = d.owned.includes(it.id);
        return `<button class="dc-item ${own ? 'own' : ''} ${d.slots.includes(it.id) ? 'on' : ''}" data-act="decor-item" data-arg="${it.id}"><span>${propImg(`decor-${it.id}`, it.icon)}</span><small>${it.name}</small><em>${own ? (d.slots.includes(it.id) ? '놓음' : '보유') : `${cur(it.cur)}${fmt(it.cost)}`}</em></button>`;
      }).join('')}</div>
      <h3>🎨 테마</h3>
      <div class="dc-row">${THEMES.map((x) => `<button class="dc-theme ${x.id === d.theme ? 'on' : ''}" style="--wall:${x.wall};--trim:${x.trim}" data-act="decor-theme" data-arg="${x.id}"><i></i><small>${x.name}</small><em>${d.themes.includes(x.id) ? (x.id === d.theme ? '사용 중' : '보유') : `${COIN()}${fmt(x.cost)}`}</em></button>`).join('')}</div>
      <h3>✨ 걸이 장식</h3>
      <div class="dc-row">${GARLANDS.map((x) => `<button class="dc-theme ${x.id === d.garland ? 'on' : ''}" data-act="decor-garland" data-arg="${x.id}"><span>${x.icon}</span><small>${x.name}</small><em>${d.garlands.includes(x.id) ? (x.id === d.garland ? '사용 중' : '보유') : `${cur(x.cur)}${fmt(x.cost)}`}</em></button>`).join('')}</div>
      <h3>🪧 문패</h3>
      <div class="row center gap"><input class="hp-name decor-plate" maxlength="14" placeholder="${esc(CAT_BY_ID[HERO_ID].name)}네 냥냥 왕궁" value="${esc(d.plate)}"><button class="btn small gold" data-act="decor-plate">달기</button></div>
      <p class="muted">꾸민 모습은 전투 중 바리케이드에 그대로 보여요.</p>`);
  }

  /** 우리집 방어선: 바리케이드 단계 + 장난감 포탑 */
  private openBase(): void {
    const s = this.save;
    const b = baseOf(s);
    const cur = WALL[b.wall];
    const nx = wallNext(s);
    const pips = WALL.map((_, i) => `<i class="${i <= b.wall ? 'on' : ''}"></i>`).join('');
    const turrets = TURRETS.map((td) => {
      const lv = b[td.id];
      const locked = b.wall < td.needWall;
      const c = turretCost(s, td.id);
      const ok = !locked && c && s.coins >= c.coins && s.yarn >= c.yarn;
      return `<div class="bt-card ${locked ? 'locked' : ''}">
        <span class="bt-ic">${propImg(`turret-${td.id}`, td.icon)}</span>
        <div class="bt-info"><b>${td.name} ${lv ? `<em>Lv.${lv}</em>` : ''}</b><small>${td.desc}</small>
          ${lv ? `<small class="bt-num">피해: 대장 공격력의 ${Math.round(td.dmgK * turretMul(lv) * 100)}% · ${td.every}초마다</small>` : ''}</div>
        ${locked ? `<small class="bt-lock">🔒 방어선 ${td.needWall}단계</small>`
          : c ? `<button class="btn small ${ok ? 'gold' : 'off'}" data-act="base-turret" data-arg="${td.id}">${lv ? '강화' : '설치'}<small>${COIN()}${fmt(c.coins)} 🧶${c.yarn}</small></button>`
          : '<small class="bt-lock">MAX</small>'}
      </div>`;
    }).join('');
    this.openModal(`
      <button class="x" data-act="close">✕</button>
      <h2>🏰 우리집 방어선</h2>
      <div class="row center"><button class="btn gold decor-cta" data-act="decor"><span>${iconHtml('ui-decor', '🎀')} 우리집 꾸미기</span>${decorScore(s.decor) ? ` <small>점수 ${decorScore(s.decor)}</small>` : ' <small>NEW</small>'}</button></div>
      <div class="base-hero">
        <b>${cur.name}</b>
        <div class="base-pips">${pips}</div>
        <small>${cur.desc}</small>
        <small>바리케이드 체력 <b>+${Math.round(cur.hp * 100)}%</b></small>
      </div>
      ${nx ? `<div class="row center"><button class="btn ${s.coins >= nx.coins && s.yarn >= nx.yarn ? 'gold' : 'off'}" data-act="base-wall">⬆ ${nx.name}<small>체력 +${Math.round(nx.hp * 100)}% · ${COIN()}${fmt(nx.coins)} 🧶${nx.yarn}</small></button></div>` : '<p class="muted center">최고 단계! 냥냥 왕궁이 완성됐어요 👑</p>'}
      <h3>🧸 장난감 포탑</h3>
      ${turrets}
      <p class="muted">포탑은 전투 중 바리케이드 위에서 알아서 쏴요. 방어선을 올리면 새 포탑 자리가 열려요.</p>`);
  }

  /** 고양이 출전 기록: 이 고양이 기록 + 전체 고양이 순위 */
  private openCatStats(id: string): void {
    const s = this.save;
    const def = CAT_BY_ID[id];
    const big = (n: number): string => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : fmt(Math.round(n)));
    const r = s.cats[id]?.rec ?? { n: 0, w: 0, dmg: 0, best: 0, mvp: 0 };
    const b = bondLevel(s.cats[id]?.bond);
    const rate = r.n ? Math.round((r.w / r.n) * 100) : 0;
    const card = (ic: string, label: string, v: string): string => `<div class="st-card"><span>${ic}</span><b>${v}</b><small>${label}</small></div>`;
    const owned = CATS.filter((c) => s.cats[c.id]);
    const rows = owned.map((c) => ({ c, r: s.cats[c.id].rec ?? { n: 0, w: 0, dmg: 0, best: 0, mvp: 0 } })).sort((a, b2) => b2.r.n - a.r.n || b2.r.dmg - a.r.dmg);
    const maxN = Math.max(1, ...rows.map((x) => x.r.n));
    const tot = rows.reduce((a, x) => ({ n: a.n + x.r.n, dmg: a.dmg + x.r.dmg }), { n: 0, dmg: 0 });
    const fav = rows[0]?.r.n ? rows[0].c : null;
    const mvpKing = [...rows].sort((a, b2) => b2.r.mvp - a.r.mvp)[0];
    this.openModal(`
      <button class="x" data-act="close">✕</button>
      <h2>📊 ${esc(def.name)}의 기록</h2>
      <div class="st-grid">
        ${card('⚔️', '출전', `${r.n}회`)}
        ${card('🏆', '승률', r.n ? `${rate}%` : '-')}
        ${card('👑', 'MVP', `${r.mvp}회`)}
        ${card('💥', '총 피해', big(r.dmg))}
        ${card('🔥', '한 판 최고', big(r.best))}
        ${card('💞', '친밀도', `Lv.${b.level}`)}
      </div>
      ${r.n ? '' : '<p class="muted">아직 출전 기록이 없어요. 전투 중 NEW 카드로 합류시키면 기록이 쌓여요.</p>'}
      <h3>🐾 우리 팀 출전 기록</h3>
      <p class="muted st-sum">총 ${tot.n}회 출전 · 총 피해 ${big(tot.dmg)}${fav ? ` · 단골 출전 <b>${esc(fav.name)}</b>` : ''}${mvpKing?.r.mvp ? ` · MVP왕 <b>${esc(mvpKing.c.name)}</b>` : ''}</p>
      <div class="st-table">
        <div class="st-row st-head"><span>고양이</span><span>출전</span><span>승률</span><span>MVP</span><span>최고</span></div>
        ${rows.map(({ c, r: x }) => `<button class="st-row ${c.id === id ? 'me' : ''}" data-act="goto-cat" data-arg="${c.id}">
          <span class="sr-name" style="--w:${Math.round((x.n / maxN) * 100)}%">${esc(c.name)}</span>
          <span>${x.n}</span><span>${x.n ? Math.round((x.w / x.n) * 100) + '%' : '-'}</span><span>${x.mvp}</span><span>${x.best ? big(x.best) : '-'}</span>
        </button>`).join('')}
      </div>
      <p class="muted">기록은 이 업데이트 이후 전투부터 쌓여요.</p>`);
  }

  private openSettings(): void {
    this.openModal(`
      <button class="x" data-act="close">✕</button>
      <h2>⚙️ 설정</h2>
      <div class="row center gap">
        <button class="btn ${sound.sfxOn ? 'blue' : 'off'}" data-act="toggle-sfx">${sound.sfxOn ? '🔊 효과음 켜짐' : '🔇 효과음 꺼짐'}</button>
        <button class="btn ${sound.musicOn ? 'blue' : 'off'}" data-act="toggle-music">${sound.musicOn ? '🎵 배경음악 켜짐' : '🎵 배경음악 꺼짐'}</button>
      </div>
      <div class="row center gap"><button class="btn" data-act="lang">🌐 ${isKo() ? 'English' : '한국어'}</button></div>
      <div class="row center gap"><button class="btn ${powerSave() ? 'gold' : 'off'}" data-act="toggle-power">${powerSave() ? '🔋 절전 모드 켜짐' : '🔋 절전 모드 꺼짐'}</button></div>
      <p class="muted" style="margin-top:8px">폰이 뜨겁거나 배터리가 빨리 닳으면 켜 주세요. 화면 움직임이 조금 덜 부드러워져요.</p>
      ${onPortal ? '' : '<div class="row center gap"><button class="btn gold" data-act="invite">💌 친구 초대</button></div>'}
      <div class="row center gap"><button class="btn" data-act="story">📖 스토리 다시 보기</button><button class="btn" data-act="hero">👑 대장 바꾸기·이름</button></div>
      ${cloudEnabled() ? `<div class="cloud-box">
        <b>☁️ 클라우드 저장 ${cloud.status === 'on' ? '<em class="ok">켜짐</em>' : cloud.status === 'connecting' ? '<em>연결 중…</em>' : '<em class="bad">연결 안 됨</em>'}</b>
        ${cloud.status === 'error' && cloud.error ? `<small class="muted">(${esc(cloud.error.slice(0, 80))})</small>` : ''}
        <small>${cloud.email ? `📧 ${esc(cloud.email)} 계정에 저장 중 · 다른 기기에서도 이어 할 수 있어요` : '게스트로 자동 저장 중이에요. 브라우저 기록을 지우면 사라질 수 있으니 이메일로 지켜 두세요.'}</small>
        <div class="row center gap">
          ${cloud.email ? '' : '<button class="btn small gold" data-act="cloud-link">📧 이메일로 저장 지키기</button>'}
          <button class="btn small" data-act="cloud-login">📥 다른 기기 저장 불러오기</button>
          ${cloud.email ? '' : '<button class="btn small off" data-act="cloud-reset">🔄 다시 연결</button>'}
        </div>
      </div>` : ''}
      <div class="row center gap"><button class="btn small" data-act="save-export">💾 저장 코드 복사</button><button class="btn small" data-act="save-import">📥 저장 코드 불러오기</button></div>
      ${errorLog().length ? `<div class="row center gap"><button class="btn small" data-act="copy-errors">🐞 오류 기록 복사 (${errorLog().length})</button></div>` : ''}
      <p class="muted">진행 상황은 이 브라우저에 자동 저장돼요.</p>
      <p class="muted">${isKo() ? '<a href="about.html" target="_blank">게임 소개</a> · ' : ''}<a href="privacy.html${isKo() ? '' : '#en'}" target="_blank">개인정보처리방침</a></p>
      <p class="muted">낮잠 보상: 시간당 ${COIN()}${napRate(this.save)} (최대 ${NAP_MAX_HOURS}시간 쌓임)</p>
      <button class="btn ${this.resetArmed ? 'danger' : 'off'}" data-act="reset">${this.resetArmed ? '정말 초기화할까요? 한 번 더 누르면 삭제돼요' : '진행 상황 초기화'}</button>`);
  }

  private openItem(uid: number): void {
    const s = this.save;
    const it = s.items.find((i) => i.uid === uid);
    if (!it) { this.closeModal(); return; }
    const info = SLOT_INFO[it.slot];
    const max = ITEM_MAX_LV[it.rarity];
    const cur = itemStat(it);
    const next = it.level < max ? itemStat({ ...it, level: it.level + 1 }) : cur;
    const cost = itemUpCost(it);
    const eq = isEquipped(s, it);
    const same = s.items.filter((i) => i.slot === it.slot).sort((a, b) => RARITY_LIST.indexOf(a.rarity) - RARITY_LIST.indexOf(b.rarity) || b.level - a.level);
    this.openModal(`
      <button class="x" data-act="close">✕</button>
      <div class="bench">
        <div class="bench-item r-${it.rarity}"><span class="ico">${eqIcon(it.slot, it.rarity)}</span><span class="irar">${it.rarity}</span></div>
        <b class="iname">${esc(itemName(it))}</b>
        <small>${info.name} ${rarityBadge(it.rarity)}${eq ? ' · 장착 중' : ''}</small>
      </div>
      <div class="upgrade">
        <div class="uprow"><span>Lv.${it.level}</span><span class="arrow">➜</span><span class="g">${it.level < max ? `Lv.${it.level + 1}` : 'MAX'}</span></div>
        <div class="uplabel">기본 능력치</div>
        <div class="uprow"><span>${info.statName} ${fmtStat(cur)}</span><span class="arrow">➜</span><span class="g">${fmtStat(next)}</span></div>
      </div>
      <div class="costs">
        <span class="${s.yarn >= cost.yarn ? '' : 'lack'}">${YARN()} ${s.yarn}/${cost.yarn}</span>
        <span class="${s.coins >= cost.coins ? '' : 'lack'}">${COIN()} ${fmt(s.coins)}/${fmt(cost.coins)}</span>
      </div>
      <div class="row center gap">
        <button class="btn blue" data-act="item-up" data-arg="${it.uid}">Lv.UP</button>
        <button class="btn gold" data-act="item-up5" data-arg="${it.uid}">5회 Lv.UP</button>
      </div>
      <div class="row center gap">
        <button class="btn ${eq ? 'off' : ''}" data-act="item-equip" data-arg="${it.uid}">${eq ? '장착 해제' : '장착하기'}</button>
        <button class="btn small danger" data-act="item-break" data-arg="${it.uid}"><span>분해 (${YARN()}+${dismantleValue(it)})</span></button>
      </div>
      <div class="same-row">${same.map((x) => this.itemCard(x, x.uid === it.uid ? 'data-sel="1"' : '')).join('')}</div>`, 'workbench');
  }

  /** 다시 온 날: 어제 약속한 선물(범이)을 주고, 버튼 하나로 바로 출동 */
  openTmrGift(): void {
    const s = this.save;
    const res = claimTmrGift(s);
    if (!res) return;
    track('tmr_gift', { cat: res.def?.id ?? 'tuna' });
    this.commit();
    this.render();
    sound.play('gacha');
    if (res.def) setTimeout(() => sound.play('meow'), 350);
    const d = res.def;
    this.openModal(`
      <h2>🎉 다시 와 줬군요!</h2>
      ${d ? `<div class="tmr-card" style="--rc:${RARITY_COLOR[d.rarity]}">${rarityBadge(d.rarity)}<canvas class="portrait" data-look="${d.id}"></canvas><b>${esc(d.name)}</b></div>
      <p>${d.id === 'toyger' ? '약속대로 범이가 우리 식구가 됐어요!' : '약속대로 반달이 우리 식구가 됐어요!'}</p>
      <p class="muted">다음 판부터 카드로 합류해요</p>` : `<p>${TUNA()} 참치 ${TMR_GIFT_TUNA}을 받았어요!</p>
      <p class="muted">상점에서 새 고양이를 만나 보세요</p>`}
      <div class="row center"><button class="btn gold" data-act="gift-go" data-arg="${s.selectedStage}">✨ 강화하고 함께 출동!</button></div>`, 'tmr-sheet');
  }

  /** 2단계 클리어 선물: 고양이 10마리 상자를 열고, 버튼 하나로 강화해서 다음 판으로 */
  openStarterBox(): void {
    const s = this.save;
    const res = claimStarterBox(s);
    if (!res) return;
    // 상점이 열렸다는 안내는 이 창이 대신한다
    markSeen(s, newlyUnlocked(s));
    s.guide = 0;
    track('gacha', { type: 'starter', n: 10 });
    bump(s, 'gacha');
    this.commit();
    this.openPullResult(res, [], true);
  }

  private openPullResult(res: PullResult[], items: Item[], gift = false): void {
    sound.play('gacha');
    if (res.some((r) => r.isNew)) setTimeout(() => sound.play('meow'), 350);
    const cards = res.map((r, i) => `
      <button class="pull-card" data-act="goto-cat" data-arg="${r.def.id}" style="--rc:${RARITY_COLOR[r.def.rarity]};animation-delay:${i * 0.08}s">
        ${rarityBadge(r.def.rarity)}
        <canvas class="portrait" data-look="${r.def.id}"></canvas>
        <b>${r.def.name}</b>
        <small>${r.isNew ? '<em>NEW!</em>' : `조각 +${r.shards}`}</small>
      </button>`).join('');
    this.openModal(`
      <button class="x" data-act="close">✕</button>
      ${iconHtml('box-open', '', 'box-open-img')}
      <h2>${gift ? '🎁 새 친구들이 도와주러 왔어요!' : '상자에서 나온 고양이들!'}</h2>
      ${gift ? '<p class="muted center">2단계 클리어 선물이에요. 다음 판부터 카드로 합류해요</p>' : ''}
      <div class="pull-grid ${res.length === 1 ? 'single' : ''}">${cards}</div>
      ${items.length ? `<h3>함께 받은 장비</h3><div class="inv-grid">${items.map((it) => this.itemCard(it)).join('')}</div>` : ''}
      <div class="row center">${gift ? `<button class="btn gold" data-act="gift-go" data-arg="${this.save.selectedStage}">✨ 강화하고 함께 출동!</button>` : '<button class="btn" data-act="close">확인</button>'}</div>`);
  }

  private openItemsResult(items: Item[], title: string): void {
    sound.play('gacha');
    this.openModal(`
      <button class="x" data-act="close">✕</button>
      <h2>${title}</h2>
      <div class="inv-grid pop">${items.map((it, i) => this.itemCard(it, `style="animation-delay:${i * 0.06}s"`)).join('')}</div>
      <p class="muted center">장비를 누르면 강화·장착할 수 있어요</p>
      <div class="row center"><button class="btn" data-act="close">확인</button></div>`);
  }
}

function ellipse(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, fill: string): void {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
}

const silCache = new Map<HTMLImageElement, HTMLCanvasElement>();
/** 그림을 한 가지 어두운 색으로 칠한 그림자 (한 번만 만든다) */
function silhouette(img: HTMLImageElement): HTMLCanvasElement {
  let c = silCache.get(img);
  if (!c) {
    c = document.createElement('canvas');
    c.width = img.naturalWidth;
    c.height = img.naturalHeight;
    const cc = c.getContext('2d')!;
    cc.drawImage(img, 0, 0);
    cc.globalCompositeOperation = 'source-in';
    cc.fillStyle = '#4a3550';
    cc.fillRect(0, 0, c.width, c.height);
    silCache.set(img, c);
  }
  return c;
}

/** main.ts가 모아 둔 최근 오류 기록 */
function errorLog(): string[] {
  try { return JSON.parse(localStorage.getItem('catwar.errors') ?? '[]'); } catch { return []; }
}
