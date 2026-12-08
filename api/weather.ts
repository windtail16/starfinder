/* 관측지 날씨 프록시: Open-Meteo 다중 모델(유럽 ECMWF·독일 ICON·미국 GFS·일본 JMA) 시간별 운량을 받아 줄이고 캐시
   + 국내 관측지는 기상청 단기예보(공공데이터포털, 환경변수 KMA_SERVICE_KEY)를 한 모델로 추가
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
  // 기상청: 국내·최근 예보 구간일 때만, Open-Meteo와 동시에 요청 (실패해도 나머지로 계속)
  const kmaKey = process.env.KMA_SERVICE_KEY;
  const kmaP = !archive && kmaKey && inKorea(lat, lon) && s <= today + 3 * DAY ? fetchKmaCloud(lat, lon, kmaKey) : null;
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
    let kmaNote: string | undefined;
    if (kmaP) {
      const k = await kmaP;
      if ('cloud' in k && k.cloud) {
        const times: number[] = h.time ?? [];
        const cc = times.map(t => k.cloud!.get(t) ?? null);
        // 운량 값만 있음 → 중층 구름으로 취급(실효 운량 70%)
        if (cc.some(v => v != null)) models.kma = { cloud_cover: cc, cloud_cover_low: cc.map(() => 0), cloud_cover_mid: cc, cloud_cover_high: cc.map(() => 0) };
      } else if ('error' in k) kmaNote = k.error;
    }
    // 기온·이슬점·바람은 ECMWF 우선, 없으면 다른 모델
    const extra: Record<string, (number | null)[]> = {};
    for (const k of EXTRA) {
      extra[k] = archive ? pick(k) ?? [] : (MODELS.map(m => pick(k, m)).find(a => a && a.some(v => v != null)) ?? []);
    }
    res.setHeader('Cache-Control', archive ? 'public, s-maxage=86400' : 'public, s-maxage=1800, stale-while-revalidate=3600');
    return res.json({ status: 'ok', source: archive ? 'archive' : 'forecast', time: h.time ?? [], models, ...extra, ...(kmaNote ? { kmaNote } : {}) });
  } catch (err) {
    return res.status(502).json({ error: '날씨 서버에 연결하지 못했어요', detail: String(err).slice(0, 200) });
  }
}

/* 기상청 단기예보(공공데이터포털 VilageFcstInfoService_2.0) → 시간별 운량(%)
   - 한국을 5km 격자(Lambert 정각원추)로 나눈 예보. 하늘상태(SKY)와 강수형태(PTY)만 있어 운량은 근사
     SKY 1 맑음(전운량 0~5할) → 25%, 3 구름많음(6~8할) → 70%, 4 흐림(9~10할) → 95%, 비·눈(PTY>0) → 100%
   - 발표: 02·05·08·11·14·17·20·23시(KST), 발표 약 10분 뒤부터 조회 가능
*/

/** 위경도 → 기상청 격자(nx, ny). 기상청 활용가이드의 변환식 */
export function toGrid(lat: number, lon: number) {
  const RE = 6371.00877, GRID = 5.0, SLAT1 = 30.0, SLAT2 = 60.0, OLON = 126.0, OLAT = 38.0, XO = 43, YO = 136;
  const D = Math.PI / 180, re = RE / GRID;
  const s1 = SLAT1 * D, s2 = SLAT2 * D, olon = OLON * D, olat = OLAT * D;
  let sn = Math.tan(Math.PI * 0.25 + s2 * 0.5) / Math.tan(Math.PI * 0.25 + s1 * 0.5);
  sn = Math.log(Math.cos(s1) / Math.cos(s2)) / Math.log(sn);
  let sf = Math.tan(Math.PI * 0.25 + s1 * 0.5);
  sf = (Math.pow(sf, sn) * Math.cos(s1)) / sn;
  let ro = Math.tan(Math.PI * 0.25 + olat * 0.5);
  ro = (re * sf) / Math.pow(ro, sn);
  let ra = Math.tan(Math.PI * 0.25 + lat * D * 0.5);
  ra = (re * sf) / Math.pow(ra, sn);
  let th = lon * D - olon;
  if (th > Math.PI) th -= 2 * Math.PI;
  if (th < -Math.PI) th += 2 * Math.PI;
  th *= sn;
  return { nx: Math.floor(ra * Math.sin(th) + XO + 0.5), ny: Math.floor(ro - ra * Math.cos(th) + YO + 0.5) };
}

/** 예보 격자 안(대한민국 육지·근해)인지 */
export const inKorea = (lat: number, lon: number) => {
  if (lat < 32.5 || lat > 39.5 || lon < 124 || lon > 132) return false;
  const { nx, ny } = toGrid(lat, lon);
  return nx >= 1 && nx <= 149 && ny >= 1 && ny <= 253;
};

const pad = (n: number) => String(n).padStart(2, '0');
/** 지금 조회할 수 있는 가장 최근 발표 시각 (KST) */
export function latestBase(nowMs = Date.now()) {
  const k = new Date(nowMs + 9 * 3600000 - 15 * 60000); // KST, 발표 후 15분 여유
  let h = k.getUTCHours();
  const slot = [23, 20, 17, 14, 11, 8, 5, 2].find(s => s <= h);
  if (slot == null) { k.setUTCDate(k.getUTCDate() - 1); h = 23; } else h = slot;
  return { base_date: `${k.getUTCFullYear()}${pad(k.getUTCMonth() + 1)}${pad(k.getUTCDate())}`, base_time: `${pad(h)}00` };
}

export interface KmaItem { category: string; fcstDate: string; fcstTime: string; fcstValue: string }
const SKY_PCT: Record<string, number> = { '1': 25, '3': 70, '4': 95 };

/** 예보 항목 → { 유닉스초(정시, UTC): 운량% } */
export function cloudFromItems(items: KmaItem[]) {
  const sky = new Map<number, number>(), pty = new Map<number, number>();
  for (const it of items) {
    if (it.category !== 'SKY' && it.category !== 'PTY') continue;
    const d = it.fcstDate, t = it.fcstTime;
    const ts = Date.UTC(+d.slice(0, 4), +d.slice(4, 6) - 1, +d.slice(6, 8), +t.slice(0, 2) - 9) / 1000; // KST → UTC
    if (it.category === 'SKY' && SKY_PCT[it.fcstValue] != null) sky.set(ts, SKY_PCT[it.fcstValue]);
    if (it.category === 'PTY') pty.set(ts, Number(it.fcstValue) || 0);
  }
  const out = new Map<number, number>();
  for (const [ts, v] of sky) out.set(ts, (pty.get(ts) ?? 0) > 0 ? 100 : v);
  return out;
}

/** 기상청 단기예보 조회. 실패하면 null (다른 모델만으로 계속) */
export async function fetchKmaCloud(lat: number, lon: number, key: string, nowMs = Date.now()) {
  const { nx, ny } = toGrid(lat, lon);
  const { base_date, base_time } = latestBase(nowMs);
  const url = `https://apis.data.go.kr/1360000/VilageFcstInfoService_2.0/getVilageFcst?serviceKey=${encodeURIComponent(key)}` +
    `&pageNo=1&numOfRows=1500&dataType=JSON&base_date=${base_date}&base_time=${base_time}&nx=${nx}&ny=${ny}`;
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(6000) });
    const text = await r.text();
    if (!r.ok || !text.trim().startsWith('{')) return { error: `기상청 응답 ${r.status}: ${text.slice(0, 120)}` };
    const j = JSON.parse(text);
    const code = j?.response?.header?.resultCode;
    if (code !== '00') return { error: `기상청 결과 ${code}: ${j?.response?.header?.resultMsg}` };
    const items: KmaItem[] = j.response.body?.items?.item ?? [];
    return { cloud: cloudFromItems(items), base: `${base_date} ${base_time}` };
  } catch (e) {
    return { error: `기상청 연결 실패: ${String(e).slice(0, 120)}` };
  }
}
