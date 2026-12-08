import { describe, it, expect } from 'vitest';
import { skyEvents } from '../events';

describe('하늘 소식', () => {
  const ev = skyEvents(37.76, 126.78, 540, Date.UTC(2026, 11, 8, 15), 30);
  it('2026년 12월: 쌍둥이자리 유성우 극대(12/14 무렵)', () => {
    process.stderr.write('\n' + ev.map(e => `${e.date} [${e.kind}] ${e.title} — ${e.desc}`).join('\n') + '\n');
    const gem = ev.find(e => e.title.startsWith('쌍둥이자리'));
    expect(gem).toBeTruthy();
    expect(['2026-12-13', '2026-12-14']).toContain(gem!.date);
  });
  it('2026년 3월 3일 개기월식이 한국에서 보임', () => {
    const e = skyEvents(37.76, 126.78, 540, Date.UTC(2026, 1, 15), 30).find(x => x.kind === 'eclipse');
    expect(e?.title).toBe('개기월식');
    expect(e?.date).toBe('2026-03-03');
  });
});
