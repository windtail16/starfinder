/* 볼 목록: 천체를 담아 두고(☆) 시각순으로 보기 · 휴대폰으로 보내기(QR·링크) · 인쇄 */
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useStore } from '../store';
import { dispName, fmtTime, nightOf, shortDate, TYPE_KO } from '../lib/format';
import { fists } from '../lib/labels';
import { act } from '../lib/analytics';
import { toast } from './Toast';
import { downloadIcs } from '../lib/ics';
import { Dialog } from './ui/Dialog';
import { Ic } from './Icons';
import type { EvalResult } from '../lib/types';
import { cn } from '../lib/cn';
import { band, chip, input, primary, row, wrap } from './ui/cls';
import { H2S } from './SectionHead';
import { useShallow } from 'zustand/react/shallow';

/** 담기 별 버튼 */
export function PlanStar({ id, name, big, overlay }: { id: string; name: string; big?: boolean; overlay?: boolean }) {
  const date = useStore(s => s.date);
  const on = useStore(s => (s.plans[s.date] ?? []).includes(id));
  const toggle = useStore(s => s.togglePlan);
  return (
    <button type="button" data-overlay={overlay || undefined} className={cn('pstar inline-flex size-[30px] flex-none cursor-pointer items-center justify-center gap-1.5 rounded-full border-0 bg-transparent p-0 text-mute hover:text-gold aria-pressed:text-gold', big && 'h-auto min-h-10 w-auto rounded-full border border-line px-3.5 text-ui aria-pressed:border-[rgba(255,210,122,.5)] aria-pressed:bg-[rgba(255,210,122,.08)]', overlay && 'absolute top-2.5 right-2.5 size-9 bg-[rgba(10,13,30,.6)]')} aria-pressed={on} aria-label={on ? `${name} 볼 목록에서 빼기` : `${name} 볼 목록에 담기`} title={on ? '볼 목록에서 빼기' : '볼 목록에 담기'}
      onClick={e => { e.stopPropagation(); toggle(date, id); if (!on) act('plan-add'); }}>
      <svg viewBox="0 0 24 24" width={big ? 18 : 16} height={big ? 18 : 16} aria-hidden="true"><path d="M12 3.2l2.6 5.5 6 .8-4.4 4.1 1.1 5.9L12 16.6l-5.3 2.9 1.1-5.9L3.4 9.5l6-.8z" fill={on ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" /></svg>
      {big && <span>{on ? '볼 목록에 담음' : '볼 목록에 담기'}</span>}
    </button>
  );
}

export const planItems = (results: EvalResult[], ids: string[]) =>
  ids.map(id => results.find(r => r.o.id === id)).filter((r): r is EvalResult => !!r).sort((a, b) => a.best.ms - b.best.ms);

/** 공유 링크: 관측지·날짜·목록을 주소에 담음(로그인 없이 다른 기기로) */
export function planLink(date: string, lat: number, lon: number, site: string, ids: string[]) {
  const q = new URLSearchParams({ d: date, la: lat.toFixed(3), lo: lon.toFixed(3), n: site, o: ids.join(',') });
  return `${location.origin}${location.pathname}#/plan?${q.toString()}`;
}

/** 볼 목록을 캘린더 일정 하나로: 첫 천체 15분 전 ~ 마지막 천체 1시간 뒤, 1시간 전 알림 */
function calPlan(items: EvalResult[], site: string, date: string, tz: number) {
  const a = items[0].best.ms - 15 * 60000, b = items[items.length - 1].best.ms + 60 * 60000;
  const desc = items.map(r => `${fmtTime(r.best.ms, tz)} ${dispName(r.o)} — ${r.dir}쪽 ${Math.round(r.best.alt)}°`).join('\n');
  downloadIcs(`starfinder-plan-${date}`, [{ start: a, minutes: Math.max(60, Math.round((b - a) / 60000)), title: `🔭 별 보기 · ${site}`, desc: `${desc}\n\n${planLink(date, useStore.getState().lat, useStore.getState().lon, site, items.map(r => r.o.id))}`, place: site, uid: `plan-${date}`, alarmMin: 60 }]);
  toast('캘린더 파일을 열면 일정으로 추가돼요');
}

/** 볼 목록 패널 */
export function PlanPanel({ results, tz, onOpen, compact }: { results: EvalResult[]; tz: number; onOpen: (id: string) => void; compact?: boolean }) {
  const s = useStore(useShallow(x => ({ date: x.date, plans: x.plans, site: x.site })));
  const ids = s.plans[s.date] ?? [];
  const items = planItems(results, ids);
  const [share, setShare] = useState(false);
  if (!items.length && !compact) return null;
  return (
    <section className={band('planPanel')} aria-labelledby="planT">
      <div className={wrap()}>
        <div className="sh mb-4 flex items-end justify-between gap-3"><div><h2 id="planT" className={H2S}>{nightOf(s.date)} 볼 목록 <span className="ml-1 inline-grid h-6 min-w-6 place-items-center rounded-full bg-[rgba(255,210,122,.15)] px-1.5 align-middle text-s text-gold">{items.length}</span></h2>
          {!items.length && <p className="mt-1 mb-0 text-s text-mute">천체 옆 ☆를 눌러 담으면 시각순으로 모여요. 휴대폰으로 보내거나 인쇄할 수 있어요.</p>}</div></div>
        {items.length > 0 && <>
          <ol className="m-0 grid list-none gap-1 p-0 [&>li]:flex [&>li]:items-center [&>li]:gap-1 [&>li]:border-b [&>li]:border-line">
            {items.map(r => (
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
          <div className={row('mt-3')}>
            <button className={primary({ sm: true })} onClick={() => { setShare(true); act('plan-share'); }}>휴대폰으로 보내기</button>
            <button className={chip({ sm: true })} onClick={() => { act('plan-print'); window.print(); }}>인쇄·PDF</button>
            <button className={chip({ sm: true })} onClick={() => { act('cal-plan'); calPlan(items, s.site, s.date, tz); }}>캘린더에 추가</button>
          </div>
        </>}
      </div>
      {share && <ShareSheet ids={items.map(r => r.o.id)} onClose={() => setShare(false)} />}
      {items.length > 0 && <PrintSheet items={items} tz={tz} />}
    </section>
  );
}

function ShareSheet({ ids, onClose }: { ids: string[]; onClose: () => void }) {
  const s = useStore(useShallow(x => ({ date: x.date, lat: x.lat, lon: x.lon, site: x.site })));
  const url = planLink(s.date, s.lat, s.lon, s.site, ids);
  const [svg, setSvg] = useState('');
  useEffect(() => {
    void import('qrcode-generator').then(({ default: qrcode }) => {
      const qr = qrcode(0, 'M'); qr.addData(url); qr.make();
      setSvg(qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true }));
    });
  }, [url]);
  const copy = async () => { try { await navigator.clipboard.writeText(url); toast('링크를 복사했어요'); } catch { toast('복사하지 못했어요. 링크를 길게 눌러 복사해 주세요'); } };
  return (
    <Dialog open onClose={onClose} title="휴대폰으로 보내기" footer={<>
      {'share' in navigator && <button className={chip({ sm: true })} onClick={() => void navigator.share({ title: '별 보기 계획', url }).catch(() => {})}>공유하기</button>}
      <button className={chip({ sm: true })} onClick={() => void copy()}>링크 복사</button>
      <button className={primary({ sm: true })} onClick={onClose}>닫기</button>
    </>}>
        <p className="m-0 text-s text-mute">휴대폰 카메라로 찍으면 {s.site} · {shortDate(s.date)} 밤 · {ids.length}개가 그대로 열려요. 로그인은 필요 없어요.</p>
        <div className="mx-auto my-3 size-[220px] rounded-m bg-white p-2.5 [&_svg]:block [&_svg]:size-full" role="img" aria-label="QR 코드" dangerouslySetInnerHTML={{ __html: svg }} />
        <input className={input()} readOnly value={url} onFocus={e => e.currentTarget.select()} aria-label="공유 링크" />
    </Dialog>
  );
}

/** 인쇄용 계획표 (화면에는 안 보임) */
function PrintSheet({ items, tz }: { items: EvalResult[]; tz: number }) {
  const s = useStore(useShallow(x => ({ date: x.date, site: x.site })));
  // 인쇄는 화면 배치와 상관없이 문서 맨 위에서 시작하도록 body 바로 아래에 그림
  return createPortal(
    <div className="printPlan hidden print:[html.onmain_&]:static print:[html.onmain_&]:block print:w-full print:p-[12mm] print:!text-black print:[font:11pt_system-ui,sans-serif] print:[&_*]:!text-black print:[&_h1]:mx-0 print:[&_h1]:mt-0 print:[&_h1]:mb-[8mm] print:[&_h1]:text-[16pt] print:[&_table]:w-full print:[&_table]:border-collapse print:[&_td]:border-b print:[&_td]:border-[#999] print:[&_td]:px-1 print:[&_td]:py-1.5 print:[&_td]:text-left print:[&_td]:align-top print:[&_th]:border-b print:[&_th]:border-[#999] print:[&_th]:px-1 print:[&_th]:py-1.5 print:[&_th]:text-left print:[&_th]:align-top print:[&_p]:mt-[8mm] print:[&_p]:text-[9pt] print:[&_p]:!text-[#555]" aria-hidden="true">
      <h1>{s.site} · {shortDate(s.date)} 밤 관측 계획</h1>
      <table>
        <thead><tr><th>✓</th><th>시각</th><th>천체</th><th>방향·높이</th><th>보는 법</th></tr></thead>
        <tbody>{items.map(r => (
          <tr key={r.o.id}><td>☐</td><td>{fmtTime(r.best.ms, tz)}</td><td><b>{dispName(r.o)}</b><br /><small>{TYPE_KO[r.o.t]} · {r.o.id}</small></td><td>{r.dir}쪽 {Math.round(r.best.alt)}°<br /><small>{fists(r.best.alt)}</small></td><td><small>{r.eyepiece}</small></td></tr>
        ))}</tbody>
      </table>
      <p>Starfinder · {location.host}</p>
    </div>,
    document.body,
  );
}

/** 공유 링크로 들어왔을 때: 불러올지 묻기 */
export function PlanImport({ query, onDone }: { query: string; onDone: () => void }) {
  const s = useStore(useShallow(x => ({ set: x.set, setPlan: x.setPlan, setSite: x.setSite })));
  const p = new URLSearchParams(query);
  const d = p.get('d') ?? '', la = +(p.get('la') ?? NaN), lo = +(p.get('lo') ?? NaN), n = p.get('n') ?? '', ids = (p.get('o') ?? '').split(',').filter(Boolean);
  const ok = /^\d{4}-\d{2}-\d{2}$/.test(d) && isFinite(la) && isFinite(lo) && ids.length > 0;
  const apply = () => { s.setSite(la, lo, n); s.set({ date: d }); s.setPlan(d, ids); act('plan-import'); toast('계획을 불러왔어요'); onDone(); };
  return (
    <Dialog open sticky onClose={onDone} title={ok ? '공유받은 관측 계획' : '계획 링크가 올바르지 않아요'} footer={<>
      <button className={chip({ sm: true })} onClick={onDone}>{ok ? '취소' : '닫기'}</button>
      {ok && <button className={primary({ sm: true })} onClick={apply}>불러오기</button>}
    </>}>
      {ok && <p className="m-0">{n || '관측지'} · {shortDate(d)} 밤 · 천체 {ids.length}개를 불러올까요?<br /><span className="text-s text-mute">지금 보고 있는 관측지와 날짜가 이 계획으로 바뀌어요.</span></p>}
    </Dialog>
  );
}
