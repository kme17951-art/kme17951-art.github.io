/* 🧺 얼룩 지우기 · 분리수거 1초 찾기 — 번제로
 * - 2개 탭(얼룩 / 분리수거) + 통합 실시간 검색 + 인기 키워드 칩
 * - 모든 검색은 브라우저 안에서만 처리(서버 전송 없음)
 */
(function () {
  'use strict';

  var tabs = Array.prototype.slice.call(document.querySelectorAll('.tabs .tab'));
  var grid = document.getElementById('grid');
  var cards = grid ? Array.prototype.slice.call(grid.querySelectorAll('.item-card')) : [];
  var qInput = document.getElementById('q');
  var qClear = document.getElementById('q-clear');
  var resCount = document.getElementById('res-count');
  var crossHint = document.getElementById('cross-hint');
  var emptyBox = document.getElementById('empty');
  var emptyText = document.getElementById('empty-text');
  var emptyClear = document.getElementById('empty-clear');
  var chipSets = {
    stain: document.getElementById('chips-stain'),
    recycle: document.getElementById('chips-recycle')
  };
  if (!tabs.length || !grid || !qInput) return;

  var activeTab = 'stain';
  var LABEL = { stain: '얼룩·오염', recycle: '분리수거·배출' };
  var ICON = { stain: '👕', recycle: '♻️' };

  // 카드마다 검색용 문자열을 미리 정규화해 둔다.
  function norm(s) {
    return String(s || '').toLowerCase().replace(/[\s\u00a0·\-_/()[\]{}.,'"~!?]+/g, '');
  }
  cards.forEach(function (c) {
    var h = c.querySelector('h3');
    var title = h ? h.textContent : '';
    c._kind = c.getAttribute('data-kind') || 'stain';
    c._titleNorm = norm(title);
    c._kwNorm = norm(c.getAttribute('data-kw') || '');
    c._kwList = (c.getAttribute('data-kw') || '').split(/\s+/).map(norm).filter(Boolean);
    c._fullNorm = norm(c.textContent || '');
    c._baseOrder = cards.indexOf(c);
  });

  var totals = { stain: 0, recycle: 0 };
  cards.forEach(function (c) { totals[c._kind]++; });

  function tokenize(q) {
    return String(q || '').trim().toLowerCase().split(/\s+/).filter(Boolean);
  }

  function scoreCard(card, tokens, qNorm) {
    var score = 0;
    for (var i = 0; i < tokens.length; i++) {
      var t = norm(tokens[i]);
      if (!t) continue;
      if (card._titleNorm.indexOf(t) !== -1) score += 6;
      else if (card._kwNorm.indexOf(t) !== -1) score += 3;
      else if (t.length > 1 && card._fullNorm.indexOf(t) !== -1) score += 1;
      else return -1; // 모든 단어가 들어 있어야 함(한 글자 검색은 제목·별칭에서만)
    }
    if (qNorm) {
      if (card._titleNorm === qNorm) score += 12;
      else if (card._titleNorm.indexOf(qNorm) === 0) score += 4;
      if (card._kwList.indexOf(qNorm) !== -1) score += 15; // 별칭과 정확히 일치(예: '피' → 혈액)
      else if (tokens.length === 1 && card._kwList.some(function (k) { return k.indexOf(qNorm) === 0; })) score += 5;
    }
    return score;
  }

  function setTab(tab, fromUser, syncUrl) {
    if (tab !== 'stain' && tab !== 'recycle') tab = 'stain';
    activeTab = tab;
    document.body.setAttribute('data-tab', tab);
    tabs.forEach(function (t) {
      var on = t.getAttribute('data-tab') === tab;
      t.setAttribute('aria-selected', on ? 'true' : 'false');
      t.setAttribute('tabindex', on ? '0' : '-1');
    });
    Object.keys(chipSets).forEach(function (k) {
      if (chipSets[k]) chipSets[k].hidden = k !== tab;
    });
    if (syncUrl) {
      try {
        var url = location.pathname + location.search + '#' + tab;
        history.replaceState(null, '', url);
      } catch (e) { /* 파일 미리보기 등에서 실패해도 동작 */ }
    }
    update(true);
  }

  var lastSwitchBySearch = false;

  function update(skipAutoSwitch) {
    var raw = qInput.value || '';
    var tokens = tokenize(raw);
    var qNorm = norm(raw);
    var searching = tokens.length > 0;
    var counts = { stain: 0, recycle: 0 };
    var best = { stain: null, recycle: null };
    var bestScore = { stain: -1, recycle: -1 };

    cards.forEach(function (c) {
      var s = searching ? scoreCard(c, tokens, qNorm) : 0;
      c._score = s;
      if (s >= 0) counts[c._kind]++;
      if (s > bestScore[c._kind]) { bestScore[c._kind] = s; best[c._kind] = c; }
    });

    // 현재 탭에 결과가 없고 다른 탭에 있으면(타이핑 중) 자동으로 결과가 있는 탭으로 이동
    if (searching && !skipAutoSwitch && counts[activeTab] === 0) {
      var other = activeTab === 'stain' ? 'recycle' : 'stain';
      if (counts[other] > 0) {
        lastSwitchBySearch = true;
        activeTab = other;
        document.body.setAttribute('data-tab', other);
        tabs.forEach(function (t) {
          var on = t.getAttribute('data-tab') === other;
          t.setAttribute('aria-selected', on ? 'true' : 'false');
          t.setAttribute('tabindex', on ? '0' : '-1');
        });
        Object.keys(chipSets).forEach(function (k) {
          if (chipSets[k]) chipSets[k].hidden = k !== other;
        });
      }
    }

    cards.forEach(function (c) {
      var match = !searching || c._score >= 0;
      var show = match && c._kind === activeTab;
      c.hidden = !show;
      c.classList.toggle('is-top', searching && show && c === best[activeTab] && bestScore[activeTab] > 0);
      if (searching) c.style.order = String(1000 - Math.max(0, c._score));
      else c.style.order = '';
    });

    // 결과 수 표시
    if (resCount) {
      if (!searching) {
        resCount.textContent = (activeTab === 'stain' ? '얼룩·오염 제거 ' : '분리수거·배출 ') + totals[activeTab] + '종';
      } else {
        var cur = counts[activeTab];
        resCount.textContent = '‘' + raw.trim() + '’ 검색 결과 · ' + ICON[activeTab] + ' ' + LABEL[activeTab] + ' ' + cur + '개';
      }
    }

    // 다른 탭에 있는 결과 안내
    if (crossHint) {
      var other = activeTab === 'stain' ? 'recycle' : 'stain';
      if (searching && counts[other] > 0) {
        crossHint.hidden = false;
        crossHint.innerHTML = '';
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'cross-btn';
        btn.setAttribute('data-gc', 'sr_cross_tab');
        btn.setAttribute('data-gc-title', '다른 탭 결과 보기 → ' + other);
        btn.innerHTML = '<span>' + ICON[other] + ' <b>' + LABEL[other] + ' 1초 찾기</b>에도 <b>' + counts[other] + '개</b> 결과가 있습니다</span><span class="arw" aria-hidden="true">보기 →</span>';
        btn.addEventListener('click', function () { setTab(other, true, true); });
        crossHint.appendChild(btn);
      } else {
        crossHint.hidden = true;
        crossHint.innerHTML = '';
      }
    }

    // 빈 결과
    if (emptyBox) {
      if (searching && counts.stain === 0 && counts.recycle === 0) {
        emptyBox.hidden = false;
        if (emptyText) {
          emptyText.innerHTML = '<b>‘' + escapeHtml(raw.trim()) + '’</b>에 맞는 항목을 찾지 못했습니다.<br>짧은 단어로 다시 검색해 보시기 바랍니다. (예: 김치, 피, 기름 / 아이스팩, 약병, 유리)';
        }
      } else {
        emptyBox.hidden = true;
      }
    }

    // 검색어 지우기 버튼
    if (qClear) qClear.hidden = raw.length === 0;

    // 칩 활성 표시
    Object.keys(chipSets).forEach(function (k) {
      if (!chipSets[k]) return;
      Array.prototype.slice.call(chipSets[k].querySelectorAll('.chip')).forEach(function (ch) {
        ch.classList.toggle('is-on', norm(ch.getAttribute('data-q') || '') === qNorm && qNorm !== '');
      });
    });
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (m) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m];
    });
  }

  // 탭 클릭
  tabs.forEach(function (t) {
    t.addEventListener('click', function () {
      setTab(t.getAttribute('data-tab'), true, true);
    });
    t.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        var next = tabs[(tabs.indexOf(t) + 1) % tabs.length];
        next.focus();
        setTab(next.getAttribute('data-tab'), true, true);
      }
    });
  });

  // 검색어 입력 (실시간)
  var debounceTimer = null;
  qInput.addEventListener('input', function () {
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(function () { update(false); }, 45);
  });
  qInput.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      qInput.value = '';
      update(true);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (debounceTimer) clearTimeout(debounceTimer);
      update(false);
    }
  });

  if (qClear) {
    qClear.addEventListener('click', function () {
      qInput.value = '';
      update(true);
      qInput.focus();
    });
  }
  if (emptyClear) {
    emptyClear.addEventListener('click', function () {
      qInput.value = '';
      update(true);
      qInput.focus();
    });
  }

  // 인기 키워드 칩
  Object.keys(chipSets).forEach(function (k) {
    var box = chipSets[k];
    if (!box) return;
    box.addEventListener('click', function (e) {
      var chip = e.target && e.target.closest ? e.target.closest('.chip') : null;
      if (!chip) return;
      var q = chip.getAttribute('data-q') || chip.textContent.trim();
      // 이미 같은 검색어면 지우기
      if (norm(qInput.value) === norm(q)) qInput.value = '';
      else qInput.value = q;
      update(false);
      qInput.focus({ preventScroll: true });
    });
  });

  // "/" 단축키로 검색창 포커스
  document.addEventListener('keydown', function (e) {
    if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
    var tag = (document.activeElement && document.activeElement.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    e.preventDefault();
    qInput.focus();
  });

  // 해시(#stain / #recycle) 또는 ?tab=recycle 로 바로 열기
  function readInitialTab() {
    var h = (location.hash || '').replace(/^#/, '').toLowerCase();
    if (h === 'stain' || h === 'recycle') return h;
    var m = /[?&]tab=([a-z]+)/.exec(location.search || '');
    if (m && (m[1] === 'stain' || m[1] === 'recycle')) return m[1];
    return 'stain';
  }
  window.addEventListener('hashchange', function () {
    var h = (location.hash || '').replace(/^#/, '').toLowerCase();
    if ((h === 'stain' || h === 'recycle') && h !== activeTab) setTab(h, true, false);
  });

  setTab(readInitialTab(), false, false);

  // 스크린리더가 결과 수 변화를 읽을 수 있게
  if (resCount) resCount.setAttribute('aria-live', 'polite');
  // 검색어는 서버(통계 포함)로 전혀 전송하지 않는다.
})();
