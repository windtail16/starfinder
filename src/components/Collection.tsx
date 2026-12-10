/* 수집 진행도: 관측 기록에서 "겨우 보임" 이상으로 남긴 천체를 모아
   메시에 n/110 같은 진행 막대와, 오늘 밤 보이는데 아직 안 본 천체를 보여 줌 */
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../lib/log';
import { dispName, fmtTime, TYPE_KO } from '../lib/format';
import { Ic } from './Icons';
import { PlanStar } from './Plan';
import { useStore } from '../store';
import type { EvalResult } from '../lib/types';
import { band, wrap } from './ui/cls';
import { H2S } from './SectionHead';

const isM = (id: string) => /^M\d+$/.test(id);

/** 본 천체 id 모음 (기록이 바뀌면 다시 셈). 아직 못 읽었으면 undefined */
export function useSeen() {
  return useLiveQuery(async () => {
    const set = new Set<string>();
    for (const o of await db.observations.toArray()) if (o.rating >= 2) set.add(o.objectId);
    return set;
  }, []);
}

function Bar({ label, n, of }: { label: string; n: number; of: number }) {
  const pct = of ? Math.round((n / of) * 100) : 0;
  return (
    <div className="my-2.5">
      <div className="mb-1.5 flex justify-between text-s text-mute"><span>{label}</span><b className="tabular-nums text-ink">{n} / {of}</b></div>
      <div className="h-2 overflow-hidden rounded-full bg-[rgba(255,255,255,.07)]" role="progressbar" aria-label={`${label} ${n} / ${of}`} aria-valuemin={0} aria-valuemax={of} aria-valuenow={n}><i className="block h-full min-w-[2px] rounded-[inherit] bg-[linear-gradient(90deg,#b98a3a,var(--gold))]" style={{ width: `${pct}%` }} /></div>
    </div>
  );
}

export function Collection({ results, tz, onOpen, total }: { results: EvalResult[]; tz: number; onOpen: (id: string) => void; total: number }) {
  const seen = useSeen();
  const minAlt = useStore(s => s.minAlt);
  if (!seen || !results.length) return null;
  const mSeen = [...seen].filter(isM).length;
  // 오늘 밤 실제로 볼 수 있는(난이도 '안 보임' 제외) 메시에 중 안 본 것, 추천순 3개. 다 봤으면 메시에 밖에서
  const visible = results.filter(r => r.cls !== 'none' && !seen.has(r.o.id) && r.o.t !== 'moon' && r.o.t !== 'planet');
  const mNew = visible.filter(r => isM(r.o.id)).sort((a, b) => b.rec - a.rec);
  const next = (mNew.length ? mNew : visible.sort((a, b) => b.rec - a.rec)).slice(0, 3).sort((a, b) => a.best.ms - b.best.ms);
  return (
    <section className={band('colPanel')} aria-labelledby="colT">
      <div className={wrap()}>
        <div className="sh mb-4 flex items-end justify-between gap-3"><div><h2 id="colT" className={H2S}>내 수집</h2>
          <p className="mt-1 mb-0 text-s text-mute">{seen.size ? '관측 기록에 「겨우 보임」 이상으로 남긴 천체가 채워져요.' : '관측을 기록하면 여기에 하나씩 채워져요.'}</p></div></div>
        <Bar label="메시에 천체" n={mSeen} of={110} />
        <Bar label="이 앱의 전체 천체" n={seen.size} of={total} />
        {next.length > 0 && <>
          <h3 className="mt-4 mb-1 text-ui text-ink">{mNew.length ? `오늘 밤 처음 만날 수 있는 메시에 ${mNew.length}개` : '오늘 밤 처음 만날 수 있는 천체'}</h3>
          <ol className="m-0 grid list-none gap-1 p-0 [&>li]:flex [&>li]:items-center [&>li]:gap-1 [&>li]:border-b [&>li]:border-line">
            {next.map(r => (
              <li key={r.o.id}>
                <button className="planItem flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 border-0 bg-transparent px-0.5 py-2 text-left text-ink [&_svg]:size-7 [&_svg]:flex-none" onClick={() => onOpen(r.o.id)}>
                  <span className="w-11 flex-none font-bold tabular-nums text-gold">{fmtTime(r.best.ms, tz)}</span>
                  <Ic t={r.o.t} />
                  <span className="grid min-w-0 [&_small]:text-xs [&_small]:text-mute">{dispName(r.o)}<small>{r.dir}쪽 {Math.round(r.best.alt)}° · {TYPE_KO[r.o.t]}</small></span>
                </button>
                <PlanStar id={r.o.id} name={dispName(r.o)} />
              </li>
            ))}
          </ol>
        </>}
        {!next.length && <p className="text-s text-mute">오늘 밤 고도 {minAlt}° 위로 보이는 천체는 모두 본 적 있어요.</p>}
      </div>
    </section>
  );
}
