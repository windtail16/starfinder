import { describe, it, expect } from 'vitest';
import { toCSV, toOAL, isoLocal, oalRating } from '../exporters';
import type { Session, Observation } from '../log';

const s: Session = {
  id: 'sess-1', createdAt: 0, startAt: Date.UTC(2026, 11, 7, 12, 10), endAt: Date.UTC(2026, 11, 7, 14), date: '2026-12-07',
  site: { name: '파주 & 들판', lat: 37.76, lon: 126.78, tzMin: 540 },
  conditions: { sqmEst: 18.22, bortle: 8, bortleAuto: true, moonFrac: 0.02, moonPhaseDeg: 344, cloudAtStart: 0.15, temp: -2, dew: -3.5, wind: 3, seeing: 4, sqmMeasured: 20.6 },
  equipment: { aperture: 203, focal: 1200, eyepieces: [25, 10], afov: 52, label: '203mm f/5.9' }, updatedAt: 0,
};
const o = (id: string, objectId: string, t: Observation['objectType'], rating: Observation['rating'], extra: Partial<Observation> = {}): Observation => ({
  id, sessionId: 'sess-1', objectId, objectName: objectId === 'M42' ? '오리온 대성운' : '토성', objectType: t, observedAt: Date.UTC(2026, 11, 7, 12, 16),
  altitude: 22.4, azimuth: 110, cloud: 0.1, rating, updatedAt: 0, ...extra,
});
const obs = [o('a', 'M42', 'nebula', 4, { eyepiece: 10, magnification: 120, filter: 'UHC', description: '가운데가 밝고, "트라페지움" 분리' }), o('b', 'Saturn', 'planet', 5)];

describe('내보내기', () => {
  it('현지 시각 ISO', () => expect(isoLocal(Date.UTC(2026, 11, 7, 12, 16), 540)).toBe('2026-12-07T21:16:00+09:00'));
  it('등급 변환: 5단계 → OAL 7단계', () => { expect(oalRating(5)).toBe(1); expect(oalRating(1)).toBe(7); });
  it('CSV: BOM, 머리줄, 쉼표·따옴표 이스케이프', () => {
    const c = toCSV([s], obs);
    expect(c.startsWith('﻿관측일,')).toBe(true);
    const lines = c.slice(1).split('\r\n');
    expect(lines).toHaveLength(3);
    expect(lines[1]).toContain('"가운데가 밝고, ""트라페지움"" 분리"');
    expect(lines[1]).toContain('2026-12-07 21:16');
  });
  it('OAL: 장소·세션·대상·장비 참조가 맞고 XML로 읽힘', () => {
    const x = toOAL([s], obs);
    expect(x).toContain('<name>파주 &amp; 들판</name>');
    expect(x).toContain('xsi:type="oal:deepSkyGN"');
    expect(x).toContain('xsi:type="oal:PlanetTargetType"');
    expect(x).toContain('<rating>2</rating>');
    expect(x).toContain('<sky-quality unit="mags-per-squarearcsec">20.6</sky-quality>');
    expect(x).toContain('<seeing>2</seeing>');
    expect(x).toMatch(/<filter id="filter_1"><model>UHC<\/model><type>narrow band<\/type>/);
    // 참조한 id가 모두 정의돼 있는지
    const defined = new Set([...x.matchAll(/ id="([^"]+)"/g)].map(m => m[1]));
    for (const tag of ['site', 'session', 'target', 'scope', 'eyepiece', 'filter', 'observer']) {
      for (const m of x.matchAll(new RegExp(`<${tag}>([^<]+)</${tag}>`, 'g'))) expect(defined.has(m[1])).toBe(true);
    }
  });
});
