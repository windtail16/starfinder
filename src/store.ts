import { isMyLoc, myLocName } from './lib/labels';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { todayStr } from './lib/format';
import type { GearKind, Level, ObjType } from './lib/types';

export type GlobeMode = 'day' | 'night' | 'lp';
/** 지난 지 7일 넘은 날짜와 빈 목록은 정리 */
function prunePlans(p: Record<string, string[]>) {
  const cut = new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10);
  return Object.fromEntries(Object.entries(p).filter(([d, ids]) => ids.length && d >= cut));
}

export interface State {
  lat: number; lon: number; site: string;
  date: string;
  bortle: 'auto' | number;
  ap: number; fl: number; eps: string; afov: number; minAlt: number;
  /** 보는 도구, 그리고 처음 방문 때 물어봤는지 */
  gear: GearKind; asked: boolean;
  globeMode: GlobeMode;
  /** 광해 지도를 위성 사진에 겹치는 진하기 0~1 */
  lpAlpha: number;
  red: boolean;
  /** 최근에 고른 관측지 (최대 3곳) */
  recent: { n: string; lat: number; lon: number }[];
  typeF: 'all' | ObjType; lvF: Level; sortF: 'rec' | 'time' | 'alt' | 'mag'; q: string; seenF: boolean; alert: { lat: number; lon: number; site: string } | null;
  selId: string | null;
  /** 볼 목록: 날짜(저녁 기준) → 천체 id들 */
  plans: Record<string, string[]>;
  togglePlan: (date: string, id: string) => void;
  setPlan: (date: string, ids: string[]) => void;
  set: (p: Partial<State>) => void;
  setSite: (lat: number, lon: number, site: string) => void;
  /** 관측지를 바꿀 때마다 1씩 늘어남 — 늦게 도착한 이름 찾기 결과가 새 관측지를 덮어쓰지 않게 */
  seq: number;
  /** 같은 관측지(seq)일 때만 이름을 바꿈 */
  renameSite: (seq: number, site: string) => void;
}

export const useStore = create<State>()(
  persist(
    set => ({
      lat: 37.76, lon: 126.78, site: '파주',
      date: todayStr(),
      bortle: 'auto',
      ap: 203, fl: 1200, eps: '25, 10', afov: 52, minAlt: 20, gear: 'scope', asked: false,
      globeMode: 'lp', lpAlpha: 0.6, red: false, recent: [],
      typeF: 'all', lvF: 'hard', sortF: 'rec', q: '', seenF: false, alert: null, selId: null, plans: {},
      togglePlan: (date, id) => set(s => {
        const cur = s.plans[date] ?? [];
        const next = cur.includes(id) ? cur.filter(x => x !== id) : [...cur, id];
        return { plans: prunePlans({ ...s.plans, [date]: next }) };
      }),
      setPlan: (date, ids) => set(s => ({ plans: prunePlans({ ...s.plans, [date]: [...new Set(ids)] }) })),
      set: p => set(p),
      seq: 0,
      setSite: (lat, lon, site) => set(s => {
        const p = { n: site, lat: +lat.toFixed(3), lon: +lon.toFixed(3) };
        // 떠나는 관측지도 최근 목록에 남김(처음 쓰던 곳으로 쉽게 돌아오게)
        const prev = s.site && !(s.lat === p.lat && s.lon === p.lon) ? [{ n: s.site, lat: s.lat, lon: s.lon }] : [];
        const list = [...(site ? [p] : []), ...prev, ...s.recent];
        const seen = new Set<string>();
        let mine = false;
        const recent = list.filter(r => {
          const k = `${r.lat},${r.lon}`;
          if (!r.n || seen.has(r.n) || seen.has(k)) return false;
          if (isMyLoc(r.n)) { if (mine) return false; mine = true; } // 내 위치는 가장 최근 하나만
          seen.add(r.n); seen.add(k); return true;
        }).slice(0, 4);
        return { lat: p.lat, lon: p.lon, site, recent, seq: s.seq + 1 };
      }),
      renameSite: (seq, site) => set(s => {
        if (s.seq !== seq || !site) return {};
        return { site, recent: s.recent.map(r => (r.lat === s.lat && r.lon === s.lon ? { ...r, n: site } : r)).concat(s.recent.some(r => r.lat === s.lat && r.lon === s.lon) ? [] : [{ n: site, lat: s.lat, lon: s.lon }]).slice(0, 4) };
      }),
    }),
    {
      name: 'starfinder',
      // 날짜·선택·필터·적색모드는 매번 새로 시작
      // 예전에 저장된 '내 위치 (파주시 운정2동 부근)' 같은 긴 이름을 새 형식으로
      merge: (saved, cur) => {
        const p = { ...(saved as Partial<State>) };
        if (p.site && isMyLoc(p.site)) p.site = myLocName(p.site);
        if (p.recent) p.recent = p.recent.map(r => (isMyLoc(r.n) ? { ...r, n: myLocName(r.n) } : r));
        return { ...cur, ...p };
      },
      partialize: s => ({ lat: s.lat, lon: s.lon, site: s.site, bortle: s.bortle, ap: s.ap, fl: s.fl, eps: s.eps, afov: s.afov, minAlt: s.minAlt, gear: s.gear, asked: s.asked, lpAlpha: s.lpAlpha, recent: s.recent, plans: s.plans, alert: s.alert }),
    },
  ),
);

export const parseEyepieces = (eps: string) => {
  const a = String(eps).split(/[,\s]+/).map(Number).filter(x => x > 0);
  return a.length ? a : [25, 10];
};
