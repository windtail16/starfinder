import { RANK, TYPE_KO, dispName, fmtTime } from '../lib/format';
import { useStore } from '../store';
import { Ic } from './Icons';
import { Lv, CloudTag } from './common';
import type { EvalResult } from '../lib/types';
import { SkCards } from './Skeleton';

/** 오늘 조건에서 잘 보이면서 볼거리가 뚜렷한 상위 5개 */
export const topPicks = (results: EvalResult[]) => results
  .filter(r => (r.cls === 'easy' || r.cls === 'medium') && (r.best.cloud ?? 0) < 0.7)
  .sort((a, b) => b.wow + RANK[b.cls] - (a.wow + RANK[a.cls]) || b.best.m - a.best.m)
  .slice(0, 5);

export function Picks({ picks, tz, onPick, ready }: { picks: EvalResult[]; tz: number; onPick: (id: string) => void; ready: boolean }) {
  const set = useStore(s => s.set);
  return (
    <section className="band">
      <div className="wrap">
        <h2 style={{ fontSize: 26 }}>오늘 밤의 추천 대상</h2>
        <p className="mute small" style={{ margin: '6px 0 0' }}>하늘 밝기·달·구름을 따져 고른 5개예요. 누르면 고도 그래프와 찾는 법이 나와요.</p>
        <div className="picks" aria-busy={!ready}>
          {!ready ? <SkCards /> : picks.length ? picks.map(r => (
            <button className="card" key={r.o.id} onClick={() => { set({ lvF: 'none', typeF: 'all', q: '' }); onPick(r.o.id); }}>
              <div className="hd"><Ic t={r.o.t} /><div><h3>{dispName(r.o)}</h3><div className="meta">{TYPE_KO[r.o.t]}{r.o.name && r.o.id !== r.o.name ? ' · ' + r.o.id : ''}</div></div></div>
              <div className="row" style={{ justifyContent: 'space-between' }}><Lv c={r.cls} /><span className="when">{fmtTime(r.best.ms, tz)} · {r.dir} {Math.round(r.best.alt)}°<CloudTag v={r.best.cloud} /></span></div>
              <div className="look">{r.look}</div>
            </button>
          )) : <p className="empty">오늘 조건에선 추천할 만한 천체가 없어요. 날짜나 관측지를 바꿔 보세요.</p>}
        </div>
      </div>
    </section>
  );
}
