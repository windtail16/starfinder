import { useEffect, useState } from 'react';

/* 짧은 알림: 화면을 움직이지 않고 무엇이 바뀌었는지 알려 줌 (필요하면 '위로' 버튼) */
type T = { id: number; msg: string };
let push: ((t: T) => void) | null = null;
let seq = 0;
export const toast = (msg: string) => push?.({ id: ++seq, msg });

export function Toaster() {
  const [t, setT] = useState<T | null>(null);
  useEffect(() => { push = setT; return () => { push = null; }; }, []);
  useEffect(() => { if (!t) return; const h = setTimeout(() => setT(null), 3200); return () => clearTimeout(h); }, [t]);
  if (!t) return null;
  return (
    <div className="toast" role="status" key={t.id}>
      <span>{t.msg}</span>
      <button className="linkBtn" onClick={() => { window.scrollTo({ top: 0, behavior: 'smooth' }); setT(null); }}>위에서 보기</button>
    </div>
  );
}
