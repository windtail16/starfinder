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
  if (best && bd <= 40) return shortName(best) + ' 부근';
  return worldName(lat, lon);
}

// ---- 해외: Natural Earth 지명(도시·1단계 행정구역). 지구본이 받아 둔 것을 쓰거나 필요할 때 받음 ----
type WN = [string, number, number, number]; // 이름, 위도×100, 경도×100, 단계(0 행정구역, 1·2 도시)
let WORLD: WN[] | null = null, worldP: Promise<void> | null = null;
export const setWorldNames = (n: WN[]) => { WORLD = n; };
export const loadWorldNames = () => (worldP ??= fetch('/data/world-admin.json').then(r => r.json()).then((d: { names: WN[] }) => { WORLD = d.names; }).catch(() => { worldP = null; }));
function worldName(lat: number, lon: number) {
  if (!WORLD) return '';
  const cl = Math.cos((lat * Math.PI) / 180);
  let city: WN | null = null, cd = 1e9, reg: WN | null = null, rd = 1e9;
  for (const w of WORLD) {
    const d = Math.hypot(w[1] / 100 - lat, (w[2] / 100 - lon) * cl) * 111;
    if (w[3] === 0) { if (d < rd) { rd = d; reg = w; } } else if (d < cd) { cd = d; city = w; }
  }
  if (city && cd <= 50) return city[0] + ' 부근';
  if (reg && rd <= 300) return reg[0];
  return '';
}
/** 좌표를 읽기 쉬운 글자로 (지명을 못 찾을 때) */
export const coordName = (lat: number, lon: number) => `${Math.abs(lat).toFixed(2)}°${lat >= 0 ? 'N' : 'S'} ${Math.abs(lon).toFixed(2)}°${lon >= 0 ? 'E' : 'W'}`;
// ---- 바다 이름 (Natural Earth 해양 구역, 작은 바다부터 정렬) ----
type Sea = { n: string; rings: Float32Array[]; box: [number, number, number, number] };
let SEAS: Sea[] | null = null, seaP: Promise<void> | null = null;
const loadSeas = () => (seaP ??= fetch('/data/seas.json').then(r => r.json()).then((rows: [string, number, number[][]][]) => {
  SEAS = rows.map(([n, , rs]) => {
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    const rings = rs.map(fl => {
      const a = new Float32Array(fl.length); let x = 0, y = 0;
      for (let i = 0; i < fl.length; i += 2) { x += fl[i]; y += fl[i + 1]; a[i] = x / 100; a[i + 1] = y / 100; x0 = Math.min(x0, a[i]); x1 = Math.max(x1, a[i]); y0 = Math.min(y0, a[i + 1]); y1 = Math.max(y1, a[i + 1]); }
      return a;
    });
    return { n, rings, box: [x0, y0, x1, y1] as [number, number, number, number] };
  });
}).catch(() => { seaP = null; }));
const inRing = (a: Float32Array, x: number, y: number) => {
  let c = false;
  for (let i = 0, j = a.length - 2; i < a.length; j = i, i += 2) {
    const xi = a[i], yi = a[i + 1], xj = a[j], yj = a[j + 1];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
};
/** 그 점이 들어 있는 가장 구체적인 바다 이름 (없으면 '') */
export function seaName(lat: number, lon: number) {
  if (!SEAS) return '';
  for (const s of SEAS) {
    const [x0, y0, x1, y1] = s.box;
    if (lon < x0 || lon > x1 || lat < y0 || lat > y1) continue;
    if (s.rings.some(r => inRing(r, lon, lat))) return s.n;
  }
  return '';
}
/** 관측지 이름: 바다면 바다 이름(가까운 육지가 있으면 '앞바다'), 아니면 국내 지명 → 해외 도시·행정구역 → 좌표 */
export async function resolveName(lat: number, lon: number) {
  await Promise.all([loadSeas(), nearestName(lat, lon) ? null : loadWorldNames()]);
  const land = nearestName(lat, lon), sea = seaName(lat, lon);
  // 가까운 지명(국내 40km·해외 도시 50km)이 있을 때만 '앞바다', 넓은 행정구역 이름은 쓰지 않음
  if (sea) return land.endsWith(' 부근') ? `${sea} · ${land.replace(/ 부근$/, '')} 앞바다` : sea;
  return land || coordName(lat, lon);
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
