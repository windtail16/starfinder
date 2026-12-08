import { PRESETS } from '../lib/places';
import { useStore } from '../store';
import { pickSite } from '../actions';

/** 자주 쓰는 어두운 관측지 */
const DARK = ['양평 중미산', '화천 광덕산', '영양 밤하늘공원', '제주 중산간'];

/** 지금 관측지 · 최근에 고른 곳(최대 3) · 어두운 관측지 4곳 */
export function Presets() {
  const { site, lat, lon, recent } = useStore();
  const seen = new Set<string>();
  const chips = [
    ...(site ? [{ n: site, lat, lon }] : []),
    ...recent,
    ...PRESETS.filter(p => DARK.includes(p.n)),
  ].filter(p => p.n && !seen.has(p.n) && (seen.add(p.n), true)).slice(0, 7);
  return (
    <div className="row">
      {chips.map(p => (
        <button key={p.n} className="chip" aria-pressed={p.n === site} onClick={() => pickSite(p.lat, p.lon, p.n)}>{p.n}</button>
      ))}
    </div>
  );
}
