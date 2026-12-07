import { describe, it, expect, vi, afterEach } from 'vitest';
import { cloudLookup, leadOf, extraAt, type WeatherData } from '../weather';

const t0 = Date.UTC(2026, 11, 7, 9) / 1000; // 18시 KST
const data = (models: WeatherData['models']): WeatherData => ({
  status: 'ok', source: 'forecast', time: [t0, t0 + 3600, t0 + 7200], models,
  temperature_2m: [2, 1, 0], dew_point_2m: [1, 0.5, -0.5], wind_speed_10m: [3, 4, 9],
});
const m = (total: number[], low: number[], mid: number[], high: number[]) => ({ cloud_cover: total, cloud_cover_low: low, cloud_cover_mid: mid, cloud_cover_high: high });

describe('cloudLookup', () => {
  it('여러 모델 운량을 평균하고 모델 간 차이를 spread로 줌', () => {
    const at = cloudLookup(data({ a: m([20, 80, 100], [20, 80, 100], [0, 0, 0], [0, 0, 0]), b: m([60, 80, 100], [60, 80, 100], [0, 0, 0], [0, 0, 0]) }));
    const c = at(t0 * 1000)!;
    expect(c.total).toBe(40);
    expect(c.spread).toBe(40);
    expect(c.eff).toBeCloseTo(0.4, 5);
  });
  it('높은 구름(얇은 권운)은 낮은 구름보다 덜 방해되는 것으로 셈', () => {
    const at = cloudLookup(data({ a: m([60, 60, 60], [60, 0, 0], [0, 0, 0], [0, 60, 0]) }));
    expect(at(t0 * 1000)!.eff).toBeGreaterThan(at((t0 + 3600) * 1000)!.eff);
  });
  it('가장 가까운 정시 값을 쓰고, 범위 밖이면 null', () => {
    const at = cloudLookup(data({ a: m([10, 50, 90], [10, 50, 90], [0, 0, 0], [0, 0, 0]) }));
    expect(at(t0 * 1000 + 25 * 60000)!.total).toBe(10);
    expect(at(t0 * 1000 + 40 * 60000)!.total).toBe(50);
    expect(at((t0 - 7200) * 1000)).toBeNull();
    expect(at((t0 + 9 * 3600) * 1000)).toBeNull();
  });
  it('값이 비어 있는 모델은 평균에서 제외', () => {
    const at = cloudLookup(data({ a: m([30, 30, 30], [30, 30, 30], [0, 0, 0], [0, 0, 0]), b: { cloud_cover: [null, null, null] } }));
    expect(at(t0 * 1000)!.total).toBe(30);
  });
});

describe('extraAt', () => {
  it('그 시각의 기온·이슬점·바람', () => {
    expect(extraAt(data({}), (t0 + 7200) * 1000)).toEqual({ temp: 0, dew: -0.5, wind: 9 });
  });
});

describe('leadOf: 예보까지 남은 기간 단계', () => {
  afterEach(() => vi.useRealTimers());
  it('과거 / 2일 이내 / 7일 이내 / 15일 이내 / 그 이후', () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date('2026-12-07T03:00:00Z'));
    const day = 86400000, now = Date.now();
    expect(leadOf(now - 2 * day)).toBe('past');
    expect(leadOf(now + 0.3 * day)).toBe('near');
    expect(leadOf(now + 5 * day)).toBe('mid');
    expect(leadOf(now + 10 * day)).toBe('far');
    expect(leadOf(now + 20 * day)).toBe('out');
  });
});
