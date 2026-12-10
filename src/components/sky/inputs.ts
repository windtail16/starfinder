/* AR 하늘 보기의 입력: 방향 센서, 카메라 영상, 끌기·확대. 모두 같은 상태 상자(SkyRig)에 값을 써 넣고
   그리기 루프가 dirty를 보고 다시 그림 */
import { useEffect, type RefObject } from 'react';
import { deviceMatrix, m2q, slerp, wrap180, type Q } from '../../lib/skyMath';

/** 휴대폰 기본(1×) 카메라 영상 긴 변의 화각(°). 기종마다 조금 달라 두 손가락으로 맞출 수 있음 */
export const CAM_FOV = 67;
export type SkyMode = 'ask' | 'sensor' | 'manual';
/** 매 프레임 바뀌는 값 (React 상태로 두면 너무 자주 다시 그려서 ref에 둠) */
export interface SkyRig { q: Q | null; offset: number | null; absolute: boolean; look: { az: number; alt: number }; fov: number; camFov: number; dirty: boolean }
export const newRig = (): SkyRig => ({ q: null, offset: null, absolute: false, look: { az: 180, alt: 35 }, fov: 62, dirty: true,
  camFov: (() => { try { return Number(localStorage.getItem('sf-camfov')) || CAM_FOV; } catch { return CAM_FOV; } })() });

type DOE = DeviceOrientationEvent & { webkitCompassHeading?: number; webkitCompassAccuracy?: number };
type PermFn = { requestPermission?: () => Promise<'granted' | 'denied'> };

/** 방향 센서: 켜져 있으면 휴대폰 자세를 rig.q에 부드럽게 넣음. iOS는 나침반 방위로 북쪽을 맞춤 */
export function useOrientation(mode: SkyMode, rig: RefObject<SkyRig>, setNote: (s: string) => void) {
  useEffect(() => {
    if (mode !== 'sensor') return;
    const st = rig;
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
  }, [mode]); // eslint-disable-line react-hooks/exhaustive-deps
}

/** 센서 권한을 받고 모드를 정함 (거절·미지원이면 손으로 둘러보기) */
export async function requestSensor(setMode: (m: SkyMode) => void, setNote: (s: string) => void) {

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
}

/** 카메라 겹쳐 보기: 켜지면 후면 카메라 영상을 video에 연결, 꺼지거나 화면을 벗어나면 끔 */
export function useCamera(on: boolean, video: RefObject<HTMLVideoElement | null>, rig: RefObject<SkyRig>, setOn: (v: boolean) => void, setNote: (s: string) => void) {
  useEffect(() => {
    if (!on) return;
    const st = rig, setCamOn = setOn;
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
  }, [on]); // eslint-disable-line react-hooks/exhaustive-deps
}

/** 끌기: 손 모드는 둘러보기, 센서 모드는 방위 보정(setCalib). 두 손가락·휠은 확대 */
export function useSkyGestures(canvas: RefObject<HTMLCanvasElement | null>, mode: SkyMode, rig: RefObject<SkyRig>, camRef: RefObject<boolean>, setCalib: (f: (c: number) => number) => void) {
  useEffect(() => {
    const st = rig;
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
  }, [mode]); // eslint-disable-line react-hooks/exhaustive-deps
}
