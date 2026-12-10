/* 여러 화면에서 반복되는 모양 (Tailwind 클래스 묶음). cn()으로 합쳐 쓰고, 화면별로 바꿀 부분은 뒤에 덧붙임.
   'band'·'wrap'·'card' 같은 이름은 모양이 없는 표식 — 2단 화면(App)이 [&_.band]: 처럼 맥락에 맞게 덮어씀 */
import { cn } from '../../lib/cn';

/** 화면 낭독기에만 읽히는 글 */
export const SR = 'absolute h-px w-px overflow-hidden whitespace-nowrap [clip:rect(0_0_0_0)]';

/** 둥근 칩 버튼 (aria-pressed면 선택 상태) */
export const chip = (o: { sm?: boolean; danger?: boolean } = {}, extra?: string) => cn(
  'rounded-full border border-line bg-panel px-[14px] py-[9px] min-h-10 text-ui',
  'aria-pressed:border-acc aria-pressed:bg-[#3a1f2a] aria-pressed:text-white',
  o.sm && 'min-h-[34px] px-3 py-[5px] text-s',
  o.danger && 'border-[#a8473b] bg-[#4a1f1c] text-[#ffd2c9]',
  extra,
);

/** 주 실행 버튼 (산호색) */
export const primary = (o: { sm?: boolean } = {}, extra?: string) => cn(
  'rounded-[12px] border-0 bg-acc px-5 min-h-12 text-b font-bold text-[#1a0b08] whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-45',
  o.sm && 'min-h-9 px-4 text-ui',
  extra,
);

/** 입력칸 */
export const input = (extra?: string) => cn('w-full rounded-[10px] border border-line bg-panel px-3 py-[9px] min-h-11 text-l', extra);
export const textarea = (extra?: string) => input(cn('resize-y min-h-[84px] leading-[1.5]', extra));

/** 정사각 아이콘 버튼 (날짜 앞뒤) */
export const sq = (extra?: string) => cn('size-11 rounded-[10px] border border-line bg-panel', extra);

/** 섹션 띠와 가운데 폭 */
export const band = (extra?: string) => cn('band px-[max(5vw,16px)] py-[clamp(22px,3.5vw,48px)]', extra);
export const wrap = (extra?: string) => cn('wrap mx-auto max-w-[1240px]', extra);

/** 가로로 늘어놓기 */
export const row = (extra?: string) => cn('flex flex-wrap items-center gap-2', extra);

/** 작은 회색 제목(입력칸 위) */
export const lbl = (extra?: string) => cn('mb-1.5 block text-s text-mute', extra);

/** 글자만 있는 버튼 */
export const linkBtn = (extra?: string) => cn('min-h-8 cursor-pointer border-0 bg-transparent px-0.5 py-1.5 text-[#ff9b85]', extra);

/** 쉬움·보통·어려움 글자 색 */
export const lvCls = (c: 'easy' | 'medium' | 'hard' | 'none') => cn('text-s whitespace-nowrap tracking-[.06em]', { easy: 'text-ice', medium: 'text-vio', hard: 'text-acc', none: 'text-mute' }[c]);

/** 구름 표시 */
export const cloudTag = (bad?: boolean) => cn('ml-1.5 inline-block whitespace-nowrap rounded-full px-[7px] py-px text-xs', bad ? 'bg-[#4a2330] text-[#ffc9c0]' : 'bg-[#2a2f48] text-[#cfd6f5]');

/** 묶음 칸(fieldset)과 그 제목 */
export const FS = 'm-0 min-w-0 border-0 p-0 [&_legend]:mb-2 [&_legend]:p-0 [&_legend]:text-s [&_legend]:text-mute';

/** 1~5 고르기 버튼 줄 */
export const RATE = cn('grid grid-cols-5 gap-1.5',
  '[&>button]:grid [&>button]:min-h-16 [&>button]:justify-items-center [&>button]:gap-0.5 [&>button]:rounded-[12px] [&>button]:border [&>button]:border-line [&>button]:bg-[#0f1530] [&>button]:px-1 [&>button]:py-2.5 [&>button]:text-xs [&>button]:text-mute',
  '[&_b]:text-h2 [&_b]:text-ink [&>button[aria-pressed=true]]:border-acc [&>button[aria-pressed=true]]:bg-[#3a1f2a] [&>button[aria-pressed=true]]:text-[#ffd2c9]');

/** 그래프 틀: 안의 svg·canvas가 틀을 꽉 채움 */
export const FIG = 'relative [&>canvas]:absolute [&>canvas]:inset-0 [&>canvas]:size-full [&>svg]:absolute [&>svg]:inset-0 [&>svg]:size-full [&_svg]:touch-pan-y';

/** 이름-값 표 (dl) */
export const FACTS = 'm-0 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3.5 gap-y-1.5 text-ui [&_dd]:m-0 [&_dt]:text-mute print:[&_dt]:!text-[#555]';

/** 천체 표 (목록·관측 보고서). 칸 안의 nm·num·hide-s·sel은 모양 없는 표식 */
export const TBL = cn('tbl w-full border-collapse text-b',
  '[&_th]:border-b [&_th]:border-line [&_th]:px-1.5 [&_th]:py-2 [&_th]:text-left [&_th]:text-s [&_th]:font-semibold [&_th]:text-mute',
  '[&_td]:border-b [&_td]:border-[#1b2244] [&_td]:px-1.5 [&_td]:py-[9px] [&_td]:align-middle',
  '[&_tbody_tr]:cursor-pointer [&_tr.sel_td]:bg-[#1c2247] [&_tbody_tr:hover_td]:bg-[#161c3a] print:[&_tbody_tr:hover_td]:bg-transparent',
  '[&_.num]:whitespace-nowrap [&_.num]:text-right [&_.nm]:flex [&_.nm]:items-center [&_.nm]:gap-2 [&_.nm>div]:min-w-0 [&_.nm>div]:truncate [&_.nm_small]:truncate',
  '[&_svg.ic]:size-5 [&_svg.ic]:flex-none [&_svg.ic]:text-ice [&_small]:block [&_small]:text-s [&_small]:text-mute',
  'upto600:[&_.hide-s]:hidden upto700:table-fixed upto700:[&_td:first-child]:w-auto upto700:[&_th:first-child]:w-auto',
  'upto700:[&_td:nth-child(2)]:w-[72px] upto700:[&_th:nth-child(2)]:w-[72px] upto700:[&_td:nth-child(3)]:w-[92px] upto700:[&_th:nth-child(3)]:w-[92px]');

/** 카드 (추천 천체·기록) */
export const card = (extra?: string) => cn(
  'card grid content-start gap-2 rounded-[16px] border border-line bg-panel p-4 text-left',
  'transition-[translate,border-color,box-shadow] duration-150 ease-[ease] hover:border-[#3b4677]',
  '[@media(hover:hover)]:hover:-translate-y-[3px] [@media(hover:hover)]:hover:shadow-[0_10px_24px_rgba(0,0,0,.35)]',
  extra,
);
