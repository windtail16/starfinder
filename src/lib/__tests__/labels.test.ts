import { describe, it, expect } from 'vitest';
import { josa, fists } from '../labels';
describe('조사·고도 표현', () => {
  it('숫자와 한글 받침에 맞는 조사', () => {
    expect(josa('00:53', '이/가')).toBe('00:53이');
    expect(josa('02:24', '이/가')).toBe('02:24가');
    expect(josa('목성', '이/가')).toBe('목성이');
    expect(josa('토성', '과/와')).toBe('토성과');
    expect(josa('금성', '으로/로')).toBe('금성으로');
    expect(josa('달', '으로/로')).toBe('달로');
    expect(josa('바다', '을/를')).toBe('바다를');
  });
  it('주먹 높이', () => { expect(fists(47)).toBe('주먹 5개 높이'); expect(fists(3)).toBe('지평선 근처'); });
});

describe('내 위치 이름', () => {
  it('짧게 바꾸기(새·예전 형식)', async () => {
    const { myLocName } = await import('../labels');
    expect(myLocName('파주시 운정2동 부근')).toBe('내 위치 · 운정2동');
    expect(myLocName('내 위치 (고양시 일산서구 대화동 부근)')).toBe('내 위치 · 대화동');
    expect(myLocName('')).toBe('내 위치');
  });
});
