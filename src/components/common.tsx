import { LV } from '../lib/format';
import type { Level } from '../lib/types';
import { lvCls, cloudTag } from './ui/cls';
export const Lv = ({ c }: { c: Level }) => <span className={lvCls(c)} title={LV[c][1]}>{LV[c][0]} {LV[c][1]}</span>;
export const CloudTag = ({ v }: { v?: number }) =>
  v == null ? null : v >= 0.6 ? <span className={cloudTag(true)}>구름 많음</span> : v >= 0.3 ? <span className={cloudTag()}>구름 조금</span> : null;
