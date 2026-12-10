/* AR 하늘 보기: 휴대폰을 든 방향의 하늘(별·별자리·행성·달·오늘의 대상)을 그리고, 고른 천체로 화살표 안내.
   센서가 없거나 거절되면 손으로 끌어서 둘러보기. 위치는 고른 관측지, 시각은 '지금' 또는 고른 날 밤의 아무 시각(미리 보기).
   계산은 lib/skyScene, 그리기는 lib/skyDraw, 센서·카메라·손 입력은 sky/inputs */
import { useEffect, useMemo, useRef, useState } from 'react';
import geomagnetism from 'geomagnetism';
import { useShallow } from 'zustand/react/shallow';
import { useStore } from '../store';
import { go } from '../route';
import type { CatalogObject, EvalResult, Night } from '../lib/types';
import { lookMatrix, rotateAz, viewDir, q2m, type M3 } from '../lib/skyMath';
import { loadSkyData, skyScene, type ConstData, type Star } from '../lib/skyScene';
import { drawSky } from '../lib/skyDraw';
import { CAM_FOV, newRig, requestSensor, useCamera, useOrientation, useSkyGestures, type SkyMode } from './sky/inputs';
import { TYPE_KO, fmtTime, todayStr } from '../lib/format';
import { cn } from '../lib/cn';
import { chip, primary } from './ui/cls';

const DIRS = ['북', '북동', '동', '남동', '남', '남서', '서', '북서'];
const SKYCHIP = chip({ sm: true }, 'ml-2 min-h-[30px] px-2.5 py-0.5 text-xs');

export function SkyView({ targetId, results, catalog, night }: { targetId?: string; results: EvalResult[]; catalog: CatalogObject[] | null; night: Night }) {
  const { lat, lon, site, date } = useStore(useShallow(x => ({ lat: x.lat, lon: x.lon, site: x.site, date: x.date })));
  const red = useStore(s => s.red);
  const canvas = useRef<HTMLCanvasElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [mode, setMode] = useState<SkyMode>('ask');
  const [note, setNote] = useState('');
  const [calib, setCalib] = useState(0); // 손 보정(방위 °)
  const [camOn, setCamOn] = useState(false); // 카메라 화면 겹쳐 보기
  const [data, setData] = useState<[Star[], ConstData] | null>(null);
  const [tick, setTick] = useState(0); // 위치 다시 계산(20초마다)
  // 시각: null이면 '지금'(실시간). 계획 화면에서 다른 날을 골랐다면 그날 밤(대상이 있으면 가장 좋은 때)으로 시작
  const tz = night.tzMin;
  const range = useMemo(() => {
    const g = night.grid, lo = (night.sunset?.getTime() ?? g[0]?.ms ?? Date.now()) - 30 * 60000;
    const hi = (night.sunrise?.getTime() ?? g[g.length - 1]?.ms ?? lo + 12 * 3600000) + 30 * 60000;
    return { lo, hi };
  }, [night]);
  const bestOf = (id?: string) => id ? results.find(r => r.o.id === id && r.cls !== 'none')?.best.ms : undefined;
  const [when, setWhen] = useState<number | null>(() => {
    if (date === todayStr()) return null;
    return bestOf(targetId) ?? night.dusk?.getTime() ?? Math.round((range.lo + range.hi) / 2);
  });
  const clampT = (ms: number) => Math.max(range.lo, Math.min(range.hi, ms));
  const decl = useMemo(() => { try { return geomagnetism.model(new Date()).point([lat, lon]).decl; } catch { return 0; } }, [lat, lon]);

  useEffect(() => { void loadSkyData().then(setData); }, []);
  useEffect(() => { document.documentElement.classList.add('skymode'); return () => document.documentElement.classList.remove('skymode'); }, []);
  useEffect(() => { if (when != null) return; const t = setInterval(() => setTick(x => x + 1), 20000); return () => clearInterval(t); }, [when]);

  // 그 시각 이 관측지에서의 하늘
  const sky = useMemo(() => (data ? skyScene(data, when, lat, lon, results, catalog, targetId) : null),
    [data, lat, lon, results, catalog, targetId, tick, when]); // eslint-disable-line react-hooks/exhaustive-deps
  const target = sky?.bodies.find(b => b.id === targetId);
  const targetObj = targetId ? (catalog?.find(o => o.id === targetId) ?? null) : null;

  // 입력: 센서·카메라·손
  const st = useRef(newRig());
  useOrientation(mode, st, setNote);
  const startSensor = () => { setNote(''); void requestSensor(setMode, setNote); };
  const camLive = camOn && mode === 'sensor';
  useCamera(camLive, video, st, setCamOn, setNote);
  const camRef = useRef(camLive); camRef.current = camLive;
  useSkyGestures(canvas, mode, st, camRef, setCalib);

  // 그리기: dirty일 때만 (센서·끌기가 dirty를 켬)
  const [hud, setHud] = useState({ az: 0, alt: 0, off: null as null | { ang: number; dir: string } });
  useEffect(() => { st.current.dirty = true; }, [sky, calib, mode, red, camLive]);
  useEffect(() => {
    let raf = 0, lastHud = 0;
    const frame = () => {
      raf = requestAnimationFrame(frame);
      const el = canvas.current; if (!el || !sky || !st.current.dirty) return;
      st.current.dirty = false;
      const dpr = Math.min(2, window.devicePixelRatio || 1), W = el.clientWidth, H = el.clientHeight;
      if (el.width !== Math.round(W * dpr) || el.height !== Math.round(H * dpr)) { el.width = Math.round(W * dpr); el.height = Math.round(H * dpr); }
      const g = el.getContext('2d'); if (!g) return; g.setTransform(dpr, 0, 0, dpr, 0, 0);
      // 센서 모드: 기기 행렬(자북 기준 → 진북으로 편각 보정, 손 보정). 손 모드: 바라보는 방향 행렬
      let m: M3 = mode === 'sensor' && st.current.q ? q2m(st.current.q) : lookMatrix(st.current.look.az, st.current.look.alt);
      // 나침반은 자북 기준: 진북 방위 = 자북 방위 + 편각(한국은 약 −9°)
      if (mode === 'sensor' && st.current.q) m = rotateAz(m, decl + calib);
      // 카메라 모드: 영상의 긴 변 화각(camFov)과 화면에 꽉 채운(cover) 배율로 하늘 화각을 맞춤
      const vid = video.current, cam0 = camLive && vid && vid.videoWidth > 0;
      let focal = (H / 2) / Math.tan((st.current.fov / 2) * Math.PI / 180);
      if (cam0) {
        const vw = vid.videoWidth, vh = vid.videoHeight, sc = Math.max(W / vw, H / vh);
        focal = (Math.max(vw, vh) / 2) / Math.tan((st.current.camFov / 2) * Math.PI / 180) * sc;
        st.current.fov = 2 * Math.atan((H / 2) / focal) * 180 / Math.PI;
      }
      if (camLive && !cam0) st.current.dirty = true; // 영상 크기가 정해질 때까지만 계속 그림
      const r = drawSky(g, { W, H, cam: { m, focal, cx: W / 2, cy: H / 2 }, sky, fov: st.current.fov, camLive, targetId, target });
      if (r.again) st.current.dirty = true;
      const now = performance.now();
      if (now - lastHud > 250) { lastHud = now; const v = viewDir(m); setHud({ az: Math.round(v.az), alt: Math.round(v.alt), off: r.off }); }
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [sky, mode, calib, decl, target, targetId, camLive]);

  const tName = targetObj ? (targetObj.name || targetObj.id) : target?.name;
  const dirName = (az: number) => DIRS[Math.round(az / 45) % 8];
  const md = (ms: number) => { const d = new Date(ms + tz * 60000); return `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일`; };
  const tBest = bestOf(targetId);
  const shown = when ?? clampT(sky?.at.getTime() ?? Date.now());
  return (
    <div className={cn('skyView fixed inset-0 z-60 touch-none overscroll-none', camLive ? 'bg-black' : 'bg-[#04060f]')}>
      <video ref={video} className="absolute inset-0 size-full bg-black object-cover" playsInline muted autoPlay aria-hidden="true" hidden={!camLive} />
      <canvas ref={canvas} className="absolute inset-0 block size-full touch-none" aria-label="하늘 보기 화면" />
      <div className="absolute inset-x-0 top-0 flex items-center gap-2.5 bg-[linear-gradient(rgba(4,6,15,.9),rgba(4,6,15,0))] px-3 py-2.5 pt-[max(10px,env(safe-area-inset-top))]">
        <button className={chip()} onClick={() => history.length > 1 ? history.back() : go('/')}>‹ 닫기</button>
        <div className="skyInfo grid min-w-0 flex-1 leading-[1.3]">
          <b className="truncate">{site}</b>
          <span className="truncate text-s text-mute">{when != null ? `${md(when)} ${fmtTime(when, tz)} 미리 보기` : `지금 ${sky ? fmtTime(sky.at.getTime(), tz) : ''}`} · 보는 방향 {dirName(hud.az)} {hud.az}° · 고도 {hud.alt}°</span>
        </div>
        <button className={chip()} aria-pressed={red} onClick={() => useStore.getState().set({ red: !red })}>적색 모드</button>
      </div>
      {tName && (
        <div className="skyTarget absolute right-3 left-3 top-[calc(64px+env(safe-area-inset-top))] rounded-[12px] border border-[#6b2a24] bg-[rgba(40,14,12,.8)] px-3 py-2 text-b">
          <b>{tName}</b>{targetObj && <span className="text-s text-mute"> {TYPE_KO[targetObj.t]}</span>}
          {target ? (target.alt < 0
            ? <span className="text-s"> · {when != null ? '이 시각엔' : '지금은'} 지평선 아래예요</span>
            : hud.off ? <span className="text-s"> · {hud.off.dir}으로 {hud.off.ang}° 돌려 보세요 (고도 {Math.round(target.alt)}° {dirName(target.az)})</span>
              : <span className="text-s"> · 화면 안 빨간 고리 (고도 {Math.round(target.alt)}° {dirName(target.az)})</span>)
            : <span className="text-s"> · 위치 계산 중</span>}
        </div>
      )}
      {mode === 'ask' && (
        <div className="skyAsk absolute top-1/2 left-1/2 grid w-[min(340px,calc(100%-32px))] gap-2.5 rounded-[16px] border border-line bg-[rgba(10,14,32,.94)] p-[18px] text-center [transform:translate(-50%,-50%)]">
          <p className="m-0">휴대폰을 하늘로 들면 그 방향의 별이 보여요.</p>
          <button className={primary()} onClick={startSensor}>센서로 하늘 보기</button>
          <button className={chip()} onClick={() => setMode('manual')}>손으로 둘러보기</button>
          <p className="m-0 text-s text-mute">나침반은 5~15° 틀어질 수 있어요. 밝은 별이나 달이 어긋나 보이면 화면을 옆으로 끌어 맞추세요.</p>
        </div>
      )}
      <div className="absolute inset-x-0 bottom-0 grid justify-items-center gap-1 bg-[linear-gradient(rgba(4,6,15,0),rgba(4,6,15,.9))] px-3 pt-2.5 pb-[calc(12px+env(safe-area-inset-bottom))] text-center">
        {note && <p className="text-s text-[#ff9b8a]">{note}</p>}
        {mode !== 'ask' && (
          <div className="mb-1 grid w-[min(460px,100%)] gap-0.5" aria-label="시각 고르기">
            <div className="flex flex-wrap justify-center gap-1.5">
              <button className={SKYCHIP} aria-pressed={when == null} onClick={() => setWhen(null)}>지금</button>
              {tBest != null && <button className={SKYCHIP} aria-pressed={when === tBest} onClick={() => setWhen(tBest)}>가장 좋은 때 {fmtTime(tBest, tz)}</button>}
              <button className={SKYCHIP} aria-label="1시간 전" onClick={() => setWhen(clampT(shown - 3600000))}>−1시간</button>
              <button className={SKYCHIP} aria-label="1시간 후" onClick={() => setWhen(clampT(shown + 3600000))}>+1시간</button>
            </div>
            <input type="range" className="h-7 w-full touch-pan-x accent-[#ff8a70]" aria-label={`${md(range.lo)} 밤 시각`} min={range.lo} max={range.hi} step={5 * 60000} value={shown}
              onChange={e => setWhen(+e.target.value)} />
            <div className="flex justify-between text-s text-mute"><span>{fmtTime(range.lo, tz)}</span><span>{md(range.lo)} 밤</span><span>{fmtTime(range.hi, tz)}</span></div>
          </div>
        )}
        {mode === 'sensor' && (
          <>
            <span className="text-s text-mute">옆으로 끌어 방위 보정{calib ? ` (${calib > 0 ? '+' : ''}${Math.round(calib)}°)` : ''} · {camLive ? '두 손가락으로 크기 맞춤' : '두 손가락으로 확대'}
              {calib !== 0 && <button className={SKYCHIP} onClick={() => setCalib(0)}>보정 초기화</button>}</span>
            <span className="text-s text-mute">
              <button className={SKYCHIP} aria-pressed={camOn} onClick={() => { setNote(''); setCamOn(c => !c); }}>{camOn ? '카메라 끄기' : '카메라 겹쳐 보기'}</button>
              {camLive && <button className={SKYCHIP} onClick={() => { st.current.camFov = CAM_FOV; st.current.dirty = true; try { localStorage.removeItem('sf-camfov'); } catch { /* 저장 불가 */ } }}>크기 초기화</button>}
            </span>
          </>
        )}
        {mode === 'manual' && <span className="text-s text-mute">끌어서 둘러보기 · 두 손가락/휠로 확대 <button className={SKYCHIP} onClick={startSensor}>센서 켜기</button></span>}
      </div>
    </div>
  );
}
