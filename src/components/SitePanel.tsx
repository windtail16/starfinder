import { act } from '../lib/analytics';
import { useEffect, useMemo, type ReactNode } from 'react';
import type { useWeek } from '../hooks';
import { darkSpots } from '../lib/darkSpots';
import { ensureLp, useLp } from '../lib/lpTiles';
import { pickSite } from '../actions';
import { useStore } from '../store';
import { sqmToBortle } from '../lib/lightPollution';
import { shiftDate } from '../lib/format';
import { coordName } from '../lib/places';
import { PlaceSearch } from './PlaceSearch';
import { Presets } from './Presets';
import { Sk } from './Skeleton';
import { GearAsk, gearLabel } from './GearPick';
import { WeekStrip } from './WeekStrip';

interface Props { week: ReturnType<typeof useWeek>; open: boolean; setOpen: (v: boolean | ((o: boolean) => boolean)) => void; news?: ReactNode; logSlot?: ReactNode; ready: boolean; headline: string; subline: string; siteLine: string; est: number | null; onGear: () => void; onMap?: () => void }

const SKY_SHORT = (b: number) => b <= 3 ? '어두운 시골 하늘' : b <= 5 ? '교외 하늘' : b <= 7 ? '밝은 교외 하늘' : '도시 하늘';

/** 결론(제목) → 관측지·날짜 한 줄 → 관측 시작 → 장비·하늘 설정 한 줄 */
export function SitePanel({ week, open, setOpen, news, logSlot, ready, headline, subline, est, onGear, onMap }: Props) {
  const s = useStore();
  const b = s.bortle === 'auto' ? (est != null ? sqmToBortle(est) : null) : s.bortle;
  const [, m, d] = s.date.split('-').map(Number);
  const lpVer = useLp(x => x.ver);
  useEffect(() => { if (open) ensureLp(s.lat, s.lon, 170); }, [open, s.lat, s.lon]);
  const spots = useMemo(() => (open ? darkSpots(s.lat, s.lon, est) : []), [open, s.lat, s.lon, est, lpVer]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="panel">
      <div className="title">
        {ready ? <><h1>{headline}</h1><p>{subline}</p></> : (
          <div aria-busy="true">
            <span className="sr">오늘 밤 하늘을 계산하고 날씨를 불러오는 중이에요</span>
            <Sk w="92%" h={34} style={{ marginBottom: 10 }} /><Sk w="60%" h={34} />
            <Sk w="85%" h={14} style={{ marginTop: 16 }} />
          </div>
        )}
      </div>
      <GearAsk onScope={onGear} />
      <div className="planCard">
      <div className="siteBar">
        <button className="siteBtn" aria-expanded={open} aria-controls="sitePick" onClick={() => setOpen(o => !o)}>
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M12 2a7 7 0 0 0-7 7c0 5 7 13 7 13s7-8 7-13a7 7 0 0 0-7-7Zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5Z" /></svg>
          <b>{s.site || coordName(s.lat, s.lon)}</b><span className="siteChg">{open ? '닫기' : '바꾸기'}</span>
        </button>
        <div className="datebox" role="group" aria-label={`관측 날짜 ${m}월 ${d}일 저녁`}>
          <button className="sq" aria-label="하루 전" onClick={() => s.set({ date: shiftDate(s.date, -1) })}>‹</button>
          <input className="inp" type="date" aria-label="관측 날짜 (저녁 기준)" value={s.date} onChange={e => e.target.value && s.set({ date: e.target.value })} />
          <button className="sq" aria-label="하루 뒤" onClick={() => s.set({ date: shiftDate(s.date, 1) })}>›</button>
        </div>
      </div>
      {open && (
        <div className="sitePick" id="sitePick">
          <PlaceSearch />
          {onMap && (
            <button className="mapBtn" onClick={() => { onMap(); act('map'); }}>
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c2.8 3 2.8 15 0 18M12 3c-2.8 3-2.8 15 0 18" /></svg>
              <span>지도에서 고르기<small>광해 지도로 어두운 곳을 찾아 눌러요</small></span>
              <span aria-hidden="true">›</span>
            </button>
          )}
          <p className="small mute siteCoord">좌표 {coordName(s.lat, s.lon)}</p>
          <Presets />
          {spots.length > 0 && <>
            <h3 className="spotH">가까운 어두운 곳</h3>
            <ul className="spots">
              {spots.map(p => (
                <li key={p.name}><button className="spot" onClick={() => { pickSite(p.lat, p.lon, p.name); act('dark-spot'); }}>
                  <b>{p.name}</b>
                  <span className="small">보틀 {p.bortle} · 하늘이 약 {p.times >= 10 ? Math.round(p.times) : p.times.toFixed(1)}배 어두움</span>
                  <span className="small mute">직선 {Math.round(p.km)}km · 차로 {p.drive}</span>
                  {p.border && <span className="small spotWarn">접경 지역이에요. 민간인 통제선(민통선) 안쪽은 출입 허가가 필요하니 갈 곳을 미리 확인하세요.</span>}
                </button></li>
              ))}
            </ul>
            <p className="small mute" style={{ margin: '6px 0 0' }}>위성 광해 지도로 고른 읍·면 중심이에요. 이동 시간은 직선거리로 어림한 값이고, 실제 관측 장소(주차·출입·안전)는 지도에서 확인하세요.</p>
          </>}
        </div>
      )}
      <WeekStrip week={week} />
      </div>
      {news}
      {logSlot}
      <button className="setLine" aria-haspopup="dialog" onClick={onGear}>
        <span>{gearLabel(s.gear, s.ap)} · {b ? SKY_SHORT(b) : '하늘 밝기 계산 중'} · 고도 {s.minAlt}° 이상</span>
        <span className="gear-e">설정</span>
      </button>
    </div>
  );
}
