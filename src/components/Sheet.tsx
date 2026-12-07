import { useEffect, useRef, type ReactNode } from 'react';
/** 아래에서 올라오는 시트형 대화상자 (Esc·바깥 누르면 닫힘, 열릴 때 첫 버튼에 초점) */
export function Sheet({ title, onClose, children, footer }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.querySelector<HTMLElement>('button, input, textarea, select')?.focus();
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', k);
    return () => { window.removeEventListener('keydown', k); prev?.focus?.(); };
  }, [onClose]);
  return (
    <div className="sheetWrap" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title} ref={ref}>
        <div className="sheetHead"><h2>{title}</h2><button className="chip" onClick={onClose}>닫기</button></div>
        <div className="sheetBody">{children}</div>
        {footer && <div className="sheetFoot">{footer}</div>}
      </div>
    </div>
  );
}
