import { PushToggle } from './PushToggle';
import { act } from '../lib/analytics';
import { shortDate } from '../lib/format';
import { useStore } from '../store';
import { SURE_DAYS, type useWeek } from '../hooks';
import { cn } from '../lib/cn';
import { useShallow } from 'zustand/react/shallow';

const WD = ['일', '월', '화', '수', '목', '금', '토'];
const LABEL = ['흐림', '조금', '괜찮음', '좋음'];

/** 앞으로 2주: 어둡고 맑은 시간을 별점으로(7일씩 두 줄). 8일째부터는 예보가 덜 정확해 흐리게. 누르면 그날로 */
export function WeekStrip({ week }: { week: ReturnType<typeof useWeek> }) {
  const s = useStore(useShallow(x => ({ date: x.date, set: x.set })));
  const { days, status } = week;
  const best = status === 'ok' ? days.reduce((a, d) => (d.hours > a.hours ? d : a), days[0]) : null; // 2주 중 가장 좋은 밤
  return (
    <div className="mt-3" aria-label="앞으로 2주 관측 지수">
      <div className="mb-1.5 flex flex-wrap justify-between gap-2 text-s">
        <b>2주 안에 언제 볼까</b>
        <span className="text-mute">{status === 'loading' ? '예보 불러오는 중…' : status === 'error' ? '예보를 못 받아 달빛만 따졌어요' : best && best.stars ? `가장 좋은 밤: ${shortDate(best.date)}` : '2주 동안 맑은 밤이 드물어요'}</span>
      </div>
      <div className="grid grid-cols-7 gap-1" role="list">
        {days.map((d, i) => {
          const far = i >= SURE_DAYS;
          const [, m, dd] = d.date.split('-').map(Number);
          const wd = WD[new Date(d.date + 'T12:00:00').getDay()];
          const on = d.date === s.date;
          return (
            <button key={d.date} role="listitem" className={cn('wday flex min-w-0 cursor-pointer flex-col items-center gap-px rounded-[10px] border border-transparent bg-[rgba(255,255,255,.025)] pt-1.5 pb-[5px] text-ink', d.stars === 3 && 'bg-[rgba(255,210,122,.07)]', on && 'border-[#ff8a70] shadow-[inset_0_0_0_1px_#ff8a70]', '[@media(hover:hover)]:hover:border-[#3b4677]')} aria-pressed={on}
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
      {status === 'ok' && <p className="mx-0 mt-1.5 mb-0 text-xs text-mute">아래 줄(8일째부터)은 먼 예보라 흐리게 보여요.</p>}
      <PushToggle />
    </div>
  );
}
