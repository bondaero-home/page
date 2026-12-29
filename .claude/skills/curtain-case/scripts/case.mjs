#!/usr/bin/env node
// 시공사례 작업 도구 — /curtain-case 스킬이 쓴다. 사용법은 인자 없이 실행하면 나온다.
//
// 원칙
//  · 원본 사진, 현장 메모, 초안은 저장소 바깥(../시공사례_작업/<slug>/)에만 둔다. (GitHub 저장소가 공개다)
//  · 저장소에 파일을 쓰는 명령은 publish 하나뿐이고, 사용자가 승인한 초안의 검수 번호가 있어야 한다.
//  · 이 도구는 커밋·푸시·배포를 하지 않는다.
import { createHash } from 'node:crypto';
import { execFileSync, spawn } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { basename, dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import yaml from 'js-yaml';

const REPO = resolve(dirname(realpathSync(fileURLToPath(import.meta.url))), '../../../..');
const WORK = process.env.CURTAIN_CASE_WORK || join(dirname(REPO), '시공사례_작업');
const PREVIEW = join(WORK, '_미리보기');
const PORT = 4324;
const SITE = 'https://bondaerohome.com';
const IMG = /\.(jpe?g|png|webp|heic|heif|tiff?)$/i;
const MAX_EDGE = 1600; // 본문 사진의 긴 변

const nfc = (s) => s.normalize('NFC');
const read = (p) => readFileSync(p, 'utf8');
const die = (m) => { console.error(`\n✗ ${m}`); process.exit(1); };
const today = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10); // 한국 날짜

function paths(slug) {
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug ?? '')) die('slug는 영문 소문자·숫자·하이픈만 됩니다. 예: osong-living-sheer-curtain');
  const dir = join(WORK, slug);
  return {
    slug, dir,
    originals: join(dir, '원본사진'), views: join(dir, '보기용'), memo: join(dir, '현장메모.md'), plan: join(dir, '사진.json'),
    draft: join(dir, '초안'), md: join(dir, '초안/index.md'), images: join(dir, '초안/images'),
    shots: join(dir, '화면'), state: join(dir, '상태.json'),
    target: join(REPO, 'src/content/blog', slug),
  };
}
const need = (p, m) => { if (!existsSync(p)) die(m); };
const files = (d) => (existsSync(d) ? readdirSync(d).filter((f) => !f.startsWith('.')).sort((a, b) => a.localeCompare(b, 'ko', { numeric: true })) : []);

function parse(md) {
  const m = md.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!m) die('초안 맨 위의 --- 머리말을 읽지 못했습니다.');
  return { data: yaml.load(m[1], { schema: yaml.JSON_SCHEMA }), body: m[2] };
}
// 초안(글+사진)의 내용이 한 글자라도 바뀌면 번호가 바뀐다. 승인은 이 번호에 대해서만 유효하다.
function reviewId(p) {
  const h = createHash('sha256').update(read(p.md));
  for (const f of files(p.images)) h.update(f).update(readFileSync(join(p.images, f)));
  return h.digest('hex').slice(0, 8);
}
const loadState = (p) => (existsSync(p.state) ? JSON.parse(read(p.state)) : {});
const saveState = (p, patch) => {
  const id = reviewId(p);
  const old = loadState(p);
  writeFileSync(p.state, JSON.stringify({ ...(old.id === id ? old : {}), id, ...patch }, null, 2));
};

// ── init: 작업 폴더를 만들고 원본 사진을 복사한다 ─────────────────────────────
function init(slug, photos) {
  const p = paths(slug);
  if (existsSync(p.target)) die(`이미 같은 주소의 글이 있습니다: /블로그/${slug} — 다른 slug를 쓰세요.`);
  for (const d of [p.originals, p.views, p.images]) mkdirSync(d, { recursive: true });
  if (!existsSync(p.memo)) writeFileSync(p.memo, `# 현장 메모 (비공개 — 사용자가 준 말을 그대로 옮긴다. 추측·요약을 넣지 않는다)\n\n## 받은 메모\n\n## 질문과 답변\n`);
  const src = photos.flatMap((f) => (statSync(f).isDirectory() ? files(f).map((x) => join(f, x)) : [f])).filter((f) => IMG.test(f));
  for (const f of src) {
    const to = join(p.originals, nfc(basename(f)));
    if (existsSync(to) && !readFileSync(to).equals(readFileSync(f))) die(`이름이 같은 다른 사진이 있습니다: ${basename(f)}`);
    cpSync(f, to);
  }
  console.log(`작업 폴더: ${p.dir}\n원본 사진 ${files(p.originals).length}장`);
}

// HEIC(아이폰)은 sharp가 못 읽어서 맥 내장 sips로 먼저 바꾼다
async function open(file) {
  if (!/\.hei[cf]$/i.test(file)) return sharp(file);
  const tmp = join(tmpdir(), `case-${process.pid}-${basename(file)}.jpg`);
  execFileSync('/usr/bin/sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '100', file, '--out', tmp], { stdio: 'ignore' });
  const buf = readFileSync(tmp);
  rmSync(tmp);
  return sharp(buf);
}

// ── photos: 눈으로 볼 작은 사본을 만들고 상태를 표로 알려 준다 ──────────────────
async function photos(slug) {
  const p = paths(slug);
  need(p.originals, '먼저 init을 실행하세요.');
  rmSync(p.views, { recursive: true, force: true });
  mkdirSync(p.views, { recursive: true });
  for (const f of files(p.originals).filter((x) => IMG.test(x))) {
    const img = await open(join(p.originals, f));
    const meta = await img.metadata();
    const out = join(p.views, `${nfc(f)}.jpg`);
    const info = await img.rotate().resize(1200, 1200, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 80 }).toFile(out);
    const turned = (meta.orientation ?? 1) >= 5;
    const [w, h] = turned ? [meta.height, meta.width] : [meta.width, meta.height];
    const notes = [
      w > h ? '가로' : '세로',
      w >= 1200 && h >= 630 && w > h ? '대표 사진 가능' : '대표 사진으로는 부적합(가로 1200×630 이상 필요)',
      Math.max(w, h) < 1000 ? '⚠ 작음' : '',
      meta.exif ? '촬영정보 있음(변환 때 제거)' : '',
    ].filter(Boolean);
    console.log(`${f} — ${w}×${h}, ${notes.join(', ')}\n   보기용: ${out} (${info.width}×${info.height})`);
  }
}

// ── optimize: 사진.json 순서대로 01.webp, 02.webp … 를 만든다 ──────────────────
async function optimize(slug) {
  const p = paths(slug);
  need(p.plan, `사진.json이 없습니다. 쓸 사진을 본문 순서대로 적으세요: ${p.plan}\n예: ["IMG_0012.jpg", "IMG_0020.jpg"]`);
  const plan = JSON.parse(read(p.plan)).map(nfc);
  const have = new Map(files(p.originals).map((f) => [nfc(f), f]));
  rmSync(p.images, { recursive: true, force: true });
  mkdirSync(p.images, { recursive: true });
  for (const [i, name] of plan.entries()) {
    if (!have.has(name)) die(`원본사진 폴더에 없는 파일입니다: ${name}`);
    const out = `${String(i + 1).padStart(2, '0')}.webp`;
    // sharp는 기본으로 촬영정보(위치·기기)를 모두 버린다. 방향만 먼저 적용한다.
    const img = (await open(join(p.originals, have.get(name)))).rotate();
    const info = await img.resize(MAX_EDGE, MAX_EDGE, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 78 }).toFile(join(p.images, out));
    console.log(`${out} ← ${name} (${info.width}×${info.height}, ${Math.round(info.size / 1024)}KB)`);
  }
}

// ── links: 본문에서 걸 수 있는 내부 링크 목록 ─────────────────────────────────
function links() {
  console.log('제품·안내 페이지');
  for (const page of ['서비스', '서비스과정', '커튼관리', 'FAQ', '문의']) {
    const src = read(join(REPO, `src/pages/${page}.astro`));
    const ids = [...src.matchAll(/ id="([^"{]+)"/g)].map((m) => m[1]).filter((x) => x !== 'main');
    console.log(`  /${page}${ids.length ? `   앵커: ${ids.map((x) => `#${x}`).join(' ')}` : ''}`);
  }
  console.log('블로그 글');
  for (const d of files(join(REPO, 'src/content/blog'))) {
    const f = join(REPO, 'src/content/blog', d, 'index.md');
    if (!existsSync(f)) continue;
    const { data } = parse(read(f));
    if (!data.draft) console.log(`  /블로그/${data.slug ?? d}   [${data.category}] ${data.title}   태그: ${data.tags?.join(', ')}`);
  }
}

// ── check: 근거 없는 사실, 개인정보, 형식 검사 ────────────────────────────────
const squash = (s) => nfc(s).replace(/[\s"'“”‘’.,!?~…·]/g, '');
const num = (s) => nfc(s).replace(/(\d),(?=\d{3})/g, '$1').replace(/\s+/g, '');
const NUMBER = /\d[\d,.]*\s*(?:만\s*원|천\s*원|원|평|㎡|cm|mm|m(?![a-z])|센티|미터|시간|분(?!위|홍|리|명)|주일|주(?!방|름|택|문)|일(?!반)|개월|개|층|년|%|퍼센트|배(?!송)|짝|폭|겹|장|명|살|세(?!탁)|회|번)/g;
const HANGUL_NUMBER = /(?:한|두|세|네|다섯|여섯|일곱|여덟|아홉|열)\s?(?:시간|군데|짝|명|살|달|주)|반나절|하루 만|이틀|사흘|나흘|닷새|열흘|보름|일주일/g;
const REACTION = /만족|좋아하[셨시]|마음에 드|마음에 들|감사하|고마워|기뻐|흡족|칭찬|추천해 주[셨시]/g;
const CLAIM = /100\s?%|완벽|최고|최저|최초|유일|국내산|친환경|항균|방염|난연|방음|단열|보온|냉난방|자외선|UV|열차단|특수|프리미엄|명품|전혀 (?:안|없)/g;

async function check(slug, { quiet = false } = {}) {
  const p = paths(slug);
  need(p.md, `초안이 없습니다: ${p.md}`);
  const errors = [];
  const warns = [];
  const { data, body } = parse(read(p.md));
  const memo = read(p.memo);
  const memoNum = num(memo);
  const memoSq = squash(memo);
  const site = num(['src/data/business.ts', 'src/data/faq.ts', 'src/pages/서비스.astro'].map((f) => read(join(REPO, f))).join('\n'));

  // 형식
  for (const k of ['slug', 'title', 'description', 'category', 'location', 'buildingType', 'product', 'heroImage', 'heroImageAlt']) if (!data[k]) errors.push(`머리말에 ${k}가 없습니다.`);
  if (data.category !== '시공사례') errors.push('category는 "시공사례"여야 합니다.');
  if (data.slug !== slug) errors.push(`slug가 폴더 이름과 다릅니다: ${data.slug}`);
  if (data.draft !== true) errors.push('초안은 draft: true로 둡니다. (publish가 공개로 바꿉니다)');
  if (existsSync(p.target)) errors.push(`이미 같은 주소의 글이 있습니다: ${slug}`);
  if (data.title?.length > 55) warns.push(`제목이 깁니다(${data.title.length}자). 검색 결과에서 잘릴 수 있습니다.`);
  const dl = data.description?.length ?? 0;
  if (dl < 60 || dl > 130) warns.push(`메타 설명이 ${dl}자입니다. 60~130자를 권합니다.`);
  if (/^# /m.test(body)) errors.push('본문에 # 제목(h1)이 있습니다. ##부터 쓰세요.');
  if (!/^\|.+\|\n\|[-:| ]+\|/m.test(body)) errors.push('본문에 시공 정보 요약표가 없습니다.');
  if (/확인 ?필요|TODO|미정|\?\?|○○|XX/i.test(body + JSON.stringify(data))) errors.push('아직 채우지 않은 자리(확인 필요, TODO, ○○ 등)가 남아 있습니다.');
  if (!/\]\(\/서비스/.test(body)) errors.push('제품 페이지(/서비스…) 링크가 없습니다.');
  if (!/\]\(\/블로그\//.test(body)) errors.push('기존 가이드 글(/블로그/…) 링크가 없습니다.');

  // 사진
  const imgs = [...body.matchAll(/!\[([^\]]*)\]\(\.\/images\/([^\s)]+)(?:\s+"([^"]*)")?\)/g)].map((m) => ({ alt: m[1], file: m[2], cap: m[3] ?? '' }));
  if ((body.match(/!\[/g) ?? []).length !== imgs.length) errors.push('사진 문법이 틀린 곳이 있습니다. ![설명](./images/01.webp "캡션") 형식으로 쓰세요.');
  const hero = String(data.heroImage ?? '').replace('./images/', '');
  const used = new Set([hero, ...imgs.map((i) => i.file)]);
  for (const f of used) if (!existsSync(join(p.images, f))) errors.push(`초안에 없는 사진을 씁니다: ${f}`);
  if (hero && existsSync(join(p.images, hero))) {
    const { width, height } = await sharp(join(p.images, hero)).metadata();
    if (width < 1200 || height < 630 || height > width) errors.push(`대표 사진은 1200×630 이상의 가로 사진이어야 합니다(지금 ${width}×${height}). 공유용 이미지가 여기서 만들어집니다.`);
  }
  for (const f of files(p.images)) if (!used.has(f)) errors.push(`쓰지 않는 사진이 있습니다: ${f}`);
  const alts = [data.heroImageAlt ?? '', ...imgs.filter((i) => i.file !== hero).map((i) => i.alt)];
  for (const a of alts) if (a.length < 15 || a.length > 80) errors.push(`대체 텍스트는 15~80자로 씁니다(${a.length}자): "${a}"`);
  if (new Set(alts).size !== alts.length) errors.push('똑같은 대체 텍스트가 있습니다.');

  // 근거: 메모에 없는 숫자·발언·반응은 오류
  const faq = data.faq ?? [];
  const text = [data.title, data.description, data.location, data.buildingType, data.area, data.product, data.cost, data.installTime, data.leadTime,
    ...(data.tags ?? []), ...alts, ...imgs.map((i) => i.cap), ...faq.flatMap((f) => [f.q, f.a]),
    body.replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\[([^\]]*)\]\((?:\/|tel:)[^)]*\)/g, (_, t) => (/^\/|^tel:/.test(t) ? '' : t))].filter(Boolean).join('\n');
  // 기존 글 제목을 링크 글자로 쓴 것(예: "30평 아파트 거실 커튼 비용은…")은 이 현장의 사실이 아니므로 뺀다
  const titles = files(join(REPO, 'src/content/blog')).map((d) => join(REPO, 'src/content/blog', d, 'index.md')).filter(existsSync).map((f) => parse(read(f)).data.title);
  const own = titles.reduce((t, x) => t.replaceAll(x, ''), text);
  const has = (hay, n) => new RegExp(`(?<![\\d.])${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`).test(hay);
  for (const n of new Set([...own.matchAll(NUMBER)].map((m) => num(m[0])))) {
    if (has(memoNum, n)) continue;
    (has(site, n) ? warns : errors).push(has(site, n) ? `"${n}"은 메모가 아니라 사이트 공통 안내에 있는 값입니다. 이 현장의 사실처럼 쓰지 않았는지 보세요.` : `메모에 없는 숫자입니다: "${n}"`);
  }
  for (const n of new Set([...own.matchAll(HANGUL_NUMBER)].map((m) => m[0]))) if (!memoSq.includes(squash(n))) (site.includes(num(n)) ? warns : errors).push(`메모에 없는 수량 표현입니다: "${n}"`);
  for (const q of new Set([...own.matchAll(/[“"]([^”"\n]{4,})[”"]/g)].map((m) => m[1]))) if (!memoSq.includes(squash(q))) errors.push(`메모에 없는 말을 따옴표로 인용했습니다: "${q}"`);
  for (const w of new Set([...own.matchAll(REACTION)].map((m) => m[0]))) if (!memoSq.includes(squash(w))) errors.push(`메모에 없는 고객 반응·만족 표현입니다: "${w}"`);
  for (const w of new Set([...own.matchAll(CLAIM)].map((m) => m[0]))) if (!memoSq.includes(squash(w))) warns.push(`성능·최상급 표현입니다. 메모나 /서비스 설명에 근거가 있는지 보세요: "${w}"`);
  for (const [k, label] of [['area', '면적'], ['cost', '시공 비용'], ['installTime', '설치 시간'], ['leadTime', '제작 기간']]) {
    if (data[k] === undefined) continue;
    if (String(data[k]).trim() === '') errors.push(`모르는 항목은 빈 값으로 두지 말고 줄째 지웁니다: ${label}(${k})`);
    else if (!memoSq.includes(squash(String(data[k])))) warns.push(`${label} "${data[k]}"의 표현이 메모와 다릅니다. 메모의 뜻과 같은지 보세요.`);
  }

  // 개인정보
  for (const m of own.matchAll(/\d{1,4}\s*동\s*\d{1,4}\s*호|\d{3,4}\s*동(?!안)|\d{2,4}\s*호(?!선)/g)) if (!/138\s*호/.test(m[0])) errors.push(`동·호수로 보이는 정보가 있습니다: "${m[0]}"`);
  for (const m of own.matchAll(/0\d{1,2}[-.\s]?\d{3,4}[-.\s]?\d{4}/g)) if (!['05066864878', '0432182554'].includes(m[0].replace(/\D/g, ''))) errors.push(`매장 번호가 아닌 전화번호가 있습니다: "${m[0]}"`);
  for (const m of own.matchAll(/([가-힣]{2,4}) ?(?:고객님|씨(?=[^가-힣]|는|가|께|의))/g)) if (!/^(이번|이 집|우리|많은|모든|그래서|저희|해당|현장)$/.test(m[1])) warns.push(`사람 이름이 아닌지 보세요: "${m[0]}"`);

  const id = reviewId(p);
  saveState(p, { check: errors.length === 0 });
  if (!quiet || errors.length) {
    console.log(`검수 번호 ${id} — 오류 ${errors.length}건, 확인할 것 ${warns.length}건`);
    errors.forEach((e) => console.log(`  ✗ ${e}`));
    warns.forEach((w) => console.log(`  △ ${w}`));
  }
  return { ok: errors.length === 0, id, data };
}

// 초안을 공개용으로 바꾼 글 (draft 해제, 발행일)
const finalMd = (p, date) => {
  const md = read(p.md).replace(/^draft:.*$/m, 'draft: false');
  return /^pubDate:/m.test(md) ? md.replace(/^pubDate:.*$/m, `pubDate: ${date}`) : md.replace(/^category:/m, `pubDate: ${date}\ncategory:`);
};

// ── 빌드 결과 검사: 실제로 만들어진 HTML·사이트맵·RSS를 읽는다 ─────────────────
async function verify(dist, slug, data) {
  const res = [];
  const t = (ok, m) => res.push([!!ok, m]);
  const page = join(dist, `블로그/${slug}.html`);
  if (!existsSync(page)) return [[false, '글 페이지가 만들어지지 않았습니다.']];
  const html = read(page);
  const esc = (s) => s.replace(/&(?:amp|#38);/g, '&').replace(/&(?:quot|#34);/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');
  const meta = (k) => esc(html.match(new RegExp(`<meta (?:name|property)="${k}" content="([^"]*)"`))?.[1] ?? '');
  const url = `${SITE}/블로그/${slug}`;
  const same = (a, b) => { try { return nfc(decodeURIComponent(a)) === nfc(b); } catch { return false; } };
  t(esc(html.match(/<title>([^<]*)/)?.[1] ?? '') === `${data.title} | 본대로홈`, `메타 제목: ${data.title} | 본대로홈`);
  t(meta('description') === data.description, `메타 설명 (${data.description.length}자)`);
  t(same(html.match(/<link rel="canonical" href="([^"]*)"/)?.[1] ?? '', url), `대표 URL: ${url}`);
  t(same(meta('og:url'), url), 'og:url이 대표 URL과 같음');
  const og = meta('og:image');
  const ogFile = join(dist, decodeURIComponent(new URL(og || SITE).pathname));
  const om = og && existsSync(ogFile) ? await sharp(ogFile).metadata() : {};
  t(om.width === 1200 && om.height === 630, `OG 이미지 ${om.width ?? '?'}×${om.height ?? '?'} ${om.format ?? ''} ${basename(ogFile)}`);
  t((html.match(/<h1[\s>]/g) ?? []).length === 1, 'h1 제목 1개');
  const ld = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
  const bp = ld.find((x) => x['@type'] === 'BlogPosting');
  t(bp && bp.headline === data.title && bp.datePublished && bp.image?.length && same(bp.mainEntityOfPage['@id'], url) && bp.articleSection === '시공사례', 'BlogPosting 구조화 데이터');
  if (data.faq?.length) t(ld.find((x) => x['@type'] === 'FAQPage')?.mainEntity.length === data.faq.length, `FAQPage 구조화 데이터 ${data.faq.length}문항`);
  const enc = encodeURI(url);
  t(read(join(dist, 'sitemap-0.xml')).includes(`<loc>${enc}</loc>`), '사이트맵에 등록');
  t(nfc(decodeURIComponent(read(join(dist, 'rss.xml')).replace(/%(?![0-9A-F]{2})/gi, '%25'))).includes(`${url}/</link>`), 'RSS에 등록');
  const home = nfc(read(join(dist, 'index.html')));
  t(home.match(/<div class="track">[\s\S]*?<\/section>/)?.[0].includes(`href="/블로그/${slug}"`), '홈 "최근 시공 사례"에 표시');
  t(nfc(read(join(dist, '블로그.html'))).match(/<a class="feat"[^>]*>/)?.[0].includes(slug), '블로그 목록 맨 위에 표시');
  // 이 글의 내부 링크가 모두 실제 페이지·앵커로 가는지
  const bad = [];
  for (const h of new Set([...html.matchAll(/<a [^>]*href="(\/[^"]*|#[^"]*)"/g)].map((m) => nfc(decodeURIComponent(m[1]))))) {
    const [path, hash] = h.split('#');
    const f = path === '' ? page : path === '/' ? join(dist, 'index.html') : [join(dist, `${path}.html`), join(dist, path)].find((x) => existsSync(x) && statSync(x).isFile());
    if (!f || (hash && !nfc(read(f)).includes(`id="${hash}"`))) bad.push(h);
  }
  t(bad.length === 0, bad.length ? `깨진 내부 링크: ${bad.join(', ')}` : '내부 링크 모두 정상');
  const leak = [];
  for (const f of files(join(dist, '_astro')).filter((x) => /\.(webp|jpe?g|png)$/.test(x))) if ((await sharp(join(dist, '_astro', f)).metadata()).exif) leak.push(f);
  t(leak.length === 0, leak.length ? `촬영정보가 남은 사진: ${leak.join(', ')}` : '사진에 촬영정보(위치·기기) 없음');
  return res;
}
const report = (res) => { res.forEach(([ok, m]) => console.log(`  ${ok ? '✓' : '✗'} ${m}`)); return res.every(([ok]) => ok); };
const npmBuild = (cwd, args) => {
  try { execFileSync(process.execPath, args, { cwd, stdio: 'pipe', maxBuffer: 1 << 28 }); } catch (e) { die(`빌드 실패\n${String(e.stdout).slice(-1500)}\n${String(e.stderr).slice(-2500)}`); }
};

// ── preview: 저장소를 건드리지 않고, 복사본에 초안을 넣어 진짜로 빌드한다 ─────────
async function preview(slug) {
  const p = paths(slug);
  const c = await check(slug, { quiet: true });
  if (!c.ok) die('위 오류를 고친 뒤 다시 실행하세요.');
  mkdirSync(PREVIEW, { recursive: true });
  execFileSync('/usr/bin/rsync', ['-a', '--delete', '--exclude', '.DS_Store', ...['src', 'public', 'scripts', 'astro.config.mjs', 'package.json', 'tsconfig.json'].map((f) => join(REPO, f)), PREVIEW]);
  if (!existsSync(join(PREVIEW, 'node_modules'))) symlinkSync(join(REPO, 'node_modules'), join(PREVIEW, 'node_modules'));
  // 캐시를 따로 둬서 초안이 저장소의 빌드 캐시에 섞이지 않게 한다
  writeFileSync(join(PREVIEW, 'astro.config.preview.mjs'), "import base from './astro.config.mjs';\nexport default { ...base, cacheDir: './.cache' };\n");
  const to = join(PREVIEW, 'src/content/blog', slug);
  cpSync(p.images, join(to, 'images'), { recursive: true });
  writeFileSync(join(to, 'index.md'), finalMd(p, today()));
  npmBuild(PREVIEW, [join(REPO, 'node_modules/astro/astro.js'), 'build', '--config', 'astro.config.preview.mjs']);
  npmBuild(PREVIEW, ['scripts/normalize-dist.mjs']);
  console.log('빌드 성공 (저장소는 바뀌지 않았습니다)');
  const ok = report(await verify(join(PREVIEW, 'dist'), slug, c.data));
  saveState(p, { build: ok });
  if (!ok) die('빌드 결과에 문제가 있습니다.');
}

// ── serve: 미리보기 서버. 통계에 섞이지 않게 구글 태그는 빼고 내보낸다 ──────────────
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.mp4': 'video/mp4', '.webm': 'video/webm', '.xml': 'application/xml' };
function serve(port = PORT) {
  const root = join(PREVIEW, 'dist');
  need(root, '먼저 preview를 실행하세요.');
  const server = createServer((req, res) => {
    let path;
    try { path = nfc(decodeURIComponent(new URL(req.url, 'http://x').pathname)); } catch { path = '/404'; }
    const base = resolve(root, `.${path}`);
    const inside = base === root || base.startsWith(`${root}/`);
    const f = inside && [path === '/' ? join(root, 'index.html') : base, `${base}.html`, join(base, 'index.html')].find((x) => existsSync(x) && statSync(x).isFile());
    const file = f || join(root, '404.html');
    let out = readFileSync(file);
    if (extname(file) === '.html') out = out.toString().replace(/<script[^>]*googletagmanager[^>]*><\/script>/g, '');
    res.writeHead(f ? 200 : 404, { 'Content-Type': TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(out);
  });
  return new Promise((r, j) => { server.on('error', j); server.listen(port, '127.0.0.1', () => r(server)); });
}

// ── screens: 휴대폰·PC 폭으로 실제 화면을 열어 넘침·깨진 사진을 재고 캡처한다 ───────
async function screens(slug) {
  const p = paths(slug);
  if (loadState(p).id !== reviewId(p) || !loadState(p).build) die('이 초안으로 만든 미리보기가 없습니다. 먼저 preview를 실행하세요.');
  const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  need(CHROME, '구글 크롬이 없어 화면 검사를 할 수 없습니다.');
  const server = await serve(0);
  const origin = `http://127.0.0.1:${server.address().port}`;
  const profile = join(tmpdir(), `case-chrome-${process.pid}`);
  const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--hide-scrollbars', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  let ok = true;
  try {
    const port = await new Promise((r, j) => {
      let buf = '';
      chrome.stderr.on('data', (d) => { buf += d; const m = buf.match(/127\.0\.0\.1:(\d+)\//); if (m) r(m[1]); });
      setTimeout(() => j(new Error('크롬이 시작되지 않았습니다.')), 20000).unref();
    });
    const tab = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
    const ws = new WebSocket(tab.webSocketDebuggerUrl);
    await new Promise((r) => ws.addEventListener('open', r, { once: true }));
    let id = 0;
    const wait = new Map();
    ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); wait.get(m.id)?.(m); wait.delete(m.id); });
    const send = (method, params = {}) => new Promise((r) => { wait.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
    const ev = async (expression) => {
      const { result } = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
      if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? '화면 검사 실패');
      return result.result.value;
    };
    await send('Page.enable');
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    rmSync(p.shots, { recursive: true, force: true });
    mkdirSync(p.shots, { recursive: true });
    const pages = [['글', `/블로그/${slug}`, 'body'], ['홈-최근시공사례', '/', '#cases'], ['블로그목록', '/블로그', '.blog-list']];
    for (const [name, path, sel] of pages) for (const w of [360, 390, 768, 1280]) {
      const mobile = w < 769;
      await send('Emulation.setDeviceMetricsOverride', { width: w, height: mobile ? 844 : 900, deviceScaleFactor: 1, mobile });
      await send('Page.navigate', { url: origin + encodeURI(path) });
      await sleep(800);
      const r = await ev(`(async () => {
        const wait = (ms) => new Promise((r) => setTimeout(r, ms));
        for (let y = 0; y < document.body.scrollHeight; y += 400) { scrollTo(0, y); await wait(60); }
        const imgs = [...document.images].filter((i) => i.currentSrc || i.getAttribute('src'));
        // 캐러셀에서 옆으로 밀려난 사진은 스크롤해도 안 불러온다(lazy). 깨진 것으로 잘못 세지 않게 모두 불러온다
        imgs.forEach((i) => { i.loading = 'eager'; });
        await wait(50);
        await Promise.race([Promise.all(imgs.map((i) => i.complete || new Promise((r) => { i.onload = i.onerror = r; }))), wait(8000)]);
        // 다 받은 뒤에도 그려지기 전이면 캡처에 빈칸으로 나온다
        await Promise.race([Promise.all(imgs.map((i) => { i.decoding = 'sync'; return i.decode().catch(() => {}); })), wait(8000)]);
        await document.fonts.ready;
        scrollTo(0, 0); await wait(300);
        const vw = document.documentElement.clientWidth;
        const over = document.documentElement.scrollWidth - vw;
        // 여기부터는 캡처용: 움직임을 멈추고, 화면에 고정된 요소(메뉴·하단바)가 본문을 가리지 않게 한다
        const st = document.createElement('style');
        st.textContent = '*{animation:none!important;transition:none!important}.track,.t-track{transform:none!important}';
        document.head.append(st);
        for (const e of document.body.querySelectorAll('*')) {
          const pos = getComputedStyle(e).position;
          if (pos === 'fixed') e.style.setProperty('visibility', 'hidden', 'important');
          if (pos === 'sticky') e.style.setProperty('position', 'relative', 'important');
        }
        await wait(100);
        const b = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect();
        return { vw, over, broken: imgs.filter((i) => !i.naturalWidth).map((i) => i.src), has: !!document.querySelector('h1'), title: document.title, y: b.top + scrollY, h: b.height };
      })()`);
      const good = r.over <= 0 && r.broken.length === 0 && r.has && r.vw === w;
      ok &&= good;
      const shot = await send('Page.captureScreenshot', { format: 'jpeg', quality: 80, captureBeyondViewport: true, clip: { x: 0, y: r.y, width: w, height: Math.min(r.h, 12000), scale: 1 } });
      writeFileSync(join(p.shots, `${name}-${w}.jpg`), Buffer.from(shot.result.data, 'base64'));
      console.log(`  ${good ? '✓' : '✗'} ${name} ${w}px — 가로 넘침 ${Math.max(0, r.over)}px, 깨진 사진 ${r.broken.length}장${r.broken.length ? ` (${r.broken.join(', ')})` : ''}`);
    }
    ws.close();
  } finally {
    chrome.kill();
    server.close();
    await sleep(500);
    rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
  saveState(p, { screens: ok });
  console.log(`캡처: ${p.shots}`);
  if (!ok) die('화면 검사에서 문제가 나왔습니다.');
  console.log(`\n검수 준비 완료 — 검수 번호 ${reviewId(p)}`);
}

// ── publish: 승인된 초안을 저장소에 넣고 실제 빌드로 다시 검사한다 (커밋하지 않음) ─────
async function publish(slug, args) {
  const p = paths(slug);
  need(p.md, `초안이 없습니다: ${p.md}`);
  const id = reviewId(p);
  const given = args.find((a) => a.startsWith('--approved='))?.split('=')[1];
  if (!given) die('사용자 승인이 필요합니다. 검수 번호를 보여 주고 승인받은 뒤 --approved=<검수 번호>로 실행하세요.');
  if (given !== id) die(`승인받은 초안과 지금 초안이 다릅니다(승인 ${given}, 지금 ${id}). 바뀐 내용을 다시 검수받으세요.`);
  const c = await check(slug, { quiet: true });
  const s = loadState(p);
  if (!c.ok || !s.build || !s.screens) die('check, preview, screens를 모두 통과해야 합니다.');
  const git = (...a) => execFileSync('git', a, { cwd: REPO, encoding: 'utf8' }).trim();
  if (git('branch', '--show-current') === 'main') die(`main에서는 반영하지 않습니다(푸시하면 바로 배포됩니다). 먼저: git switch -c post/${slug}`);

  cpSync(p.images, join(p.target, 'images'), { recursive: true, filter: (f) => !basename(f).startsWith('.') });
  writeFileSync(join(p.target, 'index.md'), finalMd(p, today()));
  // llms.txt의 글 목록은 손으로 관리하는 파일이라 맨 위에 한 줄 넣는다 (사이트맵·RSS·홈·목록은 빌드가 알아서 갱신)
  const llms = join(REPO, 'public/llms.txt');
  const t = read(llms);
  if (!t.includes(`/블로그/${slug})`)) writeFileSync(llms, t.replace(/(글 목록과 RSS:.*\n\n)/, `$1- [${c.data.title}](${SITE}/블로그/${slug}): ${c.data.description}\n`));

  npmBuild(REPO, ['node_modules/astro/astro.js', 'build']);
  npmBuild(REPO, ['scripts/normalize-dist.mjs']);
  console.log(`저장소 반영 완료 (발행일 ${today()}), 빌드 성공`);
  const res = await verify(join(REPO, 'dist'), slug, c.data);
  res.push([read(llms).includes(`/블로그/${slug})`), 'llms.txt에 등록']);
  const ok = report(res);
  console.log(`\n바뀐 파일 (아직 커밋하지 않음)\n${git('-c', 'core.quotepath=false', 'status', '--short', '-uall')}`);
  if (!ok) die('빌드 결과에 문제가 있습니다. 커밋하지 마세요.');
}

const [cmd, ...rest] = process.argv.slice(2);
const run = {
  init: () => init(rest[0], rest.slice(1)),
  photos: () => photos(rest[0]),
  optimize: () => optimize(rest[0]),
  links: () => links(),
  check: async () => { if (!(await check(rest[0])).ok) process.exitCode = 1; },
  preview: () => preview(rest[0]),
  screens: () => screens(rest[0]),
  serve: async () => { await serve(); console.log(`미리보기: http://localhost:${PORT}/`); },
  publish: () => publish(rest[0], rest.slice(1)),
}[cmd];
if (!run) {
  console.log(`사용법: node .claude/skills/curtain-case/scripts/case.mjs <명령> [slug]
  init <slug> <사진·폴더…>   작업 폴더를 만들고 원본을 복사 (${WORK})
  photos <slug>              보기용 사본과 사진 상태
  optimize <slug>            사진.json 순서대로 WebP 만들기 (촬영정보 제거)
  links                      걸 수 있는 내부 링크 목록
  check <slug>               근거 없는 숫자·발언, 개인정보, 형식 검사
  preview <slug>             저장소 밖 복사본에서 빌드하고 결과 검사
  screens <slug>             360·390·768·1280px 화면 검사와 캡처
  serve                      미리보기 서버 (포트 ${PORT})
  publish <slug> --approved=<검수 번호>   승인된 초안을 저장소에 반영 (커밋 안 함)`);
  process.exit(cmd ? 1 : 0);
}
await run();
