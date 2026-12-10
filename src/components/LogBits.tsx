/* 메인 화면에 늘 보이는 관측 기록 조각(관측 시작 버튼, 상세 패널의 내 이력). 기록 화면 본체는 LogViews(지연 로드) */
import { useLiveQuery } from 'dexie-react-hooks';
import { RATING_TXT, historyOf, type Session } from '../lib/log';
import { go } from '../route';
import { SyncDot } from './AccountCard';
import { chip, primary } from './ui/cls';

const dateKo = (s: string) => { const [y, m, d] = s.split('-').map(Number); return `${y}년 ${m}월 ${d}일`; };

/** 상세 패널 안: 이 천체를 내가 언제 봤는지 */
export function MyHistory({ objectId }: { objectId: string }) {
  const h = useLiveQuery(() => historyOf(objectId), [objectId]);
  if (!h || !h.length) return null;
  return (
    <div className="mt-3 rounded-[12px] border border-[#2d6b4a] bg-[#10261d] px-3 py-2.5 text-ui [&_a]:text-[#bff3d2]">
      <b>내 관측 기록 {h.length}회</b>
      <ul className="mt-1.5 mb-0 pl-[18px]">
        {h.slice(0, 5).map(({ o, s }) => (
          <li key={o.id}><a href={`#/log/${o.sessionId}`}>{s ? dateKo(s.date) : '날짜 없음'}</a> · {s?.site.name ?? ''} · {RATING_TXT[o.rating]}{o.magnification ? ` · ${o.magnification}배` : ''}</li>
        ))}
      </ul>
    </div>
  );
}

/** 계획 화면 패널의 관측 시작/이어서 버튼 */
export function LogButtons({ active, count, onStart }: { active: Session | null | undefined; count: number; onStart: () => void }) {
  return (
    <div className="logBtns mt-[18px] flex flex-wrap gap-2">
      {active
        ? <button className={primary({}, 'flex-[1_1_220px]')} onClick={() => go('/field')}>관측 중 · {count}개 기록 → 이어서 기록</button>
        : <button className={primary({}, 'flex-[1_1_220px]')} onClick={onStart} title="현장에서 본 천체를 바로 기록하는 화면으로 바뀌어요">관측 시작</button>}
      <button className={chip()} onClick={() => go('/log')}>관측 기록 <SyncDot /></button>
      {!active && <p className="mt-0.5 mb-0 basis-full text-xs text-mute">현장에 나가면 '관측 시작'을 눌러 본 천체를 바로 기록하세요.</p>}
    </div>
  );
}
