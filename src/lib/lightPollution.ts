/* 광해: D. Lorenz Light Pollution Atlas 2025(VIIRS 2025, Cinzano 모델)의 천정 하늘 밝기 격자 (8비트: 16 + v/42.5).
   만드는 법: tools/build_sky_lorenz.py */
import { fineSky } from './lpTiles';
type Grid = { a: Uint8Array; w: number; h: number };
let EA: Grid | null = null, W: Grid | null = null;

function loadGrid(url: string): Promise<Grid> {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = img.width; c.height = img.height;
      const x = c.getContext('2d', { willReadFrequently: true })!;
      x.drawImage(img, 0, 0);
      const d = x.getImageData(0, 0, c.width, c.height).data;
      const a = new Uint8Array(c.width * c.height);
      for (let i = 0; i < a.length; i++) a[i] = d[i * 4];
      res({ a, w: c.width, h: c.height });
    };
    img.onerror = rej;
    img.src = url;
  });
}
export async function loadSkyGrids() {
  if (!EA) [EA, W] = await Promise.all([loadGrid('/data/sky-eastasia.png'), loadGrid('/data/sky-world.png')]);
  return { ea: EA!, w: W! };
}
function sample(g: Grid, fx: number, fy: number) {
  const x = Math.max(0, Math.min(g.w - 1.001, fx)), y = Math.max(0, Math.min(g.h - 1.001, fy));
  const x0 = Math.floor(x), y0 = Math.floor(y), tx = x - x0, ty = y - y0, A = g.a, w = g.w;
  const v = A[y0 * w + x0] * (1 - tx) * (1 - ty) + A[y0 * w + x0 + 1] * tx * (1 - ty) + A[(y0 + 1) * w + x0] * (1 - tx) * ty + A[(y0 + 1) * w + x0 + 1] * tx * ty;
  return 16 + v / 42.5;
}
/** 하늘 밝기. 정밀 조각(lpTiles)을 받아 두었으면 그 값(약 0.9km), 아니면 거친 격자 */
export function skyAt(lat: number, lon: number, spread = 0): number | null {
  const f = fineSky(lat, lon, spread);
  if (f != null) return f;
  if (!EA || !W) return null;
  if (lon >= 110 && lon <= 150 && lat >= 20 && lat <= 50) return sample(EA, ((lon - 110) / 40) * EA.w - 0.5, ((50 - lat) / 30) * EA.h - 0.5);
  return sample(W, ((lon + 180) / 360) * W.w - 0.5, ((90 - lat) / 180) * W.h - 0.5);
}
export const sqmToBortle = (q: number) => (q >= 21.75 ? 1 : q >= 21.6 ? 2 : q >= 21.3 ? 3 : q >= 20.8 ? 4 : q >= 20.3 ? 5 : q >= 19.25 ? 6 : q >= 18.5 ? 7 : q >= 18.0 ? 8 : 9);
export const BORTLE_TXT: Record<number, string> = {
  1: '최상의 암흑 하늘 — 은하수가 그림자를 드리울 정도', 2: '아주 어두운 하늘 — 은하수 구조가 또렷해요', 3: '시골 하늘 — 은하수가 잘 보이고 지평선에만 불빛',
  4: '시골과 교외 사이 — 은하수가 보이지만 도시 쪽 하늘이 밝아요', 5: '교외 — 은하수가 희미하고 하늘이 회색빛', 6: '밝은 교외 — 은하수는 안 보이고 밝은 성단·행성 위주',
  7: '도시 외곽 — 하늘 전체가 밝아요. 달·행성·이중성이 좋아요', 8: '도시 — 별이 손에 꼽혀요. 달·행성 위주', 9: '대도시 한복판 — 달·행성·밝은 별만 보여요',
};

const STOPS: [number, number[]][] = [[17.5, [255, 255, 255, 235]], [18.0, [255, 122, 208, 230]], [18.5, [208, 16, 58, 225]], [19.0, [240, 74, 30, 220]], [19.5, [245, 166, 35, 215]], [20.0, [242, 226, 27, 210]], [20.5, [159, 209, 42, 200]], [20.9, [34, 168, 74, 190]], [21.3, [33, 96, 200, 170]], [21.7, [28, 31, 92, 120]], [21.95, [5, 6, 15, 0]]];
function color(q: number) {
  if (q <= STOPS[0][0]) return STOPS[0][1];
  for (let i = 1; i < STOPS.length; i++) {
    const [q1, c1] = STOPS[i];
    if (q <= q1) { const [q0, c0] = STOPS[i - 1], t = (q - q0) / (q1 - q0); return c0.map((v, k) => v + (c1[k] - v) * t); }
  }
  return STOPS[STOPS.length - 1][1];
}
/** 지구본 광해 지도용 색칠 캔버스 [동아시아, 세계] */
export function colorizedCanvases(): [HTMLCanvasElement, HTMLCanvasElement] | null {
  if (!EA || !W) return null;
  const mk = (g: Grid) => {
    const c = document.createElement('canvas'); c.width = g.w; c.height = g.h;
    const x = c.getContext('2d')!, im = x.createImageData(g.w, g.h), d = im.data, lut: number[][] = [];
    for (let v = 0; v < 256; v++) lut[v] = color(16 + v / 42.5);
    for (let i = 0; i < g.a.length; i++) { const col = lut[g.a[i]]; d[i * 4] = col[0]; d[i * 4 + 1] = col[1]; d[i * 4 + 2] = col[2]; d[i * 4 + 3] = col[3]; }
    x.putImageData(im, 0, 0);
    return c;
  };
  return [mk(EA), mk(W)];
}
