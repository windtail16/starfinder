import { useStore } from '../store';
import { useEffect, useRef, useState } from 'react';
import { track } from '../lib/engine';
import { CON, TYPE_KO, dispName, fmtTime, localHour, subName } from '../lib/format';
import { Ic } from './Icons';
import { Lv } from './common';
import { MyHistory } from './LogBits';
import { go } from '../route';
import type { EvalResult, Night, Cloud } from '../lib/types';

function Chart({ n, r, minAlt, cloudAt }: { n: Night; r: EvalResult; minAlt: number; cloudAt?: (ms: number) => Cloud | null }) {
  const ref = useRef<SVGSVGElement>(null);
  const [W, setW] = useState(0);
  useEffect(() => { const ro = new ResizeObserver(([e]) => setW(e.contentRect.width)); if (ref.current) ro.observe(ref.current); return () => ro.disconnect(); }, []);
  const H = 220, L = 30, R = 8, T = 10, B = 24, tz = n.tzMin;
  const t0 = n.grid[0].ms, t1 = n.grid[n.grid.length - 1].ms;
  const x = (ms: number) => L + ((ms - t0) / (t1 - t0)) * (W - L - R);
  const y = (a: number) => T + ((90 - Math.max(0, Math.min(90, a))) / 90) * (H - T - B);
  const tr = track(n, r);
  const path = (pts: { ms: number; alt: number }[]) => pts.map((p, i) => (i ? 'L' : 'M') + x(p.ms).toFixed(1) + ',' + y(p.alt).toFixed(1)).join('');
  const hours: number[] = [];
  const f = new Date(t0 + tz * 60000); f.setUTCMinutes(0, 0, 0);
  for (let ms = f.getTime() - tz * 60000 + 3600e3; ms < t1; ms += 3600e3) hours.push(ms);
  const every = W < 360 ? 3 : 2;
  return (
    <div className="fig chart">
      <svg ref={ref} role="img" aria-label="밤 동안의 고도 변화 그래프">
        {W > 0 && <>
          {n.grid.slice(0, -1).map((g, i) => {
            const op = g.sunAlt < -18 ? 0 : g.sunAlt < -12 ? 0.08 : g.sunAlt < -6 ? 0.16 : 0.26;
            const c = cloudAt?.(g.ms);
            return <g key={i}>
              {op > 0 && <rect x={x(g.ms)} y={T} width={x(n.grid[i + 1].ms) - x(g.ms) + 0.5} height={H - T - B} fill="#6d7fd8" opacity={op} />}
              {c && c.eff > 0.15 && <rect x={x(g.ms)} y={T} width={x(n.grid[i + 1].ms) - x(g.ms) + 0.5} height="8" fill="#dfe6ff" opacity={(c.eff * 0.8).toFixed(2)} />}
            </g>;
          })}
          {[0, 30, 60, 90].map(a => <g key={a}><line x1={L} x2={W - R} y1={y(a)} y2={y(a)} stroke="#fff" strokeOpacity={a === 0 ? 0.25 : 0.07} /><text x={L - 6} y={y(a) + 4} fill="#9aa3c4" fontSize="11" textAnchor="end">{a}°</text></g>)}
          <line x1={L} x2={W - R} y1={y(minAlt)} y2={y(minAlt)} stroke="#ff7a66" strokeDasharray="4 4" strokeOpacity=".7" />
          {r.o.t !== 'moon' && <path d={path(n.grid.map(g => ({ ms: g.ms, alt: g.moonAlt })))} fill="none" stroke="#f3efe0" strokeWidth="1.5" strokeDasharray="2 4" opacity=".7" />}
          <path d={path(tr)} fill="none" stroke="#9fd8ff" strokeWidth="2.5" />
          <circle cx={x(r.best.ms)} cy={y(r.best.alt)} r="5" fill="#ff7a66" />
          {hours.map(ms => localHour(ms, tz) % every ? null : <text key={ms} x={x(ms)} y={H - 6} fill="#9aa3c4" fontSize="11" textAnchor="middle">{localHour(ms, tz)}시</text>)}
          <text x={W - R} y={T + 22} fill="#9aa3c4" fontSize="11" textAnchor="end">{r.o.t !== 'moon' ? '점선: 달 · ' : ''}빨간 점선: 최소 고도{cloudAt ? ' · 위 띠: 구름' : ''}</text>
        </>}
      </svg>
    </div>
  );
}

export function Detail({ r, n, minAlt, cloudAt }: { r: EvalResult | null; n: Night; minAlt: number; cloudAt?: (ms: number) => Cloud | null }) {
  if (!r) return <aside className="detail isEmpty"><p className="empty">목록에서 천체를 고르면 밤새 고도 변화와 관측 요령이 여기 나와요.</p></aside>;
  const o = r.o, tz = n.tzMin;
  const gear = useStore.getState().gear;
  const moved = r.idealBest.ms !== r.best.ms;
  const facts: [string, React.ReactNode][] = [
    ['난이도', <Lv c={r.cls} />],
    ['가장 좋은 때', `${fmtTime(r.best.ms, tz)} · ${r.dir}쪽 하늘 고도 ${Math.round(r.best.alt)}°`],
    ['보이는 시간', `${fmtTime(r.first, tz)} – ${fmtTime(r.last, tz)}`],
    [gear === 'scope' ? '아이피스' : '보는 법', r.eyepiece],
    ['밝기', o.t === 'moon' ? `${Math.round(n.moonFrac * 100)}% 밝은 면` : `${o.mag.toFixed(1)}등급`],
  ];
  if (r.best.cloud != null) facts.splice(2, 0, ['그 시각 구름', `${Math.round(r.best.cloud * 100)}%${moved ? ` (구름이 적은 시간으로 옮겼어요. 하늘만 보면 ${fmtTime(r.idealBest.ms, tz)}가 최적)` : ''}`]);
  if (o.size) facts.push(['크기', `${o.size}′${o.w && o.w !== o.size ? ' × ' + o.w + '′' : ''} (보름달 지름 약 30′)`]);
  if (o.con) facts.push(['별자리', CON[o.con] ? CON[o.con] + '자리' : o.con]);
  return (
    <aside className="detail" id="detail">
      <div className="row" style={{ gap: 10 }}><Ic t={o.t} size={36} /><div><h3>{dispName(o)}</h3><div className="small mute">{TYPE_KO[o.t]}{subName(o) ? ' · ' + subName(o) : ''}</div></div></div>
      <p style={{ margin: '12px 0 0' }}>{r.look}</p>
      <button className="chip skyFind" onClick={() => go(`/sky/${encodeURIComponent(o.id)}`)}>✦ 하늘에서 찾기</button>
      <MyHistory objectId={o.id} />
      <Chart n={n} r={r} minAlt={minAlt} cloudAt={cloudAt} />
      <dl className="facts">{facts.map(([k, v]) => <div key={k} style={{ display: 'contents' }}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
    </aside>
  );
}
