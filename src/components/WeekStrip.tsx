import { PushToggle } from './PushToggle';
import { act } from '../lib/analytics';
import { shortDate } from '../lib/format';
import { useStore } from '../store';
import type { useWeek } from '../hooks';

const WD = ['일', '월', '화', '수', '목', '금', '토'];
const LABEL = ['흐림', '조금', '괜찮음', '좋음'];

/** 이번 주 7일: 어둡고 맑은 시간을 별점으로. 누르면 그날로 */
export function WeekStrip({ week }: { week: ReturnType<typeof useWeek> }) {
  const s = useStore();
  const { days, status } = week;
  const best = status === 'ok' ? days.reduce((a, d) => (d.hours > a.hours ? d : a), days[0]) : null;
  return (
    <div className="week" aria-label="이번 주 관측 지수">
      <div className="weekHead small">
        <b>이번 주 언제 볼까</b>
        <span className="mute">{status === 'loading' ? '예보 불러오는 중…' : status === 'error' ? '예보를 못 받아 달빛만 따졌어요' : best && best.stars ? `가장 좋은 밤: ${shortDate(best.date)}` : '이번 주는 맑은 밤이 드물어요'}</span>
      </div>
      <div className="weekRow" role="list">
        {days.map(d => {
          const [, m, dd] = d.date.split('-').map(Number);
          const wd = WD[new Date(d.date + 'T12:00:00').getDay()];
          const on = d.date === s.date;
          return (
            <button key={d.date} role="listitem" className={`wday s${d.stars}${on ? ' on' : ''}`} aria-pressed={on}
              aria-label={`${m}월 ${dd}일 ${wd}요일, ${LABEL[d.stars]}, 어둡고 맑은 시간 약 ${d.hours.toFixed(1)}시간, 달 ${Math.round(d.moon * 100)}%`}
              onClick={() => { s.set({ date: d.date }); act('week', true); }}>
              <span className="wdN">{wd}</span>
              <span className="wdD">{dd}</span>
              <span className="wdS" aria-hidden="true">{d.stars ? '★'.repeat(d.stars) : '☁'}</span>
              <span className="wdM" aria-hidden="true">달 {Math.round(d.moon * 100)}</span>
            </button>
          );
        })}
      </div>
      <PushToggle />
    </div>
  );
}
