/* 대한민국 긴급·필수 전화번호 모음 — 검색·카테고리 필터
 * - 모든 검색은 브라우저 안에서만 처리(입력값 전송·저장 없음).
 * - 카테고리 탭(role=tab) + 실시간 검색 + 상황 키워드 칩.
 */
(function () {
  'use strict';

  var input = document.getElementById('q');
  var clearBtn = document.getElementById('q-clear');
  var countEl = document.getElementById('res-count');
  var emptyEl = document.getElementById('empty');
  var emptyAllBtn = document.getElementById('empty-all');
  var grid = document.getElementById('num-grid');
  var tabs = Array.prototype.slice.call(document.querySelectorAll('.cat-tabs .cat-tab'));
  var cards = Array.prototype.slice.call(document.querySelectorAll('#num-grid .num-card'));
  var chips = Array.prototype.slice.call(document.querySelectorAll('.chips .chip'));
  if (!input || !grid || !cards.length || !tabs.length) return;

  var valid = {};
  tabs.forEach(function (t) { valid[t.getAttribute('data-cat')] = t; });

  // 검색어: 띄어쓰기·하이픈·괄호를 무시하고 붙여 비교(예: '보이스 피싱' → '보이스피싱')
  function norm(s) {
    return String(s || '').toLowerCase().replace(/[\s\-()·.,/]+/g, '');
  }

  cards.forEach(function (c) {
    // 본문 검색 문자열은 띄어쓰기를 유지해 단어 경계를 넘는 오탐(예: '파산 불법'→'산불')을 막는다.
    c._hay = String(c.getAttribute('data-search') || c.textContent || '').toLowerCase();
    c._num = (c.getAttribute('data-num') || '').replace(/\D/g, '');
    c._cat = c.getAttribute('data-cat') || '';
  });

  var state = { cat: 'all', q: '' };

  function setTab(key) {
    if (key !== 'all' && !valid[key]) key = 'all';
    state.cat = key;
    tabs.forEach(function (t) {
      var on = t.getAttribute('data-cat') === key;
      t.setAttribute('aria-selected', on ? 'true' : 'false');
      t.setAttribute('tabindex', on ? '0' : '-1');
    });
    grid.setAttribute('aria-labelledby', 'tab-' + key);
    grid.setAttribute('data-active', key);
  }

  function syncUrl() {
    if (!window.history || !history.replaceState) return;
    try {
      var url = location.pathname + location.search + (state.cat === 'all' ? '' : '#' + state.cat);
      history.replaceState(null, '', url);
    } catch (e) { /* 주소를 못 바꿔도 필터는 동작 */ }
  }

  function apply(skipCat) {
    var raw = input.value || '';
    var q = norm(raw);
    var digits = raw.replace(/\D/g, '');
    state.q = q;
    var shown = 0;
    var inCat = 0;

    cards.forEach(function (c) {
      var catOk = state.cat === 'all' || c._cat === state.cat;
      if (catOk) inCat++;
      var hit = !q || c._hay.indexOf(q) !== -1 || (digits.length >= 2 && c._num.indexOf(digits) !== -1);
      var show = catOk && hit;
      if (show) c.removeAttribute('hidden'); else c.setAttribute('hidden', '');
      if (show) shown++;
    });

    if (!q) {
      countEl.textContent = (state.cat === 'all' ? '' : '') + inCat + '개 번호';
    } else {
      countEl.textContent = (state.cat === 'all' ? '전체에서 ' : '') + '검색 결과 ' + shown + '개';
    }

    if (clearBtn) clearBtn.hidden = !raw;
    document.body.classList.toggle('is-searching', !!q);

    if (emptyEl) {
      emptyEl.hidden = shown !== 0;
      if (shown === 0) {
        if (emptyAllBtn) {
          var allHit = 0;
          if (state.cat !== 'all' && q) {
            cards.forEach(function (c) {
              var hit = c._hay.indexOf(q) !== -1 || (digits.length >= 2 && c._num.indexOf(digits) !== -1);
              if (hit) allHit++;
            });
          }
          if (allHit > 0) {
            emptyAllBtn.hidden = false;
            emptyAllBtn.textContent = "전체 " + cards.length + "개 번호에서 '" + raw.trim() + "' 찾기 (" + allHit + "개)";
          } else {
            emptyAllBtn.hidden = true;
          }
        }
      }
    }
    if (!skipCat) return;
  }

  function selectCat(key, withUrl) {
    setTab(key);
    if (withUrl) syncUrl();
    apply();
  }

  tabs.forEach(function (t, i) {
    t.addEventListener('click', function () {
      selectCat(t.getAttribute('data-cat'), true);
    });
    t.addEventListener('keydown', function (e) {
      var next = -1;
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = (i + 1) % tabs.length;
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = (i - 1 + tabs.length) % tabs.length;
      else if (e.key === 'Home') next = 0;
      else if (e.key === 'End') next = tabs.length - 1;
      if (next < 0) return;
      e.preventDefault();
      tabs[next].focus();
      selectCat(tabs[next].getAttribute('data-cat'), true);
    });
  });

  input.addEventListener('input', function () { apply(); });
  input.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      input.value = '';
      apply();
    }
  });

  if (clearBtn) {
    clearBtn.addEventListener('click', function () {
      input.value = '';
      apply();
      input.focus();
    });
  }

  chips.forEach(function (chip) {
    chip.addEventListener('click', function () {
      input.value = chip.getAttribute('data-q') || chip.textContent.trim();
      selectCat('all', true);
      input.focus({ preventScroll: true });
    });
  });

  if (emptyAllBtn) {
    emptyAllBtn.addEventListener('click', function () {
      selectCat('all', true);
    });
  }

  window.addEventListener('hashchange', function () {
    var h = (location.hash || '').replace(/^#/, '').toLowerCase();
    selectCat(valid[h] ? h : 'all', false);
  });

  var initial = (location.hash || '').replace(/^#/, '').toLowerCase();
  setTab(valid[initial] ? initial : 'all');
  apply();
})();
