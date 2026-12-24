/* 번제로 Service Worker — 네트워크 우선 / 오프라인 폴백
 * - 같은 출처의 GET만 다룬다.
 * - 응답이 정상(200, 리다이렉트 아님)일 때만 캐시에 넣어 옛·깨진 응답이 섞이지 않게 한다.
 * - 버전이 바뀌면 이전 캐시를 모두 지운다. (CACHE_VERSION 한 곳만 올리면 됨)
 */
const CACHE_VERSION = '2026-12-19.69';
const CACHE_PREFIX = 'toolbox-';
const CACHE_NAME = CACHE_PREFIX + CACHE_VERSION;
const OFFLINE_URL = '/offline.html';

const PRECACHE = [
  '/',
  '/popular.json',
  '/offline.html',
  '/assets/logo.svg',
  '/assets/favicon.svg',
  '/assets/pwa/icon-192.png',
  '/saju-2027/',
  '/money-calc/',
  '/year-end-2026/',
  '/biz-tools/',
  '/talk-helper/',
  '/holiday-2027/',
  '/excel-helper/',
  '/silson/',
  '/tax-refund/',
  '/gyeongjosa/',
  '/jeonse-check/',
  '/salary-tax/',
  '/transit-pass/',
  '/moving-day/',
  '/health-insurance/',
  '/car-tax/',
  '/rental-telecom/',
  '/sign-maker/',
  '/photo-blur/',
  '/emergency-numbers/',
  '/qr-maker/',
  '/image-resize/',
  '/annual-leave/',
  '/baby-checkup/',
  '/baby-fever/',
  '/parental-leave/',
  '/kitchen-guide/',
  '/stain-recycle/',
  '/baby-food/',
  '/text-counter/',
  '/gpa-calc/',
  '/citation-cover/',
  '/diet-combo/',
  '/travel-pick/',
  '/dutch-pay/',
  '/pw-gen/',
  '/review-writer/',
  '/age-dday/',
  '/eitc-calc/',
  '/pdf-tools/',
  '/housing-loan/',
  '/customs-tax/',
  '/unit-price/',
  '/ladder-roulette/',
  '/unemployment-2027/',
  '/youth-savings-2027/',
  '/baby-benefit-2027/',
  '/youth-rent-2027/',
  '/id-copy/',
  '/id-photo/'
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    // 하나가 실패해도 설치는 계속되도록 개별 처리
    await Promise.allSettled(PRECACHE.map(async (url) => {
      const res = await fetch(url, { cache: 'no-store' });
      if (res && res.ok && !res.redirected) await cache.put(url, res.clone());
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys
      .filter((k) => k.startsWith(CACHE_PREFIX) && k !== CACHE_NAME)
      .map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

function isCacheable(request, res) {
  if (!res || !res.ok || res.type !== 'basic' || res.redirected) return false;
  if (request.method !== 'GET') return false;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return false;
  if (url.search) return false;          // 쿼리 붙은 요청은 캐시 꼬임 방지를 위해 저장하지 않음
  if (url.pathname === '/sw.js') return false;
  return true;
}

async function networkFirst(request) {
  const cache = await caches.open(CACHE_NAME);
  try {
    const fresh = await fetch(request);
    if (isCacheable(request, fresh)) {
      cache.put(request, fresh.clone()).catch(() => {});
    }
    return fresh;
  } catch (err) {
    const cached = await cache.match(request, { ignoreSearch: true });
    if (cached) return cached;

    if (request.mode === 'navigate') {
      // 디렉터리 경로(/saju-2027 등)로 요청된 경우 index.html 캐시도 확인
      const url = new URL(request.url);
      const path = url.pathname.endsWith('/') ? url.pathname : url.pathname + '/';
      const dirHit = await cache.match(path) || await cache.match(path + 'index.html');
      if (dirHit) return dirHit;
      const offline = await cache.match(OFFLINE_URL);
      if (offline) return offline;
    }
    return new Response('', { status: 503, statusText: 'Offline' });
  }
}

// 매시간 자동 갱신되는 인기 TOP 10 데이터(/popular.json)는 항상 네트워크 우선으로 받는다.
// (오프라인일 때만 마지막으로 받아 둔 캐시를 보여 준다.)
async function popularNetworkFirst(request) {
  const cache = await caches.open(CACHE_NAME);
  try {
    const fresh = await fetch(request, { cache: 'no-store' });
    if (isCacheable(request, fresh)) {
      cache.put(request, fresh.clone()).catch(() => {});
    }
    return fresh;
  } catch (err) {
    const cached = await cache.match(request, { ignoreSearch: true });
    if (cached) return cached;
    return new Response('', { status: 503, statusText: 'Offline' });
  }
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;   // 외부(폰트·광고 등)는 브라우저 기본 처리
  if (url.pathname === '/sw.js') return;

  // Range 요청(동영상·부분 다운로드 등)은 캐시 대상에서 제외
  if (request.headers.has('range')) return;

  // 인기 TOP 10 데이터는 네트워크 우선(실패 시 캐시)으로 처리
  if (url.pathname === '/popular.json') {
    event.respondWith(popularNetworkFirst(request));
    return;
  }

  event.respondWith(networkFirst(request));
});
