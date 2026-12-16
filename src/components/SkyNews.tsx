import { act } from '../lib/analytics';
import { downloadIcs } from '../lib/ics';
import { keepInPlace } from '../lib/keepInPlace';
import type { JSX } from 'react';
import { SectionHead } from './SectionHead';
import { useEffect, useState } from 'react';
import { useStore } from '../store';
import { toast } from './Toast';
import { tzOf, shortDate, useTzData } from '../lib/format';
import type { SkyEvent } from '../lib/events';
import { band, wrap } from './ui/cls';
import { cn } from '../lib/cn';
import { useShallow } from 'zustand/react/shallow';

/* 하늘 소식 아이콘: 천체 아이콘과 같은 선 굵기(1.6)의 SVG */
const P: Record<SkyEvent['kind'], JSX.Element> = {
  meteor: <><path d="M4 4l9 9" /><path d="M7 3.5l6.5 6.5" opacity=".6" /><path d="M3.5 7l6.5 6.5" opacity=".6" /><circle cx="16" cy="16" r="3" fill="currentColor" stroke="none" /></>,
  eclipse: <><circle cx="12" cy="12" r="7" /><path d="M12 5a7 7 0 0 1 0 14z" fill="currentColor" stroke="none" /></>,
  conj: <><circle cx="8.5" cy="13" r="3.2" fill="currentColor" stroke="none" /><circle cx="16" cy="9.5" r="2" fill="currentColor" stroke="none" /><path d="M4 19h16" opacity=".4" /></>,
  opp: <><circle cx="12" cy="12" r="4.5" fill="currentColor" stroke="none" /><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3" opacity=".6" /></>,
  elong: <><path d="M3 18a11 11 0 0 1 18 0" opacity=".5" /><circle cx="17" cy="9.5" r="2.4" fill="currentColor" stroke="none" /><path d="M3 20h18" /></>,
  moon: <path d="M15.5 4.5a7.5 7.5 0 1 0 4 12.8A8.5 8.5 0 0 1 15.5 4.5z" />,
};
const Ico = ({ k }: { k: SkyEvent['kind'] }) => <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{P[k]}</svg>;

/** 앞으로 30일 하늘 소식 (계산이 조금 무거워 첫 화면을 그린 뒤 따로 계산) */
export function useSkyEvents(today: string) {
  const lat = useStore(x => x.lat), lon = useStore(x => x.lon);
  const tzVer = useTzData(x => x.ver);
  const [ev, setEv] = useState<SkyEvent[] | null>(null);
  useEffect(() => {
    let alive = true;
    const t = setTimeout(() => {
      void import('../lib/events').then(m => { if (alive) setEv(m.skyEvents(lat, lon, tzOf(lat, lon), Date.now(), 30)); });
    }, 300);
    return () => { alive = false; clearTimeout(t); };
  }, [lat, lon, today, tzVer]); // 날짜가 바뀌면(탭을 열어 둔 채 자정이 지나면) 30일을 다시 계산
  return ev;
}
const md = shortDate;

/** 첫 화면 한 줄: 2주 안의 가장 눈에 띄는 소식 */
export function SkyNewsLine({ ev }: { ev: SkyEvent[] | null }) {
  const set = useStore(s => s.set);
  const soon = ev?.filter(e => e.ms < Date.now() + 14 * 86400000 && e.score >= 7).sort((a, b) => b.score - a.score)[0];
  if (!soon) return null;
  return (
    <button className="mt-1 flex min-h-[42px] w-full cursor-pointer items-center gap-2.5 rounded-[12px] border-0 bg-transparent px-1 py-2 text-left text-ui text-ink" onClick={() => { set({ date: soon.date }); document.getElementById('news')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }}>
      <span className="flex-none grid size-[26px] place-items-center rounded-full bg-[rgba(255,210,122,.15)] text-b text-gold [&_svg]:block" aria-hidden="true"><Ico k={soon.kind} /></span>
      <span className="min-w-0 flex-1"><b>{md(soon.date)} 밤</b> {soon.title}</span>
      <span className="flex-none text-s text-gold">자세히</span>
    </button>
  );
}

/** 하늘 소식 목록 */
export function SkyNews({ ev }: { ev: SkyEvent[] | null }) {
  const s = useStore(useShallow(x => ({ date: x.date, set: x.set, site: x.site })));
  if (!ev?.length) return null;
  return (
    <section className={band()} id="news" aria-labelledby="newsT">
      <div className={wrap()}>
        <SectionHead id="newsT" title="앞으로 30일 하늘 소식" desc="유성우·월식·행성과 달이 나란히 서는 날 등. 누르면 그날 밤 계획으로 바뀌어요." />
        <ul className="news m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(300px,1fr))] gap-2 p-0">
          {ev.map(e => (
            <li key={e.kind + e.ms} className="flex items-stretch gap-1.5">
              <button className={cn('newsItem group flex w-full min-w-0 flex-1 cursor-pointer gap-3 rounded-[14px] border border-line bg-panel p-3 text-left text-ink [@media(hover:hover)]:hover:border-[#3b4677]', e.date === s.date && 'border-[#ff8a70]')} aria-pressed={e.date === s.date} onClick={ev => { keepInPlace(ev.currentTarget); s.set({ date: e.date }); act('news'); toast(`${md(e.date)} 밤 계획으로 바꿨어요`); }}>
                <span className="flex-none grid size-[26px] place-items-center rounded-full bg-[rgba(255,210,122,.15)] text-b text-gold [&_svg]:block" aria-hidden="true"><Ico k={e.kind} /></span>
                <span className="grid min-w-0 gap-1"><span className="flex flex-wrap justify-between gap-2"><b>{e.title}</b><span className="text-s text-mute">{md(e.date)} 밤</span></span><span className={cn('text-s line-clamp-2 group-focus-visible:[-webkit-line-clamp:unset]', e.date === s.date && '[-webkit-line-clamp:unset]')}>{e.desc}</span></span>
              </button>
              <button className="grid w-11 flex-none cursor-pointer place-items-center rounded-m border border-line bg-panel text-mute hover:border-[#3b4677] hover:text-gold" aria-label={`${e.title} 캘린더에 추가`} title="캘린더에 추가"
                onClick={() => { act('cal-news'); downloadIcs(`starfinder-${e.date}`, [{ start: e.ms - (e.kind === 'meteor' || e.kind === 'eclipse' || e.kind === 'conj' ? 30 * 60000 : 0), minutes: e.kind === 'moon' || e.kind === 'opp' || e.kind === 'elong' ? 60 : 90, title: `🔭 ${e.title}`, desc: `${e.desc}\n\nStarfinder ${location.origin}`, place: s.site, uid: `${e.kind}-${e.ms}`, alarmMin: 60 }]); }}>
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15" rx="2.5" /><path d="M3.5 10h17M8 3v4M16 3v4M12 13v4M10 15h4" /></svg>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
