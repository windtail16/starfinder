import { useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, RATING_TXT, SEEING_TXT, deleteSession, exportAll, importAll, summarize, type Session, type Observation } from '../lib/log';
import { dirName } from '../lib/engine';
import { TYPE_KO, fmtTime, phaseName } from '../lib/format';
import { go } from '../route';
import { Ic } from './Icons';
import { ObsSheet } from './ObsSheet';
import { ConditionsSheet } from './ConditionsSheet';
import { AccountCard } from './AccountCard';
import { useCloud } from '../lib/cloud';
import { toCSV, toOAL } from '../lib/exporters';
const exportAs = (kind: 'csv' | 'oal', name: string, sessions: Session[], obs: Observation[]) =>
  kind === 'csv' ? download(`${name}.csv`, toCSV(sessions, obs), 'text/csv;charset=utf-8') : download(`${name}.oal.xml`, toOAL(sessions, obs), 'application/xml');
import type { CatalogObject } from '../lib/types';
import { FACTS, TBL, band, card, chip, cloudTag, row, wrap } from './ui/cls';
import { cn } from '../lib/cn';

const dateKo = (s: string) => { const [y, m, d] = s.split('-').map(Number); return `${y}년 ${m}월 ${d}일`; };
const download = (name: string, text: string, type = 'application/json') => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};

/** 관측 기록 목록 */
export function LogList() {
  const sessions = useLiveQuery(() => db.sessions.orderBy('startAt').reverse().toArray(), []) ;
  const counts = useLiveQuery(async () => {
    const m = new Map<string, Observation[]>();
    for (const o of await db.observations.toArray()) { const a = m.get(o.sessionId) ?? []; a.push(o); m.set(o.sessionId, a); }
    return m;
  }, []);
  const file = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState('');
  const signedIn = useCloud(c => !!c.user);
  const totalObj = counts ? new Set([...counts.values()].flat().map(o => o.objectId)).size : 0;
  const messier = counts ? new Set([...counts.values()].flat().filter(o => /^M\d+$/.test(o.objectId) && o.rating >= 2).map(o => o.objectId)).size : 0;
  return (
    <main className={band()}>
      <div className={wrap()}>
        <div className={row()} style={{ justifyContent: 'space-between' }}>
          <h1 style={{ fontSize: 'clamp(28px,4vw,40px)' }}>관측 기록</h1>
          <button className={chip()} onClick={() => go('/')}>계획 화면으로</button>
        </div>
        <AccountCard />
        {sessions && sessions.length > 0 && (
          <div className="mt-[18px] grid grid-cols-[repeat(auto-fit,minmax(170px,1fr))] gap-3 upto700:grid-cols-2">
            <div className="rounded-[14px] border border-line bg-panel px-4 py-3.5 [&>b]:block [&>b]:text-[clamp(20px,2.2vw,28px)] [&>b]:leading-[1.15] [&>b]:[overflow-wrap:anywhere] [&>span]:text-s [&>span]:text-mute"><b>{sessions.length}번</b><span>관측한 밤</span></div>
            <div className="rounded-[14px] border border-line bg-panel px-4 py-3.5 [&>b]:block [&>b]:text-[clamp(20px,2.2vw,28px)] [&>b]:leading-[1.15] [&>b]:[overflow-wrap:anywhere] [&>span]:text-s [&>span]:text-mute"><b>{totalObj}개</b><span>기록한 천체 (중복 제외)</span></div>
            <div className="rounded-[14px] border border-line bg-panel px-4 py-3.5 [&>b]:block [&>b]:text-[clamp(20px,2.2vw,28px)] [&>b]:leading-[1.15] [&>b]:[overflow-wrap:anywhere] [&>span]:text-s [&>span]:text-mute"><b>{messier} / 110</b><span>본 메시에 천체</span></div>
          </div>
        )}
        <div className="mt-[18px] grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-3.5">
          {sessions === undefined ? null : sessions.length === 0 ? (
            <p className="col-span-full py-[30px] text-mute">아직 기록이 없어요. 계획 화면에서 "관측 시작"을 누르면 오늘 밤 관측이 여기에 쌓여요.</p>
          ) : sessions.map(s => {
            const obs = counts?.get(s.id) ?? [];
            const sum = summarize(obs);
            return (
              <button key={s.id} className={card()} onClick={() => go(`/log/${s.id}`)}>
                <div className={row()} style={{ justifyContent: 'space-between' }}>
                  <h3 className="text-xl">{dateKo(s.date)}</h3>
                  {s.endAt == null && <span className={cloudTag()} style={{ background: '#21406b' }}>관측 중</span>}
                </div>
                <div className="text-s text-mute">{s.site.name} · {fmtTime(s.startAt, s.site.tzMin)}{s.endAt ? `–${fmtTime(s.endAt, s.site.tzMin)}` : ''}</div>
                <div className="text-ui leading-[1.5]">천체 {sum.count}개 기록{sum.best ? ` · 가장 선명: ${sum.best.objectName}` : ''}</div>
                <div className="text-s text-mute">하늘 {s.conditions.sqmMeasured ?? s.conditions.sqmEst?.toFixed(1) ?? '–'} · 달 {Math.round(s.conditions.moonFrac * 100)}%{s.conditions.seeing ? ` · 시상 ${SEEING_TXT[s.conditions.seeing]}` : ''}</div>
              </button>
            );
          })}
        </div>
        <div className={row()} style={{ marginTop: 20 }}>
          <button className={chip()} onClick={async () => download(`starfinder-backup-${new Date().toLocaleDateString('sv-SE')}.json`, JSON.stringify(await exportAll(), null, 1))}>백업 파일 내보내기</button>
          <button className={chip()} onClick={() => file.current?.click()}>백업 파일 가져오기</button>
          {sessions && sessions.length > 0 && <>
            <button className={chip()} onClick={async () => exportAs('csv', `starfinder-${new Date().toLocaleDateString('sv-SE')}`, sessions, await db.observations.toArray())}>엑셀용 CSV</button>
            <button className={chip()} title="SkySafari·AstroPlanner 등 관측 기록 프로그램에서 읽는 국제 표준 형식" onClick={async () => exportAs('oal', `starfinder-${new Date().toLocaleDateString('sv-SE')}`, sessions, await db.observations.toArray())}>OAL 표준(XML)</button>
          </>}
          <input ref={file} type="file" accept="application/json,.json" hidden onChange={async e => {
            const f = e.target.files?.[0]; if (!f) return;
            try { const r = await importAll(JSON.parse(await f.text())); setMsg(`가져왔어요: 새 기록 ${r.added}개, 갱신 ${r.updated}개`); }
            catch (err) { setMsg(String((err as Error).message || err)); }
            e.target.value = '';
          }} />
        </div>
        <p className="text-s text-mute" style={{ marginTop: 8 }}>{msg || (signedIn ? '기록은 이 기기와 계정에 함께 저장돼요. 백업 파일은 따로 보관하고 싶을 때만 쓰면 돼요.' : '기록은 이 기기의 브라우저에만 저장돼요. 로그인하거나, 기기를 바꾸기 전에 백업 파일을 내보내 두세요.')}</p>
      </div>
    </main>
  );
}

/** 세션 상세 (인쇄하면 보고서 형태) */
export function SessionView({ id, catalog }: { id: string; catalog: CatalogObject[] | null }) {
  const s = useLiveQuery(() => db.sessions.get(id), [id]);
  const obs = useLiveQuery(() => db.observations.where('sessionId').equals(id).sortBy('observedAt'), [id]) ?? [];
  const [edit, setEdit] = useState<Observation | null>(null);
  const [cond, setCond] = useState(false);
  const [del, setDel] = useState(false);
  if (s === undefined) return <main className={band()}><div className={wrap()}><p className="py-[30px] text-mute">불러오는 중…</p></div></main>;
  if (s === null) return <main className={band()}><div className={wrap()}><p className="py-[30px] text-mute">기록을 찾을 수 없어요.</p><button className={chip()} onClick={() => go('/log')}>기록 목록</button></div></main>;
  const c = s.conditions, tz = s.site.tzMin;
  const objOf = (o: Observation): CatalogObject => catalog?.find(x => x.id === o.objectId) ?? { id: o.objectId, name: o.objectName, t: o.objectType, ra: 0, dec: 0, mag: 0, size: 0, sb: 0 };
  const rows: [string, string][] = [
    ['관측지', `${s.site.name} (${s.site.lat.toFixed(3)}, ${s.site.lon.toFixed(3)})`],
    ['시간', `${fmtTime(s.startAt, tz)} – ${s.endAt ? fmtTime(s.endAt, tz) : '진행 중'}`],
    ['장비', s.equipment.label],
    ['하늘 밝기', `${c.sqmMeasured != null ? `측정 ${c.sqmMeasured}` : ''}${c.sqmMeasured != null && c.sqmEst != null ? ' · ' : ''}${c.sqmEst != null ? `추정 ${c.sqmEst.toFixed(2)}` : ''} mag/arcsec² (보틀 ${c.bortle}${c.bortleAuto ? ', 추정' : ''})`],
    ['달', `${Math.round(c.moonFrac * 100)}% · ${phaseName(c.moonPhaseDeg)}`],
    ['시상 · 투명도', `${c.seeing ? SEEING_TXT[c.seeing] : '–'} · ${c.transparency ? SEEING_TXT[c.transparency] : '–'}`],
    ['맨눈 한계등급', c.nelm != null ? String(c.nelm) : '–'],
    ['날씨', [c.cloudAtStart != null ? `시작 때 구름 ${Math.round(c.cloudAtStart * 100)}%` : '', c.temp != null ? `${Math.round(c.temp)}°C` : '', c.dew != null ? `이슬점 ${Math.round(c.dew)}°C` : '', c.wind != null ? `바람 ${Math.round(c.wind)}m/s` : '', c.weatherNote ?? ''].filter(Boolean).join(' · ') || '–'],
  ];
  return (
    <main className={band('print:p-0 print:[&_.text-mute]:!text-[#555] print:[&_small]:!text-[#555]')}>
      <div className={wrap()}>
        <div className={row('print:hidden')} style={{ justifyContent: 'space-between', marginBottom: 12 }}>
          <button className={chip()} onClick={() => go('/log')}>← 기록 목록</button>
          <div className={row()}>
            {s.endAt == null && <button className={chip()} onClick={() => go('/field')}>이어서 기록</button>}
            <button className={chip()} onClick={() => setCond(true)}>하늘 상태·메모 고치기</button>
            <button className={chip()} onClick={() => window.print()}>인쇄 · PDF로 저장</button>
            <button className={chip()} onClick={() => exportAs('csv', `starfinder-${s.date}`, [s], obs)}>CSV</button>
            <button className={chip()} onClick={() => exportAs('oal', `starfinder-${s.date}`, [s], obs)}>OAL(XML)</button>
          </div>
        </div>
        <h1 style={{ fontSize: 'clamp(26px,3.6vw,38px)' }}>{dateKo(s.date)} 관측 보고서</h1>
        <p className="text-mute" style={{ margin: '6px 0 16px' }}>천체 {obs.length}개 · Starfinder로 기록</p>
        <dl className={cn(FACTS, 'mx-0 mt-2 mb-3')}>{rows.map(([k, v]) => <div key={k} style={{ display: 'contents' }}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
        {s.notes && <p style={{ whiteSpace: 'pre-wrap' }}>{s.notes}</p>}
        <h2 className="m-0 text-h2 leading-[1.3] tracking-[-.01em]" style={{ margin: '24px 0 8px' }}>관측한 천체</h2>
        {obs.length === 0 ? <p className="py-[30px] text-mute">아직 기록한 천체가 없어요.</p> : (
          <table className={cn(TBL, 'print:[&_td]:!border-[#ccc] print:[&_td]:text-[#111] print:[&_th]:!border-[#ccc] print:[&_th]:text-[#111] print:[&_.ic]:!text-[#333]')}>
            <thead><tr><th>시각</th><th>천체</th><th>보인 정도</th><th className="num">고도</th><th>배율·필터</th><th>메모</th></tr></thead>
            <tbody>
              {obs.map(o => (
                <tr key={o.id} onClick={() => setEdit(o)}>
                  <td className="num" style={{ textAlign: 'left' }}>{fmtTime(o.observedAt, tz)}</td>
                  <td><div className="nm"><Ic t={o.objectType} /><div>{o.objectName}<small>{TYPE_KO[o.objectType]}{o.objectName !== o.objectId ? ` · ${o.objectId}` : ''}{o.tags?.includes('첫 관측') ? ' · 첫 관측' : ''}</small></div></div></td>
                  <td>{o.rating} · {RATING_TXT[o.rating]}</td>
                  <td className="num">{o.altitude != null ? `${Math.round(o.altitude)}° ${o.azimuth != null ? dirName(o.azimuth) : ''}` : '–'}</td>
                  <td>{o.magnification ? `${o.magnification}배` : '–'}{o.filter ? ` · ${o.filter}` : ''}</td>
                  <td style={{ whiteSpace: 'pre-wrap' }}>{o.description ?? ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <p className="text-s text-mute print:hidden" style={{ marginTop: 8 }}>줄을 누르면 고칠 수 있어요.</p>
        <div className={row('print:hidden')} style={{ marginTop: 24 }}>
          {del ? <><button className={chip({ danger: true })} onClick={async () => { await deleteSession(s.id); go('/log'); }}>이 밤의 기록 모두 지우기</button><button className={chip()} onClick={() => setDel(false)}>취소</button></>
            : <button className={chip()} onClick={() => setDel(true)}>이 관측 지우기</button>}
        </div>
      </div>
      {edit && <ObsSheet session={s} obj={objOf(edit)} existing={edit} onClose={() => setEdit(null)} />}
      {cond && <ConditionsSheet session={s} onClose={() => setCond(false)} />}
    </main>
  );
}
