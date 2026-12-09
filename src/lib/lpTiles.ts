/* 광해 정밀 조각: D. Lorenz Light Pollution Atlas 2025 binary_tiles (작성자 허락을 받아 우리 서버에 올림).
   5°×5° 조각, 1/120°(약 0.9km) 격자 600×600. 첫 값(2바이트) 뒤로는 이웃 칸과의 차이(1바이트)로 저장:
   각 행 첫 칸은 아래 행 첫 칸에서의 차이, 나머지 칸은 왼쪽 칸에서의 차이. 남위 65°~북위 75°만 있음.
   값 x → 인공 밝기 비 LPI = 5/195·(e^(0.0195x) − 1), 하늘 밝기 = 22 − 2.5·log10(1 + LPI) */
import { create } from 'zustand';

const N = 600;
type Tile = Int16Array | 'none';
const cache = new Map<string, Tile>();
const pending = new Map<string, Promise<void>>();

/** 조각을 새로 받을 때마다 숫자가 올라감 → 화면이 다시 계산하도록 구독 */
export const useLp = create<{ ver: number }>(() => ({ ver: 0 }));

function where(lat: number, lon: number) {
  const lf = (((lon + 180) % 360) + 360) % 360, la = lat + 65;
  const tx = Math.floor(lf / 5) + 1, ty = Math.floor(la / 5) + 1;
  // 작성자 사이트와 같은 가장 가까운 격자점 (1부터)
  const ix = Math.round(120 * (lf - 5 * (tx - 1) + 1 / 240)), iy = Math.round(120 * (la - 5 * (ty - 1) + 1 / 240));
  return { key: `${tx}_${ty}`, ok: ty >= 1 && ty <= 28, c: Math.min(N, Math.max(1, ix)) - 1, r: Math.min(N, Math.max(1, iy)) - 1 };
}

/** 압축을 풀어 600×600 정수 격자로 (행 = 남→북, 열 = 서→동) */
export function decodeTile(d: Int8Array): Int16Array {
  const V = new Int16Array(N * N);
  let row0 = 128 * d[0] + d[1];
  for (let r = 0; r < N; r++) {
    if (r > 0) row0 += d[N * r + 1];
    let v = row0; V[r * N] = v;
    for (let c = 1; c < N; c++) { v += d[N * r + 1 + c]; V[r * N + c] = v; }
  }
  return V;
}

async function gunzip(buf: ArrayBuffer): Promise<ArrayBuffer> {
  const b = new Uint8Array(buf);
  if (b[0] !== 0x1f || b[1] !== 0x8b) return buf; // 서버가 이미 풀어서 보낸 경우
  return new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}

function load(key: string) {
  if (cache.has(key)) return Promise.resolve();
  let p = pending.get(key);
  if (!p) {
    p = fetch(`/lp/2025/binary_tile_${key}.dat.gz`)
      .then((r): Promise<Tile> | Tile => (r.ok ? r.arrayBuffer().then(gunzip).then(b => decodeTile(new Int8Array(b))) : 'none'))
      .then(t => {
        cache.set(key, t);
        if (cache.size > 8) cache.delete(cache.keys().next().value!); // 오래된 조각부터 비움 (조각당 약 700KB)
        useLp.setState(s => ({ ver: s.ver + 1 }));
      })
      .catch(() => {}) // 오프라인 등: 거친 격자로 계속
      .finally(() => pending.delete(key));
    pending.set(key, p);
  }
  return p;
}

/** 한 지점(또는 주변 km 반경)을 덮는 조각을 받아 둠 */
export function ensureLp(lat: number, lon: number, km = 0) {
  const dLat = km / 111, dLon = km / (111 * Math.max(0.2, Math.cos((lat * Math.PI) / 180)));
  const keys = new Set<string>();
  for (const a of [-dLat, 0, dLat]) for (const o of [-dLon, 0, dLon]) {
    const w = where(lat + a, lon + o);
    if (w.ok) keys.add(w.key);
  }
  return Promise.all([...keys].map(load));
}

const toSqm = (x: number) => 22 - 2.5 * Math.log10(1 + (5 / 195) * (Math.exp(0.0195 * x) - 1));
const toLpi = (x: number) => (5 / 195) * (Math.exp(0.0195 * x) - 1);

/** 받아 둔 조각에서 하늘 밝기(mag/arcsec²). 조각이 아직 없으면 null.
    spread > 0이면 ±spread칸 상자의 평균 밝기(선형으로 평균) — 읍·면 중심 한 점보다 그 동네 전체를 봄 */
export function fineSky(lat: number, lon: number, spread = 0): number | null {
  const w = where(lat, lon);
  if (!w.ok) return null;
  const t = cache.get(w.key);
  if (!t || t === 'none') return null;
  if (!spread) return toSqm(t[w.r * N + w.c]);
  let s = 0, n = 0;
  for (let r = Math.max(0, w.r - spread); r <= Math.min(N - 1, w.r + spread); r++)
    for (let c = Math.max(0, w.c - spread); c <= Math.min(N - 1, w.c + spread); c++) { s += toLpi(t[r * N + c]); n++; }
  return 22 - 2.5 * Math.log10(1 + s / n);
}
