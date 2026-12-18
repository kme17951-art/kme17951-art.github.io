/* 방문 통계 도우미 (GoatCounter)
 * - 페이지 조회수는 count.js 가 자동으로 셉니다.
 * - 버튼·카드 클릭: 요소에 data-gc="이름" 을 붙이면 그 이름으로 1회 집계합니다.
 *     <button data-gc="saju_submit">결과 보기</button>
 *   화면에 나중에 그려지는 요소도 동작합니다(문서 단위 위임).
 * - 코드에서 직접: window.gcEvent('이름', '설명')
 * 쿠키를 쓰지 않고, 화면에 입력한 값은 전혀 보내지 않습니다.
 */
(function () {
  'use strict';

  function send(name, title) {
    if (!name) return;
    var gc = window.goatcounter;
    if (!gc || typeof gc.count !== 'function') return;
    try {
      gc.count({
        path: String(name),
        title: String(title || name),
        event: true
      });
    } catch (e) { /* 통계 실패가 화면 동작을 막지 않도록 */ }
  }

  window.gcEvent = send;

  document.addEventListener('click', function (e) {
    var el = e.target && e.target.closest ? e.target.closest('[data-gc]') : null;
    if (!el) return;
    var label = el.getAttribute('data-gc-title') ||
      (el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 80);
    send(el.getAttribute('data-gc'), label);
  }, true);
})();
