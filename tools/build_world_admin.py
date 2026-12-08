"""Natural Earth 10m → 해외 1단계 행정구역 경계선 + 지명 (지구본 확대 시 지연 로드)
   한국(KOR)은 국내 자료(시·도, 시·군·구)를 쓰므로 제외.
   출력 public/data/world-admin.json
     lines: [[x0,y0,dx,dy,...], ...]  좌표 ×100(0.01°) 정수, 첫 점 이후 차분
     names: [[이름, 위도×100, 경도×100, 단계], ...]  단계 0=행정구역, 1=주요 도시, 2=기타 도시
   사용: python3 tools/build_world_admin.py <natural-earth-vector/geojson 폴더> <출력 파일>"""
import json, sys
from shapely.geometry import shape, LineString, MultiLineString
from shapely.ops import linemerge
src, out = sys.argv[1], sys.argv[2]
TOL = 0.08  # 단순화 허용 오차(°) ≈ 9km: 관측지 고르기엔 충분하고 용량·그리기 부담을 줄임

lines = []
L = json.load(open(f'{src}/ne_10m_admin_1_states_provinces_lines.geojson'))
segs = []
for f in L['features']:
    if f['properties'].get('ADM0_A3') == 'KOR' or not f.get('geometry'): continue
    g = shape(f['geometry'])
    segs += [g] if isinstance(g, LineString) else list(g.geoms)
# 끊어진 조각을 이어 붙인 뒤 단순화 (줄 수·용량 감소)
merged = linemerge(MultiLineString(segs))
for part in (merged.geoms if hasattr(merged, 'geoms') else [merged]):
    part = part.simplify(TOL, preserve_topology=False)
    pts = [(round(x * 100), round(y * 100)) for x, y in part.coords]
    dedup = [pts[0]] + [p for i, p in enumerate(pts[1:], 1) if p != pts[i - 1]]
    if len(dedup) < 2: continue
    flat = [dedup[0][0], dedup[0][1]]
    for a, b in zip(dedup, dedup[1:]): flat += [b[0] - a[0], b[1] - a[1]]
    lines.append(flat)

names = []
A = json.load(open(f'{src}/ne_10m_admin_1_states_provinces.geojson'))
for f in A['features']:
    p = f['properties']
    if p.get('adm0_a3') == 'KOR' or p.get('latitude') is None: continue
    nm = p.get('name_ko') or p.get('name')
    if not nm: continue
    names.append([nm, round(p['latitude'] * 100), round(p['longitude'] * 100), 0, p.get('labelrank') or 9])
P = json.load(open(f'{src}/ne_10m_populated_places.geojson'))
for f in P['features']:
    p = f['properties']
    if p.get('ADM0_A3') == 'KOR': continue
    nm = p.get('NAME_KO') or p.get('NAME')
    if not nm: continue
    pop = p.get('POP_MAX') or 0
    sr = p.get('SCALERANK', 10)
    if pop < 50000 and not p.get('FEATURECLA', '').startswith('Admin'): continue  # 인구 5만 미만 소도시는 제외(간소화)
    tier = 1 if (sr <= 5 or pop >= 300000 or p.get('FEATURECLA', '').startswith('Admin-0 capital')) else 2
    names.append([nm, round(p['LATITUDE'] * 100), round(p['LONGITUDE'] * 100), tier, sr])
# 단계 → 중요도(작을수록 먼저) 순으로 정렬해 두면, 겹칠 때 중요한 이름이 남음
names.sort(key=lambda r: (r[3], r[4]))
names = [r[:4] for r in names]
json.dump({'lines': lines, 'names': names}, open(out, 'w'), ensure_ascii=False, separators=(',', ':'))
print('lines', len(lines), 'pts', sum(len(l) // 2 for l in lines), 'names', len(names))
