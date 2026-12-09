import { describe, it, expect } from 'vitest';
import { useStore } from '../../store';

describe('관측지 바꾸기', () => {
  it('늦게 도착한 이름 찾기 결과는 새 관측지를 덮어쓰지 않음', () => {
    const s = () => useStore.getState();
    s().setSite(37.76, 126.78, '파주');
    s().setSite(30, -40, '');              // 대서양을 누름(이름은 나중에)
    const seqSea = s().seq;
    s().setSite(37.76, 126.78, '파주');    // 이름이 오기 전에 파주로
    s().renameSite(seqSea, '대서양');      // 늦게 온 결과
    expect(s().site).toBe('파주');
  });
  it('같은 관측지면 이름을 붙이고, 떠난 관측지는 최근 목록에 남음', () => {
    const s = () => useStore.getState();
    s().setSite(37.76, 126.78, '파주');
    s().setSite(30, -40, '');
    s().renameSite(s().seq, '대서양');
    expect(s().site).toBe('대서양');
    expect(s().recent.map(r => r.n)).toEqual(expect.arrayContaining(['대서양', '파주']));
  });
});

describe('최근 관측지의 내 위치', () => {
  it('내 위치는 가장 최근 하나만 남음', () => {
    const s = () => useStore.getState();
    s().setSite(37.71, 126.75, '내 위치 · 운정2동');
    s().setSite(37.67, 126.75, '내 위치 · 대화동');
    s().setSite(37.5, 127.5, '양평 중미산');
    expect(s().recent.filter(r => r.n.startsWith('내 위치')).map(r => r.n)).toEqual(['내 위치 · 대화동']);
  });
});
