import type * as A from 'astronomy-engine';

export type ObjType = 'galaxy' | 'globular' | 'open' | 'nebula' | 'planetary' | 'double' | 'star' | 'planet' | 'moon';
export type Level = 'easy' | 'medium' | 'hard' | 'none';

export interface CatalogObject {
  id: string;
  name?: string;
  en?: string;
  alt?: string;
  t: ObjType;
  ra: number; // 시간
  dec: number; // 도
  mag: number;
  size: number; // 각분 (장축)
  w?: number; // 각분 (단축)
  sb: number;
  con?: string;
  note?: string;
  force?: Level;
}

export interface GridPoint {
  ms: number;
  lst: number;
  sunAlt: number;
  moonAlt: number;
  moonRa: number;
  moonDec: number;
}

export interface Night {
  obs: A.Observer;
  lat: number;
  lon: number;
  tzMin: number;
  grid: GridPoint[];
  rot: A.RotationMatrix;
  mid: A.AstroTime;
  sunset: Date | null;
  sunrise: Date | null;
  dusk: Date | null;
  dawn: Date | null;
  moonFrac: number;
  phaseDeg: number;
  moonrise: Date | null;
  moonset: Date | null;
  darkMin: number;
}

/** 보는 도구: 맨눈 · 쌍안경(7×50 기준) · 망원경 */
export type GearKind = 'eye' | 'bino' | 'scope';
export interface Scope {
  kind?: GearKind;
  aperture: number;
  focal: number;
  eyepieces: number[];
  afov: number;
}

/** 한 시각의 구름 정보. eff: 관측 방해 정도 0~1 (낮은 구름 가중) */
export interface Cloud {
  eff: number;
  total: number;
  low: number;
  mid: number;
  high: number;
  spread: number; // 모델 간 차이(%)
}

export interface EvalResult {
  o: CatalogObject;
  best: { score: number; m: number; ms: number; alt: number; az: number; cloud?: number };
  idealBest: { score: number; m: number; ms: number; alt: number; az: number };
  cls: Level;
  first: number;
  last: number;
  wow: number;
  rec: number;
  look: string;
  eyepiece: string;
  dir: string;
  eqDate?: { ra: number; dec: number };
}

export type Place = { label: string; lat: number; lon: number; kind: 0 | 1 | 2 | 3 | 9; key: string; sub?: string; cat?: string };
