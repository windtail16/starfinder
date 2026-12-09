import { act } from '../lib/analytics';
import { useStore } from '../store';
import type { GearKind } from '../lib/types';

export const GEAR: { k: GearKind; n: string; d: string }[] = [
  { k: 'eye', n: '맨눈', d: '도구 없이' },
  { k: 'bino', n: '쌍안경', d: '7×50 정도' },
  { k: 'scope', n: '망원경', d: '종류는 다음 화면에서' },
];
export const gearLabel = (g: GearKind, ap: number) => g === 'eye' ? '맨눈' : g === 'bino' ? '쌍안경' : `${ap}mm 망원경`;

/** 보는 도구 고르기 (처음 방문 카드·설정 서랍에서 같이 씀) */
export function GearChoice({ onScope }: { onScope?: () => void }) {
  const s = useStore();
  return (
    <div className="gearChoice" role="radiogroup" aria-label="보는 도구">
      {GEAR.map(g => (
        <button key={g.k} role="radio" aria-checked={s.asked && s.gear === g.k} className="gearOpt"
          onClick={() => { s.set({ gear: g.k, asked: true }); act(`gear-${g.k}`); if (g.k === 'scope') onScope?.(); }}>
          <b>{g.n}</b><span>{g.d}</span>
        </button>
      ))}
    </div>
  );
}

/** 처음 방문 때 한 번: 무엇으로 보나요? */
export function GearAsk({ onScope }: { onScope: () => void }) {
  const s = useStore();
  if (s.asked) return null;
  return (
    <section className="gearAsk" aria-labelledby="gearAskT">
      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'baseline' }}>
        <h2 id="gearAskT">무엇으로 보나요?</h2>
        <button className="linkBtn small" onClick={() => s.set({ asked: true })}>나중에</button>
      </div>
      <p className="small mute">고른 도구로 실제 보이는 천체만 추천해요. 설정에서 언제든 바꿀 수 있어요.</p>
      <GearChoice onScope={onScope} />
    </section>
  );
}
