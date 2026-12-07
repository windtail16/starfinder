import { useStore, parseEyepieces } from '../store';
import { nelmFromSB } from '../lib/engine';
import { sqmToBortle, BORTLE_TXT } from '../lib/lightPollution';
import { shiftDate } from '../lib/format';
import { PlaceSearch } from './PlaceSearch';
import { Presets } from './Presets';
import { Sk } from './Skeleton';
import type { ReactNode } from 'react';

interface Props { logSlot?: ReactNode; ready: boolean; headline: string; subline: string; siteLine: string; est: number | null; sky: { sqm: number; bortle: number; auto: boolean }; onGear: () => void }

export function SitePanel({ logSlot, ready, headline, subline, siteLine, est, sky, onGear }: Props) {
  const s = useStore();
  const eps = parseEyepieces(s.eps);
  const b = est != null ? sqmToBortle(est) : null;
  return (
    <div className="panel">
      <div className="title">
        {ready ? <><h1>{headline}</h1><p>{subline}</p></> : (
          <div aria-busy="true">
            <span className="sr">오늘 밤 하늘을 계산하고 날씨를 불러오는 중이에요</span>
            <Sk w="92%" h={34} style={{ marginBottom: 10 }} /><Sk w="60%" h={34} />
            <Sk w="85%" h={14} style={{ marginTop: 16 }} /><Sk w="55%" h={14} style={{ marginTop: 8 }} />
          </div>
        )}
      </div>
      {logSlot}
      <div className="ctl">
        <div>
          <span className="lbl">관측지 — 지역 이름으로 찾거나, 지구본을 누르거나, 아래에서 고르세요</span>
          <PlaceSearch />
          <p className="small mute" style={{ margin: '6px 0 10px' }}>{siteLine}</p>
          <Presets />
        </div>
        <label>
          <span className="lbl">관측 날짜 (저녁 기준)</span>
          <div className="datebox">
            <button className="sq" aria-label="하루 전" onClick={() => s.set({ date: shiftDate(s.date, -1) })}>‹</button>
            <input className="inp" type="date" value={s.date} onChange={e => e.target.value && s.set({ date: e.target.value })} />
            <button className="sq" aria-label="하루 뒤" onClick={() => s.set({ date: shiftDate(s.date, 1) })}>›</button>
          </div>
        </label>
        <div>
          <span className="lbl">이곳의 광해 (하늘 밝기)</span>
          <div className="lp" aria-live="polite">
            <div className="lpTop">
              {est != null ? <b>{est.toFixed(2)}</b> : <Sk inline w={96} h={30} />}<span className="lpUnit">mag/arcsec²</span>
              {b && <span className="lpB">보틀 {b}등급 · 맨눈 한계 약 {nelmFromSB(est!).toFixed(1)}등급</span>}
            </div>
            <div className="lpBar" aria-hidden="true"><i style={{ left: `${est != null ? Math.max(0, Math.min(100, ((est - 17) / 5) * 100)) : 50}%` }} /></div>
            <div className="lpScale small mute" aria-hidden="true"><span>대도시 17</span><span>18</span><span>19</span><span>20</span><span>21</span><span>자연 상태 22</span></div>
            <p className="small" style={{ margin: '6px 0 0' }}>
              {b ? BORTLE_TXT[b] : <Sk inline w="70%" h={12} />}
              {!sky.auto && b ? ` · 지금 난이도는 직접 고른 보틀 ${sky.bortle}등급으로 계산하고 있어요.` : ''}
            </p>
          </div>
          <label htmlFor="bortle" className="lbl" style={{ marginTop: 12 }}>난이도 계산 기준</label>
          <select className="inp" id="bortle" value={String(s.bortle)} onChange={e => s.set({ bortle: e.target.value === 'auto' ? 'auto' : +e.target.value })}>
            <option value="auto">위 추정값 사용{est != null ? ` — ${est.toFixed(2)} (보틀 ${b})` : ''}</option>
            <optgroup label="직접 고르기 (현장에서 확인한 하늘)">
              <option value="2">보틀 2 · 아주 어두움 — 은하수에 그림자가 질 정도</option>
              <option value="3">보틀 3 · 시골 하늘 — 은하수가 또렷</option>
              <option value="4">보틀 4 · 시골과 교외 사이 — 은하수가 보임</option>
              <option value="5">보틀 5 · 교외 — 은하수가 희미</option>
              <option value="6">보틀 6 · 밝은 교외 — 은하수 안 보임</option>
              <option value="7">보틀 7 · 도시 외곽</option>
              <option value="8">보틀 8 · 도시 — 별이 손에 꼽힘</option>
              <option value="9">보틀 9 · 대도시 한복판</option>
            </optgroup>
          </select>
          <p className="small mute" style={{ margin: '6px 0 0' }}>달이 없는 맑은 밤 기준이에요. 달빛과 구름은 날짜에 맞춰 자동으로 반영돼요.</p>
        </div>
        <div>
          <span className="lbl">내 장비</span>
          <button className="gear" aria-haspopup="dialog" onClick={onGear}>
            <span>{s.ap}mm f/{(s.fl / s.ap).toFixed(1)} · 아이피스 {eps.join('·')}mm · 고도 {s.minAlt}° 이상</span><span className="gear-e">설정</span>
          </button>
        </div>
      </div>
    </div>
  );
}
