import { useEffect, useState } from 'react';
/** 오프라인일 때 상단에 상태 표시 (천체 계산은 기기에서 하므로 계속 동작) */
export function OfflineBanner() {
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true), off = () => setOnline(false);
    window.addEventListener('online', on); window.addEventListener('offline', off);
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); };
  }, []);
  if (online) return null;
  return (
    <div className="sticky top-0 z-70 border-b border-[#6b2f2a] bg-[#3a1f2a] px-[max(5vw,16px)] py-2.5 text-center text-ui text-[#ffd2c9] print:hidden" role="status">
      오프라인이에요. 천체 계산과 광해는 그대로 쓸 수 있고, 날씨는 이 관측지에서 마지막으로 받은 예보가 있으면 그걸 보여 줘요.
    </div>
  );
}
