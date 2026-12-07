import { PRESETS } from '../lib/places';
import { useStore } from '../store';
import { pickSite } from '../actions';
export function Presets() {
  const site = useStore(s => s.site);
  return (
    <div className="row">
      {PRESETS.map(p => (
        <button key={p.n} className="chip" aria-pressed={p.n === site} onClick={() => pickSite(p.lat, p.lon, p.n)}>{p.n}</button>
      ))}
    </div>
  );
}
