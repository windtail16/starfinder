/* 지구본 배경·선 만들기: 별(적경·적위 → 하늘 구), 경계선(위경도 선 → 구 위 선분) */
import * as THREE from 'three';
import { ll2v } from './geo';

/** 별 목록 [적경°, 적위°, 등급, B−V] → 하늘 구(반지름 70)의 점. 밝을수록 크게, B−V로 색 */
export function starPoints(list: [number, number, number, number][], pixelRatio: number) {
  const pos = new Float32Array(list.length * 3), col = new Float32Array(list.length * 3), size = new Float32Array(list.length);
  const bvRGB = (bv: number) => {
    const t = Math.max(-0.4, Math.min(2.0, bv));
    return t < 0 ? [0.62, 0.72, 1] : t < 0.4 ? [0.8 + t * 0.5, 0.85 + t * 0.3, 1] : t < 0.8 ? [1, 0.96 - (t - 0.4) * 0.2, 0.9 - (t - 0.4) * 0.6] : t < 1.4 ? [1, 0.88 - (t - 0.8) * 0.35, 0.66 - (t - 0.8) * 0.5] : [1, 0.66, 0.38];
  };
  list.forEach(([ra, dec, mag, bv], i) => {
    const v = ll2v(dec, ra > 180 ? ra - 360 : ra, 70);
    pos.set([v.x, v.y, v.z], i * 3); col.set(bvRGB(bv), i * 3); size[i] = Math.max(1.3, (6.6 - mag) * 1.15);
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('size', new THREE.BufferAttribute(size, 1));
  return new THREE.Points(geo, new THREE.ShaderMaterial({
    uniforms: { pr: { value: pixelRatio } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'attribute float size; attribute vec3 color; varying vec3 vC; varying float vS; uniform float pr; void main(){ vC = color; vS = size; gl_PointSize = size * pr; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec3 vC; varying float vS; void main(){ vec2 d = gl_PointCoord - 0.5; float a = smoothstep(1.0, 0.0, length(d) * 2.0); a = pow(a, 1.6) * clamp(vS / 4.0, 0.35, 1.0); gl_FragColor = vec4(vC * a, a); }',
  }));
}

/** 위경도 선들 → 반지름 r 구 위의 선분(LineSegments용). skip이면 그 구간은 뺌 */
export function lineSegs(coords: number[][][], r: number, skip?: (lo: number, la: number) => boolean) {
    const pts: THREE.Vector3[] = [];
    for (const line of coords) for (let i = 1; i < line.length; i++) {
      const [lo0, la0] = line[i - 1], [lo1, la1] = line[i];
      if (skip && skip((lo0 + lo1) / 2, (la0 + la1) / 2)) continue;
      pts.push(ll2v(la0, lo0, r), ll2v(la1, lo1, r));
    }
    return new THREE.BufferGeometry().setFromPoints(pts);
}
