# 본대로홈 홈페이지 (Astro)

청주 오창 맞춤 커튼·블라인드 전문점 **본대로홈** 웹사이트.
정적 사이트 생성기 **Astro 5**로 빌드하며, 블로그 글은 빌드 시 **정적 HTML**로 생성되어
네이버·구글·AI 검색봇이 본문을 읽을 수 있습니다.

## 개발 / 빌드

```bash
npm install       # 최초 1회
npm run dev       # 개발 서버 (http://localhost:4321)
npm run build     # 정적 빌드 → dist/ (한글 파일명 NFC 정규화 포함)
npm run preview   # 빌드 결과 미리보기
npm run workers:dev    # Workers Static Assets 로컬 미리보기 (빌드 후 실행)
npm run workers:deploy # 수동 Workers 배포 (Cloudflare 로그인 필요)
```

## 폴더 구조

```
src/
├─ pages/          각 페이지 (한글 .html URL 유지: 서비스.html 등)
│  ├─ index.astro  서비스.astro  서비스과정.astro  FAQ.astro  문의.astro
│  ├─ 커튼관리.astro           원단별 커튼 관리 가이드(요약표·펼쳐 보기·블라인드 청소·라벨 사진 상담)
│  ├─ 블로그.astro              블로그 목록(최근 시공사례 크게 + 분류 필터, /블로그#cases = 시공사례만)
│  ├─ 블로그/[...slug].astro    블로그 글 상세(사진 갤러리·정보 카드·FAQ·이전/다음)
│  ├─ 블로그/category/[category].astro · 블로그/tag/[tag].astro   필터 페이지
│  ├─ rss.xml.ts  ·  404.astro
├─ content/blog/   ★ 블로그 글 — 글 1편 = 폴더 1개
│  └─ <영문-slug>/
│     ├─ index.md  글 본문(frontmatter 포함)
│     └─ images/   이 글의 사진 (01.jpg, 02.jpg … 번호 이름)
├─ content.config.ts   블로그 frontmatter 스키마(zod) — 필수 필드 검증
├─ layouts/        BaseLayout · PostLayout(글 상세) · BlogList(목록·카테고리·태그)
├─ components/     site/(SiteHeader · SiteFooter · BlogCard) · seo/JsonLd
├─ data/business.ts  ★ 상호·주소·전화·영업시간 (단일 출처) — 여기만 고치면 전 페이지 반영
├─ data/faq.ts     FAQ 질문·답변 (화면과 FAQPage 구조화 데이터가 함께 사용)
├─ lib/            related.ts · rehype-figure.mjs
├─ scripts/site.js 공통 동작(모바일 메뉴·맨 위로·아코디언·블로그 필터·글 갤러리)
└─ styles/site.css 디자인 시스템 v3 (2026-11 시안 기반)

public/
├─ images/         마케팅 페이지 이미지 · mark.png
├─ admin/          Sveltia CMS (config.yml — 배포 시 backend 입력)
├─ robots.txt · llms.txt
```

## 블로그 글 추가하는 법

### 방법 A — 마크다운 파일 직접 (개발자)
`src/content/blog/<영문-slug>/index.md` 생성 (글 1편 = 폴더 1개, 사진은 같은 폴더의 `images/`에 `01.jpg` 번호 이름으로). frontmatter 필수 필드:

| 필드 | 예시 | 설명 |
|---|---|---|
| slug | "ochang-vertical-blind-privacy" | URL 주소(영문 소문자-하이픈). 폴더 이름과 동일하게 |
| title | "청주 오창 …" | 글 제목 |
| description | "…" | 검색 노출용 요약(메타) |
| pubDate | 2026-07-06 | 발행일 |
| category | "시공사례" | 시공사례 / 가이드 |
| location | "청주 오창 양청리" | 지역 (시공사례만) |
| buildingType / product | "빌라 원룸" / "화이트 버티컬블라인드" | 시공사례만 |
| area / cost / installTime / leadTime | "10평" / "20만 원대" / "약 1시간" / "주문 후 제작 3일" | **선택.** 모르면 줄째 지운다(지어내지 않는다). 화면에서도 그 줄이 빠진다 |
| tags | ["오창블라인드", …] | 검색 키워드 |
| heroImage | "./images/xxx.webp" | 대표 이미지 |
| heroImageAlt | "지역+공간+제품+장면" | 대표 이미지 설명 |
| faq | q/a 3개 | 자동으로 화면 FAQ + FAQPage 구조화데이터 생성 |

필수 필드가 빠지면 `npm run build`가 **실패하며 어떤 글의 어떤 필드가 빠졌는지 한국어로** 알려줍니다.

- 본문 이미지: `![검색용 alt](./images/01.jpg "독자용 캡션")` → `figure`+`figcaption`으로 렌더, WebP 자동 변환·리사이즈.
- 이미지 파일명: **번호만** (`01.jpg`, `02.jpg` …, 본문 등장 순서). 글 폴더 안에 격리되므로 다른 글과 충돌하지 않는다. 한글·공백 금지.
- **HEIC(아이폰 기본 포맷)은 빌드 불가.** JPG/PNG/WebP만 사용 — 아이폰은 설정→카메라→포맷→"높은 호환성"으로 JPG 촬영, 또는 전송 시 JPG 변환.
- 골든 샘플: [`src/content/blog/ochang-vertical-blind-privacy/index.md`](src/content/blog/ochang-vertical-blind-privacy/index.md) 참고.

### 방법 B — 관리자 CMS (사장님)
`bondaerohome.com/admin` 에서 브라우저로 글 작성 → GitHub 자동 커밋 → 자동 재배포.
**이미 연동돼 있어 바로 쓸 수 있습니다.** 설정은 [`public/admin/config.yml`](public/admin/config.yml) 참고.

### 방법 C — 현장 메모와 사진으로 시공사례 쓰기 (Claude Code)
Claude Code에서 `/curtain-case`를 실행하고 현장 메모와 사진을 주면 검수용 초안을 만듭니다. 승인하기 전에는 저장소에 아무것도 넣지 않습니다.
절차는 [`.claude/skills/curtain-case/SKILL.md`](.claude/skills/curtain-case/SKILL.md)에 있습니다. 원본 사진·메모·초안은 저장소 바깥 `../시공사례_작업/<slug>/`에 보관됩니다.

- 홈 "최근 시공 사례"는 시공사례 글이 최신순으로 먼저 나오고, 4칸에 모자란 만큼 고정 카드로 채웁니다(`src/pages/index.astro`). 홈에 올리지 않을 글은 같은 파일의 `HOLD`에 적습니다.
- 시공사례의 공유용(OG) 이미지는 대표 사진이 1200×630 이상이면 그 크기로 자동으로 잘라 만듭니다.

## SEO / GEO

- 글 상세: **BlogPosting · FAQPage · BreadcrumbList** JSON-LD 자동 생성 + 화면 빵부스러기.
- 전역: **LocalBusiness** JSON-LD, `sitemap-index.xml`, `robots.txt`, RSS(`/rss.xml`), canonical, OG/Twitter, `llms.txt`.
- 기준 도메인은 [`astro.config.mjs`](astro.config.mjs)의 `site: 'https://bondaerohome.com'`.

## 배포

**현재 라이브 배포는 Cloudflare Workers Static Assets입니다.** (2026-09-21 전환 확인)

```
로컬 → git push origin main → GitHub bondaero-home/page → Workers Builds → Worker bondaerohome-site → bondaerohome.com
```

- Worker는 `wrangler.jsonc`의 `assets.directory: ./dist`에서 정적 파일을 제공한다. Workers Builds 빌드 명령은 `npm run build`, 배포 명령은 `npx wrangler deploy`다.
- CMS 연동 완료 — `backend.repo: bondaero-home/page`, GitHub OAuth 중개는 `sveltia-cms-auth` 워커.
- 이전 Pages 프로젝트 `bondearo`는 자동 배포와 사용자 지정 도메인을 해제한 상태로 남겨 두었다. `bondearo.pages.dev`는 롤백에 쓸 수 있다.
- **주의:** `seon-biz/bondearo`는 예전 배포 소스다. 거기 푸시해도 홈페이지는 갱신되지 않는다.

### 이전 시 점검한 항목

- `npm run build`는 macOS에서 분해형으로 생성되는 한글 파일명과 참조를 NFC로 맞춘다.
- Workers Static Assets의 기본 HTML 처리는 `/서비스.html`을 `/서비스`로 리다이렉트한다. `404.html`은 404 응답에 사용된다.
- 실제 도메인에서 `/`, `/서비스`, 블로그 글, `/admin/`, `/rss.xml`, `/sitemap-index.xml`, 없는 URL의 404, CSS 캐시를 확인했다. CMS의 실제 로그인과 글 저장은 별도로 확인해야 한다.
- 운영 도메인에 문제가 생기면 Worker의 사용자 지정 도메인을 해제하고 Pages 프로젝트에 `bondaerohome.com`을 다시 연결한다. 이때 DNS에 Pages CNAME이 다시 설정됐는지 확인한다.

`sveltia-cms-auth`는 별도 Worker다. 현재 `www.bondaerohome.com`의 DNS 레코드는 없으며, 기존 운영 주소는 루트 도메인이다.

## 남은 개선

- (선택) 마케팅 페이지 이미지도 `astro:assets`로 최적화 + 파일명 규칙 리네이밍 — 현재 `public/images/`(약 10MB)에서 원본 그대로 서빙 중.

## 참고

- 기존 무빌드 프로토타입 원본은 `_legacy/`에 보관(git 미포함).
- 상호/연락처/영업시간 변경은 `src/data/business.ts` 한 곳만 고치면 전 페이지·구조화데이터에 반영됩니다.
