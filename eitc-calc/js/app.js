/* ==========================================================================
   💸 근로·자녀장려금 자가진단 · 예상액 계산기 — 번제로 (번거로움 ZERO)
   2026~2027년 국세청 기준 · 모든 계산은 브라우저 안에서만 (서버 전송 0)
   - 저장: localStorage 'bunzero.eitcCalc.v1' (이 기기에만)
   - 근거: 조세특례제한법 제100조의3·제100조의5·제100조의6·제100조의7·제100조의8
           제100조의28·제100조의29 · 시행령 별표 11·11의2
   ========================================================================== */
(function () {
  'use strict';

  /* ---------- 기준값 (2026-12-19 확인) ---------- */
  var STORE_KEY = 'bunzero.eitcCalc.v1';
  var ASSET_LIMIT = 240000000;   // 재산 합계 2.4억 원 미만
  var ASSET_CUT = 170000000;     // 1.7억 원 이상 → 50% 감액
  var CTC_LIMIT = 70000000;      // 자녀장려금 총소득 7,000만 원 미만
  var CTC_MAX = 1000000;         // 부양자녀 1인당 최대 100만 원
  var CTC_MIN = 506000;          // 산정표 마지막 구간 506,000원

  /* 근로장려금 가구별 기준 — 조세특례제한법 제100조의5 ① (단위: 원) */
  var EITC = {
    2026: { /* 2025·2026년 귀속 현행 */
      single: { name: '단독가구', short: '단독', limit: 22000000, max: 1650000, incEnd: 4000000, flatEnd: 9000000 },
      one:    { name: '홑벌이 가구', short: '홑벌이', limit: 32000000, max: 2850000, incEnd: 7000000, flatEnd: 14000000 },
      dual:   { name: '맞벌이 가구', short: '맞벌이', limit: 44000000, max: 3300000, incEnd: 8000000, flatEnd: 17000000 }
    },
    2027: { /* 2027년 귀속 확대 (2026.12.2 국회 통과) */
      single: { name: '단독가구', short: '단독', limit: 26000000, max: 1800000, incEnd: 4000000, flatEnd: 9000000 },
      one:    { name: '홑벌이 가구', short: '홑벌이', limit: 37000000, max: 3100000, incEnd: 7000000, flatEnd: 14000000 },
      dual:   { name: '맞벌이 가구', short: '맞벌이', limit: 52000000, max: 3600000, incEnd: 8000000, flatEnd: 18000000 }
    }
  };
  /* 자녀장려금 1인당 100만 원 구간 끝 — 제100조의29 ① */
  var CTC_FLAT_END = { one: 21000000, dual: 25000000 };

  /* ---------- 기본값 (예시) ---------- */
  var DEFAULTS = {
    year: 2026, hh: 'one', gross: 20000000, extra: 0,
    asset: 50000000, children: 1, timing: 'regular',
    exProf: false, exHighWage: false, exForeign: false
  };
  var S = copyDefaults();

  /* ---------- 신청 기간 창(창구) — 2026~2028 ---------- */
  var WINDOWS = [
    { start: '2026-03-01', end: '2026-03-16', label: '2025년 귀속 하반기분 반기 신청', note: '근로소득만 있는 가구 · 6월 정산 지급' },
    { start: '2026-05-01', end: '2026-06-01', label: '2025년 귀속 정기 신청', note: '연간 소득 기준 · 100% 지급' },
    { start: '2026-06-02', end: '2026-12-01', label: '2025년 귀속 기한 후 신청', note: '정기 놓친 경우 · 95% 지급' },
    { start: '2026-09-01', end: '2026-09-15', label: '2026년 귀속 상반기분 반기 신청', note: '근로소득만 있는 가구 · 12월 지급(35%)' },
    { start: '2027-03-01', end: '2027-03-15', label: '2026년 귀속 하반기분 반기 신청', note: '근로소득만 있는 가구 · 6월 정산 지급' },
    { start: '2027-05-01', end: '2027-05-31', label: '2026년 귀속 정기 신청', note: '연간 소득 기준 · 9월 지급(100%)' },
    { start: '2027-06-02', end: '2027-11-30', label: '2026년 귀속 기한 후 신청', note: '정기 놓친 경우 · 95% 지급' },
    { start: '2027-09-01', end: '2027-09-15', label: '2027년 귀속 상반기분 반기 신청', note: '확대 기준 첫 반기 신청 · 근로소득만 · 12월 지급(35%)' },
    { start: '2028-03-01', end: '2028-03-15', label: '2027년 귀속 하반기분 반기 신청', note: '확대 기준 · 근로소득만 있는 가구 · 6월 정산' },
    { start: '2028-05-01', end: '2028-05-31', label: '2027년 귀속 정기 신청', note: '확대 기준 · 연간 소득 · 9월 지급(100%)' },
    { start: '2028-06-02', end: '2028-11-30', label: '2027년 귀속 기한 후 신청', note: '확대 기준 · 정기 놓친 경우 · 95% 지급' }
  ];

  /* ---------- 도우미 ---------- */
  function $(id) { return document.getElementById(id); }
  function $$(sel) { return Array.prototype.slice.call(document.querySelectorAll(sel)); }
  function copyDefaults() {
    var o = {};
    Object.keys(DEFAULTS).forEach(function (k) { o[k] = DEFAULTS[k]; });
    return o;
  }
  function fmt(n) {
    n = Math.round(Number(n) || 0);
    return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }
  function won(n) { return fmt(n) + '원'; }
  function man(n) { // 만 원 단위 짧은 표기 (예: 3,200만 원)
    var v = Math.round(Number(n) / 10000 * 100) / 100;
    return fmt(v) + '만 원';
  }
  function parseNum(v) { return Number(String(v == null ? '' : v).replace(/[^\d]/g, '')) || 0; }
  function floor10(n) { return Math.floor((Number(n) || 0) / 10 + 1e-7) * 10; }
  function floor1000(n) { return Math.floor((Number(n) || 0) / 1000 + 1e-7) * 1000; }
  function clamp(n, a, b) { return Math.max(a, Math.min(b, n)); }

  function koAmount(value) {
    var n = Math.floor(Math.abs(Number(value) || 0));
    if (n === 0) return '영 원';
    var digits = ['', '일', '이', '삼', '사', '오', '육', '칠', '팔', '구'];
    var small = ['', '십', '백', '천'];
    var big = ['', '만', '억', '조'];
    var out = '';
    var gi = 0;
    while (n > 0 && gi < 4) {
      var group = n % 10000;
      if (group > 0) {
        var s = '';
        for (var i = 3; i >= 0; i--) {
          var div = Math.pow(10, i);
          var d = Math.floor(group / div) % 10;
          if (d === 0) continue;
          if (d === 1 && i > 0) s += small[i];
          else s += digits[d] + small[i];
        }
        out = s + big[gi] + (out ? ' ' + out : '');
      }
      n = Math.floor(n / 10000);
      gi++;
    }
    return out.trim() + ' 원';
  }

  var toastTimer = null;
  function toast(msg) {
    var el = $('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('is-show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('is-show'); }, 2600);
  }

  function copyText(text, okMsg) {
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.select();
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      document.body.removeChild(ta);
      toast(ok ? (okMsg || '복사했습니다!') : '복사가 안 됐습니다. 길게 눌러 복사하시기 바랍니다.');
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { toast(okMsg || '복사했습니다!'); }, fallback);
    } else fallback();
  }

  /* ---------- 날짜 (UTC 기준) ---------- */
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function isoOf(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  var NOW = new Date();
  var TODAY = new Date(NOW.getFullYear(), NOW.getMonth(), NOW.getDate());
  var TODAY_ISO = isoOf(TODAY);
  var WK = '일월화수목금토';
  function fmtDateKo(d) { return d.getFullYear() + '년 ' + (d.getMonth() + 1) + '월 ' + d.getDate() + '일 (' + WK.charAt(d.getDay()) + ')'; }

  function currentAndUpcomingWindows() {
    var cur = null, up = [];
    for (var i = 0; i < WINDOWS.length; i++) {
      var w = WINDOWS[i];
      if (TODAY_ISO >= w.start && TODAY_ISO <= w.end) cur = w;
      else if (w.start > TODAY_ISO) up.push(w);
    }
    return { cur: cur, upcoming: up };
  }
  function shortDate(iso) { var p = iso.split('-'); return (+p[0]) + '.' + (+p[1]) + '.' + (+p[2]); }
  function shortRange(w) {
    var a = w.start.split('-'), b = w.end.split('-');
    var s = (+a[0]) + '.' + (+a[1]) + '.' + (+a[2]);
    var e = (a[0] === b[0] ? '' : (+b[0]) + '.') + (+b[1]) + '.' + (+b[2]);
    return s + '~' + e;
  }
  function windowText(w) { return w.label + ' (' + shortRange(w) + ') — ' + w.note; }

  /* ---------- 저장 ---------- */
  function save() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(S)); } catch (e) { /* 저장소 막힘 무시 */ }
  }
  function load() {
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (!raw) return;
      var o = JSON.parse(raw);
      if (!o || typeof o !== 'object') return;
      var d = copyDefaults();
      if (o.year === 2026 || o.year === 2027) d.year = o.year;
      if (o.hh === 'single' || o.hh === 'one' || o.hh === 'dual') d.hh = o.hh;
      if (o.timing === 'regular' || o.timing === 'semi' || o.timing === 'late') d.timing = o.timing;
      ['gross', 'extra', 'asset'].forEach(function (k) {
        if (typeof o[k] === 'number' && isFinite(o[k]) && o[k] >= 0) d[k] = Math.min(Math.floor(o[k]), 9999999999999);
      });
      if (typeof o.children === 'number' && isFinite(o.children)) d.children = clamp(Math.floor(o.children), 0, 8);
      ['exProf', 'exHighWage', 'exForeign'].forEach(function (k) { if (typeof o[k] === 'boolean') d[k] = o[k]; });
      S = d;
    } catch (e) { /* 손상된 저장값은 기본값으로 */ }
  }

  /* ---------- 계산 ---------- */
  function calcEitc(gross, asset, timing, hh, year) {
    var T = EITC[year][hh];
    var res = { T: T, eligible: true, reason: '', seg: '', base: 0, afterProp: 0, afterLate: 0, amt: 0, minNote: '' };
    if (S.exProf) { res.eligible = false; res.reason = 'exprof'; return res; }
    if (S.exForeign) { res.eligible = false; res.reason = 'foreign'; return res; }
    if (asset >= ASSET_LIMIT) { res.eligible = false; res.reason = 'asset'; return res; }
    if (gross <= 0) { res.eligible = false; res.reason = 'noincome'; return res; }
    if (S.exHighWage) { res.eligible = false; res.reason = 'highwage'; return res; }

    var seg, base;
    if (gross < T.incEnd) { seg = 'inc'; base = gross * T.max / T.incEnd; }
    else if (gross < T.flatEnd) { seg = 'flat'; base = T.max; }
    else { seg = 'dec'; base = T.max - (gross - T.flatEnd) * T.max / (T.limit - T.flatEnd); }
    base = Math.max(0, floor10(base));
    var afterProp = (asset >= ASSET_CUT) ? floor10(base * 0.5) : base;
    var afterLate = (timing === 'late') ? floor10(afterProp * 0.95) : afterProp;
    var amt = afterLate, minNote = '';
    if (amt < 15000) { amt = 0; minNote = 'zero'; }
    else if (seg === 'inc' && amt < 100000) { amt = 100000; minNote = 'min10'; }
    else if (seg === 'dec' && amt < 30000) { amt = 30000; minNote = 'min3'; }
    res.seg = seg; res.base = base; res.afterProp = afterProp; res.afterLate = afterLate; res.amt = amt; res.minNote = minNote;
    return res;
  }

  function calcCtc(gross, totalIncome, asset, timing, hh, children) {
    var res = { eligible: true, reason: '', per: 0, base: 0, afterProp: 0, afterLate: 0, amt: 0, flatEnd: 0 };
    if (children <= 0) { res.eligible = false; res.reason = 'nochild'; return res; }
    if (hh === 'single') { res.eligible = false; res.reason = 'single'; return res; }
    if (S.exProf) { res.eligible = false; res.reason = 'exprof'; return res; }
    if (S.exForeign) { res.eligible = false; res.reason = 'foreign'; return res; }
    if (asset >= ASSET_LIMIT) { res.eligible = false; res.reason = 'asset'; return res; }
    if (gross <= 0) { res.eligible = false; res.reason = 'noincome'; return res; }
    if (totalIncome >= CTC_LIMIT) { res.eligible = false; res.reason = 'ctcincome'; return res; }

    var flatEnd = CTC_FLAT_END[hh];
    var per;
    if (gross < flatEnd) per = CTC_MAX;
    else per = Math.max(CTC_MIN, floor1000(CTC_MAX - (gross - flatEnd) * 500000 / (CTC_LIMIT - flatEnd)));
    var base = per * children;
    var afterProp = (asset >= ASSET_CUT) ? floor10(base * 0.5) : base;
    var afterLate = (timing === 'late') ? floor10(afterProp * 0.95) : afterProp;
    res.flatEnd = flatEnd; res.per = per; res.base = base; res.afterProp = afterProp; res.afterLate = afterLate; res.amt = afterLate;
    return res;
  }

  function calcAll() {
    var hh = S.hh, year = S.year;
    var T = EITC[year][hh];
    var totalIncome = S.gross + S.extra;
    var e = calcEitc(S.gross, S.asset, S.timing, hh, year);
    var c = calcCtc(S.gross, totalIncome, S.asset, S.timing, hh, S.children);
    return {
      year: year, hh: hh, T: T,
      gross: S.gross, extra: S.extra, totalIncome: totalIncome, asset: S.asset,
      children: S.children, timing: S.timing,
      assetCut: S.asset >= ASSET_CUT && S.asset < ASSET_LIMIT,
      assetFail: S.asset >= ASSET_LIMIT,
      incomePass: totalIncome < T.limit,
      ctcIncomePass: totalIncome < CTC_LIMIT,
      eitc: e, ctc: c,
      total: (e.amt || 0) + (c.amt || 0)
    };
  }

  function segName(seg) { return seg === 'inc' ? '점증' : (seg === 'flat' ? '평탄' : '점감'); }
  function segRange(T, seg) {
    if (seg === 'inc') return '0 ~ ' + man(T.incEnd) + ' 미만';
    if (seg === 'flat') return man(T.incEnd) + ' ~ ' + man(T.flatEnd) + ' 미만';
    return man(T.flatEnd) + ' ~ ' + man(T.limit) + ' 미만';
  }

  /* ---------- 탭 ---------- */
  var tabs = $$('.mode-tab');
  var panels = { calc: $('panel-calc'), apply: $('panel-apply'), guide: $('panel-guide') };
  function showTab(key, sync) {
    if (!panels[key]) key = 'calc';
    tabs.forEach(function (t) {
      var on = t.getAttribute('data-tab') === key;
      t.setAttribute('aria-selected', on ? 'true' : 'false');
      t.setAttribute('tabindex', on ? '0' : '-1');
    });
    Object.keys(panels).forEach(function (k) {
      if (!panels[k]) return;
      if (k === key) panels[k].removeAttribute('hidden');
      else panels[k].setAttribute('hidden', '');
    });
    if (sync && window.history && history.replaceState) {
      try {
        history.replaceState(null, '', location.pathname + location.search + (key === 'calc' ? '' : '#' + key));
      } catch (e) { /* 주소를 못 바꿔도 탭은 그대로 */ }
    }
  }
  function tabFromUrl() {
    var h = (location.hash || '').replace(/^#/, '').toLowerCase();
    if (panels[h]) return h;
    var m = /[?&]tab=([a-z]+)/.exec(location.search || '');
    if (m && panels[m[1]]) return m[1];
    return 'calc';
  }
  tabs.forEach(function (t, i) {
    t.addEventListener('click', function () { showTab(t.getAttribute('data-tab'), true); });
    t.addEventListener('keydown', function (e) {
      var next = -1;
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = (i + 1) % tabs.length;
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = (i - 1 + tabs.length) % tabs.length;
      else if (e.key === 'Home') next = 0;
      else if (e.key === 'End') next = tabs.length - 1;
      if (next < 0) return;
      e.preventDefault();
      tabs[next].focus();
      showTab(tabs[next].getAttribute('data-tab'), true);
    });
  });

  /* ---------- 입력 연결 도우미 ---------- */
  function bindAmt(id, setter) {
    var el = $(id);
    if (!el) return;
    el.addEventListener('input', function () {
      var n = Math.min(parseNum(el.value), 9999999999999);
      setter(n);
      el.value = n ? fmt(n) : '';
      save(); render();
    });
    el.addEventListener('blur', function () {
      el.value = fmt(parseNum(el.value));
    });
  }
  function bindSeg(attr, onPick) {
    var btns = $$('.seg-btn[' + attr + ']');
    btns.forEach(function (b) {
      b.addEventListener('click', function () {
        btns.forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
        onPick(b.getAttribute(attr), b);
        save(); render();
      });
    });
  }
  function pressGroup(attr, value) {
    $$('.seg-btn[' + attr + ']').forEach(function (b) {
      b.setAttribute('aria-pressed', b.getAttribute(attr) === String(value) ? 'true' : 'false');
    });
  }
  /* 칩(빠른 선택) */
  function bindChips() {
    $$('.chip[data-set]').forEach(function (chip) {
      chip.addEventListener('click', function () {
        var el = $(chip.getAttribute('data-set'));
        if (!el) return;
        var v = Number(chip.getAttribute('data-val')) || 0;
        el.value = fmt(v);
        try { el.dispatchEvent(new Event('input', { bubbles: true })); } catch (e) { /* 구형 브라우저 */ }
      });
    });
  }

  /* ---------- 가구 유형 찾기 (2~3문항) ---------- */
  var HHQ = { spouse: null, spouseInc: null, dep: null };
  function syncHhFinder() {
    var spouseYes = $('hhq-spouse-yes'), spouseNone = $('hhq-spouse-none');
    if (spouseYes) spouseYes.hidden = !(HHQ.spouse === 'yes');
    if (spouseNone) spouseNone.hidden = !(HHQ.spouse === 'none');
    var out = $('hhq-result');
    if (!out) return;
    if (HHQ.spouse === 'none' && HHQ.dep) {
      var hh1 = HHQ.dep === 'yes' ? 'one' : 'single';
      setHh(hh1, true);
      out.innerHTML = hh1 === 'one'
        ? '→ 배우자 없이 부양자녀·70세 이상 직계존속이 있으면 <b>홑벌이 가구</b>입니다.'
        : '→ 배우자·부양자녀·70세 이상 직계존속이 모두 없으면 <b>단독가구</b>입니다.';
    } else if (HHQ.spouse === 'yes' && HHQ.spouseInc) {
      var hh2 = HHQ.spouseInc === 'high' ? 'dual' : 'one';
      setHh(hh2, true);
      out.innerHTML = hh2 === 'dual'
        ? '→ 부부 각각의 총급여액 등이 300만 원 이상이면 <b>맞벌이 가구</b>입니다.'
        : '→ 배우자의 총급여액 등이 300만 원 미만이면 <b>홑벌이 가구</b>입니다.';
    } else {
      out.innerHTML = '';
    }
  }
  function setHh(hh, fromFinder) {
    S.hh = hh;
    pressGroup('data-hh', hh);
    save();
    if (!fromFinder) render();
  }
  function bindHhFinder() {
    $$('.chip[data-hhq]').forEach(function (chip) {
      chip.addEventListener('click', function () {
        var q = chip.getAttribute('data-hhq'), v = chip.getAttribute('data-v');
        HHQ[q] = v;
        $$('.chip[data-hhq="' + q + '"]').forEach(function (x) {
          x.setAttribute('aria-pressed', x === chip ? 'true' : 'false');
        });
        if (q === 'spouse') {
          HHQ.spouseInc = null; HHQ.dep = null;
          $$('.chip[data-hhq="spouseInc"], .chip[data-hhq="dep"]').forEach(function (x) { x.setAttribute('aria-pressed', 'false'); });
        }
        syncHhFinder();
        render();
      });
    });
  }

  /* ---------- 사업소득 조정률 환산 ---------- */
  function convValue() {
    var rate = Number($('conv-rate') ? $('conv-rate').value : 30) || 30;
    var amt = parseNum($('conv-amt') ? $('conv-amt').value : 0);
    return { rate: rate, amt: amt, out: Math.floor(amt * rate / 100) };
  }
  function renderConv() {
    var c = convValue();
    var out = $('conv-out');
    if (!out) return;
    if (!c.amt) { out.innerHTML = '총수입금액을 넣으면 조정률을 곱한 총급여액 등이 나옵니다.'; return; }
    out.innerHTML = '환산한 사업소득의 총급여액 등: <b>' + won(c.out) + '</b> (' + won(c.amt) + ' × ' + c.rate + '%) '
      + '<button type="button" class="chip" id="conv-apply" style="margin-left:4px">이 금액을 총급여액 등에 넣기</button>';
  }

  /* ---------- 결과 렌더 ---------- */
  function syncSegLabels(year) {
    var T = EITC[year];
    ['single', 'one', 'dual'].forEach(function (k) {
      var el = $('hh-sub-' + k);
      if (el) el.textContent = '기준 ' + fmt(T[k].limit / 10000) + '만 · 최대 ' + fmt(T[k].max / 10000) + '만';
    });
  }

  function render() {
    var R = calcAll();
    var year = R.year, hh = R.hh, T = R.T;

    /* 한글 금액 */
    var krMap = { 'in-gross': R.gross, 'in-extra': R.extra, 'in-asset': R.asset };
    Object.keys(krMap).forEach(function (id) {
      var el = $(id + '-kr');
      if (el) el.textContent = krMap[id] ? koAmount(krMap[id]) : (id === 'in-extra' ? '0원 (없음)' : '');
    });

    /* 연도별 라벨 */
    syncSegLabels(year);
    var yearNote = $('year-note');
    if (yearNote) {
      yearNote.innerHTML = year === 2027
        ? '<b>2027년 귀속(2028년 신청)</b>은 2026.12.2 국회 통과 확대 기준입니다 — 단독 2,600만·180만 / 홑벌이 3,700만·310만 / 맞벌이 5,200만·360만. 세부 산정표(시행령 별표)는 개정 전이라 <b>예상치</b>입니다.'
        : '<b>2026년 귀속(2027년 신청)</b>은 지금 신청할 수 있는 <b>현행 기준</b>입니다. 2025년 귀속(2026년 신청)도 같은 기준을 썼습니다.';
    }
    var yearBadge = $('res-year-badge');
    if (yearBadge) yearBadge.textContent = year === 2027 ? '2027년 귀속 · 확대(예상)' : '2026년 귀속 · 현행';
    var resBadge = $('res-badge');
    if (resBadge) resBadge.textContent = T.name + ' · ' + year + '년 귀속';

    /* 가구 유형 설명 */
    var hhNote = $('hh-note');
    if (hhNote) {
      var desc = {
        single: '배우자·18세 미만 부양자녀·70세 이상 직계존속이 모두 없는 가구',
        one: '배우자 총급여액 등 300만 원 미만이거나, 배우자 없이 부양자녀·70세 이상 직계존속이 있는 가구',
        dual: '신청인과 배우자 각각의 총급여액 등이 300만 원 이상인 가구'
      }[hh];
      hhNote.innerHTML = '<b>' + T.name + '</b> = ' + desc + ' · 총소득 기준 <b>' + fmt(T.limit / 10000) + '만 원 미만</b> · 최대 <b>' + fmt(T.max / 10000) + '만 원</b>';
    }

    /* 소득 안내 */
    var inHint = $('in-hint');
    if (inHint) {
      var diff = T.limit - R.totalIncome;
      var extraTxt = R.extra > 0 ? ' (총급여액 등 ' + won(R.gross) + ' + 그 밖의 소득 ' + won(R.extra) + ')' : '';
      if (R.totalIncome < T.limit) {
        inHint.innerHTML = '총소득 <b>' + won(R.totalIncome) + '</b>' + extraTxt + ' — ' + T.name + ' 기준 ' + fmt(T.limit / 10000) + '만 원보다 <b>' + won(diff) + ' 여유</b> ✓';
      } else {
        inHint.innerHTML = '총소득 <b>' + won(R.totalIncome) + '</b>' + extraTxt + ' — ' + T.name + ' 기준 ' + fmt(T.limit / 10000) + '만 원을 <b>' + won(-diff) + ' 초과</b>해 근로장려금 대상이 아닙니다' + (R.totalIncome < CTC_LIMIT ? ' (자녀장려금은 총소득 7,000만 원 미만이라 가능)' : '') + '.';
      }
    }

    renderConv();

    /* ── 요약 카드 ── */
    var e = R.eitc, c = R.ctc;
    var eAmtEl = $('eitc-amt'), cAmtEl = $('ctc-amt');
    var eSub = $('eitc-sub'), cSub = $('ctc-sub');
    var eEm = $('eitc-em'), cEm = $('ctc-em');
    var cardE = $('card-eitc'), cardC = $('card-ctc');

    if (eAmtEl) eAmtEl.textContent = won(e.amt || 0);
    if (cAmtEl) cAmtEl.textContent = won(c.amt || 0);
    cardE.classList.toggle('is-zero', !e.amt);
    cardC.classList.toggle('is-zero', !c.amt);

    if (eSub) eSub.textContent = e.eligible ? (segName(e.seg) + ' 구간 · ' + segRange(T, e.seg)) : '대상 아님';
    if (eEm) eEm.textContent = e.eligible ? (e.amt === T.max ? '최대 지급액' : '재산·기한 감액 반영 후') : '';
    if (cSub) cSub.textContent = c.eligible ? ('부양자녀 ' + R.children + '명 × 1인당 ' + won(c.per)) : '대상 아님';
    if (cEm) cEm.textContent = c.eligible ? (c.per === CTC_MAX ? '1인당 최대 100만 원' : '총급여액 등에 따라 일부 감액') : '';

    /* ── Hero ── */
    var hero = $('res-hero');
    hero.classList.remove('is-ok', 'is-fail', 'is-caution');
    var statusEl = $('res-status'), totalEl = $('res-total'), totalKr = $('res-total-kr');
    var reasonEl = $('res-reason'), oneline = $('res-oneline');
    var reasons = [];
    var failish = [];

    if (R.total > 0) {
      if (!e.amt && c.amt) {
        hero.classList.add('is-caution');
        statusEl.textContent = '자녀장려금은 받을 수 있습니다';
      } else {
        hero.classList.add('is-ok');
        statusEl.textContent = '받을 수 있습니다 ✅';
      }
    } else {
      hero.classList.add('is-fail');
      statusEl.textContent = '받을 수 없습니다';
      if (S.exProf) reasons.push('전문직 사업자(본인·배우자)는 근로·자녀장려금을 받을 수 없습니다.');
      if (S.exForeign) reasons.push('대한민국 국적이 아니면 받을 수 없습니다. (국적자와 혼인하거나 국적 부양자녀가 있으면 가능)');
      if (R.assetFail) reasons.push('가구원 재산 합계액이 2억 4천만 원 이상입니다. (부채 차감 안 함)');
      if (R.gross <= 0) reasons.push('근로·사업·종교인 소득이 없으면 대상이 아닙니다.');
      if (!R.incomePass && R.gross > 0) reasons.push('총소득 ' + won(R.totalIncome) + '이 ' + T.name + ' 기준 ' + fmt(T.limit / 10000) + '만 원 이상입니다.');
      if (e.reason === 'highwage' && !c.amt) reasons.push('계속 근무 상용근로자 월평균 근로소득 500만 원 이상이면 근로장려금을 받을 수 없습니다.');
      if (e.eligible && e.minNote === 'zero') reasons.push('산정액이 1만 5천 원 미만이라 지급액이 없습니다. (점증 구간은 1만 5천 원 이상이면 최소 10만 원)' ); 
    }
    totalEl.textContent = fmt(R.total);
    totalKr.textContent = R.total > 0 ? koAmount(R.total) : '예상 지급액 0원';
    reasonEl.innerHTML = reasons.map(function (r) { return '<li>' + r + '</li>'; }).join('');

    /* 한 줄 설명 */
    var onelineTxt = '';
    if (R.total > 0) {
      var parts = [];
      parts.push('총소득 ' + won(R.totalIncome) + (R.incomePass ? ' (기준 이내)' : '') + ' · 재산 ' + won(R.asset) + (R.assetCut ? ' (1.7억 이상 → 50% 감액)' : ' (1.7억 미만 → 감액 없음)'));
      if (R.timing === 'regular') parts.push('정기 신청 100% 기준');
      else if (R.timing === 'late') parts.push('기한 후 신청 95% 기준');
      else if (R.timing === 'semi') parts.push('반기 신청 · 상반기분 35% 선지급');
      onelineTxt = parts.join(' · ') + '. ' + (R.assetCut ? '재산이 1.7억 원 이상이라 산정액의 절반만 반영했습니다.' : '');
    } else {
      if (!R.incomePass && R.ctcIncomePass) onelineTxt = '근로장려금 소득 기준을 넘었습니다. 자녀장려금은 총소득 7,000만 원 미만이면 따로 받을 수 있습니다.';
      else if (R.assetFail) onelineTxt = '재산 기준(2억 4천만 원 미만)을 넘어 두 장려금 모두 받을 수 없습니다.';
      else if (!R.ctcIncomePass) onelineTxt = '총소득이 7,000만 원 이상이라 근로장려금·자녀장려금 모두 대상이 아닙니다.';
      else onelineTxt = '입력한 조건에서는 예상 지급액이 0원입니다. 아래 체크리스트와 계산 내역을 확인하시기 바랍니다.';
    }
    oneline.innerHTML = onelineTxt;

    /* ── 자가진단 체크리스트 ── */
    var items = [];
    // 1) 소득 요건
    if (R.totalIncome < T.limit) {
      items.push({ level: 'ok', title: '소득 요건 · 통과',
        text: '총소득 <b>' + won(R.totalIncome) + '</b> &lt; ' + T.name + ' 기준 <b>' + fmt(T.limit / 10000) + '만 원</b> 미만' });
    } else {
      items.push({ level: 'fail', title: '소득 요건 · 초과',
        text: '총소득 <b>' + won(R.totalIncome) + '</b> ≥ ' + T.name + ' 기준 <b>' + fmt(T.limit / 10000) + '만 원</b> — 근로장려금 대상이 아닙니다' + (R.totalIncome < CTC_LIMIT ? ' (자녀장려금은 총소득 7,000만 원 미만이라 가능)' : '') });
    }
    // 2) 재산 요건
    if (R.assetFail) {
      items.push({ level: 'fail', title: '재산 요건 · 초과',
        text: '가구원 재산 <b>' + won(R.asset) + '</b> ≥ 2억 4천만 원 — 대상이 아닙니다 (부채 차감 안 함)' });
    } else if (R.assetCut) {
      items.push({ level: 'caution', title: '재산 요건 · 통과 (50% 감액)',
        text: '가구원 재산 <b>' + won(R.asset) + '</b> — 1억 7천만 원 이상 2억 4천만 원 미만이라 산정액의 <b>50%만</b> 지급합니다' });
    } else {
      items.push({ level: 'ok', title: '재산 요건 · 통과',
        text: '가구원 재산 <b>' + won(R.asset) + '</b> &lt; 2억 4천만 원 · 1억 7천만 원 미만이라 <b>감액 없음</b>' });
    }
    // 3) 가구·부양자녀
    if (hh === 'single' && R.children > 0) {
      items.push({ level: 'caution', title: '가구 유형을 확인하시기 바랍니다',
        text: '단독가구는 배우자·부양자녀·70세 이상 직계존속이 모두 없는 가구입니다. 부양자녀가 있으면 <b>홑벌이 가구</b>를 골라 주시기 바랍니다. (지금은 단독가구로 계산)' });
    } else if (hh === 'single') {
      items.push({ level: 'off', title: '단독가구 — 근로장려금만 대상',
        text: '자녀장려금은 부양자녀(18세 미만)가 있는 <b>홑벌이·맞벌이</b> 가구만 받을 수 있습니다' });
    } else if (R.children <= 0) {
      items.push({ level: 'off', title: T.name + ' — 근로장려금만 대상',
        text: '부양자녀가 0명이라 자녀장려금은 해당 없습니다. 부양자녀가 있으면 1명당 최대 100만 원을 더 받을 수 있습니다' });
    } else {
      items.push({ level: 'ok', title: T.name + ' · 부양자녀 ' + R.children + '명',
        text: '근로장려금 + 자녀장려금(1명당 최대 100만 원) 대상입니다' });
    }
    // 4) 제외 사유
    if (S.exProf || S.exForeign) {
      items.push({ level: 'fail', title: '제외 사유 해당',
        text: (S.exProf ? '<b>전문직 사업자</b>' : '') + (S.exProf && S.exForeign ? ' · ' : '') + (S.exForeign ? '<b>국적 요건</b>' : '') + ' — 근로·자녀장려금을 받을 수 없습니다' });
    } else if (S.exHighWage) {
      items.push({ level: 'caution', title: '근로장려금만 제외',
        text: '계속 근무 상용근로자 월평균 근로소득 <b>500만 원 이상</b> — 근로장려금은 받을 수 없고 <b>자녀장려금은 가능</b>합니다' });
    } else {
      items.push({ level: 'ok', title: '제외 사유 없음',
        text: '전문직·상용근로자 500만 원·국적 등 제외 사유에 해당하지 않습니다' });
    }
    // 5) 신청 일정
    var win = currentAndUpcomingWindows();
    if (win.cur) {
      items.push({ level: 'ok', title: '지금 신청 기간입니다',
        text: windowText(win.cur) });
    } else if (win.upcoming.length) {
      items.push({ level: 'ok', title: '다음 신청 기간',
        text: win.upcoming.slice(0, 2).map(function (w) { return '<b>' + shortRange(w) + '</b> ' + w.label; }).join(' · ') });
    } else {
      items.push({ level: 'off', title: '신청 일정 안내', text: '홈택스에서 다음 신청 기간을 확인하시기 바랍니다.' });
    }
    var listEl = $('chk-list');
    listEl.innerHTML = items.map(function (it) {
      var ico = it.level === 'ok' ? '✓' : (it.level === 'fail' ? '✕' : (it.level === 'caution' ? '!' : '–'));
      return '<div class="chk-item is-' + it.level + '">'
        + '<span class="chk-ico" aria-hidden="true">' + ico + '</span>'
        + '<div class="chk-body"><b>' + it.title + '</b><span>' + it.text + '</span></div></div>';
    }).join('');

    /* ── 추가 안내(reason-box) ── */
    var warnHtml = '';
    if (R.timing === 'late' && R.total > 0) {
      warnHtml += '<div class="reason-box is-caution"><h3>⏳ 기한 후 신청 95% 반영</h3><ul><li>정기 신청 기간에 신청하면 산정액의 100%를 받을 수 있습니다.</li></ul></div>';
    }
    if (R.assetCut && R.total > 0) {
      warnHtml += '<div class="reason-box is-caution"><h3>🏠 재산 1.7억 원 이상 → 50% 감액 반영</h3><ul><li>재산 합계액이 1억 7천만 원 이상 2억 4천만 원 미만이라 산정액의 절반만 반영했습니다. (부채는 차감하지 않습니다)</li></ul></div>';
    }
    if (S.exHighWage && !S.exProf && !S.exForeign && !R.assetFail && c.amt > 0) {
      warnHtml += '<div class="reason-box is-caution"><h3>🚫 상용근로자 월평균 500만 원 이상 — 근로장려금만 제외</h3><ul><li>근로장려금은 0원이지만 <b>자녀장려금 ' + won(c.amt) + '</b>은 받을 수 있습니다.</li></ul></div>';
    }
    if (year === 2027) {
      warnHtml += '<div class="reason-box is-caution"><h3>📅 2027년 귀속 확대 기준(예상)</h3><ul><li>2026.12.2 국회 통과 개정안 기준입니다. 세부 산정표(시행령 별표)는 개정 후 확정되므로 실제 금액과 천 원 단위 차이가 날 수 있습니다.</li></ul></div>';
    }
    if (S.timing === 'semi' && R.total > 0) {
      var semiFirst = floor10(e.amt * 0.35);
      var semiTxt = semiFirst >= 150000
        ? '상반기분 근로장려금 예상 <b>' + won(semiFirst) + '</b>(연간 근로장려금의 35%)을 먼저 받고, 하반기 정산 때 차액을 받습니다.'
        : '상반기분이 15만 원 미만이라 하반기 정산 때 함께 지급됩니다.';
      warnHtml += '<div class="reason-box is-caution"><h3>📅 반기 신청 — 상반기 35% 선지급</h3><ul><li>' + semiTxt + '</li><li>자녀장려금은 상반기에 지급하지 않고 <b>하반기 정산(다음 해 6월)</b>에 함께 지급됩니다.</li><li>근로소득만 있는 가구만 반기 신청을 할 수 있습니다. 사업·종교인 소득이 있으면 정기 신청만 가능합니다.</li></ul></div>';
    }
    $('reason-warn').innerHTML = warnHtml;

    /* ── 계산 내역 ── */
    var rows = [];
    function row(l, s, v, cls) {
      rows.push('<div class="bd-row' + (cls ? ' ' + cls : '') + '"><div class="bd-l"><b>' + l + '</b>' + (s ? '<em>' + s + '</em>' : '') + '</div><b>' + v + '</b></div>');
    }
    row('총급여액 등 (금액 산정 기준)', '근로소득 총급여 + 사업소득 × 조정률 + 종교인소득', won(R.gross));
    row('총소득 (자격 판정)', '총급여액 등 ' + won(R.gross) + (R.extra > 0 ? ' + 그 밖의 소득 ' + won(R.extra) : '') + ' · 비과세·퇴직·양도소득 제외', won(R.totalIncome));
    row('가구원 재산 합계액', R.assetFail ? '2억 4천만 원 이상 → 대상 아님' : (R.assetCut ? '1억 7천만 원 이상 → 50% 감액' : '1억 7천만 원 미만 → 감액 없음'), won(R.asset));

    /* 근로장려금 */
    if (e.eligible) {
      var fTxt = e.seg === 'inc'
        ? '점증 구간: 총급여액 등 × ' + fmt(T.max / 10000) + '/' + fmt(T.incEnd / 10000)
        : (e.seg === 'flat'
          ? '평탄 구간: 최대 ' + fmt(T.max / 10000) + '만 원'
          : '점감 구간: ' + fmt(T.max / 10000) + '만 − (총급여액 등 − ' + fmt(T.flatEnd / 10000) + '만) × ' + fmt(T.max / 10000) + '/' + fmt((T.limit - T.flatEnd) / 10000));
      row('근로장려금 산정액 (' + segName(e.seg) + ')', segRange(T, e.seg) + ' · ' + fTxt, won(e.base));
      if (R.assetCut) row('재산 1.7억 이상 감액 (50%)', '산정액 × 50%', '−' + won(e.base - e.afterProp), 'is-minus');
      if (R.timing === 'late') row('기한 후 신청 감액 (5%)', '산정액 × 95%', '−' + won(e.afterProp - e.afterLate), 'is-minus');
      if (e.minNote === 'min10') row('최소 지급 보정', '점증 구간 1만 5천~10만 원 → 10만 원', won(e.amt));
      if (e.minNote === 'min3') row('최소 지급 보정', '점감 구간 1만 5천~3만 원 → 3만 원', won(e.amt));
      row('근로장려금 합계', '조세특례제한법 제100조의5', won(e.amt), 'is-pick');
    } else {
      row('근로장려금', '대상 아님 — ' + ({
        exprof: '전문직 사업자', foreign: '국적 요건', asset: '재산 2.4억 원 이상', noincome: '근로·사업·종교인 소득 없음',
        highwage: '상용근로자 월평균 500만 원 이상', income: '소득 기준 초과'
      }[e.reason] || '대상 아님'), won(0), 'is-pick');
    }

    /* 자녀장려금 */
    row('자녀장려금 자격', hh === 'single' ? '단독가구는 부양자녀가 없어 해당 없음' : ('부양자녀 ' + R.children + '명 · 총소득 7,000만 원 미만'), c.eligible ? '대상' : '대상 아님');
    if (c.eligible) {
      var cTxt = c.per === CTC_MAX ? '총급여액 등 ' + (hh === 'one' ? '2,100만' : '2,500만') + ' 원 미만 → 1인당 100만 원 최대'
        : '100만 − (총급여액 등 − ' + (hh === 'one' ? '2,100만' : '2,500만') + ') × 50/4,900' + (hh === 'one' ? '' : '(4,500)');
      row('자녀장려금 1인당', cTxt, won(c.per));
      row('자녀장려금 산정액', won(c.per) + ' × ' + R.children + '명', won(c.base));
      if (R.assetCut) row('재산 1.7억 이상 감액 (50%)', '산정액 × 50%', '−' + won(c.base - c.afterProp), 'is-minus');
      if (R.timing === 'late') row('기한 후 신청 감액 (5%)', '산정액 × 95%', '−' + won(c.afterProp - c.afterLate), 'is-minus');
      row('자녀장려금 합계', '조세특례제한법 제100조의29', won(c.amt), 'is-pick');
    } else {
      row('자녀장려금', '대상 아님 — ' + ({
        nochild: '부양자녀 0명', single: '단독가구', ctcincome: '총소득 7,000만 원 이상'
      }[c.reason] || ''), won(0), 'is-pick');
    }

    /* 반기 신청 상반기분 */
    if (R.timing === 'semi' && e.eligible) {
      var sf = floor10(e.amt * 0.35);
      row('반기 신청 상반기분 (참고)', '연간 근로장려금 × 35% · 상반기 소득 기준' + (sf < 150000 ? ' · 15만 원 미만이라 정산 때 함께 지급' : ''), won(sf));
    }

    row('예상 합계 (근로장려금 + 자녀장려금)', (year === 2027 ? '2027년 귀속 확대(예상) · ' : '') + { regular: '정기 신청 100%', semi: '반기 신청(연간 기준)', late: '기한 후 신청 95%' }[R.timing], won(R.total), 'is-total');
    $('bd-rows').innerHTML = rows.join('');
  }

  /* ---------- 신청 기간 탭 ---------- */
  function renderApply() {
    var todayLine = $('today-line');
    if (todayLine) todayLine.textContent = fmtDateKo(TODAY);
    var win = currentAndUpcomingWindows();
    var out = $('next-window-text');
    if (!out) return;
    var lines = [];
    if (win.cur) {
      lines.push('지금은 <b>' + win.cur.label + '</b> 기간입니다 (' + shortRange(win.cur) + '). ' + win.cur.note);
    }
    var up = win.upcoming.slice(0, 3);
    if (up.length) {
      lines.push('다음 신청은 ' + up.map(function (w) {
        return '<b>' + w.label + '</b> (' + shortRange(w) + ') — ' + w.note;
      }).join(' / ') + ' 순서입니다.');
    }
    if (!lines.length) lines.push('홈택스에서 다음 신청 기간을 확인하시기 바랍니다. 국세상담센터 126.');
    out.innerHTML = lines.join('<br>');
  }

  /* ---------- 복사용 텍스트 ---------- */
  var lastCopy = '';
  function buildCopyText() {
    var R = calcAll();
    var e = R.eitc, c = R.ctc;
    var lines = [];
    lines.push('💸 번제로 근로·자녀장려금 예상 계산 (' + R.year + '년 귀속' + (R.year === 2027 ? ' · 확대 기준 예상' : ' · 현행 기준') + ' · ' + R.T.name + ')');
    lines.push('• 총급여액 등: ' + won(R.gross));
    lines.push('• 그 밖의 소득(이자·배당·연금·기타): ' + won(R.extra));
    lines.push('• 총소득(자격 판정): ' + won(R.totalIncome) + ' — 기준 ' + fmt(R.T.limit / 10000) + '만 원 미만 ' + (R.incomePass ? '통과' : '초과'));
    lines.push('• 가구원 재산 합계액: ' + won(R.asset) + ' — ' + (R.assetFail ? '2억 4천만 원 이상(대상 아님)' : (R.assetCut ? '1.7억 원 이상 → 50% 감액' : '1.7억 원 미만 → 감액 없음')));
    lines.push('• 부양자녀: ' + R.children + '명 · 신청 시기: ' + { regular: '정기 신청(100%)', semi: '반기 신청', late: '기한 후 신청(95%)' }[R.timing]);
    if (e.eligible) lines.push('─ 근로장려금: ' + won(e.amt) + ' (' + segName(e.seg) + ' 구간' + (e.minNote === 'min10' ? ' · 최소지급 10만 원' : (e.minNote === 'min3' ? ' · 최소지급 3만 원' : '')) + ')');
    else lines.push('─ 근로장려금: 대상 아님 (' + ({ exprof: '전문직', foreign: '국적', asset: '재산 2.4억 이상', noincome: '소득 없음', highwage: '상용근로자 월 500만 이상', income: '소득 기준 초과' }[e.reason] || '') + ')');
    if (c.eligible) lines.push('─ 자녀장려금: ' + won(c.amt) + ' (1인당 ' + won(c.per) + ' × ' + R.children + '명)');
    else lines.push('─ 자녀장려금: 대상 아님 (' + ({ nochild: '부양자녀 0명', single: '단독가구', ctcincome: '총소득 7,000만 원 이상' }[c.reason] || '') + ')');
    if (R.timing === 'semi' && e.eligible) {
      var sf = floor10(e.amt * 0.35);
      lines.push('• 반기 신청 상반기분 예상(35%): ' + won(sf) + (sf < 150000 ? ' (15만 원 미만 → 정산 때 함께 지급)' : ''));
    }
    lines.push('= 예상 합계: ' + won(R.total));
    lines.push('※ 조세특례제한법 제100조의5·제100조의29 산정식 기준 예상액. 실제 결정액은 국세청 산정표(시행령 별표 11·11의2)·소득·재산 심사·자녀세액공제 차감·체납 충당(30% 한도)에 따라 달라질 수 있습니다.');
    return lines.join('\n');
  }

  /* ---------- 초기화 ---------- */
  function syncInputsFromState() {
    $('in-gross').value = fmt(S.gross);
    $('in-extra').value = fmt(S.extra);
    $('in-asset').value = fmt(S.asset);
    $('in-children').value = String(S.children);
    $('ex-prof').checked = !!S.exProf;
    $('ex-highwage').checked = !!S.exHighWage;
    $('ex-foreign').checked = !!S.exForeign;
    pressGroup('data-year', S.year);
    pressGroup('data-hh', S.hh);
    pressGroup('data-timing', S.timing);
  }

  function bindAll() {
    bindChips();
    bindHhFinder();
    bindSeg('data-year', function (v) { S.year = v === '2027' ? 2027 : 2026; });
    bindSeg('data-hh', function (v) { S.hh = v; });
    bindSeg('data-timing', function (v) { S.timing = v; });
    bindAmt('in-gross', function (n) { S.gross = n; });
    bindAmt('in-extra', function (n) { S.extra = n; });
    bindAmt('in-asset', function (n) { S.asset = n; });

    var chEl = $('in-children');
    chEl.addEventListener('input', function () {
      var n = clamp(parseNum(chEl.value), 0, 8);
      S.children = n;
      chEl.value = String(n);
      save(); render();
    });
    $('ch-dec').addEventListener('click', function () {
      S.children = clamp(S.children - 1, 0, 8);
      chEl.value = String(S.children);
      save(); render();
    });
    $('ch-inc').addEventListener('click', function () {
      S.children = clamp(S.children + 1, 0, 8);
      chEl.value = String(S.children);
      save(); render();
    });

    ['ex-prof', 'ex-highwage', 'ex-foreign'].forEach(function (id) {
      $(id).addEventListener('change', function () {
        if (id === 'ex-prof') S.exProf = this.checked;
        if (id === 'ex-highwage') S.exHighWage = this.checked;
        if (id === 'ex-foreign') S.exForeign = this.checked;
        save(); render();
      });
    });

    var convRate = $('conv-rate'), convAmt = $('conv-amt');
    if (convRate) convRate.addEventListener('change', renderConv);
    if (convAmt) {
      convAmt.addEventListener('input', function () {
        var n = Math.min(parseNum(convAmt.value), 9999999999999);
        convAmt.value = n ? fmt(n) : '';
        renderConv();
      });
      convAmt.addEventListener('blur', function () { convAmt.value = fmt(parseNum(convAmt.value)); });
    }
    var convOut = $('conv-out');
    if (convOut) {
      convOut.addEventListener('click', function (ev) {
        var btn = ev.target && ev.target.closest ? ev.target.closest('#conv-apply') : null;
        if (!btn) return;
        var c = convValue();
        S.gross = c.out;
        $('in-gross').value = fmt(c.out);
        save(); render();
        toast('총급여액 등에 ' + won(c.out) + '을 넣었습니다.');
      });
    }

    $('res-copy').addEventListener('click', function () {
      lastCopy = buildCopyText();
      copyText(lastCopy, '결과를 복사했습니다!');
    });
    $('res-reset').addEventListener('click', function () {
      S = copyDefaults();
      HHQ = { spouse: null, spouseInc: null, dep: null };
      $$('.chip[data-hhq]').forEach(function (x) { x.setAttribute('aria-pressed', 'false'); });
      if ($('hhq-result')) $('hhq-result').innerHTML = '';
      syncHhFinder();
      syncInputsFromState();
      save(); render();
      toast('예시 값으로 되돌렸습니다.');
    });
  }

  function init() {
    load();
    bindAll();
    syncInputsFromState();
    renderApply();
    render();
    showTab(tabFromUrl(), false);
    window.addEventListener('hashchange', function () { showTab(tabFromUrl(), false); });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
