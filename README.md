# Starfinder · 오늘 밤 별보기

관측지와 날짜, 내 망원경을 정하면 **그 밤에 볼 수 있는 천체를 난이도·최적 시각·방향·추천 아이피스와 함께** 정리해 주는 별관측 도우미입니다.

## 주요 기능
- **지구본에서 관측지 고르기**: 위성 사진 / 밤 불빛 / 광해 지도 3가지 보기, 실제 별과 은하수 배경, 국내 시·도·시군구 경계와 지명
- **지역 검색**: 전국 읍·면·동, 시·군·구, 해외 도시 오프라인 검색 + 구글·네이버·카카오 지도 링크/좌표 붙여넣기, 내 위치
- **광해 추정**: NASA Black Marble 밤 불빛에 거리 감쇠를 적용한 하늘 밝기(mag/arcsec²)와 보틀 등급
- **천체 평가**: 메시에 110개 + 밝은 NGC/IC, 행성·달, 이중성. 하늘 밝기·달빛·대기 소광·구경 한계등급으로 난이도 계산
- **날씨 반영**: ECMWF·ICON·GFS·JMA 시간별 운량 평균 (기상청 단기예보 연동은 서비스키 발급 후 추가 예정), 모델 간 차이로 신뢰도 표시, 구름이 적은 시간으로 최적 시각 조정, 이슬·바람·추위 경고

## 기술 스택
React 19 · TypeScript · Vite · Zustand · three.js · astronomy-engine · topojson · Vercel Functions(날씨 프록시·캐시)

## 개발
```bash
npm install
npm run dev        # 날씨 API는 vercel dev 또는 배포 환경에서 동작
npm run build
```

## 데이터 출처
- 천체: OpenNGC (CC BY-SA 4.0), 별 목록: d3-celestial
- 지구본: Solar System Scope (CC BY 4.0), NASA Black Marble 2016
- 행정 경계: vuski/admdongkor, 해외 지명: Natural Earth
- 날씨: Open-Meteo.com (CC BY 4.0, 비상업용 무료)
