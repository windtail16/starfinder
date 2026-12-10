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
import { SR, input } from './ui/cls';
import { useShallow } from 'zustand/react/shallow';

interface Props { week: ReturnType<typeof useWeek>; open: boolean; setOpen: (v: boolean | ((o: boolean) => boolean)) => void; news?: ReactNode; logSlot?: ReactNode; ready: boolean; headline: string; subline: string; siteLine: string; est: number | null; onGear: () => void; onMap?: () => void }

const SKY_SHORT = (b: number) => b <= 3 ? '어두운 시골 하늘' : b <= 5 ? '교외 하늘' : b <= 7 ? '밝은 교외 하늘' : '도시 하늘';

/** 결론(제목) → 관측지·날짜 한 줄 → 관측 시작 → 장비·하늘 설정 한 줄 */
export function SitePanel({ week, open, setOpen, news, logSlot, ready, headline, subline, est, onGear, onMap }: Props) {
  const s = useStore(useShallow(x => ({ ap: x.ap, bortle: x.bortle, date: x.date, gear: x.gear, lat: x.lat, lon: x.lon, minAlt: x.minAlt, set: x.set, site: x.site })));
  const b = s.bortle === 'auto' ? (est != null ? sqmToBortle(est) : null) : s.bortle;
  const [, m, d] = s.date.split('-').map(Number);
  const lpVer = useLp(x => x.ver);
  useEffect(() => { if (open) ensureLp(s.lat, s.lon, 170); }, [open, s.lat, s.lon]);
  const spots = useMemo(() => (open ? darkSpots(s.lat, s.lon, est) : []), [open, s.lat, s.lon, est, lpVer]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="panel min-[821px]:relative min-[821px]:z-2 min-[821px]:mt-[clamp(20px,3vw,40px)] min-[821px]:mr-[max(3vw,24px)] min-[821px]:mb-[clamp(20px,3vw,40px)] min-[821px]:ml-auto min-[821px]:w-[min(500px,44vw)] min-[821px]:rounded-[20px] min-[821px]:border min-[821px]:border-[#232b52] min-[821px]:bg-[rgba(9,12,28,.8)] min-[821px]:px-[26px] min-[821px]:py-6 min-[821px]:backdrop-blur-[10px]">
      <div>
        {ready ? <><h1 className="text-[clamp(30px,4.4vw,48px)] font-bold tracking-[-.01em] break-keep min-[821px]:text-[clamp(26px,2.6vw,36px)]">{headline}</h1><p className="mt-2.5 mb-0 max-w-[60ch] break-keep text-mute">{subline}</p></> : (
          <div aria-busy="true">
            <span className={SR}>오늘 밤 하늘을 계산하고 날씨를 불러오는 중이에요</span>
            <Sk w="92%" h={34} style={{ marginBottom: 10 }} /><Sk w="60%" h={34} />
            <Sk w="85%" h={14} style={{ marginTop: 16 }} />
          </div>
        )}
      </div>
      <GearAsk onScope={onGear} />
      <div className="mt-6 rounded-l border border-line bg-[rgba(255,255,255,.03)] px-3 pt-2 pb-3">
      <div className="flex flex-wrap items-stretch gap-2 border-b border-line pb-2">
        <button className="siteBtn flex min-h-11 min-w-0 flex-[1_1_180px] cursor-pointer items-center gap-2 rounded-[12px] border-0 bg-transparent px-1 text-left text-l text-ink [&_svg]:flex-none [&_svg]:text-[#ff8a70]" aria-expanded={open} aria-controls="sitePick" onClick={() => setOpen(o => !o)}>
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M12 2a7 7 0 0 0-7 7c0 5 7 13 7 13s7-8 7-13a7 7 0 0 0-7-7Zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5Z" /></svg>
          <b className="min-w-0 flex-1 truncate">{s.site || coordName(s.lat, s.lon)}</b><span className="flex-none text-s text-[#ff9b85]">{open ? '닫기' : '바꾸기'}</span>
        </button>
        <div className="grid max-w-none flex-[1_1_100%] grid-cols-[44px_minmax(0,1fr)_44px] gap-1.5" role="group" aria-label={`관측 날짜 ${m}월 ${d}일 저녁`}>
          <button className="size-11 rounded-[10px] border border-[rgba(255,255,255,.07)] bg-transparent" aria-label="하루 전" onClick={() => s.set({ date: shiftDate(s.date, -1) })}>‹</button>
          <input className={input('block min-w-0 max-w-full appearance-none border-[rgba(255,255,255,.07)] bg-transparent text-center [&::-webkit-date-and-time-value]:text-center')} type="date" aria-label="관측 날짜 (저녁 기준)" value={s.date} onChange={e => e.target.value && s.set({ date: e.target.value })} />
          <button className="size-11 rounded-[10px] border border-[rgba(255,255,255,.07)] bg-transparent" aria-label="하루 뒤" onClick={() => s.set({ date: shiftDate(s.date, 1) })}>›</button>
        </div>
      </div>
      {open && (
        <div className="sitePick m-0 rounded-none border-0 border-b border-line bg-transparent px-0 py-3" id="sitePick">
          <PlaceSearch />
          {onMap && (
            <button className="mt-2 flex min-h-[52px] w-full cursor-pointer items-center gap-3 rounded-m border border-line bg-[rgba(159,216,255,.06)] px-3 py-2 text-left text-ink [&>svg]:flex-none [&>svg]:text-ice" onClick={() => { onMap(); act('map'); }}>
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c2.8 3 2.8 15 0 18M12 3c-2.8 3-2.8 15 0 18" /></svg>
              <span className="grid flex-1 text-b">지도에서 고르기<small className="text-xs text-mute">광해 지도로 어두운 곳을 찾아 눌러요</small></span>
              <span aria-hidden="true" className="text-[20px] text-mute">›</span>
            </button>
          )}
          <p className="mt-2 mb-3 text-s text-mute">좌표 {coordName(s.lat, s.lon)}</p>
          <Presets />
          {spots.length > 0 && <>
            <h3 className="mt-3.5 mb-1.5 text-b">가까운 어두운 곳</h3>
            <ul className="m-0 grid list-none gap-1.5 p-0">
              {spots.map(p => (
                <li key={p.name}><button className="spot grid w-full cursor-pointer gap-0.5 rounded-[12px] border border-line bg-panel px-3 py-2.5 text-left text-ink hover:border-[#3b4677]" onClick={() => { pickSite(p.lat, p.lon, p.name); act('dark-spot'); }}>
                  <b>{p.name}</b>
                  <span className="text-s">보틀 {p.bortle} · 하늘이 약 {p.times >= 10 ? Math.round(p.times) : p.times.toFixed(1)}배 어두움</span>
                  <span className="text-s text-mute">직선 {Math.round(p.km)}km · 차로 {p.drive}</span>
                  {p.border && <span className="text-s text-[#ffd9d0]">접경 지역이에요. 민간인 통제선(민통선) 안쪽은 출입 허가가 필요하니 갈 곳을 미리 확인하세요.</span>}
                </button></li>
              ))}
            </ul>
            <p className="text-s text-mute" style={{ margin: '6px 0 0' }}>위성 광해 지도로 고른 읍·면 중심이에요. 이동 시간은 직선거리로 어림한 값이고, 실제 관측 장소(주차·출입·안전)는 지도에서 확인하세요.</p>
          </>}
        </div>
      )}
      <WeekStrip week={week} />
      </div>
      {news}
      {logSlot}
      <button className="setLine mt-3 flex min-h-10 w-full cursor-pointer items-center justify-between gap-3 border-0 border-t border-line bg-transparent px-0.5 py-1.5 text-left text-s text-mute" aria-haspopup="dialog" onClick={onGear}>
        <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{gearLabel(s.gear, s.ap)} · {b ? SKY_SHORT(b) : '하늘 밝기 계산 중'} · 고도 {s.minAlt}° 이상</span>
        <span className="flex-none whitespace-nowrap text-ui text-acc">설정</span>
      </button>
    </div>
  );
}
