"""Natural Earth 50m 국가 → 지구본 국가 이름 (첫 접속에 함께 받는 작은 파일)
   출력 public/data/countries.json: [[이름, 위도×100, 경도×100, 중요도], ...] 중요도(LABELRANK) 작을수록 먼저
   사용: python3 tools/build_countries.py <natural-earth-vector/geojson 폴더> <출력 파일>"""
import json, sys
src, out = sys.argv[1], sys.argv[2]
SHORT = {'PRK': '북한', 'CHN': '중국', 'AUS': '호주', 'ZAF': '남아공', 'COD': '콩고민주공화국', 'CAF': '중앙아프리카',
         'BIH': '보스니아', 'FSM': '미크로네시아', 'TWN': '대만'}
# 나라가 넓어 대표점 하나로는 부족한 곳: 이름을 한 번 더
EXTRA = [('러시아', 62.0, 100.0, 2), ('러시아', 66.0, 150.0, 3), ('캐나다', 58.0, -75.0, 3), ('미국', 64.0, -152.0, 4)]
rows = []
for f in json.load(open(f'{src}/ne_50m_admin_0_countries.geojson'))['features']:
    p = f['properties']
    if p.get('LABEL_X') is None: continue
    name = SHORT.get(p['ADM0_A3']) or p.get('NAME_KO') or p.get('NAME')
    if p.get('TYPE') == 'Indeterminate': continue  # 분쟁 지역(시아첸 빙하 등)
    if p.get('TYPE') == 'Dependency' and (p.get('POP_EST') or 0) < 50000 and p['ADM0_A3'] != 'GRL': continue  # 작은 해외 영토 제외
    if '령 ' in name or name.endswith('령'): continue  # ○○령 해외 영토(영국령 인도양 지역 등)
    rows.append([name, round(p['LABEL_Y'] * 100), round(p['LABEL_X'] * 100), p.get('LABELRANK') or 9])
# 같은 이름이 둘이면(영국 해외 군사기지 등) 중요한 쪽 하나만
rows.sort(key=lambda r: r[3])
seen = set(); rows = [r for r in rows if not (r[0] in seen or seen.add(r[0]))]
rows += [[n, round(la * 100), round(lo * 100), r] for n, la, lo, r in EXTRA]
rows.sort(key=lambda r: r[3])
json.dump(rows, open(out, 'w'), ensure_ascii=False, separators=(',', ':'))
print(len(rows), 'countries')
