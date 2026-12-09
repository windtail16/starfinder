/* 맑은 밤 알림: 브라우저 웹 푸시 구독/해지. 구독 정보는 Supabase 함수(push_subscribe)로만 저장 */
const SB = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const KEY = (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? import.meta.env.VITE_SUPABASE_ANON_KEY) as string | undefined;

export type PushSupport = 'ok' | 'ios-install' | 'no';
const isIOS = () => /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const standalone = () => matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;

/** 이 기기에서 알림을 받을 수 있는지. iPhone은 홈 화면에 추가해야 됨 */
export function pushSupport(): PushSupport {
  if (typeof window === 'undefined' || !SB || !KEY) return 'no';
  if (isIOS() && !standalone()) return 'ios-install';
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window ? 'ok' : 'no';
}

const b64 = (s: string) => { const p = '='.repeat((4 - (s.length % 4)) % 4); const raw = atob((s + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(raw, c => c.charCodeAt(0)); };
const rpc = (fn: string, body: object) => fetch(`${SB}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: KEY!, authorization: `Bearer ${KEY}`, 'content-type': 'application/json' }, body: JSON.stringify(body) })
  .then(r => { if (!r.ok) throw new Error('저장하지 못했어요 (' + r.status + ')'); });

export async function subscribePush(lat: number, lon: number, site: string, tz: number) {
  if (await Notification.requestPermission() !== 'granted') throw new Error('알림 권한이 꺼져 있어요. 브라우저 설정에서 허용해 주세요.');
  const { key } = await fetch('/api/push-key').then(r => r.json()) as { key: string | null };
  if (!key) throw new Error('알림 서버가 아직 준비되지 않았어요');
  const reg = await navigator.serviceWorker.ready;
  const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(key) }));
  const j = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
  await rpc('push_subscribe', { p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth, p_lat: lat, p_lon: lon, p_site: site, p_tz: tz });
}

export async function unsubscribePush() {
  const reg = await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.getSubscription();
  if (!sub) return;
  await rpc('push_unsubscribe', { p_endpoint: sub.endpoint }).catch(() => {});
  await sub.unsubscribe();
}
