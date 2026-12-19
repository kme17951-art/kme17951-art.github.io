/* ==========================================================================
   👶 육아휴직 급여·부모급여·출산지원금 3초 계산기 — 화면 조작 (번제로)
   - 입력: 월 통상임금 · 사용 기간(1~18개월) · 첫째/둘째 · 6+6(부부 함께) · 양육 방식 · 지역
   - 출력: 육아휴직 급여 월별 표·총액 · 6+6 부부 합산 · 출산·육아 지원금 총액 ·
           배우자 출산휴가 20일 급여 · 일반 vs 6+6 비교
   ========================================================================== */
(function () {
  'use strict';

  var C = window.ParentalLeaveCalc;
  if (!C) return;

  function $(id) { return document.getElementById(id); }
  function $$(sel) { return Array.prototype.slice.call(document.querySelectorAll(sel)); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }
  function parseDigits(v) { return Number(String(v == null ? '' : v).replace(/[^\d]/g, '')) || 0; }
  function manwon(n) { return C.fmt(Math.round(n / 10000)) + '만'; }

  var toastTimer = null;
  function toast(msg) {
    var el = $('toast'); if (!el) return;
    el.textContent = msg;
    el.classList.add('is-show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('is-show'); }, 2200);
  }

  function copyText(text) {
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed'; ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.select();
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      document.body.removeChild(ta);
      toast(ok ? '계산 결과를 복사했습니다!' : '복사가 안 됐습니다. 길게 눌러 복사하시기 바랍니다.');
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { toast('계산 결과를 복사했습니다!'); }, fallback);
    } else fallback();
  }

  /* ---------------- 상태 ---------------- */
  var state = {
    wage: 3000000,
    months: 12,
    order: 'first',      // first | second
    joint: false,        // 부모함께육아휴직제(6+6)
    spouseWage: 3000000,
    spouseLinked: true,  // 내 월급과 같게 유지
    care: 'home',        // home | daycare
    region: 'metro',
    last: null
  };

  var REGION_SHORT = { metro: '수도권', nonmetro: '비수도권', decline: '인구감소지역', special: '인구감소 특별지역' };

  /* ---------------- 초기화 ---------------- */
  function initDefaults() {
    $('wage').value = C.fmt(state.wage);
    $('wage-kr').textContent = '한글 금액: ' + C.toKoreanAmount(state.wage);
    $('spouse-wage').value = C.fmt(state.spouseWage);
    $('spouse-kr').textContent = '한글 금액: ' + C.toKoreanAmount(state.spouseWage);
    syncWageChips();
    syncSpouseChips();
    syncMonthsUI();
    syncSegs();
    $('region').value = state.region;
  }

  function syncWageChips() {
    $$('.chip[data-wage]').forEach(function (b) {
      b.setAttribute('aria-pressed', Number(b.getAttribute('data-wage')) === Number(state.wage) ? 'true' : 'false');
    });
  }
  function syncSpouseChips() {
    $$('.chip[data-spouse-wage]').forEach(function (b) {
      b.setAttribute('aria-pressed', Number(b.getAttribute('data-spouse-wage')) === Number(state.spouseWage) ? 'true' : 'false');
    });
  }
  function syncMonthsUI() {
    $('months-val').textContent = String(state.months);
    var range = $('months-range');
    range.value = String(state.months);
    range.style.setProperty('--fill', (((state.months - 1) / (C.MAX_MONTHS - 1)) * 100).toFixed(1) + '%');
    $('months-minus').disabled = state.months <= 1;
    $('months-plus').disabled = state.months >= C.MAX_MONTHS;
    $$('.chip[data-months]').forEach(function (b) {
      b.setAttribute('aria-pressed', Number(b.getAttribute('data-months')) === Number(state.months) ? 'true' : 'false');
    });
  }
  function syncSegs() {
    $$('.order-btn').forEach(function (b) {
      b.setAttribute('aria-pressed', b.getAttribute('data-order') === state.order ? 'true' : 'false');
    });
    $$('.joint-btn').forEach(function (b) {
      b.setAttribute('aria-pressed', (b.getAttribute('data-joint') === '1') === !!state.joint ? 'true' : 'false');
    });
    $$('.care-btn').forEach(function (b) {
      b.setAttribute('aria-pressed', b.getAttribute('data-care') === state.care ? 'true' : 'false');
    });
    $('spouse-wrap').hidden = !state.joint;
    if (state.joint) {
      $('joint-note').innerHTML = '부모가 <b>꼭 같은 기간에 쉬지 않아도</b> 되지만, 두 사람이 <b>공통으로 사용한 기간</b>만큼만 높은 상한(1·2개월 250 · 3개월 300 · 4개월 350 · 5개월 400 · 6개월 450만 원)이 적용됩니다. 7개월째부터는 다시 일반 기준(80%·160만 원 상한)으로 돌아갑니다.';
    } else {
      $('joint-note').innerHTML = '부모가 <b>꼭 같은 기간에 쉬지 않아도</b> 되지만, 두 사람이 <b>공통으로 사용한 기간</b>만큼만 높은 상한이 적용됩니다. 7개월째부터는 다시 일반 기준(80%·160만 원 상한)으로 돌아갑니다. 아래에서 일반 vs 6+6 금액도 나란히 비교해 드립니다.';
    }
  }

  function setMonths(v) {
    v = Math.floor(Number(v) || 1);
    if (v < 1) v = 1;
    if (v > C.MAX_MONTHS) v = C.MAX_MONTHS;
    state.months = v;
    syncMonthsUI();
    render();
  }

  /* ---------------- 월별 표 ---------------- */
  function appliedPill(applied) {
    if (applied === 'cap') return '<span class="pill cap">상한</span>';
    if (applied === 'floor') return '<span class="pill floor">하한</span>';
    return '';
  }

  function renderTable(c) {
    var thead = $('month-thead');
    var tbody = $('month-tbody');
    var table = $('month-table');
    var wrap = $('month-table-wrap');
    var rows = c.mine.rows;
    var spRows = c.spouse ? c.spouse.rows : null;
    var htmlH = '', htmlB = '', htmlF = '';

    if (c.joint) {
      table.style.minWidth = '0';
      $('tbl-title').textContent = '📅 월별 수령액 표 (나 · 배우자)';
      htmlH = '<tr><th>개월차</th><th>내 급여</th><th>배우자</th><th>합계</th></tr>';
      for (var i = 0; i < rows.length; i++) {
        var r = rows[i], sr = spRows[i];
        var rateTxt = (r.month <= 6 ? '6+6 ' : '') + Math.round(r.rate * 100) + '% · 상한 ' + manwon(r.cap);
        var cls = r.applied === 'cap' ? ' class="is-cap"' : (r.applied === 'floor' ? ' class="is-floor"' : '');
        htmlB += '<tr' + cls + '>' +
          '<td><b>' + r.month + '개월차</b><em>' + esc(rateTxt) + '</em></td>' +
          '<td class="amt">' + C.fmt(r.amount) + '원' + appliedPill(r.applied) + '</td>' +
          '<td class="amt">' + C.fmt(sr.amount) + '원' + appliedPill(sr.applied) + '</td>' +
          '<td class="amt sum">' + C.fmt(r.amount + sr.amount) + '원</td>' +
          '</tr>';
      }
      htmlF = '<tr><td>총 합계 (' + c.months + '개월)</td>' +
        '<td>' + C.fmt(c.mine.total) + '원</td>' +
        '<td>' + C.fmt(c.spouse.total) + '원</td>' +
        '<td>' + C.fmt(c.coupleTotal) + '원</td></tr>';
    } else {
      table.style.minWidth = '0';
      $('tbl-title').textContent = '📅 월별 수령액 표';
      htmlH = '<tr><th>개월차</th><th>기준</th><th>지급액</th></tr>';
      for (var j = 0; j < rows.length; j++) {
        var rw = rows[j];
        var cls2 = rw.applied === 'cap' ? ' class="is-cap"' : (rw.applied === 'floor' ? ' class="is-floor"' : '');
        htmlB += '<tr' + cls2 + '>' +
          '<td><b>' + rw.month + '개월차</b><em>' + esc(rw.tierName) + '</em></td>' +
          '<td><b class="rate">' + Math.round(rw.rate * 100) + '%</b><em>상한 ' + manwon(rw.cap) + ' 원</em></td>' +
          '<td class="amt">' + C.fmt(rw.amount) + '원' + appliedPill(rw.applied) + '</td>' +
          '</tr>';
      }
      htmlF = '<tr><td colspan="2">총 합계 (' + c.months + '개월)</td><td>' + C.fmt(c.mine.total) + '원</td></tr>';
    }
    thead.innerHTML = htmlH;
    tbody.innerHTML = htmlB;
    $('month-tfoot').innerHTML = htmlF;
    wrap.scrollLeft = 0;
    var hint = $('table-scroll-hint');
    if (hint) hint.hidden = !(wrap.scrollWidth > wrap.clientWidth + 2);
  }

  /* ---------------- 렌더 ---------------- */
  function render() {
    var c = C.calcAll({
      wage: state.wage, months: state.months, order: state.order,
      joint: state.joint, spouseWage: state.spouseWage,
      care: state.care, region: state.region
    });
    state.last = c;

    // 12개월 초과 안내
    var mw = $('months-warn');
    if (state.months > 12) {
      mw.hidden = false;
      if (state.joint) {
        mw.innerHTML = '12개월을 넘는 <b>1년 6개월(18개월)</b> 육아휴직은 부모가 모두 각각 3개월 이상 사용·한부모·중증장애아동 부모 등 요건을 충족할 때 가능합니다. 여기서는 부모 모두가 같은 기간 사용한다고 가정합니다.';
      } else {
        mw.innerHTML = '<b>12개월 초과</b>는 같은 자녀를 두고 부모가 모두 각각 3개월 이상 육아휴직을 사용했거나, 한부모이거나, 장애의 정도가 심한 장애아동의 부모일 때만 1년 6개월까지 쓸 수 있습니다. 지금은 일반(나 혼자) 기준으로 계산했습니다.';
      }
    } else {
      mw.hidden = true;
    }

    // 육아휴직 급여
    if (!c.ok) {
      $('res-error').hidden = false;
      $('res-error').innerHTML = '<b>월 통상임금</b>을 입력하면 육아휴직 급여를 계산해 드립니다. (예: 3000000)';
      $('leave-body').hidden = true;
    } else {
      $('res-error').hidden = true;
      $('leave-body').hidden = false;

      $('s2-sub').textContent = '2026년 기준 · 사후지급금 폐지(매월 100% 지급) · ' +
        (c.joint ? '부모함께(6+6) 부부 합산' : '일반 육아휴직');

      if (c.joint) {
        $('lh-label').textContent = '부부 합산 육아휴직 급여 (세전)';
        $('lh-badge').textContent = '6+6 · 각 ' + c.months + '개월';
        $('lh-total').textContent = C.fmt(c.coupleTotal);
        $('lh-word').textContent = C.toKoreanAmount(c.coupleTotal);
        $('lh-oneline').innerHTML = '내 <b>' + C.won(c.mine.total) + '</b> + 배우자 <b>' + C.won(c.spouse.total) + '</b> = 부부 합산 <b>' + C.won(c.coupleTotal) + '</b>';
        $('sum-l1').textContent = '내 1~3개월';
        $('sum-l2').textContent = '내 4~6개월';
        $('sum-l3').textContent = '내 7개월 이후';
        $('couple-box').hidden = false;
        $('couple-me').textContent = C.won(c.mine.total);
        $('couple-spouse').textContent = C.won(c.spouse.total);
        $('couple-total').textContent = C.won(c.coupleTotal);
      } else {
        $('lh-label').textContent = '육아휴직 급여 총액 (세전)';
        $('lh-badge').textContent = c.months + '개월 · 일반';
        $('lh-total').textContent = C.fmt(c.mine.total);
        $('lh-word').textContent = C.toKoreanAmount(c.mine.total);
        $('lh-oneline').innerHTML = buildTierLine(c.mine);
        $('sum-l1').textContent = '1~3개월 합계';
        $('sum-l2').textContent = '4~6개월 합계';
        $('sum-l3').textContent = '7개월 이후 합계';
        $('couple-box').hidden = true;
      }
      $('sum-v1').textContent = C.won(c.mine.tiers.t1);
      $('sum-v2').textContent = C.won(c.mine.tiers.t2);
      $('sum-v3').textContent = C.won(c.mine.tiers.t3);

      // 상한·하한 경고
      var lw = $('leave-warn');
      var capCount = 0, floorCount = 0;
      c.mine.rows.forEach(function (r) { if (r.applied === 'cap') capCount++; if (r.applied === 'floor') floorCount++; });
      if (c.wage < C.FLOOR) {
        lw.hidden = false;
        lw.innerHTML = '월 통상임금(' + C.won(c.wage) + ')이 하한 70만 원보다 낮아 <b>월 70만 원 하한</b>이 적용됐습니다. 이 경우에도 월 70만 원 이상은 지급됩니다.';
      } else if (capCount > 0 && c.mine.total > 0) {
        lw.hidden = false;
        lw.innerHTML = '월 통상임금이 상한을 넘어 <b>' + capCount + '개월</b>에 상한이 적용됐습니다. 월급이 올라도 상한을 넘는 부분은 급여에 반영되지 않습니다.';
      } else {
        lw.hidden = true;
      }

      renderTable(c);

      var noteParts = [];
      noteParts.push('세전 금액이며, 실제 지급액은 통상임금 범위(상여·식대·교통비 포함 여부)·실제 휴직 일수·사업주 지급 금품에 따른 감액에 따라 달라질 수 있습니다.');
      noteParts.push('2025년 1월 1일 이후 육아휴직부터 사후지급금이 폐지되어 매월 전액(100%) 지급됩니다.');
      if (floorCount > 0) noteParts.push('하한이 적용된 달이 ' + floorCount + '개월 있습니다.');
      $('leave-note').innerHTML = noteParts.join(' ');
    }

    // 출산·육아 지원금
    var s = c.support;
    $('sup-badge').textContent = (s.order === 'second' ? '둘째 이상' : '첫째') + ' · ' + (s.care === 'home' ? '가정양육' : '어린이집') + ' · ' + REGION_SHORT[s.region];
    $('sup-total').textContent = C.fmt(s.total);
    $('sup-word').textContent = C.toKoreanAmount(s.total);
    $('sup-total2').textContent = C.won(s.total);
    $('sup-first-val').textContent = C.won(s.firstMeeting);
    $('sup-pb0-val').textContent = C.won(s.parentBenefit.age0);
    $('sup-pb1-val').textContent = C.won(s.parentBenefit.age1);
    $('sup-pb0-desc').textContent = s.care === 'daycare'
      ? '어린이집 보육료 58만 4,000원 빼고 월 41만 6,000원 × 12개월'
      : '월 100만 원 × 12개월';
    $('sup-pb1-desc').textContent = s.care === 'daycare'
      ? '보육료 51만 5,000원 > 부모급여 50만 원 → 현금 차액 없음'
      : '월 50만 원 × 12개월';
    $('sup-ca-desc').textContent = '월 ' + C.fmt(s.childAllowance.monthly) + '원 × ' + s.childAllowance.months + '개월 (만 13세 생일 전달까지)';
    $('sup-ca-val').textContent = C.won(s.childAllowance.total);
    $('sup-final-desc').textContent = '① 첫만남이용권 + ②③ 부모급여 + ④ 아동수당';
    $('sup-oneline').innerHTML = '첫만남이용권 <b>' + C.won(s.firstMeeting) + '</b> + 부모급여 <b>' + C.won(s.parentBenefit.total) + '</b> + 아동수당 <b>' + C.won(s.childAllowance.total) + '</b>';
    if (s.care === 'daycare') {
      $('sup-note').innerHTML = '어린이집을 이용하면 부모급여는 <b>영유아보육료를 먼저 바우처로 쓰고 남는 차액만 현금</b>으로 받습니다. 2026년 기준 0세는 보육료 58만 4,000원을 뺀 월 41만 6,000원, 1세는 보육료 51만 5,000원이 부모급여 50만 원보다 커서 현금 차액이 없습니다. 보육료 바우처는 별도로 신청해야 하고, 종일제 아이돌봄서비스와는 하나만 고를 수 있습니다.';
    } else {
      $('sup-note').innerHTML = '가정양육 기준입니다. 부모급여는 매월 25일에 지급되고, 부모급여·아동수당은 <b>출생일을 포함한 60일 이내</b> 신청하면 출생한 달부터 소급 지급됩니다. 아동수당 156개월은 2026년 개정(2017년 이후 출생아는 만 13세 생일 전달까지) 기준입니다.';
    }

    // 배우자 출산휴가
    renderSpouseLeave(c);

    // 일반 vs 6+6 비교
    renderCompare(c);
  }

  function buildTierLine(mine) {
    var parts = [];
    var t1 = mine.tiers.t1, t2 = mine.tiers.t2, t3 = mine.tiers.t3;
    var m1 = Math.min(3, mine.months);
    var m2 = Math.max(0, Math.min(6, mine.months) - 3);
    var m3 = Math.max(0, mine.months - 6);
    if (m1 > 0) parts.push('1~3개월 ' + C.won(t1) + (m1 > 1 ? ' (' + m1 + '개월)' : ''));
    if (m2 > 0) parts.push('4~6개월 ' + C.won(t2) + ' (' + m2 + '개월)');
    if (m3 > 0) parts.push('7개월 이후 ' + C.won(t3) + ' (' + m3 + '개월)');
    return '월 통상임금 <b>' + C.won(mine.wage) + '</b> 기준 → ' + parts.join(' + ') + ' = <b>' + C.won(mine.total) + '</b>';
  }

  function renderSpouseLeave(c) {
    var sl = c.spouseLeave;
    if (!sl) {
      $('sp-daily').textContent = '—';
      $('sp-total20').textContent = '—';
      $('sp-ins').textContent = '—';
      $('sp-gap').textContent = '—';
      $('sp-daily-desc').textContent = '월 통상임금 ÷ 209시간 × 8시간';
      $('sp-total-desc').textContent = '1일 통상임금 × 20일';
      $('sp-ins-desc').textContent = '20일분 통상임금 · 2026년 상한 1,684,210원';
      $('sp-gap-desc').textContent = '20일분 통상임금 − 고용보험 지원금';
      $('sp-note').innerHTML = '월 통상임금을 입력하면 <b>배우자 출산휴가 20일 급여</b>를 계산해 드립니다.';
      return;
    }
    $('sp-daily').textContent = C.won(sl.daily);
    $('sp-daily-desc').textContent = '월 통상임금 ' + C.fmt(sl.effWage) + '원 ÷ 209시간 × 8시간' + (sl.belowMin ? ' · 최저임금 월 2,156,880원 기준' : '');
    $('sp-total20').textContent = C.won(sl.total20);
    $('sp-total-desc').textContent = '1일 통상임금 ' + C.won(sl.daily) + ' × 20일';
    $('sp-ins').textContent = C.won(sl.insurance);
    $('sp-ins-desc').textContent = '20일분 ' + C.won(sl.total20) + ' · 2026년 상한 1,684,210원 ' + (sl.capped ? '적용' : '이내');
    $('sp-gap').textContent = C.won(sl.gap);
    $('sp-gap-desc').textContent = sl.capped
      ? '20일분 ' + C.won(sl.total20) + ' − 지원금 ' + C.won(sl.insurance)
      : '20일분이 상한 이내라 회사가 채울 차액 없음';
    if (sl.capped) {
      $('sp-note').innerHTML = '통상임금이 2026년 상한(1,684,210원)보다 많습니다. <b>우선지원대상기업</b>이면 고용보험에서 ' + C.won(sl.insurance) + '을 받고, 차액 <b>' + C.won(sl.gap) + '</b>은 회사가 지급해야 합니다.';
    } else {
      $('sp-note').innerHTML = '20일분 통상임금(' + C.won(sl.total20) + ')이 2026년 상한(1,684,210원) 이내라 <b>우선지원대상기업</b>이면 고용보험에서 전액 지원됩니다. 회사가 먼저 급여를 지급했다면 회사가 대위 신청할 수 있습니다.';
    }
  }

  function renderCompare(c) {
    $('cmp-months-label').textContent = c.months + '개월';
    $('cmp-spouse-wage-label').textContent = C.won(c.spouseWage);
    $('cmp-normal-amount').textContent = C.fmt(c.normalCouple);
    $('cmp-normal-desc').textContent = '내 ' + C.won(c.normalMe.total) + ' + 배우자 ' + C.won(c.normalSpouse.total);
    $('cmp-joint-amount').textContent = C.fmt(c.jointCouple);
    $('cmp-joint-desc').textContent = '내 ' + C.won(c.jointMe.total) + ' + 배우자 ' + C.won(c.jointSpouse.total);
    var diff = $('cmp-diff');
    if (!c.ok) {
      diff.textContent = '월 통상임금을 입력하면 6+6와 일반의 차이를 계산해 드립니다.';
    } else if (c.jointGain > 0) {
      diff.innerHTML = '<span class="is-joint">6+6 부모함께육아휴직제</span>를 쓰면 부부 합산 <b>' + C.won(c.jointGain) + '</b> 더 받습니다. (일반 부부 ' + C.won(c.normalCouple) + ' → 6+6 부부 ' + C.won(c.jointCouple) + ')';
    } else if (c.jointGain < 0) {
      diff.innerHTML = '이 조건에서는 일반 급여가 더 많습니다.';
    } else {
      diff.innerHTML = '이 조건에서는 6+6와 일반 부부 합산이 <b>같습니다</b>. (첫 1~2개월 상한이 같고 월급이 상한 이하인 경우입니다)';
    }
  }

  /* ---------------- 복사 ---------------- */
  function buildCopyText() {
    var c = state.last;
    if (!c || !c.ok) return '';
    var lines = [];
    lines.push('👶 육아휴직 급여·출산지원금 계산 결과 (2026년 기준)');
    lines.push('· 월 통상임금: ' + C.won(c.wage));
    lines.push('· 사용 기간: ' + c.months + '개월 · ' + (c.order === 'second' ? '둘째 이상' : '첫째') + ' · ' + (c.care === 'home' ? '가정양육' : '어린이집') + ' · ' + REGION_SHORT[c.region]);
    if (c.joint) {
      lines.push('· 부부 합산 육아휴직 급여(6+6): ' + C.won(c.coupleTotal) + ' (' + C.toKoreanAmount(c.coupleTotal) + ')');
      lines.push('  내 ' + C.won(c.mine.total) + ' + 배우자 ' + C.won(c.spouse.total));
    } else {
      lines.push('· 육아휴직 급여 총액: ' + C.won(c.mine.total) + ' (' + C.toKoreanAmount(c.mine.total) + ')');
    }
    lines.push('  1~3개월 ' + C.won(c.mine.tiers.t1) + ' / 4~6개월 ' + C.won(c.mine.tiers.t2) + ' / 7개월 이후 ' + C.won(c.mine.tiers.t3));
    var rowTxt = [];
    c.mine.rows.forEach(function (r) {
      var tag = r.applied === 'cap' ? '(상한)' : (r.applied === 'floor' ? '(하한)' : '');
      if (c.joint) {
        var sr = c.spouse.rows[r.month - 1];
        rowTxt.push(r.month + '개월 ' + C.won(r.amount) + tag + ' + 배우자 ' + C.won(sr.amount) + ' = ' + C.won(r.amount + sr.amount));
      } else {
        rowTxt.push(r.month + '개월 ' + C.won(r.amount) + tag);
      }
    });
    lines.push('  [월별] ' + rowTxt.join(' / '));
    var s = c.support;
    lines.push('· 출산·육아 지원금 총액: ' + C.won(s.total) + ' (' + C.toKoreanAmount(s.total) + ')');
    lines.push('  첫만남이용권 ' + C.won(s.firstMeeting) + ' + 부모급여 ' + C.won(s.parentBenefit.total) + ' + 아동수당 ' + C.won(s.childAllowance.total) + ' (' + s.childAllowance.months + '개월)');
    if (c.spouseLeave) {
      lines.push('· 배우자 출산휴가 20일: 1일 ' + C.won(c.spouseLeave.daily) + ' · 20일 ' + C.won(c.spouseLeave.total20) + ' → 고용보험 ' + C.won(c.spouseLeave.insurance) + ' + 회사 차액 ' + C.won(c.spouseLeave.gap));
    }
    lines.push('※ 2026년 기준 참고용 모의 계산 · 번제로');
    return lines.join('\n');
  }

  /* ---------------- 이벤트 ---------------- */
  function setWage(v) {
    state.wage = v;
    $('wage').value = v ? C.fmt(v) : '';
    $('wage-kr').textContent = '한글 금액: ' + C.toKoreanAmount(v);
    syncWageChips();
    if (state.spouseLinked) {
      state.spouseWage = v;
      $('spouse-wage').value = v ? C.fmt(v) : '';
      $('spouse-kr').textContent = '한글 금액: ' + C.toKoreanAmount(v);
      syncSpouseChips();
    }
    render();
  }

  function setSpouseWage(v) {
    state.spouseWage = v;
    state.spouseLinked = false;
    $('spouse-wage').value = v ? C.fmt(v) : '';
    $('spouse-kr').textContent = '한글 금액: ' + C.toKoreanAmount(v);
    syncSpouseChips();
    render();
  }

  function bind() {
    var wageEl = $('wage');
    wageEl.addEventListener('focus', function () { try { wageEl.select(); } catch (e) {} });
    wageEl.addEventListener('input', function () {
      var digits = parseDigits(wageEl.value);
      if (digits > 999999999) digits = 999999999;
      setWage(digits);
    });
    $$('.chip[data-wage]').forEach(function (b) {
      b.addEventListener('click', function () { setWage(Number(b.getAttribute('data-wage')) || 0); });
    });

    var spEl = $('spouse-wage');
    spEl.addEventListener('focus', function () { try { spEl.select(); } catch (e) {} });
    spEl.addEventListener('input', function () {
      var digits = parseDigits(spEl.value);
      if (digits > 999999999) digits = 999999999;
      setSpouseWage(digits);
    });
    $('spouse-sync').addEventListener('click', function () {
      state.spouseLinked = true;
      state.spouseWage = state.wage;
      $('spouse-wage').value = state.wage ? C.fmt(state.wage) : '';
      $('spouse-kr').textContent = '한글 금액: ' + C.toKoreanAmount(state.wage);
      syncSpouseChips();
      render();
    });
    $$('.chip[data-spouse-wage]').forEach(function (b) {
      b.addEventListener('click', function () { setSpouseWage(Number(b.getAttribute('data-spouse-wage')) || 0); });
    });

    $('months-minus').addEventListener('click', function () { setMonths(state.months - 1); });
    $('months-plus').addEventListener('click', function () { setMonths(state.months + 1); });
    $('months-range').addEventListener('input', function () { setMonths(Number(this.value)); });
    $$('.chip[data-months]').forEach(function (b) {
      b.addEventListener('click', function () { setMonths(Number(b.getAttribute('data-months'))); });
    });

    $$('.order-btn').forEach(function (b) {
      b.addEventListener('click', function () { state.order = b.getAttribute('data-order') === 'second' ? 'second' : 'first'; syncSegs(); render(); });
    });
    $$('.joint-btn').forEach(function (b) {
      b.addEventListener('click', function () {
        state.joint = b.getAttribute('data-joint') === '1';
        if (state.joint && state.spouseLinked) {
          state.spouseWage = state.wage;
          $('spouse-wage').value = state.wage ? C.fmt(state.wage) : '';
          $('spouse-kr').textContent = '한글 금액: ' + C.toKoreanAmount(state.wage);
          syncSpouseChips();
        }
        syncSegs();
        render();
      });
    });
    $$('.care-btn').forEach(function (b) {
      b.addEventListener('click', function () { state.care = b.getAttribute('data-care') === 'daycare' ? 'daycare' : 'home'; syncSegs(); render(); });
    });
    $('region').addEventListener('change', function () { state.region = this.value; render(); });

    $('copy-btn').addEventListener('click', function () {
      var txt = buildCopyText();
      if (txt) copyText(txt);
    });
  }

  function init() {
    initDefaults();
    bind();
    render();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  // 테스트용 노출
  window.ParentalLeaveApp = {
    render: render, state: state, setMonths: setMonths, setWage: setWage, setSpouseWage: setSpouseWage,
    buildCopyText: buildCopyText
  };
})();
