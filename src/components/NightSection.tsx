import { SectionHead } from './SectionHead';
import { useEffect, useRef, useState } from 'react';
import { fmtTime, localHour, phaseName, nightLabel, nightOf } from '../lib/format';
import { LEAD_TXT, modelNames, nightWx } from '../lib/weather';
import { useStore } from '../store';
import { HoverTip, useHoverX } from './HoverTip';
import type { Night, EvalResult, Cloud } from '../lib/types';
import type { WeatherState } from '../hooks';
import { Sk } from './Skeleton';
import { FIG, band, wrap } from './ui/cls';
import { cn } from '../lib/cn';

function useWidth<T extends Element>() {
  const ref = useRef<T>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

const skyCol = (a: number) => (a > -6 ? '#3c4a8a' : a > -12 ? '#25306a' : a > -18 ? '#161d48' : '#05071a');

/** 일몰~일출 띠: 어둠 정도, 구름(시간별), 달 */
function Timeline({ n, cloudAt, wxLoading }: { n: Night; cloudAt?: (ms: number) => Cloud | null; wxLoading?: boolean }) {
  const [ref, W] = useWidth<SVGSVGElement>();
  const g = n.grid, t0 = g[0].ms, t1 = g[g.length - 1].ms, tz = n.tzMin;
  const showCloud = !!cloudAt || !!wxLoading;
  const H = showCloud ? 150 : 118;
  const x = (ms: number) => 8 + ((ms - t0) / (t1 - t0)) * (W - 16);
  const runs: { a: number; b: number }[] = [];
  let run: { a: number; b: number } | null = null;
  for (const p of g) {
    if (p.moonAlt > 0) { if (!run) run = { a: p.ms, b: p.ms }; run.b = p.ms; } else if (run) { runs.push(run); run = null; }
  }
  if (run) runs.push(run);
  const hours: number[] = [];
  const f = new Date(t0 + tz * 60000); f.setUTCMinutes(0, 0, 0);
  for (let ms = f.getTime() - tz * 60000 + 3600e3; ms < t1; ms += 3600e3) hours.push(ms);
  const step = W < 520 ? 2 : 1;
  const yMoon = showCloud ? 94 : 62, yLbl = yMoon + 26, yHour = H - 8;
  const [hx, hov] = useHoverX();
  let tip: string[] | null = null;
  if (hx != null && W > 0 && hx >= 8 && hx <= W - 8) {
    const ms = t0 + ((hx - 8) / (W - 16)) * (t1 - t0);
    const p = g.reduce((a, q) => (Math.abs(q.ms - ms) < Math.abs(a.ms - ms) ? q : a), g[0]);
    const c = cloudAt?.(p.ms);
    tip = [fmtTime(p.ms, tz), p.sunAlt < -18 ? '완전한 어둠' : p.sunAlt < -12 ? '거의 어두움' : p.sunAlt < -6 ? '박명' : '해 질 무렵', ...(c ? [`구름 ${Math.round(c.total)}%`] : []), p.moonAlt > 0 ? `달 떠 있음 (고도 ${Math.round(p.moonAlt)}°)` : '달 없음'];
  }
  return (
    <div className={FIG} style={{ height: H, marginTop: 12 }}>
      <svg ref={ref} role="img" aria-label="일몰부터 일출까지 하늘의 어둠, 구름, 달이 떠 있는 시간" {...hov}>
        {W > 0 && <>
          <defs><linearGradient id="sky" x1="0" x2="1">{g.map((p, i) => <stop key={i} offset={(i / (g.length - 1)).toFixed(4)} stopColor={skyCol(p.sunAlt)} />)}</linearGradient></defs>
          <rect x="8" y="10" width={W - 16} height="44" rx="10" fill="url(#sky)" />
          {hours.map(ms => localHour(ms, tz) % step ? null : <line key={ms} x1={x(ms)} x2={x(ms)} y1="10" y2="54" stroke="#fff" strokeOpacity=".08" />)}
          {cloudAt && <>
            {hours.concat([t0]).map(ms => {
              const c = cloudAt(ms); if (!c) return null;
              const a = Math.max(t0, ms - 1800e3), b = Math.min(t1, ms + 1800e3);
              return <rect key={'c' + ms} x={x(a)} y="62" width={Math.max(1, x(b) - x(a) - 1)} height="14" rx="3" fill="#dfe6ff" opacity={(0.08 + c.eff * 0.85).toFixed(2)}><title>{`${fmtTime(ms, tz)} 구름 ${Math.round(c.total)}% (낮은 ${Math.round(c.low)} · 중간 ${Math.round(c.mid)} · 높은 ${Math.round(c.high)})`}</title></rect>;
            })}
            <text x="8" y="88" fill="#9aa3c4" fontSize="12">구름 (진할수록 많음)</text>
          </>}
          {!cloudAt && wxLoading && <>
            <rect x="8" y="62" width={W - 16} height="14" rx="3" fill="#1d2550"><animate attributeName="opacity" values=".5;1;.5" dur="1.3s" repeatCount="indefinite" /></rect>
            <text x="8" y="88" fill="#9aa3c4" fontSize="12">구름 예보를 불러오는 중…</text>
          </>}
          {runs.map(r => <rect key={r.a} x={x(r.a)} y={yMoon} width={Math.max(2, x(r.b) - x(r.a))} height="10" rx="5" fill="#f3efe0" opacity={Math.max(0.25, n.moonFrac).toFixed(2)} />)}
          <text x="8" y={yLbl} fill="#9aa3c4" fontSize="12">{runs.length ? `달이 떠 있는 시간 (밝기 ${Math.round(n.moonFrac * 100)}%)` : '밤새 달이 없어요'}</text>
          {hours.map(ms => localHour(ms, tz) % step ? null : <text key={'h' + ms} x={x(ms)} y={yHour} fill="#9aa3c4" fontSize="12" textAnchor="middle">{localHour(ms, tz)}시</text>)}
          {W > 420 && [[n.dusk, '완전한 어둠 시작', 'start'], [n.dawn, '어둠 끝', 'end']].map(([d, label, anchor]) => {
            if (!d) return null; const xx = x((d as Date).getTime()); if (xx < 8 || xx > W - 8) return null;
            return <g key={label as string}><line x1={xx} x2={xx} y1="6" y2="58" stroke="#ff7a66" strokeWidth="1.5" /><text x={xx + (anchor === 'end' ? -5 : 5)} y="26" fill="#ffd2c9" fontSize="12" textAnchor={anchor as 'start' | 'end'}>{label as string}</text></g>;
          })}
          <text x="12" y="46" fill="#cfd6f5" fontSize="12">일몰 {fmtTime(t0, tz)}</text>
          <text x={W - 12} y="46" fill="#cfd6f5" fontSize="12" textAnchor="end">일출 {fmtTime(t1, tz)}</text>
          {tip && hx != null && <HoverTip x={hx} W={W} top={6} bottom={H - 20} lines={tip} />}
        </>}
      </svg>
    </div>
  );
}

export function weatherSummary(n: Night, cloudAt?: (ms: number) => Cloud | null) {
  if (!cloudAt) return null;
  const dark = n.grid.filter(g => g.sunAlt < -12);
  const pts = dark.map(g => ({ ms: g.ms, c: cloudAt(g.ms) })).filter(p => p.c) as { ms: number; c: Cloud }[];
  if (!pts.length) return null;
  const clearMin = pts.filter(p => p.c.eff < 0.3).length * 10;
  const avg = pts.reduce((a, p) => a + p.c.eff, 0) / pts.length;
  const spread = pts.reduce((a, p) => a + p.c.spread, 0) / pts.length;
  // 가장 긴 맑은 구간
  let best: [number, number] | null = null, cur: [number, number] | null = null;
  for (const p of pts) {
    if (p.c.eff < 0.3) { cur = cur ? [cur[0], p.ms] : [p.ms, p.ms]; if (!best || cur[1] - cur[0] > best[1] - best[0]) best = [...cur] as [number, number]; } else cur = null;
  }
  return { clearMin, avg, spread, best, darkMin: pts.length * 10 };
}

const badge = (t?: 'good' | 'warn') => cn('whitespace-nowrap rounded-full border border-line px-[9px] py-[3px] text-xs text-mute', t === 'good' && 'border-[#2d6b4a] text-[#bff3d2]', t === 'warn' && 'border-[#6b2f2a] text-[#ffd2c9]');

export function NightSection({ n, results, weather, cloudAt, ready }: { n: Night; results: EvalResult[]; weather: WeatherState; cloudAt?: (ms: number) => Cloud | null; ready: boolean }) {
  const tz = n.tzMin;
  const c = { easy: 0, medium: 0, hard: 0 } as Record<string, number>;
  results.forEach(r => { if (r.cls in c) c[r.cls]++; });
  const darkStart = n.grid.find(g => g.sunAlt < -18 && g.moonAlt < 0);
  const ws = weatherSummary(n, cloudAt);
  // 지표: 이름(위) · 짧은 값 · 보조 설명 — 모두 같은 읽는 법
  type Met = { k: string; v: string; s?: string };
  const kpis: Met[] = [
    { k: '완전한 어둠', v: n.dusk ? `${fmtTime(n.dusk.getTime(), tz)}–${fmtTime(n.dawn?.getTime(), tz)}` : '없음', s: '해가 완전히 진 뒤(천문박명)' },
    { k: '달', v: `${Math.round(n.moonFrac * 100)}%`, s: `${phaseName(n.phaseDeg).replace(/\(.*\)/, '')} · 월출 ${fmtTime(n.moonrise?.getTime(), tz)} · 월몰 ${fmtTime(n.moonset?.getTime(), tz)}` },
    ...(ws ? [{ k: '맑은 시간', v: `${(ws.clearMin / 60).toFixed(1)}시간`, s: `어두운 밤 ${(ws.darkMin / 60).toFixed(1)}시간 중` }] : weather.status === 'loading' || weather.status === 'idle' ? [{ k: '맑은 시간', v: '…' }] : []),
    { k: '달 없는 어둠', v: darkStart ? `${fmtTime(darkStart.ms, tz)}부터` : '없음', s: `${(n.darkMin / 60).toFixed(1)}시간` },
  ];
  const wxKpi = (w: NonNullable<ReturnType<typeof nightWx>>): Met[] => [
    ...(w.minTemp != null ? [{ k: '최저 기온', v: `${Math.round(w.minTemp)}°C`, s: w.maxWind != null ? `바람 ${Math.round(w.maxWind)}m/s` : undefined }] : []),
    ...(w.rh != null ? [{ k: '이슬', v: w.dewFrom != null ? `${fmtTime(w.dewFrom, tz)}부터` : '걱정 적음', s: `습도 최고 ${w.rh}%` }] : []),
  ];
  const nVis = c.easy + c.medium + c.hard;

  // 조언
  const t0 = n.grid[0].ms, t1 = n.grid[n.grid.length - 1].ms;
  const ms = n.moonset?.getTime(), mr = n.moonrise?.getTime();
  let a: string;
  if (ws && ws.avg > 0.7) a = '구름이 많을 것으로 예보돼요. 관측이 어려울 수 있어요. 출발 전 위성 구름 영상과 최신 예보를 다시 확인하세요.';
  else if (n.darkMin >= 400) a = '달이 없는 아주 좋은 밤이에요. 해가 지고 1시간 반쯤 지나 완전히 어두워지면 은하와 성운부터 노려 보세요.';
  else if (n.moonFrac > 0.75 && n.darkMin < 60) a = '달이 밝아 희미한 은하·성운은 어려워요. 이날은 달 표면, 행성, 밝은 성단과 색이 예쁜 이중성 위주로 보세요.';
  else if (ms && ms > t0 && ms < t1 && n.darkMin > 60) a = `저녁엔 달을 먼저 보고, 달이 지는 ${fmtTime(ms, tz)} 이후부터 은하·성운을 보세요.`;
  else if (mr && mr > t0 && mr < t1 && n.darkMin > 60) a = `달이 뜨는 ${fmtTime(mr, tz)} 전까지가 은하·성운을 볼 기회예요. 그 뒤엔 행성과 성단으로 바꾸세요.`;
  else a = '달빛이 조금 있지만 밝은 딥스카이 천체는 충분히 볼 수 있어요. 난이도 쉬움부터 차례로 도전해 보세요.';
  if (ws?.best && ws.avg <= 0.7) a += ` 가장 길게 맑은 시간은 ${fmtTime(ws.best[0], tz)}–${fmtTime(ws.best[1] + 600000, tz)}예요.`;

  // 밤사이 기온·습도·바람·이슬 (어두운 시간 전체)
  const gear = useStore(st => st.gear), date = useStore(st => st.date);
  const warn: string[] = [];
  const darkG = n.grid.filter(g => g.sunAlt < -12);
  const wx = weather.status === 'ok' && weather.data && darkG.length ? nightWx(weather.data, darkG[0].ms, darkG[darkG.length - 1].ms) : null;
  if (wx) {
    if (wx.dewFrom != null) warn.push(gear === 'eye'
      ? `${fmtTime(wx.dewFrom, tz)}쯤부터 이슬이 내려요. 돗자리·의자가 젖을 수 있어요.`
      : `${fmtTime(wx.dewFrom, tz)}쯤부터 이슬이 맺히기 쉬워요(기온과 이슬점 차 ${Math.max(0, wx.minSpread!).toFixed(1)}°). ${gear === 'bino' ? '쌍안경 렌즈' : '경통 앞 렌즈·파인더·아이피스'}에 김이 서리기 쉬우니 후드, 열선, 핫팩을 준비하세요.`);
    if (wx.maxWind != null && wx.maxWind > 7) warn.push(`바람이 초속 ${Math.round(wx.maxWind)}m까지 불어 ${gear === 'scope' ? '상이 흔들릴' : '춥게 느껴질'} 수 있어요.`);
    if (wx.minTemp != null && wx.minTemp < -5) warn.push(`기온이 ${Math.round(wx.minTemp)}°C까지 내려가요. 방한 준비를 단단히 하세요.`);
  }
  const conf = ws ? (weather.lead !== 'near' ? 'low' : ws.spread > 35 ? 'low' : ws.spread > 20 ? 'mid' : 'high') : null;

  return (
    <section className={band('nightband border-y border-line bg-[#090b17]')}>
      <div className={wrap()}>
        <SectionHead title={`${nightOf(date)} 흐름`} />
        {ready ? <>
          <p className="mx-0 mt-4 mb-0 max-w-[75ch] text-xl" style={{ marginTop: 8 }}>{a}</p>
          {warn.map(w => <p className="mx-0 mt-2 mb-0 rounded-r-s border-l-[3px] border-[#ff8a70] bg-[rgba(255,138,112,.08)] px-3 py-2 text-s text-[#ffd9d0]" key={w}>{w}</p>)}
        </> : <div style={{ marginTop: 12, display: 'grid', gap: 8, maxWidth: '75ch' }} aria-busy="true"><Sk h={16} /><Sk w="70%" h={16} /></div>}
        <Timeline n={n} cloudAt={cloudAt} wxLoading={weather.status === 'loading'} />
        <div className="mt-3.5 grid gap-2">
          <div className="flex flex-wrap items-baseline gap-x-3.5 gap-y-2">
            <b className="text-xl">날씨</b>
            {weather.status === 'loading' && <span className={badge()}>불러오는 중…</span>}
            {weather.status === 'ok' && weather.data && <>
              <span className={badge(conf === 'high' ? 'good' : conf === 'low' ? 'warn' : undefined)}>
                {weather.data.source === 'archive' ? '과거 기록' : conf === 'high' ? '예보가 잘 맞는 편' : conf === 'mid' ? '예보 조금 불확실' : '예보 불확실'}
              </span>
            </>}
            {weather.status === 'error' && <span className={badge('warn')}>{weather.error}</span>}
          </div>
          {(weather.lead || weather.status === 'ok') && (
            <details>
              <summary className="cursor-pointer py-1 text-s text-mute">예보 자세히</summary>
              <p className="mx-0 mt-1 mb-0 text-s text-mute">
                {weather.lead ? LEAD_TXT[weather.lead] : ''}
                {weather.status === 'ok' && weather.data?.source !== 'archive' && ` 여러 기상 모델(${modelNames(weather.data!).join(' · ')})의 구름 양을 평균했고, 모델끼리 차이가 클수록 불확실하다고 표시해요. 맑은 밤의 낮은 구름·안개는 예보가 특히 어려워요.`}
              </p>
            </details>
          )}
        </div>
        <dl className="metrics mx-0 mt-4 mb-0 grid grid-cols-2 gap-px overflow-hidden rounded-l border border-line bg-line min-[700px]:grid-cols-3">{[...kpis, ...(wx ? wxKpi(wx) : [])].map(m => (
          <div className="grid content-start gap-0.5 bg-[#0e1328] px-4 py-3" key={m.k}><dt className="text-xs text-mute">{m.k}</dt><dd className="m-0 grid gap-0.5"><b className="truncate text-xl tabular-nums">{m.v}</b>{m.s && <span className="text-xs text-mute">{m.s}</span>}</dd></div>
        ))}</dl>
        {ready && <p className="text-s text-mute" style={{ margin: '10px 0 0' }}>{nightLabel(date)} 볼 수 있는 천체 {nVis}개 (쉬움 {c.easy} · 보통 {c.medium} · 어려움 {c.hard})</p>}
      </div>
    </section>
  );
}
