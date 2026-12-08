import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { todayStr } from './lib/format';
import type { GearKind, Level, ObjType } from './lib/types';

export type GlobeMode = 'day' | 'night' | 'lp';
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
  typeF: 'all' | ObjType; lvF: Level; sortF: 'rec' | 'time' | 'alt' | 'mag'; q: string;
  selId: string | null;
  set: (p: Partial<State>) => void;
  setSite: (lat: number, lon: number, site: string) => void;
}

export const useStore = create<State>()(
  persist(
    set => ({
      lat: 37.76, lon: 126.78, site: '파주',
      date: todayStr(),
      bortle: 'auto',
      ap: 203, fl: 1200, eps: '25, 10', afov: 52, minAlt: 20, gear: 'scope', asked: false,
      globeMode: 'lp', lpAlpha: 0.6, red: false, recent: [],
      typeF: 'all', lvF: 'hard', sortF: 'rec', q: '', selId: null,
      set: p => set(p),
      setSite: (lat, lon, site) => set(s => {
        const p = { n: site, lat: +lat.toFixed(3), lon: +lon.toFixed(3) };
        const recent = site ? [p, ...s.recent.filter(r => r.n !== site && !(r.lat === p.lat && r.lon === p.lon))].slice(0, 3) : s.recent;
        return { lat: p.lat, lon: p.lon, site, recent };
      }),
    }),
    {
      name: 'starfinder',
      // 날짜·선택·필터·적색모드는 매번 새로 시작
      partialize: s => ({ lat: s.lat, lon: s.lon, site: s.site, bortle: s.bortle, ap: s.ap, fl: s.fl, eps: s.eps, afov: s.afov, minAlt: s.minAlt, gear: s.gear, asked: s.asked, lpAlpha: s.lpAlpha, recent: s.recent }),
    },
  ),
);

export const parseEyepieces = (eps: string) => {
  const a = String(eps).split(/[,\s]+/).map(Number).filter(x => x > 0);
  return a.length ? a : [25, 10];
};
