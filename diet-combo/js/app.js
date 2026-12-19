/* ==========================================================================
   🥗 다이어트 식단 꿀조합 + 기초대사량·BMI·물 섭취량 3초 체크 — 번제로
   1) 탭 1: 상황·목표 필터 + 1초 검색 → 식단 조합 카드(칼로리·단백질·탄단지 밸런스·꿀팁)
   2) 탭 2: 성별·나이·키·몸무게·활동량 → BMR(Mifflin-St Jeor)·TDEE·감량 목표 칼로리·BMI·물 섭취량
   모든 계산·저장은 브라우저 안에서만 처리합니다.
   ========================================================================== */
(function () {
  'use strict';

  var DATA = window.DIET_DATA || { situations: [], goals: [], combos: [] };
  var LS_KEY = 'bunzero.dietCombo.v1';

  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  var norm = function (s) { return String(s || '').toLowerCase().replace(/\s+/g, ''); };
  var fmt = function (n) { return Math.round(n).toLocaleString('ko-KR'); };
  var num = function (v) { var n = parseFloat(String(v).replace(/,/g, '')); return isFinite(n) ? n : NaN; };
  var clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };

  var ACT = {
    sedentary: { f: 1.2, label: '거의 앉아 있음 (사무직·운동 거의 X)' },
    light: { f: 1.375, label: '가벼운 활동 (주 1~3회 운동·가벼운 걷기)' },
    moderate: { f: 1.55, label: '보통 활동 (주 3~5회 운동)' },
    active: { f: 1.725, label: '활발한 활동 (주 6~7회 운동)' },
    very: { f: 1.9, label: '매우 활동적 (육체노동·하루 2회 운동)' }
  };

  var SIT_LABEL = {};
  DATA.situations.forEach(function (s) { SIT_LABEL[s.id] = s.emoji + ' ' + s.label; });
  var GOAL_LABEL = {};
  DATA.goals.forEach(function (g) { GOAL_LABEL[g.id] = g.emoji + ' ' + g.label; });

  // ─────────── 상태 ───────────
  var state = {
    tab: 'combo',
    sit: 'all', goal: 'all', q: '',
    gender: 'male', age: '30', height: '175', weight: '70', activity: 'moderate'
  };

  try {
    var saved = JSON.parse(localStorage.getItem(LS_KEY) || 'null');
    if (saved && typeof saved === 'object') {
      if (saved.tab === 'calc') state.tab = 'calc';
      if (saved.sit && SIT_LABEL[saved.sit]) state.sit = saved.sit;
      if (saved.goal && GOAL_LABEL[saved.goal]) state.goal = saved.goal;
      if (saved.gender === 'male' || saved.gender === 'female') state.gender = saved.gender;
      ['age', 'height', 'weight'].forEach(function (k) {
        if (typeof saved[k] === 'string' || typeof saved[k] === 'number') state[k] = String(saved[k]);
      });
      if (saved.activity && ACT[saved.activity]) state.activity = saved.activity;
    }
  } catch (e) { /* 저장값을 못 읽어도 기본값으로 동작 */ }

  function persist() {
    try {
      localStorage.setItem(LS_KEY, JSON.stringify({
        tab: state.tab, sit: state.sit, goal: state.goal,
        gender: state.gender, age: state.age, height: state.height, weight: state.weight, activity: state.activity
      }));
    } catch (e) { /* 저장 실패해도 화면은 그대로 */ }
  }

  // ─────────── 공통 UI: 탭 ───────────
  var tabBtns = Array.prototype.slice.call(document.querySelectorAll('.tabs .tab-btn'));

  function showTab(key, persistIt) {
    if (key !== 'calc') key = 'combo';
    state.tab = key;
    tabBtns.forEach(function (b) {
      var on = b.getAttribute('data-tab') === key;
      b.setAttribute('aria-selected', on ? 'true' : 'false');
      b.setAttribute('tabindex', on ? '0' : '-1');
    });
    var pc = $('panel-combo'), pk = $('panel-calc');
    if (pc) pc.hidden = key !== 'combo';
    if (pk) pk.hidden = key !== 'calc';
    if (persistIt !== false) persist();
    if (key === 'calc') calc();
  }

  tabBtns.forEach(function (b, i) {
    b.addEventListener('click', function () { showTab(b.getAttribute('data-tab')); });
    b.addEventListener('keydown', function (e) {
      var next = -1;
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = (i + 1) % tabBtns.length;
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = (i - 1 + tabBtns.length) % tabBtns.length;
      else if (e.key === 'Home') next = 0;
      else if (e.key === 'End') next = tabBtns.length - 1;
      if (next < 0) return;
      e.preventDefault();
      tabBtns[next].focus();
      showTab(tabBtns[next].getAttribute('data-tab'));
    });
  });

  // ─────────── 탭 1: 필터 칩 ───────────
  function buildChips(container, items, stateKey, extraClass) {
    if (!container) return;
    container.innerHTML = items.map(function (it) {
      var pressed = state[stateKey] === it.id ? 'true' : 'false';
      var label = it.emoji ? (it.emoji + ' ' + it.label) : it.label;
      return '<button type="button" class="chip ' + (extraClass || '') + '" data-val="' + esc(it.id) + '" aria-pressed="' + pressed + '">' + esc(label) + '</button>';
    }).join('');
    container.querySelectorAll('.chip').forEach(function (c) {
      c.addEventListener('click', function () {
        state[stateKey] = c.getAttribute('data-val');
        container.querySelectorAll('.chip').forEach(function (x) {
          x.setAttribute('aria-pressed', x === c ? 'true' : 'false');
        });
        renderCombos();
      });
    });
  }

  function syncChipPressed() {
    ['sit-chips', 'goal-chips'].forEach(function (id) {
      var box = $(id); if (!box) return;
      var key = id === 'sit-chips' ? 'sit' : 'goal';
      box.querySelectorAll('.chip').forEach(function (c) {
        c.setAttribute('aria-pressed', c.getAttribute('data-val') === state[key] ? 'true' : 'false');
      });
    });
  }

  // ─────────── 탭 1: 조합 렌더 ───────────
  function balanceInfo(c) {
    var pE = c.protein * 4, cE = c.carb * 4, fE = c.fat * 9;
    var total = pE + cE + fE || 1;
    var cp = Math.round(cE / total * 100);
    var pp = Math.round(pE / total * 100);
    var fp = Math.max(0, 100 - cp - pp);
    var label;
    if (pE / total >= 0.30) label = '고단백 밸런스';
    else if (fE / total <= 0.22) label = '저지방 밸런스';
    else if (cE / total <= 0.33) label = '저탄수 밸런스';
    else label = '균형 밸런스';
    return { cp: cp, pp: pp, fp: fp, label: label };
  }

  function comboMatches(c, q) {
    if (state.sit !== 'all' && c.sit !== state.sit) return false;
    if (state.goal !== 'all' && c.goals.indexOf(state.goal) < 0) return false;
    if (!q) return true;
    var hay = norm([c.title, c.menu.join(' '), c.why, c.tip, (c.kw || []).join(' '),
      SIT_LABEL[c.sit] || '', c.goals.map(function (g) { return GOAL_LABEL[g] || ''; }).join(' ')].join(' '));
    var tokens = q.split(/\s+/).filter(Boolean);
    for (var i = 0; i < tokens.length; i++) if (hay.indexOf(tokens[i]) < 0) return false;
    return true;
  }

  function comboHTML(c) {
    var b = balanceInfo(c);
    var goals = c.goals.map(function (g) {
      return '<span class="goal-badge">' + esc(GOAL_LABEL[g] || g) + '</span>';
    }).join('');
    var menu = c.menu.map(function (m) { return '<li>' + esc(m) + '</li>'; }).join('');
    return '' +
      '<article class="combo" data-id="' + esc(c.id) + '">' +
        '<div class="combo-top">' +
          '<span class="c-emoji" aria-hidden="true">' + esc(c.emoji) + '</span>' +
          '<div class="c-head">' +
            '<div class="c-badges">' +
              '<span class="sit-badge">' + esc(SIT_LABEL[c.sit] || c.sit) + '</span>' + goals +
              (c.hot ? '<span class="hot-badge">🔥 인기</span>' : '') +
            '</div>' +
            '<h3 class="c-title">' + esc(c.title) + '</h3>' +
          '</div>' +
          '<div class="c-kcal"><b>' + fmt(c.kcal) + '</b><small>kcal</small></div>' +
        '</div>' +
        '<ul class="c-menu">' + menu + '</ul>' +
        '<div class="macro">' +
          '<div class="macro-bar" role="img" aria-label="탄수 ' + b.cp + '%, 단백질 ' + b.pp + '%, 지방 ' + b.fp + '%">' +
            '<span class="m-carb" style="width:' + b.cp + '%"></span>' +
            '<span class="m-prot" style="width:' + b.pp + '%"></span>' +
            '<span class="m-fat" style="width:' + b.fp + '%"></span>' +
          '</div>' +
          '<div class="macro-legend">' +
            '<span><span class="dot dot-carb"></span>탄수 <b>' + c.carb + 'g</b> ' + b.cp + '%</span>' +
            '<span><span class="dot dot-prot"></span>단백질 <b>' + c.protein + 'g</b> ' + b.pp + '%</span>' +
            '<span><span class="dot dot-fat"></span>지방 <b>' + c.fat + 'g</b> ' + b.fp + '%</span>' +
            '<span class="balance-note">' + esc(b.label) + '</span>' +
          '</div>' +
        '</div>' +
        '<p class="c-why"><b>왜 살이 덜 찌나</b>' + esc(c.why) + '</p>' +
        '<p class="c-tip"><b>꿀팁</b> ' + esc(c.tip) + '</p>' +
      '</article>';
  }

  function filterSummary(tokens) {
    var parts = [];
    if (state.sit !== 'all') parts.push(SIT_LABEL[state.sit]);
    if (state.goal !== 'all') parts.push(GOAL_LABEL[state.goal]);
    if (state.q) parts.push('“' + state.q + '”');
    return parts.join(' · ');
  }

  function renderCombos() {
    var grid = $('combo-grid');
    if (!grid) return;
    var q = norm(state.q);
    var list = DATA.combos.filter(function (c) { return comboMatches(c, q); });
    grid.innerHTML = list.map(comboHTML).join('');
    var empty = $('combo-empty');
    if (empty) empty.hidden = list.length !== 0;
    var sum = $('combo-summary');
    if (sum) {
      var cond = filterSummary();
      sum.innerHTML = '조합 <b>' + DATA.combos.length + '개</b> 중 <b>' + list.length + '개</b>' +
        (cond ? ' · ' + esc(cond) : ' · 전체 보기') +
        ' <button type="button" class="reset-btn" id="combo-reset">필터 초기화</button>';
      var rb = $('combo-reset');
      if (rb) rb.addEventListener('click', resetFilters);
    }
    var clr = $('search-clear');
    if (clr) clr.hidden = !state.q;
  }

  function resetFilters() {
    state.sit = 'all'; state.goal = 'all'; state.q = '';
    var inp = $('combo-q'); if (inp) inp.value = '';
    syncChipPressed();
    renderCombos();
  }

  // ─────────── 탭 2: 계산기 ───────────
  function bmiInfo(bmi) {
    if (bmi < 18.5) return { cls: 'bb-under', name: '저체중', band: 'under', detailed: '저체중' };
    if (bmi < 23) return { cls: 'bb-normal', name: '정상', band: 'normal', detailed: '정상' };
    if (bmi < 25) return { cls: 'bb-pre', name: '비만 전단계', band: 'pre', detailed: '비만 전단계(과체중·위험체중)' };
    if (bmi < 30) return { cls: 'bb-obese', name: '1단계 비만', band: 'obese', detailed: '1단계 비만' };
    if (bmi < 35) return { cls: 'bb-obese', name: '2단계 비만', band: 'obese', detailed: '2단계 비만' };
    return { cls: 'bb-obese', name: '3단계 비만', band: 'obese', detailed: '3단계 비만(고도비만)' };
  }

  var lastResult = null;

  function calc() {
    if (!$('r-bmr')) return;
    var age = num(state.age), h = num(state.height), w = num(state.weight);
    var act = ACT[state.activity] || ACT.moderate;
    var ok = age >= 15 && age <= 100 && h >= 120 && h <= 230 && w >= 30 && w <= 250;

    var hint = $('calc-hint');
    var box = $('calc-result');
    if (!ok) {
      lastResult = null;
      if (box) box.hidden = true;
      if (hint) {
        hint.hidden = false;
        hint.innerHTML = '나이(15~100세) · 키(120~230cm) · 몸무게(30~250kg)를 입력하면 <b>기초대사량과 목표 칼로리, BMI, 물 섭취량</b>이 바로 계산됩니다.';
      }
      return;
    }
    if (hint) hint.hidden = true;
    if (box) box.hidden = false;

    var bmr = Math.round(10 * w + 6.25 * h - 5 * age + (state.gender === 'male' ? 5 : -161));
    var tdee = Math.round(bmr * act.f);
    var low = tdee - 500, high = tdee - 300;

    var warnEl = $('r-warn');
    var goalEl = $('r-goal');
    var goalNote = $('r-goal-note');
    var warnCls = '', warnHtml = '';
    var goalText;
    if (high < bmr) {
      goalText = fmt(bmr) + '~' + fmt(Math.round(bmr * 1.08));
      warnCls = 'warn-box';
      warnHtml = '<b>⚠️ 절식 경고</b> — 활동량이 적어 감량 여지가 거의 없습니다. TDEE−300(' + fmt(high) + 'kcal)도 기초대사량(' + fmt(bmr) + 'kcal)보다 낮습니다. 먼저 활동량을 늘리거나, 유지 칼로리(' + fmt(tdee) + 'kcal)부터 지켜 보시기 바랍니다.';
      goalNote.textContent = '기초대사량 미만은 먹지 않도록 잡았습니다.';
    } else if (low < bmr) {
      goalText = fmt(bmr) + '~' + fmt(high);
      warnCls = 'warn-box warn-soft';
      warnHtml = '<b>⚠️ 기초대사량 미만 절식 주의</b> — TDEE−500(' + fmt(low) + 'kcal)은 기초대사량(' + fmt(bmr) + 'kcal)보다 낮습니다. 기초대사량 미만으로 먹으면 근손실·요요·생리불순 위험이 커서, 목표를 <b>' + fmt(bmr) + '~' + fmt(high) + 'kcal</b>로 맞췄습니다.';
      goalNote.textContent = 'TDEE −300~500kcal (기초대사량 이상).';
    } else {
      goalText = fmt(low) + '~' + fmt(high);
      warnHtml = '';
      goalNote.textContent = 'TDEE −300~500kcal · 기초대사량 이상 유지.';
    }
    if (warnEl) {
      warnEl.className = warnCls || 'warn-box';
      warnEl.hidden = !warnHtml;
      warnEl.innerHTML = warnHtml;
    }
    $('r-bmr').textContent = fmt(bmr);
    $('r-tdee').textContent = fmt(tdee);
    goalEl.textContent = goalText;

    var pace = $('r-pace');
    if (pace) {
      pace.innerHTML = (high >= bmr)
        ? '이대로면 <b>주 약 0.3~0.5kg · 한 달 약 1.5~2kg</b> 감량 페이스입니다. (지방 1kg ≈ 7,700kcal)'
        : '활동량을 늘려 소비를 키우는 것이 먼저입니다.';
    }
    if (age < 18) {
      pace.innerHTML += '<br>18세 미만은 성인용 공식이라 참고만 하고, 성장기에는 전문가와 상의하시기 바랍니다.';
    }

    var bmi = w / Math.pow(h / 100, 2);
    var bmiR = Math.round(bmi * 10) / 10;
    var info = bmiInfo(bmi);
    $('r-bmi').textContent = bmiR.toFixed(1);
    var badge = $('r-bmi-badge');
    badge.textContent = info.name;
    badge.className = 'bmi-badge ' + info.cls;
    var marker = $('bmi-marker');
    if (marker) marker.style.left = clamp((bmi - 15) / 25 * 100, 0, 100) + '%';
    var m2 = Math.pow(h / 100, 2);
    var lo = 18.5 * m2, hi = 22.9 * m2;
    $('r-bmi-note').innerHTML = '이 키의 정상 체중은 <b>' + lo.toFixed(1) + '~' + hi.toFixed(1) + 'kg</b> (BMI 18.5~22.9). ' +
      (bmi >= 25 ? '25 이상은 비만 — ' : (bmi >= 23 ? '23~24.9는 비만 전단계 — ' : '')) +
      '대한비만학회 2022 기준.';

    var wl = Math.round(w * 30), wh = Math.round(w * 35);
    $('r-water').textContent = fmt(wl) + '~' + fmt(wh);
    var mid = (wl + wh) / 2;
    var bottles = Math.round(mid / 500);
    $('r-bottles').textContent = bottles + '병';
    $('r-bottles-range').textContent = '500mL 기준 ' + (wl / 500).toFixed(1) + '~' + (wh / 500).toFixed(1) + '병';
    var wb = $('water-bottles');
    if (wb) {
      var n = clamp(bottles, 1, 10);
      var html = '';
      for (var i = 0; i < n; i++) html += '<span class="' + (i < bottles ? 'on' : '') + '" aria-hidden="true">💧</span>';
      wb.innerHTML = html;
    }

    lastResult = {
      bmr: bmr, tdee: tdee, goalText: goalText, bmi: bmiR, bmiName: info.detailed,
      waterLow: wl, waterHigh: wh, bottles: bottles, gender: state.gender, age: age, height: h, weight: w, act: act.label
    };
  }

  function copyResult() {
    if (!lastResult) return;
    var r = lastResult;
    var txt = '[번제로 — 기초대사량·BMI·물 섭취량 3초 체크]\n' +
      '성별 ' + (r.gender === 'male' ? '남성' : '여성') + ' · 만 ' + r.age + '세 · ' + r.height + 'cm · ' + r.weight + 'kg · ' + r.act + '\n' +
      '· 기초대사량(BMR): ' + fmt(r.bmr) + ' kcal\n' +
      '· 하루 유지 칼로리(TDEE): ' + fmt(r.tdee) + ' kcal\n' +
      '· 감량 목표 칼로리: ' + r.goalText + ' kcal\n' +
      '· BMI: ' + r.bmi.toFixed(1) + ' (' + r.bmiName + ')\n' +
      '· 하루 물 섭취량: ' + fmt(r.waterLow) + '~' + fmt(r.waterHigh) + ' mL (500mL 생수 약 ' + r.bottles + '병)';
    var done = function () { toast('결과를 복사했습니다 📋'); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).then(done, function () { fallbackCopy(txt, done); });
    } else fallbackCopy(txt, done);
  }

  function fallbackCopy(txt, done) {
    try {
      var ta = document.createElement('textarea');
      ta.value = txt; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      document.execCommand('copy'); document.body.removeChild(ta);
      done();
    } catch (e) { toast('복사가 안 되면 화면의 숫자를 직접 적어 주시기 바랍니다'); }
  }

  var toastTimer = null;
  function toast(msg) {
    var t = $('toast'); if (!t) return;
    t.textContent = msg; t.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('on'); }, 1900);
  }

  // ─────────── 계산기 입력 바인딩 ───────────
  function bindCalc() {
    var genderBtns = Array.prototype.slice.call(document.querySelectorAll('[data-gender]'));
    genderBtns.forEach(function (b) {
      b.addEventListener('click', function () {
        state.gender = b.getAttribute('data-gender');
        genderBtns.forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
        persist(); calc();
      });
    });
    ['age', 'height', 'weight'].forEach(function (k) {
      var el = $(k);
      if (!el) return;
      el.value = state[k];
      el.addEventListener('input', function () { state[k] = el.value; persist(); calc(); });
      el.addEventListener('blur', function () { state[k] = el.value; persist(); });
    });
    var sel = $('activity');
    if (sel) {
      sel.value = state.activity;
      sel.addEventListener('change', function () { state.activity = sel.value; persist(); calc(); });
    }
    var ex = $('example-fill');
    if (ex) ex.addEventListener('click', function () {
      state.gender = 'male'; state.age = '30'; state.height = '175'; state.weight = '70'; state.activity = 'moderate';
      document.querySelectorAll('[data-gender]').forEach(function (x) {
        x.setAttribute('aria-pressed', x.getAttribute('data-gender') === 'male' ? 'true' : 'false');
      });
      $('age').value = '30'; $('height').value = '175'; $('weight').value = '70'; $('activity').value = 'moderate';
      persist(); calc();
    });
    genderBtns.forEach(function (x) {
      x.setAttribute('aria-pressed', x.getAttribute('data-gender') === state.gender ? 'true' : 'false');
    });
    var cp = $('copy-result');
    if (cp) cp.addEventListener('click', copyResult);
  }

  // ─────────── 초기화 ───────────
  function init() {
    buildChips($('sit-chips'), DATA.situations, 'sit', 'chip-sit');
    buildChips($('goal-chips'), DATA.goals, 'goal', 'chip-goal');

    var q = $('combo-q'), clr = $('search-clear');
    if (q) {
      q.addEventListener('input', function () {
        state.q = q.value;
        renderCombos();
      });
      q.addEventListener('keydown', function (e) { if (e.key === 'Enter') e.preventDefault(); });
    }
    if (clr) clr.addEventListener('click', function () {
      state.q = ''; if (q) { q.value = ''; q.focus(); } renderCombos();
    });
    document.querySelectorAll('.chip-quick').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.q = btn.getAttribute('data-q') || '';
        if (q) q.value = state.q;
        renderCombos();
        var sum = $('combo-summary');
        if (sum && sum.scrollIntoView) sum.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    });
    var er = $('empty-reset');
    if (er) er.addEventListener('click', resetFilters);

    bindCalc();
    renderCombos();
    var startTab = (location.hash === '#calc') ? 'calc' : state.tab;
    showTab(startTab, false);
    calc();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
