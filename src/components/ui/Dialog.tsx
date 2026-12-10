/* 대화상자 공통 부품 (Radix Dialog + Tailwind).
   Radix가 맡는 것: Tab 초점 가두기, 열 때 초점·닫을 때 원래 자리로 되돌리기, Esc(겹친 창은 맨 위만),
   배경 스크롤 잠금, 뒤 화면을 화면 낭독기에서 숨기기.
   모양 세 가지: center(가운데 상자) · sheet(휴대폰은 아래에서, 넓은 화면은 가운데) · drawer(오른쪽 서랍) */
import * as D from '@radix-ui/react-dialog';
import { chip } from './cls';
import { useLayoutEffect, useRef, type ReactNode } from 'react';

type Kind = 'center' | 'sheet' | 'drawer';

const scrim = 'fixed inset-0 z-[70] bg-[rgba(3,5,15,.6)] data-[state=open]:animate-fade-in data-[state=closed]:animate-fade-out';

const box: Record<Kind, string> = {
  center: 'fixed left-1/2 top-1/2 z-[71] -translate-x-1/2 -translate-y-1/2 w-[min(400px,92vw)] max-h-[90dvh] overflow-auto '
    + 'rounded-l border border-line bg-[#121833] p-6 shadow-[0_20px_60px_rgba(0,0,0,.5)] '
    + 'data-[state=open]:animate-pop-in data-[state=closed]:animate-pop-out',
  sheet: 'fixed inset-x-0 bottom-0 z-[71] mx-auto flex max-h-[92dvh] w-[min(640px,100%)] flex-col '
    + 'rounded-t-[20px] border border-line bg-panel pb-[env(safe-area-inset-bottom)] '
    + 'min-[700px]:bottom-auto min-[700px]:top-1/2 min-[700px]:-translate-y-1/2 min-[700px]:rounded-[20px] '
    + 'data-[state=open]:animate-sheet-in data-[state=closed]:animate-sheet-out',
  drawer: 'fixed inset-y-0 right-0 z-[71] w-[min(420px,100%)] overflow-auto border-l border-line bg-panel '
    + 'px-[max(4vw,18px)] pt-[22px] pb-7 '
    + 'data-[state=open]:animate-drawer-in data-[state=closed]:animate-drawer-out',
};

export interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  kind?: Kind;
  /** 바깥을 눌러도 닫히지 않게 (선택을 꼭 받아야 하는 창) */
  sticky?: boolean;
  /** 제목 줄 오른쪽 닫기 버튼 (center는 기본 없음 — 아래 버튼으로 닫음) */
  closeButton?: boolean;
  /** 열릴 때 초점을 줄 요소 선택자 (없으면 Radix 기본: 첫 초점 가능 요소) */
  initialFocus?: string;
  className?: string;
  footer?: ReactNode;
  children: ReactNode;
}

export function Dialog({ open, onClose, title, kind = 'center', sticky, closeButton = kind !== 'center', initialFocus, className = '', footer, children }: DialogProps) {
  // 연 버튼을 기억했다가 닫히면 그 버튼으로 초점을 돌려줌 (Trigger 없이 상태로 여닫기 때문)
  const back = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => { if (open) back.current = document.activeElement as HTMLElement | null; }, [open]);
  return (
    <D.Root open={open} onOpenChange={o => { if (!o) onClose(); }}>
      <D.Portal>
        <D.Overlay className={scrim} />
        <D.Content
          className={`${box[kind]} ${className}`}
          aria-describedby={undefined}
          onCloseAutoFocus={e => { const el = back.current; if (el?.isConnected) { e.preventDefault(); el.focus(); } }}
          onInteractOutside={sticky ? e => e.preventDefault() : undefined}
          onOpenAutoFocus={initialFocus ? e => { const el = (e.currentTarget as HTMLElement).querySelector<HTMLElement>(initialFocus); if (el) { e.preventDefault(); el.focus(); } } : undefined}
        >
          <div className={kind === 'sheet' ? 'flex flex-none items-center justify-between gap-2.5 px-[18px] pt-4 pb-2' : 'flex items-center justify-between gap-2.5'}>
            <D.Title className={kind === 'drawer' ? 'm-0 text-[24px] leading-tight' : kind === 'sheet' ? 'm-0 text-h2 leading-tight' : 'm-0 mb-1.5 text-xl leading-tight'}>{title}</D.Title>
            {closeButton && <D.Close className={chip()}>닫기</D.Close>}
          </div>
          {kind === 'sheet'
            ? <>
                <div className="grid min-h-0 flex-1 gap-3.5 overflow-auto px-[18px] pt-1 pb-3">{children}</div>
                {footer && <div className="flex flex-none justify-end gap-2 border-t border-line px-[18px] pt-3 pb-4">{footer}</div>}
              </>
            : <>{children}{footer && <div className="mt-3 flex flex-wrap justify-end gap-2">{footer}</div>}</>}
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
