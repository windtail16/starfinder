import { act } from '../lib/analytics';
import { useStore } from '../store';
import type { GearKind } from '../lib/types';
import { linkBtn, row } from './ui/cls';
import { useShallow } from 'zustand/react/shallow';

export const GEAR: { k: GearKind; n: string; d: string }[] = [
  { k: 'eye', n: '맨눈', d: '도구 없이' },
  { k: 'bino', n: '쌍안경', d: '7×50 정도' },
  { k: 'scope', n: '망원경', d: '종류는 다음 화면에서' },
];
export const gearLabel = (g: GearKind, ap: number) => g === 'eye' ? '맨눈' : g === 'bino' ? '쌍안경' : `${ap}mm 망원경`;

/** 보는 도구 고르기 (처음 방문 카드·설정 서랍에서 같이 씀) */
export function GearChoice({ onScope }: { onScope?: () => void }) {
  const s = useStore(useShallow(x => ({ asked: x.asked, gear: x.gear, set: x.set })));
  return (
    <div className="grid grid-cols-[repeat(3,1fr)] gap-2" role="radiogroup" aria-label="보는 도구">
      {GEAR.map(g => (
        <button key={g.k} role="radio" aria-checked={s.asked && s.gear === g.k} className="flex min-h-[58px] min-w-0 cursor-pointer flex-col items-center gap-0.5 rounded-[12px] border border-line bg-panel px-1 py-2 text-ink aria-checked:border-[#ff8a70] aria-checked:bg-[rgba(255,138,112,.16)]"
          onClick={() => { s.set({ gear: g.k, asked: true }); act(`gear-${g.k}`); if (g.k === 'scope') onScope?.(); }}>
          <b className="text-l">{g.n}</b><span className="text-center text-xs break-keep text-mute">{g.d}</span>
        </button>
      ))}
    </div>
  );
}

/** 처음 방문 때 한 번: 무엇으로 보나요? */
export function GearAsk({ onScope }: { onScope: () => void }) {
  const s = useStore(useShallow(x => ({ asked: x.asked, set: x.set })));
  if (s.asked) return null;
  return (
    <section className="mt-[18px] rounded-[16px] border border-[rgba(255,138,112,.45)] bg-[rgba(255,138,112,.07)] p-3.5" aria-labelledby="gearAskT">
      <div className={row('items-baseline justify-between')}>
        <h2 id="gearAskT" className="m-0 text-xl">무엇으로 보나요?</h2>
        <button className={linkBtn('text-s')} onClick={() => s.set({ asked: true })}>나중에</button>
      </div>
      <p className="mt-1 mb-2.5 text-s text-mute">고른 도구로 실제 보이는 천체만 추천해요. 설정에서 언제든 바꿀 수 있어요.</p>
      <GearChoice onScope={onScope} />
    </section>
  );
}
