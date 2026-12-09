import { describe, it, expect } from 'vitest';
import { clearNightMessage, localDate } from '../pushMsg';

describe('맑은 밤 알림', () => {
  const base = { date: '2026-12-15', hours: 6.2, stars: 3 as const, clear: 7, moon: 0.02, cloudy: false };
  it('맑고 어두우면 문구', () => {
    const m = clearNightMessage(base, '파주');
    expect(m?.title).toBe('오늘 밤 별 보기 좋아요 · 파주');
    expect(m?.body).toContain('약 6시간'); expect(m?.body).toContain('달 없음');
  });
  it('흐리거나 예보 없으면 보내지 않음', () => {
    expect(clearNightMessage({ ...base, clear: 1 }, '파주')).toBeNull();
    expect(clearNightMessage({ ...base, clear: null }, '파주')).toBeNull();
    expect(clearNightMessage({ ...base, stars: 1 }, '파주')).toBeNull();
  });
  it('현지 날짜', () => {
    expect(localDate(540, Date.parse('2026-12-15T16:00:00Z'))).toBe('2026-12-16');
    expect(localDate(-300, Date.parse('2026-12-15T03:00:00Z'))).toBe('2026-12-14');
  });
});
