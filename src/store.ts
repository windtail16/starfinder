import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { todayStr } from './lib/format';
import type { Level, ObjType } from './lib/types';

export type GlobeMode = 'day' | 'night' | 'lp';
export interface State {
  lat: number; lon: number; site: string;
  date: string;
  bortle: 'auto' | number;
  ap: number; fl: number; eps: string; afov: number; minAlt: number;
  globeMode: GlobeMode;
  /** 광해 지도를 위성 사진에 겹치는 진하기 0~1 */
  lpAlpha: number;
  red: boolean;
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
      ap: 203, fl: 1200, eps: '25, 10', afov: 52, minAlt: 20,
      globeMode: 'day', lpAlpha: 0.6, red: false,
      typeF: 'all', lvF: 'hard', sortF: 'rec', q: '', selId: null,
      set: p => set(p),
      setSite: (lat, lon, site) => set({ lat: +lat.toFixed(3), lon: +lon.toFixed(3), site }),
    }),
    {
      name: 'starfinder',
      // 날짜·선택·필터·적색모드는 매번 새로 시작
      partialize: s => ({ lat: s.lat, lon: s.lon, site: s.site, bortle: s.bortle, ap: s.ap, fl: s.fl, eps: s.eps, afov: s.afov, minAlt: s.minAlt, lpAlpha: s.lpAlpha }),
    },
  ),
);

export const parseEyepieces = (eps: string) => {
  const a = String(eps).split(/[,\s]+/).map(Number).filter(x => x > 0);
  return a.length ? a : [25, 10];
};
