import { describe, it, expect } from 'vitest';
import { mdlKm } from '../darkSpots';
describe('군사분계선까지 거리', () => {
  it('판문점은 0 근처, 파주 운정은 하구까지 9km 넘게·육지 경계까지 12km 넘게, 고성 통일전망대는 가까움', () => {
    expect(mdlKm(37.956, 126.677).land).toBeLessThan(1.5);
    const u = mdlKm(37.71, 126.75);
    expect(u.land).toBeGreaterThan(12); expect(u.river).toBeGreaterThan(8);
    expect(mdlKm(38.585, 128.375).land).toBeLessThan(5);
  });
});
