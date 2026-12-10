import { describe, it, expect } from 'vitest';
import { ll2v, v2ll } from '../globe/geo';
import { koreanNameSeeds, packer, tierOn, nameW, byPri } from '../globe/labels';
import type { Place } from '../types';

describe('지구본 좌표', () => {
  it('위경도 → 3D → 위경도가 그대로', () => {
    for (const [la, lo] of [[37.76, 126.78], [-33.9, 151.2], [64.1, -21.9], [0, 179.9], [0, -179.9]]) {
      const [a, b] = v2ll(ll2v(la, lo, 1.3));
      expect(a).toBeCloseTo(la, 6); expect(((b - lo + 540) % 360) - 180).toBeCloseTo(0, 6);
    }
  });
  it('반지름을 지킴', () => { expect(ll2v(10, 20, 70).length()).toBeCloseTo(70, 6); });
});

describe('지구본 이름표', () => {
  it('겹치면 자리를 못 잡음', () => {
    const free = packer();
    expect(free(0, 0, 50, 16)).toBe(true); expect(free(40, 8, 50, 16)).toBe(false); expect(free(51, 0, 50, 16)).toBe(true);
  });
  it('거리에 따라 보이는 단계: 멀면 나라만, 가까우면 도시까지', () => {
    expect(tierOn(3)).toEqual([false, false, false, true]);
    expect(tierOn(1.2)).toEqual([false, true, true, false]);
  });
  it('한글 이름은 라틴 이름보다 넓게, 나라가 먼저 자리 잡음', () => {
    expect(nameW('파주시', 1)).toBeGreaterThan(nameW('Paj', 1)); // 같은 글자 수면 전각이 넓음
    expect([{ tier: 2 }, { tier: 3 }, { tier: 0 }].sort(byPri).map(x => x.tier)).toEqual([3, 0, 2]);
  });
  it('한국 지명: 광역시는 시청 자리, 도는 소속 시군 평균, 시군구 이름은 끝 글자', () => {
    const p = (label: string, lat: number, lon: number): Place => ({ label, lat, lon, kind: 1, key: label });
    const seeds = koreanNameSeeds([p('경기 파주시', 37.76, 126.78), p('경기 고양시', 37.66, 126.83), p('서울 종로구', 37.57, 126.98)]);
    const gg = seeds.find(s => s.tier === 0 && s.text === '경기도')!;
    expect(gg.lat).toBeCloseTo(37.71, 2);
    expect(seeds.find(s => s.text === '서울')!.lat).toBeCloseTo(37.5665, 3);
    expect(seeds.some(s => s.text === '파주시' && s.tier === 1)).toBe(true);
    expect(seeds.some(s => s.text === '종로구' && s.tier === 2)).toBe(true);
  });
});
