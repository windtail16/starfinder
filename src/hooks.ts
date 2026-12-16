import { useEffect, useMemo, useState } from 'react';
import { useStore, parseEyepieces } from './store';
import { night as calcNight, evaluate, bortleSB } from './lib/engine';
import { loadSkyGrids, skyAt, sqmToBortle } from './lib/lightPollution';
import { ensureLp, useLp } from './lib/lpTiles';
import { loadPlaces } from './lib/places';
import { fetchWeather, fetchWeatherRange, cloudLookup, leadOf, type WeatherData, type Lead } from './lib/weather';
import { nightScore, type NightScore } from './lib/week';
import { tzOf, todayStr, shiftDate, useTzData } from './lib/format';
import type { CatalogObject, Scope } from './lib/types';
import { useShallow } from 'zustand/react/shallow';

/** 정적 데이터(카탈로그·지명·광해 격자) 한 번 불러오기 */
export function useStaticData() {
  const [catalog, setCatalog] = useState<CatalogObject[] | null>(null);
  const [skyReady, setSkyReady] = useState(false);
  const [placesReady, setPlacesReady] = useState(false);
  useEffect(() => {
    fetch('/data/catalog.json').then(r => r.json()).then(setCatalog).catch(() => setCatalog([]));
    loadSkyGrids().then(() => setSkyReady(true)).catch(() => {});
    loadPlaces().then(() => setPlacesReady(true)).catch(() => {});
  }, []);
  return { catalog, skyReady, placesReady };
}

export type WeatherState = { status: 'idle' | 'loading' | 'ok' | 'error' | 'out'; data?: WeatherData; error?: string; lead?: Lead };

export function useWeather(lat: number, lon: number, date: string, nightStart: number | null): WeatherState {
  const [st, setSt] = useState<WeatherState>({ status: 'idle' });
  useEffect(() => {
    if (nightStart == null) return;
    const lead = leadOf(nightStart);
    if (lead === 'out') { setSt({ status: 'out', lead }); return; }
    const ac = new AbortController();
    setSt({ status: 'loading', lead });
    const t = setTimeout(() => {
      fetchWeather(lat, lon, date, ac.signal)
        .then(d => setSt(d.status === 'out_of_range' ? { status: 'out', lead } : { status: 'ok', data: d, lead }))
        .catch(e => { if (!ac.signal.aborted) setSt({ status: 'error', error: String(e.message || e), lead }); });
    }, 250); // 지구본을 연달아 누를 때 요청이 몰리지 않게
    return () => { clearTimeout(t); ac.abort(); };
  }, [lat, lon, date, nightStart]);
  return st;
}

/** 오늘부터 7일 밤의 관측 지수 (날씨 한 번에 받아 밤마다 계산) */
/** 앞으로 며칠을 볼지. 예보(ECMWF·GFS)는 15~16일까지 있지만 8일째부터는 맞을 확률이 크게 떨어짐 */
export const WEEK_DAYS = 14, SURE_DAYS = 7;

export function useWeek(lat: number, lon: number, today = todayStr()): { days: NightScore[]; status: 'loading' | 'ok' | 'error' } {
  const tzVer = useTzData(x => x.ver);
  const start = today;
  const [wx, setWx] = useState<{ key: string; data?: WeatherData; err?: boolean }>({ key: '' });
  const key = `${lat.toFixed(2)},${lon.toFixed(2)},${start}`;
  useEffect(() => {
    const ac = new AbortController();
    const t = setTimeout(() => {
      fetchWeatherRange(lat, lon, start, shiftDate(start, WEEK_DAYS), ac.signal)
        .then(d => setWx({ key, data: d.status === 'ok' ? d : undefined, err: d.status !== 'ok' }))
        .catch(() => { if (!ac.signal.aborted) setWx({ key, err: true }); });
    }, 600); // 그날 밤 날씨를 먼저 받도록 조금 늦게
    return () => { clearTimeout(t); ac.abort(); };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const nights = useMemo(() => Array.from({ length: WEEK_DAYS }, (_, i) => { const d = shiftDate(start, i); return { d, n: calcNight({ lat, lon, dateStr: d, tzMin: tzOf(lat, lon, d) }) }; }), [lat, lon, start, tzVer]); // eslint-disable-line react-hooks/exhaustive-deps
  const cur = wx.key === key ? wx : null;
  const cloudAt = useMemo(() => (cur?.data ? cloudLookup(cur.data) : undefined), [cur?.data]);
  const days = useMemo(() => nights.map(({ d, n }) => nightScore(d, n, cloudAt)), [nights, cloudAt]);
  return { days, status: !cur ? 'loading' : cur.data ? 'ok' : 'error' };
}

/** 관측지·날짜·장비·날씨로 그날 밤 상황과 천체 평가 계산 */
export function usePlan(catalog: CatalogObject[] | null, skyReady: boolean) {
  const s = useStore(useShallow(x => ({ afov: x.afov, ap: x.ap, bortle: x.bortle, date: x.date, eps: x.eps, fl: x.fl, gear: x.gear, lat: x.lat, lon: x.lon, minAlt: x.minAlt })));
  useTzData(x => x.ver); // 시간대 자료가 도착하면 다시 계산
  const tz = tzOf(s.lat, s.lon, s.date);
  const n = useMemo(() => calcNight({ lat: s.lat, lon: s.lon, dateStr: s.date, tzMin: tz }), [s.lat, s.lon, s.date, tz]);
  const lpVer = useLp(x => x.ver);
  useEffect(() => { ensureLp(s.lat, s.lon); }, [s.lat, s.lon]);
  const est = useMemo(() => (skyReady ? skyAt(s.lat, s.lon) : null), [skyReady, s.lat, s.lon, lpVer]); // eslint-disable-line react-hooks/exhaustive-deps
  const sky = s.bortle === 'auto' && est != null
    ? { sqm: est, bortle: sqmToBortle(est), auto: true }
    : { sqm: bortleSB(typeof s.bortle === 'number' ? s.bortle : 6), bortle: typeof s.bortle === 'number' ? s.bortle : 6, auto: false };
  const weather = useWeather(s.lat, s.lon, s.date, n.grid[0]?.ms ?? null);
  const cloudAt = useMemo(() => (weather.status === 'ok' && weather.data ? cloudLookup(weather.data) : undefined), [weather]);
  const scope = useMemo<Scope>(() => s.gear === 'eye' ? { kind: 'eye', aperture: 7, focal: 0, eyepieces: [], afov: 0 }
    : s.gear === 'bino' ? { kind: 'bino', aperture: 50, focal: 0, eyepieces: [], afov: 0 }
    : { kind: 'scope', aperture: +s.ap || 203, focal: +s.fl || 1200, eyepieces: parseEyepieces(s.eps), afov: +s.afov || 52 }, [s.gear, s.ap, s.fl, s.eps, s.afov]);
  const results = useMemo(
    () => (catalog ? evaluate(n, catalog, { bortle: sky.bortle, sqm: sky.sqm, minAlt: +s.minAlt, scope, cloudAt }) : []),
    [n, catalog, sky.bortle, sky.sqm, s.minAlt, scope, cloudAt],
  );
  return { n, est, sky, weather, cloudAt, results, scope };
}

/** 미디어 쿼리 일치 여부 (화면 크기가 바뀌면 다시 그림) */
export function useMedia(q: string) {
  const [m, setM] = useState(() => window.matchMedia(q).matches);
  useEffect(() => { const mq = window.matchMedia(q); const f = () => setM(mq.matches); f(); mq.addEventListener('change', f); return () => mq.removeEventListener('change', f); }, [q]);
  return m;
}

/** 오늘 날짜(이 기기 기준). 화면으로 돌아올 때와 10분마다 확인해 날짜가 바뀌면 다시 그림 */
export function useToday() {
  const [today, setToday] = useState(todayStr);
  useEffect(() => {
    const check = () => setToday(t => (todayStr() !== t ? todayStr() : t));
    const onVis = () => { if (document.visibilityState === 'visible') check(); };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('focus', check);
    const iv = setInterval(check, 10 * 60000);
    return () => { document.removeEventListener('visibilitychange', onVis); window.removeEventListener('focus', check); clearInterval(iv); };
  }, []);
  return today;
}
