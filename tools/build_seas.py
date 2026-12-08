"""바다 이름 자료: Natural Earth ne_10m_geography_marine_polys → public/data/seas.json
   [[이름, 순위, [고리, ...]], ...]  고리 = [경도×100, 위도×100, 차이값...] (첫 점 절댓값, 이후 차이)
   사용: python3 tools/build_seas.py <ne_10m_geography_marine_polys.geojson> <출력 파일>"""
import json, sys
from shapely.geometry import shape
src, out = sys.argv[1], sys.argv[2]
TOL = 0.03  # ≈3km: 해안 가까이 눌러도 육지·바다 판정이 크게 틀리지 않게
# 우리말 관례에 맞춘 이름
KO = {'Yellow Sea': '서해', 'North Pacific Ocean': '태평양', 'South Pacific Ocean': '태평양', 'North Atlantic Ocean': '대서양', 'South Atlantic Ocean': '대서양', 'Sea of Japan': '동해', 'Korea Strait': '대한해협'}
rows = []
for f in json.load(open(src))['features']:
    p = f['properties']
    nm = KO.get(p.get('name')) or p.get('name_ko') or p.get('name')
    if not nm or not f.get('geometry'): continue
    g = shape(f['geometry']).simplify(TOL, preserve_topology=True)
    polys = [g] if g.geom_type == 'Polygon' else list(getattr(g, 'geoms', []))
    rings = []
    for pg in polys:
        pts = [(round(x * 100), round(y * 100)) for x, y in pg.exterior.coords]
        if len(pts) < 4: continue
        flat = [pts[0][0], pts[0][1]]
        for a, b in zip(pts, pts[1:]): flat += [b[0] - a[0], b[1] - a[1]]
        rings.append(flat)
    if rings: rows.append([nm, p.get('scalerank', 9), round(g.area, 2), rings])
rows.sort(key=lambda r: r[2])  # 작은 바다(만·해협)부터: 먼저 걸리는 것이 더 구체적인 이름
json.dump([[r[0], r[1], r[3]] for r in rows], open(out, 'w'), ensure_ascii=False, separators=(',', ':'))
print(len(rows), 'seas')
