import { describe, it, expect } from 'vitest';
import { deviceMatrix, lookMatrix, viewDir, project, offscreen, enu, rotateAz, m2q, q2m, slerp, type M3 } from '../skyMath';

const close = (a: number, b: number, e = 0.5) => expect(Math.abs(((a - b + 540) % 360) - 180)).toBeLessThan(e);

describe('AR 하늘 보기 계산', () => {
  it('휴대폰을 세워(β=90) 북쪽을 보면 카메라는 북쪽 지평선', () => {
    const v = viewDir(deviceMatrix(0, 90, 0));
    close(v.az, 0); expect(Math.abs(v.alt)).toBeLessThan(0.5);
  });
  it('α=90이면 기기 위쪽이 서쪽(방위 270)으로 — 알파는 반시계 방향', () => {
    const v = viewDir(deviceMatrix(90, 90, 0));
    close(v.az, 270);
  });
  it('더 젖히면(β=135) 고도 45°, 바닥에 눕히면(β=0) 카메라는 땅(−90°)', () => {
    expect(viewDir(deviceMatrix(0, 135, 0)).alt).toBeCloseTo(45, 0);
    expect(viewDir(deviceMatrix(0, 0, 0)).alt).toBeCloseTo(-90, 0);
  });
  it('가로 화면(회전각 90)에서도 카메라 방향은 그대로', () => {
    const a = viewDir(deviceMatrix(30, 100, 0)), b = viewDir(deviceMatrix(30, 100, 0, 90));
    close(a.az, b.az); expect(a.alt).toBeCloseTo(b.alt, 3);
  });
  it('손으로 둘러보기 행렬: 바라보는 방위·고도가 그대로', () => {
    for (const [az, alt] of [[0, 0], [123, 30], [250, 70]]) {
      const v = viewDir(lookMatrix(az, alt)); close(v.az, az); expect(v.alt).toBeCloseTo(alt, 3);
    }
  });
  it('화면 투영: 시선 중앙은 화면 가운데, 오른쪽(동쪽)은 오른쪽, 위쪽은 위로', () => {
    const cam = { m: lookMatrix(0, 20), focal: 500, cx: 200, cy: 400 };
    const c = project(cam, enu(20, 0))!; expect(c[0]).toBeCloseTo(200, 3); expect(c[1]).toBeCloseTo(400, 3);
    expect(project(cam, enu(20, 10))![0]).toBeGreaterThan(200);
    expect(project(cam, enu(30, 0))![1]).toBeLessThan(400);
    expect(project(cam, enu(20, 180))).toBeNull(); // 등 뒤
  });
  it('화면 밖 대상: 화살표 방향과 벗어난 각도', () => {
    const cam = { m: lookMatrix(0, 20), focal: 500, cx: 200, cy: 400 };
    const o = offscreen(cam, enu(20, 90));
    expect(o.ux).toBeGreaterThan(0.9); expect(o.angle).toBeCloseTo(Math.acos(Math.sin(20 * Math.PI / 180) ** 2) * 180 / Math.PI, 0); // 고도 같은 두 방향: cos = sin²20°
  });
  it('방위 보정: +10°면 같은 자세에서 시선 방위가 10° 늘어남', () => {
    close(viewDir(rotateAz(lookMatrix(40, 25), 10)).az, 50);
    expect(viewDir(rotateAz(lookMatrix(40, 25), 10)).alt).toBeCloseTo(25, 3);
  });
  it('사원수 변환·보간이 회전을 보존', () => {
    const m = deviceMatrix(47, 112, -20);
    const back = q2m(m2q(m));
    m.forEach((v, i) => expect(back[i]).toBeCloseTo(v, 6));
    const mid = viewDir(q2m(slerp(m2q(lookMatrix(0, 10)), m2q(lookMatrix(40, 10)), 0.5)) as M3);
    close(mid.az, 20, 1);
  });
});
