/* 한양 pcw팀 PWA 서비스워커 · 앱 껍데기만 캐시 (데이터는 항상 Supabase 에서) */
var CACHE = 'pcw-site-v52';   /* 2026-12-07 v52 — 일요일은 휴일 · 전체 0공수 (캐시 갱신용 주석) */
var ASSETS = [
  './',
  './index.html',
  './install.html',
  './style.css',
  './js/api.js',
  './js/xlsx.full.min.js',
  './js/store.js',
  './js/views.js',
  './js/res-thumb.js',
  './js/pdf.min.js',
  './js/pdf.worker.min.js',
  './js/actions.js',
  './manifest.json',
  './icon.svg',
  './icon-192.png',
  './icon-512.png'
];

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(CACHE).then(function (c) {
      return Promise.all(ASSETS.map(function (u) {
        return c.add(new Request(u, { cache: 'reload' })).catch(function () { /* 없는 파일은 건너뜀 */ });
      }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (k) {
        return k === CACHE ? null : caches.delete(k);
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') { return; }
  var url;
  try { url = new URL(req.url); } catch (err) { return; }
  if (url.origin !== location.origin) { return; }   /* Supabase 요청은 서비스워커가 건드리지 않음 */

  /* 설치 파일(APK)은 캐시하지 않고 항상 네트워크에서 새로 받게 */
  if (/\.apk$/i.test(url.pathname)) { return; }

  /* 화면(HTML)은 네트워크 우선 → 최신 앱이 뜨게 */
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req).then(function (res) {
        var copy = res.clone();
        caches.open(CACHE).then(function (c) { c.put(req, copy); });
        return res;
      }).catch(function () {
        return caches.match('./index.html').then(function (r) { return r || caches.match('./'); });
      })
    );
    return;
  }

  /* 나머지 파일은 캐시 우선 + 뒤에서 갱신 */
  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then(function (hit) {
      var net = fetch(req).then(function (res) {
        if (res && res.status === 200) {
          var copy = res.clone();
          caches.open(CACHE).then(function (c) { c.put(req, copy); });
        }
        return res;
      }).catch(function () { return hit; });
      return hit || net;
    })
  );
});
