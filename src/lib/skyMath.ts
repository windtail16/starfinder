/* AR 하늘 보기 계산: 휴대폰 방향 → 화면 투영. 좌표계는 지평 좌표 ENU(x 동, y 북, z 천정)
   기기 방향은 W3C DeviceOrientation(알파·베타·감마, Z-X'-Y'' 순서) 기준 */
const RAD = Math.PI / 180;
export type V3 = [number, number, number];
export type M3 = [number, number, number, number, number, number, number, number, number]; // 행 우선
export type Q = [number, number, number, number]; // x y z w

/** 고도·방위(°) → ENU 단위 벡터. 방위는 북 0°, 동 90° */
export const enu = (alt: number, az: number): V3 => {
  const a = alt * RAD, z = az * RAD, c = Math.cos(a);
  return [c * Math.sin(z), c * Math.cos(z), Math.sin(a)];
};
/** ENU 벡터 → 고도·방위 */
export const toAltAz = (v: V3) => {
  const alt = Math.asin(Math.max(-1, Math.min(1, v[2]))) / RAD;
  let az = Math.atan2(v[0], v[1]) / RAD; if (az < 0) az += 360;
  return { alt, az };
};

/** 기기 좌표 → ENU 회전 행렬 R = Rz(α)·Rx(β)·Ry(γ) · Rz(−화면 회전각)
    (알파가 절대값일 때 α=0이면 기기 위쪽이 북쪽) */
export function deviceMatrix(alpha: number, beta: number, gamma: number, screenAngle = 0): M3 {
  const a = alpha * RAD, b = beta * RAD, g = gamma * RAD, s = -screenAngle * RAD;
  const cA = Math.cos(a), sA = Math.sin(a), cB = Math.cos(b), sB = Math.sin(b), cG = Math.cos(g), sG = Math.sin(g);
  // Rz(α)Rx(β)Ry(γ)
  const m: M3 = [
    cA * cG - sA * sB * sG, -sA * cB, cA * sG + sA * sB * cG,
    sA * cG + cA * sB * sG, cA * cB, sA * sG - cA * sB * cG,
    -cB * sG, sB, cB * cG,
  ];
  if (!s) return m;
  const cS = Math.cos(s), sS = Math.sin(s); // m · Rz(s)
  return [
    m[0] * cS + m[1] * sS, -m[0] * sS + m[1] * cS, m[2],
    m[3] * cS + m[4] * sS, -m[3] * sS + m[4] * cS, m[5],
    m[6] * cS + m[7] * sS, -m[6] * sS + m[7] * cS, m[8],
  ];
}

/** 손으로 둘러보기(센서 없음): 바라보는 방위·고도 → 같은 형식의 행렬 */
export function lookMatrix(az: number, alt: number): M3 {
  // 카메라는 기기 −z 방향. 앞 f, 오른쪽 r, 위 u 를 열로 갖는 행렬: R = [r, u, −f]
  const f = enu(alt, az);
  const r: V3 = [Math.cos(az * RAD), -Math.sin(az * RAD), 0];
  const u: V3 = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
  return [r[0], u[0], -f[0], r[1], u[1], -f[1], r[2], u[2], -f[2]];
}

/** 방위 보정: 행렬을 천정 축으로 d°만큼 돌림 (나침반 오차를 손으로 맞출 때) */
export function rotateAz(m: M3, d: number): M3 {
  if (!d) return m;
  const c = Math.cos(-d * RAD), s = Math.sin(-d * RAD); // 방위가 커지는 쪽(시계 방향)으로
  return [
    c * m[0] - s * m[3], c * m[1] - s * m[4], c * m[2] - s * m[5],
    s * m[0] + c * m[3], s * m[1] + c * m[4], s * m[2] + c * m[5],
    m[6], m[7], m[8],
  ];
}

/** 카메라(기기 −z)가 향한 고도·방위 */
export const viewDir = (m: M3) => toAltAz([-m[2], -m[5], -m[8]]);

export interface Cam { m: M3; focal: number; cx: number; cy: number }
/** ENU 방향 → 화면 좌표. 뒤쪽이면 null. 기기 좌표 d = Rᵀ·v */
export function project(c: Cam, v: V3): [number, number] | null {
  const m = c.m;
  const dx = m[0] * v[0] + m[3] * v[1] + m[6] * v[2];
  const dy = m[1] * v[0] + m[4] * v[1] + m[7] * v[2];
  const dz = m[2] * v[0] + m[5] * v[1] + m[8] * v[2];
  if (dz > -0.02) return null;
  return [c.cx + (dx / -dz) * c.focal, c.cy - (dy / -dz) * c.focal];
}
/** 화면 밖 대상의 방향(화면 평면 기준 단위 벡터, 오른쪽 +x 위쪽 −y)과 시선에서 벗어난 각도 */
export function offscreen(c: Cam, v: V3) {
  const m = c.m;
  const dx = m[0] * v[0] + m[3] * v[1] + m[6] * v[2];
  const dy = m[1] * v[0] + m[4] * v[1] + m[7] * v[2];
  const dz = m[2] * v[0] + m[5] * v[1] + m[8] * v[2];
  const len = Math.hypot(dx, dy) || 1;
  return { ux: dx / len, uy: -dy / len, angle: Math.acos(Math.max(-1, Math.min(1, -dz))) / RAD };
}

/* ---- 센서 값 다듬기: 행렬 ↔ 사원수, 구면 보간 ---- */
export function m2q(m: M3): Q {
  const t = m[0] + m[4] + m[8];
  if (t > 0) { const s = Math.sqrt(t + 1) * 2; return [(m[7] - m[5]) / s, (m[2] - m[6]) / s, (m[3] - m[1]) / s, 0.25 * s]; }
  if (m[0] > m[4] && m[0] > m[8]) { const s = Math.sqrt(1 + m[0] - m[4] - m[8]) * 2; return [0.25 * s, (m[1] + m[3]) / s, (m[2] + m[6]) / s, (m[7] - m[5]) / s]; }
  if (m[4] > m[8]) { const s = Math.sqrt(1 + m[4] - m[0] - m[8]) * 2; return [(m[1] + m[3]) / s, 0.25 * s, (m[5] + m[7]) / s, (m[2] - m[6]) / s]; }
  const s = Math.sqrt(1 + m[8] - m[0] - m[4]) * 2; return [(m[2] + m[6]) / s, (m[5] + m[7]) / s, 0.25 * s, (m[3] - m[1]) / s];
}
export function q2m([x, y, z, w]: Q): M3 {
  return [
    1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w),
    2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w),
    2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y),
  ];
}
export function slerp(a: Q, b: Q, t: number): Q {
  let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
  const bb: Q = d < 0 ? [-b[0], -b[1], -b[2], -b[3]] : b; d = Math.abs(d);
  if (d > 0.9995) { const r: Q = [a[0] + (bb[0] - a[0]) * t, a[1] + (bb[1] - a[1]) * t, a[2] + (bb[2] - a[2]) * t, a[3] + (bb[3] - a[3]) * t]; const l = Math.hypot(...r); return r.map(v => v / l) as Q; }
  const th = Math.acos(d), s = Math.sin(th), k0 = Math.sin((1 - t) * th) / s, k1 = Math.sin(t * th) / s;
  return [a[0] * k0 + bb[0] * k1, a[1] * k0 + bb[1] * k1, a[2] * k0 + bb[2] * k1, a[3] * k0 + bb[3] * k1];
}

/** 원형 평균용: 각도 차이를 −180~180으로 */
export const wrap180 = (d: number) => ((d + 540) % 360) - 180;

/** 별 색(B−V) → 화면 색 */
export function bvColor(bv: number) {
  const t = Math.max(-0.4, Math.min(2, bv));
  if (t < 0) return '#aac4ff';
  if (t < 0.4) return '#dfe8ff';
  if (t < 0.8) return '#fff6e6';
  if (t < 1.4) return '#ffd8a8';
  return '#ffb27a';
}
