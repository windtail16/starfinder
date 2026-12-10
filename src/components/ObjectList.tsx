import { PlanStar } from './Plan';
import { SectionHead } from './SectionHead';
import { useMedia } from '../hooks';
import { useEffect, useState } from 'react';
import { RANK, TYPE_KO, dispName, fmtTime, subName } from '../lib/format';
import { useStore } from '../store';
import { Ic } from './Icons';
import { Lv, CloudTag } from './common';
import { Detail } from './Detail';
import type { EvalResult, Night, ObjType, Cloud } from '../lib/types';
import { SkRows, Sk } from './Skeleton';
import { useSeen } from './Collection';
import { cn } from '../lib/cn';
import { TBL, band, chip, input, wrap } from './ui/cls';
import { useShallow } from 'zustand/react/shallow';

const PAGE = 20;
const ORDER: ('all' | ObjType)[] = ['all', 'moon', 'planet', 'open', 'globular', 'nebula', 'planetary', 'galaxy', 'double', 'star'];

export function ObjectList({ results, n, cloudAt, ready, pickIds = [] }: { results: EvalResult[]; n: Night; cloudAt?: (ms: number) => Cloud | null; ready: boolean; pickIds?: string[] }) {
  const s = useStore(useShallow(x => ({ lvF: x.lvF, minAlt: x.minAlt, q: x.q, seenF: x.seenF, selId: x.selId, set: x.set, sortF: x.sortF, typeF: x.typeF })));
  const [sheet, setSheet] = useState(false);
  const [limit, setLimit] = useState(PAGE);
  const q = s.q.trim().toLowerCase().replace(/\s+/g, '');
  // 난이도 범위·검색어로 먼저 거르고, 종류별 개수도 이 기준으로 셈 (필터 칩 숫자 = 누르면 나오는 개수)
  const seen = useSeen();
  let base = results.filter(r => RANK[r.cls] >= RANK[s.lvF]);
  if (s.seenF && seen) base = base.filter(r => !seen.has(r.o.id));
  if (q) base = base.filter(r => [r.o.id, r.o.name, r.o.en, r.o.alt].filter(Boolean).join('|').toLowerCase().replace(/\s+/g, '').includes(q));
  const counts: Record<string, number> = {};
  base.forEach(r => { counts[r.o.t] = (counts[r.o.t] || 0) + 1; });
  const types = ORDER.filter(t => t === 'all' || counts[t] || t === s.typeF);
  const typeF = s.typeF;
  let list = base.filter(r => typeF === 'all' || r.o.t === typeF);
  const by = { rec: (a: EvalResult, b: EvalResult) => b.rec - a.rec, time: (a: EvalResult, b: EvalResult) => a.best.ms - b.best.ms, alt: (a: EvalResult, b: EvalResult) => b.best.alt - a.best.alt, mag: (a: EvalResult, b: EvalResult) => a.o.mag - b.o.mag }[s.sortF];
  // 검색·필터를 안 쓰면 위 추천 카드와 겹치는 천체는 빼고 보여 줌
  const plain = !q && typeF === 'all' && s.lvF === 'hard' && !s.seenF;
  const before = list.length;
  if (plain) list = list.filter(r => !pickIds.includes(r.o.id));
  const hidPicks = before - list.length;
  list = [...list].sort(by);
  useEffect(() => { setLimit(PAGE); }, [q, typeF, s.lvF, s.sortF, s.seenF, n]);
  const total = list.length;
  const shown = list.slice(0, limit);
  const nOn = +(typeF !== 'all') + +(s.lvF !== 'hard') + +(s.sortF !== 'rec') + +s.seenF;
  const sel = s.selId ? results.find(r => r.o.id === s.selId) ?? null : null;
  const tz = n.tzMin;
  const desk = useMedia('(min-width: 1100px)');
  // PC: 상세는 오른쪽에서 열리는 패널(목록 자리를 지킴). ESC로 닫기
  useEffect(() => {
    if (!desk || !sel) return;
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') s.set({ selId: null }); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [desk, sel, s]);
  const pickRow = (id: string) => { s.set({ selId: id }); if (window.innerWidth <= 980) document.getElementById('detail')?.scrollIntoView({ block: 'start' }); };
  return (
    <section className={band()}>
      <div className={wrap()}>
        <SectionHead title={plain ? '그 밖에 볼 수 있는 천체' : '검색 결과'} />
        <div className="fbar sticky top-0 z-5 mt-1.5 mb-2.5 flex flex-wrap items-start gap-2.5 border-b border-line bg-bg py-3 [html.tbOn_&]:top-[53px]">
          <div className="order-1 flex flex-[1_1_320px] gap-2">
            <input className={input()} type="search" placeholder="이름·번호 검색 (예: 목성, M13)" value={s.q} onChange={e => s.set({ q: e.target.value })} />
            <button className={chip({}, 'fbtn hidden whitespace-nowrap upto700:inline-flex upto700:items-center upto700:gap-1.5')} aria-expanded={sheet} onClick={() => setSheet(true)}>필터{nOn ? ` · ${nOn}` : ''}</button>
          </div>
          <div className={cn('contents upto700:invisible upto700:fixed upto700:inset-x-0 upto700:bottom-0 upto700:z-41 upto700:grid upto700:max-h-[75vh] upto700:gap-3 upto700:overflow-auto upto700:rounded-t-[18px] upto700:border-t upto700:border-line upto700:bg-panel upto700:px-[max(5vw,16px)] upto700:pt-4 upto700:pb-[calc(20px+env(safe-area-inset-bottom))] upto700:transition-transform upto700:duration-250 upto700:ease-[ease] upto700:[transform:translateY(105%)]', sheet && 'upto700:visible upto700:[transform:none]')} role="group" aria-label="목록 필터">
            <div className="hidden upto700:order-0 upto700:flex upto700:items-center upto700:justify-between"><b>필터</b><button className={chip()} onClick={() => setSheet(false)}>적용</button></div>
            <div className="order-3 flex flex-[1_1_100%] flex-wrap gap-2 upto700:order-1">
              {!ready ? <><Sk inline w={64} h={40} r={20} /> <Sk inline w={88} h={40} r={20} /> <Sk inline w={96} h={40} r={20} /></> : types.map(t => <button key={t} className={chip()} aria-pressed={t === typeF} onClick={() => s.set({ typeF: t })}>{t === 'all' ? `전체 ${base.length}` : `${TYPE_KO[t]} ${counts[t] ?? 0}`}</button>)}
            </div>
            <div className="order-2 flex flex-wrap gap-2">
              <select className={input('w-auto upto700:w-full')} aria-label="난이도 범위" value={s.lvF} onChange={e => s.set({ lvF: e.target.value as EvalResult['cls'] })}><option value="hard">어려운 천체까지</option><option value="medium">보통까지</option><option value="easy">쉬운 것만</option><option value="none">안 보이는 천체도</option></select>
              <select className={input('w-auto upto700:w-full')} aria-label="정렬" value={s.sortF} onChange={e => s.set({ sortF: e.target.value as typeof s.sortF })}><option value="rec">추천순</option><option value="time">가장 좋은 시각순</option><option value="alt">고도 높은 순</option><option value="mag">밝은 순</option></select>
              {!!seen?.size && <button className={chip()} aria-pressed={s.seenF} onClick={() => s.set({ seenF: !s.seenF })}>안 본 것만</button>}
              <button className={chip()} onClick={() => s.set({ typeF: 'all', lvF: 'hard', sortF: 'rec', seenF: false })}>초기화</button>
            </div>
          </div>
          {sheet && <div className="fixed inset-0 z-40 bg-[rgba(2,3,10,.6)]" onClick={() => setSheet(false)} />}
        </div>
        <div className={cn('grid grid-cols-[minmax(0,1fr)_minmax(0,420px)] items-start gap-6 upto980:grid-cols-1', desk && 'grid-cols-[minmax(0,1fr)]')}>
          <div style={{ overflowX: 'auto' }}>
            <table className={TBL}>
              <thead><tr><th>천체</th><th>난이도</th><th className="num">가장 좋은 때</th><th className="num hide-s">고도·방향</th><th className="num hide-s">밝기</th></tr></thead>
              <tbody aria-busy={!ready}>
                {!ready ? <SkRows /> : shown.map(r => (
                  <tr key={r.o.id} className={r.o.id === s.selId ? 'sel' : ''} onClick={() => pickRow(r.o.id)}>
                    <td><div className="nm"><PlanStar id={r.o.id} name={dispName(r.o)} /><Ic t={r.o.t} /><div>{dispName(r.o)}{seen?.has(r.o.id) && <span className="seenTag ml-1.5 inline-block rounded-full bg-[rgba(80,200,120,.12)] px-1.5 py-px align-middle text-xs text-[#9fe3b4]" title="관측 기록에 있음">봤음</span>}<small>{TYPE_KO[r.o.t]}{subName(r.o) ? ' · ' + subName(r.o) : ''}</small></div></div></td>
                    <td><Lv c={r.cls} /></td>
                    <td className="num">{fmtTime(r.best.ms, tz)}<CloudTag v={r.best.cloud} /><small>{fmtTime(r.first, tz)}–{fmtTime(r.last, tz)}</small></td>
                    <td className="num hide-s">{Math.round(r.best.alt)}° {r.dir}</td>
                    <td className="num hide-s">{r.o.t === 'moon' ? '–' : r.o.mag.toFixed(1) + '등급'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {ready && total > limit && <button className={chip({}, 'mx-auto mt-3 mb-1 block min-w-[200px]')} onClick={() => setLimit(l => l + 40)}>더 보기 ({total - limit}개 더)</button>}
            <p className="text-s text-mute">{!ready ? <Sk inline w={220} h={12} /> : total ? `${Math.min(limit, total)} / ${total}개${hidPicks ? ` (위 추천 ${hidPicks}개 제외)` : ''} · 시각 아래 작은 글씨는 고도 ${s.minAlt}° 이상으로 보이는 시간대` : '조건에 맞는 천체가 없어요.'}</p>
          </div>
          {!desk && <Detail r={sel} n={n} minAlt={+s.minAlt} cloudAt={cloudAt} />}
        </div>
        {desk && sel && (
          <div className="dpanel fixed top-3 right-3 bottom-3 z-35 w-[min(460px,38vw)] animate-dp-in overflow-auto rounded-[18px] border border-line bg-[#10152c] shadow-[-20px_0_50px_rgba(0,0,0,.5)] [html.tbOn_&]:top-[62px] [&_.detail]:static [&_.detail]:max-h-none [&_.detail]:border-0 [&_.detail]:bg-transparent [&_.detail]:shadow-none" role="dialog" aria-label={`${dispName(sel.o)} 자세히`}>
            <button className={chip({ sm: true }, 'sticky top-2.5 z-2 float-right mt-2.5 mr-2.5')} onClick={() => s.set({ selId: null })} aria-label="닫기">닫기 ✕</button>
            <Detail r={sel} n={n} minAlt={+s.minAlt} cloudAt={cloudAt} />
          </div>
        )}
      </div>
    </section>
  );
}
