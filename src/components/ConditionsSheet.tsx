import { useState } from 'react';
import { SEEING_TXT, updateSession, type Session } from '../lib/log';
import { Sheet } from './Sheet';
import { cn } from '../lib/cn';
import { FS, RATE, lbl, input, textarea, primary } from './ui/cls';

const num = (v: string) => (v.trim() === '' ? undefined : Number.isFinite(+v) ? +v : undefined);

/** 관측자가 현장에서 직접 판단하는 하늘 상태 */
export function ConditionsSheet({ session, onClose }: { session: Session; onClose: () => void }) {
  const c = session.conditions;
  const [seeing, setSeeing] = useState(c.seeing);
  const [trans, setTrans] = useState(c.transparency);
  const [nelm, setNelm] = useState(c.nelm?.toString() ?? '');
  const [sqm, setSqm] = useState(c.sqmMeasured?.toString() ?? '');
  const [wx, setWx] = useState(c.weatherNote ?? '');
  const [notes, setNotes] = useState(session.notes ?? '');
  const save = async () => {
    await updateSession(session.id, { conditions: { ...c, seeing, transparency: trans, nelm: num(nelm), sqmMeasured: num(sqm), weatherNote: wx.trim() || undefined }, notes: notes.trim() || undefined });
    onClose();
  };
  const scale = (val: number | undefined, set: (v: number | undefined) => void) => (
    <div className={RATE}>
      {[1, 2, 3, 4, 5].map(v => <button key={v} aria-pressed={val === v} onClick={() => set(val === v ? undefined : v)}><b>{v}</b><span>{SEEING_TXT[v]}</span></button>)}
    </div>
  );
  return (
    <Sheet title="오늘 하늘 상태" onClose={onClose} footer={<button className={primary()} onClick={save}>저장</button>}>
      <fieldset className={FS}><legend>시상 (별이 얼마나 덜 흔들리나)</legend>{scale(seeing, setSeeing)}</fieldset>
      <fieldset className={FS}><legend>투명도 (하늘이 얼마나 맑고 깨끗한가)</legend>{scale(trans, setTrans)}</fieldset>
      <div className={cn('grid grid-cols-2 gap-3', FS)}>
        <label><span className={lbl()}>맨눈 한계등급 (선택)</span><input className={input()} inputMode="decimal" value={nelm} onChange={e => setNelm(e.target.value)} placeholder="예: 5.8" /></label>
        <label><span className={lbl()}>SQM 측정값 (선택)</span><input className={input()} inputMode="decimal" value={sqm} onChange={e => setSqm(e.target.value)} placeholder="예: 20.9" /></label>
      </div>
      <label className={FS} style={{ display: 'block' }}><span className={lbl()}>날씨 메모</span><input className={input()} value={wx} onChange={e => setWx(e.target.value)} placeholder="예: 바람 약함, 이슬 많음, 영하 3도" /></label>
      <label className={FS} style={{ display: 'block' }}><span className={lbl()}>이번 관측 메모</span><textarea className={textarea()} rows={3} value={notes} onChange={e => setNotes(e.target.value)} placeholder="함께한 사람, 주차·화장실 정보, 다음에 볼 것 등" /></label>
    </Sheet>
  );
}
