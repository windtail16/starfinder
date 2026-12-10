import type { ReactNode } from 'react';

/** 모든 섹션 제목의 공통 모양: 제목 + 한 줄 설명 + (선택) 오른쪽 동작 */
/** 섹션 제목 글자 (넓은 화면 24px) */
export const H2S = 'm-0 text-h2 leading-[1.3] tracking-[-.01em] min-[1100px]:text-[24px]';

export function SectionHead({ id, title, desc, action }: { id?: string; title: ReactNode; desc?: ReactNode; action?: ReactNode }) {
  return (
    <div className="sh mb-4 flex items-end justify-between gap-3">
      <div className="shT">
        <h2 id={id} className={H2S}>{title}</h2>
        {desc && <p className="mt-1 mb-0 text-s text-mute">{desc}</p>}
      </div>
      {action && <div className="shA">{action}</div>}
    </div>
  );
}
