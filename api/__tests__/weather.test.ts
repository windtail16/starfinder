import { describe, it, expect, vi, afterEach } from 'vitest';
import handler from '../weather';

type Res = { code: number; body: unknown; headers: Record<string, string> };
const call = async (query: Record<string, string>) => {
  const out: Res = { code: 200, body: null, headers: {} };
  const res = {
    status(c: number) { out.code = c; return res; },
    json(b: unknown) { out.body = b; return res; },
    setHeader(k: string, v: string) { out.headers[k] = v; return res; },
  };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await handler({ query } as any, res as any);
  return out;
};
const today = () => new Date().toISOString().slice(0, 10);
const plus = (d: number) => new Date(Date.now() + d * 86400000).toISOString().slice(0, 10);

afterEach(() => vi.unstubAllGlobals());

describe('/api/weather', () => {
  it('필수 값이 없거나 잘못되면 400', async () => {
    expect((await call({ lat: '37', lon: '127' })).code).toBe(400);
    expect((await call({ lat: '99', lon: '127', start: today(), end: plus(1) })).code).toBe(400);
  });
  it('15일 넘게 남은 날짜는 외부 호출 없이 out_of_range', async () => {
    const f = vi.fn(); vi.stubGlobal('fetch', f);
    const r = await call({ lat: '37.76', lon: '126.78', start: plus(20), end: plus(21) });
    expect(r.body).toEqual({ status: 'out_of_range' });
    expect(f).not.toHaveBeenCalled();
  });
  it('여러 모델 응답을 모델별로 묶고, 비어 있는 모델은 뺌', async () => {
    const hourly = {
      time: [1, 2],
      cloud_cover_ecmwf_ifs025: [10, 20], cloud_cover_low_ecmwf_ifs025: [5, 5], cloud_cover_mid_ecmwf_ifs025: [0, 0], cloud_cover_high_ecmwf_ifs025: [5, 15],
      cloud_cover_icon_seamless: [null, null],
      temperature_2m_ecmwf_ifs025: [1, 0], dew_point_2m_ecmwf_ifs025: [0, -1], wind_speed_10m_ecmwf_ifs025: [3, 3],
    };
    let url = '';
    vi.stubGlobal('fetch', async (u: string) => { url = u; return { ok: true, json: async () => ({ hourly }) }; });
    const r = await call({ lat: '37.761', lon: '126.784', start: today(), end: plus(1) });
    const body = r.body as { models: Record<string, unknown>; temperature_2m: number[]; source: string };
    expect(url).toContain('latitude=37.76'); // 캐시 효율을 위해 소수 둘째 자리로 반올림
    expect(url).toContain('models=ecmwf_ifs025,icon_seamless,gfs_seamless,jma_seamless');
    expect(Object.keys(body.models)).toEqual(['ecmwf_ifs025']);
    expect(body.temperature_2m).toEqual([1, 0]);
    expect(body.source).toBe('forecast');
    expect(r.headers['Cache-Control']).toContain('s-maxage=1800');
  });
  it('90일보다 오래된 날짜는 재분석(ERA5) 자료', async () => {
    let url = '';
    vi.stubGlobal('fetch', async (u: string) => { url = u; return { ok: true, json: async () => ({ hourly: { time: [1], cloud_cover: [50] } }) }; });
    const r = await call({ lat: '37.76', lon: '126.78', start: '2024-01-10', end: '2024-01-11' });
    expect(url).toContain('archive-api.open-meteo.com');
    expect((r.body as { source: string }).source).toBe('archive');
  });
  it('외부 서버 오류는 502', async () => {
    vi.stubGlobal('fetch', async () => ({ ok: false, status: 500, text: async () => 'boom' }));
    expect((await call({ lat: '37.76', lon: '126.78', start: today(), end: plus(1) })).code).toBe(502);
  });
});

import { toGrid, inKorea, latestBase, cloudFromItems } from '../weather';

describe('기상청 단기예보', () => {
  it('격자 변환: 서울 시청 → (60, 127), 활용가이드 값과 같음', () => {
    expect(toGrid(37.5665, 126.978)).toEqual({ nx: 60, ny: 127 });
    expect(toGrid(33.4996, 126.5312)).toEqual({ nx: 53, ny: 38 }); // 제주시
  });
  it('국내만', () => { expect(inKorea(37.76, 126.78)).toBe(true); expect(inKorea(35.68, 139.69)).toBe(false); });
  it('발표 시각: 발표 15분 뒤부터, 새벽 2시 전엔 전날 23시', () => {
    expect(latestBase(Date.parse('2026-12-08T11:10:00+09:00'))).toEqual({ base_date: '20261208', base_time: '0800' });
    expect(latestBase(Date.parse('2026-12-08T11:20:00+09:00'))).toEqual({ base_date: '20261208', base_time: '1100' });
    expect(latestBase(Date.parse('2026-12-08T01:00:00+09:00'))).toEqual({ base_date: '20261207', base_time: '2300' });
  });
  it('하늘상태 → 운량, 비·눈이면 100%, 시각은 KST → UTC', () => {
    const m = cloudFromItems([
      { category: 'SKY', fcstDate: '20261208', fcstTime: '2100', fcstValue: '1' },
      { category: 'PTY', fcstDate: '20261208', fcstTime: '2100', fcstValue: '0' },
      { category: 'SKY', fcstDate: '20261208', fcstTime: '2200', fcstValue: '4' },
      { category: 'PTY', fcstDate: '20261208', fcstTime: '2200', fcstValue: '3' },
      { category: 'TMP', fcstDate: '20261208', fcstTime: '2200', fcstValue: '-3' },
    ]);
    expect(m.get(Date.parse('2026-12-08T12:00:00Z') / 1000)).toBe(25);
    expect(m.get(Date.parse('2026-12-08T13:00:00Z') / 1000)).toBe(100);
    expect(m.size).toBe(2);
  });
  it('키가 있으면 국내 관측지에 기상청을 한 모델로 붙이고, 실패해도 나머지는 그대로', async () => {
    const t0 = Math.floor(Date.now() / 3600000) * 3600; // 이번 정시(UTC 초)
    const kst = new Date((t0 + 9 * 3600) * 1000);
    const d = `${kst.getUTCFullYear()}${String(kst.getUTCMonth() + 1).padStart(2, '0')}${String(kst.getUTCDate()).padStart(2, '0')}`;
    const hh = `${String(kst.getUTCHours()).padStart(2, '0')}00`;
    const hourly = { time: [t0, t0 + 3600], cloud_cover_ecmwf_ifs025: [10, 20], cloud_cover_low_ecmwf_ifs025: [0, 0], cloud_cover_mid_ecmwf_ifs025: [0, 0], cloud_cover_high_ecmwf_ifs025: [10, 20] };
    const urls: string[] = [];
    vi.stubGlobal('fetch', async (u: string) => {
      urls.push(u);
      if (u.includes('apis.data.go.kr')) return { ok: true, text: async () => JSON.stringify({ response: { header: { resultCode: '00' }, body: { items: { item: [{ category: 'SKY', fcstDate: d, fcstTime: hh, fcstValue: '3' }] } } } }) };
      return { ok: true, json: async () => ({ hourly }) };
    });
    vi.stubEnv('KMA_SERVICE_KEY', 'a+b/c==');
    const r = await call({ lat: '37.76', lon: '126.78', start: today(), end: plus(1) });
    const body = r.body as { models: Record<string, { cloud_cover: (number | null)[] }> };
    expect(body.models.kma.cloud_cover).toEqual([70, null]);
    expect(urls.find(u => u.includes('data.go.kr'))).toContain('serviceKey=a%2Bb%2Fc%3D%3D');
    // 해외는 기상청 호출 안 함
    urls.length = 0;
    await call({ lat: '35.68', lon: '139.69', start: today(), end: plus(1) });
    expect(urls.some(u => u.includes('data.go.kr'))).toBe(false);
    // 기상청 오류 → 나머지 모델은 그대로, 오류 메모
    vi.stubGlobal('fetch', async (u: string) => u.includes('data.go.kr')
      ? { ok: true, text: async () => '<OpenAPI_ServiceResponse><returnAuthMsg>SERVICE_KEY_IS_NOT_REGISTERED_ERROR</returnAuthMsg></OpenAPI_ServiceResponse>' }
      : { ok: true, json: async () => ({ hourly }) });
    const r2 = await call({ lat: '37.76', lon: '126.78', start: today(), end: plus(1) });
    const b2 = r2.body as { models: Record<string, unknown>; kmaNote?: string };
    expect(b2.models.kma).toBeUndefined();
    expect(b2.models.ecmwf_ifs025).toBeDefined();
    expect(b2.kmaNote).toContain('SERVICE_KEY');
    vi.unstubAllEnvs();
  });
});
