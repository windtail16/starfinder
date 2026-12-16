import { useEffect, useRef, useState } from 'react';
import { PushToggle } from './PushToggle';
import { act } from '../lib/analytics';
import { shortDate } from '../lib/format';
import { useStore } from '../store';
import { SURE_DAYS, type useWeek } from '../hooks';
import { cn } from '../lib/cn';
import { useShallow } from 'zustand/react/shallow';

const WD = ['일', '월', '화', '수', '목', '금', '토'];
const LABEL = ['흐림', '조금', '괜찮음', '좋음'];

/** 앞으로 2주: 어둡고 맑은 시간을 별점으로. 한 주(7일)씩 옆으로 넘겨 봄, 다음 주 첫날이 살짝 보여 넘길 수 있음을 알림.
    8일째부터는 예보가 덜 정확해 흐리게. 누르면 그날로 */
export function WeekStrip({ week }: { week: ReturnType<typeof useWeek> }) {
  const s = useStore(useShallow(x => ({ date: x.date, set: x.set })));
  const { days, status } = week;
  const best = status === 'ok' ? days.reduce((a, d) => (d.hours > a.hours ? d : a), days[0]) : null; // 2주 중 가장 좋은 밤
  const strip = useRef<HTMLDivElement>(null);
  const [page, setPage] = useState(0); // 0: 이번 주, 1: 다음 주
  const goPage = (p: number, smooth = true) => {
    const el = strip.current, cell = el?.children[p * SURE_DAYS] as HTMLElement | undefined;
    if (el && cell) el.scrollTo({ left: cell.offsetLeft - (el.firstElementChild as HTMLElement).offsetLeft, behavior: smooth ? 'smooth' : 'auto' });
  };
  // 고른 날이 다음 주면 그쪽을 보여 줌 (페이지 스크롤은 건드리지 않음)
  const selIdx = days.findIndex(d => d.date === s.date);
  useEffect(() => { if (selIdx >= 0) goPage(selIdx >= SURE_DAYS ? 1 : 0, false); }, [selIdx]); // eslint-disable-line react-hooks/exhaustive-deps
  const onScroll = () => { const el = strip.current; if (el) setPage(el.scrollLeft > el.clientWidth * 0.4 ? 1 : 0); };
  return (
    <div className="mt-3" aria-label="앞으로 2주 관측 지수">
      <div className="mb-1.5 flex flex-wrap justify-between gap-2 text-s">
        <b>2주 안에 언제 볼까</b>
        <span className="text-mute">{status === 'loading' ? '예보 불러오는 중…' : status === 'error' ? '예보를 못 받아 달빛만 따졌어요' : best && best.stars ? `가장 좋은 밤: ${shortDate(best.date)}` : '2주 동안 맑은 밤이 드물어요'}</span>
      </div>
      <div ref={strip} onScroll={onScroll} className="flex snap-x snap-mandatory gap-1 overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" role="list">
        {days.map((d, i) => {
          const far = i >= SURE_DAYS;
          const [, m, dd] = d.date.split('-').map(Number);
          const wd = WD[new Date(d.date + 'T12:00:00').getDay()];
          const on = d.date === s.date;
          return (
            <button key={d.date} role="listitem" className={cn('wday flex w-[calc((100%-24px)/7.6)] flex-none cursor-pointer', i % SURE_DAYS === 0 && 'snap-start', i === SURE_DAYS && 'ml-2', 'min-w-0 flex-col items-center gap-px rounded-[10px] border border-transparent bg-[rgba(255,255,255,.025)] pt-1.5 pb-[5px] text-ink', d.stars === 3 && 'bg-[rgba(255,210,122,.07)]', on && 'border-[#ff8a70] shadow-[inset_0_0_0_1px_#ff8a70]', '[@media(hover:hover)]:hover:border-[#3b4677]')} aria-pressed={on}
              aria-label={`${m}월 ${dd}일 ${wd}요일, ${LABEL[d.stars]}${far ? '(먼 예보)' : ''}, 어둡고 맑은 시간 약 ${d.hours.toFixed(1)}시간, 달 ${Math.round(d.moon * 100)}%`}
              onClick={() => { s.set({ date: d.date }); act('week', true); }}>
              <span className="text-xs text-mute">{wd}</span>
              <span className="text-b font-bold min-[1100px]:text-xl">{dd}</span>
              <span className={cn(d.stars ? 'min-h-[14px] text-xs tracking-[-1px] text-gold' : 'min-h-[14px] text-xs text-mute', far && 'opacity-50')} aria-hidden="true">{d.stars ? '★'.repeat(d.stars) : '☁'}</span>
              <span className="whitespace-nowrap text-xs text-mute" aria-hidden="true">{d.moon >= 0.97 ? '보름' : `달 ${Math.round(d.moon * 100)}`}</span>
            </button>
          );
        })}
      </div>
      <div className="mt-1.5 flex items-center gap-1 text-xs text-mute" role="group" aria-label="주 넘기기">
        {['이번 주', '다음 주'].map((t, p) => (
          <button key={t} className={cn('rounded-full border border-transparent bg-transparent px-2 py-1 text-xs text-mute', page === p && 'border-line text-ink')} aria-pressed={page === p} onClick={() => goPage(p)}>{t}</button>
        ))}
        {page === 1 && <span className="ml-1">먼 예보라 덜 정확해요</span>}
      </div>
      <PushToggle />
    </div>
  );
}
