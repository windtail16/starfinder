/* AR 하늘 보기의 장면 계산: 그 시각·관측지에서 별·별자리·행성·달·오늘의 대상이 어느 방향(고도·방위)에 있는지.
   화면·센서와 상관없는 순수 계산이라 테스트할 수 있음 */
import * as A from 'astronomy-engine';
import { altAz, PLANETS } from './engine';
import { enu, bvColor, type V3 } from './skyMath';
import type { CatalogObject, EvalResult } from './types';

export type Star = [number, number, number, number]; // 적경° 적위° 등급 B−V
export type ConstData = { lines: [number, number][][]; names: [string, number, number, number][] };
export type Body = { id: string; name: string; v: V3; alt: number; az: number; kind: 'planet' | 'moon' | 'dso'; mag: number; frac?: number };
export interface SkyScene {
  star: { v: V3; alt: number; mag: number; col: string }[];
  lines: V3[][];
  cnames: { nm: string; rank: number; v: V3; alt: number }[];
  bodies: Body[];
  at: Date;
}

let dataP: Promise<[Star[], ConstData]> | null = null;
/** 별 목록·별자리 선 (한 번만 받음) */
export const loadSkyData = () => (dataP ??= Promise.all([
  fetch('/data/stars.json').then(r => r.json()),
  fetch('/data/constellations.json').then(r => r.json()),
]));

/** when: 시각(ms), null이면 지금 */
export function skyScene(data: [Star[], ConstData], when: number | null, lat: number, lon: number, results: EvalResult[], catalog: CatalogObject[] | null, targetId?: string): SkyScene {
  const now = when != null ? new Date(when) : new Date();
  const t = A.MakeTime(now);
  const lst = (A.SiderealTime(t) + lon / 15 + 24) % 24;
  const star = data[0].map(([ra, dec, mag, bv]) => { const h = altAz(ra / 15, dec, lst, lat); return { v: enu(h.alt, h.az), alt: h.alt, mag, col: bvColor(bv) }; });
  const lines = data[1].lines.map(l => l.map(([ra, dec]) => { const h = altAz(ra / 15, dec, lst, lat); return enu(h.alt, h.az); }));
  const cnames = data[1].names.map(([nm, ra, dec, rank]) => { const h = altAz(ra / 15, dec, lst, lat); return { nm, rank, v: enu(h.alt, h.az), alt: h.alt }; });
  const obs = new A.Observer(lat, lon, 0);
  const bodies: Body[] = PLANETS.map(p => {
    const eq = A.Equator(p.id, t, obs, true, true), h = A.Horizon(t, obs, eq.ra, eq.dec, 'normal');
    const il = A.Illumination(p.id, t);
    return { id: p.id, name: p.name, v: enu(h.altitude, h.azimuth), alt: h.altitude, az: h.azimuth, kind: p.t === 'moon' ? 'moon' : 'planet', mag: il.mag, frac: p.t === 'moon' ? il.phase_fraction : undefined };
  });
  // 오늘의 대상: 볼 수 있는 것 상위 30개 (행성·달 제외)
  const picks = results.filter(r => r.cls !== 'none' && r.o.t !== 'planet' && r.o.t !== 'moon').slice(0, 30).map(r => r.o);
  const tgt = targetId && !bodies.some(b => b.id === targetId) ? catalog?.find(o => o.id === targetId) : undefined;
  const dsoList = [...picks, ...(tgt && !picks.includes(tgt) ? [tgt] : [])];
  for (const o of dsoList) {
    const h = altAz(o.ra, o.dec, lst, lat);
    bodies.push({ id: o.id, name: o.name || o.id, v: enu(h.alt, h.az), alt: h.alt, az: h.az, kind: 'dso', mag: o.mag });
  }
  return { star, lines, cnames, bodies, at: now };
}
