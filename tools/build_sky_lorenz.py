"""Lorenz 2025 광해 지도(VIIRS 기반, Cinzano 모델 재계산) → 앱의 하늘 밝기 격자 PNG
   팔레트 색 = 광해 구역. 구역 1 오를 때 인공광 3배, 소구역(a/b)은 √3배, 3b/4a 경계가 LPI 1.
   LPI = 인공 밝기 / 자연 밝기(22.0 mag/arcsec²). 하늘 밝기 = 22 - 2.5 log10(1 + LPI)
   격자로 줄일 때는 LPI(선형 밝기)로 평균해서 경계가 부드럽게 이어짐."""
import sys, numpy as np
from PIL import Image
Image.MAX_IMAGE_PIXELS = None
src, out = sys.argv[1], sys.argv[2]
TOP = 75.0; PPD = 120  # 북위 75° ~ 남위 65°, 1/120°
# 팔레트 번호 → 구역 순서(0, 1a, 1b, 2a, ... 7b, 8)
PAL2ZONE = {3: 0, 2: 1, 0: 2, 1: 3, 4: 4, 5: 5, 6: 6, 7: 7, 8: 8, 9: 9, 10: 10, 11: 11, 12: 12, 13: 13, 14: 14, 15: 15}
def zone_lpi(z):
    if z == 0: return 0.01
    lower = 3 ** ((z - 7) / 2)          # z=7(4a) 하한 = 1
    return lower * 3 ** 0.25           # 소구역 안의 기하 평균
LUT = np.zeros(256, np.float32)
for p, z in PAL2ZONE.items(): LUT[p] = zone_lpi(z)
im = Image.open(src)
pal = im.getpalette()[:48]
assert tuple(pal[9:12]) == (0, 0, 0) and tuple(pal[45:48]) == (255, 255, 255), pal
A = np.asarray(im)  # uint8 인덱스
H, W = A.shape
enc = lambda s: np.clip(np.round((s - 16) * 42.5), 0, 255).astype(np.uint8)
sqm = lambda lpi: 22.0 - 2.5 * np.log10(1 + lpi)

def region(lon0, lon1, lat0, lat1, ow, oh):
    """lat1(북)~lat0(남), lon0~lon1 영역을 ow×oh로. 지도 밖(극지방)은 LPI 0"""
    out_lpi = np.zeros((oh, ow), np.float32)
    # 출력 한 줄씩: 해당 위도 띠를 LPI로 바꿔 가로·세로 평균
    for j in range(oh):
        la_top = lat1 - (lat1 - lat0) * j / oh; la_bot = lat1 - (lat1 - lat0) * (j + 1) / oh
        y0 = int(round((TOP - la_top) * PPD)); y1 = int(round((TOP - la_bot) * PPD))
        y0c, y1c = max(y0, 0), min(y1, H)
        if y1c <= y0c: continue
        x0 = int(round((lon0 + 180) * PPD)); x1 = int(round((lon1 + 180) * PPD))
        band = LUT[A[y0c:y1c, x0:x1]]
        cols = band.mean(0) * (y1c - y0c) / max(y1 - y0, 1)
        n = cols.shape[0]
        edges = np.linspace(0, n, ow + 1).astype(int)
        out_lpi[j] = np.add.reduceat(cols, edges[:-1]) / np.diff(edges)
    return out_lpi

ea = region(110, 150, 20, 50, 1501, 1126)
Image.fromarray(enc(sqm(ea))).save(f'{out}/sky-eastasia.png', optimize=True)
w = region(-180, 180, -90, 90, 1800, 900)
Image.fromarray(enc(sqm(w))).save(f'{out}/sky-world.png', optimize=True)
def at(g, lon0, lat1, dlon, dlat, lat, lon):
    return sqm(g[int((lat1 - lat) / dlat), int((lon - lon0) / dlon)])
for nm, la, lo in [('서울 시청', 37.566, 126.978), ('파주', 37.76, 126.78), ('화천 광덕산', 38.12, 127.44), ('영양 반딧불이', 36.65, 129.14), ('제주 중산간', 33.36, 126.53)]:
    print(nm, round(float(at(ea, 110, 50, 40 / 1501, 30 / 1126, la, lo)), 2))
