/* 맑은 밤 알림: 매일 한 번(vercel.json crons, 한국 17시) 구독자 위치별로 오늘 밤을 판정해 푸시.
   필요한 환경변수: CRON_SECRET, SUPABASE_SECRET_KEY, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY */
import type { VercelRequest, VercelResponse } from '@vercel/node';
import * as webpush from 'web-push';
import { night } from '../src/lib/engine.js';
import { nightScore } from '../src/lib/week.js';
import { cloudLookup, type WeatherData } from '../src/lib/weather.js';
import { clearNightMessage, localDate } from '../src/lib/pushMsg.js';

const SB = process.env.SUPABASE_URL ?? 'https://bdassrzyqdbiylhmpevu.supabase.co';
interface Sub { endpoint: string; p256dh: string; auth: string; lat: number; lon: number; site: string | null; tz_min: number; last_sent: string | null }

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const { CRON_SECRET, SUPABASE_SECRET_KEY: key, VAPID_PUBLIC_KEY: pub, VAPID_PRIVATE_KEY: priv } = process.env;
  if (!CRON_SECRET || req.headers.authorization !== `Bearer ${CRON_SECRET}`) return res.status(401).end();
  if (!key || !pub || !priv) return res.status(500).json({ error: 'env missing' });
  webpush.setVapidDetails('mailto:windtail16@naver.com', pub, priv);
  const h = { apikey: key, authorization: `Bearer ${key}`, 'content-type': 'application/json' };
  const r = await fetch(`${SB}/rest/v1/push_subs?select=*`, { headers: h });
  if (!r.ok) return res.status(502).json({ error: 'db ' + r.status });
  const subs = (await r.json()) as Sub[];
  const origin = `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL ?? req.headers.host}`;
  // 같은 곳(소수 둘째 자리)은 날씨를 한 번만 받음
  const groups = new Map<string, Sub[]>();
  for (const s of subs) {
    if (s.last_sent === localDate(s.tz_min)) continue;
    const k = `${s.lat.toFixed(2)},${s.lon.toFixed(2)},${s.tz_min}`;
    groups.set(k, [...(groups.get(k) ?? []), s]);
  }
  const sent: Record<string, string[]> = {}; const gone: string[] = []; let skipped = 0;
  for (const list of groups.values()) {
    const { lat, lon, tz_min } = list[0];
    const date = localDate(tz_min);
    let msg: ReturnType<typeof clearNightMessage> = null;
    try {
      const w = await fetch(`${origin}/api/weather?lat=${lat}&lon=${lon}&start=${date}&end=${date}`).then(x => x.json()) as WeatherData;
      if (w.status !== 'ok') { skipped += list.length; continue; }
      const n = night({ lat, lon, dateStr: date, tzMin: tz_min });
      msg = clearNightMessage(nightScore(date, n, cloudLookup(w)), list[0].site);
    } catch { skipped += list.length; continue; }
    if (!msg) { skipped += list.length; continue; }
    for (const s of list) {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify({ ...msg, site: s.site }), { TTL: 6 * 3600 });
        (sent[date] ??= []).push(s.endpoint);
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) gone.push(s.endpoint);
      }
    }
  }
  for (const [date, eps] of Object.entries(sent)) {
    await fetch(`${SB}/rest/v1/push_subs?endpoint=in.(${eps.map(e => `"${e}"`).join(',')})`, { method: 'PATCH', headers: h, body: JSON.stringify({ last_sent: date }) });
  }
  if (gone.length) await fetch(`${SB}/rest/v1/push_subs?endpoint=in.(${gone.map(e => `"${e}"`).join(',')})`, { method: 'DELETE', headers: h });
  res.json({ subs: subs.length, sent: Object.values(sent).flat().length, gone: gone.length, skipped });
}
