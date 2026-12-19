/* ==========================================================================
   🏖️ 연차·미사용 연차수당 3초 계산기 — 계산 로직 (100% 브라우저 로컬)
   - 근로기준법 제60조(연차 유급휴가) · 제61조(사용 촉진) · 시행령 제6조(통상임금)
   - 기준: 2026-12-18 / 최저임금 2026년 10,320원 · 2027년 10,700원
   - DOM을 쓰지 않는 순수 계산 모듈 (브라우저 window / Node 공용)
   ========================================================================== */
(function (root) {
  'use strict';

  var MIN_WAGE = {
    2026: { year: 2026, hourly: 10320, daily: 82560, monthly: 2156880, note: '고용노동부 고시(2025. 8. 5.)' },
    2027: { year: 2027, hourly: 10700, daily: 85600, monthly: 2236300, note: '고용노동부 고시 제2026-60호(2026. 8. 5.)' }
  };

  var MONTHLY_HOURS = 209;   // 주 40시간 + 주휴 8시간 = 48시간 × 4.345주

  /* ---------------- 날짜 도우미 (한국 표준시·서머타임 없음, 정오 기준) ---------------- */
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function iso(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }

  function parseISO(s) {
    var m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(String(s == null ? '' : s).trim());
    if (!m) return null;
    var y = +m[1], mo = +m[2], da = +m[3];
    if (y < 1900 || y > 2200) return null;
    var d = new Date(y, mo - 1, da, 12, 0, 0, 0);
    if (d.getFullYear() !== y || d.getMonth() !== mo - 1 || d.getDate() !== da) return null;
    return d;
  }

  function today() {
    var n = new Date();
    return new Date(n.getFullYear(), n.getMonth(), n.getDate(), 12, 0, 0, 0);
  }

  function addDays(d, n) {
    return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, 12, 0, 0, 0);
  }

  function addMonths(d, n) {
    var y = d.getFullYear();
    var m = d.getMonth() + n;
    var day = d.getDate();
    var last = new Date(y, m + 1, 0).getDate();
    return new Date(y, m, Math.min(day, last), 12, 0, 0, 0);
  }

  function addYears(d, n) { return addMonths(d, n * 12); }

  function diffDays(a, b) {
    var ua = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
    var ub = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
    return Math.round((ub - ua) / 86400000);
  }

  /* start부터 end까지 꽉 찬 '개월' 수 (addMonths(start, n) <= end 인 최대 n) */
  function fullMonths(start, end) {
    if (end < start) return 0;
    var n = (end.getFullYear() - start.getFullYear()) * 12 + (end.getMonth() - start.getMonth());
    if (n < 0) n = 0;
    while (n > 0 && addMonths(start, n) > end) n--;
    while (addMonths(start, n + 1) <= end) n++;
    return Math.max(0, n);
  }

  /* start부터 end까지 꽉 찬 '년' 수 */
  function fullYears(start, end) {
    if (end < start) return 0;
    var n = end.getFullYear() - start.getFullYear();
    if (n < 0) n = 0;
    while (n > 0 && addYears(start, n) > end) n--;
    while (addYears(start, n + 1) <= end) n++;
    return Math.max(0, n);
  }

  /* ---------------- 숫자·금액 표시 ---------------- */
  function fmt(n) {
    n = Math.round(Number(n) || 0);
    return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }
  function won(n) { return fmt(n) + '원'; }
  function round1(x) { return Math.round((Number(x) || 0) * 10 + 1e-9) / 10; }

  function fmtDays(n) {
    var r = round1(n);
    if (Math.abs(r - Math.round(r)) < 1e-9) return String(Math.round(r));
    return r.toFixed(1);
  }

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

  /* ---------------- 연차 계산: 입사일 기준 (근로기준법 제60조 원칙) ---------------- */
  function calcHireBasis(hire, basis) {
    var fy = fullYears(hire, basis);

    // 1년 미만: 1개월 개근마다 1일, 최대 11일
    if (fy < 1) {
      var months = Math.min(11, fullMonths(hire, basis));
      var anniv = addYears(hire, 1);
      var end = addDays(anniv, -1);
      var nextMonth = months < 11 ? addMonths(hire, months + 1) : null;
      return {
        method: 'hire', under1: true,
        granted: months,
        fullYears: 0, addDays: 0, monthsCompleted: months,
        periodStart: hire, periodEnd: end,
        period: { label: '입사 1년 미만', range: iso(hire) + ' ~ ' + iso(end) },
        formula: [
          { label: '근속 기간', desc: '입사일 ' + iso(hire) + ' → 기준일 ' + iso(basis) + ' · ' + months + '개월 경과 (1년 미만)', value: months + '개월' },
          { label: '1년 미만 연차', desc: '1개월 개근마다 1일 × ' + months + '개월 (최대 11일)', value: months + '일' }
        ],
        stepSummary: '1년 미만: 1개월 개근마다 1일 → ' + months + '개월 = ' + months + '일 (최대 11일)',
        nextEvent: {
          date: iso(anniv),
          dday: Math.max(0, diffDays(basis, anniv)),
          note: (nextMonth ? '다음 월차는 ' + iso(nextMonth) + '에 1일 생깁니다. ' : '') + '입사 1주년(' + iso(anniv) + ')이 지나면 15일의 연차가 새로 생깁니다. 지금 발생한 월차는 그때까지 다 쓰거나 수당으로 정산받습니다.'
        }
      };
    }

    // 1년 이상: 15일 + 최초 1년 초과 계속근로 매 2년마다 1일 (최대 25일)
    var add = Math.min(10, Math.floor((fy - 1) / 2));
    var granted = Math.min(25, 15 + add);
    var start = addYears(hire, fy);
    var end2 = addDays(addYears(hire, fy + 1), -1);
    return {
      method: 'hire', under1: false,
      granted: granted,
      fullYears: fy, addDays: add, monthsCompleted: 0,
      periodStart: start, periodEnd: end2,
      period: { label: (fy + 1) + '년차 연차', range: iso(start) + ' ~ ' + iso(end2) },
      formula: [
        { label: '근속 연수', desc: '입사일 ' + iso(hire) + ' → 기준일 ' + iso(basis) + ' · ' + fy + '년 경과', value: fy + '년차' },
        { label: '기본 연차', desc: '1년간 80% 이상 출근한 근로자 → 15일', value: '15일' },
        { label: '가산 연차', desc: '3년 이상부터 최초 1년 초과 매 2년마다 1일 (' + fy + '년 경과 → +' + add + '일, 최대 25일)', value: '+' + add + '일' },
        { label: '올해 발생 연차', desc: '15일 + 가산 ' + add + '일', value: granted + '일' }
      ],
      stepSummary: '1년 이상: 15일 + 2년마다 1일 가산 ' + add + '일 = ' + granted + '일',
      nextEvent: {
        date: iso(addYears(hire, fy + 1)),
        dday: Math.max(0, diffDays(basis, addYears(hire, fy + 1))),
        note: '다음 입사일 기념일(' + iso(addYears(hire, fy + 1)) + ')에 새 연차가 생깁니다.'
      }
    };
  }

  /* ---------------- 연차 계산: 회계연도(1/1~12/31) 기준 ---------------- */
  function calcFiscalBasis(hire, basis) {
    var Y = basis.getFullYear();
    var jan1 = new Date(Y, 0, 1, 12, 0, 0, 0);
    var dec31 = new Date(Y, 11, 31, 12, 0, 0, 0);
    var period = { label: Y + ' 회계연도', range: Y + '-01-01 ~ ' + Y + '-12-31' };

    // ① 올해 입사 (1년 미만) — 월차가 계속 발생, 다음 1/1에 비례 연차 예정
    if (hire >= jan1) {
      var months = Math.min(11, fullMonths(hire, basis));
      var empDaysToEnd = diffDays(hire, dec31) + 1;   // 입사일~12/31 재직일수(양 끝 포함)
      var prorata = round1(15 * empDaysToEnd / 365);
      var anniv = addYears(hire, 1);
      var nextMonthF = months < 11 ? addMonths(hire, months + 1) : null;
      return {
        method: 'fiscal', under1: true, firstYearMixed: false,
        granted: months,
        fullYears: 0, addDays: 0, monthsCompleted: months,
        periodStart: hire, periodEnd: dec31, period: period,
        prorata: prorata, empDaysToEnd: empDaysToEnd,
        formula: [
          { label: '회계연도', desc: Y + '년 1월 1일 ~ 12월 31일 · 올해(' + Y + '년) 입사', value: Y + '년' },
          { label: '1년 미만 월차', desc: '1개월 개근마다 1일 × ' + months + '개월 (최대 11일)', value: months + '일' },
          { label: '내년 1/1 비례 연차 (예정)', desc: '15일 × 입사일~12/31 재직 ' + empDaysToEnd + '일 ÷ 365', value: fmtDays(prorata) + '일 예정' }
        ],
        stepSummary: '회계연도 기준: 올해 입사 → 월차 ' + months + '일(최대 11일) + 내년 1/1에 비례 연차 ' + fmtDays(prorata) + '일 부여 예정',
        nextEvent: {
          date: (Y + 1) + '-01-01',
          dday: Math.max(0, diffDays(basis, new Date(Y + 1, 0, 1, 12))),
          note: (nextMonthF ? '다음 월차는 ' + iso(nextMonthF) + '에 1일 생깁니다. ' : '') + '내년 1월 1일에 비례 연차 ' + fmtDays(prorata) + '일이 부여됩니다. 입사 1주년(' + iso(anniv) + ')까지 월차도 계속 생깁니다.'
        }
      };
    }

    // ② 1/1 기준 1년 이상 근속 — 15일 + 2년마다 1일 가산
    var fyJan1 = fullYears(hire, jan1);
    if (fyJan1 >= 1) {
      var add = Math.min(10, Math.floor((fyJan1 - 1) / 2));
      var granted = Math.min(25, 15 + add);
      return {
        method: 'fiscal', under1: false, firstYearMixed: false,
        granted: granted,
        fullYears: fyJan1, addDays: add, monthsCompleted: 0,
        periodStart: jan1, periodEnd: dec31, period: period,
        formula: [
          { label: '회계연도', desc: Y + '년 1월 1일 ~ 12월 31일 · 1월 1일에 한꺼번에 부여', value: Y + '년' },
          { label: '1/1 기준 근속', desc: '입사일 ' + iso(hire) + ' → ' + Y + '-01-01 · ' + fyJan1 + '년', value: fyJan1 + '년' },
          { label: '기본 연차', desc: '1년간 80% 이상 출근 → 15일', value: '15일' },
          { label: '가산 연차', desc: '2년마다 1일 (' + fyJan1 + '년 경과 → +' + add + '일, 최대 25일)', value: '+' + add + '일' },
          { label: '올해 발생 연차', desc: '15일 + 가산 ' + add + '일', value: granted + '일' }
        ],
        stepSummary: '회계연도 기준: 1/1 기준 근속 ' + fyJan1 + '년 → 15일 + 가산 ' + add + '일 = ' + granted + '일',
        nextEvent: {
          date: (Y + 1) + '-01-01',
          dday: Math.max(0, diffDays(basis, new Date(Y + 1, 0, 1, 12))),
          note: '내년 1월 1일에 새 연차가 부여됩니다.'
        }
      };
    }

    // ③ 작년 입사 & 1/1 기준 1년 미만 — 1/1 비례 연차 + 1주년까지 월차
    var prevDec31 = new Date(Y - 1, 11, 31, 12, 0, 0, 0);
    var daysPrev = diffDays(hire, prevDec31) + 1;
    var prorataJan1 = round1(15 * daysPrev / 365);
    var monthly = Math.min(11, fullMonths(hire, basis));
    var total = round1(prorataJan1 + monthly);
    var anniv2 = addYears(hire, 1);
    return {
      method: 'fiscal', under1: false, firstYearMixed: true,
      granted: total,
      fullYears: 0, addDays: 0, monthsCompleted: monthly,
      periodStart: jan1, periodEnd: dec31, period: period,
      prorata: prorataJan1, empDaysToEnd: daysPrev,
      formula: [
        { label: '회계연도', desc: Y + '년 1월 1일 ~ 12월 31일 · ' + iso(hire) + ' 입사 → 1/1 기준 1년 미만', value: Y + '년' },
        { label: '1/1 비례 연차', desc: '15일 × 작년 재직 ' + daysPrev + '일 ÷ 365', value: fmtDays(prorataJan1) + '일' },
        { label: '1년 미만 월차', desc: '1개월 개근마다 1일 × ' + monthly + '개월 (최대 11일)', value: monthly + '일' },
        { label: '올해 사용 가능 연차', desc: fmtDays(prorataJan1) + '일 + ' + monthly + '일', value: fmtDays(total) + '일' }
      ],
      stepSummary: '회계연도 기준: 1/1 비례 연차 ' + fmtDays(prorataJan1) + '일 + 1년 미만 월차 ' + monthly + '일 = ' + fmtDays(total) + '일',
      nextEvent: {
        date: (Y + 1) + '-01-01',
        dday: Math.max(0, diffDays(basis, new Date(Y + 1, 0, 1, 12))),
        note: '내년 1월 1일에 15일의 연차가 부여됩니다 (입사 1주년 ' + iso(anniv2) + ' 이후). 월차는 1주년까지 계속 생깁니다.'
      }
    };
  }

  /* ---------------- 미사용 연차수당 ---------------- */
  function calcPay(wage, remainDays) {
    wage = Math.max(0, Math.round(Number(wage) || 0));
    remainDays = Math.max(0, round1(remainDays));
    if (wage <= 0) return null;
    var hourlyExact = wage / MONTHLY_HOURS;
    var hourly1 = Math.round(hourlyExact * 10) / 10;      // 통상시급 소수 첫째 자리
    var daily = Math.round(hourlyExact * 8);             // 1일 통상임금 = 월 통상임금 ÷ 209 × 8 (원 단위 반올림)
    var total = Math.round(daily * remainDays);          // 미사용 연차수당
    return {
      wage: wage, remainDays: remainDays,
      hourlyExact: hourlyExact, hourly1: hourly1,
      daily: daily, total: total
    };
  }

  function minWageForYear(year) {
    return year >= 2027 ? MIN_WAGE[2027] : MIN_WAGE[2026];
  }

  /* ---------------- 전체 계산 ---------------- */
  function calcAll(input) {
    input = input || {};
    var hire = parseISO(input.hire);
    var basis = parseISO(input.basis);
    var method = input.method === 'fiscal' ? 'fiscal' : 'hire';
    var used = Math.max(0, round1(input.used));
    var wage = Math.max(0, Math.round(Number(input.wage) || 0));

    if (!hire) return { ok: false, error: 'invalid_hire' };
    if (!basis) return { ok: false, error: 'invalid_basis' };
    if (basis < hire) return { ok: false, error: 'basis_before_hire' };

    var leave = method === 'fiscal' ? calcFiscalBasis(hire, basis) : calcHireBasis(hire, basis);
    var granted = round1(leave.granted);
    var overUsed = used > granted + 1e-9;
    var remain = Math.max(0, round1(granted - used));
    var pay = calcPay(wage, remain);
    var basisYear = basis.getFullYear();
    var mw = minWageForYear(basisYear);
    var belowMin = wage > 0 && wage < mw.monthly;

    return {
      ok: true,
      hire: hire, basis: basis,
      hireISO: iso(hire), basisISO: iso(basis),
      method: method,
      leave: leave,
      granted: granted,
      used: used,
      remain: remain,
      overUsed: overUsed,
      overBy: overUsed ? round1(used - granted) : 0,
      pay: pay,
      minWage: mw,
      minWageYear: basisYear >= 2027 ? 2027 : 2026,
      belowMinWage: belowMin,
      basisYear: basisYear
    };
  }

  var api = {
    MIN_WAGE: MIN_WAGE,
    MONTHLY_HOURS: MONTHLY_HOURS,
    iso: iso, parseISO: parseISO, today: today,
    addDays: addDays, addMonths: addMonths, addYears: addYears, diffDays: diffDays,
    fullMonths: fullMonths, fullYears: fullYears,
    fmt: fmt, won: won, round1: round1, fmtDays: fmtDays, toKoreanAmount: toKoreanAmount,
    calcHireBasis: calcHireBasis, calcFiscalBasis: calcFiscalBasis, calcPay: calcPay,
    minWageForYear: minWageForYear, calcAll: calcAll
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.AnnualLeaveCalc = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
