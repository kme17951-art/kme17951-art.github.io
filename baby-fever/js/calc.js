/* ==========================================================================
   💊 아기 해열제 교차복용·용량 계산기 — 순수 계산 (번제로)
   - 몸무게(kg) × 1회 mg/kg ÷ 시럽 농도(mg/mL) = 1회 mL
   - 같은 약 다음 복용 가능 시각(+4~6h / +6~8h), 다른 계열 교차 가능 시각(+2h)
   - 생후 3개월 미만 응급 / 4개월 미만 아세트아미노펜 주의 / 6개월 미만 NSAIDs 금지
   ========================================================================== */
(function (global) {
  'use strict';

  var DATA = global.BabyFeverData;
  if (!DATA) return;
  var DRUGS = DATA.DRUGS, CROSS_MIN_H = DATA.CROSS_MIN_H, GROUPS = DATA.GROUPS;

  function round1(x) { return Math.round(x * 10) / 10; }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  /* ---------------- 1회 용량 계산 ---------------- */
  function doseFor(drugId, weightKg, concMgMl) {
    var d = DRUGS[drugId];
    if (!d) return { ok: false, reason: 'drug' };
    var w = Number(weightKg);
    var c = Number(concMgMl);
    if (weightKg === '' || weightKg === null || weightKg === undefined || !isFinite(w) || w < 2.5 || w > 60) {
      return { ok: false, reason: 'weight' };
    }
    if (!isFinite(c) || c < 1 || c > 200) {
      return { ok: false, reason: 'conc' };
    }
    var rawMinMg = w * d.minMgKg;
    var rawMaxMg = w * d.maxMgKg;
    var minMg = Math.min(rawMinMg, d.maxSingleMg);
    var maxMg = Math.min(rawMaxMg, d.maxSingleMg);
    var capped = rawMaxMg > d.maxSingleMg + 1e-9;
    var minMl = minMg / c;
    var maxMl = maxMg / c;
    var midMg = (minMg + maxMg) / 2;
    var dailyMg = Math.min(w * d.maxMgKgDay, d.maxPerDay * d.maxSingleMg);
    var dailyMl = dailyMg / c;
    return {
      ok: true,
      drugId: drugId,
      weightKg: w,
      conc: c,
      minMg: round1(minMg),
      maxMg: round1(maxMg),
      minMl: round1(minMl),
      maxMl: round1(maxMl),
      midMg: round1(midMg),
      midMl: round1(midMg / c),
      capped: capped,
      rawMinMg: round1(rawMinMg),
      rawMaxMg: round1(rawMaxMg),
      dailyMg: round1(dailyMg),
      dailyMl: round1(dailyMl),
      maxPerDay: d.maxPerDay
    };
  }

  /* ---------------- 월령(개월) 안전 게이트 ---------------- */
  function ageInfo(months) {
    if (months === null || months === undefined || months === '' || !isFinite(Number(months))) {
      return { known: false, months: null, level: 'unknown' };
    }
    var m = Number(months);
    if (m < 0) return { known: false, months: null, level: 'unknown' };
    if (m < 3) return { known: true, months: m, level: 'emergency' };
    if (m < 4) return { known: true, months: m, level: 'acet_caution' };
    if (m < 6) return { known: true, months: m, level: 'acet_only' };
    return { known: true, months: m, level: 'ok' };
  }

  /* 'ok' | 'caution' | 'blocked_emergency' | 'blocked_age' */
  function drugStatus(drugId, months) {
    var age = ageInfo(months);
    if (!age.known) return 'ok';
    if (age.level === 'emergency') return 'blocked_emergency';
    if (drugId === 'acet') {
      return age.level === 'acet_caution' ? 'caution' : 'ok';
    }
    // 이부프로펜·덱시부프로펜(NSAIDs): 생후 6개월 미만 금지
    if (age.level === 'acet_caution' || age.level === 'acet_only') return 'blocked_age';
    return 'ok';
  }

  /* ---------------- 복용 시각 해석 ---------------- */
  /* HH:MM — 지금보다 미래(밤 12시 넘김)면 어제로 본다. */
  function resolveTakenAt(hhmm, now) {
    var m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm == null ? '' : hhmm).trim());
    if (!m) return null;
    var h = Number(m[1]), mi = Number(m[2]);
    if (h > 23 || mi > 59) return null;
    var nowD = now || new Date();
    var d = new Date(nowD.getFullYear(), nowD.getMonth(), nowD.getDate(), h, mi, 0, 0);
    if (d.getTime() > nowD.getTime() + 60 * 1000) {
      d.setDate(d.getDate() - 1);
    }
    return d;
  }

  /* ---------------- 다음 복용·교차복용 시각 ---------------- */
  function timingFor(drugId, takenAt) {
    var d = DRUGS[drugId];
    if (!d || !takenAt) return null;
    return {
      sameMinAt: new Date(takenAt.getTime() + d.intervalMinH * 3600 * 1000),
      sameMaxAt: new Date(takenAt.getTime() + d.intervalMaxH * 3600 * 1000),
      crossAt: new Date(takenAt.getTime() + CROSS_MIN_H * 3600 * 1000),
      crossDrugIds: GROUPS[d.group].otherIds.slice()
    };
  }

  /* ---------------- 표시용 포맷 ---------------- */
  function fmtClock(d) { return pad2(d.getHours()) + ':' + pad2(d.getMinutes()); }

  function dayDiff(a, b) {
    var da = new Date(a.getFullYear(), a.getMonth(), a.getDate());
    var db = new Date(b.getFullYear(), b.getMonth(), b.getDate());
    return Math.round((da.getTime() - db.getTime()) / 86400000);
  }

  function fmtWhen(d, now) {
    var diff = dayDiff(d, now || new Date());
    if (diff === 0) return fmtClock(d);
    if (diff === 1) return '내일 ' + fmtClock(d);
    if (diff === -1) return '어제 ' + fmtClock(d);
    return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + fmtClock(d);
  }

  function fmtFullWhen(d, now) {
    var diff = dayDiff(d, now || new Date());
    var base = (d.getMonth() + 1) + '/' + d.getDate() + ' ' + fmtClock(d);
    if (diff === 0) return '오늘 ' + base;
    if (diff === -1) return '어제 ' + base;
    if (diff === 1) return '내일 ' + base;
    return base;
  }

  function fmtCountdown(targetMs, nowMs) {
    var ms = targetMs - nowMs;
    if (ms <= 0) return '지금 가능';
    var totalMin = Math.ceil(ms / 60000);
    if (totalMin < 1) return '곧 가능';
    if (totalMin < 60) return totalMin + '분 뒤';
    var h = Math.floor(totalMin / 60), m = totalMin % 60;
    return h + '시간' + (m ? ' ' + m + '분' : '') + ' 뒤';
  }

  function fmtNum(n) {
    var s = String(round1(n));
    var parts = s.split('.');
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return parts.join('.');
  }

  function fmtMlRange(dose) {
    if (!dose || !dose.ok) return '';
    if (dose.minMl === dose.maxMl) return dose.minMl.toFixed(1) + 'mL';
    return dose.minMl.toFixed(1) + '~' + dose.maxMl.toFixed(1) + 'mL';
  }

  function fmtMgRange(dose) {
    if (!dose || !dose.ok) return '';
    if (dose.minMg === dose.maxMg) return fmtNum(dose.minMg) + 'mg';
    return fmtNum(dose.minMg) + '~' + fmtNum(dose.maxMg) + 'mg';
  }

  /* 최근 24시간 같은 성분 복용 횟수 */
  function countIn24h(records, drugId, nowMs) {
    if (!records || !records.length) return 0;
    var n = 0;
    for (var i = 0; i < records.length; i++) {
      var r = records[i];
      if (r.drug !== drugId) continue;
      var diff = nowMs - Number(r.at);
      if (diff >= -60000 && diff < 24 * 3600 * 1000) n++;
    }
    return n;
  }

  global.BabyFeverCalc = {
    doseFor: doseFor,
    ageInfo: ageInfo,
    drugStatus: drugStatus,
    resolveTakenAt: resolveTakenAt,
    timingFor: timingFor,
    fmtClock: fmtClock,
    fmtWhen: fmtWhen,
    fmtFullWhen: fmtFullWhen,
    fmtCountdown: fmtCountdown,
    fmtNum: fmtNum,
    fmtMlRange: fmtMlRange,
    fmtMgRange: fmtMgRange,
    countIn24h: countIn24h,
    dayDiff: dayDiff,
    round1: round1
  };
})(typeof window !== 'undefined' ? window : globalThis);
