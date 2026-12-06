// 클라우드 저장 (Supabase)
// - 처음 접속하면 게스트(익명) 계정을 자동으로 만들고 진행을 서버에 자동 저장
// - 이메일로 '저장 지키기'를 하면 다른 기기·브라우저에서 숫자 코드로 이어 하기
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { CLOUD } from './cloudConfig';
import { onPortal } from './portal';
import type { SaveData } from './meta/save';

export type CloudStatus = 'off' | 'connecting' | 'on' | 'error';
export const cloud = {
  status: 'off' as CloudStatus,
  email: '' as string,
  lastSync: 0,
  error: '',
};

let sb: SupabaseClient | null = null;
let uid: string | null = null;
let pushTimer = 0;
let pending: SaveData | null = null;

export function cloudEnabled(): boolean {
  // 게임 포털 안에서는 외부 로그인·자체 서버 저장을 쓰지 않는다 (진행은 포털 계정에 저장)
  return !onPortal && !!(CLOUD.url && CLOUD.anonKey);
}

/** 로그인 정보를 완전히 지우고 연결을 새로 만든다 (낡은 계정 복구용) */
async function resetClient(): Promise<void> {
  try { await sb?.auth.signOut({ scope: 'local' }); } catch { /* noop */ }
  try {
    for (const k of Object.keys(localStorage)) if (k.startsWith('catwar.auth') || /^sb-.*-auth-token/.test(k)) localStorage.removeItem(k);
  } catch { /* noop */ }
  sb = null;
  uid = null;
  cloud.email = '';
}

function client(): SupabaseClient {
  if (!sb) sb = createClient(CLOUD.url, CLOUD.anonKey, { auth: { persistSession: true, autoRefreshToken: true, storageKey: 'catwar.auth' } });
  return sb;
}

async function ensureUser(): Promise<string> {
  if (!cloudEnabled()) throw new Error('cloud off');
  const c = client();
  const { data } = await c.auth.getSession();
  let user = data.session?.user ?? null;
  if (user) {
    // 메일 속 링크로 이메일 연결을 끝낸 경우 등: 서버에서 최신 정보를 다시 받아 온다
    const fresh = await c.auth.getUser();
    if (fresh.data.user) user = fresh.data.user;
    else if (fresh.error && !/fetch|network|load failed/i.test(fresh.error.message)) {
      // 브라우저에 남은 로그인 정보의 계정이 서버에서 사라졌다 (프로젝트 일시정지·정리 등)
      // → 낡은 로그인 정보를 지우고 새 게스트 계정으로 다시 시작 (진행은 이 기기 저장에서 다시 올린다)
      await resetClient();
      user = null;
    }
  }
  if (!user) {
    const r = await client().auth.signInAnonymously();
    if (r.error) throw r.error;
    user = r.data.user;
  }
  if (!user) throw new Error('no user');
  cloud.email = user.email ?? '';
  return user.id;
}

/** '그런 사용자가 없다'는 오류인지 (낡은 로그인 정보) */
function isGoneUser(msg: string): boolean {
  return /sub claim|does not exist|user not found|invalid jwt|jwt expired|refresh token/i.test(msg);
}

/** 서버에 있는 내 저장 (없으면 null) */
async function fetchSave(): Promise<SaveData | null> {
  const { data, error } = await client().from('saves').select('data').eq('user_id', uid!).maybeSingle();
  if (error) throw error;
  return (data?.data as SaveData) ?? null;
}

/** 진행 정도 비교용 점수 (저장 시각이 없을 때 대비) */
function progress(s: SaveData): number {
  return Object.keys(s.stages ?? {}).length * 1e6 + (s.exp ?? 0);
}

/**
 * 시작할 때 한 번: 게스트 로그인 후 서버 저장과 비교.
 * 서버 쪽이 더 최근이면 그 저장을 돌려준다 (호출한 쪽에서 적용). 아니면 내 저장을 올린다.
 */
export async function cloudInit(local: SaveData): Promise<SaveData | null> {
  if (!cloudEnabled()) return null;
  lastLocal = local;
  cloud.status = 'connecting';
  try {
    uid = await ensureUser();
    const remote = await fetchSave();
    cloud.status = 'on';
    if (remote && ((remote.savedAt ?? 0) > (local.savedAt ?? 0) || progress(remote) > progress(local) && !local.savedAt)) {
      cloud.lastSync = Date.now();
      return remote;
    }
    await pushNow(local);
    return null;
  } catch (e) {
    cloud.status = 'error';
    cloud.error = friendly(e);
    return null;
  }
}

/** 연결 실패 이유를 알기 쉽게: 미리보기(claude.ai) 링크는 보안 정책상 외부 서버 연결이 막혀 있다 */
function friendly(e: unknown): string {
  const m = (e as Error)?.message ?? String(e);
  if (/fetch|network|load failed/i.test(m)) return '이 링크에서는 외부 서버 연결이 막혀 있어요. 정식 배포 주소에서는 돼요.';
  if (/signups not allowed|otp_disabled/i.test(m)) return '이 이메일에는 아직 지켜 둔 저장이 없어요. 「📧 이메일로 저장 지키기」로 먼저 연결해 주세요.';
  if (/rate limit|security purposes|only request this after/i.test(m)) return '메일을 너무 자주 보냈어요. 1분쯤 뒤 다시 해 주세요.';
  if (/already (been )?registered|email_exists|already exists/i.test(m)) return '이미 저장을 지켜 둔 이메일이에요. 「다른 기기 저장 불러오기」로 그 이메일에 들어가 주세요.';
  return m;
}

export async function pushNow(s: SaveData): Promise<void> {
  if (!uid) return;
  const { error } = await client().from('saves').upsert({ user_id: uid, data: s, updated_at: new Date().toISOString() });
  if (error) { cloud.status = 'error'; cloud.error = error.message; return; }
  cloud.status = 'on';
  cloud.lastSync = Date.now();
}

/** 저장할 때마다 불림: 3초 모아서 한 번에 올린다 */
let lastLocal: SaveData | null = null;
export function cloudPush(s: SaveData): void {
  lastLocal = s;
  if (!cloudEnabled() || !uid) return;
  pending = s;
  window.clearTimeout(pushTimer);
  pushTimer = window.setTimeout(() => { const p = pending; pending = null; if (p) void pushNow(p); }, 3000);
}

/** 창을 닫기 직전 등: 모아 둔 저장을 바로 올림 */
export function cloudFlush(): void {
  void flushEvents();
  if (pending) { const p = pending; pending = null; window.clearTimeout(pushTimer); void pushNow(p); }
}

// ───────────── 이메일로 저장 지키기 / 다른 기기에서 이어 하기 ─────────────

/** 지금 게스트 계정에 이메일을 연결 (메일로 숫자 코드가 감) */
/** 시작할 때 연결이 실패했으면 여기서 다시 게스트 로그인을 시도 */
async function reconnect(): Promise<string | null> {
  try {
    uid = await ensureUser();
    cloud.status = 'on';
    cloud.error = '';
    return null;
  } catch (e) {
    cloud.status = 'error';
    cloud.error = friendly(e);
    return cloud.error;
  }
}

export async function linkEmailStart(email: string): Promise<string | null> {
  const bad = await reconnect();
  if (bad) return bad;
  let { error } = await client().auth.updateUser({ email });
  if (error && (isGoneUser(error.message) || error.status === 401 || error.status === 403 || /session missing/i.test(error.message))) {
    // 낡은 계정이면 로그인 정보를 완전히 지우고 새 게스트로 다시 로그인, 지금 진행을 올린 뒤 한 번 더 시도
    await resetClient();
    const again = await reconnect();
    if (again) return again;
    if (lastLocal) await pushNow(lastLocal);
    ({ error } = await client().auth.updateUser({ email }));
  }
  if (error && isTaken(error)) return EMAIL_TAKEN;
  return error ? friendly(error) : null;
}

/** 이미 다른 계정(예전 저장)에 연결된 이메일일 때 linkEmailStart 가 돌려주는 값 */
export const EMAIL_TAKEN = '__email_taken__';
function isTaken(e: { message?: string; code?: string }): boolean {
  return e.code === 'email_exists' || /already (been )?registered|email_exists|already exists/i.test(e.message ?? '');
}

export async function linkEmailVerify(email: string, code: string): Promise<string | null> {
  const { error } = await client().auth.verifyOtp({ email, token: code, type: 'email_change' });
  if (error) return error.message;
  cloud.email = email;
  return null;
}

/** 다른 기기: 이메일로 숫자 코드 받기 */
export async function loginEmailStart(email: string): Promise<string | null> {
  const { error } = await client().auth.signInWithOtp({ email, options: { shouldCreateUser: false } });
  return error ? friendly(error) : null;
}

/** 코드 확인 → 그 계정의 저장을 돌려줌 (호출한 쪽에서 적용) */
export async function loginEmailVerify(email: string, code: string): Promise<{ save: SaveData | null; error: string | null }> {
  const { data, error } = await client().auth.verifyOtp({ email, token: code, type: 'email' });
  if (error || !data.user) return { save: null, error: error?.message ?? '로그인 실패' };
  uid = data.user.id;
  cloud.email = email;
  try {
    return { save: await fetchSave(), error: null };
  } catch (e) {
    return { save: null, error: (e as Error).message };
  }
}

// ───────────── 플레이 기록 (어디서 그만두는지, 광고를 얼마나 보는지 등) ─────────────
// Supabase 'events' 표에 쌓는다. 표가 없거나 실패해도 게임에는 아무 영향 없음.
type EventRow = { name: string; data: Record<string, unknown>; at: string };
let evQueue: EventRow[] = [];
let evTimer = 0;
let evBroken = false;

export function track(name: string, data: Record<string, unknown> = {}): void {
  if (!cloudEnabled() || evBroken) return;
  evQueue.push({ name, data, at: new Date().toISOString() });
  if (evQueue.length > 200) evQueue = evQueue.slice(-200);
  window.clearTimeout(evTimer);
  evTimer = window.setTimeout(() => void flushEvents(), 8000);
}

export async function flushEvents(): Promise<void> {
  if (!uid || !evQueue.length || evBroken) return;
  const rows = evQueue.splice(0, 50).map((e) => ({ user_id: uid, name: e.name, data: e.data, created_at: e.at }));
  const { error } = await client().from('events').insert(rows);
  if (error) {
    // 표가 아직 없으면(관리자가 SQL을 안 돌렸으면) 조용히 끈다
    if (/relation|does not exist|schema cache/i.test(error.message)) evBroken = true;
    else evQueue.unshift(...rows.map((r) => ({ name: r.name, data: r.data, at: r.created_at })));
    return;
  }
  if (evQueue.length) void flushEvents();
}

/** 설정의 '클라우드 다시 연결': 로그인 정보를 비우고 새 게스트로 다시 연결한 뒤 지금 진행을 올린다 */
export async function cloudReset(local: SaveData): Promise<string | null> {
  await resetClient();
  lastLocal = local;
  const bad = await reconnect();
  if (bad) return bad;
  await pushNow(local);
  return cloud.status === 'on' ? null : cloud.error || '연결 실패';
}

// ───────────── 친구 초대 ─────────────

/** 내 초대 링크 (클라우드에 연결돼 있어야 만들 수 있음) */
export function inviteLink(): string | null {
  if (!uid) return null;
  return `${location.origin}${location.pathname}?from=${uid}`;
}

/** 초대받은 사람: 초대한 친구에게 '내가 왔어요'를 남긴다 (한 번만) */
export async function sendInvite(from: string): Promise<boolean> {
  try {
    await ensureUser();
    if (!uid || uid === from) return false;
    const { error } = await client().from('invites').insert({ inviter: from });
    // 이미 남긴 적 있으면(중복) 성공으로 본다
    return !error || /duplicate|unique/i.test(error.message);
  } catch { return false; }
}

/** 초대한 사람: 아직 보상을 안 받은 초대 수를 가져오고 '받음'으로 표시 */
export async function claimInvites(): Promise<number> {
  try {
    await ensureUser();
    if (!uid) return 0;
    const { data, error } = await client().from('invites').select('id').eq('inviter', uid).eq('claimed', false).limit(20);
    if (error || !data?.length) return 0;
    const ids = data.map((r: { id: number }) => r.id);
    const { data: up, error: e2 } = await client().from('invites').update({ claimed: true }).in('id', ids).eq('claimed', false).select('id');
    if (e2) return 0;
    return up?.length ?? 0;
  } catch { return 0; }
}
