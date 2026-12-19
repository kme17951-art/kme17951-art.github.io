/* ==========================================================================
   K-패스(모두의카드)·기후동행패스·심야 택시비 비교기 — 번제로
   2026년 12월 기준 · 모든 계산은 브라우저 안에서만
   ========================================================================== */
(function () {
  'use strict';

  /* ---------- 기준값 (2026-12-18 확인) ---------- */
  var BASE = {
    '수도권':      { general: [62000, 100000], reduced: [55000, 90000], multi3: [45000, 80000] },
    '일반 지방권': { general: [55000, 95000],  reduced: [50000, 85000], multi3: [40000, 75000] },
    '우대지원지역':{ general: [50000, 90000],  reduced: [45000, 80000], multi3: [35000, 70000] }
  };

  var REGION = {
    seoul:   { group: '수도권',       name: '서울',            seoul: true },
    metro:   { group: '수도권',       name: '경기·인천',       seoul: false },
    local:   { group: '일반 지방권',  name: '지방',            seoul: false },
    support: { group: '우대지원지역', name: '우대·특별지원지역', seoul: false }
  };

  var TYPE = {
    general: { rate: 0.20,  key: 'general', label: '일반',        short: '일반 20%' },
    youth:   { rate: 0.30,  key: 'reduced', label: '청년',        short: '청년 30%' },
    multi2:  { rate: 0.30,  key: 'reduced', label: '2자녀 부모',  short: '2자녀 30%' },
    multi3:  { rate: 0.50,  key: 'multi3',  label: '3자녀 이상',  short: '3자녀 50%' },
    senior:  { rate: 0.30,  key: 'reduced', label: '어르신',      short: '어르신 30%' },
    low:     { rate: 0.533, key: 'multi3',  label: '저소득',      short: '저소득 53.3%' }
  };

  /* 예전 기후동행카드 30일권 가격 (2026-10-01 종료) */
  var OLD_PASS = { general: 62000, youth: 55000, multi2: 55000, multi3: 45000, senior: 62000, low: 45000 };

  var TAXI = {
    day: { base: 4800, unit: 100, name: '주간 04~22시', short: '주간' },
    n20: { base: 5800, unit: 120, name: '심야 22~23시 · 02~04시 (+20%)', short: '심야 20%' },
    n40: { base: 6700, unit: 140, name: '심야 23~02시 (+40%)', short: '심야 40%' }
  };

  var state = {
    region: 'seoul',
    type: 'general',
    trips: 40,
    fare: 1550,
    premium: false,
    premTrips: 8,
    premFare: 3000,
    peak: 0,
    distance: 8,
    time: 'day',
    call: false,
    out: false
  };

  /* ---------- helpers ---------- */
  function $(id) { return document.getElementById(id); }
  function fmt(n) { return Math.round(n).toLocaleString('ko-KR'); }
  function clamp(n, lo, hi) { return Math.min(hi, Math.max(lo, n)); }
  function round10(n) { return Math.round(n / 10) * 10; }
  function pct(r) {
    var v = Math.round(r * 1000) / 10;
    return (v % 1 === 0 ? v.toFixed(0) : v.toFixed(1)) + '%';
  }
  function kmText(v) { return (Math.round(v * 10) / 10).toFixed(v % 1 === 0 ? 0 : 1) + 'km'; }

  /* 숫자 → 한글 금액 (예: 11300 → '만 천삼백') */
  function koNum(num) {
    num = Math.round(num);
    if (!num) return '영';
    var D = ['', '일', '이', '삼', '사', '오', '육', '칠', '팔', '구'];
    var U = ['', '십', '백', '천'];
    function g4(v) {
      var s = '', str = String(v), len = str.length;
      for (var i = 0; i < len; i++) {
        var d = parseInt(str.charAt(i), 10);
        if (d) s += D[d] + U[len - 1 - i];
      }
      return s;
    }
    var parts = [];
    var eok = Math.floor(num / 100000000);
    var man = Math.floor((num % 100000000) / 10000);
    var rest = num % 10000;
    if (eok) parts.push(g4(eok) + '억');
    if (man) parts.push((man === 1 ? '' : g4(man)) + '만');
    if (rest) parts.push(g4(rest));
    return parts.join(' ');
  }
  function wonKorean(n) { return koNum(n) + ' 원'; }

  var toastTimer = null;
  function toast(msg) {
    var el = $('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('is-show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('is-show'); }, 2200);
  }

  /* ---------- 탭 ---------- */
  var tabs = Array.prototype.slice.call(document.querySelectorAll('.mode-tab'));
  var panels = {
    pass: $('panel-pass'),
    taxi: $('panel-taxi'),
    guide: $('panel-guide')
  };

  function showTab(key, sync) {
    if (!panels[key]) key = 'pass';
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
        history.replaceState(null, '', location.pathname + location.search + (key === 'pass' ? '' : '#' + key));
      } catch (e) { /* 주소를 못 바꿔도 탭은 그대로 */ }
    }
    if (key === 'taxi') renderTaxi();
    if (key === 'pass') renderPass();
  }

  function tabFromUrl() {
    var h = (location.hash || '').replace(/^#/, '').toLowerCase();
    if (panels[h]) return h;
    var m = /[?&]tab=([a-z]+)/.exec(location.search || '');
    if (m && panels[m[1]]) return m[1];
    return 'pass';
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

  /* ---------- 탭1: 교통비 ---------- */
  function currentBase() {
    var t = TYPE[state.type];
    var row = BASE[REGION[state.region].group];
    return { normal: row[t.key][0], plus: row[t.key][1], rate: t.rate };
  }

  function calcPass() {
    var trips = Math.max(0, Math.round(state.trips));
    var fare = Math.max(0, Math.round(state.fare));
    var isPremiumFare = fare >= 3000;
    var premCount = state.premium ? Math.min(state.premTrips, trips) : (isPremiumFare ? trips : 0);
    premCount = Math.max(0, Math.round(premCount));
    var premFare = state.premium ? Math.max(3000, Math.round(state.premFare)) : fare;
    var normalCount = Math.max(0, trips - premCount);
    var premSpend = premCount * premFare;
    var normalSpend = normalCount * fare;
    var total = normalSpend + premSpend;
    var b = currentBase();
    var effRate = Math.min(b.rate + 0.30 * state.peak, 1);
    var basic = Math.round(total * effRate);
    var flatN = Math.max(0, normalSpend - b.normal);
    var flatP = Math.max(0, total - b.plus);
    var best = Math.max(basic, flatN, flatP);
    var refund = trips >= 15 ? best : 0;
    return {
      trips: trips, fare: fare, total: total,
      premCount: premCount, premFare: premFare, premSpend: premSpend,
      normalCount: normalCount, normalSpend: normalSpend,
      baseNormal: b.normal, basePlus: b.plus, rate: b.rate, effRate: effRate,
      basic: basic, flatN: flatN, flatP: flatP, best: best,
      refund: refund, pay: total - refund,
      method: (refund === 0) ? 'none' : (best === basic ? 'basic' : (best === flatN ? 'flatN' : 'flatP')),
      seoul: REGION[state.region].seoul
    };
  }

  function renderPass() {
    var r = calcPass();
    var t = TYPE[state.type];
    var regionName = REGION[state.region].name;
    var winner = r.refund > 0 ? (r.seoul ? '기후동행패스' : '모두의카드') : '일반 교통카드';

    /* 히어로 */
    $('passTitle').textContent = r.premCount
      ? '일반 ' + fmt(r.normalCount) + '회 ' + fmt(r.fare) + '원 + 광역 ' + fmt(r.premCount) + '회 ' + fmt(r.premFare) + '원이면'
      : '한 달에 ' + fmt(r.trips) + '회, ' + fmt(r.fare) + '원씩 타면';
    $('passAmount').textContent = fmt(r.refund);
    var methodName = r.method === 'basic' ? '정률형' : (r.method === 'flatN' ? '정액 일반형' : (r.method === 'flatP' ? '정액 플러스형' : '환급 없음'));
    $('passMethodBadge').textContent = r.refund > 0 ? ('적용: ' + methodName) : '이번 달 환급 0원';

    if (r.trips === 0) {
      $('passKorean').textContent = '한 달 편도 횟수를 넣으면 바로 계산됩니다';
    } else if (r.trips < 15) {
      $('passKorean').textContent = '15회 미만이라 환급이 없습니다 · ' + (15 - r.trips) + '회만 더 타면 시작!';
    } else if (r.refund === 0) {
      $('passKorean').textContent = '이번 달은 돌려받는 돈이 없습니다';
    } else {
      $('passKorean').textContent = winner + '로 ' + fmt(r.refund) + '원 돌려받습니다 · 실제 부담 ' + fmt(r.pay) + '원';
    }
    $('passTotal').textContent = fmt(r.total) + '원';
    $('passRefund').textContent = fmt(r.refund) + '원';
    $('passRegion').textContent = regionName;

    /* 3종 카드 */
    $('cmpGeneralPay').textContent = fmt(r.total) + '원';
    $('cmpModuPay').textContent = fmt(r.pay) + '원';
    $('cmpModuRefund').textContent = r.refund > 0 ? (fmt(r.refund) + '원 돌려받음') : (r.trips < 15 ? '15회 미만 · 0원' : '0원');

    var climatePay = $('cmpClimatePay'), climateRefund = $('cmpClimateRefund');
    if (r.seoul) {
      climatePay.textContent = fmt(r.pay) + '원';
      climateRefund.textContent = r.refund > 0 ? '같은 환급 + 서울 혜택' : '서울 혜택은 그대로';
    } else {
      climatePay.textContent = '이용 불가';
      climateRefund.textContent = '서울시민만';
    }

    ['cmpGeneral', 'cmpModu', 'cmpClimate'].forEach(function (id) {
      $(id).classList.remove('is-win', 'is-off');
    });
    $('cmpClimate').classList.toggle('is-off', !r.seoul);
    if (r.refund <= 0) {
      $('cmpGeneral').classList.add('is-win');
    } else if (r.seoul) {
      $('cmpClimate').classList.add('is-win');
    } else {
      $('cmpModu').classList.add('is-win');
    }

    /* 내역 */
    $('bdSpendNote').textContent = (r.premCount
      ? '일반 ' + fmt(r.normalCount) + '회 × ' + fmt(r.fare) + '원 + 광역 ' + fmt(r.premCount) + '회 × ' + fmt(r.premFare) + '원'
      : fmt(r.trips) + '회 × ' + fmt(r.fare) + '원');
    $('bdSpend').textContent = fmt(r.total) + '원';
    $('bdBasicNote').textContent = '이용금액 × ' + pct(r.effRate) + (state.peak ? ' (시차 +' + pct(0.30 * state.peak) + ' 포함)' : '');
    $('bdBasic').textContent = fmt(r.basic) + '원';
    $('bdFlatNNote').textContent = '(' + fmt(r.normalSpend) + ' − ' + fmt(r.baseNormal) + ')';
    $('bdFlatN').textContent = fmt(r.flatN) + '원';
    $('bdFlatPNote').textContent = '(' + fmt(r.total) + ' − ' + fmt(r.basePlus) + ')';
    $('bdFlatP').textContent = fmt(r.flatP) + '원';

    var rows = { rowBasic: r.basic, rowFlatN: r.flatN, rowFlatP: r.flatP };
    Object.keys(rows).forEach(function (id) { $(id).classList.remove('is-pick'); });
    if (r.refund > 0) $(r.method === 'basic' ? 'rowBasic' : (r.method === 'flatN' ? 'rowFlatN' : 'rowFlatP')).classList.add('is-pick');

    $('bdPickLabel').textContent = r.refund > 0 ? ('→ ' + methodName + ' 적용') : (r.trips < 15 ? '15회 미만 · 환급 없음' : '환급 없음');
    $('bdPick').textContent = fmt(r.refund) + '원';
    $('bdTotalLabel').textContent = r.seoul ? '기후동행패스 = 내가 내는 돈' : '모두의카드 = 내가 내는 돈';
    $('bdTotal').textContent = fmt(r.pay) + '원';

    /* 포인트 */
    $('insightText').innerHTML = insight(r, t);

    /* 옛 30일권 비교 */
    $('oldPassText').innerHTML = oldPass(r, t);
  }

  function insight(r, t) {
    if (r.trips === 0) return '한 달 편도 횟수를 넣으면 정률형·정액형을 각각 계산해 가장 유리한 쪽을 보여드립니다.';
    if (r.trips < 15) {
      return '이번 달은 <b>' + fmt(r.trips) + '회</b>라 환급 조건(월 15회)을 못 채웠습니다. <b>' + (15 - r.trips) + '회</b>만 더 타면 정률형으로 <b>' + fmt(r.basic) + '원</b>부터 받을 수 있습니다.';
    }
    var parts = [];
    if (r.method === 'flatN') {
      parts.push('정액 일반형이 <b>' + fmt(r.flatN) + '원</b>으로 가장 큽니다. 정률형(' + fmt(r.basic) + '원)보다 <b>' + fmt(r.flatN - r.basic) + '원</b> 더 받습니다.');
      if (Math.abs(r.pay - r.baseNormal) < 10) {
        parts.push('이용금액이 기준금액을 넘어서 <b>실부담이 ' + fmt(r.baseNormal) + '원에서 멈췄습니다</b> — 예전 기후동행카드 30일권과 같은 구조입니다. 더 타도 부담은 늘지 않습니다.');
      }
    } else if (r.method === 'flatP') {
      parts.push('3,000원 이상 통행이 많아 <b>플러스형</b>이 <b>' + fmt(r.flatP) + '원</b>으로 가장 큽니다. 일반형(' + fmt(r.flatN) + '원)보다 <b>' + fmt(r.flatP - r.flatN) + '원</b> 더 받습니다.');
    } else {
      parts.push('정률형이 <b>' + fmt(r.basic) + '원</b>으로 가장 큽니다.');
      if (r.premCount === 0) {
        var be = r.effRate < 1 ? (r.baseNormal / (1 - r.effRate)) : Infinity;
        var need = be - r.total;
        if (need > 0) {
          var moreTrips = Math.ceil(need / Math.max(1, r.fare));
          parts.push('정액형이 정률형보다 커지려면 한 달 <b>' + fmt(be) + '원</b> 이상 타야 합니다. 지금은 <b>' + fmt(need) + '원</b>(약 ' + moreTrips + '회) 남았습니다.');
        }
      } else {
        parts.push('광역 통행이 섞여 있어 정액 일반형은 ' + fmt(r.flatN) + '원, 플러스형은 ' + fmt(r.flatP) + '원입니다.');
      }
      if (r.basic - Math.max(r.flatN, r.flatP) < 2000) {
        parts.push('정액형과 차이가 <b>' + fmt(r.basic - Math.max(r.flatN, r.flatP)) + '원</b>뿐입니다. 조금만 더 타면 정액형으로 넘어갑니다.');
      }
    }
    if (state.peak > 0) {
      parts.push('출퇴근 시차시간(+' + pct(0.30 * state.peak) + ') 혜택은 <b>2026년 12월 31일 승차분까지</b>입니다.');
    } else if (r.method === 'basic') {
      parts.push('9~10시·16~17시처럼 <b>시차시간</b>에 타면 정률형이 최대 ' + pct(Math.min(r.rate + 0.30, 1)) + '까지 올라갑니다(12월 31일까지).');
    }
    if (state.region === 'metro') {
      parts.push('경기·인천은 <b>더경기패스·인천 I-패스</b> 추가 환급이 따로 있어 실제 환급은 더 클 수 있습니다.');
    }
    if (state.region === 'support') {
      parts.push('특별지원지역이면 기준금액이 여기서 <b>5,000원 더 낮습니다</b>(일반 45,000원).');
    }
    if (r.seoul) {
      parts.push('서울은 같은 금액이면 <b>기후동행패스</b>가 청년 만 39세·서울식물원 할인까지 붙습니다.');
    }
    return parts.join(' ');
  }

  function oldPass(r, t) {
    var old = OLD_PASS[state.type];
    var oldWithBike = old + 3000;
    if (r.trips === 0) {
      return '예전 기후동행카드 30일권은 <b>' + fmt(old) + '원</b>(따릉이 포함 ' + fmt(oldWithBike) + '원)이었고, 2026년 10월 1일 운영이 끝났습니다. 횟수를 넣으면 지금과 비교해 드립니다.';
    }
    var diff = r.pay - old;
    var s = '옛 30일권은 <span class="old-num">' + fmt(old) + '원</span>(따릉이 포함 ' + fmt(oldWithBike) + '원)에 <b>서울 시내 지하철·버스</b>를 무제한으로 탔습니다(신분당선·광역버스·GTX 제외). 지금 계산한 실부담은 <span class="old-num">' + fmt(r.pay) + '원</span> — ';
    if (diff > 0) s += '옛 30일권보다 <b>' + fmt(diff) + '원 더</b> 냅니다. 대신 전국 대중교통과 광역버스·GTX까지 환급 대상입니다.';
    else if (diff < 0) s += '옛 30일권보다 <b>' + fmt(-diff) + '원 덜</b> 냅니다. 여기에 전국·광역 이용까지 되니 그만큼 이득입니다.';
    else s += '옛 30일권과 <b>똑같습니다</b>. 같은 돈으로 전국·광역까지 되는 셈입니다.';
    if (r.trips < 15) s += ' 다만 15회 미만이면 환급이 0원이라, 예전 정액권이 더 쌌던 경우입니다.';
    return s;
  }

  /* 입력 — 지역 */
  document.querySelectorAll('[data-region]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      state.region = btn.getAttribute('data-region');
      document.querySelectorAll('[data-region]').forEach(function (b) {
        b.setAttribute('aria-pressed', b === btn ? 'true' : 'false');
      });
      updateRegionNote();
      renderPass();
    });
  });
  function updateRegionNote() {
    var notes = {
      seoul: '서울은 <b>기후동행패스</b>라서 환급액은 모두의카드와 같고, 청년 만 39세·서울식물원 할인 같은 서울 혜택이 더해집니다.',
      metro: '경기·인천은 <b>수도권 기준금액</b>이 적용됩니다. 더경기패스·인천 I-패스처럼 지자체 추가 환급이 따로 있을 수 있습니다.',
      local: '지방은 <b>일반 지방권</b> 기준금액(일반 55,000원)이 적용됩니다.',
      support: '우대·특별지원지역은 기준금액이 더 낮습니다. <b>특별지원지역</b>은 여기서 5,000원 더 낮습니다(일반 45,000원).'
    };
    $('region-note').innerHTML = notes[state.region];
  }

  /* 입력 — 유형 */
  document.querySelectorAll('[data-type]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      state.type = btn.getAttribute('data-type');
      document.querySelectorAll('[data-type]').forEach(function (b) {
        b.setAttribute('aria-pressed', b === btn ? 'true' : 'false');
      });
      renderPass();
    });
  });

  /* 입력 — 횟수 */
  var tripsRange = $('tripsRange'), tripsNum = $('tripsNum');
  function setTrips(v, from) {
    v = clamp(Math.round(v || 0), 0, 200);
    state.trips = v;
    if (from !== 'range') tripsRange.value = Math.min(v, 120);
    if (from !== 'num') tripsNum.value = v;
    $('tripsOut').innerHTML = v + '<small>회</small>';
    renderPass();
  }
  tripsRange.addEventListener('input', function () { setTrips(+tripsRange.value, 'range'); });
  tripsNum.addEventListener('input', function () { setTrips(+tripsNum.value, 'num'); });
  tripsNum.addEventListener('blur', function () { setTrips(+tripsNum.value, null); });
  $('tripsMinus').addEventListener('click', function () { setTrips(state.trips - 1, null); });
  $('tripsPlus').addEventListener('click', function () { setTrips(state.trips + 1, null); });

  /* 입력 — 평균 요금 */
  var fareInput = $('fareInput');
  function setFare(v) {
    v = clamp(Math.round(v || 0), 0, 20000);
    state.fare = v;
    fareInput.value = v;
    document.querySelectorAll('[data-fare]').forEach(function (c) {
      c.setAttribute('aria-pressed', +c.getAttribute('data-fare') === v ? 'true' : 'false');
    });
    renderPass();
  }
  fareInput.addEventListener('input', function () { state.fare = clamp(Math.round(+fareInput.value || 0), 0, 20000); renderPass(); });
  fareInput.addEventListener('blur', function () { setFare(+fareInput.value); });
  document.querySelectorAll('[data-fare]').forEach(function (chip) {
    chip.addEventListener('click', function () { setFare(+chip.getAttribute('data-fare')); });
  });

  /* 입력 — 광역 */
  var premiumOn = $('premiumOn'), premRange = $('premRange');
  premiumOn.addEventListener('change', function () {
    state.premium = premiumOn.checked;
    $('premiumBlock').hidden = !state.premium;
    renderPass();
  });
  premRange.addEventListener('input', function () {
    state.premTrips = clamp(Math.round(+premRange.value || 0), 0, 200);
    $('premOut').innerHTML = state.premTrips + '<small>회</small>';
    renderPass();
  });
  var premFareInput = $('premFare');
  premFareInput.addEventListener('input', function () {
    state.premFare = Math.max(0, Math.round(+premFareInput.value || 0));
    renderPass();
  });
  premFareInput.addEventListener('blur', function () {
    state.premFare = clamp(Math.round(+premFareInput.value || 3000), 3000, 20000);
    premFareInput.value = state.premFare;
    renderPass();
  });

  /* 입력 — 시차 */
  document.querySelectorAll('[data-peak]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      state.peak = parseFloat(btn.getAttribute('data-peak'));
      document.querySelectorAll('[data-peak]').forEach(function (b) {
        b.setAttribute('aria-pressed', b === btn ? 'true' : 'false');
      });
      renderPass();
    });
  });

  /* 결과 복사 / 초기화 */
  $('copyResult').addEventListener('click', function () {
    var r = calcPass();
    var methodName = r.method === 'basic' ? '정률형' : (r.method === 'flatN' ? '정액 일반형' : (r.method === 'flatP' ? '정액 플러스형' : '환급 없음'));
    var lines = [
      '[번제로] 이번 달 교통비 계산 (2026년 12월 기준 · ' + REGION[state.region].name + ' / ' + TYPE[state.type].label + ')',
      '· 한 달 ' + fmt(r.trips) + '회 × ' + fmt(r.fare) + '원 = ' + fmt(r.total) + '원',
      '· 돌려받는 돈: ' + fmt(r.refund) + '원 (' + methodName + ')',
      '· 실제 부담: ' + fmt(r.pay) + '원',
      '· 일반 교통카드였다면: ' + fmt(r.total) + '원',
      r.seoul ? '· 서울은 기후동행패스로 같은 환급 + 서울 혜택' : '· 모두의카드(K-패스) 기준',
      'https://kme17951-art.github.io/transit-pass/'
    ];
    copyText(lines.join('\n'), '결과를 복사했습니다');
  });

  $('resetPass').addEventListener('click', function () {
    state.region = 'seoul'; state.type = 'general'; state.trips = 40; state.fare = 1550;
    state.premium = false; state.premTrips = 8; state.premFare = 3000; state.peak = 0;
    document.querySelectorAll('[data-region]').forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-region') === 'seoul' ? 'true' : 'false'); });
    document.querySelectorAll('[data-type]').forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-type') === 'general' ? 'true' : 'false'); });
    document.querySelectorAll('[data-peak]').forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-peak') === '0' ? 'true' : 'false'); });
    premiumOn.checked = false; $('premiumBlock').hidden = true;
    premRange.value = 8; $('premOut').innerHTML = '8<small>회</small>';
    premFareInput.value = 3000;
    updateRegionNote();
    setTrips(40, null);
    setFare(1550);
    toast('처음 값으로 되돌렸습니다');
  });

  /* ---------- 탭2: 택시 ---------- */
  function taxiFor(timeKey, km) {
    var cfg = TAXI[timeKey];
    var over = Math.max(0, km - 1.6);
    var units = Math.ceil(over / 0.131 - 1e-9);
    var distFare = units * cfg.unit;
    var raw = cfg.base + distFare;
    var outFare = state.out ? Math.round(raw * 0.2) : 0;
    var callFee = state.call ? (timeKey === 'day' ? 1000 : 2000) : 0;
    return {
      cfg: cfg, units: units, over: over, base: cfg.base, distFare: distFare,
      outFare: outFare, callFee: callFee,
      total: round10(raw + outFare) + callFee
    };
  }

  function calcTaxi() {
    var km = Math.max(1, Math.round(state.distance * 10) / 10);
    var r = taxiFor(state.time, km);
    r.km = km;
    r.dayTotal = taxiFor('day', km).total;
    r.unit = r.cfg.unit;
    return r;
  }

  function renderTaxi() {
    var r = calcTaxi();
    var cfg = r.cfg;

    $('taxiTitle').textContent = kmText(r.km) + ' · ' + cfg.short + ' 예상 요금';
    $('taxiBadge').textContent = cfg.name;
    $('taxiAmount').textContent = fmt(r.total);
    $('taxiKorean').textContent = wonKorean(r.total);

    if (state.time === 'day') {
      $('taxiOneline').innerHTML = '지금은 <b>할증 없는 시간대</b>입니다 · 22시가 넘으면 20%, 23시가 넘으면 40%가 붙습니다';
    } else {
      $('taxiOneline').innerHTML = '같은 거리를 낮에 타면 <b>' + fmt(r.dayTotal) + '원</b> · 지금은 심야라 <b>' + fmt(r.total - r.dayTotal) + '원 더</b>';
    }

    $('tbBaseLabel').textContent = '기본요금 (1.6km까지)';
    $('tbBaseNote').textContent = cfg.short + ' 단가';
    $('tbBase').textContent = fmt(r.base) + '원';
    $('tbDistNote').textContent = '1.6km 초과 ' + (Math.round(r.over * 10) / 10).toFixed(1) + 'km · 131m당 ' + fmt(r.unit) + '원 (' + r.units + '구간)';
    $('tbDist').textContent = fmt(r.distFare) + '원';

    $('tbCallRow').hidden = !state.call;
    $('tbCall').textContent = fmt(r.callFee) + '원';
    $('tbOutRow').hidden = !state.out;
    $('tbOut').textContent = fmt(r.outFare) + '원';
    $('tbTotal').textContent = fmt(r.total) + '원';

    setAlt('altNight', r.total, 2500);
    setAlt('altBike', r.total, 1000);
    setAlt('altSubway', r.total, 1550);

    var tip;
    if (state.time === 'day') {
      var n40t = taxiFor('n40', r.km).total;
      tip = '지금은 할증이 없습니다. <b>22시</b>가 넘으면 20%, <b>23시</b>가 넘으면 40%가 붙습니다. ' + kmText(r.km) + ' 기준으로 23시 이후엔 <b>' + fmt(n40t - r.total) + '원</b> 더 나옵니다.';
    } else if (state.time === 'n20') {
      var n40t2 = taxiFor('n40', r.km).total;
      tip = '지금은 20% 할증입니다. <b>23시</b>를 넘기면 40%로 올라서 ' + kmText(r.km) + ' 기준 <b>' + fmt(n40t2 - r.total) + '원</b> 더 나옵니다. 10분 일찍 나오면 그만큼 아낍니다.';
    } else {
      var n20t = taxiFor('n20', r.km).total;
      tip = '지금은 40% 할증입니다. <b>02시</b>가 지나면 20%로 내려가 ' + kmText(r.km) + ' 기준 <b>' + fmt(r.total - n20t) + '원</b> 아낍니다. 심야버스가 다니는 노선이면 2,500원으로 끝납니다.';
    }
    if (state.call) tip += ' 전화 호출료는 요금에 따로 붙습니다.';
    $('taxiTipText').innerHTML = tip;
  }

  function setAlt(id, total, alt) {
    var el = $(id);
    var diff = total - alt;
    if (diff > 0) {
      el.textContent = fmt(diff) + '원 아낍니다';
      el.classList.remove('is-min');
    } else {
      el.textContent = '택시가 더 쌉니다';
      el.classList.add('is-min');
    }
  }

  var distRange = $('distRange'), distNum = $('distNum');
  function setDist(v, from) {
    v = clamp(Math.round((+v || 1) * 2) / 2, 1, 60);
    state.distance = v;
    if (from !== 'range') distRange.value = Math.min(v, 40);
    if (from !== 'num') distNum.value = v;
    $('distOut').innerHTML = (Math.round(v * 10) / 10).toFixed(v % 1 === 0 ? 0 : 1) + '<small>km</small>';
    renderTaxi();
  }
  distRange.addEventListener('input', function () { setDist(+distRange.value, 'range'); });
  distNum.addEventListener('input', function () {
    var v = +distNum.value;
    if (!isNaN(v) && v >= 1) { state.distance = clamp(v, 1, 60); $('distOut').innerHTML = (Math.round(state.distance * 10) / 10) + '<small>km</small>'; renderTaxi(); }
  });
  distNum.addEventListener('blur', function () { setDist(+distNum.value, null); });
  $('distMinus').addEventListener('click', function () { setDist(state.distance - 0.5, null); });
  $('distPlus').addEventListener('click', function () { setDist(state.distance + 0.5, null); });
  document.querySelectorAll('[data-dist]').forEach(function (chip) {
    chip.addEventListener('click', function () { setDist(+chip.getAttribute('data-dist'), null); });
  });

  document.querySelectorAll('[data-time]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      state.time = btn.getAttribute('data-time');
      document.querySelectorAll('[data-time]').forEach(function (b) {
        b.setAttribute('aria-pressed', b === btn ? 'true' : 'false');
      });
      renderTaxi();
    });
  });

  $('callChk').addEventListener('change', function () { state.call = this.checked; renderTaxi(); });
  $('outChk').addEventListener('change', function () { state.out = this.checked; renderTaxi(); });

  /* ---------- 공통 ---------- */
  function copyText(text, okMsg) {
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); toast(okMsg); }
      catch (e) { toast('복사가 안 됐습니다. 길게 눌러 복사하시기 바랍니다.'); }
      document.body.removeChild(ta);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { toast(okMsg); }, fallback);
    } else {
      fallback();
    }
  }

  window.addEventListener('hashchange', function () { showTab(tabFromUrl(), false); });

  /* 시작 */
  updateRegionNote();
  renderPass();
  renderTaxi();
  showTab(tabFromUrl(), false);
})();
