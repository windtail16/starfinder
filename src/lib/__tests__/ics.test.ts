import { describe, it, expect } from 'vitest';
import { icsText } from '../ics';
describe('캘린더 파일', () => {
  it('일정·알림·이스케이프', () => {
    const t = icsText([{ start: Date.UTC(2026, 11, 14, 17, 24), minutes: 60, title: '쌍둥이자리 유성우 극대', desc: '시간당 100개, 달빛 없음; 맨눈으로', place: '파주', uid: 'gem-2026', alarmMin: 60 }]);
    expect(t).toContain('DTSTART:20261214T172400Z');
    expect(t).toContain('DTEND:20261214T182400Z');
    expect(t).toContain('DESCRIPTION:시간당 100개\\, 달빛 없음\\; 맨눈으로');
    expect(t).toContain('TRIGGER:-PT60M');
    expect(t.split('\r\n')[0]).toBe('BEGIN:VCALENDAR');
  });
});
