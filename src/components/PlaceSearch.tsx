import { myLocName } from '../lib/labels';
import { useEffect, useRef, useState } from 'react';
import { parseCoords, searchPlaces, shortName, nearestName, nearestPlace } from '../lib/places';
import { pickSite } from '../actions';
import { searchKakao, kakaoEnabled } from '../lib/kakao';
import type { Place } from '../lib/types';
import { cn } from '../lib/cn';
import { input } from './ui/cls';

/** 지역 이름 검색 + 지도 링크·좌표 붙여넣기 + 내 위치 */
const PMORE = cn('flex cursor-pointer justify-between gap-3 rounded-[8px] px-3 py-2.5 hover:bg-[#252e5c] aria-selected:bg-[#252e5c] [&>small]:whitespace-nowrap [&>small]:text-mute', 'cursor-default py-1.5 text-xs');

export function PlaceSearch({ idPrefix = 'p', autoFocus = false }: { idPrefix?: string; autoFocus?: boolean }) {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [idx, setIdx] = useState(0);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const listRef = useRef<HTMLUListElement>(null);
  const [remote, setRemote] = useState<{ q: string; items: Place[] }>({ q: '', items: [] });
  const [loading, setLoading] = useState(false);
  const c = parseCoords(q);
  const qq = q.trim();
  // 카카오 장소 검색: 입력이 멈추고 0.3초 뒤, 마지막 입력의 결과만 반영
  useEffect(() => {
    if (!kakaoEnabled || c || qq.length < 2) { setLoading(false); return; }
    let live = true;
    setLoading(true);
    const t = setTimeout(() => {
      searchKakao(qq).then(items => { if (live) setRemote({ q: qq, items }); }).catch(() => { if (live) setRemote({ q: qq, items: [] }); }).finally(() => { if (live) setLoading(false); });
    }, 300);
    return () => { live = false; clearTimeout(t); };
  }, [qq, !!c]); // eslint-disable-line react-hooks/exhaustive-deps
  const local = c ? [] : qq ? searchPlaces(q) : [];
  const kakao = !c && remote.q === qq ? remote.items : [];
  const items: Place[] = c
    ? [{ label: `좌표로 이동: ${c.lat}, ${c.lon}`, lat: c.lat, lon: c.lon, kind: 9, key: '' }]
    : [...local.slice(0, kakao.length ? 5 : 12), ...kakao];

  const choose = (p?: Place) => {
    if (!p) return;
    setQ(''); setOpen(false); setMsg('');
    if (p.kind === 3) {
      // 카카오 결과는 저장할 수 없음(실시간 표시만 허용) → 가장 가까운 내장 읍·면·동의 이름·좌표로 관측지를 잡음
      const np = nearestPlace(p.lat, p.lon);
      if (!np) { setMsg('이 장소 근처의 지역을 찾지 못했어요. 지구본에서 직접 눌러 주세요.'); return; }
      pickSite(np.lat, np.lon, shortName(np));
      setMsg(`${p.label} → 관측지는 가까운 지역 "${shortName(np)}" 기준으로 계산해요.`);
      return;
    }
    pickSite(p.lat, p.lon, p.kind === 9 ? nearestName(p.lat, p.lon) : shortName(p));
  };
  const locate = () => {
    setMsg('');
    const fail = (why: string) => setMsg(`${why}지역 이름으로 찾아 주세요.`);
    if (!navigator.geolocation) return fail('이 브라우저는 위치 확인을 지원하지 않아요. ');
    setBusy(true);
    navigator.geolocation.getCurrentPosition(
      pos => {
        setBusy(false);
        const { latitude: la, longitude: lo, accuracy } = pos.coords;
        const nm = nearestName(la, lo);
        pickSite(la, lo, myLocName(nm));
        // 휴대폰에서 앱에 '대략적인 위치'만 허용하면(아이폰 '정확한 위치' 끔, 카카오톡 등 인앱 브라우저 포함) 수~수십 km 흐린 위치가 옴
        if (accuracy > 2000) setMsg(`위치가 대략적이에요(오차 약 ${Math.round(accuracy / 1000)}km). 휴대폰 설정에서 이 앱의 '정확한 위치'를 켜 주세요.`);
      },
      err => { setBusy(false); fail(err.code === 1 ? '위치 권한이 거부됐어요. ' : '위치를 가져오지 못했어요. '); },
      // 정확한 위치로 요청, 1분 넘은 저장 위치는 쓰지 않음
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 },
    );
  };
  const listId = `${idPrefix}-list`;
  return (
    <>
      <div className="relative flex gap-2">
        <button className="inline-flex min-h-11 flex-none items-center gap-1.5 whitespace-nowrap rounded-[10px] border border-line bg-panel px-3 text-ui text-ice aria-busy:opacity-60" type="button" onClick={locate} aria-busy={busy} aria-label="내 위치로 설정" title="내 위치로 설정">
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><circle cx="12" cy="12" r="4" fill="currentColor" /><circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M12 1v4M12 19v4M1 12h4M19 12h4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
          <span className="upto420:hidden">내 위치</span>
        </button>
        <input
          className={input('flex-1')} type="search" autoComplete="off" role="combobox" autoFocus={autoFocus}
          aria-expanded={open && !!q.trim()} aria-controls={listId} aria-autocomplete="list"
          aria-activedescendant={open && items.length ? `${idPrefix}-o${idx}` : undefined}
          aria-label="관측지 검색"
          placeholder={kakaoEnabled ? '예: 화천, 국립청소년우주센터, 캠핑장 이름, 주소' : '예: 화천, 영양 수비면, 강남구, 도쿄'}
          value={q}
          onChange={e => { setQ(e.target.value); setOpen(true); setIdx(0); }}
          onBlur={() => setTimeout(() => setOpen(false), 120)}
          onKeyDown={e => {
            if (!open || !items.length) return;
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault();
              const n = (idx + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
              setIdx(n);
              listRef.current?.children[n]?.scrollIntoView({ block: 'nearest' });
            } else if (e.key === 'Enter') { e.preventDefault(); choose(items[idx]); }
            else if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); }
          }}
        />
        {open && q.trim() && (
          <ul className="absolute inset-x-0 top-[calc(100%+4px)] z-20 m-0 max-h-[340px] list-none overflow-auto rounded-[12px] border border-line bg-[#161d3c] p-1.5 shadow-[0_12px_30px_rgba(0,0,0,.5)]" id={listId} role="listbox" ref={listRef}>
            {items.length ? items.map((p, i) => (
              <li key={p.label + i} id={`${idPrefix}-o${i}`} role="option" className="flex cursor-pointer justify-between gap-3 rounded-[8px] px-3 py-2.5 hover:bg-[#252e5c] aria-selected:bg-[#252e5c] [&>small]:whitespace-nowrap [&>small]:text-mute" aria-selected={i === idx} onMouseDown={e => { e.preventDefault(); choose(p); }}>
                <span>{p.label}{p.sub && <em className="mt-0.5 block text-xs not-italic opacity-60">{p.sub}</em>}</span><small>{p.kind === 3 ? p.cat : ['읍·면·동', '시·군·구', '해외 도시'][p.kind] ?? '좌표'}</small>
              </li>
            )) : loading ? <li aria-disabled="true" className="flex cursor-pointer justify-between gap-3 rounded-[8px] px-3 py-2.5 hover:bg-[#252e5c] aria-selected:bg-[#252e5c] [&>small]:whitespace-nowrap [&>small]:text-mute"><span className="text-mute">찾는 중…</span></li> : <li aria-disabled="true" className="flex cursor-pointer justify-between gap-3 rounded-[8px] px-3 py-2.5 hover:bg-[#252e5c] aria-selected:bg-[#252e5c] [&>small]:whitespace-nowrap [&>small]:text-mute"><span className="text-mute">찾는 곳이 없어요. 좌표(예: 37.76, 126.78)나 지도 앱 링크를 붙여 넣어도 돼요.</span></li>}
            {loading && items.length > 0 && <li aria-disabled="true" className={PMORE}><span className="text-mute">장소 더 찾는 중…</span></li>}
            {kakao.length > 0 && <li aria-disabled="true" className={PMORE}><span className="text-mute">장소 검색: 카카오</span></li>}
          </ul>
        )}
      </div>
      {msg && <p className="text-s" role="status" style={{ margin: '6px 0 0', color: msg.includes('→') ? undefined : '#ffd2c9', opacity: msg.includes('→') ? 0.75 : 1 }}>{msg}</p>}
    </>
  );
}
