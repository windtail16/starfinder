import { useEffect, useRef } from 'react';
import { useStore, parseEyepieces } from '../store';

const SCOPES = [
  { n: '8인치 돕소니안', ap: 203, fl: 1200, eps: '25, 10' }, { n: '6인치 돕소니안', ap: 150, fl: 1200, eps: '25, 10' },
  { n: '10인치 돕소니안', ap: 254, fl: 1250, eps: '25, 10' }, { n: '12인치 돕소니안', ap: 305, fl: 1500, eps: '25, 10' },
  { n: '130mm 반사', ap: 130, fl: 650, eps: '20, 10' }, { n: '80mm 굴절', ap: 80, fl: 400, eps: '20, 9' }, { n: '102mm 굴절', ap: 102, fl: 660, eps: '25, 10' },
];
const clamp = (v: string, lo: number, hi: number, d: number) => { const x = parseFloat(v); return Number.isFinite(x) ? Math.max(lo, Math.min(hi, x)) : d; };

export function GearDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const s = useStore();
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', k);
    return () => { window.removeEventListener('keydown', k); prev?.focus(); };
  }, [open, onClose]);
  const eps = parseEyepieces(s.eps);
  return (
    <>
      {open && <div className="dscrim" onClick={onClose} />}
      <aside className={`drawer${open ? ' open' : ''}`} role="dialog" aria-modal="true" aria-labelledby="dTitle" aria-hidden={!open}>
        <div className="row" style={{ justifyContent: 'space-between' }}><h2 id="dTitle">내 장비</h2><button ref={closeRef} className="chip" onClick={onClose}>닫기</button></div>
        <p className="dnote" style={{ marginTop: 8 }}>한 번 정해 두면 이 브라우저에 기억돼요. 난이도와 추천 아이피스가 이 값으로 계산돼요.</p>
        <span className="lbl" style={{ marginTop: 16 }}>빠른 선택</span>
        <div className="scopes">
          {SCOPES.map(c => <button key={c.n} className="chip" aria-pressed={s.ap === c.ap && s.fl === c.fl} onClick={() => s.set({ ap: c.ap, fl: c.fl, eps: c.eps })}>{c.n}</button>)}
        </div>
        <div className="dgrid">
          <label><span className="lbl">구경 (mm)</span><input className="inp" type="number" defaultValue={s.ap} key={'ap' + s.ap} onBlur={e => s.set({ ap: clamp(e.target.value, 30, 600, s.ap) })} /></label>
          <label><span className="lbl">초점거리 (mm)</span><input className="inp" type="number" defaultValue={s.fl} key={'fl' + s.fl} onBlur={e => s.set({ fl: clamp(e.target.value, 100, 5000, s.fl) })} /></label>
          <label><span className="lbl">아이피스 (mm, 쉼표)</span><input className="inp" type="text" inputMode="decimal" defaultValue={s.eps} key={'eps' + s.eps} onBlur={e => s.set({ eps: e.target.value })} /></label>
          <label><span className="lbl">아이피스 시야각 (°)</span><input className="inp" type="number" defaultValue={s.afov} key={'af' + s.afov} onBlur={e => s.set({ afov: clamp(e.target.value, 30, 120, s.afov) })} /></label>
          <label style={{ gridColumn: '1/-1' }}><span className="lbl">최소 고도 (°) — 이보다 낮으면 건물·나무·대기에 가린다고 보고 제외</span><input className="inp" type="number" defaultValue={s.minAlt} key={'ma' + s.minAlt} onBlur={e => s.set({ minAlt: clamp(e.target.value, 0, 60, s.minAlt) })} /></label>
        </div>
        <p className="dnote">배율 · 실시야: {eps.map(f => { const m = s.fl / f; return `${f}mm → ${Math.round(m)}배 · ${(s.afov / m).toFixed(2)}°`; }).join(' / ')} · 최대 유효배율 약 {Math.round(s.ap * 2)}배</p>
      </aside>
    </>
  );
}
