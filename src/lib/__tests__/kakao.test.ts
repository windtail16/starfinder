import { describe, it, expect } from 'vitest';
import { toPlaces, kakaoShortName } from '../kakao';

const P = (name: string, x: string, y: string, cat = '여행') => ({ place_name: name, address_name: '충남 천안시 동남구 목천읍', road_address_name: '충남 천안시 동남구 목천읍 교천지산길 1', x, y, category_group_name: cat, category_name: `여행 > 관광명소 > ${name}` });

describe('카카오 장소 검색 결과 변환', () => {
  it('장소는 도로명 주소와 분류를 붙이고, 주소 결과는 앞에 둠', () => {
    const r = toPlaces([P('국립청소년우주센터', '127.25', '36.78')], [{ address_name: '강원 화천군 화천읍', x: '127.70', y: '38.10' }]);
    expect(r[0]).toMatchObject({ label: '강원 화천군 화천읍', cat: '주소', kind: 3, lat: 38.1, lon: 127.7 });
    expect(r[1]).toMatchObject({ label: '국립청소년우주센터', sub: expect.stringContaining('교천지산길'), cat: '여행', lat: 36.78, lon: 127.25 });
  });
  it('같은 이름·같은 위치는 하나만, 분류가 없으면 카테고리 끝 단어', () => {
    const r = toPlaces([P('별빛캠핑장', '128.1', '37.1', ''), P('별빛캠핑장', '128.10001', '37.10002', '')]);
    expect(r).toHaveLength(1);
    expect(r[0].cat).toBe('별빛캠핑장');
  });
  it('관측지 이름: 장소는 그대로, 주소는 시·도를 뗌', () => {
    expect(kakaoShortName({ label: '강원 화천군 화천읍', lat: 0, lon: 0, kind: 3, key: '', cat: '주소' })).toBe('화천군 화천읍');
    expect(kakaoShortName({ label: '송암스페이스센터', lat: 0, lon: 0, kind: 3, key: '', cat: '여행' })).toBe('송암스페이스센터');
  });
});
