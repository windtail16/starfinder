import { Dialog } from './ui/Dialog';
import { useStore, parseEyepieces } from '../store';
import { nelmFromSB } from '../lib/engine';
import { sqmToBortle, BORTLE_TXT } from '../lib/lightPollution';
import { Sk } from './Skeleton';
import { GearChoice } from './GearPick';
import { chip, input, lbl } from './ui/cls';
import { useShallow } from 'zustand/react/shallow';

const SCOPES = [
  { n: '8인치 돕소니안', ap: 203, fl: 1200, eps: '25, 10' }, { n: '6인치 돕소니안', ap: 150, fl: 1200, eps: '25, 10' },
  { n: '10인치 돕소니안', ap: 254, fl: 1250, eps: '25, 10' }, { n: '12인치 돕소니안', ap: 305, fl: 1500, eps: '25, 10' },
  { n: '130mm 반사', ap: 130, fl: 650, eps: '20, 10' }, { n: '80mm 굴절', ap: 80, fl: 400, eps: '20, 9' }, { n: '102mm 굴절', ap: 102, fl: 660, eps: '25, 10' },
];
const DNOTE = 'mx-0 mt-4 mb-0 text-ui text-mute';
const DSUB = 'mt-[22px] mb-2 text-l';
const clamp = (v: string, lo: number, hi: number, d: number) => { const x = parseFloat(v); return Number.isFinite(x) ? Math.max(lo, Math.min(hi, x)) : d; };

export function GearDrawer({ open, onClose, est }: { open: boolean; onClose: () => void; est: number | null }) {
  const s = useStore(useShallow(x => ({ afov: x.afov, ap: x.ap, bortle: x.bortle, eps: x.eps, fl: x.fl, gear: x.gear, minAlt: x.minAlt, red: x.red, set: x.set })));
  const eps = parseEyepieces(s.eps);
  const b = est != null ? sqmToBortle(est) : null;
  return (
    <Dialog open={open} onClose={onClose} kind="drawer" title="장비·하늘 설정" initialFocus="button">
        <p className={DNOTE} style={{ marginTop: 8 }}>한 번 정해 두면 이 브라우저에 기억돼요. 난이도와 추천 아이피스가 이 값으로 계산돼요.</p>
        <span className={lbl()} style={{ marginTop: 16 }}>보는 도구</span>
        <GearChoice />
        {s.gear === 'scope' && <>
        <span className={lbl()} style={{ marginTop: 16 }}>망원경 빠른 선택</span>
        <div className="mt-2.5 mb-[18px] flex flex-wrap gap-2">
          {SCOPES.map(c => <button key={c.n} className={chip()} aria-pressed={s.ap === c.ap && s.fl === c.fl} onClick={() => s.set({ ap: c.ap, fl: c.fl, eps: c.eps })}>{c.n}</button>)}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <label><span className={lbl()}>구경 (mm)</span><input className={input()} type="number" defaultValue={s.ap} key={'ap' + s.ap} onBlur={e => s.set({ ap: clamp(e.target.value, 30, 600, s.ap) })} /></label>
          <label><span className={lbl()}>초점거리 (mm)</span><input className={input()} type="number" defaultValue={s.fl} key={'fl' + s.fl} onBlur={e => s.set({ fl: clamp(e.target.value, 100, 5000, s.fl) })} /></label>
          <label><span className={lbl()}>아이피스 (mm, 쉼표)</span><input className={input()} type="text" inputMode="decimal" defaultValue={s.eps} key={'eps' + s.eps} onBlur={e => s.set({ eps: e.target.value })} /></label>
          <label><span className={lbl()}>아이피스 시야각 (°)</span><input className={input()} type="number" defaultValue={s.afov} key={'af' + s.afov} onBlur={e => s.set({ afov: clamp(e.target.value, 30, 120, s.afov) })} /></label>
          <label style={{ gridColumn: '1/-1' }}><span className={lbl()}>최소 고도 (°) — 이보다 낮으면 건물·나무·대기에 가린다고 보고 제외</span><input className={input()} type="number" defaultValue={s.minAlt} key={'ma' + s.minAlt} onBlur={e => s.set({ minAlt: clamp(e.target.value, 0, 60, s.minAlt) })} /></label>
        </div>
        <p className={DNOTE}>배율 · 실시야(한 번에 보이는 하늘 폭): {eps.map(f => { const m = s.fl / f; return `${f}mm → ${Math.round(m)}배 · ${(s.afov / m).toFixed(2)}°`; }).join(' / ')} · 이 구경에서 쓸 만한 최대 배율 약 {Math.round(s.ap * 2)}배</p>
        </>}
        {s.gear !== 'scope' && <label style={{ display: 'block', marginTop: 14 }}><span className={lbl()}>최소 고도 (°) — 이보다 낮으면 건물·나무·대기에 가린다고 보고 제외</span><input className={input()} type="number" defaultValue={s.minAlt} key={'ma2' + s.minAlt} onBlur={e => s.set({ minAlt: clamp(e.target.value, 0, 60, s.minAlt) })} /></label>}
        <h3 className={DSUB}>이곳의 하늘 밝기</h3>
        <div className="rounded-[14px] border border-line bg-panel px-3.5 py-3" aria-live="polite">
          <div className="flex flex-wrap items-baseline gap-2">
            {est != null ? <b className="text-[30px] leading-[1.1] tabular-nums">{est.toFixed(2)}</b> : <Sk inline w={96} h={30} />}<span className="text-s text-mute">mag/arcsec²</span>
            {b && <span className="ml-auto whitespace-nowrap text-ui font-semibold">보틀 {b}등급 · 맨눈 한계 약 {nelmFromSB(est!).toFixed(1)}등급</span>}
          </div>
          <div className="relative mt-2.5 h-2.5 rounded-[5px] bg-[linear-gradient(90deg,#fff3c4,#ffb15e_20%,#c0532f_40%,#5a2d6e_60%,#22295e_80%,#05071a)]" aria-hidden="true"><i className="absolute -top-1 -ml-0.5 h-[18px] w-1 rounded-[2px] bg-white shadow-[0_0_0_2px_#0b0e1d] transition-[left] duration-300" style={{ left: `${est != null ? Math.max(0, Math.min(100, ((est - 17) / 5) * 100)) : 50}%` }} /></div>
          <div className="mt-1 flex justify-between text-xs text-mute upto420:[&>span:nth-child(2n)]:hidden" aria-hidden="true"><span>대도시 17</span><span>18</span><span>19</span><span>20</span><span>21</span><span>자연 상태 22</span></div>
          <p className="text-s" style={{ margin: '6px 0 0' }}>{b ? BORTLE_TXT[b] : ''}</p>
        </div>
        <label htmlFor="bortle" className={lbl()} style={{ marginTop: 12 }}>난이도 계산 기준</label>
        <select className={input()} id="bortle" value={String(s.bortle)} onChange={e => s.set({ bortle: e.target.value === 'auto' ? 'auto' : +e.target.value })}>
          <option value="auto">위 추정값 사용{est != null ? ` — 보틀 ${b}` : ''}</option>
          <optgroup label="직접 고르기 (현장에서 확인한 하늘)">
            <option value="2">보틀 2 · 아주 어두움 — 은하수에 그림자가 질 정도</option>
            <option value="3">보틀 3 · 시골 하늘 — 은하수가 또렷</option>
            <option value="4">보틀 4 · 시골과 교외 사이 — 은하수가 보임</option>
            <option value="5">보틀 5 · 교외 — 은하수가 희미</option>
            <option value="6">보틀 6 · 밝은 교외 — 은하수 안 보임</option>
            <option value="7">보틀 7 · 도시 외곽</option>
            <option value="8">보틀 8 · 도시 — 별이 손에 꼽힘</option>
            <option value="9">보틀 9 · 대도시 한복판</option>
          </optgroup>
        </select>
        <p className={DNOTE}>위성 자료로 추정한 값이에요. 현장 하늘이 다르면 직접 고르세요. 달빛과 구름은 날짜에 맞춰 자동으로 반영돼요.</p>
        <h3 className={DSUB}>화면</h3>
        <button className={chip()} aria-pressed={s.red} onClick={() => s.set({ red: !s.red })}>적색 야간 모드 {s.red ? '끄기' : '켜기'}</button>
        <p className={DNOTE}>눈의 암적응을 지키는 붉은 화면이에요. 현장 모드에서는 해가 지면 자동으로 켜져요.</p>
    </Dialog>
  );
}
