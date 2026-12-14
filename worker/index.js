// 옮겨 간 글의 옛 주소를 301로 보내는 작은 Worker.
//
// 정적 파일(dist)에 있는 주소는 Cloudflare가 이 코드를 거치지 않고 바로 내보낸다.
// 파일이 없는 주소일 때만 이 코드가 실행된다. 그래서 평소 페이지 속도에는 영향이 없다.
//
// public/_redirects 대신 이 방식을 쓰는 이유: 한글 경로(/블로그/...) 규칙이
// 로컬 wrangler dev에서는 301이 났지만 실제 사이트에서는 매칭되지 않아 404였다(2026-12-14).
// 여기서는 주소를 직접 풀어서(decode) 비교하므로 인코딩 차이에 흔들리지 않는다.
//
// 새로 옮길 글이 생기면 아래 목록에 [옛 주소, 새 주소]를 한 줄 추가한다. (끝 슬래시·.html 없이)
const MOVED = new Map([
  ['/블로그/curtain-vs-blind-guide', '/블로그/curtain-vs-blind'], // 2026-12-14 중복 글 합침
]);

function normalizePath(pathname) {
  let path = pathname;
  try {
    path = decodeURIComponent(pathname);
  } catch {
    // 잘못된 퍼센트 인코딩이면 그대로 비교한다
  }
  return path.normalize('NFC').replace(/\.html$/, '').replace(/\/+$/, '') || '/';
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const to = MOVED.get(normalizePath(url.pathname));
    if (to) {
      const dest = new URL(to, url.origin);
      dest.search = url.search;
      return Response.redirect(dest.href, 301);
    }
    // 그 밖의 없는 주소는 지금처럼 404 페이지를 내보낸다 (not_found_handling: 404-page)
    return env.ASSETS.fetch(request);
  },
};
