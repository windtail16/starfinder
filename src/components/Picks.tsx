import { PlanStar } from './Plan';
import { act } from '../lib/analytics';
import { nightOf } from '../lib/format';
import { SectionHead } from './SectionHead';
import { RANK, TYPE_KO, dispName, fmtTime } from '../lib/format';
import { useStore } from '../store';
import { Ic } from './Icons';
import { Lv, CloudTag } from './common';
import type { EvalResult } from '../lib/types';
import { SkCards } from './Skeleton';
import { band, card, row, wrap } from './ui/cls';

/** 오늘 조건에서 잘 보이면서 볼거리가 뚜렷한 상위 5개 */
export const topPicks = (results: EvalResult[]) => results
  .filter(r => (r.cls === 'easy' || r.cls === 'medium') && (r.best.cloud ?? 0) < 0.7)
  .sort((a, b) => b.wow + RANK[b.cls] - (a.wow + RANK[a.cls]) || b.best.m - a.best.m)
  .slice(0, 5);

export function Picks({ picks, tz, onPick, ready }: { picks: EvalResult[]; tz: number; onPick: (id: string) => void; ready: boolean }) {
  const date = useStore(st => st.date);
  return (
    <section className={band()}>
      <div className={wrap()}>
        <SectionHead title={`${nightOf(date)} 추천 천체`} desc="하늘 밝기·달·구름을 따져 고른 5개예요. 쉬움·보통·어려움은 이 하늘에서, 고른 도구로 보이는 정도예요." />
        <div className="picks mt-4 grid grid-cols-[repeat(auto-fill,minmax(230px,1fr))] gap-3.5 upto700:mx-[calc(-1*max(5vw,16px))] upto700:flex upto700:snap-x upto700:snap-mandatory upto700:gap-3 upto700:overflow-x-auto upto700:scroll-px-[max(5vw,16px)] upto700:px-[max(5vw,16px)] upto700:pt-0.5 upto700:pb-2 upto700:[scrollbar-width:none] upto700:[&::-webkit-scrollbar]:hidden" aria-busy={!ready}>
          {!ready ? <SkCards /> : picks.length ? picks.map(r => (
            <div className="cardW relative flex upto700:flex-[0_0_82%] upto700:snap-start" key={r.o.id}>
            <button className={card('flex-1')} onClick={() => { onPick(r.o.id); act('pick-card'); }}>
              <div className="flex items-center gap-2.5 pr-[34px] [&_svg.ic]:size-[34px] [&_svg.ic]:flex-none [&_svg.ic]:text-ice"><Ic t={r.o.t} /><div><h3 className="text-xl">{dispName(r.o)}</h3><div className="text-s text-mute">{TYPE_KO[r.o.t]}{r.o.name && r.o.id !== r.o.name ? ' · ' + r.o.id : ''}</div></div></div>
              <div className={row('justify-between')}><Lv c={r.cls} /><span className="text-b font-semibold">{fmtTime(r.best.ms, tz)} · {r.dir} {Math.round(r.best.alt)}°<CloudTag v={r.best.cloud} /></span></div>
              <div className="text-ui leading-[1.5]">{r.look}</div>
            </button>
            <PlanStar id={r.o.id} name={dispName(r.o)} overlay />
            </div>
          )) : <p className="py-[30px] text-mute">이 날 조건에선 추천할 만한 천체가 없어요. 날짜나 관측지를 바꿔 보세요.</p>}
        </div>
      </div>
    </section>
  );
}
