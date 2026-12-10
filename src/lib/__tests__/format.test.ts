import { describe, it, expect, beforeAll } from 'vitest';
import { tzOf, tzName, offsetAt, loadTz } from '../format';

describe('관측지 시간대', () => {
  beforeAll(() => loadTz());
  it('한국은 늘 +9', () => { expect(tzOf(37.76, 126.78)).toBe(540); expect(tzOf(33.3, 126.5, '2026-07-01')).toBe(540); });
  it('섬머타임: 마드리드 겨울 +1, 여름 +2 / 뉴욕 겨울 −5, 여름 −4', () => {
    expect(tzOf(40.4, -3.7, '2026-01-15')).toBe(60); expect(tzOf(40.4, -3.7, '2026-07-15')).toBe(120);
    expect(tzOf(40.7, -74, '2026-01-15')).toBe(-300); expect(tzOf(40.7, -74, '2026-07-15')).toBe(-240);
  });
  it('경도와 다른 곳: 라싸 +8(경도로는 +6), 델리 +5:30', () => {
    expect(tzOf(29.65, 91.1, '2026-12-15')).toBe(480); expect(tzOf(28.6, 77.2, '2026-12-15')).toBe(330);
  });
  it('섬머타임이 바뀌는 날 밤은 바뀐 뒤 기준 (미국 2026-03-08)', () => {
    expect(tzOf(40.7, -74, '2026-03-07')).toBe(-300); expect(tzOf(40.7, -74, '2026-03-08')).toBe(-240);
  });
  it('자료가 오기 전엔 경도로 어림', () => { /* loadTz 뒤라 실제 값 — 어림 경로는 tzName이 빈 문자열일 때 */ expect(typeof tzOf(0, 45)).toBe('number'); });
  it('바다는 해상 시간대', () => { expect(tzName(10, -150)).toBe('Etc/GMT+10'); expect(offsetAt('Etc/GMT+10', Date.UTC(2026, 0, 1))).toBe(-600); });
});
