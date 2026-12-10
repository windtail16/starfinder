import { describe, it, expect } from 'vitest';
import { skyScene, type ConstData, type Star } from '../skyScene';
import type { CatalogObject, EvalResult } from '../types';

describe('AR 하늘 장면', () => {
  // 시리우스(적경 101.29°, 적위 −16.72°)와 북극성, 별자리 선 하나
  const stars: Star[] = [[101.29, -16.72, -1.46, 0], [37.95, 89.26, 1.98, 0.6]];
  const cons: ConstData = { lines: [[[101.29, -16.72], [37.95, 89.26]]], names: [['큰개', 101.29, -16.72, 1]] };
  const m42 = { id: 'M42', name: '오리온 대성운', t: 'nebula', ra: 5.59, dec: -5.39, mag: 4 } as unknown as CatalogObject;
  const at = Date.parse('2026-12-15T13:00:00Z'); // 파주 밤 10시
  const sc = skyScene([stars, cons], at, 37.76, 126.78, [] as EvalResult[], [m42], 'M42');

  it('북극성 고도 ≈ 관측지 위도', () => { expect(Math.abs(sc.star[1].alt - 37.76)).toBeLessThan(1.5); });
  it('겨울밤 10시 시리우스는 지평선 위', () => { expect(sc.star[0].alt).toBeGreaterThan(0); });
  it('행성·달과, 목록에 없어도 고른 대상(M42)을 넣음', () => {
    expect(sc.bodies.some(b => b.kind === 'moon')).toBe(true);
    const t = sc.bodies.find(b => b.id === 'M42');
    expect(t?.kind).toBe('dso'); expect(t!.alt).toBeGreaterThan(20);
  });
  it('별자리 선·이름도 같은 시각으로 변환', () => { expect(sc.lines[0]).toHaveLength(2); expect(sc.cnames[0].nm).toBe('큰개'); expect(sc.at.getTime()).toBe(at); });
});
