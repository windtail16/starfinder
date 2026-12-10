/* AR 하늘 보기: 휴대폰을 든 방향의 하늘(별·별자리·행성·달·오늘의 대상)을 그리고, 고른 천체로 화살표 안내.
   센서가 없거나 거절되면 손으로 끌어서 둘러보기. 위치는 고른 관측지, 시각은 '지금' 또는 고른 날 밤의 아무 시각(미리 보기). */
import { useEffect, useMemo, useRef, useState } from 'react';
import * as A from 'astronomy-engine';
import geomagnetism from 'geomagnetism';
import { useStore } from '../store';
import { altAz, PLANETS } from '../lib/engine';
import { go } from '../route';
import type { CatalogObject, EvalResult, Night } from '../lib/types';
import {
  deviceMatrix, lookMatrix, rotateAz, viewDir, project, offscreen, enu, m2q, q2m, slerp, wrap180, bvColor,
  type M3, type Q, type V3, type Cam,
} from '../lib/skyMath';
import { TYPE_KO, fmtTime, todayStr } from '../lib/format';
import { cn } from '../lib/cn';
import { chip, primary } from './ui/cls';
import { useShallow } from 'zustand/react/shallow';

type Star = [number, number, number, number]; // 적경° 적위° 등급 B−V
type ConstData = { lines: [number, number][][]; names: [string, number, number, number][] };
type Body = { id: string; name: string; v: V3; alt: number; az: number; kind: 'planet' | 'moon' | 'dso'; mag: number; frac?: number };

const DIRS = ['북', '북동', '동', '남동', '남', '남서', '서', '북서'];
let dataP: Promise<[Star[], ConstData]> | null = null;
const loadData = () => (dataP ??= Promise.all([
  fetch('/data/stars.json').then(r => r.json()),
  fetch('/data/constellations.json').then(r => r.json()),
]));

/** 휴대폰 기본(1×) 카메라 영상 긴 변의 화각(°). 기종마다 조금 달라 두 손가락으로 맞출 수 있음 */
const CAM_FOV = 67;

type DOE = DeviceOrientationEvent & { webkitCompassHeading?: number; webkitCompassAccuracy?: number };
type PermFn = { requestPermission?: () => Promise<'granted' | 'denied'> };

const SKYCHIP = chip({ sm: true }, 'ml-2 min-h-[30px] px-2.5 py-0.5 text-xs');

export function SkyView({ targetId, results, catalog, night }: { targetId?: string; results: EvalResult[]; catalog: CatalogObject[] | null; night: Night }) {
  const { lat, lon, site, date } = useStore(useShallow(x => ({ lat: x.lat, lon: x.lon, site: x.site, date: x.date })));
  const red = useStore(s => s.red);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [mode, setMode] = useState<'ask' | 'sensor' | 'manual'>('ask');
  const [note, setNote] = useState('');
  const [calib, setCalib] = useState(0); // 손 보정(방위 °)
  const [camOn, setCamOn] = useState(false); // 카메라 화면 겹쳐 보기
  const video = useRef<HTMLVideoElement>(null);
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

  useEffect(() => { void loadData().then(setData); }, []);
  useEffect(() => { document.documentElement.classList.add('skymode'); return () => document.documentElement.classList.remove('skymode'); }, []);
  useEffect(() => { if (when != null) return; const t = setInterval(() => setTick(x => x + 1), 20000); return () => clearInterval(t); }, [when]);

  // 그 시각 이 관측지에서의 고도·방위 (별·별자리·행성·달·오늘의 대상)
  const sky = useMemo(() => {
    if (!data) return null;
    const now = when != null ? new Date(when) : new Date();
    const t = A.MakeTime(now);
    const lst = (A.SiderealTime(t) + lon / 15 + 24) % 24;
    const star = data[0].map(([ra, dec, mag, bv]) => { const h = altAz(ra / 15, dec, lst, lat); return { v: enu(h.alt, h.az), alt: h.alt, mag, col: bvColor(bv) }; });
    const lines = data[1].lines.map(l => l.map(([ra, dec]) => { const h = altAz(ra / 15, dec, lst, lat); return enu(h.alt, h.az); }));
    const cnames = data[1].names.map(([nm, ra, dec, rank]) => { const h = altAz(ra / 15, dec, lst, lat); return { nm, rank, v: enu(h.alt, h.az), alt: h.alt }; });
    const obs = new A.Observer(lat, lon, 0);
    const bodies: Body[] = PLANETS.map(p => {
      const eq = A.Equator(p.id, t, obs, true, true), h = A.Horizon(t, obs, eq.ra, eq.dec, 'normal');
      const il = A.Illumination(p.id, t);
      return { id: p.id, name: p.name, v: enu(h.altitude, h.azimuth), alt: h.altitude, az: h.azimuth, kind: p.t === 'moon' ? 'moon' : 'planet', mag: il.mag, frac: p.t === 'moon' ? il.phase_fraction : undefined };
    });
    // 오늘의 대상: 볼 수 있는 것 상위 30개 (행성·달 제외)
    const picks = results.filter(r => r.cls !== 'none' && r.o.t !== 'planet' && r.o.t !== 'moon').slice(0, 30).map(r => r.o);
    const tgt = targetId && !bodies.some(b => b.id === targetId) ? catalog?.find(o => o.id === targetId) : undefined;
    const dsoList = [...picks, ...(tgt && !picks.includes(tgt) ? [tgt] : [])];
    for (const o of dsoList) {
      const h = altAz(o.ra, o.dec, lst, lat);
      bodies.push({ id: o.id, name: o.name || o.id, v: enu(h.alt, h.az), alt: h.alt, az: h.az, kind: 'dso', mag: o.mag });
    }
    return { star, lines, cnames, bodies, at: now };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, lat, lon, results, catalog, targetId, tick, when]);
  const target = sky?.bodies.find(b => b.id === targetId);
  const targetObj = targetId ? (catalog?.find(o => o.id === targetId) ?? null) : null;

  // ---- 방향: 센서(부드럽게) 또는 손으로 ----
  const st = useRef({ q: null as Q | null, offset: null as number | null, absolute: false, look: { az: 180, alt: 35 }, fov: 62, dirty: true,
    camFov: (() => { try { return Number(localStorage.getItem('sf-camfov')) || CAM_FOV; } catch { return CAM_FOV; } })() });
  useEffect(() => {
    if (mode !== 'sensor') return;
    const angle = () => (screen.orientation?.angle ?? (window as unknown as { orientation?: number }).orientation ?? 0) as number;
    const onAbs = (e: DeviceOrientationEvent) => { if (e.alpha == null) return; st.current.absolute = true; feed(e.alpha, e); };
    const onRel = (e: DOE) => {
      if (st.current.absolute || e.alpha == null) return;
      // iOS: 알파는 임의 기준 → 나침반 방위(webkitCompassHeading)로 북쪽 기준을 맞춤. 휴대폰이 거의 수직이 아닐 때만 갱신
      if (e.webkitCompassHeading != null && Math.abs(e.beta ?? 0) < 70) {
        const cand = wrap180(360 - e.webkitCompassHeading - e.alpha);
        const cur = st.current.offset;
        st.current.offset = cur == null ? cand : cur + wrap180(cand - cur) * 0.1;
      }
      if (st.current.offset == null) return;
      feed(e.alpha + st.current.offset, e);
    };
    const feed = (alphaN: number, e: DeviceOrientationEvent) => {
      const m = deviceMatrix(alphaN, e.beta ?? 0, e.gamma ?? 0, angle());
      const q = m2q(m);
      st.current.q = st.current.q ? slerp(st.current.q, q, 0.22) : q;
      st.current.dirty = true;
    };
    const hasAbs = 'ondeviceorientationabsolute' in window;
    if (hasAbs) window.addEventListener('deviceorientationabsolute', onAbs as EventListener);
    window.addEventListener('deviceorientation', onRel as EventListener);
    const t = setTimeout(() => { if (!st.current.q) setNote('방향 센서 값이 오지 않아요. 손으로 끌어서 둘러보세요.'); }, 3000);
    return () => {
      clearTimeout(t);
      if (hasAbs) window.removeEventListener('deviceorientationabsolute', onAbs as EventListener);
      window.removeEventListener('deviceorientation', onRel as EventListener);
    };
  }, [mode]);

  const startSensor = async () => {
    setNote('');
    const DOEc = (window as unknown as { DeviceOrientationEvent?: PermFn }).DeviceOrientationEvent;
    if (!DOEc) { setMode('manual'); setNote('이 기기는 방향 센서를 쓸 수 없어요. 손으로 끌어서 둘러보세요.'); return; }
    try {
      if (DOEc.requestPermission) {
        const r = await DOEc.requestPermission();
        if (r !== 'granted') { setMode('manual'); setNote('방향 센서 권한이 거부됐어요. 손으로 끌어서 둘러보세요. (카카오톡 등 앱 안 브라우저라면 Safari·Chrome에서 열어 주세요)'); return; }
      }
      setMode('sensor');
    } catch {
      setMode('manual'); setNote('방향 센서 권한을 요청할 수 없는 브라우저예요. Safari·Chrome에서 열거나 손으로 끌어서 둘러보세요.');
    }
  };

  // ---- 카메라 겹쳐 보기: 후면 카메라 영상을 뒤에 깔고 하늘을 그 위에 그림 ----
  useEffect(() => {
    if (!camOn || mode !== 'sensor') return;
    let stream: MediaStream | null = null, dead = false;
    const v = video.current;
    void (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } } });
        if (dead) { stream.getTracks().forEach(t => t.stop()); return; }
        if (v) { v.srcObject = stream; await v.play().catch(() => {}); }
        st.current.dirty = true;
      } catch {
        setCamOn(false);
        setNote('카메라를 켤 수 없어요. 권한을 허용했는지 확인해 주세요. (카카오톡 등 앱 안 브라우저라면 Safari·Chrome에서 열어 주세요)');
      }
    })();
    const vis = () => { if (document.hidden) setCamOn(false); }; // 화면을 벗어나면 카메라 끔(배터리)
    document.addEventListener('visibilitychange', vis);
    return () => { dead = true; document.removeEventListener('visibilitychange', vis); stream?.getTracks().forEach(t => t.stop()); if (v) v.srcObject = null; };
  }, [camOn, mode]);
  const camLive = camOn && mode === 'sensor';
  const camRef = useRef(camLive); camRef.current = camLive;

  // ---- 끌기: 손 모드는 둘러보기, 센서 모드는 방위 보정. 두 손가락은 확대 ----
  useEffect(() => {
    const el = canvas.current; if (!el) return;
    const pts = new Map<number, { x: number; y: number }>();
    let pinch0 = 0, fov0 = 62;
    const down = (e: PointerEvent) => { el.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch0 = Math.hypot(a.x - b.x, a.y - b.y); fov0 = camRef.current ? st.current.camFov : st.current.fov; } };
    const move = (e: PointerEvent) => {
      const p = pts.get(e.pointerId); if (!p) return;
      const dx = e.clientX - p.x, dy = e.clientY - p.y;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size === 2) { const [a, b] = [...pts.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y); if (pinch0) {
          if (camRef.current) { st.current.camFov = Math.max(40, Math.min(110, fov0 * pinch0 / d)); try { localStorage.setItem('sf-camfov', String(Math.round(st.current.camFov * 10) / 10)); } catch { /* 저장 불가 */ } }
          else st.current.fov = Math.max(20, Math.min(100, fov0 * pinch0 / d));
        }
        st.current.dirty = true; return; }
      const degPerPx = st.current.fov / el.clientHeight;
      if (mode === 'manual' || mode === 'ask') {
        st.current.look.az = (st.current.look.az - dx * degPerPx + 360) % 360;
        st.current.look.alt = Math.max(-30, Math.min(89, st.current.look.alt + dy * degPerPx));
      } else setCalib(c => wrap180(c - dx * degPerPx));
      st.current.dirty = true;
    };
    const up = (e: PointerEvent) => { pts.delete(e.pointerId); if (pts.size < 2) pinch0 = 0; };
    const wheel = (e: WheelEvent) => { e.preventDefault(); if (camRef.current) return; st.current.fov = Math.max(20, Math.min(100, st.current.fov * (e.deltaY > 0 ? 1.08 : 0.93))); st.current.dirty = true; };
    el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    el.addEventListener('wheel', wheel, { passive: false });
    return () => { el.removeEventListener('pointerdown', down); el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); el.removeEventListener('wheel', wheel); };
  }, [mode]);

  // ---- 그리기 ----
  const [hud, setHud] = useState({ az: 0, alt: 0, off: null as null | { ang: number; dir: string } });
  useEffect(() => { st.current.dirty = true; }, [sky, calib, mode, red, camLive]);
  useEffect(() => {
    let raf = 0, lastHud = 0;
    const draw = () => {
      raf = requestAnimationFrame(draw);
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
      const cam: Cam = { m, focal, cx: W / 2, cy: H / 2 };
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
      const limit = Math.min(6, 4.2 + (62 - st.current.fov) / 18);
      for (const s of sky.star) {
        if (s.mag > limit || s.alt < -2) continue;
        const p = P(s.v); if (!p || p[0] < -5 || p[0] > W + 5 || p[1] < -5 || p[1] > H + 5) continue;
        const r = Math.max(0.6, (limit + 0.8 - s.mag) * 0.75);
        g.fillStyle = s.col; g.beginPath(); g.arc(p[0], p[1], r, 0, 7); g.fill();
      }
      // 이름표: 모아 두었다가 중요한 것부터, 겹치면 생략 (대상 > 달·행성 > 오늘의 대상 > 별자리)
      const labels: { t: string; x: number; y: number; font: string; col: string; pri: number }[] = [];
      for (const c of sky.cnames) { if (c.alt < 0 || (st.current.fov > 75 && c.rank > 1)) continue; const p = P(c.v); if (p) labels.push({ t: c.nm, x: p[0], y: p[1], font: '12px system-ui, sans-serif', col: 'rgba(150,175,240,.75)', pri: 4 }); }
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
          st.current.dirty = true;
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
          st.current.dirty = true;
        }
      }
      const now = performance.now();
      if (now - lastHud > 250) { lastHud = now; const v = viewDir(m); setHud({ az: Math.round(v.az), alt: Math.round(v.alt), off }); }
    };
    raf = requestAnimationFrame(draw);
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
