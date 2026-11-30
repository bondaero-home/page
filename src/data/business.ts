// 본대로홈 사업자 정보 — 단일 출처(Single Source of Truth).
// LocalBusiness JSON-LD, 헤더/푸터, CTA, 연락처가 모두 여기서 값을 읽는다.

// 개업일(구글·네이버 등록 정보와 동일). 경력 연수는 빌드한 해 기준으로 계산한다 — 2026년 빌드 → 17.
const FOUNDED_DATE = '2009-07-06';
const CAREER_YEARS = new Date().getFullYear() - Number(FOUNDED_DATE.slice(0, 4));

export const business = {
  name: '본대로홈',
  legalName: '본대로홈',
  owner: '정현숙',
  bizRegistration: '317-02-89232',
  tagline: '청주 오창 맞춤 커튼·블라인드 전문점',
  description: `커튼 전문 ${CAREER_YEARS}년, 방문 실측부터 맞춤 제작·설치까지. 청주 오창·오송 지역 맞춤 커튼·블라인드 전문점.`,
  foundedDate: FOUNDED_DATE,
  careerYears: CAREER_YEARS,

  phone: '050-6686-4878', // 상담 전화 (대표 번호) — 화면 라벨은 "상담 전화"
  phoneIntl: '+82-50-6686-4878', // 구조화 데이터(JSON-LD) telephone용
  storePhone: '043-218-2554', // 매장 전화 (보조 번호)

  address: {
    full: '충북 청주시 청원구 오창읍 오창대로 315번지 올리브상가 138호',
    street: '오창대로 315번지 올리브상가 138호',
    locality: '청주시 청원구 오창읍',
    region: '충청북도',
    postalCode: '28120',
    country: 'KR',
  },

  hours: {
    display: '화~금 10:30 – 19:00 · 토요일 10:30 – 17:00 (13:00 – 14:00 휴게)',
    weekdayDisplay: '화~금 10:30 – 19:00',
    saturdayDisplay: '토요일 10:30 – 17:00 (13:00 – 14:00 휴게)',
    holiday: '월·일요일 정기휴무, 공휴일 휴무',
    open: '10:30',
    close: '19:00',
    saturdayClose: '17:00',
    saturdayBreakStart: '13:00',
    saturdayBreakEnd: '14:00',
    days: ['Tuesday', 'Wednesday', 'Thursday', 'Friday'], // 월·일 정기휴무
  },

  areaServed: ['청주시', '오창', '오송', '청원구'],
  mapUrl: 'https://map.naver.com/p/entry/place/1928365165',
  // 카카오톡 채널. url = 채널홈(컴퓨터용), chatUrl = 바로 채팅(휴대폰에서만 작동).
  // 링크는 url로 만들고, 휴대폰이면 scripts/site.js가 data-kakao-chat 값(chatUrl)으로 바꾼다. url이 비면 버튼이 '준비 중'으로 보인다.
  kakao: { id: '@bondaero', url: 'https://pf.kakao.com/_xnawuX', chatUrl: 'https://pf.kakao.com/_xnawuX/chat' },
  naverPlaceId: '1928365165',

  // 홈페이지 대표 이미지(OG 기본)
  ogImage: '/images/hero-curtain-v2.webp',

  // 검색엔진 소유 확인 코드. 각 도구에서 "HTML 태그" 방식을 고르면 주는
  // content="..." 안쪽 값만 넣는다(태그 전체가 아니라 값만).
  // 빈 문자열이면 <meta>를 아예 출력하지 않는다.
  siteVerification: {
    naver: '4bed16d5e27abc8e67cd907fd5ae629c32d5951b', // 네이버 서치어드바이저 → 사이트 소유확인 → HTML 태그
    google: '', // 구글 서치콘솔 → 소유권 확인 → HTML 태그
  },
} as const;

// 페이지 상단 내비게이션.
// 확장자 없는 절대경로가 이 사이트의 정식 주소다. Workers Static Assets는
// /서비스.html 요청을 /서비스로 리다이렉트하므로, .html을 달면 왕복이 한 번 더 생긴다.
export const navLinks = [
  { href: '/서비스', label: '서비스' },
  { href: '/서비스과정', label: '서비스 과정' },
  { href: '/FAQ', label: 'FAQ' },
  { href: '/블로그', label: '블로그' },
  { href: '/문의', label: '문의' },
] as const;
