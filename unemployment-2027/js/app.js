/* ==========================================================================
   💼 2027 실업급여(구직급여) 계산기 — 번제로 (번거로움 ZERO)
   - 2027년 최저임금 10,700원(고용노동부고시 제2026-60호) · 하한 1일 68,480원
   - 2026년 하한 66,048원 / 상한 68,100원, 2027 현행 상한 68,100원(역전), 입법예고 개편안 70,534원
   - 소정급여일수: 고용보험법 별표 1 (만 50세 미만 / 만 50세 이상·장애인 × 피보험기간 5구간)
   - 저장: localStorage 'bunzero.unemployment2027.v1' (이 기기에만, 서버 전송 0)
   ========================================================================== */
(function () {
  'use strict';

  var STORE_KEY = 'bunzero.unemployment2027.v1';
  var BASE_DAYS = 91.25;                 /* 3개월 간이 일수 = 365 ÷ 4 */
  var MIN_WAGE = { 2026: 10320, 2027: 10700 };
  var UPPER_CURRENT = 68100;             /* 기초일액 상한 113,500원 × 60% */
  var BASE_CAP = 113500;
  var REFORM_RATE = 1.03;                /* 입법예고: 상한 = 하한 × 103% */
  var MONTHLY_MIN = 500000;
  var MONTHLY_MAX = 30000000;
  var SLIDER_MIN = 1000000;
  var SLIDER_MAX = 10000000;

  var DAYS = {
    under50: { lt1: 120, '1to3': 150, '3to5': 180, '5to10': 210, gte10: 240 },
    over50:  { lt1: 120, '1to3': 180, '3to5': 210, '5to10': 240, gte10: 270 }
  };
  var AGE_LABEL = { under50: '만 50세 미만', over50: '만 50세 이상·장애인' };
  var PERIOD_LABEL = {
    lt1: '1년 미만', '1to3': '1년 이상 3년 미만', '3to5': '3년 이상 5년 미만',
    '5to10': '5년 이상 10년 미만', gte10: '10년 이상'
  };

  var S = {
    year: 2027, plan: 'current', age: 'under50', period: '3to5',
    monthly: 3500000, hours: 8,
    check: { q1: 'unknown', q2: 'unknown', q3: 'unknown' }
  };

  /* ---------- 도우미 ---------- */
  function $(id) { return document.getElementById(id); }
  function $$(sel) { return Array.prototype.slice.call(document.querySelectorAll(sel)); }
  function fmt(n) { return Math.round(n).toLocaleString('ko-KR'); }
  function won(n) { return fmt(n) + '원'; }
  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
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
      toast(ok ? (okMsg || '복사했습니다.') : '복사가 되지 않았습니다. 길게 눌러 복사하시기 바랍니다.');
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { toast(okMsg || '복사했습니다.'); }, fallback);
    } else fallback();
  }

  /* ---------- 저장 ---------- */
  function load() {
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (!raw) return;
      var o = JSON.parse(raw);
      if (!o || typeof o !== 'object') return;
      if (o.year === 2027 || o.year === 2026) S.year = o.year;
      if (o.plan === 'current' || o.plan === 'reform') S.plan = o.plan;
      if (o.age === 'under50' || o.age === 'over50') S.age = o.age;
      if (DAYS.under50.hasOwnProperty(o.period)) S.period = o.period;
      if (typeof o.monthly === 'number' && isFinite(o.monthly)) {
        S.monthly = Math.max(MONTHLY_MIN, Math.min(MONTHLY_MAX, Math.round(o.monthly)));
      }
      if (typeof o.hours === 'number' && o.hours >= 4 && o.hours <= 8) S.hours = Math.round(o.hours);
      if (o.check && typeof o.check === 'object') {
        ['q1', 'q2', 'q3'].forEach(function (k) {
          if (o.check[k] === 'yes' || o.check[k] === 'no' || o.check[k] === 'unknown' ||
              (k === 'q2' && (o.check[k] === 'strong' || o.check[k] === 'possible' || o.check[k] === 'weak'))) {
            S.check[k] = o.check[k];
          }
        });
      }
    } catch (e) { /* 저장값이 깨졌으면 기본값 사용 */ }
  }
  function save() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(S)); } catch (e) { /* 저장 실패는 무시 */ }
  }

  /* ---------- 계산 ---------- */
  function calcOne(year, plan, monthly, hours, age, period) {
    var mw = MIN_WAGE[year];
    var lower = Math.floor(mw * hours * 0.8);
    var isReform = (year === 2027 && plan === 'reform');
    var upper, baseCap;
    if (isReform) {
      upper = Math.floor(lower * REFORM_RATE);
      baseCap = Math.floor(upper / 0.6);
    } else {
      upper = UPPER_CURRENT;
      baseCap = BASE_CAP;
    }
    var avg = monthly * 3 / BASE_DAYS;
    var base = Math.min(avg, baseCap);
    var capped = avg > baseCap + 0.000001;
    var raw = capped ? upper : avg * 0.6;
    var day, badge;
    if (lower > upper) { day = lower; badge = 'inversion'; }
    else if (raw < lower) { day = lower; badge = 'lower'; }
    else if (capped || raw > upper) { day = upper; badge = 'upper'; }
    else { day = Math.round(raw); badge = 'middle'; }
    var days = DAYS[age][period];
    return {
      year: year, plan: plan, isReform: isReform, mw: mw, hours: hours,
      lower: lower, upper: upper, baseCap: baseCap, avg: avg, base: base, capped: capped,
      raw: raw, day: day, badge: badge, days: days, month30: day * 30, total: day * days
    };
  }

  function badgeText(r) {
    if (r.badge === 'inversion') return '역전 구간 · 하한 ' + won(r.lower) + ' 적용';
    if (r.badge === 'lower') return '하한 적용';
    if (r.badge === 'upper') return '상한 적용';
    return '중간 60% 구간';
  }

  function badgeExplain(r) {
    if (r.badge === 'inversion') {
      return '상한 ' + won(r.upper) + '보다 하한 ' + won(r.lower) + '이 높은 역전 구간이므로 하한 ' + won(r.lower) + '을 적용합니다.';
    }
    if (r.badge === 'lower') {
      return '기초일액×60%(' + won(Math.round(r.raw)) + ')가 하한 ' + won(r.lower) + '보다 낮아 하한을 적용합니다.';
    }
    if (r.badge === 'upper') {
      return '기초일액×60%(' + won(Math.round(r.raw)) + ')가 상한 ' + won(r.upper) + '보다 높아 상한을 적용합니다.';
    }
    return '하한 ' + won(r.lower) + '과 상한 ' + won(r.upper) + ' 사이이므로 기초일액×60%(' + won(Math.round(r.raw)) + ')를 적용합니다.';
  }

  function currentCalc() {
    return calcOne(S.year, S.plan, S.monthly, S.hours, S.age, S.period);
  }

  /* ---------- 계산 탭 렌더 ---------- */
  function renderCalc() {
    var r = currentCalc();
    var r26 = calcOne(2026, 'current', S.monthly, S.hours, S.age, S.period);
    var r27c = calcOne(2027, 'current', S.monthly, S.hours, S.age, S.period);
    var r27r = calcOne(2027, 'reform', S.monthly, S.hours, S.age, S.period);

    /* 결과 히어로 */
    var hero = $('calc-hero');
    if (hero) {
      hero.classList.toggle('is-warn', r.badge === 'inversion');
    }
    var badge = $('res-badge');
    if (badge) {
      badge.textContent = badgeText(r);
      badge.classList.toggle('is-warn', r.badge === 'inversion');
    }
    var title = $('res-title');
    if (title) {
      var t = (S.year === 2027 ? '2027년 1월 이후 이직' : '2026년 12월 이전 이직') +
              ' · ' + AGE_LABEL[S.age] + ' · ' + PERIOD_LABEL[S.period] +
              (S.year === 2027 ? (r.isReform ? ' · 입법예고 개편안' : ' · 현행 시행령') : '');
      title.textContent = t;
    }
    var dayEl = $('res-day');
    if (dayEl) dayEl.innerHTML = fmt(r.day) + '<small>원</small>';

    var line = $('res-line');
    if (line) {
      line.innerHTML = '월 30일 환산 <b>' + won(r.month30) + '</b> · 소정급여일수 <b>' + r.days + '일</b> · 총 예상 수령액 <b>' + won(r.total) + '</b>';
    }
    var daysEl = $('res-days');
    if (daysEl) daysEl.textContent = r.days + '일';
    var monthEl = $('res-month');
    if (monthEl) monthEl.textContent = won(r.month30);
    var totalEl = $('res-total');
    if (totalEl) totalEl.textContent = won(r.total);

    /* 계산식 상세 */
    var bd = $('res-breakdown');
    if (bd) {
      var rows = [];
      rows.push(row('퇴직 전 3개월 월평균 급여', '세전 기준 · 비과세(식대 등) 제외', won(S.monthly)));
      rows.push(row('3개월 환산 임금총액', '월평균 급여 × 3', won(S.monthly * 3)));
      rows.push(row('1일 평균임금', '3개월 총액 ÷ ' + BASE_DAYS + '일(365일 ÷ 4)', won(r.avg)));
      rows.push(row('1일 기초일액', r.capped
        ? '평균임금이 기초일액 상한 ' + won(r.baseCap) + '을 넘어 상한 적용'
        : '평균임금을 그대로 적용', won(r.base)));
      rows.push(row('기초일액 × 60%', '구직급여일액 산정 비율 60%', won(r.raw)));
      rows.push(row('1일 하한액(최저구직급여일액)', '최저임금 ' + won(r.mw) + ' × ' + r.hours + '시간 × 80%', won(r.lower)));
      rows.push(row('1일 상한액', r.isReform
        ? '입법예고 개편안 · 하한의 103% (시행령 개정 전)'
        : '현행 시행령 · 기초일액 상한 113,500원 × 60%', won(r.upper)));
      rows.push(row('적용 결과 — 1일 구직급여액', badgeText(r) + ' · ' + badgeExplain(r), won(r.day), true));
      rows.push(row('소정급여일수', AGE_LABEL[S.age] + ' · ' + PERIOD_LABEL[S.period] + ' (고용보험법 별표 1)', r.days + '일'));
      rows.push(row('총 예상 수령액', '1일 구직급여 ' + won(r.day) + ' × ' + r.days + '일', won(r.total), true));
      bd.innerHTML = rows.join('');
    }

    /* 2026 vs 2027 비교표 */
    var body = $('compare-body');
    if (body) {
      var selKey = (S.year === 2026) ? '2026' : (S.plan === 'reform' ? '2027-reform' : '2027-current');
      var items = [
        { key: '2026', label: '2026년 12월 이전 이직', sub: '하한 66,048원 · 상한 68,100원', r: r26 },
        { key: '2027-current', label: '2027년 1월 이후 · 현행 시행령', sub: '하한 68,480원 · 상한 68,100원(역전)', r: r27c },
        { key: '2027-reform', label: '2027년 1월 이후 · 입법예고 개편안', sub: '하한 68,480원 · 상한 70,534원(시행령 개정 전)', r: r27r }
      ];
      var html = '';
      items.forEach(function (it) {
        var diff = it.r.total - r26.total;
        var diffTxt = (it.key === '2026') ? '기준' : (diff > 0 ? '+' + won(diff) : (diff < 0 ? '−' + won(Math.abs(diff)) : '0원'));
        var diffCls = (it.key === '2026' || diff === 0) ? 'diff-zero' : 'diff-up';
        html += '<tr' + (it.key === selKey ? ' class="is-pick"' : '') + '>' +
          '<td class="ct-title">' + it.label + '<small>' + it.sub + '</small></td>' +
          '<td class="num" data-label="1일">' + won(it.r.day) + '</td>' +
          '<td class="num" data-label="월 30일">' + won(it.r.month30) + '</td>' +
          '<td class="num" data-label="총액">' + won(it.r.total) + '<small>(' + it.r.days + '일)</small></td>' +
          '<td class="num ' + diffCls + '" data-label="2026 대비">' + diffTxt + '</td>' +
          '</tr>';
      });
      body.innerHTML = html;
    }

    /* 안내 문구: 2026년 이직자 안내 */
    var y26note = $('res-year-note');
    if (y26note) {
      if (S.year === 2026) {
        y26note.textContent = '2026년 이직자 기준입니다. 2027년 1월 이후 이직자와 비교하려면 이직 연도를 2027년으로 바꾸시기 바랍니다.';
      } else if (r.badge === 'inversion') {
        y26note.textContent = '현행 시행령에서는 상한(68,100원)이 2027년 하한(68,480원)보다 낮아 역전이 발생하므로, 1일 구직급여로 하한 68,480원이 적용됩니다. 입법예고 개편안을 선택하면 상한 70,534원까지 적용됩니다.';
      } else {
        y26note.textContent = '현재 조건에서는 기초일액×60%가 하한과 상한 사이에 있어 60% 금액이 그대로 적용됩니다.';
      }
    }

    /* 절차 탭 · 수급자격 진단 참고 문구 */
    renderGuidePick();
    var ref = $('check-ref');
    if (ref) {
      ref.textContent = '참고: 계산 탭의 현재 조건(' + AGE_LABEL[S.age] + ' · ' + PERIOD_LABEL[S.period] + ') 기준 소정급여일수 ' +
        r.days + '일 · 1일 구직급여 ' + won(r.day) + ' · 총 예상 수령액 ' + won(r.total) + '입니다.';
    }
    lastResult = r;
    lastDetail = { r26: r26, r27c: r27c, r27r: r27r };
  }

  function row(label, em, value, pick) {
    return '<div class="bd-row' + (pick ? ' is-pick' : '') + '"><div class="bd-l"><b>' + esc(label) + '</b><em>' + esc(em) + '</em></div><b>' + esc(value) + '</b></div>';
  }

  var lastResult = null;
  var lastDetail = null;

  function renderGuidePick() {
    $$('#days-table td[data-age]').forEach(function (td) {
      var on = td.getAttribute('data-age') === S.age && td.getAttribute('data-period') === S.period;
      td.classList.toggle('is-pick', on);
    });
  }

  /* ---------- 계산 탭 입력 동기화 ---------- */
  function syncCalcInputs() {
    $$('[data-year]').forEach(function (b) {
      b.setAttribute('aria-pressed', Number(b.getAttribute('data-year')) === S.year ? 'true' : 'false');
    });
    $$('[data-plan]').forEach(function (b) {
      b.setAttribute('aria-pressed', b.getAttribute('data-plan') === S.plan ? 'true' : 'false');
      b.disabled = (S.year === 2026);
    });
    $$('[data-age]').forEach(function (b) {
      b.setAttribute('aria-pressed', b.getAttribute('data-age') === S.age ? 'true' : 'false');
    });
    $$('[data-period]').forEach(function (b) {
      b.setAttribute('aria-pressed', b.getAttribute('data-period') === S.period ? 'true' : 'false');
    });
    $$('[data-hours]').forEach(function (b) {
      b.setAttribute('aria-pressed', Number(b.getAttribute('data-hours')) === S.hours ? 'true' : 'false');
    });
    $$('[data-monthly-preset]').forEach(function (b) {
      b.setAttribute('aria-pressed', Number(b.getAttribute('data-monthly-preset')) === S.monthly ? 'true' : 'false');
    });
    var num = $('in-monthly');
    if (num && document.activeElement !== num) num.value = fmt(S.monthly);
    var range = $('in-monthly-range');
    if (range) {
      var rv = Math.max(SLIDER_MIN, Math.min(SLIDER_MAX, S.monthly));
      range.value = String(rv);
      var pct = (rv - SLIDER_MIN) / (SLIDER_MAX - SLIDER_MIN) * 100;
      range.style.setProperty('--pct', pct + '%');
    }
    var planNote = $('plan-note');
    if (planNote) {
      planNote.textContent = (S.year === 2026)
        ? '2026년 12월 이전 이직자는 현행 시행령(상한 68,100원)만 적용됩니다. 2027년으로 바꾸면 입법예고 개편안을 함께 비교할 수 있습니다.'
        : '2027년 1월 이후 이직자에게 적용되는 상한 기준입니다. 개편안은 입법예고(2026.9.22~11.2) 상태로 시행령 개정 전에는 확정되지 않았습니다.';
    }
  }

  /* ---------- 수급자격 진단 ---------- */
  var CHECK = {
    high: {
      cls: 'is-ok', label: '수급 가능성 높음', sub: '비자발적 이직 · 요건 충족', title: '수급 가능성이 높습니다', labelCls: 'is-ok',
      line: '피보험단위기간 180일 이상과 비자발적 이직(또는 정당한 사유) 요건에 해당합니다. 아래 순서대로 진행하시기 바랍니다.',
      next: [
        '<b>이직확인서 제출 확인</b> — 회사가 고용24(www.work24.go.kr)에 이직확인서를 제출해야 수급자격 심사가 진행됩니다.',
        '<b>수급자격 신청</b> — 고용24 온라인 신청 또는 관할 고용센터 방문. 이직 후 가능한 한 빨리 신청하시기 바랍니다.',
        '<b>7일 대기기간</b> — 수급자격 인정 후 7일은 급여가 지급되지 않습니다. 이후 1차 실업인정(집체교육)을 받습니다.',
        '<b>4주 간격 실업인정</b> — 실업인정일에 재취업 활동 1회 이상을 제출하고 실업인정을 신청합니다.'
      ]
    },
    medium: {
      cls: 'is-warn', label: '조건부 가능', sub: '이직 사유 심사 필요', title: '이직 사유의 정당성 심사를 받아야 합니다', labelCls: 'is-warn',
      line: '근로조건 위반·통근 곤란·질병·간병 등에 따른 자발적 퇴사는 고용보험법 시행규칙 별표 2의 정당한 사유에 해당하면 수급자격이 인정됩니다. 최종 인정 여부는 관할 고용센터의 심사에 따릅니다.',
      next: [
        '<b>정당한 사유 확인</b> — 이직 사유가 고용보험법 시행규칙 별표 2의 정당한 사유에 해당하는지 확인합니다.',
        '<b>증빙자료 준비</b> — 진단서·이사 계약서·전근 발령문·체불 내역 등 이직 사유를 증명할 서류를 준비합니다.',
        '<b>신청·상담</b> — 고용24에서 수급자격을 신청한 뒤 관할 고용센터에 상담을 요청합니다.',
        '<b>심사 결과 확인</b> — 인정되면 7일 대기기간 후 실업인정이 진행되고, 불인정 시 사유를 확인합니다.'
      ]
    },
    hard: {
      cls: 'is-bad', label: '수급 어려움', sub: '단순 자발적 퇴사', title: '원칙적으로 수급이 어렵습니다', labelCls: 'is-bad',
      line: '단순 자발적 퇴사는 고용보험법 제40조의 ‘비자발적 이직 또는 정당한 사유’ 요건에 해당하지 않아 수급자격이 인정되지 않습니다.',
      next: [
        '<b>예외 사유 확인</b> — 임금 체불·최저임금 위반·성희롱·괴롭힘 등 정당한 사유가 있었다면 증빙자료를 갖춰 고용센터에 상담을 요청합니다.',
        '<b>다른 지원 제도</b> — 실업급여 대신 국민취업지원제도(취업지원서비스·구직촉진수당) 등 취업 지원 제도를 확인합니다.',
        '<b>이직확인서 확인</b> — 회사가 제출한 이직확인서의 이직 사유 코드가 실제와 다른지 확인합니다.'
      ]
    },
    unmet: {
      cls: 'is-bad', label: '요건 미충족 가능성', sub: '피보험단위기간 180일 미만', title: '피보험단위기간 180일 요건을 확인하시기 바랍니다', labelCls: 'is-bad',
      line: '이직 전 18개월 동안 피보험단위기간(고용보험에 가입하고 임금을 받은 날)이 180일 이상이어야 합니다. 계산이 잘못되었을 수 있으므로 고용센터에서 정확히 확인하시기 바랍니다.',
      next: [
        '<b>피보험단위기간 확인</b> — 고용보험 가입 기간과 임금 지급일(유급 휴일·휴가 포함)을 고용센터에서 확인합니다.',
        '<b>이전 사업장 합산</b> — 이전 사업장의 피보험기간을 합산할 수 있는지 확인합니다.',
        '<b>다른 지원 제도</b> — 180일 미만이면 국민취업지원제도 등 다른 지원 제도를 검토합니다.'
      ]
    },
    consultWill: {
      cls: 'is-warn', label: '확인 필요', sub: '구직 의사·능력 요건', title: '근로 의사와 능력 요건을 확인하시기 바랍니다', labelCls: 'is-warn',
      line: '구직급여는 근로할 의사와 능력이 있고 적극적으로 재취업 활동을 할 수 있는 경우에 지급됩니다.',
      next: [
        '<b>구직 의사·능력</b> — 질병·부상 등으로 즉시 근로가 어렵다면 고용센터에 상담을 요청합니다.',
        '<b>재취업 활동</b> — 실업인정일마다 4주 1회 이상 구직활동 내역을 제출해야 합니다.',
        '<b>신청 방법</b> — 고용24 온라인 또는 관할 고용센터 방문으로 수급자격을 신청합니다.'
      ]
    },
    consult: {
      cls: 'is-warn', label: '확인 필요', sub: '확인이 필요한 항목 있음', title: '확인이 필요한 항목이 있습니다', labelCls: 'is-warn',
      line: '‘모르겠습니다’로 답한 항목은 관할 고용센터 또는 고용24에서 확인하시기 바랍니다.',
      next: [
        '<b>고용24 확인</b> — 고용보험 가입 이력과 피보험단위기간은 고용24에서 조회할 수 있습니다.',
        '<b>고용센터 상담</b> — 1350(고용노동부 고객상담센터) 또는 관할 고용센터에서 이직 사유와 수급자격을 상담합니다.',
        '<b>준비물</b> — 신분증, 본인 명의 통장사본, 이직확인서, 이직 사유 증빙자료를 준비합니다.'
      ]
    },
    none: {
      cls: '', label: '진단 전', sub: '3문항 응답 대기', title: '세 문항에 모두 답하면 수급 가능성 등급이 나옵니다', labelCls: '',
      line: '위 문항은 이 기기에서만 계산되며 서버로 전송되지 않습니다. 답을 고르면 등급과 다음 조치가 바로 표시됩니다.',
      next: []
    }
  };

  function gradeKey() {
    var q1 = S.check.q1, q2 = S.check.q2, q3 = S.check.q3;
    if (q1 === 'unknown' && q2 === 'unknown' && q3 === 'unknown') return 'none';
    if (q1 === 'no') return 'unmet';
    if (q2 === 'weak') return 'hard';
    if (q1 === 'yes' && q3 === 'yes' && q2 === 'strong') return 'high';
    if (q1 === 'yes' && q3 === 'yes' && q2 === 'possible') return 'medium';
    if (q1 === 'yes' && q3 === 'no') return 'consultWill';
    return 'consult';
  }

  function renderCheck() {
    var key = gradeKey();
    var g = CHECK[key];
    var hero = $('check-hero');
    if (hero) {
      hero.classList.remove('is-ok', 'is-warn', 'is-bad');
      if (g.cls) hero.classList.add(g.cls);
    }
    var badge = $('check-badge');
    if (badge) {
      badge.textContent = g.label;
      badge.classList.remove('is-ok', 'is-warn', 'is-bad');
      if (g.labelCls) badge.classList.add(g.labelCls);
    }
    var sub = $('check-sub');
    if (sub) sub.textContent = g.sub;
    var title = $('check-title');
    if (title) title.textContent = g.title;
    var line = $('check-line');
    if (line) line.textContent = g.line;
    var next = $('check-next');
    if (next) {
      next.innerHTML = g.next.map(function (t) { return '<li>' + t + '</li>'; }).join('');
      next.hidden = g.next.length === 0;
    }
  }

  function syncCheckButtons() {
    $$('[data-q1]').forEach(function (b) {
      b.setAttribute('aria-pressed', b.getAttribute('data-q1') === S.check.q1 ? 'true' : 'false');
    });
    $$('[data-q2]').forEach(function (b) {
      b.setAttribute('aria-pressed', b.getAttribute('data-q2') === S.check.q2 ? 'true' : 'false');
    });
    $$('[data-q3]').forEach(function (b) {
      b.setAttribute('aria-pressed', b.getAttribute('data-q3') === S.check.q3 ? 'true' : 'false');
    });
  }

  /* ---------- 결과 복사 ---------- */
  function copyResult() {
    if (!lastResult) return;
    var r = lastResult;
    var lines = [];
    lines.push('[번제로 2027 실업급여(구직급여) 계산기]');
    lines.push('· 이직 시기: ' + (S.year === 2027 ? '2027년 1월 이후' : '2026년 12월 이전'));
    lines.push('· 적용 기준: ' + (S.year === 2027
      ? (r.isReform ? '입법예고 개편안 (하한 ' + won(r.lower) + ' · 상한 ' + won(r.upper) + ')' : '현행 시행령 (하한 ' + won(r.lower) + ' · 상한 ' + won(r.upper) + (r.badge === 'inversion' ? ' · 역전' : '') + ')')
      : '현행 시행령 (하한 ' + won(r.lower) + ' · 상한 ' + won(r.upper) + ')'));
    lines.push('· 나이·피보험기간: ' + AGE_LABEL[S.age] + ' · ' + PERIOD_LABEL[S.period] + ' → 소정급여일수 ' + r.days + '일');
    lines.push('· 퇴직 전 3개월 월평균 급여: ' + won(S.monthly) + ' · 1일 소정근로시간 ' + r.hours + '시간');
    lines.push('· 1일 구직급여액: ' + won(r.day) + ' (' + badgeText(r) + ')');
    lines.push('· 월 30일 환산: ' + won(r.month30));
    lines.push('· 총 예상 수령액: ' + won(r.total) + ' (' + won(r.day) + ' × ' + r.days + '일)');
    if (lastDetail) {
      var d = r.total - lastDetail.r26.total;
      lines.push('· 2026년 이직자(' + won(lastDetail.r26.day) + ' × ' + r.days + '일 = ' + won(lastDetail.r26.total) + ') 대비 ' + (d >= 0 ? '+' : '−') + won(Math.abs(d)));
    }
    lines.push('공개된 고시·법령 기반 참고용이며 실제 지급액·수급 여부는 관할 고용센터 심사에 따라 달라질 수 있습니다.');
    copyText(lines.join('\n'), '계산 결과를 복사했습니다.');
  }

  /* ---------- 탭 ---------- */
  var TAB_IDS = { calc: 'panel-calc', check: 'panel-check', guide: 'panel-guide' };

  function tabFromUrl() {
    var h = (location.hash || '').replace('#', '');
    if (h === 'check') return 'check';
    if (h === 'guide') return 'guide';
    return 'calc';
  }

  function showTab(name, pushHash) {
    if (!TAB_IDS[name]) name = 'calc';
    Object.keys(TAB_IDS).forEach(function (k) {
      var tab = document.getElementById('tab-' + k);
      var panel = document.getElementById(TAB_IDS[k]);
      var on = k === name;
      if (tab) {
        tab.setAttribute('aria-selected', on ? 'true' : 'false');
        tab.setAttribute('tabindex', on ? '0' : '-1');
      }
      if (panel) panel.hidden = !on;
    });
    if (pushHash) {
      try { history.replaceState(null, '', '#' + name); } catch (e) { /* hash 변경 실패는 무시 */ }
    }
  }

  /* ---------- 이벤트 ---------- */
  function bindAll() {
    $$('.mode-tab').forEach(function (btn) {
      btn.addEventListener('click', function () { showTab(btn.getAttribute('data-tab'), true); });
      btn.addEventListener('keydown', function (e) {
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
        var keys = ['calc', 'check', 'guide'];
        var cur = keys.indexOf(btn.getAttribute('data-tab'));
        var next = keys[(cur + (e.key === 'ArrowRight' ? 1 : keys.length - 1)) % keys.length];
        showTab(next, true);
        var nt = document.getElementById('tab-' + next);
        if (nt) nt.focus();
      });
    });

    var num = $('in-monthly');
    if (num) {
      num.addEventListener('input', function () {
        var v = parseInt(String(num.value).replace(/[^0-9]/g, ''), 10);
        if (isNaN(v)) v = 0;
        v = Math.max(0, Math.min(MONTHLY_MAX, v));
        S.monthly = v;
        save();
        var range = $('in-monthly-range');
        if (range) {
          var rv = Math.max(SLIDER_MIN, Math.min(SLIDER_MAX, v));
          range.value = String(rv);
          range.style.setProperty('--pct', ((rv - SLIDER_MIN) / (SLIDER_MAX - SLIDER_MIN) * 100) + '%');
        }
        $$('[data-monthly-preset]').forEach(function (b) {
          b.setAttribute('aria-pressed', Number(b.getAttribute('data-monthly-preset')) === v ? 'true' : 'false');
        });
        renderCalc();
      });
      num.addEventListener('blur', function () {
        var v = parseInt(String(num.value).replace(/[^0-9]/g, ''), 10);
        if (isNaN(v) || v < MONTHLY_MIN) v = MONTHLY_MIN;
        if (v > MONTHLY_MAX) v = MONTHLY_MAX;
        S.monthly = v;
        save();
        num.value = fmt(v);
        syncCalcInputs();
        renderCalc();
      });
    }
    var range = $('in-monthly-range');
    if (range) {
      range.addEventListener('input', function () {
        var v = Number(range.value);
        S.monthly = v;
        save();
        if (num) num.value = fmt(v);
        range.style.setProperty('--pct', ((v - SLIDER_MIN) / (SLIDER_MAX - SLIDER_MIN) * 100) + '%');
        $$('[data-monthly-preset]').forEach(function (b) {
          b.setAttribute('aria-pressed', Number(b.getAttribute('data-monthly-preset')) === v ? 'true' : 'false');
        });
        renderCalc();
      });
    }

    document.addEventListener('click', function (e) {
      var t = e.target && e.target.closest ? e.target.closest('button') : null;
      if (!t) return;

      if (t.hasAttribute('data-year')) {
        var y = Number(t.getAttribute('data-year'));
        if (y === 2026 || y === 2027) {
          S.year = y; save(); syncCalcInputs(); renderCalc();
          toast(y === 2027 ? '2027년 1월 이후 이직 기준으로 계산했습니다.' : '2026년 12월 이전 이직 기준으로 계산했습니다.');
        }
        return;
      }
      if (t.hasAttribute('data-plan')) {
        if (t.disabled) return;
        S.plan = t.getAttribute('data-plan'); save(); syncCalcInputs(); renderCalc();
        toast(S.plan === 'reform' ? '입법예고 개편안(상한 70,534원) 기준으로 계산했습니다.' : '현행 시행령(상한 68,100원) 기준으로 계산했습니다.');
        return;
      }
      if (t.hasAttribute('data-age')) {
        S.age = t.getAttribute('data-age'); save(); syncCalcInputs(); renderCalc(); return;
      }
      if (t.hasAttribute('data-period')) {
        S.period = t.getAttribute('data-period'); save(); syncCalcInputs(); renderCalc(); return;
      }
      if (t.hasAttribute('data-hours')) {
        var hh = Number(t.getAttribute('data-hours'));
        if (hh >= 4 && hh <= 8) {
          S.hours = hh; save(); syncCalcInputs(); renderCalc();
          toast('1일 소정근로시간을 ' + hh + '시간으로 바꿨습니다.');
        }
        return;
      }
      if (t.hasAttribute('data-monthly-preset')) {
        var m = Number(t.getAttribute('data-monthly-preset'));
        if (m >= MONTHLY_MIN && m <= MONTHLY_MAX) {
          S.monthly = m; save(); syncCalcInputs(); renderCalc();
          toast('월평균 급여를 ' + won(m) + '으로 설정했습니다.');
        }
        return;
      }
      if (t.hasAttribute('data-q1')) { S.check.q1 = t.getAttribute('data-q1'); save(); syncCheckButtons(); renderCheck(); return; }
      if (t.hasAttribute('data-q2')) { S.check.q2 = t.getAttribute('data-q2'); save(); syncCheckButtons(); renderCheck(); return; }
      if (t.hasAttribute('data-q3')) { S.check.q3 = t.getAttribute('data-q3'); save(); syncCheckButtons(); renderCheck(); return; }
      if (t.id === 'copy-result') { copyResult(); return; }
    });

    window.addEventListener('hashchange', function () { showTab(tabFromUrl(), false); });
  }

  function init() {
    load();
    syncCalcInputs();
    syncCheckButtons();
    renderCalc();
    renderCheck();
    bindAll();
    showTab(tabFromUrl(), false);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
