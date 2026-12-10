/* AR 하늘 보기의 그리기: 계산된 장면을 캔버스에 그림 (땅·방위·별자리·별·천체·이름표·대상 화살표) */
import { enu, viewDir, project, offscreen, type Cam, type V3 } from './skyMath';
import type { Body, SkyScene } from './skyScene';

const DIRS = ['북', '북동', '동', '남동', '남', '남서', '서', '북서'];

export interface DrawOpts { W: number; H: number; cam: Cam; sky: SkyScene; fov: number; camLive: boolean; targetId?: string; target?: Body }
/** 그린 뒤 결과: 대상이 화면 밖이면 화살표 방향, again이면 다음 프레임도 그려야 함(깜빡임·화살표) */
export function drawSky(g: CanvasRenderingContext2D, { W, H, cam, sky, fov, camLive, targetId, target }: DrawOpts): { off: { ang: number; dir: string } | null; again: boolean } {
  let again = false;
  const m = cam.m;
  const P = (v: V3) => project(cam, v);
  // 배경
  if (camLive) g.clearRect(0, 0, W, H); else { g.fillStyle = '#04060f'; g.fillRect(0, 0, W, H); }
  // 카메라 위에서는 글자에 그림자를 줘 잘 보이게
  g.shadowColor = camLive ? 'rgba(0,0,0,.9)' : 'transparent'; g.shadowBlur = camLive ? 4 : 0;
  // 땅(지평선 아래)
  g.strokeStyle = 'rgba(120,200,140,.55)'; g.lineWidth = 1.5; g.beginPath();
  let pen = false;
  for (let az = 0; az <= 360; az += 2) { const p = P(enu(0, az)); if (!p) { pen = false; continue; } if (!pen) { g.moveTo(p[0], p[1]); pen = true; } else g.lineTo(p[0], p[1]); }
  g.stroke();
  const nadir = P(enu(-90, 0));
  if (!camLive && (nadir || viewDir(m).alt < 10)) { // 아래를 볼 때 땅을 옅게 칠함
    g.fillStyle = 'rgba(20,40,28,.35)';
    g.beginPath(); pen = false;
    for (let az = 0; az <= 360; az += 2) { const p = P(enu(0, az)); if (!p) continue; if (!pen) { g.moveTo(p[0], p[1]); pen = true; } else g.lineTo(p[0], p[1]); }
    if (pen) { g.lineTo(W + 50, H + 50); g.lineTo(-50, H + 50); g.closePath(); g.fill(); }
  }
  // 방위 글자
  g.font = '600 14px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'top';
  DIRS.forEach((d, i) => { const p = P(enu(0, i * 45)); if (p) { g.fillStyle = i % 2 ? 'rgba(170,220,180,.7)' : '#bfeec9'; g.fillText(d, p[0], p[1] + 4); } });
  // 별자리 선
  g.strokeStyle = 'rgba(120,150,230,.38)'; g.lineWidth = 1;
  for (const l of sky.lines) { g.beginPath(); let on = false; for (const v of l) { const p = P(v); if (!p) { on = false; continue; } if (!on) { g.moveTo(p[0], p[1]); on = true; } else g.lineTo(p[0], p[1]); } g.stroke(); }
  // 별 (확대할수록 어두운 별까지)
  const limit = Math.min(6, 4.2 + (62 - fov) / 18);
  for (const s of sky.star) {
    if (s.mag > limit || s.alt < -2) continue;
    const p = P(s.v); if (!p || p[0] < -5 || p[0] > W + 5 || p[1] < -5 || p[1] > H + 5) continue;
    const r = Math.max(0.6, (limit + 0.8 - s.mag) * 0.75);
    g.fillStyle = s.col; g.beginPath(); g.arc(p[0], p[1], r, 0, 7); g.fill();
  }
  // 이름표: 모아 두었다가 중요한 것부터, 겹치면 생략 (대상 > 달·행성 > 오늘의 대상 > 별자리)
  const labels: { t: string; x: number; y: number; font: string; col: string; pri: number }[] = [];
  for (const c of sky.cnames) { if (c.alt < 0 || (fov > 75 && c.rank > 1)) continue; const p = P(c.v); if (p) labels.push({ t: c.nm, x: p[0], y: p[1], font: '12px system-ui, sans-serif', col: 'rgba(150,175,240,.75)', pri: 4 }); }
  // 오늘의 대상(딥스카이)·행성·달
  for (const b of sky.bodies) {
    const p = P(b.v); if (!p) continue;
    const isT = b.id === targetId;
    if (b.kind === 'moon') {
      g.fillStyle = '#e9e4cf'; g.beginPath(); g.arc(p[0], p[1], 9, 0, 7); g.fill();
      labels.push({ t: `달 ${Math.round((b.frac ?? 0) * 100)}%`, x: p[0], y: p[1] + 20, font: '600 13px system-ui, sans-serif', col: '#ffe9a8', pri: isT ? 0 : 1 });
    } else if (b.kind === 'planet') {
      g.fillStyle = '#ffd27a'; g.beginPath(); g.arc(p[0], p[1], 4.5, 0, 7); g.fill();
      labels.push({ t: b.name, x: p[0], y: p[1] + 15, font: '600 13px system-ui, sans-serif', col: '#ffd27a', pri: isT ? 0 : 1 });
    } else {
      g.strokeStyle = isT ? '#ff7a66' : 'rgba(120,230,200,.8)'; g.lineWidth = 1.5;
      g.beginPath(); g.arc(p[0], p[1], 6, 0, 7); g.stroke();
      labels.push({ t: b.name, x: p[0], y: p[1] + (isT ? 30 : 15), font: isT ? '600 14px system-ui, sans-serif' : '12px system-ui, sans-serif', col: isT ? '#ffb4a6' : 'rgba(150,240,215,.9)', pri: isT ? 0 : 2 });
    }
    if (isT) { // 대상 강조: 깜빡이는 큰 고리
      const r = 22 + 4 * Math.sin(performance.now() / 250);
      g.strokeStyle = '#ff7a66'; g.lineWidth = 2.5; g.beginPath(); g.arc(p[0], p[1], r, 0, 7); g.stroke();
      again = true;
    }
  }
  labels.sort((a, b) => a.pri - b.pri);
  const taken: [number, number, number, number][] = [];
  g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const l of labels) {
    g.font = l.font; const w = g.measureText(l.t).width + 6, x0 = l.x - w / 2, y0 = l.y - 9;
    if (taken.some(([x, y, ww, hh]) => x0 < x + ww && x0 + w > x && y0 < y + hh && y0 + 18 > y)) continue;
    taken.push([x0, y0, w, 18]); g.fillStyle = l.col; g.fillText(l.t, l.x, l.y);
  }
  // 대상이 화면 밖이면 가장자리 화살표
  let off: { ang: number; dir: string } | null = null;
  if (target) {
    const p = P(target.v);
    const inView = p && p[0] > 20 && p[0] < W - 20 && p[1] > 80 && p[1] < H - 120;
    if (!inView) {
      const o = offscreen(cam, target.v);
      const R = Math.min(W, H) / 2 - 46, ax = W / 2 + o.ux * R, ay = H / 2 + o.uy * R;
      const ang = Math.atan2(o.uy, o.ux);
      g.save(); g.translate(ax, ay); g.rotate(ang);
      g.fillStyle = '#ff7a66'; g.beginPath(); g.moveTo(22, 0); g.lineTo(-10, -14); g.lineTo(-4, 0); g.lineTo(-10, 14); g.closePath(); g.fill();
      g.restore();
      const hor = Math.abs(o.ux) > Math.abs(o.uy) ? (o.ux > 0 ? '오른쪽' : '왼쪽') : (o.uy > 0 ? '아래' : '위');
      off = { ang: Math.round(o.angle), dir: hor };
      again = true;
    }
  }
  return { off, again };
}
