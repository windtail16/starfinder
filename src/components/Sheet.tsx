import type { ReactNode } from 'react';
import { Dialog } from './ui/Dialog';
/** 아래에서 올라오는 시트형 대화상자 (넓은 화면은 가운데). 띄울 때만 그리므로 늘 열린 상태 */
export function Sheet({ title, onClose, children, footer }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode }) {
  return <Dialog open kind="sheet" title={title} onClose={onClose} footer={footer}>{children}</Dialog>;
}
