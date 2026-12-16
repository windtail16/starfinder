/* 이번 주 띠 아래: 맑은 밤 알림 켜기/끄기, 알림 위치 바꾸기 */
import { useState } from 'react';
import { useStore } from '../store';
import { pushSupport, subscribePush, unsubscribePush } from '../lib/push';
import { tzOf } from '../lib/format';
import { act } from '../lib/analytics';
import { toast } from './Toast';
import { chip } from './ui/cls';
import { useShallow } from 'zustand/react/shallow';

export function PushToggle() {
  const s = useStore(useShallow(x => ({ alert: x.alert, lat: x.lat, lon: x.lon, set: x.set, site: x.site })));
  const [busy, setBusy] = useState(false);
  const sup = pushSupport();
  if (sup === 'no') return null;
  const a = s.alert;
  const here = !!a && Math.abs(a.lat - s.lat) < 0.01 && Math.abs(a.lon - s.lon) < 0.01;
  const on = async () => {
    setBusy(true);
    try { await subscribePush(s.lat, s.lon, s.site, tzOf(s.lat, s.lon)); s.set({ alert: { lat: s.lat, lon: s.lon, site: s.site } }); act('push-on'); toast(`${s.site}에 맑은 밤이 오면 오후 5시쯤 알려 드릴게요`); }
    catch (e) { toast((e as Error).message); }
    setBusy(false);
  };
  const off = async () => { setBusy(true); await unsubscribePush().catch(() => {}); s.set({ alert: null }); act('push-off'); toast('알림을 껐어요'); setBusy(false); };
  return (
    <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1.5 text-s text-mute [&_b]:font-semibold [&_b]:text-ink">
      <svg className={sup === 'ios-install' ? 'mt-[3px] flex-none self-start' : 'flex-none'} viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true"><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0" /></svg>
      {sup === 'ios-install' ? (
        <span className="min-w-0 flex-1 basis-0 text-mute">맑은 밤 알림은 Safari 공유 버튼 → <b>홈 화면에 추가</b> 후, 홈 화면 아이콘으로 열면 켤 수 있어요.</span>
      ) : !a ? (
        <><span className="text-mute">맑은 밤이 오면 알려 드릴까요?</span><button className={chip({ sm: true })} disabled={busy} onClick={on}>맑은 밤 알림 받기</button></>
      ) : (
        <><span className="text-mute">맑은 밤 알림: <b>{a.site}</b></span>
          {!here && <button className={chip({ sm: true })} disabled={busy} onClick={on}>이 위치로 바꾸기</button>}
          <button className={chip({ sm: true })} disabled={busy} onClick={off}>끄기</button></>
      )}
    </div>
  );
}
