import type { ReactNode } from 'react';

/** 모든 섹션 제목의 공통 모양: 제목 + 한 줄 설명 + (선택) 오른쪽 동작 */
export function SectionHead({ id, title, desc, action }: { id?: string; title: ReactNode; desc?: ReactNode; action?: ReactNode }) {
  return (
    <div className="sh">
      <div className="shT">
        <h2 id={id}>{title}</h2>
        {desc && <p>{desc}</p>}
      </div>
      {action && <div className="shA">{action}</div>}
    </div>
  );
}
