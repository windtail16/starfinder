import { isMyLoc, myLocName } from '../lib/labels';
import { PRESETS } from '../lib/places';
import { useStore } from '../store';
import { pickSite } from '../actions';
import { chip, row } from './ui/cls';
import { useShallow } from 'zustand/react/shallow';

/** 자주 쓰는 어두운 관측지 */
const DARK = ['양평 중미산', '화천 광덕산', '영양 밤하늘공원', '제주 중산간'];

/** 지금 관측지 · 최근에 고른 곳(최대 3) · 어두운 관측지 4곳 */
export function Presets() {
  const { site, lat, lon, recent } = useStore(useShallow(x => ({ site: x.site, lat: x.lat, lon: x.lon, recent: x.recent })));
  const seen = new Set<string>();
  let mine = false;
  const chips = [
    ...(site ? [{ n: site, lat, lon }] : []),
    ...recent,
    ...PRESETS.filter(p => DARK.includes(p.n)),
  ].filter(p => {
    if (!p.n || seen.has(p.n)) return false;
    if (isMyLoc(p.n)) { if (mine) return false; mine = true; }
    seen.add(p.n); return true;
  }).slice(0, 7);
  return (
    <div className={row()}>
      {chips.map(p => (
        <button key={p.n} className={chip()} aria-pressed={p.n === site} onClick={() => pickSite(p.lat, p.lon, isMyLoc(p.n) ? myLocName(p.n) : p.n)}>{isMyLoc(p.n) ? myLocName(p.n) : p.n}</button>
      ))}
    </div>
  );
}
