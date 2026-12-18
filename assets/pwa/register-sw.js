/* 무료 도구함 — Service Worker 등록 (모든 페이지 공용)
 * 이 파일 위치: /assets/pwa/register-sw.js  →  ../../sw.js = 사이트 루트 /sw.js
 */
(function () {
  if (!('serviceWorker' in navigator)) return;
  var script = document.currentScript;
  var swUrl, scope;
  try {
    var base = script && script.src ? script.src : location.href;
    swUrl = new URL('../../sw.js', base).href;
    scope = new URL('../../', base).href;
  } catch (e) {
    swUrl = '/sw.js';
    scope = '/';
  }
  window.addEventListener('load', function () {
    navigator.serviceWorker.register(swUrl, { scope: scope }).catch(function () {});
  });
})();
