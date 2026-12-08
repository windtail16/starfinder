/* 관측 시작·기록 시 자동으로 채울 값들: 지금 계산 중인 계획(관측지·하늘·달·날씨·장비)에서 뽑음 */
import * as A from 'astronomy-engine';
import { altAz } from './engine';
import { extraAt, type WeatherData } from './weather';
import type { CatalogObject, Night, Scope, Cloud } from './types';
import type { Session, Equipment } from './log';

export function equipmentOf(scope: Scope): Equipment {
  if (scope.kind === 'eye') return { ...scope, label: '맨눈' };
  if (scope.kind === 'bino') return { ...scope, label: '쌍안경 (7×50 기준)' };
  return { ...scope, label: `${scope.aperture}mm f/${(scope.focal / scope.aperture).toFixed(1)} · 아이피스 ${scope.eyepieces.join('·')}mm` };
}

export function sessionDraft(p: {
  site: string; lat: number; lon: number; date: string; n: Night;
  sky: { sqm: number; bortle: number; auto: boolean }; est: number | null;
  scope: Scope; weather?: WeatherData; cloudAt?: (ms: number) => Cloud | null; now?: number;
}): Omit<Session, 'id' | 'createdAt' | 'updatedAt' | 'endAt'> {
  const now = p.now ?? Date.now();
  const ex = p.weather ? extraAt(p.weather, now) : null;
  return {
    startAt: now,
    date: p.date,
    site: { name: p.site || `${p.lat.toFixed(3)}, ${p.lon.toFixed(3)}`, lat: p.lat, lon: p.lon, tzMin: p.n.tzMin },
    conditions: {
      sqmEst: p.est, bortle: p.sky.bortle, bortleAuto: p.sky.auto,
      moonFrac: p.n.moonFrac, moonPhaseDeg: p.n.phaseDeg,
      cloudAtStart: p.cloudAt?.(now)?.eff ?? null,
      temp: ex?.temp ?? null, dew: ex?.dew ?? null, wind: ex?.wind ?? null,
    },
    equipment: equipmentOf(p.scope),
  };
}

/** 지금 이 순간 천체의 고도·방위 (행성·달은 실시간 위치) */
export function positionNow(o: Pick<CatalogObject, 'id' | 't' | 'ra' | 'dec'>, lat: number, lon: number, ms = Date.now()) {
  const t = A.MakeTime(new Date(ms));
  if (o.t === 'planet' || o.t === 'moon') {
    const obs = new A.Observer(lat, lon, 0);
    const eq = A.Equator(o.id as A.Body, t, obs, true, true);
    const h = A.Horizon(t, obs, eq.ra, eq.dec, 'normal');
    return { alt: h.altitude, az: h.azimuth };
  }
  const v = A.RotateVector(A.Rotation_EQJ_EQD(t), A.VectorFromSphere(new A.Spherical(o.dec, o.ra * 15, 1), t));
  const eq = A.EquatorFromVector(v);
  const lst = (A.SiderealTime(t) + lon / 15 + 24) % 24;
  return altAz(eq.ra, eq.dec, lst, lat);
}
