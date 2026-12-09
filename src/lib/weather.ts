/* 날씨: /api/weather 응답을 시각별 구름 정보로 바꾸고, 예보 기간별 신뢰도를 매김 */
import type { Cloud } from './types';
import { shiftDate } from './format.js';

export interface WeatherData {
  status: 'ok' | 'out_of_range';
  source?: 'forecast' | 'archive';
  time: number[];
  models: Record<string, Record<string, (number | null)[]>>;
  temperature_2m: (number | null)[];
  dew_point_2m: (number | null)[];
  wind_speed_10m: (number | null)[];
}

const MODEL_KO: Record<string, string> = { kma: '기상청', icon_seamless: '독일(ICON)', ecmwf_ifs025: '유럽(ECMWF)', gfs_seamless: '미국(GFS)', jma_seamless: '일본(JMA)', era5: 'ERA5 재분석' };
export const modelNames = (d: WeatherData) => Object.keys(d.models).map(k => MODEL_KO[k] ?? k);

export const fetchWeather = (lat: number, lon: number, dateStr: string, signal?: AbortSignal) => fetchWeatherRange(lat, lon, dateStr, shiftDate(dateStr, 1), signal);

/** start~end 날짜(관측지 기준)의 시간별 날씨 */
export async function fetchWeatherRange(lat: number, lon: number, start: string, end: string, signal?: AbortSignal): Promise<WeatherData> {
  let r: Response;
  try {
    r = await fetch(`/api/weather?lat=${lat.toFixed(2)}&lon=${lon.toFixed(2)}&start=${start}&end=${end}`, { signal });
  } catch (e) {
    if (signal?.aborted) throw e;
    throw new Error(navigator.onLine ? '날씨 서버에 연결하지 못했어요' : '인터넷 연결이 없어 날씨를 불러오지 못했어요');
  }
  const isJson = (r.headers.get('content-type') || '').includes('json');
  if (!r.ok || !isJson) throw new Error((isJson && (await r.json().catch(() => ({}))).error) || `날씨를 불러오지 못했어요 (${r.status})`);
  return r.json();
}

/** 낮은 구름일수록 관측을 더 많이 가림: 낮은 100%, 중간 70%, 높은(얇은 권운) 40% 가중 */
const effOf = (low: number, mid: number, high: number, total: number) => Math.min(1, Math.max(total * 0.6, low + 0.7 * mid + 0.4 * high) / 100);

export function cloudLookup(d: WeatherData) {
  const t = d.time.map(s => s * 1000);
  const names = Object.keys(d.models);
  return (ms: number): Cloud | null => {
    if (!t.length) return null;
    let i = Math.round((ms - t[0]) / 3600000);
    if (i < 0 || i >= t.length) return null;
    if (Math.abs(t[i] - ms) > 5400000) i = t.findIndex(x => Math.abs(x - ms) <= 1800000);
    if (i < 0) return null;
    const vals = names.map(m => {
      const md = d.models[m];
      const total = md.cloud_cover?.[i], low = md.cloud_cover_low?.[i] ?? 0, mid = md.cloud_cover_mid?.[i] ?? 0, high = md.cloud_cover_high?.[i] ?? 0;
      return total == null ? null : { total, low, mid, high, eff: effOf(low, mid, high, total) };
    }).filter((v): v is NonNullable<typeof v> => !!v);
    if (!vals.length) return null;
    const avg = (k: 'total' | 'low' | 'mid' | 'high' | 'eff') => vals.reduce((a, v) => a + v[k], 0) / vals.length;
    const totals = vals.map(v => v.total);
    return { eff: avg('eff'), total: avg('total'), low: avg('low'), mid: avg('mid'), high: avg('high'), spread: Math.max(...totals) - Math.min(...totals) };
  };
}

/** 상대습도(%) — 기온과 이슬점으로 (Magnus 식) */
export const humidity = (t: number, td: number) => Math.round(100 * Math.exp((17.625 * td) / (243.04 + td) - (17.625 * t) / (243.04 + t)));

export interface NightWx { minTemp: number | null; maxWind: number | null; rh: number | null; minSpread: number | null; dewFrom: number | null }
/** 어두운 시간(해 고도 −12° 아래) 동안의 기온·습도·바람·이슬 */
export function nightWx(d: WeatherData, from: number, to: number): NightWx {
  let minTemp: number | null = null, maxWind: number | null = null, minSpread: number | null = null, dewFrom: number | null = null, rh: number | null = null;
  d.time.forEach((s, i) => {
    const ms = s * 1000;
    if (ms < from - 1800000 || ms > to + 1800000) return;
    const t = d.temperature_2m[i], td = d.dew_point_2m[i], w = d.wind_speed_10m[i];
    if (t != null) minTemp = minTemp == null ? t : Math.min(minTemp, t);
    if (w != null) maxWind = maxWind == null ? w : Math.max(maxWind, w);
    if (t != null && td != null) {
      const sp = t - td;
      if (minSpread == null || sp < minSpread) { minSpread = sp; rh = humidity(t, td); }
      if (sp < 2.5 && dewFrom == null) dewFrom = ms;
    }
  });
  return { minTemp, maxWind, rh, minSpread, dewFrom };
}

export function extraAt(d: WeatherData, ms: number) {
  const i = d.time.findIndex(s => Math.abs(s * 1000 - ms) <= 1800000);
  if (i < 0) return null;
  return { temp: d.temperature_2m[i], dew: d.dew_point_2m[i], wind: d.wind_speed_10m[i] };
}

/** 예보까지 남은 기간에 따른 단계 */
export type Lead = 'past' | 'near' | 'mid' | 'far' | 'out';
export function leadOf(nightStartMs: number): Lead {
  const days = (nightStartMs - Date.now()) / 86400000;
  if (days < -0.5) return 'past';
  if (days <= 2) return 'near';
  if (days <= 7) return 'mid';
  if (days <= 15) return 'far';
  return 'out';
}
export const LEAD_TXT: Record<Lead, string> = {
  past: '지난 날짜라 실제 기록(분석값)을 보여 줘요.',
  near: '고해상도 예보 구간이에요(2일 이내).',
  mid: '3~7일 뒤 예보라 참고용이에요. 가까워지면 다시 확인하세요.',
  far: '8일 이상 남아 예보가 크게 바뀔 수 있어요. 흐름만 참고하세요.',
  out: '15일 넘게 남아 아직 예보가 없어요.',
};
