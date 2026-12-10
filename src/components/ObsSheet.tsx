import { useState } from 'react';
import { RATING_TXT, addObservation, updateObservation, deleteObservation, type Observation, type Rating, type Session } from '../lib/log';
import { positionNow } from '../lib/snapshot';
import { dirName } from '../lib/engine';
import { TYPE_KO, dispName, fmtTime } from '../lib/format';
import { Sheet } from './Sheet';
import { go } from '../route';
import type { CatalogObject, Cloud } from '../lib/types';
import { FS, RATE, lbl, textarea, chip, primary, row, cloudTag } from './ui/cls';

const FILTERS = ['없음', 'UHC', 'OIII', '달 필터', '컬러 필터'];

/** 천체 하나 기록하기 / 고치기 */
export function ObsSheet({ session, obj, existing, firstTime, cloudAt, onClose }: {
  session: Session; obj: CatalogObject; existing?: Observation; firstTime?: boolean;
  cloudAt?: (ms: number) => Cloud | null; onClose: () => void;
}) {
  const [rating, setRating] = useState<Rating | null>(existing?.rating ?? null);
  const [ep, setEp] = useState<number | undefined>(existing?.eyepiece);
  const [filter, setFilter] = useState(existing?.filter ?? '없음');
  const [desc, setDesc] = useState(existing?.description ?? '');
  const [busy, setBusy] = useState(false);
  const [confirmDel, setConfirmDel] = useState(false);
  const pos = existing ? { alt: existing.altitude ?? 0, az: existing.azimuth ?? 0 } : positionNow(obj, session.site.lat, session.site.lon);
  const eq = session.equipment;

  const save = async () => {
    if (!rating) return;
    setBusy(true);
    const mag = ep ? Math.round(eq.focal / ep) : undefined;
    if (existing) {
      await updateObservation(existing.id, { rating, eyepiece: ep, magnification: mag, filter: filter === '없음' ? undefined : filter, description: desc.trim() || undefined });
    } else {
      const now = Date.now();
      await addObservation({
        sessionId: session.id, objectId: obj.id, objectName: dispName(obj), objectType: obj.t,
        observedAt: now, altitude: +pos.alt.toFixed(1), azimuth: +pos.az.toFixed(1), cloud: cloudAt?.(now)?.eff ?? null,
        rating, eyepiece: ep, magnification: mag, filter: filter === '없음' ? undefined : filter,
        description: desc.trim() || undefined, tags: firstTime ? ['첫 관측'] : undefined,
      });
    }
    onClose();
  };
  const del = async () => { if (existing) { await deleteObservation(existing.id); onClose(); } };

  return (
    <Sheet
      title={dispName(obj)}
      onClose={onClose}
      footer={<>
        {existing && (confirmDel
          ? <button className={chip({ danger: true })} onClick={del}>정말 지우기</button>
          : <button className={chip()} onClick={() => setConfirmDel(true)}>기록 지우기</button>)}
        <button className={primary()} disabled={!rating || busy} onClick={save}>{existing ? '고친 내용 저장' : '기록하기'}</button>
      </>}
    >
      <p className="text-s text-mute" style={{ margin: 0 }}>
        {TYPE_KO[obj.t]}{obj.name && obj.id !== obj.name ? ` · ${obj.id}` : ''} · {existing ? `${fmtTime(existing.observedAt, session.site.tzMin)} 기록` : '지금'} · 고도 {Math.round(pos.alt)}° {dirName(pos.az)}
        {firstTime && !existing && <span className={cloudTag()} style={{ background: '#21406b' }}>첫 관측</span>}
      </p>
      {!existing && <button className={chip({}, 'mt-2.5')} onClick={() => go(`/sky/${encodeURIComponent(obj.id)}`)}>✦ 하늘에서 찾기</button>}
      <fieldset className={FS}>
        <legend>얼마나 보였나요?</legend>
        <div className={RATE}>
          {([1, 2, 3, 4, 5] as Rating[]).map(r => (
            <button key={r} aria-pressed={rating === r} onClick={() => setRating(r)}><b>{r}</b><span>{RATING_TXT[r]}</span></button>
          ))}
        </div>
      </fieldset>
      <fieldset className={FS}>
        <legend>아이피스</legend>
        <div className={row()}>
          {eq.eyepieces.map(f => <button key={f} className={chip()} aria-pressed={ep === f} onClick={() => setEp(ep === f ? undefined : f)}>{f}mm · {Math.round(eq.focal / f)}배</button>)}
        </div>
      </fieldset>
      <fieldset className={FS}>
        <legend>필터</legend>
        <div className={row()}>{FILTERS.map(f => <button key={f} className={chip()} aria-pressed={filter === f} onClick={() => setFilter(f)}>{f}</button>)}</div>
      </fieldset>
      <label className={FS} style={{ display: 'block' }}>
        <span className={lbl()}>어떻게 보였나요? (선택)</span>
        <textarea className={textarea()} rows={3} value={desc} onChange={e => setDesc(e.target.value)} placeholder="예: 가운데가 밝고 가장자리는 곁눈질로 겨우. 트라페지움 4개 모두 분리." />
      </label>
    </Sheet>
  );
}
