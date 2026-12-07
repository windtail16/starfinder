import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, endSession, RATING_TXT, type Session } from '../lib/log';
import { positionNow } from '../lib/snapshot';
import { dirName } from '../lib/engine';
import { TYPE_KO, dispName, fmtTime, RANK } from '../lib/format';
import { go } from '../route';
import { Ic } from './Icons';
import { Lv } from './common';
import { ObsSheet } from './ObsSheet';
import { ConditionsSheet } from './ConditionsSheet';
import type { EvalResult, Cloud } from '../lib/types';

/** 현장 기록 모드: 오늘 밤 목록을 체크리스트로, 누르면 바로 기록 */
export function FieldMode({ session, results, cloudAt }: { session: Session; results: EvalResult[]; cloudAt?: (ms: number) => Cloud | null }) {
  const obs = useLiveQuery(() => db.observations.where('sessionId').equals(session.id).toArray(), [session.id]) ?? [];
  const seenBefore = useLiveQuery(async () => new Set((await db.observations.toArray()).filter(o => o.sessionId !== session.id).map(o => o.objectId)), [session.id]);
  const [q, setQ] = useState('');
  const [all, setAll] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [cond, setCond] = useState(false);
  const [ending, setEnding] = useState(false);
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 60000); return () => clearInterval(t); }, []);

  const byObj = useMemo(() => { const m = new Map<string, typeof obs[number]>(); for (const o of obs) m.set(o.objectId, o); return m; }, [obs]);
  const tz = session.site.tzMin;
  const qq = q.trim().toLowerCase().replace(/\s+/g, '');
  let list = results.filter(r => all || r.cls !== 'none');
  if (qq) list = list.filter(r => [r.o.id, r.o.name, r.o.en, r.o.alt].filter(Boolean).join('|').toLowerCase().replace(/\s+/g, '').includes(qq));
  // 지금 떠 있는 것 먼저, 그다음 추천순
  const withPos = list.map(r => ({ r, pos: positionNow(r.o, session.site.lat, session.site.lon, now) }));
  withPos.sort((a, b) => +(b.pos.alt > 10) - +(a.pos.alt > 10) || +byObj.has(a.r.o.id) - +byObj.has(b.r.o.id) || b.r.rec - a.r.rec || RANK[b.r.cls] - RANK[a.r.cls]);
  const target = open ? results.find(r => r.o.id === open) : null;
  const elapsed = Math.max(0, Math.round((now - session.startAt) / 60000));

  return (
    <div className="field">
      <div className="fieldTop">
        <div>
          <b>{session.site.name}</b>
          <span className="small mute"> · {fmtTime(session.startAt, tz)} 시작 · {Math.floor(elapsed / 60)}시간 {elapsed % 60}분 · 기록 {obs.length}개</span>
        </div>
        <div className="row">
          <button className="chip" onClick={() => setCond(true)}>하늘 상태</button>
          <button className="chip" onClick={() => go('/')}>계획 화면</button>
          {ending
            ? <><button className="chip danger" onClick={async () => { await endSession(session.id); go(`/log/${session.id}`); }}>관측 끝내기</button><button className="chip" onClick={() => setEnding(false)}>계속</button></>
            : <button className="chip" onClick={() => setEnding(true)}>관측 종료</button>}
        </div>
      </div>
      <div className="fieldBar">
        <input className="inp" type="search" placeholder="천체 찾기 (예: M13, 목성)" value={q} onChange={e => setQ(e.target.value)} />
        <button className="chip" aria-pressed={all} onClick={() => setAll(!all)}>못 보는 것도</button>
      </div>
      <ul className="fieldList">
        {withPos.map(({ r, pos }) => {
          const done = byObj.get(r.o.id);
          const up = pos.alt > 10;
          return (
            <li key={r.o.id}>
              <button className={`fieldRow${done ? ' done' : ''}${up ? '' : ' down'}`} onClick={() => setOpen(r.o.id)}>
                <Ic t={r.o.t} />
                <span className="fName">{dispName(r.o)}<small>{TYPE_KO[r.o.t]}{r.o.name && r.o.id !== r.o.name ? ` · ${r.o.id}` : ''}</small></span>
                <span className="fNow">{up ? `${Math.round(pos.alt)}° ${dirName(pos.az)}` : '지평선 근처'}<small>최적 {fmtTime(r.best.ms, tz)}</small></span>
                <span className="fState">{done ? <span className="ok">✓ {RATING_TXT[done.rating]}</span> : <Lv c={r.cls} />}</span>
              </button>
            </li>
          );
        })}
        {!withPos.length && <li className="empty">찾는 천체가 없어요.</li>}
      </ul>
      {target && <ObsSheet session={session} obj={target.o} existing={byObj.get(target.o.id)} firstTime={!seenBefore?.has(target.o.id)} cloudAt={cloudAt} onClose={() => setOpen(null)} />}
      {cond && <ConditionsSheet session={session} onClose={() => setCond(false)} />}
    </div>
  );
}
