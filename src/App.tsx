import { view, act } from './lib/analytics';
import { nightLabel } from './lib/format';
import { lazy, Suspense, useEffect, useState, type ReactNode, useRef } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { activeSession, startSession, db } from './lib/log';
import { initCloud } from './lib/cloud';
import { sessionDraft } from './lib/snapshot';
import { useRoute, go } from './route';
import { LogButtons } from './components/LogBits';
// 현장 모드·기록 화면은 들어갈 때 받음 (첫 화면 용량 절약)
const FieldMode = lazy(() => import('./components/FieldMode').then(m => ({ default: m.FieldMode })));
const LogList = lazy(() => import('./components/LogViews').then(m => ({ default: m.LogList })));
const SkyView = lazy(() => import('./components/SkyView').then(m => ({ default: m.SkyView })));
// 지구본(three.js 약 150KB)은 PC 첫 화면이나 휴대폰 「지도에서 고르기」에서만 필요 → 그때 받음
const GlobePane = lazy(() => import('./components/GlobePane').then(m => ({ default: m.GlobePane })));
const SessionView = lazy(() => import('./components/LogViews').then(m => ({ default: m.SessionView })));
import { useStore } from './store';
import { useStaticData, usePlan, useWeek, useMedia, useToday } from './hooks';
import { IconSprite } from './components/Icons';
import { SitePanel } from './components/SitePanel';
import { NightSection, weatherSummary } from './components/NightSection';
import { Picks, topPicks } from './components/Picks';
import { SkyNews, SkyNewsLine, useSkyEvents } from './components/SkyNews';
import { BORTLE_TXT } from './lib/lightPollution';
import { resolveName, coordName } from './lib/places';
import { ObjectList } from './components/ObjectList';
import { GearDrawer } from './components/GearDrawer';
import { OfflineBanner } from './components/OfflineBanner';
import { ErrorBoundary } from './components/ErrorBoundary';
import { TopBar } from './components/TopBar';
import { PlanPanel, PlanImport } from './components/Plan';
import { Collection } from './components/Collection';
import { Toaster } from './components/Toast';
import { band, chip, primary, row, wrap } from './components/ui/cls';
import { useShallow } from 'zustand/react/shallow';

export default function App() {
  const { catalog, skyReady, placesReady } = useStaticData();
  const { n, est, sky, weather, cloudAt, results, scope } = usePlan(catalog, skyReady);
  const route = useRoute();
  const active = useLiveQuery(() => activeSession(), []);
  const activeCount = useLiveQuery(() => (active ? db.observations.where('sessionId').equals(active.id).count() : 0), [active?.id]) ?? 0;
  const s = useStore(useShallow(x => ({ date: x.date, lat: x.lat, lon: x.lon, red: x.red, seq: x.seq, set: x.set, site: x.site })));
  const [gear, setGear] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  // 넓은 화면은 지구본을 옆에 두고, 휴대폰은 필요할 때만 띄움(첫 화면을 가볍게)
  const wide = useMedia('(min-width: 821px)');
  useEffect(() => { document.documentElement.classList.toggle('red', s.red); }, [s.red]);
  useEffect(() => { document.documentElement.classList.toggle('onmain', route.view === 'main' || route.view === 'plan'); }, [route.view]);
  useEffect(() => { void initCloud(); }, []);

  // 이름 없는 관측지(바다·해외 등 지도에서 고른 곳)는 가까운 도시·행정구역 이름을 찾아 붙임
  useEffect(() => {
    if (s.site) return;
    const { lat, lon, seq } = s;
    void resolveName(lat, lon).then(nm => { if (!useStore.getState().site) useStore.getState().renameSite(seq, nm); });
  }, [s.site, s.lat, s.lon, s.seq]);
  const site = s.site || coordName(s.lat, s.lon);
  const ns = `${s.lat >= 0 ? s.lat.toFixed(2) + '°N' : (-s.lat).toFixed(2) + '°S'} ${s.lon >= 0 ? s.lon.toFixed(2) + '°E' : (-s.lon).toFixed(2) + '°W'}`;
  const siteLine = `관측지: ${s.site || coordName(s.lat, s.lon)} · ${ns}`;
  // 날씨에 따라 바뀌는 내용은 날씨가 도착(또는 실패·범위 밖)한 뒤에 보여 줌
  const wxPending = weather.status === 'loading' || weather.status === 'idle';
  // 처음 한 번만 날씨를 기다리며 뼈대를 보여 주고, 그 뒤 날짜·관측지를 바꿀 땐 내용을 그대로 둔 채 갱신
  // (뼈대로 바뀌면 화면 높이가 줄었다 늘며 위로 '덜컥' 움직임)
  const shownOnce = useRef(false);
  if (!!catalog && skyReady && !wxPending) shownOnce.current = true;
  const ready = !!catalog && skyReady && (!wxPending || shownOnce.current);
  const updating = ready && wxPending;
  const ws = weatherSummary(n, cloudAt);
  const vis = results.filter(r => r.cls !== 'none').length;
  // 도시·맨눈처럼 은하가 거의 안 보이는 조건이면 '은하 보기 좋은 밤'이라 하지 않음
  const galaxies = results.filter(r => r.o.t === 'galaxy' && (r.cls === 'easy' || r.cls === 'medium')).length;
  const [, m, d] = s.date.split('-').map(Number);
  const headline =
    ws && ws.avg > 0.7 ? `${site}, 구름 많은 밤 — 관측이 어려울 수 있어요`
    : n.darkMin >= 240 && (!ws || ws.clearMin >= 180) ? `${site}, 달 없는 어둠 ${(n.darkMin / 60).toFixed(0)}시간 — ${galaxies >= 3 ? '은하' : '별'} 보기 좋은 밤`
    : n.moonFrac > 0.75 ? `${site}, 밝은 달의 밤 — 달과 행성, 성단이 주인공`
    : `${site}, ${nightLabel(s.date)} 볼 수 있는 천체 ${vis}개`;
  const subline = `${m}월 ${d}일 저녁부터 다음 날 새벽까지 · ${BORTLE_TXT[sky.bortle] ?? ''}`;
  const picks = topPicks(results);
  // 탭을 열어 둔 채 날짜가 바뀌면: 하늘 소식·7일 별점을 다시 계산하고, '오늘'을 보던 중이면 새 오늘로 넘김
  useEffect(() => { view(location.hash); }, [route.view]);
  // 관측지·날짜를 바꿔 보는지(방문당 한 번만 셈)
  const first = useRef(true);
  useEffect(() => { if (first.current) return; act('site-change', true); }, [s.site]);
  useEffect(() => { if (first.current) { first.current = false; return; } act('date-change', true); }, [s.date]);
  const today = useToday();
  const prevToday = useRef(today);
  useEffect(() => {
    if (prevToday.current !== today) { if (useStore.getState().date === prevToday.current) s.set({ date: today }); prevToday.current = today; }
  }, [today, s]);
  const events = useSkyEvents(today);
  const week = useWeek(s.lat, s.lon, today);
  const [siteOpen, setSiteOpen] = useState(false);
  const desk = useMedia('(min-width: 1100px)');
  const changeSite = () => { setSiteOpen(true); window.scrollTo({ top: 0, behavior: 'smooth' }); };

  const start = async () => { act('start');
    const draft = sessionDraft({ site: s.site, lat: s.lat, lon: s.lon, date: s.date, n, sky, est, scope, weather: weather.data, cloudAt });
    await startSession(draft);
    go('/field');
  };
  let overlay: ReactNode = null;
  if (route.view === 'field') overlay = active ? <FieldMode session={active} results={results} cloudAt={cloudAt} />
    : active === null ? <main className={band()}><div className={wrap()}><h1 style={{ fontSize: 30 }}>진행 중인 관측이 없어요</h1><p className="text-mute">계획 화면에서 관측지와 날짜를 확인한 뒤 시작하세요.</p><div className={row()}><button className={primary()} onClick={start}>지금 관측 시작</button><button className={chip()} onClick={() => go('/')}>계획 화면</button></div></div></main> : null;
  if (route.view === 'log') overlay = <LogList />;
  if (route.view === 'session') overlay = <SessionView id={route.id} catalog={catalog} />;
  if (route.view === 'sky') overlay = <SkyView targetId={route.target} results={results} catalog={catalog} night={n} />;

  // 휴대폰은 목록 위 상세로 이동, PC는 오른쪽 패널로 열려 제자리 유지
  const openDetail = (id: string) => { s.set({ selId: id }); if (!desk) requestAnimationFrame(() => document.getElementById('detail')?.scrollIntoView({ behavior: 'smooth', block: 'start' })); };

  return (
    <>
      <IconSprite />
      <Toaster />
      <OfflineBanner />
      {overlay && <ErrorBoundary key={route.view} onClose={() => go('/')}><Suspense fallback={<div><p className="text-s text-mute" style={{ padding: 24 }}>불러오는 중…</p></div>}>{overlay}</Suspense></ErrorBoundary>}
      {route.view === 'plan' && <PlanImport query={route.query} onDone={() => go('/')} />}
      <div hidden={route.view !== 'main' && route.view !== 'plan'} className={updating ? '[&_.metrics]:opacity-55 [&_.metrics]:transition-opacity [&_.metrics]:duration-200 [&_.picks]:opacity-55 [&_.picks]:transition-opacity [&_.picks]:duration-200 [&_.tbl_tbody]:opacity-55 [&_.tbl_tbody]:transition-opacity [&_.tbl_tbody]:duration-200' : undefined}>
      {desk && <TopBar days={week.days} onChange={changeSite} onStart={active ? () => go('/field') : start} startLabel={active ? '이어서 기록' : '관측 시작'} />}
      <header className={band('hero min-[821px]:relative min-[821px]:min-h-[clamp(620px,78vh,820px)] min-[821px]:overflow-hidden min-[821px]:bg-black min-[821px]:p-0')}>
        <div className={wrap('grid grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] items-start gap-[clamp(18px,3vw,40px)] upto820:grid-cols-1 min-[821px]:block min-[821px]:min-h-[inherit] min-[821px]:max-w-none')}>
          {(wide || mapOpen) && <Suspense fallback={null}><GlobePane n={n} skyReady={skyReady} placesReady={placesReady} siteLine={siteLine} startBig={!wide} onClose={wide ? undefined : () => setMapOpen(false)} /></Suspense>}
          <SitePanel week={week} open={siteOpen} setOpen={setSiteOpen} news={<SkyNewsLine ev={events} />} logSlot={<LogButtons active={active} count={activeCount} onStart={start} />} ready={ready} headline={headline} subline={subline} siteLine={siteLine} est={est} onGear={() => setGear(true)} onMap={wide ? undefined : () => setMapOpen(true)} />
        </div>
      </header>
      {desk ? (
        // PC: 왼쪽은 고르기(추천·목록), 오른쪽은 늘 보이는 오늘 밤 상황(흐름·날씨·소식)
        <div className="body2 mx-auto grid max-w-[1340px] grid-cols-[minmax(0,1fr)_400px] items-start gap-8 px-[max(2.5vw,24px)] pt-2 pb-10 [&_.band]:px-0 [&_.band]:pt-7 [&_.band]:pb-2 [&_.wrap]:max-w-none">
          <div className="b2main min-[1100px]:[&_.picks]:grid-cols-[repeat(3,minmax(0,1fr))] [&_.picks>.cardW:first-child]:col-span-2">
            <Picks picks={picks} tz={n.tzMin} onPick={openDetail} ready={ready} />
            <ObjectList results={results} n={n} cloudAt={cloudAt} ready={ready} pickIds={picks.map(r => r.o.id)} />
          </div>
          <aside className="b2side sticky top-4 grid max-h-[calc(100vh-32px)] gap-3.5 overflow-auto pt-7 [scrollbar-width:thin] [html.tbOn_&]:top-16 [html.tbOn_&]:max-h-[calc(100vh-80px)] [&_.band.band]:rounded-[18px] [&_.band.band]:border [&_.band.band]:border-line [&_.band.band]:bg-[#0d1124] [&_.band.band]:p-[18px] [&_.metrics]:grid-cols-2 [&_.sh_h2]:text-xl [&_.news]:grid-cols-1 [&_.newsItem]:p-2.5" aria-label={`${nightLabel(s.date)} 상황`}>
            <PlanPanel results={results} tz={n.tzMin} onOpen={openDetail} compact />
            <NightSection n={n} results={results} weather={weather} cloudAt={cloudAt} ready={ready} />
            <SkyNews ev={events} />
            {ready && <Collection results={results} tz={n.tzMin} onOpen={openDetail} total={catalog?.length ?? 0} />}
          </aside>
        </div>
      ) : <>
        <Picks picks={picks} tz={n.tzMin} onPick={openDetail} ready={ready} />
        <PlanPanel results={results} tz={n.tzMin} onOpen={openDetail} />
        <NightSection n={n} results={results} weather={weather} cloudAt={cloudAt} ready={ready} />
        <SkyNews ev={events} />
        {ready && <Collection results={results} tz={n.tzMin} onOpen={openDetail} total={catalog?.length ?? 0} />}
        <ObjectList results={results} n={n} cloudAt={cloudAt} ready={ready} pickIds={picks.map(r => r.o.id)} />
      </>}
      <footer className={band()} style={{ borderTop: '1px solid var(--line)' }}>
        <details className={wrap('text-s text-mute')}>
          <summary className="cursor-pointer py-2 text-mute">출처와 계산 방식</summary>
          <div style={{ display: 'grid', gap: 8, maxWidth: '80ch', marginTop: 8 }}>
          <p style={{ margin: 0 }}>방문 통계는 Vercel Web Analytics로 화면·주요 버튼을 몇 번 썼는지만 세요. 쿠키를 쓰지 않고 개인을 알아볼 수 있는 정보는 모으지 않아요.</p>
            <p style={{ margin: 0 }}><b style={{ color: 'var(--ink)' }}>계산 방식</b> — 해·달·행성 위치는 astronomy-engine, 딥스카이 천체는 OpenNGC 카탈로그(메시에 110개 + 밝은 NGC/IC)로 계산해요. 난이도는 하늘 밝기(광해 + 달빛), 대기 소광, 구경에 따른 한계등급과 천체 중심부 표면밝기를 비교한 <b style={{ color: 'var(--ink)' }}>근사 모델</b>이에요.</p>
          <p style={{ margin: 0 }}>날씨는 Open-Meteo를 통해 유럽(ECMWF)·독일(ICON)·미국(GFS)·일본(JMA) 모델의 시간별 운량을 받아 평균하고, 국내 관측지는 3일 이내 기상청 단기예보(하늘상태를 운량으로 환산)도 함께 써요. 또 90일보다 오래된 날짜는 ERA5 재분석 자료를 써요. 광해 수치는 David Lorenz의 2025 광해 지도(NOAA VIIRS 위성 밤 불빛 → Cinzano 모델로 계산한 천정 하늘 밝기) 원자료를 작성자의 허락을 받아 약 1km 격자로 쓴 모델 추정값이라 실제 측정과 차이 날 수 있어요. 보틀 등급은 이 하늘 밝기에서 환산한 참고값이에요.</p>
          <p style={{ margin: 0 }}>지구본 이미지: 낮은 Solar System Scope(CC BY 4.0, NASA 자료 기반), 밤 불빛은 NASA Black Marble 2016, 광해 지도와 하늘 밝기 값은 <a href="https://djlorenz.github.io/astronomy/lp/" target="_blank" rel="noopener">Light Pollution Atlas 2025 © David J. Lorenz</a>(허락받아 사용), 은하수는 Solar System Scope(CC BY 4.0), 달 표면은 Stellarium·R. Kabatsayev(LROC WAC, CC BY-SA 4.0), 별 목록은 d3-celestial. 행정 경계는 vuski/admdongkor(2026.10), 국경·해외 행정구역·지명·바다 이름은 Natural Earth(퍼블릭 도메인), 별자리 선·이름은 d3-celestial(BSD-3). 날씨 데이터: Open-Meteo.com (CC BY 4.0), 기상청 단기예보(공공데이터포털, 공공누리 제1유형).</p>
          </div>
        </details>
      </footer>
      </div>
      <GearDrawer open={gear} onClose={() => setGear(false)} est={est} />
      {s.red && route.view === 'main' && <button className="fixed right-4 bottom-[calc(16px+env(safe-area-inset-bottom))] z-30 min-h-12 rounded-full border border-[#6b2a2a] bg-[#2a0f12] px-[18px] text-ui text-[#ffb3a8] shadow-[0_6px_20px_rgba(0,0,0,.45)] aria-pressed:bg-[#5a1414] aria-pressed:text-white print:hidden [html.fieldmode_&]:hidden [html.gopen_&]:hidden [html.skymode_&]:hidden" aria-pressed="true" onClick={() => s.set({ red: false })}>적색 끄기</button>}
    </>
  );
}
