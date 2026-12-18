/* ==========================================================================
   👶 육아휴직 급여·부모급여·출산지원금 3초 계산기 — 계산 로직 (100% 브라우저 로컬)
   기준: 2026-12-18 (2026년 적용 기준)
   - 고용보험법 제70조 · 시행령 제95조(육아휴직 급여) · 제95조의3(부모함께육아휴직제)
   - 고용보험법 제76조 · 고용노동부 고시 제2026-78호(배우자 출산휴가 급여 상한 1,684,210원)
   - 아동수당법 제4조·제10조의2(2026.3.20. 개정, 법률 제21489호) · 보건복지부 2026 부모급여 안내
   - DOM을 쓰지 않는 순수 계산 모듈 (브라우저 window / QuickJS / Node 공용)
   ========================================================================== */
(function (root) {
  'use strict';

  var MONTHLY_HOURS = 209;          // 주 40시간 + 주휴 8시간 = 48시간 × 4.345주
  var MAX_MONTHS = 18;              // 최대 1년 6개월 (부모 모두 3개월 이상 사용·한부모·중증장애아동 부모)
  var MIN_MONTHLY_WAGE_2026 = 2156880;  // 2026년 최저임금 10,320원 × 209시간
  var MIN_HOURLY_WAGE_2026 = 10320;

  /* 육아휴직 급여 — 하한 70만 원 공통 */
  var FLOOR = 700000;

  /* 일반 육아휴직 급여 (고용보험법 시행령 제95조 제1항) */
  var NORMAL_TIERS = [
    { from: 1, to: 3, rate: 1.0, cap: 2500000, capSingleParent: 3000000, name: '1~3개월' },
    { from: 4, to: 6, rate: 1.0, cap: 2000000, capSingleParent: 2000000, name: '4~6개월' },
    { from: 7, to: MAX_MONTHS, rate: 0.8, cap: 1600000, capSingleParent: 1600000, name: '7개월 이후' }
  ];

  /* 부모함께육아휴직제(구 6+6) — 첫 6개월 월별 상한 (시행령 제95조의3) */
  var JOINT_CAPS = [2500000, 2500000, 3000000, 3500000, 4000000, 4500000];

  /* 배우자 출산휴가 20일 급여 상한 (고용노동부 고시 제2026-78호, 2026.1.1. 이후 사용분) */
  var SPOUSE_LEAVE = { days: 20, cap2026: 1684210, minHourly2026: MIN_HOURLY_WAGE_2026 };

  /* 출산·육아 지원금 (2026년 출생아·현행 제도) */
  var SUPPORT = {
    firstMeeting: { first: 2000000, second: 3000000 },
    parentBenefit: {
      home: { monthly0: 1000000, monthly1: 500000 },
      daycare: { cash0: 416000, cash1: 0, careFee0: 584000, careFee1: 515000 }
    },
    childAllowance: {
      months: 156,   // 0~155개월: 만 13세 생일 전달까지 (2017년 이후 출생아, 2026년 개정)
      regionMonthly: { metro: 100000, nonmetro: 105000, decline: 110000, special: 120000 }
    }
  };

  var REGION_NAMES = {
    metro: '수도권 (서울·인천·경기)',
    nonmetro: '비수도권',
    decline: '인구감소지역',
    special: '인구감소 특별지역'
  };

  /* ---------------- 숫자·금액 표시 ---------------- */
  function fmt(n) {
    n = Math.round(Number(n) || 0);
    return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }
  function won(n) { return fmt(n) + '원'; }

  function toKoreanAmount(value) {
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

  /* ---------------- 육아휴직 급여 ---------------- */
  function tierFor(month, opts) {
    opts = opts || {};
    if (opts.joint && month <= 6) {
      return { rate: 1.0, cap: JOINT_CAPS[month - 1], floor: FLOOR, name: '부모함께(6+6) ' + month + '개월' };
    }
    for (var i = 0; i < NORMAL_TIERS.length; i++) {
      var t = NORMAL_TIERS[i];
      if (month >= t.from && month <= t.to) {
        var cap = opts.singleParent ? t.capSingleParent : t.cap;
        return { rate: t.rate, cap: cap, floor: FLOOR, name: t.name };
      }
    }
    return null;
  }

  function applyTier(wage, tier) {
    var base = Math.round(wage * tier.rate);
    if (base > tier.cap) return { amount: tier.cap, applied: 'cap', base: base };
    if (base < tier.floor) return { amount: tier.floor, applied: 'floor', base: base };
    return { amount: base, applied: 'full', base: base };
  }

  function buildSchedule(wage, months, opts) {
    opts = opts || {};
    wage = Math.max(0, Math.round(Number(wage) || 0));
    months = Math.max(0, Math.min(MAX_MONTHS, Math.floor(Number(months) || 0)));
    var rows = [];
    var total = 0;
    var tiers = { t1: 0, t2: 0, t3: 0 };
    for (var m = 1; m <= months; m++) {
      var t = tierFor(m, opts);
      var a = applyTier(wage, t);
      rows.push({
        month: m, rate: t.rate, cap: t.cap, floor: t.floor, tierName: t.name,
        base: a.base, amount: a.amount, applied: a.applied
      });
      total += a.amount;
      if (m <= 3) tiers.t1 += a.amount;
      else if (m <= 6) tiers.t2 += a.amount;
      else tiers.t3 += a.amount;
    }
    return {
      wage: wage, months: months, rows: rows, total: total, tiers: tiers,
      joint: !!opts.joint, singleParent: !!opts.singleParent
    };
  }

  /* ---------------- 배우자 출산휴가 20일 급여 ---------------- */
  function calcSpouseLeave(wage) {
    wage = Math.max(0, Math.round(Number(wage) || 0));
    if (wage <= 0) return null;
    var belowMin = wage < MIN_MONTHLY_WAGE_2026;
    var effWage = belowMin ? MIN_MONTHLY_WAGE_2026 : wage;  // 시간급이 최저임금 미만이면 최저임금 기준
    var hourlyExact = effWage / MONTHLY_HOURS;
    var hourly1 = Math.round(hourlyExact * 10) / 10;
    var daily = Math.round(hourlyExact * 8);
    var total20 = daily * SPOUSE_LEAVE.days;
    var insurance = Math.min(total20, SPOUSE_LEAVE.cap2026);
    var gap = total20 - insurance;
    return {
      wage: wage, belowMin: belowMin, effWage: effWage,
      hourlyExact: hourlyExact, hourly1: hourly1, daily: daily,
      total20: total20, insurance: insurance, gap: gap,
      cap: SPOUSE_LEAVE.cap2026, days: SPOUSE_LEAVE.days, capped: total20 > SPOUSE_LEAVE.cap2026
    };
  }

  /* ---------------- 출산·육아 지원금 (2026년 기준) ---------------- */
  function calcSupport(input) {
    input = input || {};
    var order = input.order === 'second' ? 'second' : 'first';
    var care = input.care === 'daycare' ? 'daycare' : 'home';
    var region = SUPPORT.childAllowance.regionMonthly[input.region] != null ? input.region : 'metro';

    var firstMeeting = order === 'second' ? SUPPORT.firstMeeting.second : SUPPORT.firstMeeting.first;
    var pb0, pb1;
    if (care === 'daycare') {
      pb0 = SUPPORT.parentBenefit.daycare.cash0 * 12;   // 만 0세 현금 차액 41.6만 × 12
      pb1 = SUPPORT.parentBenefit.daycare.cash1 * 12;   // 만 1세 차액 없음
    } else {
      pb0 = SUPPORT.parentBenefit.home.monthly0 * 12;   // 100만 × 12
      pb1 = SUPPORT.parentBenefit.home.monthly1 * 12;   // 50만 × 12
    }
    var parentBenefitTotal = pb0 + pb1;
    var childMonthly = SUPPORT.childAllowance.regionMonthly[region];
    var childMonths = SUPPORT.childAllowance.months;
    var childAllowanceTotal = childMonthly * childMonths;
    var total = firstMeeting + parentBenefitTotal + childAllowanceTotal;

    return {
      order: order, care: care, region: region, regionName: REGION_NAMES[region],
      firstMeeting: firstMeeting,
      parentBenefit: {
        age0: pb0, age1: pb1, total: parentBenefitTotal,
        monthly0: care === 'daycare' ? SUPPORT.parentBenefit.daycare.cash0 : SUPPORT.parentBenefit.home.monthly0,
        monthly1: care === 'daycare' ? SUPPORT.parentBenefit.daycare.cash1 : SUPPORT.parentBenefit.home.monthly1,
        careFee0: SUPPORT.parentBenefit.daycare.careFee0, careFee1: SUPPORT.parentBenefit.daycare.careFee1
      },
      childAllowance: {
        monthly: childMonthly, months: childMonths, total: childAllowanceTotal,
        years: Math.floor(childMonths / 12)
      },
      total: total
    };
  }

  /* ---------------- 전체 계산 ---------------- */
  function calcAll(input) {
    input = input || {};
    var wage = Math.max(0, Math.round(Number(input.wage) || 0));
    var months = Math.max(1, Math.min(MAX_MONTHS, Math.floor(Number(input.months) || 12)));
    var joint = !!input.joint;
    var singleParent = !!input.singleParent;
    var spouseWage = input.spouseWage == null ? wage : Math.max(0, Math.round(Number(input.spouseWage) || 0));

    var mine = buildSchedule(wage, months, { joint: joint, singleParent: singleParent });
    var spouse = joint ? buildSchedule(spouseWage, months, { joint: true, singleParent: false }) : null;
    var coupleTotal = mine.total + (spouse ? spouse.total : 0);

    var normalMe = buildSchedule(wage, months, { joint: false, singleParent: singleParent });
    var normalSpouse = buildSchedule(spouseWage, months, { joint: false, singleParent: false });
    var jointMe = buildSchedule(wage, months, { joint: true, singleParent: singleParent });
    var jointSpouse = buildSchedule(spouseWage, months, { joint: true, singleParent: false });
    var normalCouple = normalMe.total + normalSpouse.total;
    var jointCouple = jointMe.total + jointSpouse.total;

    var support = calcSupport({ order: input.order, care: input.care, region: input.region });
    var spouseLeave = calcSpouseLeave(wage);

    return {
      ok: wage > 0,
      wage: wage, months: months, joint: joint, singleParent: singleParent, spouseWage: spouseWage,
      mine: mine, spouse: spouse, coupleTotal: coupleTotal,
      normalMe: normalMe, normalSpouse: normalSpouse, jointMe: jointMe, jointSpouse: jointSpouse,
      normalCouple: normalCouple, jointCouple: jointCouple,
      jointGain: jointCouple - normalCouple,
      support: support,
      spouseLeave: spouseLeave
    };
  }

  var api = {
    MONTHLY_HOURS: MONTHLY_HOURS, MAX_MONTHS: MAX_MONTHS, FLOOR: FLOOR,
    MIN_MONTHLY_WAGE_2026: MIN_MONTHLY_WAGE_2026, MIN_HOURLY_WAGE_2026: MIN_HOURLY_WAGE_2026,
    NORMAL_TIERS: NORMAL_TIERS, JOINT_CAPS: JOINT_CAPS, SPOUSE_LEAVE: SPOUSE_LEAVE, SUPPORT: SUPPORT,
    REGION_NAMES: REGION_NAMES,
    fmt: fmt, won: won, toKoreanAmount: toKoreanAmount,
    tierFor: tierFor, buildSchedule: buildSchedule, calcSpouseLeave: calcSpouseLeave,
    calcSupport: calcSupport, calcAll: calcAll
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.ParentalLeaveCalc = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
