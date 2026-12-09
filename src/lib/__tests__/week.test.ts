import { describe, it, expect } from 'vitest';
import { night } from '../engine';
import { nightScore } from '../week';

const PAJU = { lat: 37.76, lon: 126.78, tzMin: 540 };
describe('이번 주 관측 지수', () => {
  it('맑고 달 없는 밤은 별 3개, 흐리면 0개', () => {
    const n = night({ ...PAJU, dateStr: '2026-12-09' }); // 그믐
    expect(nightScore('2026-12-09', n, () => ({ eff: 0.05, total: 5, low: 0, mid: 0, high: 5, spread: 0 })).stars).toBe(3);
    const cloudy = nightScore('2026-12-09', n, () => ({ eff: 0.9, total: 95, low: 80, mid: 10, high: 5, spread: 0 }));
    expect(cloudy.stars).toBe(0); expect(cloudy.cloudy).toBe(true);
  });
  it('보름달은 맑아도 감점', () => {
    const full = night({ ...PAJU, dateStr: '2026-12-24' });
    const s = nightScore('2026-12-24', full, () => ({ eff: 0, total: 0, low: 0, mid: 0, high: 0, spread: 0 }));
    const nw = nightScore('2026-12-09', night({ ...PAJU, dateStr: '2026-12-09' }), () => ({ eff: 0, total: 0, low: 0, mid: 0, high: 0, spread: 0 }));
    expect(s.hours).toBeLessThan(nw.hours * 0.5);
  });
});

describe('날짜 부르는 말', () => {
  it('오늘·내일·어젯밤·그 밖의 날', async () => {
    const { nightLabel } = await import('../format');
    expect(nightLabel('2026-12-09', '2026-12-09')).toBe('오늘 밤');
    expect(nightLabel('2026-12-10', '2026-12-09')).toBe('내일 밤');
    expect(nightLabel('2026-12-08', '2026-12-09')).toBe('어젯밤');
    expect(nightLabel('2026-12-14', '2026-12-09')).toBe('12월 14일(월) 밤');
  });
});
