/* ==========================================================================
   🎓 학점(4.5/4.3)·목표학점·결석 허용 계산기 — 계산 로직 (번제로)
   순수 함수만 모아 두어 브라우저와 테스트에서 그대로 씁니다.
   ========================================================================== */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.GpaCalc = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* 4.5 / 4.3 만점 등급별 평점 — 국내 대학에서 가장 널리 쓰는 배점 */
  var SCALES = {
    '4.5': {
      key: '4.5', max: 4.5, label: '4.5 만점',
      grades: [
        { key: 'A+', point: 4.5 },
        { key: 'A',  point: 4.0 },
        { key: 'B+', point: 3.5 },
        { key: 'B',  point: 3.0 },
        { key: 'C+', point: 2.5 },
        { key: 'C',  point: 2.0 },
        { key: 'D+', point: 1.5 },
        { key: 'D',  point: 1.0 },
        { key: 'F',  point: 0.0 }
      ]
    },
    '4.3': {
      key: '4.3', max: 4.3, label: '4.3 만점',
      grades: [
        { key: 'A+', point: 4.3 },
        { key: 'A',  point: 4.0 },
        { key: 'A-', point: 3.7 },
        { key: 'B+', point: 3.3 },
        { key: 'B',  point: 3.0 },
        { key: 'B-', point: 2.7 },
        { key: 'C+', point: 2.3 },
        { key: 'C',  point: 2.0 },
        { key: 'C-', point: 1.7 },
        { key: 'D+', point: 1.3 },
        { key: 'D',  point: 1.0 },
        { key: 'D-', point: 0.7 },
        { key: 'F',  point: 0.0 }
      ]
    }
  };

  /* P/NP: 평점 계산에서는 빠지고 이수학점에는 들어감 */
  var PASS_KEY = 'P';

  function num(v) {
    if (typeof v === 'number') return isFinite(v) ? v : 0;
    var s = String(v == null ? '' : v).replace(/,/g, '.').replace(/[^\d.\-]/g, '');
    var n = parseFloat(s);
    return isFinite(n) ? n : 0;
  }

  function scaleOf(scaleKey) {
    return SCALES[String(scaleKey)] || SCALES['4.5'];
  }

  function gradeList(scaleKey) {
    return scaleOf(scaleKey).grades.slice();
  }

  function normGrade(g) {
    return String(g == null ? '' : g).trim().toUpperCase().replace(/0$/, '');
  }

  /* 등급 → 평점 (P/NP는 null, 모르는 값은 null) */
  function gradePoint(scaleKey, gradeKey) {
    var g = normGrade(gradeKey);
    if (!g || g === PASS_KEY) return null;
    var list = scaleOf(scaleKey).grades;
    for (var i = 0; i < list.length; i++) {
      if (list[i].key === g) return list[i].point;
    }
    return null;
  }

  function isFailGrade(gradeKey) {
    return normGrade(gradeKey) === 'F';
  }

  /* 4.3 만점 전용 등급(A-·B- 등)이 4.5 만점에 없을 때 가장 가까운 평점 등급으로 */
  function nearestGrade(scaleKey, oldScaleKey, gradeKey) {
    var list = gradeList(scaleKey);
    var g = normGrade(gradeKey);
    if (g === PASS_KEY) return PASS_KEY;
    for (var i = 0; i < list.length; i++) if (list[i].key === g) return list[i].key;
    var oldP = gradePoint(oldScaleKey || scaleKey, g);
    if (oldP == null) return list[0].key;
    var best = list[0], bestDiff = Infinity;
    for (var j = 0; j < list.length; j++) {
      var d = Math.abs(list[j].point - oldP);
      if (d < bestDiff) { bestDiff = d; best = list[j]; }
    }
    return best.key;
  }

  /* ------------------------------------------------------------------------
     학점(GPA) 계산
     courses: [{name, credit, grade, major}]
     includeF: true → F를 평점에 포함(0점, 이수학점 제외)
               false → F를 평점 계산에서 제외(F 이수학점에도 미포함)
     ------------------------------------------------------------------------ */
  function computeGpa(courses, scaleKey, includeF) {
    var sc = scaleOf(scaleKey);
    var list = Array.isArray(courses) ? courses : [];
    var denom = 0;        // 평점에 반영된 학점
    var gpSum = 0;        // 과목 학점 × 평점의 합
    var earned = 0;       // 취득(이수) 학점 — F 제외, P 포함
    var fCredits = 0;     // 입력된 모든 F 학점
    var fCount = 0;
    var excludedF = 0;    // 'F 제외'로 평점에서 뺀 F 학점
    var majorDenom = 0, majorGpSum = 0, majorEarned = 0;
    var passCredits = 0;
    var counted = 0;

    for (var i = 0; i < list.length; i++) {
      var c = list[i] || {};
      var cr = num(c.credit);
      if (cr <= 0) continue;
      var g = normGrade(c.grade);

      if (g === PASS_KEY) {
        earned += cr;
        majorEarned += cr;
        passCredits += cr;
        continue;
      }
      var p = gradePoint(sc.key, g);
      if (p === null) continue;
      var fail = isFailGrade(g);

      if (fail) {
        fCredits += cr;
        fCount += 1;
        if (!includeF) { excludedF += cr; continue; }
        denom += cr;
        counted += 1;
        if (c.major) { majorDenom += cr; }
        continue;
      }

      denom += cr;
      gpSum += p * cr;
      counted += 1;
      earned += cr;
      if (c.major) {
        majorDenom += cr;
        majorGpSum += p * cr;
        majorEarned += cr;
      }
    }

    var gpa = denom > 0 ? gpSum / denom : null;
    var majorGpa = majorDenom > 0 ? majorGpSum / majorDenom : null;
    var percent = gpa === null ? null : (gpa / sc.max) * 100;

    return {
      scale: sc.key, max: sc.max,
      gpa: gpa, credits: denom, gpSum: gpSum, earnedCredits: earned,
      percent: percent,
      majorGpa: majorGpa, majorCredits: majorDenom, majorEarned: majorEarned,
      fCredits: fCredits, fCount: fCount, excludedF: excludedF,
      passCredits: passCredits, counted: counted,
      includeF: !!includeF
    };
  }

  /* ------------------------------------------------------------------------
     목표 학점 역산
     (목표 × (현재 평점 학점 + 남은 학점) − 현재 평점합) ÷ 남은 학점
     ------------------------------------------------------------------------ */
  function goalNeed(current, target, remainingCredits, scaleKey) {
    var sc = scaleOf(scaleKey);
    var t = num(target);
    var rem = Math.floor(num(remainingCredits));
    if (!(rem > 0)) return { ok: false, reason: 'no-remaining', required: null, max: sc.max };
    if (t <= 0 || t > sc.max + 1e-9) return { ok: false, reason: 'target-range', required: null, max: sc.max };

    var curCred = current ? current.credits : 0;
    var curSum = current ? current.gpSum : 0;
    var totalCred = curCred + rem;
    var needSum = t * totalCred - curSum;
    var required = needSum / rem;

    return {
      ok: true,
      required: required,
      target: t,
      max: sc.max,
      remaining: rem,
      currentCredits: curCred,
      currentGpSum: curSum,
      currentGpa: current && current.credits > 0 ? current.gpa : null,
      totalCredits: totalCred,
      totalPointsNeeded: t * totalCred,
      needSum: needSum,
      impossible: required > sc.max + 1e-9,
      already: required <= 0,
      percent: (Math.min(Math.max(required, 0), sc.max) / sc.max) * 100,
      requiredPercent: (required / sc.max) * 100,
      deltaVsCurrent: (current && current.credits > 0) ? (required - current.gpa) : null
    };
  }

  /* ------------------------------------------------------------------------
     결석 허용 횟수 (F학점 방어)
     rule: 'quarter' → 총 수업의 1/4 초과 결석 시 F
           'third'   → 총 수업의 1/3 초과 결석 시 F
     lates: 지각 횟수 (3회 = 결석 1회 환산)
     ------------------------------------------------------------------------ */
  function absenceCalc(opts) {
    opts = opts || {};
    var total = Math.floor(num(opts.total));
    if (total < 0) total = 0;
    var rule = opts.rule === 'third' ? 'third' : 'quarter';
    var divisor = rule === 'quarter' ? 4 : 3;
    var allowed = Math.floor(total / divisor);       // 결석해도 F가 아닌 최대 횟수
    var fAt = allowed + 1;                            // 이 횟수째 결석부터 F
    var threshold = total / divisor;                  // 예: 7.5회
    var lates = Math.max(0, Math.floor(num(opts.lates)));
    var lateAsAbsence = Math.floor(lates / 3);        // 지각 3회 = 결석 1회
    var lateLeftover = lates % 3;
    var remaining = allowed - lateAsAbsence;          // 지각 환산 후 남은 허용 결석
    var effectiveAbsences = lateAsAbsence;
    var isFail = effectiveAbsences > allowed;

    return {
      total: total, rule: rule, divisor: divisor,
      allowed: allowed, fAt: fAt, threshold: threshold,
      lates: lates, lateAsAbsence: lateAsAbsence, lateLeftover: lateLeftover,
      remaining: remaining, effectiveAbsences: effectiveAbsences,
      isFail: isFail,
      remainingToFail: isFail ? 0 : Math.max(0, allowed - effectiveAbsences + 1)
    };
  }

  /* 주당 수업 횟수(1~3) × 수업 주수 → 총 수업일수 */
  function totalDaysFromWeekly(weekly, weeks) {
    var w = Math.floor(num(weekly));
    var k = Math.floor(num(weeks));
    if (w < 1) w = 1;
    if (k < 1) k = 1;
    return w * k;
  }

  /* ------------------------------------------------------------------------
     ＜변환표＞
     - 비례식: 학점 ÷ 만점 × 바꿀 만점 (참고용, 가장 흔함)
     - school45: 4.5 만점 학교식 100점 = 학점 × 10 + 55 (인하대·세종대 등)
     - school43: 4.3 만점 학교식 100점 = 학점 × 10 + 57 (KAIST·서울대·연세대 계열)
     ------------------------------------------------------------------------ */
  function percentBy(gpa, scaleKey, method) {
    var sc = scaleOf(scaleKey);
    var v = num(gpa);
    if (v < 0) v = 0;
    if (v > sc.max) v = sc.max;
    if (method === 'school45') {
      return sc.key === '4.5' ? v * 10 + 55 : null;
    }
    if (method === 'school43') {
      return sc.key === '4.3' ? v * 10 + 57 : null;
    }
    return (v / sc.max) * 100;
  }

  function convertScale(gpa, fromScale, toScale) {
    var a = scaleOf(fromScale), b = scaleOf(toScale);
    return (num(gpa) / a.max) * b.max;
  }

  /* 100점(비례식) → 학점 */
  function hundredToGpa(score, scaleKey) {
    var sc = scaleOf(scaleKey);
    return (num(score) / 100) * sc.max;
  }

  /* 등급별 평점표 (4.5 / 4.3 나란히) */
  function gradeTable() {
    var a = SCALES['4.5'].grades, b = SCALES['4.3'].grades;
    var mapB = {};
    b.forEach(function (g) { mapB[g.key] = g.point; });
    var mapA = {};
    a.forEach(function (g) { mapA[g.key] = g.point; });
    var order = ['A+', 'A', 'A-', 'B+', 'B', 'B-', 'C+', 'C', 'C-', 'D+', 'D', 'D-', 'F'];
    return order.map(function (k) {
      return { key: k, p45: mapA.hasOwnProperty(k) ? mapA[k] : null, p43: mapB.hasOwnProperty(k) ? mapB[k] : null };
    });
  }

  /* 자주 쓰는 학점 비례 환산표 */
  function quickTable() {
    var rows = [4.50, 4.30, 4.25, 4.00, 3.75, 3.50, 3.30, 3.00, 2.50, 2.00];
    return rows.map(function (v45) {
      return {
        v45: v45,
        v43: convertScale(v45, '4.5', '4.3'),
        p100: percentBy(v45, '4.5', 'ratio')
      };
    });
  }

  function round(v, digits) {
    var f = Math.pow(10, digits == null ? 2 : digits);
    if (v == null || !isFinite(v)) return null;
    return Math.round((v + (v >= 0 ? 1 : -1) * 1e-12) * f) / f;
  }

  function fmt(v, digits) {
    var r = round(v, digits == null ? 2 : digits);
    return r === null ? '—' : r.toFixed(digits == null ? 2 : digits);
  }

  return {
    SCALES: SCALES, PASS_KEY: PASS_KEY,
    num: num, normGrade: normGrade, gradePoint: gradePoint,
    gradeList: gradeList, nearestGrade: nearestGrade,
    computeGpa: computeGpa, goalNeed: goalNeed,
    absenceCalc: absenceCalc, totalDaysFromWeekly: totalDaysFromWeekly,
    percentBy: percentBy, convertScale: convertScale, hundredToGpa: hundredToGpa,
    gradeTable: gradeTable, quickTable: quickTable,
    round: round, fmt: fmt
  };
});
