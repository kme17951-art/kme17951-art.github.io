/* 머니계산소 - 화면 연결 스크립트 */
(function () {
  'use strict';

  var M = window.MoneyCalc;
  if (!M) return;

  function $(id) { return document.getElementById(id); }

  function num(id) {
    var el = $(id);
    if (!el) return 0;
    var v = parseFloat(String(el.value).replace(/,/g, ''));
    return isFinite(v) ? v : 0;
  }

  function str(id) {
    var el = $(id);
    return el ? el.value : '';
  }

  function chk(id) {
    var el = $(id);
    return !!(el && el.checked);
  }

  function fmt(n) {
    if (!isFinite(n)) n = 0;
    n = Math.round(n);
    var neg = n < 0;
    var str = String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return (neg ? '-' : '') + str;
  }

  function won(n) { return fmt(n) + '원'; }

  function range(a, b) { return won(a) + ' ~ ' + won(b); }

  function row(label, value, cls) {
    return '<div class="row' + (cls ? ' ' + cls : '') + '"><span class="k">' + label +
      '</span><span class="v">' + value + '</span></div>';
  }

  function topBox(label, big, small, note) {
    return '<div class="result-top"><div class="label">' + label + '</div>' +
      '<div class="big">' + big + (small ? '<small>' + small + '</small>' : '') + '</div>' +
      (note ? '<div class="note">' + note + '</div>' : '') + '</div>';
  }

  function banner(text, kind) {
    return '<div class="banner ' + (kind || 'info') + '">' + text + '</div>';
  }

  function explain(text) {
    return '<p class="explain">' + text + '</p>';
  }

  /* 숫자 0 개수를 헷갈리지 않도록 한글 금액으로 보여 줍니다. 6500000 → "650만 원" */
  function koreanWon(n) {
    n = Math.round(n);
    if (!(n > 0)) return '';
    var eok = Math.floor(n / 100000000);
    var man = Math.floor((n % 100000000) / 10000);
    var rest = n % 10000;
    var s = '';
    if (eok) s += fmt(eok) + '억 ';
    if (man) s += fmt(man) + '만 ';
    if (rest) s += fmt(rest);
    s = s.replace(/\s+$/, '');
    return s + (rest ? '원' : ' 원');
  }

  var WON_HINTS = [
    ['pay-wage', 'pay-wage-hint'],
    ['sev-wage', 'sev-wage-hint'],
    ['sev-bonus', 'sev-bonus-hint'],
    ['sev-leave', 'sev-leave-hint'],
    ['ben-wage', 'ben-wage-hint'],
    ['ben-bonus', 'ben-bonus-hint'],
    ['loan-amount', 'loan-amount-hint']
  ];

  function syncWonHints() {
    for (var i = 0; i < WON_HINTS.length; i++) {
      var inp = $(WON_HINTS[i][0]);
      var out = $(WON_HINTS[i][1]);
      if (!inp || !out) continue;
      var v = parseFloat(String(inp.value).replace(/,/g, ''));
      out.innerHTML = isFinite(v) && v > 0 ? '= ' + koreanWon(v) : '';
    }
  }

  /* ------------------------------------------------ 1. 주휴수당 */
  function calcPay() {
    var wage = num('pay-wage');
    var hours = num('pay-hours');
    var r = M.weeklyHolidayPay({ hourlyWage: wage, weeklyHours: hours });
    var html = '';

    if (hours < 15) {
      html += topBox('주휴수당', '0', '원', '주 소정근로시간 ' + hours + '시간 — 15시간 미만');
      html += banner('4주 평균 1주 소정근로시간이 <b>15시간 미만</b>이면 주휴일 규정이 적용되지 않아 주휴수당이 발생하지 않습니다.<br>' +
        '<b>해결 방법</b> — 근로계약서의 주 근무시간과 실제 출퇴근 기록으로 4주 평균을 계산해 보시기 바랍니다. 15시간을 넘는 주가 있으면 그 주부터 발생할 수 있습니다. 15시간이 안 되더라도 <b>일한 시간만큼의 임금</b>은 반드시 받아야 합니다.', 'warn');
      html += '<div class="rows">' +
        row('1주 근로 급여', won(r.weeklyWorkPay)) +
        row('월 예상 급여(4.345주)', won(r.monthlyWorkPay)) + '</div>';
    } else {
      html += topBox('1주 주휴수당', fmt(r.weeklyHolidayPay), '원',
        '시급 ' + won(wage) + ' · 주 ' + hours + '시간 · 1일 소정근로 ' + (Math.round(r.holidayHours * 100) / 100) + '시간');
      html += '<div class="rows">' +
        row('1주 근로 급여(소정근로분)', won(r.weeklyWorkPay)) +
        row('1주 합계(근로 + 주휴)', won(r.weeklyTotal), 'hl') +
        row('월 예상 주휴수당 (×4.345주)', won(r.monthlyHolidayPay)) +
        row('월 예상 총 급여', won(r.monthlyTotal)) + '</div>';
      var hh = Math.round(r.holidayHours * 100) / 100;
      html += explain('계산: 주 ' + r.weeklyHours + '시간 ÷ 40 × 8 = <b>1일 ' + hh +
        '시간</b>분 → ' + hh + '시간 × 시급 ' + won(wage) + ' = <b>' + won(r.weeklyHolidayPay) +
        '</b>. 이 주휴수당은 그 주에 일해서 받는 급여 ' + won(r.weeklyWorkPay) + '에 <b>더해서</b> 받는 돈입니다.');
    }

    if (wage > 0 && wage < 10320) {
      html += banner('입력한 시급이 <b>2026년 최저임금 10,320원</b>보다 낮습니다. 최저임금 미만은 법 위반이며, 최저임금 기준으로 다시 계산해야 합니다.', 'warn');
    } else if (wage >= 10320 && wage < 10700) {
      html += banner('2027년 최저임금은 <b>10,700원</b>입니다. 2027년 근무분부터는 이 금액 이상을 받아야 합니다.', 'info');
    }
    html += banner('월 환산은 4.345주(365÷7÷12) 기준이라, 최저임금 고시의 월 환산액(209시간)과 몇 천 원 차이가 날 수 있습니다.', 'info');
    $('pay-result').innerHTML = html;
  }

  /* ------------------------------------------------ 2. 퇴직금 */
  function calcSeverance() {
    var r = M.severancePay({
      startDate: str('sev-start'),
      endDate: str('sev-end'),
      last3MonthWage: num('sev-wage'),
      annualBonus: num('sev-bonus'),
      annualLeavePay: num('sev-leave'),
      weeklyHours: num('sev-weekly')
    });
    var html = '';

    if (!r.ok) {
      html = topBox('퇴직금', '—', '', '') + banner(r.reason, 'warn');
      $('sev-result').innerHTML = html;
      return;
    }

    html += topBox('예상 퇴직금(세전)', fmt(r.severance), '원',
      '재직 ' + fmt(r.daysEmployed) + '일 (약 ' + (Math.round(r.serviceYears * 100) / 100) + '년) · 1일 평균임금 ' + won(r.avgDailyWage));

    if (!r.eligible) {
      html += banner(r.reason, 'warn');
      html += banner(r.daysEmployed < 365
        ? '<b>해결 방법</b> — 1년을 채운 뒤 퇴사하면 그 시점 기준으로 다시 계산됩니다. 취업규칙이나 근로계약에서 퇴직금을 따로 정했다면 1년 미만이어도 받을 수 있으니 사내 규정을 확인해 보시기 바랍니다.'
        : '<b>해결 방법</b> — 실제 근무표로 4주 평균 근무시간을 확인해 보시기 바랍니다. 주 15시간을 넘긴 주가 있다면 그 기간이 반영될 수 있습니다. 판단이 어려우면 고용노동부 상담(1350)에 문의하시기 바랍니다.', 'info');
    }

    html += explain('계산: 최근 3개월 임금 <b>' + won(r.wageTotal) + '</b> ÷ ' + r.avgPeriodDays +
      '일 = 하루 <b>' + won(r.avgDailyWage) + '</b> → 하루 평균임금 × 30일 × (재직 ' +
      fmt(r.daysEmployed) + '일 ÷ 365) = <b>' + won(r.severance) + '</b>.');

    html += '<div class="rows">' +
      row('재직일수', fmt(r.daysEmployed) + '일') +
      row('평균임금 산정기간', r.avgPeriodStart + ' ~ ' + str('sev-end') + ' (' + r.avgPeriodDays + '일)') +
      row('3개월 임금 총액', won(r.wage3)) +
      row('+ 상여금 3개월분(×3/12)', won(r.bonusIncluded)) +
      row('+ 연차수당 3개월분(×3/12)', won(r.leaveIncluded)) +
      row('평균임금 산정 임금 합계', won(r.wageTotal)) +
      row('1일 평균임금', won(r.avgDailyWage), 'hl') +
      row('월 평균임금(30일)', won(r.monthlyAvgWage)) +
      row('퇴직금 = 평균임금 × 30 × (재직일수÷365)', won(r.severance)) +
      '</div>';
    html += banner('세전 금액입니다. 실제 지급액은 퇴직소득세를 뺀 금액이며, 평균임금이 통상임금보다 적으면 통상임금으로 계산해야 합니다.', 'info');
    $('sev-result').innerHTML = html;
  }

  /* ------------------------------------------------ 3. 실업급여 */
  function calcBenefit() {
    var r = M.unemploymentBenefit({
      separationDate: str('ben-date'),
      age: num('ben-age'),
      insuredMonths: num('ben-months'),
      last3MonthWage: num('ben-wage'),
      annualBonus: num('ben-bonus'),
      dailyWorkHours: num('ben-hours'),
      disabled: chk('ben-disabled')
    });
    var html = '';

    html += topBox('1일 구직급여(예상)', fmt(r.dailyBenefit), '원',
      r.ruleYear + '년 기준 · 소정급여일수 ' + r.benefitDays + '일 · 월 환산 약 ' + won(r.monthly));

    html += explain('계산: 이직 전 3개월 평균임금의 60%(' + won(r.baseDaily * 0.6) +
      ')를 상·하한과 비교해 하루 <b>' + won(r.dailyBenefit) + '</b> → 하루 수급액 × 소정급여일수 ' +
      r.benefitDays + '일 = 총 <b>' + won(r.total) + '</b>.');

    html += '<div class="rows">' +
      row('이직 전 3개월 총일수', r.avgPeriodDays + '일') +
      row('1일 평균임금(기초일액 산정)', won(r.avgDailyWage)) +
      row(r.baseCapped ? '기초일액(상한 ' + won(r.capDaily) + ' 적용)' : '기초일액', won(r.baseDaily)) +
      row('× 60%', won(r.baseDaily * 0.6)) +
      row('하한액(최저임금×시간×80%)', won(r.floorDaily)) +
      row('적용 1일 구직급여', won(r.dailyBenefit), 'hl') +
      row('소정급여일수 (' + (r.ageBand === 'over50' ? '50세 이상·장애인' : '50세 미만') + ')', r.benefitDays + '일') +
      row('총 예상 수급액', won(r.total), 'hl') +
      '</div>';

    if (r.applied === 'floor') {
      html += banner('평균임금의 60%가 하한액보다 낮아 <b>하한액 ' + won(r.floorDaily) + '</b>이 적용되었습니다.', 'info');
    } else if (r.applied === 'cap') {
      html += banner(r.capByFloor
        ? '하한액이 상한액보다 높아 <b>상한액 ' + won(r.capDaily) + '</b>이 적용되었습니다.'
        : '평균임금이 높아 <b>상한액 ' + won(r.capDaily) + '</b>이 적용되었습니다.', 'info');
    }
    if (!r.meetsInsuredDays) {
      html += banner('입력한 고용보험 가입기간은 약 ' + fmt(r.insuredDays) + '일입니다. 이직 전 18개월 중 <b>피보험단위기간 180일</b>을 채워야 수급자격이 인정됩니다.', 'warn');
      html += banner('<b>해결 방법</b> — 고용24(www.work24.go.kr)에서 ‘피보험자격 이력’을 조회하면 실제로 임금을 받은 날(유급일수)을 확인할 수 있습니다. 이전 직장 기간은 3년 이내면 합산되니 가입기간을 다시 확인해 보시기 바랍니다.', 'info');
    }
    if (r.note) html += banner(r.note, 'warn');
    html += banner('실업 신고 후 <b>7일 대기기간</b>은 지급되지 않으며, 이직일 다음 날부터 <b>12개월</b> 안에 받아야 합니다. 실제 금액은 고용센터의 수급자격 결정으로 확정됩니다.', 'info');
    $('ben-result').innerHTML = html;
  }

  /* ------------------------------------------------ 4. 대출 이자 */
  var lastLoan = null;
  var loanExpanded = false;

  function methodName(m) {
    if (m === 'equalPrincipal') return '원금균등분할상환';
    if (m === 'bullet') return '만기일시상환';
    return '원리금균등분할상환';
  }

  function loanScheduleHtml(res) {
    var rows = loanExpanded ? res.schedule : res.schedule.slice(0, 12);
    var html = '<div class="table-wrap"><table><thead><tr><th>회차</th><th>상환액</th><th>원금</th><th>이자</th><th>잔액</th></tr></thead><tbody>';
    for (var i = 0; i < rows.length; i++) {
      var s = rows[i];
      html += '<tr><td>' + s.month + '</td><td>' + fmt(s.payment) + '</td><td>' + fmt(s.principal) +
        '</td><td>' + fmt(s.interest) + '</td><td>' + fmt(s.balance) + '</td></tr>';
    }
    html += '</tbody></table></div>';
    if (res.schedule.length > 12 && !loanExpanded) {
      html += '<p class="src" style="font-size:12.5px;color:var(--muted);margin-top:8px;">1~12회차만 표시했습니다. 전체 ' + res.schedule.length + '회차는 아래 버튼으로 확인하시기 바랍니다.</p>';
    }
    return html;
  }

  var MAX_LOAN_MONTHS = 600; /* 50년 — 매우 큰 기간 입력으로 상환 스케줄이 폭주하지 않게 상한을 둡니다 */

  function calcLoan() {
    var principal = num('loan-amount');
    var rate = num('loan-rate');
    var months = Math.round(num('loan-months'));
    var method = str('loan-method');
    if (months < 1) months = 1;
    if (months > MAX_LOAN_MONTHS) {
      months = MAX_LOAN_MONTHS;
      var monthsEl = $('loan-months');
      if (monthsEl) monthsEl.value = String(MAX_LOAN_MONTHS);
    }
    var grace = Math.round(num('loan-grace'));
    if (grace < 0) grace = 0;
    if (grace > months - 1) {
      grace = months - 1;
      var graceEl = $('loan-grace');
      if (graceEl) graceEl.value = String(grace);
    }

    var r = M.loan({
      principal: principal, annualRatePct: rate, months: months,
      method: method, graceMonths: grace
    });
    lastLoan = r;

    var bigLabel = method === 'equalPrincipal'
      ? '첫 달 상환액 (매달 감소)'
      : method === 'bullet' ? '매달 이자 (만기 원금 상환)' : '매달 상환액';
    var bigValue = method === 'equalPrincipal' ? r.monthlyFirst : r.monthlyAfterGrace;

    var html = topBox(bigLabel, fmt(bigValue), '원',
      methodName(method) + ' · ' + months + '개월 · 연 ' + rate + '%' + (r.graceMonths ? ' · 거치 ' + r.graceMonths + '개월' : ''));

    html += explain('계산: 원금 <b>' + won(principal) + '</b>에 연 ' + rate + '% 이자를 붙여 ' + months +
      '개월로 나누어 갚습니다. 이자로만 <b>' + won(r.totalInterest) + '</b>, 원금까지 합쳐 <b>' +
      won(r.totalPayment) + '</b>을 내게 됩니다.');

    html += '<div class="rows">' +
      row('대출원금', won(principal)) +
      row('총 이자', won(r.totalInterest), 'minus') +
      row('총 상환액(원금 + 이자)', won(r.totalPayment), 'hl') +
      row('총 상환 횟수', months + '회') +
      (method === 'equalPrincipal'
        ? row('마지막 달 상환액', won(r.monthlyLast))
        : method === 'bullet'
          ? row('만기 상환액(원금 + 이자)', won(r.monthlyLast))
          : row('마지막 달 상환액', won(r.monthlyLast))) +
      '</div>';

    if (r.graceMonths > 0 && method !== 'bullet') {
      html += banner('거치 ' + r.graceMonths + '개월 동안은 이자만 내고(' + won(r.schedule[0].payment) + '), 이후 ' +
        (months - r.graceMonths) + '개월 동안 원금을 나눠 갚습니다.', 'info');
    }

    html += '<div style="margin-top:12px;"><button class="btn ghost small" type="button" id="loan-toggle">' +
      (loanExpanded ? '상환 스케줄 접기' : '전체 상환 스케줄 보기') + '</button></div>';
    html += loanScheduleHtml(r);

    $('loan-result').innerHTML = html;
    var btn = $('loan-toggle');
    if (btn) {
      btn.addEventListener('click', function () {
        loanExpanded = !loanExpanded;
        calcLoan();
      });
    }
  }

  /* ------------------------------------------------ 5-a. 이사 */
  function calcMove() {
    var r = M.movingEstimate({
      pyeong: num('mv-pyeong'),
      method: str('mv-method'),
      distance: str('mv-distance'),
      load: str('mv-load'),
      date: str('mv-date'),
      fromFloor: num('mv-from-floor'),
      toFloor: num('mv-to-floor'),
      fromElevator: chk('mv-from-elev'),
      toElevator: chk('mv-to-elev'),
      acUnits: num('mv-ac'),
      piano: chk('mv-piano'),
      waste: chk('mv-waste')
    });

    var html = topBox('예상 이사비용 범위', fmt(r.min) + ' ~ ' + fmt(r.max), '원',
      r.pyeong + '평 · ' + r.methodLabel + ' · ' + r.ton + ' 기준 · 중간값 약 ' + won(r.mid));

    html += '<div class="rows">';
    for (var i = 0; i < r.breakdown.length; i++) {
      var b = r.breakdown[i];
      var v = b.min < 0 && b.max < 0 ? '−' + range(-b.max, -b.min) : range(b.min, b.max);
      html += row(b.label, v, i === 0 ? 'hl' : (b.min < 0 ? 'minus' : ''));
    }
    html += row('<b>총 예상 범위</b>', '<b>' + range(r.min, r.max) + '</b>') + '</div>';
    html += explain('계산: ' + r.pyeong + '평 기본 시세에 거리(' + r.distanceLabel + ')·짐 양(' + r.loadLabel +
      ')·날짜(' + r.dateLabel + ') 계수를 곱하고, 층수·사다리차·옵션 비용을 더한 <b>범위</b>입니다. 실제 견적은 이 범위 안이나 밖에서 정해질 수 있습니다.');

    // 입주청소까지 함께 볼 때: 이사 + 청소 + 예비비
    if (chk('mv-clean')) {
      var cl = M.cleaningEstimate({ pyeong: r.pyeong, type: 'movein', condition: 'new' });
      var totalMin = r.min + cl.min;
      var totalMax = r.max + cl.max;
      html += '<div class="rows" style="margin-top:12px;">' +
        row('입주·이사청소(빈집) 추가 예상', range(cl.min, cl.max)) +
        row('이사 + 청소 합계', range(totalMin, totalMax), 'hl') +
        row('예비비 10% (예상)', range(Math.round(totalMin * 0.1 / 10000) * 10000, Math.round(totalMax * 0.1 / 10000) * 10000)) +
        row('<b>총 준비 금액(예상)</b>', '<b>' + range(Math.round(totalMin * 1.1 / 10000) * 10000, Math.round(totalMax * 1.1 / 10000) * 10000) + '</b>') +
        '</div>';
      html += banner('청소는 보통 이사업체와 별도 업체에 맡깁니다. 짐을 다 뺀 뒤 청소가 들어가므로 이사일과 청소일 사이에 하루를 두는 일정이 일반적입니다.', 'info');
    }

    html += '<div class="rows" style="margin-top:12px;">' +
      row('적용 조건', r.distanceLabel + ' · ' + r.loadLabel + ' · ' + r.dateLabel) +
      row('차량 톤수(참고)', r.ton) +
      (r.sadariSides.length ? row('사다리차 적용', r.sadariSides.join(' · ') + ' (엘리베이터 없음)') : '') +
      '</div>';

    if (r.warnYongdal) {
      html += banner('15평을 넘는 집을 용달(짐 운반만)로 진행하면 운반 횟수가 늘어 실제 금액이 위 범위를 넘을 수 있습니다. 이 경우 반포장·포장이사가 더 경제적일 수 있습니다.', 'warn');
    }
    html += banner('2026년 공개 시세를 교차 참고한 <b>추정 범위</b>입니다. 부가세·승강기 사용료·보양비·도서 지역 배편은 포함하지 않았고, 실제 금액은 방문(또는 사진) 견적으로 확정됩니다.', 'info');
    $('mv-result').innerHTML = html;
  }

  /* ------------------------------------------------ 5-b. 청소 */
  function calcClean() {
    var r = M.cleaningEstimate({
      pyeong: num('cl-pyeong'),
      type: str('cl-type'),
      condition: str('cl-cond'),
      acUnits: num('cl-ac'),
      outerWindow: chk('cl-window'),
      sterilize: chk('cl-sterilize'),
      dust: chk('cl-dust'),
      balcony: chk('cl-balcony')
    });

    var html = topBox('예상 청소비용 범위', fmt(r.min) + ' ~ ' + fmt(r.max), '원',
      r.pyeong + '평 · ' + r.typeLabel + ' · ' + r.conditionLabel + ' · 중간값 약 ' + won(r.mid));

    html += '<div class="rows">';
    for (var i = 0; i < r.breakdown.length; i++) {
      var b = r.breakdown[i];
      html += row(b.label, range(b.min, b.max), i === 0 ? 'hl' : '');
    }
    html += row('<b>총 예상 범위</b>', '<b>' + range(r.min, r.max) + '</b>') + '</div>';
    html += explain('계산: ' + r.pyeong + '평 × 평당 단가(' + r.typeLabel + ', ' + r.conditionLabel +
      ')에 선택한 옵션 금액을 더한 <b>범위</b>입니다. 15평 이하 소형은 최소 시공비가 적용됩니다.');

    html += '<div class="rows" style="margin-top:12px;">' +
      row('예상 투입 인원', r.staff) +
      row('예상 작업 시간', r.hours) +
      '</div>';
    html += banner('2026년 청소 업체·플랫폼 공개 요금을 교차 참고한 <b>추정 범위</b>입니다. 15평 이하 소형은 최소 시공비가 적용되고, 부가세 별도인 경우가 있습니다.', 'info');
    $('cl-result').innerHTML = html;
  }

  /* ------------------------------------------------ 연결 */
  function bind(sectionId, fn) {
    var section = $(sectionId);
    if (!section) return;
    var fields = section.querySelectorAll('input, select');
    for (var i = 0; i < fields.length; i++) {
      fields[i].addEventListener('input', fn);
      fields[i].addEventListener('change', fn);
    }
    fn();
  }

  bind('pay', calcPay);
  bind('severance', calcSeverance);
  bind('benefit', calcBenefit);
  bind('loan', calcLoan);
  bind('move', function () { calcMove(); calcClean(); });

  /* 금액 입력 → 한글 금액 헬퍼 갱신 */
  document.addEventListener('input', syncWonHints);
  document.addEventListener('change', syncWonHints);
  syncWonHints();

  /* 긴 페이지에서 바로 맨 위로 (모바일 기준 700px 내려가면 표시) */
  var toTop = $('to-top');
  if (toTop) {
    toTop.addEventListener('click', function () {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
    if (window.addEventListener) {
      window.addEventListener('scroll', function () {
        if (toTop.classList && toTop.classList.toggle) {
          toTop.classList.toggle('show', window.pageYOffset > 700);
        }
      });
    }
  }

  /* 탭 */
  var tabMove = $('tab-move');
  var tabClean = $('tab-clean');
  function selectTab(which) {
    var isMove = which === 'move';
    tabMove.setAttribute('aria-selected', isMove ? 'true' : 'false');
    tabClean.setAttribute('aria-selected', isMove ? 'false' : 'true');
    $('panel-move').hidden = !isMove;
    $('panel-clean').hidden = isMove;
  }
  if (tabMove && tabClean) {
    tabMove.addEventListener('click', function () { selectTab('move'); });
    tabClean.addEventListener('click', function () { selectTab('clean'); });
  }

  /* 개인정보처리방침 모달 */
  var modal = $('modal-privacy');
  function openModal() {
    if (!modal) return;
    modal.classList.add('open');
    document.body.style.overflow = 'hidden';
  }
  function closeModal() {
    if (!modal) return;
    modal.classList.remove('open');
    document.body.style.overflow = '';
  }
  var triggers = document.querySelectorAll('[data-modal]');
  for (var t = 0; t < triggers.length; t++) {
    triggers[t].addEventListener('click', function (e) {
      e.preventDefault();
      openModal();
    });
  }
  var closers = document.querySelectorAll('[data-close-modal]');
  for (var c = 0; c < closers.length; c++) {
    closers[c].addEventListener('click', closeModal);
  }
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') closeModal();
  });
})();
