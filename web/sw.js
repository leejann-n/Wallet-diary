// 서비스 워커: 오프라인 동작. 모든 경로는 이 파일 기준 상대 경로라 /저장소이름/ 아래에서도 같은 범위(scope)로 동작한다.
// VERSION 줄은 tools/make_precache.py가 파일 내용 해시로 바꿔 쓴다(배포할 때마다 새 캐시가 만들어지게).
const VERSION = '3800b301b3';
const CACHE = `wallet-${VERSION}`;

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    let files = ['./', 'index.html'];
    try { const r = await fetch('precache.json', { cache: 'no-store' }); if (r.ok) files = ['./', ...(await r.json()).files]; } catch { /* 목록이 없어도 설치는 계속 */ }
    await Promise.allSettled(files.map(u => cache.add(new Request(u, { cache: 'reload' }))));   // 일부 파일이 실패해도 설치는 성공시킨다
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('wallet-') && k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin || url.pathname.includes('/api/')) return;   // 서버 API와 다른 사이트(CDN)는 건드리지 않는다
  const heavy = /\/(fonts|samples|icons)\//.test(url.pathname);
  e.respondWith(heavy ? cacheFirst(req) : networkFirst(req));
});

async function cacheFirst(req) {
  const hit = await caches.match(req, { ignoreSearch: true });
  if (hit) return hit;
  const res = await fetch(req); if (res.ok) (await caches.open(CACHE)).put(req, res.clone());
  return res;
}

// 화면 파일은 온라인이면 항상 최신본을 받고, 오프라인이면 캐시에서 꺼낸다.
async function networkFirst(req) {
  try {
    const res = await fetch(req);
    if (res.ok) (await caches.open(CACHE)).put(req, res.clone());
    return res;
  } catch (err) {
    const hit = await caches.match(req, { ignoreSearch: true });
    if (hit) return hit;
    if (req.mode === 'navigate') { const home = await caches.match('index.html') || await caches.match('./'); if (home) return home; }
    return new Response('오프라인이에요. 인터넷에 연결한 뒤 다시 열어 주세요.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  }
}
