/* 지구본 이름표: 나라·행정구역·도시 이름과 추천 관측지 이름을 화면에 겹치지 않게 놓기.
   이름 수가 많아서 뒤편·화면 밖은 계산 전에 거르고, 중요한 것(나라 > 행정구역 > 도시)부터 자리를 차지함 */
import * as THREE from 'three';
import type { Place } from '../types';

export type NameLabel = { text: string; tier: number; v: THREE.Vector3; n: THREE.Vector3; el: HTMLSpanElement | null; w: number };
/** 이름표 폭 추정(px): 한글 등 전각은 넓게, 라틴 문자는 좁게 */
export const nameW = (t: string, tier: number) => { let w = 0; for (const ch of t) w += ch.charCodeAt(0) > 0x2e80 ? 1 : 0.58; return Math.ceil(w * (tier === 0 ? 14 : tier === 1 ? 12 : tier === 3 ? 14.5 : 11)) + 6; };
/** 이름 단계: 3=국가, 0=행정구역(시·도/주·성), 1=주요 도시·시군구, 2=기타. 겹칠 때 남는 순서 */
export const PRI: Record<number, number> = { 3: 0, 0: 1, 1: 2, 2: 3 };
export const byPri = (a: { tier: number }, b: { tier: number }) => PRI[a.tier] - PRI[b.tier];
export type PresetLabel = { name: string; el: HTMLSpanElement; v: THREE.Vector3; sx: number; sy: number };

/** 한국 시·도, 시·군·구 이름표 자리(행정구역 중심). 광역시는 시청 자리, 도는 소속 시군 평균 */
export function koreanNameSeeds(places: Place[]) {
  const SIDO_NAME: Record<string, string> = { 서울: '서울', 부산: '부산', 대구: '대구', 인천: '인천', 광주: '광주', 대전: '대전', 울산: '울산', 세종: '세종', 경기: '경기도', 강원: '강원도', 충북: '충청북도', 충남: '충청남도', 전북: '전라북도', 전남: '전라남도', 경북: '경상북도', 경남: '경상남도', 제주: '제주도' };
  const METRO = new Set(['서울', '부산', '대구', '인천', '광주', '대전', '울산']);
  const metroPos: Record<string, [number, number]> = { 서울: [37.5665, 126.978], 부산: [35.1796, 129.0756], 대구: [35.8714, 128.6014], 인천: [37.4563, 126.7052], 광주: [35.1595, 126.8526], 대전: [36.3504, 127.3845], 울산: [35.5384, 129.3114], 세종: [36.48, 127.289] };
  const sg = places.filter(p => p.kind === 1);
  const acc: Record<string, [number, number, number]> = {};
  const raw: { text: string; lat: number; lon: number; tier: number }[] = [];
  for (const p of sg) {
    const t = p.label.split(' '), sido = t[0];
    if (t.length === 2 && !METRO.has(sido)) { const a = (acc[sido] ??= [0, 0, 0]); a[0] += p.lat; a[1] += p.lon; a[2]++; }
    if (sido === '세종') continue;
    const parentCity = t.length === 2 && sg.some(q => q.label.startsWith(p.label + ' '));
    if (parentCity || (t.length === 2 && !METRO.has(sido))) raw.push({ text: t[t.length - 1], lat: p.lat, lon: p.lon, tier: 1 });
    else if (t.length === 3 || METRO.has(sido)) raw.push({ text: t[t.length - 1], lat: p.lat, lon: p.lon, tier: 2 });
  }
  for (const k in SIDO_NAME) {
    const pos = metroPos[k] ?? (acc[k] && [acc[k][0] / acc[k][2], acc[k][1] / acc[k][2]]);
    if (pos) raw.push({ text: SIDO_NAME[k], lat: pos[0], lon: pos[1], tier: 0 });
  }
  return raw;
}

/** 겹침 검사: 이미 놓인 상자와 겹치지 않으면 자리를 잡고 true */
export function packer() {
  const taken: number[][] = [];
  return (x: number, y: number, bw: number, bh: number) => {
    for (const r of taken) if (x < r[0] + r[2] && x + bw > r[0] && y < r[1] + r[3] && y + bh > r[1]) return false;
    taken.push([x, y, bw, bh]); return true;
  };
}
/** 3D 점 → 화면 픽셀 */
export const toScreenOf = (cam: THREE.Camera, w: number, h: number) => { const tmp = new THREE.Vector3(); return (v: THREE.Vector3) => { tmp.copy(v).project(cam); return [((tmp.x + 1) / 2) * w, ((1 - tmp.y) / 2) * h]; }; };
/** 거리(지구 반지름 1 기준)에 따라 보일 이름 단계 [행정구역, 도시·시군구, 기타, 나라] */
export const tierOn = (dist: number) => [dist < 2.7 && dist > 1.32, dist < 1.62, dist < 1.24, dist > 1.75];
/** 지구 가장자리(약 65° 밖) 글자는 숨겨 잡음 줄이기, 확대할수록 가운데 근처만 */
export const facingMin = (dist: number) => 0.42 + Math.max(0, 2.4 - dist) * 0.2;

interface PlaceArgs { cam: THREE.Camera; w: number; h: number; dist: number; camDir: THREE.Vector3; mk: number[] | null; site: string; presets: PresetLabel[]; names: NameLabel[]; host: HTMLElement }
/** 이번 프레임의 이름표 위치를 정해 DOM에 반영. 글자 폭을 다시 재야 하면 true(다음 프레임에 재배치) */
export function placeLabels({ cam, w, h, dist, camDir, mk, site, presets, names, host }: PlaceArgs): boolean {
  let again = false;
  const free = packer();
  const toScreen = toScreenOf(cam, w, h);
  // 관측지 표시 자리(mk)는 비워 두되, 나라 이름은 예외(나라 이름이 가려지지 않게)
  for (const L of presets) {
    if (dist >= 2.1 || L.v.clone().normalize().dot(camDir) < 0.15 || L.name === site) { L.el.hidden = true; L.sx = -1e4; continue; }
    const [px, py] = toScreen(L.v);
    L.sx = px; L.sy = py;
    const lw = L.name.length * 11 + 12, onMk = mk && px - 6 < mk[0] + mk[2] && px - 6 + lw > mk[0] && py - 8 < mk[1] + mk[3] && py + 8 > mk[1];
    if (onMk || !free(px - 6, py - 8, lw, 16)) { L.el.hidden = true; continue; }
    L.el.hidden = false; L.el.style.transform = `translate(${px.toFixed(1)}px,${py.toFixed(1)}px)`;
  }
  // 이름 수가 많으므로: 뒤편·화면 밖은 계산 전에 거르고, 화면에 충분히 놓이면 멈춤. 글자 요소는 처음 보일 때 만듦
  const on = tierOn(dist), facing = facingMin(dist);
  let placed = 0;
  for (const n of names) {
    const show = placed < 140 && on[n.tier] && n.n.dot(camDir) >= facing;
    let ok = false, px = 0, py = 0;
    if (show) {
      const [cx, cy] = toScreen(n.v);
      px = cx - n.w / 2; py = cy - 8;
      const hitMk = mk && n.tier !== 3 && px < mk[0] + mk[2] && px + n.w > mk[0] && py < mk[1] + mk[3] && py + 16 > mk[1];
      ok = !hitMk && px >= 4 && py >= 4 && px + n.w <= w - 4 && py <= h - 36 && free(px, py, n.w, 16);
    }
    if (!ok) { if (n.el) n.el.hidden = true; continue; }
    if (!n.el) {
      n.el = document.createElement('span');
      n.el.className = 'gname t' + n.tier; n.el.textContent = n.text;
      host.appendChild(n.el);
      // 실제 폭으로 다시 잼(인앱 브라우저 글자 크기 설정 등으로 추정과 다를 수 있음). 이번 자리가 겹치면 다음 프레임에 재배치
      const real = n.el.offsetWidth + 4;
      if (real > n.w + 2) { n.w = real; n.el.hidden = true; again = true; continue; }
    }
    placed++;
    n.el.hidden = false; n.el.style.transform = `translate(${px.toFixed(1)}px,${py.toFixed(1)}px)`;
  }
  return again;
}
