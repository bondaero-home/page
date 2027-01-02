// public/images 사진의 대체텍스트(alt) — 한 곳에서 정의하고 여러 페이지가 가져다 쓴다. (2026-12-14)
// 키 = 파일명에서 크기 표시(-w640 등)와 확장자를 뺀 이름. 버전(-v3 등)은 키에 남긴다:
//   사진을 새 버전으로 바꾸면 여기에 새 키를 추가해야 alt가 나온다(새 사진을 보고 다시 쓰라는 뜻).
// 목록에 없는 사진은 altFor()가 ''를 돌려준다(기존처럼 빈 값).
// 작성 원칙: 사진에 실제로 보이는 것을 한국어로 15~60자, 사진·본문에 없는 사실(지역·평수 등)은 넣지 않는다.
// 블로그 글 사진의 alt는 여기가 아니라 각 글의 frontmatter(heroImageAlt)와 본문 마크다운에 있다.
export const IMAGE_ALT: Record<string, string> = {
  // 공정 6장 (홈, /서비스과정)
  'process-store-interior-v5': '회색·흰색 커튼과 레이스 커튼이 줄지어 걸린 매장 안, 샹들리에 아래 누빔 천을 덮은 탁자',
  'process-fabric-sample-v2': '얇은 흰색 쉬폰과 베이지색 두꺼운 원단 샘플을 두 손으로 들어 비교하는 모습',
  'process-measure-v3': '창틀 옆 벽에 줄자를 길게 대고 창의 가로 길이를 재는 모습',
  'process-order-fabric-v2': '커튼 그림과 가로·세로 치수를 적은 주문서를 펜으로 쓰는 손, 옆에 원단 샘플과 줄자',
  'process-sewing-factory': '재봉틀이 늘어선 공장에서 직원들이 흰 커튼 원단을 다루는 모습',
  'process-install-curtain-v4': '베란다 창 앞에서 전동 드릴을 천장 쪽으로 들어 설치 작업을 하는 모습',

  // 페이지 상단 대표 사진
  'hero-poster-v25': '회색·잎무늬·레이스 커튼이 나란히 걸린 앞 탁자에 놓인 라탄 바구니',
  'hero-curtain-v2': '아파트가 내다보이는 거실 창 네 칸에 흰색 쉬폰커튼을 친 모습, 오른쪽에 소파',
  'process-hero-install-v2': '그레이 커튼을 단 통창 옆, 나무 벽 모서리에서 사다리에 올라 설치하는 작업자의 뒷모습',
  'contact-store-interior-v3': '본대로홈 매장에 전시된 커튼과 원단 샘플',
  'case-living-sheer-ochang-v5': '베이지색 가죽 소파가 놓인 거실 통창에 흰색 쉬폰커튼을 친 모습',

  // 제품 사진 (홈 썸네일, /커튼관리 상단)
  'service-blackout-v2': '어두운 침실 창을 회색 암막커튼으로 모두 가린 모습, 침대 옆 스탠드 불빛',
  'service-sheer-v3': '햇살이 바닥까지 드는 거실 통창에 흰색 쉬폰커튼을 친 모습',
  'service-double-v3': '흰색 쉬폰 속커튼을 치고 베이지색 겉커튼을 양옆에 모은 거실 창',
  'service-combi-blind-v3': '창에 베이지색 콤비블라인드를 내려 줄무늬 사이로 바깥 나무가 비치는 모습',
  'service-wood-blind-v2': '식탁 뒤 큰 창들에 연한 나무색 우드블라인드를 내린 모습',
  'service-roll-screen-v6': '두 창에 밝은 회색 롤스크린을 서로 다른 높이로 내린 모습',
};

// '/images/process-measure-v3-w1200.webp' → 'process-measure-v3' → alt
// (휴대폰판 표지 hero-poster-v25-mobile도 같은 장면이라 '-mobile'을 떼고 찾는다)
export const altFor = (src: string): string => {
  const key = src
    .replace(/^.*\//, '')
    .replace(/\.[a-z0-9]+$/i, '')
    .replace(/-w\d+$/, '')
    .replace(/-mobile$/, '');
  return IMAGE_ALT[key] ?? '';
};
