import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, endSession, RATING_TXT, type Session } from '../lib/log';
import { positionNow } from '../lib/snapshot';
import { dirName, sunAndSidereal } from '../lib/engine';
import { useStore } from '../store';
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
  const red = useStore(st => st.red);
  const setStore = useStore(st => st.set);
  const awake = useWakeLock();

  // 현장 모드 동안: 떠 있는 적색 버튼 숨김(아래 버튼줄로 대신), 해가 진 뒤 들어오면 적색 모드 자동 켜기(한 번만)
  useEffect(() => {
    document.documentElement.classList.add('fieldmode');
    const { subLat, subLon } = sunAndSidereal(new Date());
    const r = Math.PI / 180, { lat, lon } = session.site;
    const sunAlt = Math.asin(Math.sin(lat * r) * Math.sin(subLat * r) + Math.cos(lat * r) * Math.cos(subLat * r) * Math.cos((lon - subLon) * r)) / r;
    if (sunAlt < -6) setStore({ red: true });
    return () => document.documentElement.classList.remove('fieldmode');
  }, [session.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const byObj = useMemo(() => { const m = new Map<string, typeof obs[number]>(); for (const o of obs) m.set(o.objectId, o); return m; }, [obs]);
  const tz = session.site.tzMin;
  const qq = q.trim().toLowerCase().replace(/\s+/g, '');
  let list = results.filter(r => all || r.cls !== 'none');
  if (qq) list = list.filter(r => [r.o.id, r.o.name, r.o.en, r.o.alt].filter(Boolean).join('|').toLowerCase().replace(/\s+/g, '').includes(qq));
  // 지금 떠 있는 것 먼저, 그다음 추천순
  const withPos = list.map(r => ({ r, pos: positionNow(r.o, session.site.lat, session.site.lon, now) }));
  // 볼 목록에 담은 것(아직 기록 안 한 것)을 맨 위로
  const planned = new Set(useStore.getState().plans[useStore.getState().date] ?? []);
  const pl = (id: string) => +(planned.has(id) && !byObj.has(id));
  withPos.sort((a, b) => pl(b.r.o.id) - pl(a.r.o.id) || +(b.pos.alt > 10) - +(a.pos.alt > 10) || +byObj.has(a.r.o.id) - +byObj.has(b.r.o.id) || b.r.rec - a.r.rec || RANK[b.r.cls] - RANK[a.r.cls]);
  const target = open ? results.find(r => r.o.id === open) : null;
  const elapsed = Math.max(0, Math.round((now - session.startAt) / 60000));

  return (
    <div className="field">
      <div className="fieldTop">
        <b>{session.site.name}</b>
        <span className="small mute">{fmtTime(session.startAt, tz)} 시작 · {Math.floor(elapsed / 60)}시간 {elapsed % 60}분</span>
        <span className="fCount">기록 {obs.length}</span>
      </div>
      <div className="fieldBar">
        <input className="inp" type="search" placeholder="천체 찾기 (예: M13, 목성)" value={q} onChange={e => setQ(e.target.value)} />
        <button className="chip" aria-pressed={all} onClick={() => setAll(!all)}>안 보이는 천체도</button>
      </div>
      <ul className="fieldList">
        {withPos.map(({ r, pos }) => {
          const done = byObj.get(r.o.id);
          const up = pos.alt > 10;
          return (
            <li key={r.o.id}>
              <button className={`fieldRow${done ? ' done' : ''}${up ? '' : ' down'}`} onClick={() => setOpen(r.o.id)}>
                <Ic t={r.o.t} />
                <span className="fName">{dispName(r.o)}
                  <small>{planned.has(r.o.id) && <em className="fPlan">볼 목록 · </em>}{TYPE_KO[r.o.t]}{r.o.name && r.o.id !== r.o.name ? ` · ${r.o.id}` : ''}</small>
                  <span className="fNow">{up ? <><b>{Math.round(pos.alt)}°</b> {dirName(pos.az)}</> : '지평선 근처'} · 가장 좋은 때 {fmtTime(r.best.ms, tz)}</span>
                </span>
                <span className="fState">{done ? <span className="ok">✓ {RATING_TXT[done.rating]}</span> : <Lv c={r.cls} />}</span>
              </button>
            </li>
          );
        })}
        {!withPos.length && <li className="empty">찾는 천체가 없어요.</li>}
      </ul>
      <nav className="fieldDock" aria-label="현장 모드 메뉴">
        {ending ? <>
          <span className="small">관측을 끝낼까요?</span>
          <button className="chip" onClick={() => setEnding(false)}>계속하기</button>
          <button className="chip danger" onClick={async () => { await endSession(session.id); go(`/log/${session.id}`); }}>끝내기</button>
        </> : <>
          <button onClick={() => setCond(true)}><span aria-hidden="true">☁</span>하늘 상태</button>
          <button aria-pressed={red} onClick={() => setStore({ red: !red })}><span aria-hidden="true">●</span>적색 모드</button>
          <button onClick={() => go('/sky')}><span aria-hidden="true">✦</span>하늘 보기</button>
          <button onClick={() => go('/')}><span aria-hidden="true">☰</span>계획 화면</button>
          <button onClick={() => setEnding(true)}><span aria-hidden="true">■</span>관측 종료</button>
        </>}
        {awake === false && !ending && <span className="fAwake small mute">이 브라우저는 화면 꺼짐 방지를 지원하지 않아요</span>}
      </nav>
      {target && <ObsSheet session={session} obj={target.o} existing={byObj.get(target.o.id)} firstTime={!seenBefore?.has(target.o.id)} cloudAt={cloudAt} onClose={() => setOpen(null)} />}
      {cond && <ConditionsSheet session={session} onClose={() => setCond(false)} />}
    </div>
  );
}

/** 현장 모드 동안 화면이 꺼지지 않게 (지원 브라우저만). null=확인 중, true=켜짐, false=미지원 */
function useWakeLock() {
  const [ok, setOk] = useState<boolean | null>(null);
  useEffect(() => {
    type WL = { release(): Promise<void> };
    const nav = navigator as Navigator & { wakeLock?: { request(t: 'screen'): Promise<WL> } };
    if (!nav.wakeLock) { setOk(false); return; }
    let lock: WL | null = null, live = true;
    const get = () => nav.wakeLock!.request('screen').then(l => { if (live) { lock = l; setOk(true); } else void l.release(); }).catch(() => setOk(false));
    void get();
    // 다른 앱에 갔다 오면 잠금이 풀리므로 다시 요청
    const onVis = () => { if (document.visibilityState === 'visible') void get(); };
    document.addEventListener('visibilitychange', onVis);
    return () => { live = false; document.removeEventListener('visibilitychange', onVis); void lock?.release(); };
  }, []);
  return ok;
}
