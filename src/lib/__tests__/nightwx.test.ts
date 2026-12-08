import { describe, it, expect } from 'vitest';
import { humidity, nightWx, type WeatherData } from '../weather';

describe('밤 날씨', () => {
  it('습도: 기온=이슬점이면 100%, 10°C 차이면 약 50%', () => {
    expect(humidity(5, 5)).toBe(100);
    expect(humidity(20, 10)).toBeGreaterThan(48); expect(humidity(20, 10)).toBeLessThan(55);
  });
  it('어두운 시간 중 이슬 시작·최저 기온·최대 바람', () => {
    const t0 = Date.UTC(2026, 11, 15, 10) / 1000; // 19시 KST
    const time = Array.from({ length: 12 }, (_, i) => t0 + i * 3600);
    const d = { time, models: {}, temperature_2m: time.map((_, i) => 5 - i), dew_point_2m: time.map(() => 0), wind_speed_10m: time.map((_, i) => (i === 3 ? 9 : 2)) } as unknown as WeatherData;
    const w = nightWx(d, t0 * 1000, (t0 + 11 * 3600) * 1000);
    expect(w.minTemp).toBe(-6); expect(w.maxWind).toBe(9);
    expect(w.dewFrom).toBe((t0 + 3 * 3600) * 1000); // 기온 2°C, 이슬점 0°C → 차 2° < 2.5°
  });
});
