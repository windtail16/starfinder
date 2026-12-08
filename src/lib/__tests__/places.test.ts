import { describe, it, expect, beforeAll, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { parseCoords, searchPlaces, nearestName, nearestPlace, loadPlaces, shortName } from '../places';
import { sqmToBortle } from '../lightPollution';

beforeAll(async () => {
  const json = readFileSync('public/data/places.json', 'utf8');
  vi.stubGlobal('fetch', async () => ({ json: async () => JSON.parse(json) }));
  await loadPlaces();
});

describe('parseCoords: 좌표·지도 링크', () => {
  it('그냥 좌표', () => {
    expect(parseCoords('37.76, 126.78')).toEqual({ lat: 37.76, lon: 126.78 });
    expect(parseCoords('37.76 126.78')).toEqual({ lat: 37.76, lon: 126.78 });
  });
  it('구글 지도 링크', () => {
    expect(parseCoords('https://www.google.com/maps/place/x/@36.70,129.27,12z')).toEqual({ lat: 36.7, lon: 129.27 });
  });
  it('카카오맵 링크', () => {
    expect(parseCoords('https://map.kakao.com/link/map/천문대,37.88,127.73')).toEqual({ lat: 37.88, lon: 127.73 });
  });
  it('네이버지도 링크 (웹 메르카토르 미터 좌표)', () => {
    const c = parseCoords('https://map.naver.com/p?c=14135600.5,4544000.2,15,0,0,0,dh')!;
    expect(c.lat).toBeCloseTo(37.7, 1);
    expect(c.lon).toBeCloseTo(126.98, 1);
  });
  it('범위를 벗어난 값이나 일반 글자는 null', () => {
    expect(parseCoords('120, 400')).toBeNull();
    expect(parseCoords('화천')).toBeNull();
  });
});

describe('searchPlaces / nearestName', () => {
  it('시·군 이름이 읍·면보다 먼저', () => {
    expect(searchPlaces('화천')[0].label).toBe('강원 화천군');
  });
  it('여러 단어와 옛 도 이름도 찾음', () => {
    expect(searchPlaces('강원도 인제').some(p => p.label.startsWith('강원 인제군'))).toBe(true);
    expect(searchPlaces('영양 수비면').some(p => p.label.includes('수비면'))).toBe(true);
  });
  it('해외 도시 한글 이름', () => {
    const tokyo = searchPlaces('도쿄')[0];
    expect(tokyo.kind).toBe(2);
    expect(shortName(tokyo).startsWith('도쿄')).toBe(true);
  });
  it('가까운 지명, 바다 한가운데는 빈 문자열', () => {
    expect(nearestName(38.07, 127.47)).toMatch(/화천군|춘천시|철원군/);
    expect(nearestName(30, 150)).toBe('');
  });
});

describe('sqmToBortle', () => {
  it('경계값', () => {
    expect(sqmToBortle(21.8)).toBe(1);
    expect(sqmToBortle(21.1)).toBe(4);
    expect(sqmToBortle(19.95)).toBe(6);
    expect(sqmToBortle(18.22)).toBe(8);
    expect(sqmToBortle(17.5)).toBe(9);
  });
});

describe('외부 검색 결과 → 내장 지명으로 바꾸기', () => {
  it('국립청소년우주센터 좌표 → 가까운 읍·면·동 (카카오 좌표를 저장하지 않음)', () => {
    const p = nearestPlace(36.7836, 127.2567)!;
    expect(p.kind).toBe(0);
    expect(shortName(p)).toMatch(/천안/);
    expect(Math.hypot(p.lat - 36.7836, p.lon - 127.2567) * 111).toBeLessThan(15);
  });
  it('바다 한가운데는 없음', () => expect(nearestPlace(33, 140)).toBeNull());
});

describe('해외 지명', () => {
  it('해외 행정구역·도시 이름, 없으면 좌표', async () => {
    const { setWorldNames, nearestName: nn, resolveName, coordName } = await import('../places');
    setWorldNames([['유타주', 3950, -11150, 0], ['솔트레이크시티', 4076, -11189, 1]]);
    expect(nn(37.07, -110.09)).toBe('유타주');
    expect(nn(40.7, -111.9)).toBe('솔트레이크시티 부근');
    expect(coordName(37.07, -110.09)).toBe('37.07°N 110.09°W');
    expect(await resolveName(-40, -150)).toBe('40.00°S 150.00°W');
  });
});

describe('바다 이름', () => {
  it('서해·동해·태평양, 육지는 바다 아님', async () => {
    const fs = await import('node:fs');
    const orig = globalThis.fetch;
    globalThis.fetch = (async (u: string) => ({ json: async () => JSON.parse(fs.readFileSync('public' + u, 'utf8')) })) as unknown as typeof fetch;
    try {
      const { resolveName, seaName } = await import('../places');
      expect(await resolveName(36, 125)).toBe('서해');
      expect(seaName(37.5, 131)).toBe('동해');
      expect(seaName(20, -150)).toBe('태평양');
      expect(seaName(37.5, 127)).toBe('');
    } finally { globalThis.fetch = orig; }
  });
});
