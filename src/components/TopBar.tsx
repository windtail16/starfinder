import { useEffect, useState } from 'react';
import { useStore } from '../store';
import { shiftDate } from '../lib/format';
import { coordName } from '../lib/places';
import { gearLabel } from './GearPick';
import type { NightScore } from '../lib/week';

const WD = ['일', '월', '화', '수', '목', '금', '토'];

/** PC: 첫 화면을 지나 내려가면 위에 붙는 얇은 바 — 어느 관측지·날짜 기준인지 늘 보이게 */
export function TopBar({ days, onChange, onStart, startLabel }: { days: NightScore[]; onChange: () => void; onStart: () => void; startLabel: string }) {
  const s = useStore();
  const [show, setShow] = useState(false);
  useEffect(() => {
    const hero = document.querySelector('.hero');
    if (!hero) return;
    const io = new IntersectionObserver(([e]) => setShow(!e.isIntersecting), { rootMargin: '-80px 0px 0px 0px' });
    io.observe(hero);
    return () => io.disconnect();
  }, []);
  useEffect(() => { document.documentElement.classList.toggle('tbOn', show); return () => document.documentElement.classList.remove('tbOn'); }, [show]);
  const [, m, d] = s.date.split('-').map(Number);
  const wd = WD[new Date(s.date + 'T12:00:00').getDay()];
  const sc = days.find(x => x.date === s.date);
  return (
    <div className={`topbar${show ? ' on' : ''}`} aria-hidden={!show}>
      <div className="tbIn">
        <button className="tbSite" tabIndex={show ? 0 : -1} onClick={onChange} title="관측지 바꾸기">
          <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M12 2a7 7 0 0 0-7 7c0 5 7 13 7 13s7-8 7-13a7 7 0 0 0-7-7Zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5Z" /></svg>
          <b>{s.site || coordName(s.lat, s.lon)}</b>
        </button>
        <div className="tbDate" role="group" aria-label="관측 날짜">
          <button tabIndex={show ? 0 : -1} aria-label="하루 전" onClick={() => s.set({ date: shiftDate(s.date, -1) })}>‹</button>
          <span>{m}/{d}({wd}){sc ? <em className="tbStars" title={`어둡고 맑은 시간 약 ${sc.hours.toFixed(1)}시간`}>{sc.stars ? '★'.repeat(sc.stars) : '☁'}</em> : null}</span>
          <button tabIndex={show ? 0 : -1} aria-label="하루 뒤" onClick={() => s.set({ date: shiftDate(s.date, 1) })}>›</button>
        </div>
        <span className="tbGear small mute">{gearLabel(s.gear, s.ap)}</span>
        <span style={{ flex: 1 }} />
        <button className="chip sm" tabIndex={show ? 0 : -1} onClick={onChange}>바꾸기</button>
        <button className="gfOk sm" tabIndex={show ? 0 : -1} onClick={onStart}>{startLabel}</button>
      </div>
    </div>
  );
}
