/* 지역 검색: 내장 지명 사전(전국 읍·면·동, 시·군·구, 세계 주요 도시) + 지도 링크·좌표 해석 */
import type { Place } from './types';

let PL: Place[] = [];
export async function loadPlaces() {
  if (PL.length) return PL;
  const rows: [string, number, number, 0 | 1 | 2][] = await fetch('/data/places.json').then(r => r.json());
  PL = rows.map(([label, lat, lon, kind]) => ({ label, lat, lon, kind, key: label.toLowerCase().replace(/[\s(),]/g, '') }));
  return PL;
}
export const getPlaces = () => PL;

const SIDO_ALIAS: [RegExp, string][] = [
  [/특별자치도|특별자치시|특별시|광역시/g, ''], [/^경기도$/, '경기'], [/^강원도$/, '강원'], [/^충청북도$/, '충북'], [/^충청남도$/, '충남'],
  [/^전라북도$/, '전북'], [/^전라남도$/, '전남'], [/^경상북도$/, '경북'], [/^경상남도$/, '경남'], [/^제주도$/, '제주'], [/^서울시$/, '서울'],
];

export const shortName = (p: Place) =>
  p.kind === 2 ? p.label.split(' (')[0] : p.kind === 1 && p.label.split(' ').length === 2 ? p.label : p.label.split(' ').slice(1).join(' ');

/** 좌표, 구글·카카오·네이버 지도 링크에서 위경도 읽기 */
export function parseCoords(q: string): { lat: number; lon: number } | null {
  const nv = q.match(/[?&]c=(\d{6,9}(?:\.\d+)?),(\d{6,9}(?:\.\d+)?)/); // 네이버: 웹 메르카토르 미터
  if (nv) {
    const R0 = 6378137, x = +nv[1], y = +nv[2];
    return { lat: +((Math.atan(Math.sinh(y / R0)) * 180) / Math.PI).toFixed(5), lon: +(((x / R0) * 180) / Math.PI).toFixed(5) };
  }
  const m =
    q.match(/\/link\/(?:map|to|roadview)\/[^,]*,(-?\d+\.\d+),(-?\d+\.\d+)/) ||
    q.match(/@(-?\d+\.\d+),\s*(-?\d+\.\d+)/) ||
    q.match(/[?&](?:q|ll|query|center)=(-?\d+\.\d+)(?:,|%2C)\s*(-?\d+\.\d+)/i) ||
    q.match(/^\s*(-?\d{1,2}(?:\.\d+)?)\s*[,\s]\s*(-?\d{1,3}(?:\.\d+)?)\s*$/);
  if (!m) return null;
  const lat = +m[1], lon = +m[2];
  return Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat, lon } : null;
}

export function searchPlaces(q: string): Place[] {
  const toks = q.trim().split(/\s+/).map(t => {
    let x = t;
    SIDO_ALIAS.forEach(([a, b]) => { x = x.replace(a, b); });
    return x.toLowerCase().replace(/[(),]/g, '');
  }).filter(Boolean);
  if (!toks.length) return [];
  const last = toks[toks.length - 1];
  const out: [number, Place][] = [];
  for (const p of PL) {
    if (!toks.every(t => p.key.includes(t))) continue;
    const seg = p.label.toLowerCase().split(/[\s(]/);
    out.push([(p.kind === 1 ? 3 : p.kind === 0 ? 1.5 : 1) + (seg.some(w => w.startsWith(last)) ? 2 : 0) - p.label.length / 40, p]);
  }
  return out.sort((a, b) => b[0] - a[0]).slice(0, 8).map(x => x[1]);
}

/** 가장 가까운 내장 지명 (읍·면·동, 해외는 도시). 외부 검색 결과를 저장하지 않고 우리 데이터로 바꿀 때 씀 */
export function nearestPlace(lat: number, lon: number, maxKm = 40): Place | null {
  let best: Place | null = null, bd = 1e9;
  const cl = Math.cos((lat * Math.PI) / 180);
  for (const p of PL) {
    if (p.kind !== 0 && p.kind !== 2) continue;
    const d = Math.hypot(p.lat - lat, (p.lon - lon) * cl) * 111;
    if (d < bd) { bd = d; best = p; }
  }
  return best && bd <= maxKm ? best : null;
}

/** 가장 가까운 지명 (40km 이내) */
export function nearestName(lat: number, lon: number) {
  let best: Place | null = null, bd = 1e9;
  const cl = Math.cos((lat * Math.PI) / 180);
  for (const p of PL) {
    if (p.kind === 1) continue;
    const d = Math.hypot(p.lat - lat, (p.lon - lon) * cl) * 111;
    const w = p.kind === 2 ? d * 0.6 : d;
    if (w < bd) { bd = w; best = p; }
  }
  return best && bd <= 40 ? shortName(best) + ' 부근' : '';
}

export const PRESETS = [
  { n: '파주', lat: 37.76, lon: 126.78 },
  { n: '서울 도심', lat: 37.57, lon: 126.98 },
  { n: '강화도 서쪽', lat: 37.7, lon: 126.4 },
  { n: '양평 중미산', lat: 37.59, lon: 127.42 },
  { n: '화천 광덕산', lat: 38.12, lon: 127.43 },
  { n: '영양 밤하늘공원', lat: 36.7, lon: 129.27 },
  { n: '제주 중산간', lat: 33.37, lon: 126.45 },
];
