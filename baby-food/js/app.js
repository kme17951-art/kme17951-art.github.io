/* ==========================================================================
   🍼 이유식 월령별 가능·금지 음식 1초 표 — 번제로 (번거로움 ZERO)
   1) 재료 1초 검색: 생후 개월 수 + 재료명 → 가능/알레르기 테스트 후/아직/금지 + 이유·손질 팁
   2) 분유·모유량 & 이유식 횟수 간편 계산: 개월 수(+몸무게) → 1일 수유량·1회량·이유식 횟수·형태
   모든 계산·저장은 브라우저 안에서만 처리합니다.
   ========================================================================== */
(function () {
  'use strict';

  var FOODS = window.BABY_FOODS || [];
  var STAGES = window.BABY_FEED_STAGES || [];
  var LS_KEY = 'bunzero.babyFood.v1';

  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  var norm = function (s) { return String(s || '').toLowerCase().replace(/\s+/g, ''); };

  // ─────────── 상태 ───────────
  var state = { age: 6, weight: '', mode: 'breast', tab: 'search', q: '', status: 'all', cat: 'all', allergenOnly: false };

  try {
    var saved = JSON.parse(localStorage.getItem(LS_KEY) || 'null');
    if (saved && typeof saved === 'object') {
      if (typeof saved.age === 'number' && saved.age >= 0 && saved.age <= 24) state.age = Math.round(saved.age);
      if (typeof saved.weight === 'string') state.weight = saved.weight;
      else if (typeof saved.weight === 'number') state.weight = String(saved.weight);
      if (saved.mode === 'breast' || saved.mode === 'formula' || saved.mode === 'mix') state.mode = saved.mode;
      if (saved.tab === 'feed') state.tab = 'feed';
    }
  } catch (e) { /* 저장값을 못 읽어도 기본값으로 동작 */ }

  function persist() {
    try {
      localStorage.setItem(LS_KEY, JSON.stringify({ age: state.age, weight: state.weight, mode: state.mode, tab: state.tab }));
    } catch (e) { /* 저장 실패해도 화면은 그대로 */ }
  }

  // ─────────── 단계 ───────────
  function weanStage(age) {
    if (age < 4) return { id: 'pre', name: '이유식 시작 전', range: '~3개월' };
    if (age <= 6) return { id: 'early', name: '초기', range: '4~6개월' };
    if (age <= 8) return { id: 'mid', name: '중기', range: '7~8개월' };
    if (age <= 11) return { id: 'late', name: '후기', range: '9~11개월' };
    return { id: 'done', name: '완료기', range: '12~24개월' };
  }

  function feedStage(age) {
    for (var i = 0; i < STAGES.length; i++) {
      if (age >= STAGES[i].min && age <= STAGES[i].max) return STAGES[i];
    }
    return STAGES[STAGES.length - 1];
  }

  // ─────────── 재료 판정 ───────────
  function statusOf(f, age) {
    if (f.ban && age < f.ban) return 'ban';
    if (age < f.s) return 'wait';
    if (f.post === 'caution') return 'caution';
    if (f.a) return 'allergy';
    return 'ok';
  }

  var STATUS_META = {
    ok: { label: '✅ 지금 가능', cls: 'ok' },
    allergy: { label: '⚠️ 테스트 후 가능', cls: 'allergy' },
    caution: { label: '🟡 소량만 주의', cls: 'caution' },
    wait: { label: '⏳ 아직', cls: 'wait' },
    ban: { label: '🚫 금지', cls: 'ban' }
  };

  function statusLabel(f, age, st) {
    if (st === 'wait') return '⏳ ' + f.s + '개월부터';
    if (st === 'ban') return '🚫 ' + (f.ban === 12 ? '만 12개월 전 금지' : f.ban + '개월 전 금지');
    return STATUS_META[st].label;
  }

  var SORT_ORDER = { ok: 0, allergy: 1, caution: 2, wait: 3, ban: 4 };
  var CATS = ['곡류', '채소', '과일', '단백질', '유제품', '양념·간식'];

  // ─────────── 렌더: 재료 카드 ───────────
  function matchesQuery(f, q) {
    if (!q) return true;
    var hay = norm(f.n + ' ' + (f.k || '') + ' ' + (f.c || '') + ' ' + (f.a || ''));
    return hay.indexOf(q) !== -1;
  }

  function matchesStatus(f, age, st) {
    if (state.status === 'all') return true;
    if (state.status === 'ok') return st === 'ok';
    if (state.status === 'allergy') return st === 'allergy';
    if (state.status === 'caution') return st === 'caution';
    if (state.status === 'wait') return st === 'wait';
    if (state.status === 'ban') return st === 'ban';
    return true;
  }

  function foodCard(f, age) {
    var st = statusOf(f, age);
    var meta = STATUS_META[st];
    var allergen = f.a ? '<span class="badge badge-allergy">알레르기 · ' + esc(f.a) + '</span>' : '';
    var startTxt = f.ban
      ? (f.ban === 12 ? '만 12개월부터' : f.ban + '개월부터')
      : (f.s + '개월부터');
    var whyBox = '';
    if (st === 'ban') {
      whyBox = '<p class="f-ban"><b>왜 금지?</b> ' + esc(f.banWhy || f.why) + '</p>';
    } else if (st === 'wait') {
      whyBox = '<p class="f-why"><b>' + f.s + '개월부터 가능합니다.</b> ' + esc(f.why) + '</p>';
    } else {
      whyBox = '<p class="f-why">' + (st === 'allergy' ? '<b>알레르기 테스트 후 가능.</b> ' : '') + esc(f.why) + '</p>';
    }
    return '<article class="fcard st-' + st + '" data-status="' + st + '" data-cat="' + esc(f.c) + '">' +
      '<div class="f-head">' +
        '<span class="f-emoji" aria-hidden="true">' + esc(f.e) + '</span>' +
        '<div class="f-title">' +
          '<h3 class="f-name">' + esc(f.n) + allergen + '</h3>' +
          '<p class="f-meta">' + esc(f.c) + ' · 시작 참고 <b>' + esc(startTxt) + '</b></p>' +
        '</div>' +
        '<span class="f-status"><span class="status status-' + st + '">' + esc(statusLabel(f, age, st)) + '</span></span>' +
      '</div>' +
      whyBox +
      '<p class="f-tip"><b>손질 팁</b> ' + esc(f.tip) + '</p>' +
    '</article>';
  }

  function renderFoods() {
    var age = state.age;
    var q = norm(state.q);
    var list = [];
    for (var i = 0; i < FOODS.length; i++) {
      var f = FOODS[i];
      if (!matchesQuery(f, q)) continue;
      if (state.cat !== 'all' && f.c !== state.cat) continue;
      if (state.allergenOnly && !f.a) continue;
      var st = statusOf(f, age);
      if (!matchesStatus(f, age, st)) continue;
      list.push({ f: f, st: st });
    }
    list.sort(function (a, b) {
      if (SORT_ORDER[a.st] !== SORT_ORDER[b.st]) return SORT_ORDER[a.st] - SORT_ORDER[b.st];
      if (a.f.s !== b.f.s) return a.f.s - b.f.s;
      return a.f.n.localeCompare(b.f.n, 'ko');
    });

    // 요약 (필터와 무관하게 이번 달령 전체 기준)
    var counts = { ok: 0, allergy: 0, caution: 0, wait: 0, ban: 0 };
    for (var j = 0; j < FOODS.length; j++) counts[statusOf(FOODS[j], age)]++;
    var stage = weanStage(age);
    var stageText = stage.id === 'pre' ? '이유식 시작 전(~3개월)' : stage.name + '(' + stage.range + ')';
    var sum = '<b>생후 ' + age + '개월 · ' + stageText + '</b> 기준 · 재료 ' + FOODS.length + '종 중 ' +
      '<b>지금 가능 ' + counts.ok + '</b> · 테스트 후 ' + counts.allergy + ' · 소량 주의 ' + counts.caution +
      ' · 아직 ' + counts.wait + ' · 금지 ' + counts.ban + '종';
    if (q || state.cat !== 'all' || state.status !== 'all' || state.allergenOnly) {
      sum += '<br>조건에 맞는 재료 <b>' + list.length + '종</b>을 보여주고 있습니다.';
    }
    $('food-summary').innerHTML = sum;

    var grid = $('food-grid');
    if (!list.length) {
      grid.innerHTML = '';
      $('food-empty').hidden = false;
      return;
    }
    $('food-empty').hidden = true;
    grid.innerHTML = list.map(function (x) { return foodCard(x.f, age); }).join('');
  }

  // ─────────── 렌더: 단계별 한눈에 표 ───────────
  function renderStageTables() {
    var groups = [
      { id: 'early', name: '초기', range: '4~6개월', emoji: '🥣', min: 4, max: 6, note: '쌀미음으로 시작해 한 가지씩. 소고기는 초기부터 철분 공급을 위해 챙깁니다.' },
      { id: 'mid', name: '중기', range: '7~8개월', emoji: '🍲', min: 7, max: 8, note: '이유식 2회로 늘리고 닭고기·연두부·달걀 노른자·흰살생선을 시도합니다.' },
      { id: 'late', name: '후기', range: '9~11개월', emoji: '🍚', min: 9, max: 11, note: '이유식 3회. 달걀 흰자·치즈·새우·베리류는 알레르기 테스트 후 소량부터.' },
      { id: 'done', name: '완료기', range: '12~24개월', emoji: '🧑‍🍳', min: 12, max: 24, note: '꿀·생우유·고등어는 12개월부터, 소금·간장은 최소 간만. 설탕은 2세 전까지 피합니다.' }
    ];
    var html = '';
    groups.forEach(function (g) {
      var items = FOODS.filter(function (f) { return f.s >= g.min && f.s <= g.max; });
      html += '<div class="stage-card">' +
        '<h3><span class="st-emoji" aria-hidden="true">' + g.emoji + '</span>' + g.name + ' <small>' + g.range + ' · ' + items.length + '종</small></h3>' +
        '<ul>' + items.map(function (f) {
          return '<li class="' + (f.a ? 'has-a' : '') + '" title="' + esc(f.a ? '알레르기 확인: ' + f.a : f.c) + '">' + esc(f.e + ' ' + f.n) + '</li>';
        }).join('') + '</ul>' +
        '<p class="stage-note">' + g.note + '</p>' +
      '</div>';
    });
    $('stage-tables').innerHTML = html;
  }

  // ─────────── 렌더: 분유·모유량 계산기 ───────────
  function fmtRange(arr, unit) {
    return Number(arr[0]).toLocaleString('ko-KR') + '~' + Number(arr[1]).toLocaleString('ko-KR') + (unit || '');
  }

  function renderFeed() {
    var age = state.age;
    var st = feedStage(age);
    var w = parseFloat(state.weight);
    var hasW = state.weight !== '' && isFinite(w) && w > 0;

    $('feed-age').value = String(age);
    $('feed-stage-badge').textContent = st.label;

    $('feed-total').innerHTML = fmtRange(st.total) + '<small>mL</small>';
    var subParts = [];
    subParts.push('하루 <b>' + st.freq[0] + '~' + st.freq[1] + '회</b> · 1회 <b>' + fmtRange(st.per) + 'mL</b>');
    if (hasW && age <= 5) {
      var calc = Math.min(1000, Math.round(w * 150));
      subParts.push('체중 <b>' + w + 'kg</b> 기준 하루 약 <b>' + calc.toLocaleString('ko-KR') + ' mL</b>');
    }
    $('feed-sub').innerHTML = subParts.join(' · ');

    // 1회 수유량·횟수·이유식·간식
    $('r-per').innerHTML = fmtRange(st.per) + '<small>mL</small>';
    $('r-freq').innerHTML = st.freq[0] + '~' + st.freq[1] + '<small>회 / 하루</small>';
    if (st.meals > 0) {
      $('r-meals').innerHTML = st.meals + '회<small>1회 ' + fmtRange(st.mealAmt) + 'g</small>';
      $('r-texture').innerHTML = esc(st.texture) + '<small>이유식 형태</small>';
      $('r-snack').innerHTML = st.snack > 0 ? st.snack + '회' : '아직 없음';
      $('r-snack').innerHTML += '<small>하루 간식</small>';
    } else {
      $('r-meals').innerHTML = '아직 없음<small>모유·분유만</small>';
      $('r-texture').innerHTML = '—<small>이유식 시작 전</small>';
      $('r-snack').innerHTML = '—<small>하루 간식</small>';
    }

    // 체중 기준 안내
    var wNote;
    if (age <= 5) {
      if (hasW) {
        var f150 = Math.min(1000, Math.round(w * 150));
        wNote = '체중 공식: <b>' + w + 'kg × 150mL = ' + (w * 150 > 1000 ? '1,000mL(상한)' : f150.toLocaleString('ko-KR') + 'mL') + '</b> — 대한소아청소년과학회·미국소아과학회 일반 공식(최대 1,000mL). 아기마다 먹는 양 차이가 큽니다.';
      } else {
        wNote = '몸무게를 넣으면 <b>체중 × 150mL(최대 1,000mL)</b> 기준 하루 수유량도 함께 계산해 드립니다.';
      }
    } else {
      wNote = '6개월 이후에는 체중 공식보다 <b>아이의 식욕·이유식 양</b>에 맞춰 조절합니다. 질병관리청 기준 6~11개월 모유 평균 섭취량은 하루 약 600mL입니다.';
    }
    $('feed-weight-note').innerHTML = wNote;

    var modeNote = {
      breast: '<b>모유 수유:</b> mL를 정확히 계량할 수 없으니 하루 소변 기저귀 6회 이상, 체중 증가, 잘 노는 모습으로 충분한지 확인하시기 바랍니다. 모유는 원하는 만큼 2세까지 계속해도 좋습니다.',
      formula: '<b>분유 수유:</b> 제품 설명서의 농도대로 먹이기 직전에 타고, 먹다 남은 분유는 다시 먹이지 말고 버립니다. 수유 후에는 트림을 시킵니다.',
      mix: '<b>혼합 수유:</b> 모유를 먼저 물린 뒤 부족한 만큼 분유를 보충합니다. 분유 양은 아기 반응을 보며 천천히 늘립니다.'
    }[state.mode];
    $('feed-mode-note').innerHTML = (modeNote || '') + ' ' + (st.note ? '<br>' + esc(st.note) : '');

    // 맞춤법 보정: 분유/모유 라벨
    var kindLabel = state.mode === 'breast' ? '모유' : (state.mode === 'formula' ? '분유' : '모유+분유');
    $('feed-kind-label').textContent = kindLabel + ' 기준';

    // 참고 표
    var rows = STAGES.map(function (s) {
      var label = s.label.indexOf(' · ') !== -1 ? s.label.split(' · ')[0] : s.label;
      var now = (age >= s.min && age <= s.max) ? ' class="is-now"' : '';
      var feed = fmtRange(s.total);
      var per = fmtRange(s.per) + ' × ' + s.freq[0] + '~' + s.freq[1] + '회';
      var meal = s.meals > 0 ? s.meals + '회 · ' + fmtRange(s.mealAmt) + 'g' : '—';
      return '<tr' + now + '><td><b>' + esc(label) + '</b></td><td>' + feed + ' mL</td><td>' + per + '</td><td>' + meal + '</td></tr>';
    }).join('');
    $('feed-table-body').innerHTML = rows;
  }

  // ─────────── 탭 ───────────
  function setTab(tab) {
    state.tab = tab === 'feed' ? 'feed' : 'search';
    var tabs = document.querySelectorAll('.tab-btn');
    for (var i = 0; i < tabs.length; i++) {
      var on = tabs[i].getAttribute('data-tab') === state.tab;
      tabs[i].setAttribute('aria-selected', on ? 'true' : 'false');
      tabs[i].setAttribute('tabindex', on ? '0' : '-1');
    }
    $('panel-search').hidden = state.tab !== 'search';
    $('panel-feed').hidden = state.tab !== 'feed';
    persist();
  }

  function setAge(age) {
    age = Math.max(0, Math.min(24, Math.round(age)));
    state.age = age;
    $('age-range').value = String(age);
    $('age-num').textContent = String(age);
    var st = weanStage(age);
    $('age-stage').textContent = age < 4 ? '이유식 시작 전' : st.name + ' · ' + st.range;
    renderFoods();
    renderFeed();
    persist();
  }

  // ─────────── 이벤트 ───────────
  function bind() {
    // 탭
    var tabs = document.querySelectorAll('.tab-btn');
    for (var i = 0; i < tabs.length; i++) {
      tabs[i].addEventListener('click', function () { setTab(this.getAttribute('data-tab')); });
      tabs[i].addEventListener('keydown', function (e) {
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
          e.preventDefault();
          setTab(state.tab === 'search' ? 'feed' : 'search');
          var next = document.querySelector('.tab-btn[data-tab="' + state.tab + '"]');
          if (next) next.focus();
        }
      });
    }

    // 개월 수 슬라이더·버튼
    $('age-range').addEventListener('input', function () { setAge(parseInt(this.value, 10) || 0); });
    $('age-minus').addEventListener('click', function () { setAge(state.age - 1); });
    $('age-plus').addEventListener('click', function () { setAge(state.age + 1); });

    // 검색
    var qEl = $('food-q');
    qEl.addEventListener('input', function () {
      state.q = this.value;
      $('search-clear').hidden = !state.q;
      renderFoods();
    });
    $('search-clear').addEventListener('click', function () {
      state.q = '';
      qEl.value = '';
      this.hidden = true;
      renderFoods();
      qEl.focus();
    });

    // 인기 재료 칩
    var quick = document.querySelectorAll('.chip-quick');
    for (var k = 0; k < quick.length; k++) {
      quick[k].addEventListener('click', function () {
        state.q = this.getAttribute('data-q');
        qEl.value = state.q;
        $('search-clear').hidden = false;
        // 상태·분류 필터가 가리고 있지 않도록 초기화
        state.status = 'all'; state.cat = 'all'; state.allergenOnly = false;
        syncFilterUI();
        renderFoods();
        $('food-q').scrollIntoView({ block: 'center', behavior: 'smooth' });
      });
    }

    // 상태 필터 칩
    var stat = document.querySelectorAll('.chip-status');
    for (var s = 0; s < stat.length; s++) {
      stat[s].addEventListener('click', function () {
        state.status = this.getAttribute('data-status');
        syncFilterUI();
        renderFoods();
      });
    }

    // 분류·알레르기 토글
    $('food-cat').addEventListener('change', function () { state.cat = this.value; renderFoods(); });
    $('allergen-only').addEventListener('change', function () { state.allergenOnly = this.checked; renderFoods(); });

    // 초기화
    $('reset-filters').addEventListener('click', function () {
      state.q = ''; state.status = 'all'; state.cat = 'all'; state.allergenOnly = false;
      qEl.value = ''; $('search-clear').hidden = true;
      syncFilterUI();
      renderFoods();
      toast('검색·필터를 초기화했습니다');
    });

    // 빈 결과의 추천 칩
    document.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('.empty .chip-quick') : null;
      if (!b) return;
      state.q = b.getAttribute('data-q');
      qEl.value = state.q;
      $('search-clear').hidden = false;
      state.status = 'all'; state.cat = 'all'; state.allergenOnly = false;
      syncFilterUI();
      renderFoods();
    });

    // 계산기 입력
    $('feed-age').addEventListener('input', function () {
      var v = parseInt(this.value, 10);
      if (isFinite(v)) setAge(v);
    });
    $('feed-age').addEventListener('blur', function () {
      setAge(parseInt(this.value, 10) || 0);
    });
    $('weight').addEventListener('input', function () {
      state.weight = this.value.replace(',', '.');
      renderFeed();
      persist();
    });

    // 수유 방법
    var modes = document.querySelectorAll('.seg-btn[data-mode]');
    for (var m = 0; m < modes.length; m++) {
      modes[m].addEventListener('click', function () {
        state.mode = this.getAttribute('data-mode');
        for (var z = 0; z < modes.length; z++) modes[z].setAttribute('aria-pressed', modes[z] === this ? 'true' : 'false');
        renderFeed();
        persist();
      });
    }
  }

  function syncFilterUI() {
    var stat = document.querySelectorAll('.chip-status');
    for (var i = 0; i < stat.length; i++) {
      stat[i].setAttribute('aria-pressed', stat[i].getAttribute('data-status') === state.status ? 'true' : 'false');
    }
    $('food-cat').value = state.cat;
    $('allergen-only').checked = state.allergenOnly;
  }

  var toastTimer = null;
  function toast(msg) {
    var t = $('toast');
    t.textContent = msg;
    t.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('on'); }, 1800);
  }

  // ─────────── 시작 ───────────
  function init() {
    renderStageTables();
    bind();
    syncFilterUI();
    setAge(state.age);
    if (state.weight) $('weight').value = state.weight;
    var modes = document.querySelectorAll('.seg-btn[data-mode]');
    for (var i = 0; i < modes.length; i++) {
      modes[i].setAttribute('aria-pressed', modes[i].getAttribute('data-mode') === state.mode ? 'true' : 'false');
    }
    renderFeed();
    setTab(state.tab);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
