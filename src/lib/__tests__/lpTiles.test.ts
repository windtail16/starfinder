import { describe, it, expect } from 'vitest';
import { gunzipSync } from 'node:zlib';
import { readFileSync } from 'node:fs';
import { decodeTile } from '../lpTiles';

// 작성자 사이트(overlay/dark.html getInfoFromLonLat)와 같은 방식으로 한 점을 계산해 전체 복원과 비교
function reference(d: Int8Array, ix: number, iy: number) {
  let v = 128 * d[0] + d[1];
  for (let i = 1; i < iy; i++) v += d[600 * i + 1];
  for (let i = 1; i < ix; i++) v += d[600 * (iy - 1) + 1 + i];
  return v;
}
const sqm = (x: number) => 22 - 2.5 * Math.log10(1 + (5 / 195) * (Math.exp(0.0195 * x) - 1));

describe('광해 정밀 조각', () => {
  const raw = new Int8Array(gunzipSync(readFileSync('public/lp/2025/binary_tile_62_21.dat.gz')).buffer.slice(0));
  const V = decodeTile(raw);
  it('작성자 계산과 같은 값', () => {
    for (const [ix, iy] of [[1, 1], [600, 1], [1, 600], [355, 307], [600, 600], [123, 456]]) expect(V[(iy - 1) * 600 + ix - 1]).toBe(reference(raw, ix, iy));
  });
  it('서울 시청은 파주 운정보다 밝고, 둘 다 도시 하늘', () => {
    const at = (lat: number, lon: number) => {
      const ix = Math.round(120 * ((lon + 180) - 305 + 1 / 240)), iy = Math.round(120 * ((lat + 65) - 100 + 1 / 240));
      return sqm(V[(iy - 1) * 600 + ix - 1]);
    };
    const seoul = at(37.566, 126.978), paju = at(37.72, 126.75);
    expect(seoul).toBeLessThan(paju);
    expect(seoul).toBeGreaterThan(16.5); expect(paju).toBeLessThan(19);
  });
});
