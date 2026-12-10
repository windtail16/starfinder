/* 지구본 좌표: 위경도 ↔ 3D 단위 구 위의 점 (three.js 좌표계, 텍스처 경도 원점에 맞춤) */
import * as THREE from 'three';

export const RAD = Math.PI / 180;
/** 밤 사진을 받기 전 자리표시용 1×1 검정 텍스처 */
export const blackTex = () => { const t = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); t.needsUpdate = true; return t; };

export const ll2v = (lat: number, lon: number, r = 1) => {
  const ph = (lon + 180) * RAD, th = (90 - lat) * RAD;
  return new THREE.Vector3(-Math.cos(ph) * Math.sin(th) * r, Math.cos(th) * r, Math.sin(ph) * Math.sin(th) * r);
};
export const v2ll = (p: THREE.Vector3): [number, number] => {
  const n = p.clone().normalize();
  let lon = Math.atan2(n.z, -n.x) / RAD - 180;
  if (lon < -180) lon += 360;
  return [Math.asin(n.y) / RAD, lon];
};
