/* 그래프 위 마우스(또는 손가락) 위치에 세로선과 말풍선 */
import { useState, type PointerEvent } from 'react';

export function useHoverX() {
  const [hx, setHx] = useState<number | null>(null);
  const on = {
    onPointerMove: (e: PointerEvent<SVGSVGElement>) => setHx(e.clientX - e.currentTarget.getBoundingClientRect().left),
    onPointerLeave: () => setHx(null),
  };
  return [hx, on] as const;
}

/** x 위치의 세로선 + 여러 줄 말풍선 (그래프 폭 안으로 자동으로 맞춤) */
export function HoverTip({ x, W, top, bottom, lines }: { x: number; W: number; top: number; bottom: number; lines: string[] }) {
  const w = Math.max(...lines.map(l => l.length)) * 7.4 + 16, h = lines.length * 16 + 10;
  const bx = x + 10 + w > W ? x - 10 - w : x + 10;
  return (
    <g pointerEvents="none" className="htip">
      <line x1={x} x2={x} y1={top} y2={bottom} stroke="#fff" strokeOpacity=".55" />
      <rect x={bx} y={top} width={w} height={h} rx="8" fill="#0b0f22" fillOpacity=".92" stroke="#3a4475" />
      {lines.map((l, i) => <text key={i} x={bx + 8} y={top + 18 + i * 16} fill={i ? '#cfd6f5' : '#fff'} fontSize="12" fontWeight={i ? 400 : 700}>{l}</text>)}
    </g>
  );
}
