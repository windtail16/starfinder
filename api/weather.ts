/* 관측지 날씨 프록시: Open-Meteo 다중 모델(유럽 ECMWF·독일 ICON·미국 GFS·일본 JMA) 시간별 운량을 받아 줄이고 캐시
   (Open-Meteo의 기상청 KMA 모델은 2026-03-31 제공 종료)
   GET /api/weather?lat=37.76&lon=126.78&start=2026-12-07&end=2026-12-08 */
import type { VercelRequest, VercelResponse } from '@vercel/node';

const MODELS = ['ecmwf_ifs025', 'icon_seamless', 'gfs_seamless', 'jma_seamless'] as const;
const VARS = ['cloud_cover', 'cloud_cover_low', 'cloud_cover_mid', 'cloud_cover_high'] as const;
const EXTRA = ['temperature_2m', 'dew_point_2m', 'wind_speed_10m'] as const;
const DAY = 86400000;

const isDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
const utcDay = (s: string) => Date.parse(s + 'T00:00:00Z');

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const lat = Number(req.query.lat), lon = Number(req.query.lon);
  const { start, end } = req.query;
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180 || !isDate(start) || !isDate(end)) {
    return res.status(400).json({ error: 'lat, lon, start, end(YYYY-MM-DD)가 필요해요' });
  }
  const la = lat.toFixed(2), lo = lon.toFixed(2);
  const today = utcDay(new Date().toISOString().slice(0, 10));
  const s = utcDay(start), e = utcDay(end);

  // 15일 넘게 남은 날짜는 예보가 없음
  if (s > today + 15 * DAY) {
    res.setHeader('Cache-Control', 'public, s-maxage=3600');
    return res.json({ status: 'out_of_range' });
  }
  const archive = e < today - 90 * DAY; // 90일보다 오래된 과거 → 재분석 자료(ERA5)
  const hourly = [...VARS, ...EXTRA].join(',');
  const url = archive
    ? `https://archive-api.open-meteo.com/v1/archive?latitude=${la}&longitude=${lo}&start_date=${start}&end_date=${end}&hourly=${hourly}&timeformat=unixtime&wind_speed_unit=ms`
    : `https://api.open-meteo.com/v1/forecast?latitude=${la}&longitude=${lo}&start_date=${start}&end_date=${end}&hourly=${hourly}&models=${MODELS.join(',')}&timeformat=unixtime&wind_speed_unit=ms`;
  try {
    const r = await fetch(url, { headers: { 'user-agent': 'starfinder (personal stargazing planner)' } });
    if (!r.ok) {
      const text = await r.text();
      return res.status(502).json({ error: `날씨 서버 응답 ${r.status}`, detail: text.slice(0, 300) });
    }
    const j = await r.json();
    const h = j.hourly ?? {};
    const pick = (k: string, m?: string) => (m ? h[`${k}_${m}`] : h[k]) as (number | null)[] | undefined;
    const models: Record<string, Record<string, (number | null)[]>> = {};
    if (archive) {
      models.era5 = Object.fromEntries(VARS.map(v => [v, pick(v) ?? []]));
    } else {
      for (const m of MODELS) {
        const cc = pick('cloud_cover', m);
        if (cc && cc.some(v => v != null)) models[m] = Object.fromEntries(VARS.map(v => [v, pick(v, m) ?? []]));
      }
    }
    // 기온·이슬점·바람은 ECMWF 우선, 없으면 다른 모델
    const extra: Record<string, (number | null)[]> = {};
    for (const k of EXTRA) {
      extra[k] = archive ? pick(k) ?? [] : (MODELS.map(m => pick(k, m)).find(a => a && a.some(v => v != null)) ?? []);
    }
    res.setHeader('Cache-Control', archive ? 'public, s-maxage=86400' : 'public, s-maxage=1800, stale-while-revalidate=3600');
    return res.json({ status: 'ok', source: archive ? 'archive' : 'forecast', time: h.time ?? [], models, ...extra });
  } catch (err) {
    return res.status(502).json({ error: '날씨 서버에 연결하지 못했어요', detail: String(err).slice(0, 200) });
  }
}
