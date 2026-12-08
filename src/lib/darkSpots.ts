/* 가까운 어두운 관측지: 내장 읍·면·동 중 광해 지도에서 지금보다 확실히 어두운 곳을 거리대별로 */
import { getPlaces, shortName } from './places';
import { skyAt, sqmToBortle } from './lightPollution';

export interface DarkSpot { name: string; lat: number; lon: number; km: number; sqm: number; bortle: number; drive: string; times: number }

// 군사분계선(대략) — 가까운 곳은 민간인 통제구역이 많아 제외
const DMZ: [number, number][] = [[37.75, 126.6], [37.95, 126.95], [38.15, 127.1], [38.3, 127.5], [38.28, 127.85], [38.32, 128.1], [38.62, 128.36]];
const kmBetween = (a: number, b: number, c: number, d: number) => Math.hypot(a - c, (b - d) * Math.cos((a * Math.PI) / 180)) * 111;
function nearDmz(lat: number, lon: number, lim = 12) {
  for (let i = 1; i < DMZ.length; i++) {
    const [a1, o1] = DMZ[i - 1], [a2, o2] = DMZ[i];
    for (let f = 0; f <= 1; f += 0.1) if (kmBetween(lat, lon, a1 + (a2 - a1) * f, o1 + (o2 - o1) * f) < lim) return true;
  }
  return false;
}
// 배를 타야 하는 섬 지역 (다리로 이어진 섬은 제외하지 않음)
const FERRY = /옹진군|울릉군|강화군 서도면|통영시 (욕지면|한산면|사량면)|영광군 낙월면|신안군 (흑산면|도초면|비금면|하의면|신의면|장산면)|완도군 (청산면|소안면|보길면|노화읍|금일읍|생일면|금당면)|진도군 조도면|여수시 (삼산면|남면)|제주시 (추자면|우도면)|군산시 옥도면|부안군 위도면/;

/** 직선거리로 어림한 차 이동 시간 (도로는 직선보다 약 1.35배, 평균 시속 60km) */
const drive = (km: number) => { const m = Math.round((km * 1.35) / 60 * 60 / 10) * 10; return m < 60 ? `약 ${Math.max(10, m)}분` : `약 ${Math.floor(m / 60)}시간${m % 60 ? ` ${m % 60}분` : ''}`; };

export function darkSpots(lat: number, lon: number, here: number | null): DarkSpot[] {
  if (here == null) return [];
  const buckets: [number, number][] = [[10, 60], [60, 110], [110, 170]];
  const best: (DarkSpot | null)[] = buckets.map(() => null);
  for (const p of getPlaces()) {
    if (p.kind !== 0 || FERRY.test(p.label)) continue;
    const km = kmBetween(lat, lon, p.lat, p.lon);
    if (km < 10 || km > 170) continue;
    const q = skyAt(p.lat, p.lon);
    if (q == null || q < here + 0.4) continue;
    const b = buckets.findIndex(([lo, hi]) => km >= lo && km < hi);
    if (best[b] && best[b]!.sqm >= q) continue;
    if (nearDmz(p.lat, p.lon)) continue;
    best[b] = { name: shortName(p), lat: p.lat, lon: p.lon, km, sqm: q, bortle: sqmToBortle(q), drive: drive(km), times: Math.pow(10, 0.4 * (q - here)) };
  }
  // 멀리 가는 만큼 확실히 더 어두울 때만
  const out: DarkSpot[] = [];
  for (const s of best) if (s && (!out.length || s.sqm >= out[out.length - 1].sqm + 0.25)) out.push(s);
  return out;
}
