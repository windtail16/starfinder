import { useState } from 'react';
import { CLOUD_ON, useCloud, cloudEnabled, providers, syncNow, signInKakao, signInGoogle, signInEmail, signOut } from '../lib/cloud';
import { cn } from '../lib/cn';
import { card, chip, input, row } from './ui/cls';

const ago = (t: number | null) => {
  if (!t) return '';
  const s = Math.round((Date.now() - t) / 1000);
  if (s < 60) return '방금';
  if (s < 3600) return `${Math.floor(s / 60)}분 전`;
  if (s < 86400) return `${Math.floor(s / 3600)}시간 전`;
  return new Date(t).toLocaleDateString('ko-KR');
};

/** 관측 기록 화면의 계정·동기화 카드 */
const AVATAR = 'inline-grid size-10 flex-none place-items-center rounded-full bg-[#21406b] object-cover font-bold';

export function AccountCard() {
  return CLOUD_ON ? <AccountCardInner /> : null;
}

function AccountCardInner() {
  const c = useCloud();
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState('');
  const [out, setOut] = useState(false);
  if (!cloudEnabled) return null;
  const run = (f: () => Promise<unknown>) => async () => { setErr(''); try { await f(); } catch (e) { setErr((e as Error).message || String(e)); } };

  if (!c.user) return (
    <div className={card('mx-0 mt-3.5 mb-1 px-[18px] py-4 print:hidden')}>
      <h3 className="m-0 mb-1 text-xl">여러 기기에서 기록 보기</h3>
      <p className="mx-0 mt-0.5 mb-0 text-s text-mute">로그인하면 관측 기록이 계정에 저장돼서 휴대폰과 컴퓨터에서 같이 보고, 기기를 바꿔도 남아요. 지금 이 기기에 있는 기록도 함께 올라가요.</p>
      <div className={row()} style={{ marginTop: 10 }}>
        {providers.includes('kakao') && <button className="cursor-pointer rounded-full border-0 bg-[#FEE500] px-[18px] py-2.5 text-ui font-bold text-[#191919] hover:brightness-[.96]" onClick={run(signInKakao)}>카카오로 시작하기</button>}
        {providers.includes('google') && <button className={chip()} onClick={run(signInGoogle)}>Google로 시작하기</button>}
      </div>
      {providers.includes('email') && (sent
        ? <p className="text-s" style={{ marginTop: 10 }}>{email}로 로그인 링크를 보냈어요. 메일의 링크를 이 기기에서 열어 주세요.</p>
        : <form className={row()} style={{ marginTop: 10 }} onSubmit={e => { e.preventDefault(); void run(async () => { await signInEmail(email.trim()); setSent(true); })(); }}>
            <input className={input()} type="email" required placeholder="이메일로 로그인 링크 받기" value={email} onChange={e => setEmail(e.target.value)} style={{ flex: 1, minWidth: 200 }} />
            <button className={chip()} type="submit">링크 받기</button>
          </form>)}
      {(err || c.error) && <p className="text-s text-[#ff9b8a]" style={{ marginTop: 8 }}>{err || c.error}</p>}
    </div>
  );

  const st = c.status === 'syncing' ? '동기화 중…'
    : c.status === 'offline' ? `오프라인 · 연결되면 올라가요${c.pending ? ` (${c.pending}건 대기)` : ''}`
    : c.status === 'error' ? `동기화 실패: ${c.error ?? ''}`
    : c.lastAt ? `동기화됨 · ${ago(c.lastAt)}` : '동기화 준비';
  return (
    <div className={card('mx-0 mt-3.5 mb-1 px-[18px] py-4 print:hidden')}>
      <div className={row()} style={{ gap: 12, alignItems: 'center' }}>
        {c.user.avatar ? <img src={c.user.avatar} alt="" className={AVATAR} referrerPolicy="no-referrer" /> : <span className={AVATAR}>{c.user.name.slice(0, 1)}</span>}
        <div style={{ flex: 1, minWidth: 0 }}>
          <b>{c.user.name}</b>
          <div className={cn('text-s text-mute', c.status === 'error' && 'text-[#ff9b8a]')}>{st}</div>
        </div>
        <button className={chip()} disabled={c.status === 'syncing'} onClick={() => void syncNow()}>지금 동기화</button>
        {!out && <button className={chip()} onClick={() => setOut(true)}>로그아웃</button>}
      </div>
      {out && (
        <div className={row()} style={{ marginTop: 10 }}>
          <button className={chip()} onClick={run(() => signOut(false))}>로그아웃 (이 기기 기록은 남김)</button>
          <button className={chip({ danger: true })} onClick={run(() => signOut(true))}>로그아웃하고 이 기기 기록 지우기</button>
          <button className={chip()} onClick={() => setOut(false)}>취소</button>
        </div>
      )}
      {err && <p className="text-s text-[#ff9b8a]" style={{ marginTop: 8 }}>{err}</p>}
    </div>
  );
}

/** 계획 화면 버튼 옆 작은 동기화 표시 */
export function SyncDot() {
  const c = useCloud();
  if (!CLOUD_ON || !c.user) return null;
  const t = c.status === 'error' ? '동기화 실패' : c.status === 'offline' ? '오프라인' : c.status === 'syncing' ? '동기화 중' : '동기화됨';
  return <span className={cn('ml-1.5 inline-block size-[7px] rounded-full bg-[#5bd68a] align-middle', c.status === 'syncing' && 'animate-sync-pulse bg-[#7fb2ff]', c.status === 'error' && 'bg-[#ff7a66]', c.status === 'offline' && 'bg-[#8a93a6]')} title={t} aria-label={t} />;
}
