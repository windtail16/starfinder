/* 계정 로그인 + 자동 동기화. Supabase 설정(환경변수)이 없으면 통째로 꺼짐.
   supabase-js는 처음 필요할 때만 불러와 첫 화면 용량에 영향 없게 함. */
import { create } from 'zustand';
import type { SupabaseClient, User } from '@supabase/supabase-js';
import { db, setOnLocalChange } from './log';
import { syncOnce, resetSyncState, lastSyncAt, pendingCount, type Remote, type RemoteRow, type PushRow, type Table } from './sync';

const URL_ = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const KEY = (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? import.meta.env.VITE_SUPABASE_ANON_KEY) as string | undefined;
export const cloudEnabled = !!(URL_ && KEY);
/** 로그인·동기화는 준비가 끝날 때까지 숨김. 켜려면 배포 환경 변수 VITE_CLOUD=on */
export const CLOUD_ON = import.meta.env.VITE_CLOUD === 'on';

/** 대시보드에서 켠 로그인 방법만 보여줌. 예: VITE_AUTH_PROVIDERS=kakao,google,email */
export const providers = ((import.meta.env.VITE_AUTH_PROVIDERS as string | undefined) ?? 'kakao,email').split(',').map(s => s.trim()).filter(Boolean);

export type SyncStatus = 'off' | 'signedOut' | 'idle' | 'syncing' | 'error' | 'offline';
interface CloudState {
  status: SyncStatus;
  user: { id: string; name: string; email?: string; avatar?: string; provider?: string } | null;
  lastAt: number | null;
  pending: number;
  error: string | null;
}
export const useCloud = create<CloudState>(() => ({ status: cloudEnabled ? 'signedOut' : 'off', user: null, lastAt: null, pending: 0, error: null }));

let clientP: Promise<SupabaseClient> | null = null;
function client() {
  if (!cloudEnabled) throw new Error('동기화가 설정되지 않았어요');
  clientP ??= import('@supabase/supabase-js').then(({ createClient }) =>
    createClient(URL_!, KEY!, { auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } }));
  return clientP;
}

const supaRemote = (sb: SupabaseClient): Remote => ({
  async pull(t: Table, since: string | null) {
    const out: RemoteRow[] = [];
    for (let from = 0; ; from += 1000) {
      let q = sb.from(t).select(t === 'observations' ? 'id,data,updated_at,deleted,synced_at,session_id' : 'id,data,updated_at,deleted,synced_at')
        .order('synced_at', { ascending: true }).range(from, from + 999);
      if (since) q = q.gt('synced_at', since);
      const { data, error } = await q;
      if (error) throw error;
      out.push(...(data as unknown as RemoteRow[]));
      if (!data || data.length < 1000) return out;
    }
  },
  async push(t: Table, rows: PushRow[]) {
    for (let i = 0; i < rows.length; i += 500) {
      const { error } = await sb.from(t).upsert(rows.slice(i, i + 500), { onConflict: 'id' });
      if (error) throw error;
    }
  },
});

const toUser = (u: User): CloudState['user'] => {
  const m = u.user_metadata ?? {};
  return {
    id: u.id,
    name: m.name || m.full_name || m.nickname || m.preferred_username || u.email?.split('@')[0] || '관측자',
    email: u.email ?? undefined,
    avatar: m.avatar_url || m.picture || undefined,
    provider: u.app_metadata?.provider,
  };
};

let running: Promise<void> | null = null;
let again = false;
/** 지금 동기화 (이미 도는 중이면 끝난 뒤 한 번 더) */
export async function syncNow() {
  const { user } = useCloud.getState();
  if (!user) return;
  if (running) { again = true; return running; }
  running = (async () => {
    do {
      again = false;
      if (typeof navigator !== 'undefined' && !navigator.onLine) { useCloud.setState({ status: 'offline', pending: await pendingCount() }); return; }
      useCloud.setState({ status: 'syncing', error: null });
      try {
        await syncOnce(supaRemote(await client()), user.id);
        useCloud.setState({ status: 'idle', lastAt: (await lastSyncAt()) ?? Date.now(), pending: await pendingCount() });
      } catch (e) {
        const msg = (e as { message?: string }).message || String(e);
        useCloud.setState({ status: 'error', error: msg, pending: await pendingCount() });
        return;
      }
    } while (again);
  })().finally(() => { running = null; });
  return running;
}

let timer: ReturnType<typeof setTimeout> | undefined;
const soon = (ms = 2000) => { clearTimeout(timer); timer = setTimeout(() => void syncNow(), ms); };

let started = false;
/** 앱 시작 시 한 번. 저장된 로그인이 있거나 로그인 직후(?code=)일 때만 라이브러리를 불러옴 */
export async function initCloud() {
  if (!CLOUD_ON) return;
  if (!cloudEnabled || started) return;
  started = true;
  const hasSession = Object.keys(localStorage).some(k => k.startsWith('sb-') && k.endsWith('-auth-token'));
  const returning = /[?&]code=/.test(location.search) || /[?&]error_description=/.test(location.search);
  if (!hasSession && !returning) return;
  await attach();
}

let attached = false;
async function attach() {
  if (attached) return client();
  attached = true;
  const sb = await client();
  sb.auth.onAuthStateChange((_ev, session) => {
    const u = session?.user;
    const prev = useCloud.getState().user;
    if (u) {
      useCloud.setState({ user: toUser(u), status: useCloud.getState().status === 'signedOut' ? 'idle' : useCloud.getState().status });
      if (prev?.id !== u.id) soon(50);
    } else {
      useCloud.setState({ user: null, status: 'signedOut' });
    }
  });
  const { data } = await sb.auth.getSession();
  if (data.session) useCloud.setState({ user: toUser(data.session.user), status: 'idle', lastAt: (await lastSyncAt()) ?? null });
  // 로그인 후 돌아온 주소(?code=…) 정리
  if (/[?&](code|error|error_description)=/.test(location.search)) {
    const err = new URLSearchParams(location.search).get('error_description');
    if (err) useCloud.setState({ status: 'error', error: err });
    history.replaceState(null, '', location.pathname + location.hash);
  }
  setOnLocalChange(() => { if (useCloud.getState().user) soon(); else void pendingCount().then(pending => useCloud.setState({ pending })); });
  window.addEventListener('online', () => soon(200));
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') soon(500); });
  setInterval(() => { if (document.visibilityState === 'visible') void syncNow(); }, 5 * 60_000);
  if (data.session) soon(100);
  return sb;
}

const redirectTo = () => location.origin + location.pathname + location.hash;

export async function signInKakao() {
  const sb = await attach();
  const { error } = await sb.auth.signInWithOAuth({ provider: 'kakao', options: { redirectTo: redirectTo() } });
  if (error) throw error;
}
export async function signInGoogle() {
  const sb = await attach();
  const { error } = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: redirectTo() } });
  if (error) throw error;
}
export async function signInEmail(email: string) {
  const sb = await attach();
  const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: redirectTo() } });
  if (error) throw error;
}
/** 로그아웃. clearLocal이면 이 기기에 저장된 기록도 지움 (공용 기기용) */
export async function signOut(clearLocal = false) {
  const sb = await attach();
  await syncNow().catch(() => {});
  await sb.auth.signOut();
  await resetSyncState();
  if (clearLocal) await Promise.all([db.sessions.clear(), db.observations.clear(), db.outbox.clear()]);
  useCloud.setState({ user: null, status: 'signedOut', lastAt: null });
}
