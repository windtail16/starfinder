"""d3-celestial(BSD-3) 별자리 선·이름 → AR 하늘 보기용 작은 파일
   출력 public/data/constellations.json: { lines: [[[적경°, 적위°], ...], ...], names: [[한국어 이름, 적경°, 적위°, 등급], ...] }
   사용: python3 tools/build_constellations.py <d3-celestial/data 폴더> <출력 파일>"""
import json, sys
src, out = sys.argv[1], sys.argv[2]
r = lambda v: round(v, 2)
ra = lambda x: r(x % 360)  # d3-celestial은 -180~180
lines = []
for f in json.load(open(f'{src}/constellations.lines.json'))['features']:
    for seg in f['geometry']['coordinates']:
        lines.append([[ra(x), r(y)] for x, y in seg])
names = []
for f in json.load(open(f'{src}/constellations.json'))['features']:
    p = f['properties']; x, y = f['geometry']['coordinates']
    names.append([p.get('ko') or p['name'], ra(x), r(y), int(p.get('rank') or 3)])
json.dump({'lines': lines, 'names': names}, open(out, 'w'), ensure_ascii=False, separators=(',', ':'))
print(len(lines), 'lines', len(names), 'names')
