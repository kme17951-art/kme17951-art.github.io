/*!
 * 머니계산소 - 한국인 돈 계산기 계산 엔진
 * 기준: 2026년 최저임금 고시(고용노동부 고시 제2025-?), 2027년 최저임금 고시(고시 제2026-60호),
 *       근로기준법·근로기준법 시행령, 고용보험법·시행령(2026.1.1. 이후 이직자 기준)
 * 브라우저에서는 window.MoneyCalc, Node/테스트에서는 module.exports 로 노출됩니다.
 */
(function (root, factory) {
  'use strict';
  var api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.MoneyCalc = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var DAY = 24 * 60 * 60 * 1000;
  var WEEKS_PER_MONTH = 365 / 7 / 12; // 4.345238...

  /* ---------------------------------------------------------------
   * 공통 유틸
   * ------------------------------------------------------------- */

  function fmtNum(n) {
    n = Math.round(n);
    var neg = n < 0;
    var str = String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return (neg ? '-' : '') + str;
  }

  function roundWon(n) {
    if (!isFinite(n)) return 0;
    return Math.round(n);
  }

  function roundTo(n, unit) {
    if (!isFinite(n)) return 0;
    return Math.round(n / unit) * unit;
  }

  function toNumber(v) {
    if (v === null || v === undefined || v === '') return 0;
    var n = typeof v === 'number' ? v : parseFloat(String(v).replace(/[,\s원]/g, ''));
    return isFinite(n) ? n : 0;
  }

  // 'YYYY-MM-DD' -> UTC epoch (일 단위 계산에서 시간대 영향 제거)
  function parseDate(s) {
    if (!s) return null;
    var m = String(s).match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    if (!m) return null;
    return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  }

  function addMonths(epoch, months) {
    var d = new Date(epoch);
    var y = d.getUTCFullYear();
    var mo = d.getUTCMonth() + months;
    var day = d.getUTCDate();
    var targetY = y + Math.floor(mo / 12);
    var targetM = ((mo % 12) + 12) % 12;
    var lastDay = new Date(Date.UTC(targetY, targetM + 1, 0)).getUTCDate();
    return Date.UTC(targetY, targetM, Math.min(day, lastDay));
  }

  function daysBetween(fromEpoch, toEpoch) {
    return Math.round((toEpoch - fromEpoch) / DAY);
  }

  /* ---------------------------------------------------------------
   * 1. 주휴수당 계산기
   *    - 주 15시간 이상(4주 평균) 근로 + 1주 소정근로일 개근 시 발생
   *    - 주휴수당 = 1일 소정근로시간 × 시급
   *    - 1일 소정근로시간 = (주 소정근로시간 ÷ 40) × 8  (주 40시간 초과분은 제외)
   * ------------------------------------------------------------- */
  function weeklyHolidayPay(input) {
    input = input || {};
    var wage = Math.max(0, toNumber(input.hourlyWage));
    var rawHours = Math.max(0, toNumber(input.weeklyHours));
    var cappedHours = Math.min(rawHours, 40);
    var eligible = rawHours >= 15;

    var holidayHours = eligible ? (cappedHours / 40) * 8 : 0;
    var weeklyHoliday = roundWon(holidayHours * wage);
    var weeklyWork = roundWon(cappedHours * wage);

    return {
      eligible: eligible,
      hourlyWage: wage,
      rawWeeklyHours: rawHours,
      weeklyHours: cappedHours,
      holidayHours: holidayHours,
      weeklyHolidayPay: weeklyHoliday,
      weeklyWorkPay: weeklyWork,
      weeklyTotal: weeklyHoliday + weeklyWork,
      monthlyHolidayPay: roundWon(weeklyHoliday * WEEKS_PER_MONTH),
      monthlyWorkPay: roundWon(weeklyWork * WEEKS_PER_MONTH),
      monthlyTotal: roundWon((weeklyHoliday + weeklyWork) * WEEKS_PER_MONTH),
      monthlyHours: (cappedHours + holidayHours) * WEEKS_PER_MONTH,
      yearlyHolidayPay: roundWon(weeklyHoliday * WEEKS_PER_MONTH * 12)
    };
  }

  /* ---------------------------------------------------------------
   * 2. 퇴직금 계산기
   *    - 계속근로 1년 이상, 4주 평균 주 15시간 이상
   *    - 1일 평균임금 = (퇴직일 이전 3개월 임금총액) ÷ 그 기간의 총일수
   *      * 3개월 임금총액에는 3개월분 상여금·연차수당이 포함됨
   *      * 연간 상여금·연차수당만 아는 경우 3/12 을 반영
   *    - 퇴직금 = 1일 평균임금 × 30일 × (재직일수 ÷ 365)
   * ------------------------------------------------------------- */
  function severancePay(input) {
    input = input || {};
    var start = parseDate(input.startDate);
    var end = parseDate(input.endDate);
    var result = {
      ok: false,
      reason: '',
      daysEmployed: 0,
      serviceYears: 0,
      avgPeriodDays: 0,
      wageTotal: 0,
      avgDailyWage: 0,
      severance: 0
    };

    if (!start || !end) {
      result.reason = '입사일과 퇴사일을 모두 입력하시기 바랍니다.';
      return result;
    }
    if (end < start) {
      result.reason = '퇴사일이 입사일보다 빠릅니다. 날짜를 확인하시기 바랍니다.';
      return result;
    }

    var daysEmployed = daysBetween(start, end) + 1;
    var avgStartInclusive = addMonths(end, -3);
    var avgPeriodDays = daysBetween(avgStartInclusive, end); // 3개월 기간의 총 일수

    var wage3 = Math.max(0, toNumber(input.last3MonthWage));
    var annualBonus = Math.max(0, toNumber(input.annualBonus));
    var annualLeavePay = Math.max(0, toNumber(input.annualLeavePay));
    var bonusIncluded = annualBonus * 3 / 12;
    var leaveIncluded = annualLeavePay * 3 / 12;

    var wageTotal = wage3 + bonusIncluded + leaveIncluded;
    var avgDaily = avgPeriodDays > 0 ? wageTotal / avgPeriodDays : 0;

    var weeklyHours = input.weeklyHours === undefined || input.weeklyHours === ''
      ? 40 : Math.max(0, toNumber(input.weeklyHours));
    var eligible = daysEmployed >= 365 && weeklyHours >= 15;

    var severance = eligible ? avgDaily * 30 * (daysEmployed / 365) : 0;

    result.ok = true;
    result.eligible = eligible;
    result.daysEmployed = daysEmployed;
    result.serviceYears = daysEmployed / 365;
    result.avgPeriodStart = new Date(avgStartInclusive).toISOString().slice(0, 10);
    result.avgPeriodDays = avgPeriodDays;
    result.wage3 = wage3;
    result.bonusIncluded = roundWon(bonusIncluded);
    result.leaveIncluded = roundWon(leaveIncluded);
    result.wageTotal = roundWon(wageTotal);
    result.avgDailyWage = roundWon(avgDaily);
    result.severance = eligible ? roundWon(severance) : 0;
    result.monthlyAvgWage = roundWon(avgDaily * 30);
    result.weeklyHours = weeklyHours;
    if (!eligible) {
      result.reason = daysEmployed < 365
        ? '계속근로기간이 1년 미만이라 법정 퇴직금 지급 대상이 아닙니다.'
        : '4주 평균 소정근로시간이 주 15시간 미만이면 퇴직금 지급 대상이 아닙니다.';
    }
    return result;
  }

  /* ---------------------------------------------------------------
   * 3. 실업급여(구직급여) 모의계산기
   *    2026.1.1. 이후 이직자: 상한 68,100원(기초일액 113,500원의 60%)
   *                          하한 66,048원 (2026 최저임금 10,320원 × 8h × 80%)
   *    2025.12.31. 이전 이직자: 상한 66,000원(기초일액 110,000원), 하한 64,192원
   *    구직급여일액 = min(max(기초일액 × 60%, 하한), 상한)
   *    소정급여일수: 이직일 현재 연령 × 피보험기간 (고용보험법 별표 1)
   * ------------------------------------------------------------- */
  var BENEFIT_RULES = {
    2025: { capDaily: 66000, baseCap: 110000, minWage: 10030 },
    2026: { capDaily: 68100, baseCap: 113500, minWage: 10320 },
    2027: { capDaily: 68100, baseCap: 113500, minWage: 10700 } // 2027 상한은 개편 논의 중, 2026 기준 유지
  };

  var BENEFIT_DAYS = {
    under50: [120, 150, 180, 210, 240],
    over50: [120, 180, 210, 240, 270]
  };

  function benefitDaysFor(age, insuredMonths, disabled) {
    var years = insuredMonths / 12;
    var idx;
    if (years < 1) idx = 0;
    else if (years < 3) idx = 1;
    else if (years < 5) idx = 2;
    else if (years < 10) idx = 3;
    else idx = 4;
    var table = (age >= 50 || disabled) ? BENEFIT_DAYS.over50 : BENEFIT_DAYS.under50;
    return { days: table[idx], bandIndex: idx };
  }

  function unemploymentBenefit(input) {
    input = input || {};
    var sep = parseDate(input.separationDate);
    var today = parseDate('2026-12-17');
    var refDate = sep || today;
    var year = new Date(refDate).getUTCFullYear();
    var ruleYear = year <= 2025 ? 2025 : 2026;
    if (year >= 2027) ruleYear = 2027;
    var rule = BENEFIT_RULES[ruleYear];

    var age = Math.max(0, toNumber(input.age));
    var insuredMonths = Math.max(0, toNumber(input.insuredMonths));
    var disabled = !!input.disabled;
    var dailyHours = input.dailyWorkHours === undefined || input.dailyWorkHours === ''
      ? 8 : Math.max(1, Math.min(8, toNumber(input.dailyWorkHours)));

    var wage3 = Math.max(0, toNumber(input.last3MonthWage));
    var annualBonus = Math.max(0, toNumber(input.annualBonus));
    var avgPeriodDays = 92;
    if (sep) {
      avgPeriodDays = daysBetween(addMonths(sep, -3), sep);
    }
    var wageTotal = wage3 + annualBonus * 3 / 12;
    var avgDaily = avgPeriodDays > 0 ? wageTotal / avgPeriodDays : 0;

    var baseDaily = Math.min(avgDaily, rule.baseCap);
    var baseCapped = avgDaily > rule.baseCap;
    var raw = baseDaily * 0.6;
    /* 하한액이 상한액을 넘지 않도록 cap 처리 (2027년 최저임금 기준 하한 68,480원 > 상한 68,100원 모순 방지) */
    var floorDaily = Math.min(Math.floor(rule.minWage * dailyHours * 0.8), rule.capDaily);
    var floorCapped = floorDaily >= rule.capDaily;
    var dailyBenefit = Math.min(Math.max(raw, floorDaily), rule.capDaily);
    var appliedCap = 'none';
    if (raw >= rule.capDaily) appliedCap = 'cap';
    else if (raw <= floorDaily) appliedCap = floorCapped ? 'cap' : 'floor';
    var capByFloor = appliedCap === 'cap' && floorCapped && raw < rule.capDaily;

    var bd = benefitDaysFor(age, insuredMonths, disabled);
    var entitledMinDays = 180; // 피보험단위기간 180일 이상
    var insuredDays = Math.round(insuredMonths * 30.4);

    return {
      ruleYear: ruleYear,
      separationDate: sep ? new Date(sep).toISOString().slice(0, 10) : '',
      avgPeriodDays: avgPeriodDays,
      wageTotal: roundWon(wageTotal),
      avgDailyWage: roundWon(avgDaily),
      baseDaily: roundWon(baseDaily),
      baseCapped: baseCapped,
      capDaily: rule.capDaily,
      floorDaily: floorDaily,
      floorCapped: floorCapped,
      capByFloor: capByFloor,
      dailyBenefit: roundWon(dailyBenefit),
      applied: appliedCap,
      benefitDays: bd.days,
      ageBand: (age >= 50 || disabled) ? 'over50' : 'under50',
      total: roundWon(dailyBenefit * bd.days),
      monthly: roundWon(dailyBenefit * 30),
      insuredDays: insuredDays,
      meetsInsuredDays: insuredDays >= entitledMinDays,
      note: year >= 2027
        ? '2027년 이직자는 상한액 개편이 논의 중입니다. 2026년 기준으로 계산했습니다.'
        : ''
    };
  }

  /* ---------------------------------------------------------------
   * 4. 대출 이자 계산기
   *    원리금균등: 월납입 = P·r(1+r)^n / ((1+r)^n − 1)
   *    원금균등  : 매월 원금 P/n + 잔액 × r
   *    만기일시  : 매월 이자 P × r, 마지막 달 원금 상환
   * ------------------------------------------------------------- */
  function loan(input) {
    input = input || {};
    var P = Math.max(0, toNumber(input.principal));
    var annualPct = Math.max(0, toNumber(input.annualRatePct));
    var n = Math.max(1, Math.round(toNumber(input.months)));
    var method = input.method || 'equalPayment';
    var g = Math.min(Math.max(0, Math.round(toNumber(input.graceMonths))), Math.max(0, n - 1));
    var r = annualPct / 100 / 12;

    var schedule = [];
    var totalInterest = 0;
    var totalPayment = 0;
    var balance = P;
    var i, interest, principalPart, payment;

    if (method === 'equalPayment') {
      var repayMonths = n - g;
      var monthlyPay = 0;
      if (r === 0) monthlyPay = P / repayMonths;
      else {
        var pow = Math.pow(1 + r, repayMonths);
        monthlyPay = P * r * pow / (pow - 1);
      }
      for (i = 1; i <= n; i++) {
        interest = balance * r;
        if (i <= g) {
          payment = interest;
          principalPart = 0;
        } else {
          payment = monthlyPay;
          principalPart = payment - interest;
          if (i === n) { // 마지막 달 잔액 정리(반올림 오차)
            principalPart = balance;
            payment = principalPart + interest;
          }
        }
        balance = Math.max(0, balance - principalPart);
        totalInterest += interest;
        totalPayment += payment;
        schedule.push({
          month: i, payment: roundWon(payment), principal: roundWon(principalPart),
          interest: roundWon(interest), balance: roundWon(balance)
        });
      }
      var payOnly = roundWon(monthlyPay);
      return {
        method: method,
        principal: roundWon(P),
        months: n,
        graceMonths: g,
        monthlyFirst: schedule.length ? schedule[0].payment : 0,
        monthlyAfterGrace: payOnly,
        monthlyLast: schedule.length ? schedule[schedule.length - 1].payment : 0,
        totalInterest: roundWon(totalInterest),
        totalPayment: roundWon(totalPayment),
        schedule: schedule
      };
    }

    if (method === 'equalPrincipal') {
      var repayN = n - g;
      var principalEach = P / repayN;
      for (i = 1; i <= n; i++) {
        interest = balance * r;
        if (i <= g) {
          principalPart = 0;
        } else {
          principalPart = principalEach;
          if (i === n) principalPart = balance;
        }
        payment = principalPart + interest;
        balance = Math.max(0, balance - principalPart);
        totalInterest += interest;
        totalPayment += payment;
        schedule.push({
          month: i, payment: roundWon(payment), principal: roundWon(principalPart),
          interest: roundWon(interest), balance: roundWon(balance)
        });
      }
      return {
        method: method,
        principal: roundWon(P),
        months: n,
        graceMonths: g,
        monthlyFirst: schedule.length ? schedule[0].payment : 0,
        monthlyAfterGrace: roundWon(principalEach + P * r),
        monthlyLast: schedule.length ? schedule[schedule.length - 1].payment : 0,
        totalInterest: roundWon(totalInterest),
        totalPayment: roundWon(totalPayment),
        schedule: schedule
      };
    }

    // 만기일시상환
    for (i = 1; i <= n; i++) {
      interest = P * r;
      principalPart = i === n ? P : 0;
      payment = interest + principalPart;
      balance = i === n ? 0 : P;
      totalInterest += interest;
      totalPayment += payment;
      schedule.push({
        month: i, payment: roundWon(payment), principal: roundWon(principalPart),
        interest: roundWon(interest), balance: roundWon(balance)
      });
    }
    return {
      method: 'bullet',
      principal: roundWon(P),
      months: n,
      graceMonths: g,
      monthlyFirst: roundWon(P * r),
      monthlyAfterGrace: roundWon(P * r),
      monthlyLast: roundWon(P * r + P),
      totalInterest: roundWon(totalInterest),
      totalPayment: roundWon(totalPayment),
      schedule: schedule
    };
  }

  /* ---------------------------------------------------------------
   * 5-a. 이사비용 견적(감잡기)
   *   2026년 공개 시세(포장이사·수도권·같은 지역·평일·짐 보통)를 기준선으로
   *   평수·방식·거리·층수/엘리베이터·짐 양·날짜 계수를 곱해 범위를 냅니다.
   * ------------------------------------------------------------- */
  var MOVE_BASE = [
    { maxPyeong: 10, min: 300000, max: 550000, ton: '1톤' },
    { maxPyeong: 15, min: 480000, max: 800000, ton: '1~2.5톤' },
    { maxPyeong: 20, min: 600000, max: 950000, ton: '2.5톤' },
    { maxPyeong: 25, min: 780000, max: 1300000, ton: '2.5~5톤' },
    { maxPyeong: 30, min: 950000, max: 1500000, ton: '5톤' },
    { maxPyeong: 35, min: 1100000, max: 1750000, ton: '5~6톤' },
    { maxPyeong: 40, min: 1300000, max: 2000000, ton: '6~7.5톤' },
    { maxPyeong: 999, min: 1550000, max: 2500000, ton: '7.5톤 이상' }
  ];

  var DISTANCE_FACTOR = {
    local: { min: 1.0, max: 1.0, label: '같은 시·구 20km 이내' },
    metro: { min: 1.05, max: 1.12, label: '수도권 20~50km' },
    wide: { min: 1.12, max: 1.25, label: '광역 50~100km' },
    far: { min: 1.25, max: 1.5, label: '장거리 100~300km' },
    veryfar: { min: 1.45, max: 1.9, label: '장거리 300km 이상' }
  };

  var LOAD_FACTOR = {
    light: { min: 0.88, max: 0.95, label: '짐 적음' },
    normal: { min: 1.0, max: 1.0, label: '짐 보통' },
    heavy: { min: 1.12, max: 1.25, label: '짐 많음' }
  };

  var DATE_FACTOR = {
    weekday: { min: 1.0, max: 1.0, label: '평일' },
    weekend: { min: 1.05, max: 1.15, label: '주말' },
    peak: { min: 1.15, max: 1.3, label: '손없는 날·월말·성수기' }
  };

  function sadariFee(floor) {
    if (floor < 3) return { min: 0, max: 0 };
    if (floor <= 5) return { min: 120000, max: 180000 };
    if (floor <= 10) return { min: 150000, max: 210000 };
    if (floor <= 15) return { min: 180000, max: 240000 };
    if (floor <= 20) return { min: 220000, max: 310000 };
    return { min: 260000, max: 350000 };
  }

  function movingEstimate(input) {
    input = input || {};
    var pyeong = Math.max(1, toNumber(input.pyeong));
    var method = input.method || 'full'; // full | half | yongdal
    var dist = DISTANCE_FACTOR[input.distance] || DISTANCE_FACTOR.local;
    var load = LOAD_FACTOR[input.load] || LOAD_FACTOR.normal;
    var dateF = DATE_FACTOR[input.date] || DATE_FACTOR.weekday;

    var base = MOVE_BASE[MOVE_BASE.length - 1];
    for (var k = 0; k < MOVE_BASE.length; k++) {
      if (pyeong <= MOVE_BASE[k].maxPyeong) { base = MOVE_BASE[k]; break; }
    }
    var baseMin = base.min;
    var baseMax = base.max;
    var methodLabel = '포장이사';

    if (method === 'half') {
      baseMin = baseMin * 0.62;
      baseMax = baseMax * 0.78;
      methodLabel = '반포장·일반이사';
    } else if (method === 'yongdal') {
      methodLabel = '용달(짐 운반만)';
      if (pyeong <= 8) { baseMin = 180000; baseMax = 320000; }
      else if (pyeong <= 12) { baseMin = 230000; baseMax = 400000; }
      else if (pyeong <= 15) { baseMin = 280000; baseMax = 480000; }
      else { baseMin = baseMin * 0.32; baseMax = baseMax * 0.46; }
    }

    var fMin = dist.min * load.min * dateF.min;
    var fMax = dist.max * load.max * dateF.max;
    var moveMin = baseMin * fMin;
    var moveMax = baseMax * fMax;

    var breakdown = [{
      label: methodLabel + ' 기본(수도권·같은 지역·평일)',
      min: roundWon(baseMin), max: roundWon(baseMax)
    }, {
      label: '거리·짐 양·날짜 계수',
      min: roundWon(baseMin * (fMin - 1)), max: roundWon(baseMax * (fMax - 1))
    }];

    // 사다리차(엘리베이터 없이 3층 이상이면 한쪽당 추가)
    var sadariMin = 0;
    var sadariMax = 0;
    var sadariSides = [];
    if (!input.fromElevator) {
      var f1 = sadariFee(toNumber(input.fromFloor));
      if (f1.max > 0) { sadariMin += f1.min; sadariMax += f1.max; sadariSides.push('나가는 집'); }
    }
    if (!input.toElevator) {
      var f2 = sadariFee(toNumber(input.toFloor));
      if (f2.max > 0) { sadariMin += f2.min; sadariMax += f2.max; sadariSides.push('들어가는 집'); }
    }
    if (sadariMax > 0) {
      breakdown.push({
        label: '사다리차(' + sadariSides.join('·') + ')',
        min: sadariMin, max: sadariMax
      });
    }

    // 선택 옵션
    var optMin = 0, optMax = 0, optLabels = [];
    var acUnits = Math.max(0, Math.round(toNumber(input.acUnits)));
    if (acUnits > 0) {
      optMin += acUnits * 150000;
      optMax += acUnits * 250000;
      optLabels.push('에어컨 이전설치 ' + acUnits + '대');
    }
    if (input.piano) {
      optMin += 100000; optMax += 300000; optLabels.push('피아노 등 특수 물품');
    }
    if (input.waste) {
      optMin += 50000; optMax += 250000; optLabels.push('폐가구·폐기물 처리');
    }
    if (optMax > 0) {
      breakdown.push({ label: optLabels.join(' + '), min: optMin, max: optMax });
    }

    var totalMin = roundTo(moveMin + sadariMin + optMin, 10000);
    var totalMax = roundTo(moveMax + sadariMax + optMax, 10000);
    if (totalMax < totalMin) { var t = totalMin; totalMin = totalMax; totalMax = t; }

    return {
      pyeong: pyeong,
      ton: base.ton,
      method: method,
      methodLabel: methodLabel,
      distanceLabel: dist.label,
      loadLabel: load.label,
      dateLabel: dateF.label,
      min: totalMin,
      max: totalMax,
      mid: roundTo((totalMin + totalMax) / 2, 10000),
      breakdown: breakdown,
      sadariSides: sadariSides,
      warnYongdal: method === 'yongdal' && pyeong > 15
    };
  }

  /* ---------------------------------------------------------------
   * 5-b. 청소 견적(감잡기)
   *   평당 단가 × 평수 + 최소 시공비 + 옵션
   * ------------------------------------------------------------- */
  var CLEANING_RATE = {
    movein: { min: 10900, max: 15000, label: '입주·이사청소(빈집)' },
    living: { min: 12900, max: 19000, label: '거주청소(짐 있음)' },
    remodel: { min: 13900, max: 21000, label: '리모델링 후 청소' }
  };

  var CLEANING_MIN = {
    movein: { min: 180000, max: 210000 },
    living: { min: 210000, max: 250000 },
    remodel: { min: 220000, max: 280000 }
  };

  var CONDITION_FACTOR = {
    new: { min: 0.95, max: 1.0, label: '신축(입주 전)' },
    old: { min: 1.0, max: 1.12, label: '구축(거주 이력 있음)' },
    afterRemodel: { min: 1.1, max: 1.25, label: '인테리어 직후' }
  };

  function cleaningEstimate(input) {
    input = input || {};
    var pyeong = Math.max(1, toNumber(input.pyeong));
    var type = CLEANING_RATE[input.type] ? input.type : 'movein';
    var rate = CLEANING_RATE[type];
    var cond = CONDITION_FACTOR[input.condition] || CONDITION_FACTOR.new;

    var baseMin = pyeong * rate.min * cond.min;
    var baseMax = pyeong * rate.max * cond.max;
    var minCharge = CLEANING_MIN[type];

    var breakdown = [];
    var appliedMin = Math.max(baseMin, minCharge.min);
    var appliedMax = Math.max(baseMax, minCharge.max);
    breakdown.push({
      label: rate.label + ' × ' + pyeong + '평 (평당 ' + fmtNum(rate.min) + '~' +
        fmtNum(rate.max) + '원, 최소 ' + fmtNum(minCharge.min) + '원)',
      min: roundWon(appliedMin), max: roundWon(appliedMax)
    });

    var optMin = 0, optMax = 0, labels = [];
    var acUnits = Math.max(0, Math.round(toNumber(input.acUnits)));
    if (acUnits > 0) {
      optMin += acUnits * 80000;
      optMax += acUnits * 130000;
      labels.push('에어컨 내부청소 ' + acUnits + '대');
    }
    if (input.outerWindow) { optMin += 50000; optMax += 100000; labels.push('외창(외부 유리)'); }
    if (input.sterilize) {
      optMin += Math.max(4000 * pyeong, 50000);
      optMax += Math.max(6000 * pyeong, 60000);
      labels.push('연무 소독·새집증후군');
    }
    if (input.dust) {
      optMin += Math.max(3000 * pyeong, 30000);
      optMax += Math.max(4000 * pyeong, 40000);
      labels.push('분진 집중 제거');
    }
    if (input.balcony) { optMin += 30000; optMax += 70000; labels.push('베란다 추가'); }

    if (optMax > 0) {
      breakdown.push({ label: labels.join(' + '), min: roundWon(optMin), max: roundWon(optMax) });
    }

    var totalMin = roundTo(appliedMin + optMin, 10000);
    var totalMax = roundTo(appliedMax + optMax, 10000);

    return {
      pyeong: pyeong,
      typeLabel: rate.label,
      conditionLabel: cond.label,
      min: totalMin,
      max: totalMax,
      mid: roundTo((totalMin + totalMax) / 2, 10000),
      breakdown: breakdown,
      staff: pyeong <= 10 ? '1~2명' : pyeong <= 20 ? '2명' : pyeong <= 34 ? '2~3명' : '3~4명',
      hours: pyeong <= 10 ? '2~4시간' : pyeong <= 20 ? '4~5시간' : pyeong <= 34 ? '5~7시간' : '6~9시간'
    };
  }

  return {
    WEEKS_PER_MONTH: WEEKS_PER_MONTH,
    fmtNum: fmtNum,
    BENEFIT_RULES: BENEFIT_RULES,
    BENEFIT_DAYS: BENEFIT_DAYS,
    weeklyHolidayPay: weeklyHolidayPay,
    severancePay: severancePay,
    unemploymentBenefit: unemploymentBenefit,
    benefitDaysFor: benefitDaysFor,
    loan: loan,
    movingEstimate: movingEstimate,
    cleaningEstimate: cleaningEstimate,
    parseDate: parseDate,
    addMonths: addMonths,
    daysBetween: daysBetween
  };
});
