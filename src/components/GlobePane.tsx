import { useEffect, useRef, useState } from 'react';
import { GlobeView } from '../lib/globeView';
import { setGlobe } from '../lib/globeBus';
import { sunAndSidereal, moonGeo, dirName } from '../lib/engine';
import { fmtTime } from '../lib/format';
import { colorizedCanvases } from '../lib/lightPollution';
import { nearestName, coordName, resolveName } from '../lib/places';
import { useStore, type GlobeMode } from '../store';
import { PlaceSearch } from './PlaceSearch';
import { Presets } from './Presets';
import type { Night } from '../lib/types';

const HINT: Record<GlobeMode, string> = {
  day: '끌어서 돌리기 · 휠/두 손가락으로 확대 · 누르면 그 자리가 관측지 · 멀리서 보면 달이 보여요(오늘 밤은 실시간, 점선: 관측지에서 떠 있음, 달을 누르면 정보)',
  night: '지구 전체의 밤 불빛 위성 사진이에요. 밝게 빛나는 도시 불빛이 곧 광해라서, 어두운 곳일수록 별이 잘 보여요.',
  lp: '도시 불빛이 하늘을 밝히는 정도를 위성 사진 위에 색으로 겹쳤어요. 파랑·투명에 가까울수록 별이 잘 보여요. 겹침 막대로 진하기를 바꿀 수 있어요.',
};

export function GlobePane({ n, skyReady, placesReady, siteLine, startBig = false, onClose }: { n: Night; skyReady: boolean; placesReady: boolean; siteLine: string; startBig?: boolean; onClose?: () => void }) {
  const box = useRef<HTMLDivElement>(null), host = useRef<HTMLDivElement>(null), labels = useRef<HTMLDivElement>(null), names = useRef<HTMLDivElement>(null);
  const gv = useRef<GlobeView | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState('');
  const [big, setBigS] = useState(startBig);
  // 휴대폰: 지도는 따로 열었다가 닫으면 내려놓음
  const setBig = (v: boolean) => { if (!v && onClose) onClose(); else setBigS(v); };
  /** 작은 지구본에서 누른 곳: 스크롤하다 잘못 눌러도 바뀌지 않게 확인 후 적용 */
  const [pend, setPend] = useState<{ lat: number; lon: number; name: string } | null>(null);
  const bigRef = useRef(startBig);
  const { lat, lon, site, globeMode, lpAlpha, set } = useStore();

  useEffect(() => {
    let g: GlobeView;
    try {
      g = new GlobeView({
        host: host.current!, labels: labels.current!, names: names.current!,
        start: { lat: useStore.getState().lat, lon: useStore.getState().lon },
        // PC 첫 화면은 지구본을 무대로: 조금 더 크게
        startDist: !startBig && window.innerWidth >= 1100 ? 3.4 : undefined,
        onLoaded: () => setLoading(false),
        onLost: () => setFailed('그래픽 메모리가 부족해 지구본이 멈췄어요. 페이지를 새로 고치면 가벼운 화질로 다시 그려요.'),
        onPick: (la, lo, preset) => {
          const name = preset ?? nearestName(la, lo), wasBig = bigRef.current;
          if (wasBig) useStore.getState().setSite(la, lo, name);
          else setPend({ lat: la, lon: lo, name });
          const seq = useStore.getState().seq;
          // 바다·해외면 바다 이름이나 해외 지명을 받아 와서 바꿈(그 사이 다른 곳을 고르지 않았을 때만)
          if (!preset) void resolveName(la, lo).then(nm => {
            if (!nm || nm === name) return;
            const st = useStore.getState();
            if (wasBig) { if (st.site === name) st.renameSite(seq, nm); }
            else setPend(p => p && p.lat === la && p.lon === lo ? { ...p, name: nm } : p);
          });
        },
        viewOffset: () => {
          const panel = document.querySelector<HTMLElement>('.hero .panel');
          return !bigRef.current && window.innerWidth > 820 && panel ? Math.round((panel.offsetWidth + 24) / 2) : 0;
        },
      });
    } catch {
      setFailed('이 기기에서는 3D 지구본을 그릴 수 없어요. 관측지 검색이나 버튼을 써 주세요.');
      return;
    }
    gv.current = g; setGlobe(g);
    return () => { setGlobe(null); g.dispose(); gv.current = null; };
  }, []);

  useEffect(() => { gv.current?.setSite(lat, lon, site); setPend(null); }, [lat, lon, site]);
  useEffect(() => { gv.current?.setPending(pend); }, [pend]);
  useEffect(() => { if (big) setPend(null); }, [big]);
  const cancelPend = () => { setPend(null); gv.current?.focus(lat, lon, false); };
  useEffect(() => { gv.current?.setMode(globeMode); }, [globeMode]);
  useEffect(() => { gv.current?.setLpAlpha(lpAlpha); }, [lpAlpha]);
  useEffect(() => { if (placesReady) gv.current?.buildNames(); }, [placesReady]);
  useEffect(() => { if (skyReady) { const c = colorizedCanvases(); if (c) gv.current?.setSky(...c); } }, [skyReady]);
  // 해·별·달 시각: 오늘 밤(보고 있는 날짜의 낮 12시경 ~ 다음 날 해 뜰 때)이면 현재 시각을 따라 10초마다 갱신,
  // 다른 날짜면 그날 천문박명 시각에 고정
  useEffect(() => {
    const ref = n.dusk ?? n.sunset;
    const from = ref ? ref.getTime() - 8 * 3600000 : 0, to = (n.sunrise ?? n.dawn)?.getTime() ?? 0;
    const isLive = () => { const t = Date.now(); return !!ref && t >= from && t <= to; };
    const draw = () => {
      const live = isLive();
      const when = live ? new Date() : ref ?? new Date();
      const sp = sunAndSidereal(when);
      gv.current?.setTime(sp.subLat, sp.subLon, sp.gast);
      const m = moonGeo(when, n.lat, n.lon);
      const pct = Math.round(m.frac * 100);
      const where = m.alt > 0 ? `${site} ${Math.round(m.alt)}° ${dirName(m.az)}` : `${site}에선 지평선 아래`;
      gv.current?.setMoon(m.subLat, m.subLon, `달 ${pct}% · ${where} · ${live ? '지금 ' : ''}${fmtTime(when.getTime(), n.tzMin)}`, m.alt > 0);
    };
    draw();
    if (!isLive() && Date.now() > to) return;
    const t = setInterval(() => { if (document.visibilityState === 'visible') draw(); }, 10000);
    return () => clearInterval(t);
  }, [n, site]);

  // 크게 보기
  useEffect(() => {
    bigRef.current = big;
    document.documentElement.classList.toggle('gopen', big);
    gv.current?.resize();
    if (!big) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setBig(false); };
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('keydown', onKey); document.documentElement.classList.remove('gopen'); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [big]);

  return (
    <div className="gcol">
      <div className={`fig globe${big ? ' gfull' : ''}`} ref={box} aria-label="관측지를 고르는 지구본. 끌어서 돌리고, 휠이나 두 손가락으로 확대, 눌러서 선택">
        <div id="globe" ref={host} />
        <div id="gnames" ref={names} aria-hidden="true" />
        <div id="glabels" ref={labels} />
        <div className="gtools">
          <div className="gmode" role="group" aria-label="지구본 보기">
            {(['lp', 'day', 'night'] as GlobeMode[]).map(m => (
              <button key={m} aria-pressed={globeMode === m} onClick={() => set({ globeMode: m })}>{{ day: '위성 사진', night: '밤 불빛', lp: '광해 지도' }[m]}</button>
            ))}
          </div>
          {!big && <button className="gbig" aria-expanded={big} onClick={() => setBig(true)}>크게 보기</button>}
        </div>
        {pend && !big && (
          <div className="gpend" role="dialog" aria-label="관측지 바꾸기 확인">
            <span><b>{pend.name || coordName(pend.lat, pend.lon)}</b>관측지를 여기로 바꿀까요?</span>
            <button className="chip" onClick={cancelPend}>취소</button>
            <button className="gfOk" onClick={() => useStore.getState().setSite(pend.lat, pend.lon, pend.name)}>바꾸기</button>
          </div>
        )}
        {globeMode === 'lp' && (
          <div className="glegend">
            <div className="glRow">
              <span className="glTitle">하늘 밝기 (mag/arcsec²) · 보틀</span>
              <label className="glAlpha">겹침
                <input type="range" min={0} max={1} step={0.05} value={lpAlpha} aria-label="광해 지도 겹침 진하기"
                  onChange={e => set({ lpAlpha: +e.target.value })} />
              </label>
            </div>
            <div className="glBar" />
            <div className="glTicks"><span>17.5<br />9</span><span>18.5<br />8</span><span>19.5<br />6</span><span>20.5<br />5</span><span>21.3<br />3</span><span>22<br />1</span></div>
          </div>
        )}
        {big && (
          <div className="gfullui" role="dialog" aria-label="관측지 고르기" style={{ display: 'block' }}>
            <div className="gfTop"><div className="gfSearch"><PlaceSearch idPrefix="g" autoFocus /></div><button className="chip" onClick={() => setBig(false)}>닫기</button></div>
            <div className="gfPresets [&_button]:flex-none [&_button]:bg-[rgba(19,25,49,.85)] [&_button]:aria-pressed:bg-[rgba(19,25,49,.85)] [&>div]:flex-nowrap"><Presets /></div>
            <div className="gfBot"><span>{siteLine}</span><button className="gfOk" onClick={() => setBig(false)}>이 관측지로 정하기</button></div>
          </div>
        )}
        {loading && !failed && <p className="gload">위성 사진을 불러오는 중…</p>}
        {failed && <p className="nogl" style={{ background: 'rgba(0,0,0,.7)' }}>{failed}</p>}
      </div>
      <details className="ghint small mute"><summary>지구본 사용법</summary>{HINT[globeMode]}</details>
    </div>
  );
}
