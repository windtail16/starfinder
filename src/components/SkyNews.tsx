import { useEffect, useState } from 'react';
import { useStore } from '../store';
import { tzOf } from '../lib/format';
import type { SkyEvent } from '../lib/events';

const ICON: Record<SkyEvent['kind'], string> = { meteor: '☄', eclipse: '◐', conj: '✦', opp: '●', elong: '✧', moon: '○' };

/** 앞으로 30일 하늘 소식 (계산이 조금 무거워 첫 화면을 그린 뒤 따로 계산) */
export function useSkyEvents() {
  const { lat, lon } = useStore();
  const [ev, setEv] = useState<SkyEvent[] | null>(null);
  useEffect(() => {
    let alive = true;
    const t = setTimeout(() => {
      void import('../lib/events').then(m => { if (alive) setEv(m.skyEvents(lat, lon, tzOf(lat, lon), Date.now(), 30)); });
    }, 300);
    return () => { alive = false; clearTimeout(t); };
  }, [lat, lon]);
  return ev;
}
const md = (d: string) => `${+d.slice(5, 7)}/${+d.slice(8)}`;

/** 첫 화면 한 줄: 2주 안의 가장 눈에 띄는 소식 */
export function SkyNewsLine({ ev }: { ev: SkyEvent[] | null }) {
  const set = useStore(s => s.set);
  const soon = ev?.filter(e => e.ms < Date.now() + 14 * 86400000 && e.score >= 7).sort((a, b) => b.score - a.score)[0];
  if (!soon) return null;
  return (
    <button className="newsLine" onClick={() => { set({ date: soon.date }); document.getElementById('news')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }}>
      <span className="newsIc" aria-hidden="true">{ICON[soon.kind]}</span>
      <span><b>{md(soon.date)} 밤</b> {soon.title}</span>
      <span className="newsGo">자세히</span>
    </button>
  );
}

/** 하늘 소식 목록 */
export function SkyNews({ ev }: { ev: SkyEvent[] | null }) {
  const s = useStore();
  if (!ev?.length) return null;
  return (
    <section className="band" id="news" aria-labelledby="newsT">
      <div className="wrap">
        <h2 id="newsT" style={{ fontSize: 22 }}>앞으로 30일 하늘 소식</h2>
        <p className="small mute" style={{ margin: '4px 0 12px' }}>유성우·월식·행성과 달이 나란히 서는 날 등. 누르면 그날 밤 계획으로 바뀌어요.</p>
        <ul className="news">
          {ev.map(e => (
            <li key={e.kind + e.ms}>
              <button className={`newsItem${e.date === s.date ? ' on' : ''}`} aria-pressed={e.date === s.date} onClick={() => { s.set({ date: e.date }); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>
                <span className="newsIc" aria-hidden="true">{ICON[e.kind]}</span>
                <span className="newsBody"><span className="newsT"><b>{e.title}</b><span className="small mute">{md(e.date)} 밤</span></span><span className="small">{e.desc}</span></span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
