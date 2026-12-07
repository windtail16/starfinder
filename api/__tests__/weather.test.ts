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
