import type { CSSProperties } from 'react';
import { row } from './ui/cls';
/** 불러오는 동안 자리를 잡아 두는 회색 막대 (모션 줄이기 설정이면 애니메이션 없음) */
const SK = 'rounded-[8px] bg-[linear-gradient(90deg,#1a2142_0%,#262f5a_50%,#1a2142_100%)] bg-[length:200%_100%] animate-sk';
export const Sk = ({ w = '100%', h = 14, r, inline, style }: { w?: number | string; h?: number | string; r?: number; inline?: boolean; style?: CSSProperties }) => (
  <span className={inline ? `${SK} inline-block align-middle` : `${SK} block`} aria-hidden="true" style={{ width: w, height: h, borderRadius: r, ...style }} />
);
export const SkCards = ({ n = 8 }: { n?: number }) => (
  <>
    {Array.from({ length: n }, (_, i) => (
      <div className="grid gap-2.5 rounded-[16px] border border-line bg-panel p-4" key={i} aria-hidden="true">
        <div className={row()} style={{ gap: 10 }}><Sk w={34} h={34} r={17} /><div style={{ flex: 1, display: 'grid', gap: 6 }}><Sk w="70%" h={18} /><Sk w="40%" h={12} /></div></div>
        <Sk w="85%" h={14} />
        <Sk h={12} /><Sk w="60%" h={12} />
      </div>
    ))}
  </>
);
export const SkRows = ({ n = 8 }: { n?: number }) => (
  <>
    {Array.from({ length: n }, (_, i) => (
      <tr key={i} aria-hidden="true">
        <td><div className="nm"><Sk w={20} h={20} r={10} /><div style={{ flex: 1, display: 'grid', gap: 5 }}><Sk w={`${55 + ((i * 17) % 30)}%`} h={14} /><Sk w="35%" h={11} /></div></div></td>
        <td><Sk w={72} h={14} /></td>
        <td className="num"><Sk w={48} h={14} style={{ marginLeft: 'auto' }} /></td>
        <td className="num hide-s"><Sk w={56} h={14} style={{ marginLeft: 'auto' }} /></td>
        <td className="num hide-s"><Sk w={44} h={14} style={{ marginLeft: 'auto' }} /></td>
      </tr>
    ))}
  </>
);
