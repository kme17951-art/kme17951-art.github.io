/* ==========================================================================
   진짜 연말정산 환급 계산기 — 번제로 (번거로움 ZERO)
   2026년 귀속(2027년 1~2월 연말정산) 기준 · 100% 브라우저 로컬 계산
   ========================================================================== */
(function () {
  'use strict';

  /* ---------------- 공통 도우미 ---------------- */
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  function fmt(n) {
    n = Math.round(Number(n) || 0);
    return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }
  function won(n) { return fmt(n) + '원'; }
  function parseNum(v) { return Number(String(v == null ? '' : v).replace(/[^\d]/g, '')) || 0; }
  function clamp(n, lo, hi) { n = Number(n) || 0; return Math.max(lo, Math.min(hi, n)); }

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

  var toastTimer = null;
  function toast(msg) {
    var el = $('#toast'); if (!el) return;
    el.textContent = msg;
    el.classList.add('is-show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('is-show'); }, 2200);
  }

  /* ---------------- 상태 ---------------- */
  var state = {
    gross: 0, spouse: 0, kids9: 0, kids8: 0, others: 0,
    withheldMode: 'auto', withheld: 0,
    cardCredit: 0, cardDebit: 0, cardMt: 0, cardCulture: 0,
    pension: 0, irp: 0, rent: 0, medical: 0, medicalCap: false,
    glassesCount: 0, glassesAmt: 0,
    infertility: 0, postpartum: 0,
    eduSchoolAmt: 0, eduSchoolCount: 0, eduCollegeAmt: 0, eduCollegeCount: 0,
    donation: 0, hometown: 0,
    housingSavings: 0, jeonse: 0, lifeInsurance: 0,
    married: false, birth: 0,
    parents70: 0, disabled: 0, singleParent: false
  };

  var ITEM_KEYS = ['rent', 'pension', 'glasses', 'birthcare', 'education', 'donation', 'hometown', 'housing', 'jeonse', 'insurance', 'events', 'family'];
  var active = {};
  ITEM_KEYS.forEach(function (k) { active[k] = false; });

  var ITEM_FIELDS = {
    rent: ['rent'],
    pension: ['pension', 'irp'],
    glasses: ['glassesCount', 'glassesAmt'],
    birthcare: ['infertility', 'postpartum'],
    education: ['eduSchoolAmt', 'eduSchoolCount', 'eduCollegeAmt', 'eduCollegeCount'],
    donation: ['donation'],
    hometown: ['hometown'],
    housing: ['housingSavings'],
    jeonse: ['jeonse'],
    insurance: ['lifeInsurance'],
    events: ['married', 'birth'],
    family: ['parents70', 'disabled', 'singleParent']
  };
  var ITEM_LABEL = {
    rent: '월세 세액공제', pension: '연금저축·IRP 세액공제', glasses: '안경·콘택트렌즈',
    birthcare: '난임시술비·산후조리원', education: '교육비', donation: '기부금',
    hometown: '고향사랑기부금', housing: '주택청약종합저축', jeonse: '전세자금대출 원리금',
    insurance: '보장성보험료', events: '결혼·출산 세액공제', family: '가족 추가공제'
  };

  /* ---------------- 세법 상수 (2026년 귀속) ---------------- */
  var BASIC_PER = 1500000;
  var PENSION_RATE_LOW = 0.15, PENSION_RATE_HIGH = 0.12;     // 국세 기준 (지방세 10% 별도)
  var PENSION_CAP_SELF = 6000000, PENSION_CAP_TOTAL = 9000000;
  var RENT_CAP = 10000000;
  var MED_THRESHOLD = 0.03, MED_FAMILY_CAP = 7000000;
  var GLASSES_CAP_PER = 500000, POSTPARTUM_CAP = 2000000;
  var EDU_SCHOOL_CAP = 3000000, EDU_COLLEGE_CAP = 9000000;
  var INSURANCE_CAP = 1000000;
  var HOUSING_SAVINGS_CAP = 3000000, HOUSING_TOTAL_CAP = 4000000;
  var STANDARD_CREDIT = 130000;
  // 2026년 근로자 부담 4대보험료율
  var RATE_NPS = 0.0475, NPS_MONTHLY_CAP = 6590000;
  var RATE_HEALTH = 0.03595, RATE_LTC_OF_HEALTH = 0.1314, RATE_EMPLOY = 0.009;

  /* ---------------- 세법 계산 ---------------- */
  function calcWorkDed(g) {
    if (g <= 5000000) return g * 0.7;
    if (g <= 15000000) return 3500000 + (g - 5000000) * 0.4;
    if (g <= 45000000) return 7500000 + (g - 15000000) * 0.15;
    if (g <= 100000000) return 12000000 + (g - 45000000) * 0.05;
    return Math.min(20000000, 14750000 + (g - 100000000) * 0.02);
  }

  var TAX_BRACKETS = [
    { upTo: 14000000, rate: 0.06, prog: 0 },
    { upTo: 50000000, rate: 0.15, prog: 1260000 },
    { upTo: 88000000, rate: 0.24, prog: 5760000 },
    { upTo: 150000000, rate: 0.35, prog: 15440000 },
    { upTo: 300000000, rate: 0.38, prog: 19940000 },
    { upTo: 500000000, rate: 0.40, prog: 25940000 },
    { upTo: 1000000000, rate: 0.42, prog: 35940000 },
    { upTo: Infinity, rate: 0.45, prog: 65940000 }
  ];
  function bracketOf(taxBase) {
    for (var i = 0; i < TAX_BRACKETS.length; i++) if (taxBase <= TAX_BRACKETS[i].upTo) return TAX_BRACKETS[i];
    return TAX_BRACKETS[TAX_BRACKETS.length - 1];
  }
  function calcTax(taxBase) {
    if (taxBase <= 0) return 0;
    var b = bracketOf(taxBase);
    return Math.max(0, Math.floor(taxBase * b.rate - b.prog));
  }

  function earnedCredit(tax, gross) {
    if (tax <= 0) return 0;
    var calc = tax <= 1300000 ? tax * 0.55 : 715000 + (tax - 1300000) * 0.30;
    var limit;
    if (gross <= 33000000) limit = 740000;
    else if (gross <= 70000000) limit = Math.max(660000, 740000 - (gross - 33000000) * 0.008);
    else if (gross <= 120000000) limit = Math.max(500000, 660000 - (gross - 70000000) * 0.5);
    else limit = Math.max(200000, 500000 - (gross - 120000000) * 0.5);
    return Math.floor(Math.min(calc, limit));
  }

  function calcCard(e, gross) {
    var over70 = gross > 70000000;
    var credit = e.cardCredit, debit = e.cardDebit, mt = e.cardMt;
    var culture = over70 ? 0 : e.cardCulture;
    var total = credit + debit + mt + culture;
    var threshold = gross * 0.25;
    var dRaw = credit * 0.15 + debit * 0.30 + mt * 0.40 + culture * 0.30;
    var thDed = 0;
    if (total > threshold) {
      if (threshold <= credit) thDed = threshold * 0.15;
      else if (threshold <= credit + debit + culture) thDed = credit * 0.15 + (threshold - credit) * 0.30;
      else thDed = credit * 0.15 + (debit + culture) * 0.30 + Math.max(0, threshold - credit - debit - culture) * 0.40;
    }
    var raw = Math.max(0, dRaw - thDed);
    var kids = e.kids9 + e.kids8;
    var baseLimit = over70 ? 2500000 : 3000000;
    if (kids === 1) baseLimit += over70 ? 250000 : 500000;
    else if (kids >= 2) baseLimit += over70 ? 500000 : 1000000;
    var addLimit = over70 ? 2000000 : 3000000;
    var base = Math.min(raw, baseLimit);
    var addEligible = mt * 0.40 + culture * 0.30;
    var additional = Math.min(Math.max(0, raw - baseLimit), addEligible, addLimit);
    var deduction = Math.floor(base + additional);
    return {
      over70: over70, credit: credit, debit: debit, mt: mt, culture: culture, cultureIgnored: over70 ? e.cardCulture : 0,
      total: total, threshold: threshold, dRaw: dRaw, thDed: thDed, raw: raw,
      baseLimit: baseLimit, base: Math.floor(base), addLimit: addLimit, addEligible: addEligible,
      additional: Math.floor(additional), deduction: deduction
    };
  }

  function calcHousing(e, gross) {
    var savings = 0;
    if (gross <= 70000000) savings = Math.floor(Math.min(e.housingSavings, HOUSING_SAVINGS_CAP) * 0.40);
    var jeonse = Math.floor(Math.min(e.jeonse * 0.40, Math.max(0, HOUSING_TOTAL_CAP - savings)));
    return { savings: savings, jeonse: jeonse, total: savings + jeonse };
  }

  function calcMedical(e, gross) {
    var threshold = gross * MED_THRESHOLD;
    var rem = threshold;
    var credit = 0;
    var lines = [];
    var count = Math.max(1, e.glassesCount || 1);
    var glasses = e.glassesAmt > 0 ? Math.min(e.glassesAmt, count * GLASSES_CAP_PER) : 0;
    var postpartum = Math.min(e.postpartum, POSTPARTUM_CAP);
    var general = e.medical + glasses + postpartum;
    var capApplied = 0;
    if (e.medicalCap && general > MED_FAMILY_CAP) { capApplied = general - MED_FAMILY_CAP; general = MED_FAMILY_CAP; }
    if (general > 0) {
      var cut = Math.min(general, rem); rem -= cut;
      var c1 = (general - cut) * 0.15; credit += c1;
      lines.push({ key: 'general', base: general, used: general - cut, rate: 0.15, credit: c1 });
    }
    if (e.infertility > 0) {
      var cut2 = Math.min(e.infertility, rem); rem -= cut2;
      var c2 = (e.infertility - cut2) * 0.30; credit += c2;
      lines.push({ key: 'infertility', base: e.infertility, used: e.infertility - cut2, rate: 0.30, credit: c2 });
    }
    return {
      threshold: threshold, general: general, glasses: glasses, postpartum: postpartum,
      capApplied: capApplied, infertility: e.infertility, credit: Math.floor(credit), lines: lines,
      remainingThreshold: rem
    };
  }

  function childCredit(n) {
    if (n <= 0) return 0;
    if (n === 1) return 250000;
    if (n === 2) return 550000;
    return 550000 + (n - 3) * 400000;
  }
  function birthCredit(b) { return b === 1 ? 300000 : b === 2 ? 500000 : b >= 3 ? 700000 : 0; }
  function donationCredit(x) {
    if (x <= 0) return 0;
    if (x <= 10000000) return Math.floor(x * 0.15);
    return Math.floor(1500000 + (x - 10000000) * 0.30);
  }
  function hometownCredit(x) {
    if (x <= 0) return 0;
    if (x <= 100000) return Math.floor(x * 100 / 110);
    if (x <= 200000) return Math.floor(100000 * 100 / 110 + (x - 100000) * 0.40);
    return Math.floor(100000 * 100 / 110 + 100000 * 0.40 + (x - 200000) * 0.15);
  }

  /* ---------------- 간이세액표 ---------------- */
  var tableCache = null;
  function getTable() {
    if (tableCache) return tableCache;
    var raw = window.TAX_REFUND_WITHHOLDING_2026;
    if (!raw || !raw.ROWS) return null;
    tableCache = raw.ROWS.split(';').map(function (part) {
      var seg = part.split(':');
      var start = Number(seg[0]) * 1000;
      var vals = seg[1].split(',').map(function (x) { return parseInt(x, 36) * raw.UNIT; });
      return { start: start, vals: vals };
    });
    return tableCache;
  }
  function estimateWithheld(gross, familyCount, childCount) {
    var out = { annual: 0, monthly: 0, childMonthly: 0, family: clamp(familyCount, 1, 11), capped: false, noTable: false };
    if (gross <= 0) return out;
    var rows = getTable();
    if (!rows) { out.noTable = true; return out; }
    var monthly = gross / 12;
    if (monthly < rows[0].start) return out;
    var idx = -1;
    for (var i = 0; i < rows.length; i++) { if (rows[i].start <= monthly) idx = i; else break; }
    if (idx < 0) return out;
    if (idx === rows.length - 1 && monthly >= 10000000) out.capped = true;
    var row = rows[idx];
    var val = row.vals[out.family - 1] || 0;
    var n = childCount || 0;
    var childSub = n === 1 ? 20830 : n === 2 ? 45830 : n >= 3 ? 45830 + (n - 2) * 33330 : 0;
    var net = Math.max(0, val - childSub);
    out.monthly = net; out.childMonthly = childSub; out.annual = net * 12;
    return out;
  }

  /* ---------------- 종합 계산 ---------------- */
  function calc(e) {
    var g = e.gross;
    if (g <= 0) return null;

    var workDed = Math.floor(calcWorkDed(g));
    var workIncome = Math.max(0, g - workDed);
    var basicCount = 1 + e.spouse + e.kids9 + e.kids8 + e.others;
    var basicDed = basicCount * BASIC_PER;
    var extraPersonal = e.parents70 * 1000000 + e.disabled * 2000000 + (e.singleParent ? 1000000 : 0);

    var pensionBase = Math.min(g, NPS_MONTHLY_CAP * 12);
    var npsDed = Math.floor(pensionBase * RATE_NPS + 1e-6);
    var healthDed = Math.floor(g * RATE_HEALTH + 1e-6);
    var ltcDed = Math.floor(healthDed * RATE_LTC_OF_HEALTH + 1e-6);
    var employDed = Math.floor(g * RATE_EMPLOY + 1e-6);
    var socialIns = healthDed + ltcDed + employDed;   // 특별소득공제 (건강·장기요양·고용)

    var card = calcCard(e, g);
    var housing = calcHousing(e, g);

    // 세액공제 (국세 기준)
    var pensionSelf = Math.min(Math.max(0, e.pension), PENSION_CAP_SELF);
    var pensionIrp = Math.min(Math.max(0, e.irp), Math.max(0, PENSION_CAP_TOTAL - pensionSelf));
    var pensionEligible = pensionSelf + pensionIrp;
    var pensionRate = g <= 55000000 ? PENSION_RATE_LOW : PENSION_RATE_HIGH;
    var pensionCreditAmt = Math.floor(pensionEligible * pensionRate);

    var rentRate = 0, rentBase = 0, rentCreditAmt = 0;
    if (g <= 80000000) {
      rentRate = g <= 55000000 ? 0.17 : 0.15;
      rentBase = Math.min(e.rent, RENT_CAP);
      rentCreditAmt = Math.floor(rentBase * rentRate);
    }
    var med = calcMedical(e, g);

    var eduSchoolCount = Math.max(1, e.eduSchoolCount || 1);
    var eduCollegeCount = Math.max(1, e.eduCollegeCount || 1);
    var eduSchoolEligible = e.eduSchoolAmt > 0 ? Math.min(e.eduSchoolAmt, eduSchoolCount * EDU_SCHOOL_CAP) : 0;
    var eduCollegeEligible = e.eduCollegeAmt > 0 ? Math.min(e.eduCollegeAmt, eduCollegeCount * EDU_COLLEGE_CAP) : 0;
    var eduCreditAmt = Math.floor((eduSchoolEligible + eduCollegeEligible) * 0.15);
    var insuranceCreditAmt = Math.floor(Math.min(e.lifeInsurance, INSURANCE_CAP) * 0.12);
    var donationCreditAmt = donationCredit(e.donation);
    var hometownCreditAmt = hometownCredit(e.hometown);
    var childCreditAmt = childCredit(e.kids9);
    var marriageCreditAmt = e.married ? 500000 : 0;
    var birthCreditAmt = birthCredit(e.birth);

    // ── 안 A: 특별소득공제(건강·고용보험료, 주택자금) + 특별세액공제(의료비·교육비·기부금·보험료) + 월세 적용
    var taxableA = Math.max(0, workIncome - basicDed - extraPersonal - npsDed - socialIns - card.deduction - housing.total);
    var taxA = calcTax(taxableA);
    var earnedA = earnedCredit(taxA, g);
    var creditsA = [];
    creditsA.push({ key: 'earned', label: '근로소득세액공제', amt: earnedA, note: '산출세액의 55%·30%, 총급여별 한도 적용' });
    if (childCreditAmt) creditsA.push({ key: 'child', label: '자녀세액공제', amt: childCreditAmt, note: '만 9세 이상 자녀 ' + e.kids9 + '명' });
    if (marriageCreditAmt) creditsA.push({ key: 'marriage', label: '결혼세액공제', amt: marriageCreditAmt, note: '2024~2026년 혼인신고 1회' });
    if (birthCreditAmt) creditsA.push({ key: 'birth', label: '출산·입양 세액공제', amt: birthCreditAmt, note: e.birth === 1 ? '첫째' : e.birth === 2 ? '둘째' : '셋째 이상' });
    if (pensionCreditAmt) creditsA.push({ key: 'pension', label: '연금계좌 세액공제', amt: pensionCreditAmt, note: '납입 ' + won(pensionEligible) + ' × ' + (pensionRate * 100).toFixed(0) + '%' });
    if (rentCreditAmt) creditsA.push({ key: 'rent', label: '월세 세액공제', amt: rentCreditAmt, note: won(rentBase) + ' × ' + (rentRate * 100).toFixed(0) + '%' });
    if (med.credit) creditsA.push({ key: 'medical', label: '의료비 세액공제', amt: med.credit, note: '총급여 3% 문턱 ' + won(med.threshold) + ' 차감 후' });
    if (eduCreditAmt) creditsA.push({ key: 'education', label: '교육비 세액공제', amt: eduCreditAmt, note: '납입액의 15%' });
    if (insuranceCreditAmt) creditsA.push({ key: 'insurance', label: '보장성보험료 세액공제', amt: insuranceCreditAmt, note: '연 100만 원 한도 × 12%' });
    if (donationCreditAmt) creditsA.push({ key: 'donation', label: '기부금 세액공제', amt: donationCreditAmt, note: '1,000만 원까지 15%' });
    if (hometownCreditAmt) creditsA.push({ key: 'hometown', label: '고향사랑기부금 세액공제', amt: hometownCreditAmt, note: '10만 전액 · 10~20만 40% · 초과 15%' });
    var sumA = creditsA.reduce(function (s, c) { return s + c.amt; }, 0);
    var detA = Math.max(0, taxA - sumA);
    var unusedA = Math.max(0, sumA - taxA);

    // ── 안 B: 표준세액공제 13만 원 (특별소득공제·특별세액공제·월세 포기)
    var taxableB = Math.max(0, workIncome - basicDed - extraPersonal - npsDed - card.deduction);
    var taxB = calcTax(taxableB);
    var earnedB = earnedCredit(taxB, g);
    var creditsB = [];
    creditsB.push({ key: 'earned', label: '근로소득세액공제', amt: earnedB, note: '산출세액의 55%·30%, 총급여별 한도 적용' });
    if (childCreditAmt) creditsB.push({ key: 'child', label: '자녀세액공제', amt: childCreditAmt, note: '만 9세 이상 자녀 ' + e.kids9 + '명' });
    if (marriageCreditAmt) creditsB.push({ key: 'marriage', label: '결혼세액공제', amt: marriageCreditAmt, note: '2024~2026년 혼인신고 1회' });
    if (birthCreditAmt) creditsB.push({ key: 'birth', label: '출산·입양 세액공제', amt: birthCreditAmt, note: e.birth === 1 ? '첫째' : e.birth === 2 ? '둘째' : '셋째 이상' });
    if (pensionCreditAmt) creditsB.push({ key: 'pension', label: '연금계좌 세액공제', amt: pensionCreditAmt, note: '납입 ' + won(pensionEligible) + ' × ' + (pensionRate * 100).toFixed(0) + '%' });
    if (hometownCreditAmt) creditsB.push({ key: 'hometown', label: '고향사랑기부금 세액공제', amt: hometownCreditAmt, note: '10만 전액 · 10~20만 40% · 초과 15%' });
    creditsB.push({ key: 'standard', label: '표준세액공제', amt: STANDARD_CREDIT, note: '보험료·의료비·교육비·기부금·월세 공제 대신' });
    var sumB = creditsB.reduce(function (s, c) { return s + c.amt; }, 0);
    var detB = Math.max(0, taxB - sumB);

    var useB = detB < detA;
    var determined = useB ? detB : detA;
    var taxBaseUsed = useB ? taxableB : taxableA;
    var taxUsed = useB ? taxB : taxA;
    var creditsUsed = useB ? creditsB : creditsA;
    var unused = useB ? Math.max(0, sumB - taxB) : unusedA;

    // 기납부세액
    var wh = { nat: 0, est: true, info: null };
    if (e.withheldMode === 'manual') {
      wh = { nat: Math.max(0, e.withheld || 0), est: false, info: null };
    } else {
      var info = estimateWithheld(g, basicCount, e.kids9);
      wh = { nat: info.annual, est: true, info: info };
    }
    var withheldNat = Math.floor(wh.nat);
    var withheldTotal = Math.floor(withheldNat * 1.1);
    var determinedTotal = Math.floor(determined * 1.1);
    var diff = withheldTotal - determinedTotal;   // + 환급, − 추가 납부

    return {
      gross: g, workDed: workDed, workIncome: workIncome,
      basicCount: basicCount, basicDed: basicDed, extraPersonal: extraPersonal,
      npsDed: npsDed, healthDed: healthDed, ltcDed: ltcDed, employDed: employDed, socialIns: socialIns,
      card: card, housing: housing,
      pensionEligible: pensionEligible, pensionRate: pensionRate, pensionCreditAmt: pensionCreditAmt,
      rentBase: rentBase, rentRate: rentRate, rentCreditAmt: rentCreditAmt, rentEligible: g <= 80000000,
      med: med, eduCreditAmt: eduCreditAmt, eduSchoolEligible: eduSchoolEligible, eduCollegeEligible: eduCollegeEligible,
      insuranceCreditAmt: insuranceCreditAmt, donationCreditAmt: donationCreditAmt, hometownCreditAmt: hometownCreditAmt,
      childCreditAmt: childCreditAmt, marriageCreditAmt: marriageCreditAmt, birthCreditAmt: birthCreditAmt,
      optionA: { taxable: taxableA, tax: taxA, credits: creditsA, sum: sumA, determined: detA, unused: unusedA },
      optionB: { taxable: taxableB, tax: taxB, credits: creditsB, sum: sumB, determined: detB, unused: Math.max(0, sumB - taxB) },
      useB: useB, taxBase: taxBaseUsed, tax: taxUsed, credits: creditsUsed, unusedCredit: unused,
      bracket: bracketOf(taxBaseUsed),
      withheldNat: withheldNat, withheldTotal: withheldTotal, withheldEst: wh.est, withheldInfo: wh.info,
      determined: determined, determinedTotal: determinedTotal, diff: diff
    };
  }

  /* ---------------- 유효 상태 ---------------- */
  function effective() {
    return {
      gross: state.gross, spouse: state.spouse, kids9: state.kids9, kids8: state.kids8, others: state.others,
      withheldMode: state.withheldMode, withheld: state.withheld,
      cardCredit: state.cardCredit, cardDebit: state.cardDebit, cardMt: state.cardMt, cardCulture: state.cardCulture,
      pension: active.pension ? state.pension : 0,
      irp: active.pension ? state.irp : 0,
      rent: active.rent ? state.rent : 0,
      medical: state.medical, medicalCap: state.medicalCap,
      glassesCount: active.glasses ? state.glassesCount : 0, glassesAmt: active.glasses ? state.glassesAmt : 0,
      infertility: active.birthcare ? state.infertility : 0, postpartum: active.birthcare ? state.postpartum : 0,
      eduSchoolAmt: active.education ? state.eduSchoolAmt : 0, eduSchoolCount: active.education ? state.eduSchoolCount : 0,
      eduCollegeAmt: active.education ? state.eduCollegeAmt : 0, eduCollegeCount: active.education ? state.eduCollegeCount : 0,
      donation: active.donation ? state.donation : 0,
      hometown: active.hometown ? state.hometown : 0,
      housingSavings: active.housing ? state.housingSavings : 0,
      jeonse: active.jeonse ? state.jeonse : 0,
      lifeInsurance: active.insurance ? state.lifeInsurance : 0,
      married: active.events ? state.married : false,
      birth: active.events ? state.birth : 0,
      parents70: active.family ? state.parents70 : 0,
      disabled: active.family ? state.disabled : 0,
      singleParent: active.family ? state.singleParent : false
    };
  }
  function zeroItem(e, item) {
    (ITEM_FIELDS[item] || []).forEach(function (k) {
      if (typeof e[k] === 'boolean') e[k] = false; else e[k] = 0;
    });
    return e;
  }
  function effectiveNoItems() {
    var e = effective();
    ITEM_KEYS.forEach(function (k) { zeroItem(e, k); });
    return e;
  }

  /* ---------------- 입력 바인딩 ---------------- */
  var BIND = [
    ['q-gross', 'gross', 'money'],
    ['q-withheld', 'withheld', 'money'],
    ['q-card-credit', 'cardCredit', 'money'],
    ['q-card-debit', 'cardDebit', 'money'],
    ['q-card-mt', 'cardMt', 'money'],
    ['q-card-culture', 'cardCulture', 'money'],
    ['q-pension', 'pension', 'money', 'pension'],
    ['q-irp', 'irp', 'money', 'pension'],
    ['q-rent', 'rent', 'money', 'rent'],
    ['q-medical', 'medical', 'money'],
    ['c-gross', 'gross', 'money'],
    ['c-rent', 'rent', 'money', 'rent'],
    ['c-pension', 'pension', 'money', 'pension'],
    ['c-irp', 'irp', 'money', 'pension'],
    ['c-glasses-count', 'glassesCount', 'count', 'glasses'],
    ['c-glasses-amt', 'glassesAmt', 'money', 'glasses'],
    ['c-infertility', 'infertility', 'money', 'birthcare'],
    ['c-postpartum', 'postpartum', 'money', 'birthcare'],
    ['c-edu-school-amt', 'eduSchoolAmt', 'money', 'education'],
    ['c-edu-school-count', 'eduSchoolCount', 'count', 'education'],
    ['c-edu-college-amt', 'eduCollegeAmt', 'money', 'education'],
    ['c-edu-college-count', 'eduCollegeCount', 'count', 'education'],
    ['c-donation', 'donation', 'money', 'donation'],
    ['c-hometown', 'hometown', 'money', 'hometown'],
    ['c-housing', 'housingSavings', 'money', 'housing'],
    ['c-jeonse', 'jeonse', 'money', 'jeonse'],
    ['c-insurance', 'lifeInsurance', 'money', 'insurance']
  ];

  function isMoneyKey(k) { return ['gross', 'withheld', 'cardCredit', 'cardDebit', 'cardMt', 'cardCulture', 'pension', 'irp', 'rent', 'medical', 'glassesAmt', 'infertility', 'postpartum', 'eduSchoolAmt', 'eduCollegeAmt', 'donation', 'hometown', 'housingSavings', 'jeonse', 'lifeInsurance'].indexOf(k) >= 0; }

  function setState(key, val) {
    state[key] = val;
  }

  function handleInput(el, key, type, item) {
    var v = parseNum(el.value);
    if (type === 'count') v = clamp(v, 0, 30);
    setState(key, v);
    if (item && v > 0) active[item] = true;
    if (type === 'money') {
      el.value = v ? fmt(v) : '';
      // 커서를 끝으로
      if (document.activeElement === el && el.setSelectionRange) {
        var len = el.value.length;
        try { el.setSelectionRange(len, len); } catch (err) {}
      }
    }
    render();
  }

  function bindInputs() {
    BIND.forEach(function (b) {
      var el = document.getElementById(b[0]);
      if (!el) return;
      el.addEventListener('input', function () { handleInput(el, b[1], b[2], b[3]); });
    });
  }

  /* ---------------- 렌더 ---------------- */
  function syncInputs() {
    BIND.forEach(function (b) {
      var el = document.getElementById(b[0]);
      if (!el) return;
      if (document.activeElement === el) return;
      var v = state[b[1]];
      if (b[2] === 'money') el.value = v ? fmt(v) : '';
      else el.value = v ? String(v) : '';
    });
    // 한글 금액
    BIND.forEach(function (b) {
      if (b[2] !== 'money') return;
      var kr = document.getElementById(b[0] + '-kr');
      if (!kr) return;
      var v = state[b[1]];
      kr.textContent = '한글 금액: ' + toKoreanAmount(v);
    });
    // 스테퍼 값
    ['spouse', 'kids9', 'kids8', 'others'].forEach(function (k) {
      var el = document.getElementById('v-' + k);
      if (el) el.textContent = String(state[k]);
    });
    ['parents70', 'disabled'].forEach(function (k) {
      var el = document.getElementById('v-' + k);
      if (el) el.textContent = String(state[k]);
    });
    // 기납부세액 모드
    $$('[data-withheld-mode]').forEach(function (btn) {
      btn.setAttribute('aria-pressed', btn.getAttribute('data-withheld-mode') === state.withheldMode ? 'true' : 'false');
    });
    var wwrap = $('#q-withheld-wrap');
    if (wwrap) wwrap.hidden = state.withheldMode !== 'manual';
    // 체크박스·라디오
    ITEM_KEYS.forEach(function (k) {
      var cb = document.querySelector('[data-chk="' + k + '"]');
      if (cb) cb.checked = !!active[k];
      var body = cb ? cb.closest('.chk-item').querySelector('.chk-body') : null;
      if (body) body.hidden = !active[k];
    });
    var mc = $('#q-medical-cap'); if (mc) mc.checked = !!state.medicalCap;
    var mr = $('#c-married'); if (mr) mr.checked = !!state.married;
    var ss = $('#c-single'); if (ss) ss.checked = !!state.singleParent;
    $$('input[name="c-birth"]').forEach(function (r) { r.checked = Number(r.value) === Number(state.birth); });
    // 총급여 칩
    $$('[data-gross]').forEach(function (c) {
      c.setAttribute('aria-pressed', Number(c.getAttribute('data-gross')) === state.gross ? 'true' : 'false');
    });
  }

  function ensureActiveFromState() {
    ITEM_KEYS.forEach(function (k) {
      if (active[k]) return;
      var on = false;
      (ITEM_FIELDS[k] || []).forEach(function (f) {
        if (typeof state[f] === 'boolean') { if (state[f]) on = true; }
        else if (Number(state[f]) > 0) on = true;
      });
      if (on) active[k] = true;
    });
  }

  /* ---------- 카드 박스 ---------- */
  function renderCardBox(c) {
    if (!c) {
      $('#cb-threshold').textContent = '0원';
      $('#cb-total').textContent = '0원';
      $('#cb-limit').textContent = '0원';
      $('#cb-ded').textContent = '0원';
      $('#cb-bar-fill').style.width = '0%';
      $('#cb-bar-label').textContent = '0%';
      $('#cb-note').textContent = '총급여를 넣으면 25% 문턱과 카드 소득공제를 계산해 드립니다.';
      return;
    }
    var card = c.card;
    $('#cb-threshold').textContent = won(card.threshold);
    $('#cb-total').textContent = won(card.total);
    var limitTxt = won(card.baseLimit) + ' + 추가 ' + won(card.addLimit);
    $('#cb-limit').textContent = limitTxt;
    $('#cb-ded').textContent = won(card.deduction);
    var pct = card.threshold > 0 ? Math.min(100, Math.round(card.total / card.threshold * 100)) : 0;
    $('#cb-bar-fill').style.width = pct + '%';
    $('#cb-bar-label').textContent = pct + '% · ' + won(card.total) + ' / ' + won(card.threshold);

    var parts = [];
    if (card.total <= card.threshold) {
      parts.push('아직 25% 문턱까지 ' + won(card.threshold - card.total) + ' 남았습니다. 문턱을 넘기 전까지는 카드 소득공제가 0원입니다.');
      parts.push('문턱까지는 신용카드(15%)로 채우고, 넘는 금액부터 체크카드·현금영수증(30%)으로 쓰는 게 유리합니다.');
    } else {
      parts.push('총급여 25% 문턱을 넘은 금액에 결제수단별 공제율을 곱했습니다.');
      if (card.deduction >= card.baseLimit && card.additional > 0) parts.push('기본 한도를 채워 전통시장·대중교통 추가 한도에서 ' + won(card.additional) + '을 더 공제했습니다.');
      if (card.additional === 0 && card.raw > card.baseLimit) parts.push('기본 한도를 넘어 더 공제되지 않은 금액이 있습니다. 전통시장·대중교통(40%)으로 쓰면 추가 한도(' + won(card.addLimit) + ')를 쓸 수 있습니다.');
    }
    if (card.over70) parts.push('총급여 7,000만 원을 넘어 도서·공연·영화·체육시설 사용분은 공제되지 않습니다.');
    else if (card.cultureIgnored) parts.push('');
    $('#cb-note').textContent = parts.join(' ');
  }

  /* ---------- 결과 ---------- */
  function renderResult(c) {
    var empty = $('#res-empty'), body = $('#res-body');
    if (!c) {
      empty.hidden = false; body.hidden = true;
      return;
    }
    empty.hidden = true; body.hidden = false;

    var isRefund = c.diff >= 0;
    var hero = $('#res-hero');
    hero.classList.toggle('is-zero', !isRefund);
    $('#res-badge').textContent = isRefund ? (c.diff === 0 ? '환급액 0원' : '예상 환급액') : '예상 추가 납부액';
    var abs = Math.abs(c.diff);
    $('#res-amount').innerHTML = fmt(abs) + '<small>원</small>';
    $('#res-korean').textContent = toKoreanAmount(abs) + (isRefund ? '' : ' 추가 납부');
    $('#res-korean').style.color = isRefund ? '' : 'var(--zero)';

    $('#res-withheld').textContent = won(c.withheldTotal);
    $('#res-determined').textContent = won(c.determinedTotal);
    $('#res-diff').textContent = (isRefund ? '+' : '−') + won(abs);

    var oneline = isRefund
      ? '1년 동안 미리 낸 세금 ' + won(c.withheldTotal) + '보다 다시 계산한 세금 ' + won(c.determinedTotal) + '이 ' + won(abs) + ' 적습니다. 2027년 2월 급여 정산 때 <b>' + won(abs) + '</b>을 돌려받습니다.'
      : '1년 동안 미리 낸 세금 ' + won(c.withheldTotal) + '보다 다시 계산한 세금 ' + won(c.determinedTotal) + '이 ' + won(abs) + ' 많습니다. 2027년 2월 급여 정산 때 <b>' + won(abs) + '</b>을 더 냅니다.';
    $('#res-oneline').innerHTML = oneline;

    var notes = [];
    if (c.withheldEst) {
      if (c.withheldInfo && c.withheldInfo.noTable) notes.push('간이세액표를 불러오지 못해 기납부세액을 0원으로 계산했습니다. 직접 입력하시기 바랍니다.');
      else if (c.withheldInfo && c.withheldInfo.capped) notes.push('총급여가 1억 2,000만 원을 넘어 간이세액표 한도(월 1,000만 원)로 추정했습니다. 원천징수영수증의 기납부세액을 직접 입력하면 더 정확합니다.');
      else notes.push('기납부세액은 2026년 근로소득 간이세액표로 추정했습니다 (총급여 ÷ 12 · 공제대상가족 ' + (c.withheldInfo ? c.withheldInfo.family : 1) + '명 · 자녀 ' + state.kids9 + '명 반영). 상여금·중도입사·원천징수 비율을 바꿨다면 원천징수영수증의 기납부세액을 직접 넣어 주시기 바랍니다.');
    } else {
      notes.push('기납부세액은 직접 입력한 값을 사용했습니다 (지방소득세 10% 자동 합산).');
    }
    if (c.unusedCredit > 0) notes.push('결정세액이 0원이 되어 다 쓰지 못한 세액공제가 ' + won(c.unusedCredit) + ' 있습니다. 세액공제는 낼 세금을 넘어서면 돌려주지 않습니다.');
    if (c.useB) notes.push('의료비·보험료·월세 등 대신 표준세액공제 13만 원이 더 유리해 그쪽으로 계산했습니다.');
    $('#res-limit-note').innerHTML = notes.join(' ');

    renderBreakdown(c);
    renderTip(c);
  }

  function bdRow(label, val, cls, note) {
    return '<div class="bd-row' + (cls ? ' ' + cls : '') + '"><span class="bd-l">' + label + (note ? '<em>' + note + '</em>' : '') + '</span><b>' + val + '</b></div>';
  }

  function renderBreakdown(c) {
    var h = '';
    var opt = c.useB ? c.optionB : c.optionA;
    h += '<div class="bd-group"><h4>1. 소득과 소득공제</h4>';
    h += bdRow('총급여 (비과세 제외)', won(c.gross));
    h += bdRow('− 근로소득공제', '−' + won(c.workDed));
    h += bdRow('= 근로소득금액', won(c.workIncome), 'is-sum');
    h += bdRow('− 기본공제 (' + c.basicCount + '명 × 150만 원)', '−' + won(c.basicDed));
    if (c.extraPersonal > 0) h += bdRow('− 추가 인적공제 (경로·장애인·한부모)', '−' + won(c.extraPersonal));
    h += bdRow('− 국민연금 보험료 (4.75%)', '−' + won(c.npsDed));
    if (!c.useB) {
      h += bdRow('− 건강·장기요양·고용보험료', '−' + won(c.socialIns), '', '건강 ' + fmt(c.healthDed) + ' · 장기요양 ' + fmt(c.ltcDed) + ' · 고용 ' + fmt(c.employDed));
    }
    h += bdRow('− 신용카드 등 소득공제', '−' + won(c.card.deduction));
    if (!c.useB && c.housing.total > 0) h += bdRow('− 주택청약·전세대출 소득공제', '−' + won(c.housing.total));
    h += bdRow('= 과세표준 (세율을 곱하는 기준)', won(opt.taxable), 'is-sum');
    h += '</div>';

    h += '<div class="bd-group"><h4>2. 세금과 세액공제</h4>';
    h += bdRow('산출세액 (과세표준 × ' + (c.bracket.rate * 100).toFixed(0) + '% − 누진공제)', won(opt.tax));
    opt.credits.forEach(function (cr) {
      h += bdRow('− ' + cr.label, '−' + won(cr.amt), 'is-minus', cr.note);
    });
    h += bdRow('= 결정세액 (소득세)', won(opt.determined), 'is-sum');
    h += bdRow('+ 지방소득세 (결정세액의 10%)', '+' + won(opt.determined * 0.1));
    h += bdRow('= 총 결정세액 (소득세 + 지방소득세)', won(c.determinedTotal), 'is-sum');
    h += bdRow((c.withheldEst ? '기납부세액 (간이세액표 추정)' : '기납부세액 (직접 입력)'), won(c.withheldTotal));
    h += bdRow(c.diff >= 0 ? '= 예상 환급액 (기납부 − 결정)' : '= 예상 추가 납부액 (결정 − 기납부)', (c.diff >= 0 ? '' : '−') + won(Math.abs(c.diff)), 'is-sum');
    h += '</div>';

    h += '<p class="bd-note">※ 표준세액공제(13만 원)와 특별소득·세액공제(건강보험료·의료비·교육비·기부금·보장성보험료·월세 등) 중 <b>세금이 더 적어지는 쪽을 자동으로</b> 골라 계산했습니다. 카드 소득공제·국민연금·자녀·연금계좌·결혼·출산·고향사랑기부금 공제는 두 방식 모두에 들어갑니다.</p>';
    $('#bd-body').innerHTML = h;
  }

  /* ---------- 카드 황금비율 팁 ---------- */
  function renderTip(c) {
    var el = $('#tip-body');
    if (!c) { el.innerHTML = ''; return; }
    var card = c.card;
    var html = '';
    if (c.determined <= 0) {
      el.innerHTML = '<p class="tip-warn">이미 결정세액이 0원이라, 공제를 더 늘려도 환급은 늘지 않습니다. 1년 동안 미리 낸 세금 ' + won(c.withheldTotal) + '을 전부 돌려받습니다.</p>' +
        '<p>대신 <b>내년(2027년 귀속)</b>을 위해 지금부터 <b>25% 문턱까지는 신용카드, 넘는 금액은 체크카드·현금영수증(30%)</b>, 연금저축·IRP 900만 원 한도를 기억해 두시기 바랍니다.</p>';
      return;
    }
    var toTh = Math.max(0, card.threshold - card.total);
    var baseRemain = Math.max(0, card.baseLimit - card.base);
    var addRemain = Math.max(0, card.addLimit - card.additional);
    var e0 = effective();
    var c0 = calc(e0);

    function deltaFor(mutate) {
      var e2 = JSON.parse(JSON.stringify(e0));
      mutate(e2);
      var c2 = calc(e2);
      if (!c2) return 0;
      return Math.max(0, c0.determinedTotal - c2.determinedTotal);
    }
    var plusDebit = deltaFor(function (e2) { e2.cardDebit += 1000000; });
    var plusCredit = deltaFor(function (e2) { e2.cardCredit += 1000000; });
    var plusMt = deltaFor(function (e2) { e2.cardMt += 1000000; });

    if (toTh > 0) {
      html += '<p>지금까지 카드·현금영수증 사용액은 <b>' + won(card.total) + '</b>입니다. 총급여 25% 문턱(<b>' + won(card.threshold) + '</b>)까지 <b>' + won(toTh) + '</b> 남았습니다.</p>';
      html += '<p><b>황금비율:</b> 문턱까지는 신용카드(공제율 15%)로 채우고, 문턱을 넘는 순간부터 <b>체크카드·현금영수증(30%)</b>으로 바꾸는 게 유리합니다. 문턱을 넘기 전까지는 아무리 써도 소득공제가 0원입니다.</p>';
      html += '<div class="tip-nums">';
      html += '<div class="tip-num"><span>문턱을 넘긴 뒤 체크카드 100만 원</span><b>소득공제 +' + won(300000) + '</b></div>';
      html += '<div class="tip-num"><span>지금 체크카드 100만 원 더 쓰면</span><b>예상 환급 ' + (plusDebit > 0 ? '+' + won(plusDebit) : '0원 (문턱 미달)') + '</b></div>';
      html += '</div>';
    } else if (baseRemain > 0) {
      html += '<p>25% 문턱을 넘었습니다. 지금 카드 소득공제는 <b>' + won(card.deduction) + '</b>이고, 기본 한도까지 <b>' + won(baseRemain) + '</b> 남았습니다. 남은 한도는 <b>체크카드·현금영수증(30%)</b>으로 채우는 게 가장 효율이 좋습니다.</p>';
      html += '<div class="tip-nums">';
      html += '<div class="tip-num"><span>체크카드 100만 원 더 쓰면</span><b>예상 환급 +' + won(plusDebit) + '</b></div>';
      html += '<div class="tip-num"><span>신용카드 100만 원 더 쓰면</span><b>예상 환급 +' + won(plusCredit) + '</b></div>';
      html += '</div>';
      html += '<p>같은 100만 원을 써도 체크카드가 신용카드보다 <b>' + won(Math.max(0, plusDebit - plusCredit)) + '</b> 더 돌려받습니다.</p>';
    } else {
      html += '<p>기본 한도(<b>' + won(card.baseLimit) + '</b>)를 다 채웠습니다. 이제부터는 <b>전통시장·대중교통(40%)</b>으로 쓰면 추가 한도 <b>' + won(addRemain) + '</b>까지 소득공제를 더 받을 수 있습니다.</p>';
      html += '<div class="tip-nums">';
      html += '<div class="tip-num"><span>전통시장·대중교통 100만 원 더 쓰면</span><b>예상 환급 +' + won(plusMt) + '</b></div>';
      html += '<div class="tip-num"><span>추가 한도 남은 금액</span><b>' + won(addRemain) + '</b></div>';
      html += '</div>';
    }
    html += '<p style="font-size:11.5px; color:#8a6a1f">※ 예상 환급 증가분은 지금 입력한 조건(총급여·세율·다른 공제) 기준입니다. 카드 사용액은 12월 31일 결제분까지 올해 공제에 들어갑니다.</p>';
    el.innerHTML = html;
  }

  /* ---------- 체크리스트 ---------- */
  function renderChecklist(c) {
    // 총급여 동기화 + 가족 요약
    var fam = $('#c-family-summary');
    if (fam) {
      var parts = ['본인 1'];
      if (state.spouse) parts.push('배우자 ' + state.spouse);
      if (state.kids9) parts.push('9세 이상 자녀 ' + state.kids9);
      if (state.kids8) parts.push('8세 이하 자녀 ' + state.kids8);
      if (state.others) parts.push('부모님·기타 ' + state.others);
      var total = 1 + state.spouse + state.kids9 + state.kids8 + state.others;
      fam.innerHTML = '기본공제 대상 <b>' + total + '명</b> (' + parts.join(' · ') + ') · 1명당 150만 원 = <b>' + won(total * BASIC_PER) + '</b>';
    }

    var cur = c;
    var base = calc(effectiveNoItems());
    var totalDelta = 0;
    if (cur && base) totalDelta = Math.max(0, base.determinedTotal - cur.determinedTotal);

    $('#c-total').textContent = (totalDelta > 0 ? '+' : '') + won(totalDelta);
    $('#c-total-word').textContent = totalDelta > 0 ? toKoreanAmount(totalDelta) : '0원';
    $('#ks-total').textContent = (totalDelta > 0 ? '+' : '') + won(totalDelta);

    var activeCount = ITEM_KEYS.filter(function (k) { return active[k]; }).length;
    var desc;
    if (!cur) desc = '총급여를 먼저 넣어 주시기 바랍니다. 총급여를 넣으면 체크한 공제의 추가 환급액을 계산해 드립니다.';
    else if (activeCount === 0) desc = '아직 체크한 공제가 없습니다. 하나씩 체크해 보시기 바랍니다.';
    else desc = activeCount + '개 항목을 체크했습니다. 1분 계산기의 기본 입력(총급여·가족·카드·병원비) 위에 더한 금액입니다.';
    $('#c-total-desc').textContent = desc;

    ITEM_KEYS.forEach(function (item) {
      var badge = document.querySelector('[data-add="' + item + '"]');
      if (!badge) return;
      var delta = 0;
      if (cur && active[item]) {
        var e2 = zeroItem(JSON.parse(JSON.stringify(effective())), item);
        var c2 = calc(e2);
        if (c2) delta = Math.max(0, c2.determinedTotal - cur.determinedTotal);
      }
      badge.textContent = delta > 0 ? '+' + won(delta) : '+0원';
      badge.classList.toggle('is-on', delta > 0);
    });
  }

  /* ---------------- 메인 렌더 ---------------- */
  function render() {
    syncInputs();
    var c = calc(effective());
    renderCardBox(c);
    renderResult(c);
    renderChecklist(c);
  }

  /* ---------------- 이벤트 ---------------- */
  function setTab(mode) {
    var quick = mode !== 'check';
    var tq = $('#tab-quick'), tc = $('#tab-check');
    var pq = $('#panel-quick'), pc = $('#panel-check');
    tq.setAttribute('aria-selected', quick ? 'true' : 'false');
    tc.setAttribute('aria-selected', quick ? 'false' : 'true');
    tq.tabIndex = quick ? 0 : -1;
    tc.tabIndex = quick ? -1 : 0;
    pq.hidden = !quick;
    pc.hidden = quick;
  }

  function scrollToEl(el) {
    if (!el) return;
    try { el.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
    catch (e) { el.scrollIntoView(); }
  }

  function copyResult() {
    var c = calc(effective());
    if (!c) { toast('총급여를 먼저 넣어 주시기 바랍니다'); return; }
    var lines = [];
    lines.push('🧾 진짜 연말정산 환급 계산기 (2026년 귀속 · 참고용 모의 계산)');
    lines.push('총급여: ' + won(c.gross));
    lines.push((c.diff >= 0 ? '예상 환급액: ' : '예상 추가 납부액: ') + won(Math.abs(c.diff)));
    lines.push('  (' + toKoreanAmount(Math.abs(c.diff)) + ')');
    lines.push('기납부세액: ' + won(c.withheldTotal) + (c.withheldEst ? ' (간이세액표 추정)' : ' (직접 입력)'));
    lines.push('결정세액: ' + won(c.determinedTotal) + ' (소득세 ' + won(c.determined) + ' + 지방소득세 ' + won(c.determined * 0.1) + ')');
    lines.push('카드 소득공제: ' + won(c.card.deduction));
    lines.push('연금계좌 세액공제: ' + won(c.pensionCreditAmt) + ' · 월세: ' + won(c.rentCreditAmt) + ' · 의료비: ' + won(c.med.credit));
    lines.push('※ 실제 금액은 홈택스 연말정산 간소화 자료와 회사 제출 서류 기준으로 확정됩니다.');
    var text = lines.join('\n');
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); toast('결과를 복사했습니다'); } catch (e) { toast('복사에 실패했습니다'); }
      document.body.removeChild(ta);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { toast('결과를 복사했습니다'); }, fallback);
    } else fallback();
  }

  function resetAll() {
    Object.keys(state).forEach(function (k) {
      if (typeof state[k] === 'boolean') state[k] = false;
      else if (typeof state[k] === 'number') state[k] = 0;
    });
    state.withheldMode = 'auto';
    ITEM_KEYS.forEach(function (k) { active[k] = false; });
    render();
    toast('입력값을 비웠습니다');
  }

  function bindEvents() {
    // 탭
    $('#tab-quick').addEventListener('click', function () { setTab('quick'); });
    $('#tab-check').addEventListener('click', function () { setTab('check'); });
    $$('.mode-tab').forEach(function (t) {
      t.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
          e.preventDefault();
          var toCheck = t.id === 'tab-quick';
          setTab(toCheck ? 'check' : 'quick');
          (toCheck ? $('#tab-check') : $('#tab-quick')).focus();
        }
      });
    });

    // 총급여 칩
    $$('[data-gross]').forEach(function (chip) {
      chip.addEventListener('click', function () {
        var v = Number(chip.getAttribute('data-gross'));
        state.gross = (state.gross === v) ? 0 : v;
        render();
      });
    });

    // 가족 스테퍼 (모드 1)
    $$('#family-steppers .step-btn').forEach(function (btn) {
      if (btn.hasAttribute('data-cstep-key')) return;
      btn.addEventListener('click', function () {
        var k = btn.getAttribute('data-step-key');
        var d = Number(btn.getAttribute('data-step-dir'));
        var max = k === 'spouse' ? 1 : 10;
        var next = clamp(state[k] + d, 0, max);
        if (next === state[k]) return;
        state[k] = next;
        render();
      });
    });
    // 체크리스트 스테퍼
    $$('[data-cstep-key]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var k = btn.getAttribute('data-cstep-key');
        var d = Number(btn.getAttribute('data-cstep-dir'));
        var next = clamp(state[k] + d, 0, 10);
        if (next === state[k]) return;
        state[k] = next;
        if (next > 0) active.family = true;
        render();
      });
    });

    // 기납부세액 모드
    $$('[data-withheld-mode]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.withheldMode = btn.getAttribute('data-withheld-mode');
        render();
        if (state.withheldMode === 'manual') { var w = $('#q-withheld'); if (w) w.focus(); }
      });
    });

    // 체크박스 (체크리스트 12종)
    $$('[data-chk]').forEach(function (cb) {
      cb.addEventListener('change', function () {
        var item = cb.getAttribute('data-chk');
        if (cb.checked) {
          active[item] = true;
        } else {
          active[item] = false;
          (ITEM_FIELDS[item] || []).forEach(function (k) {
            state[k] = (typeof state[k] === 'boolean') ? false : 0;
          });
          toast('‘' + ITEM_LABEL[item] + '’ 항목을 껐습니다');
        }
        render();
      });
    });

    // 의료비 700만 한도 체크
    var mc = $('#q-medical-cap');
    if (mc) mc.addEventListener('change', function () { state.medicalCap = mc.checked; render(); });
    // 결혼·한부모 체크
    var mr = $('#c-married');
    if (mr) mr.addEventListener('change', function () { state.married = mr.checked; render(); });
    var ss = $('#c-single');
    if (ss) ss.addEventListener('change', function () {
      state.singleParent = ss.checked;
      if (ss.checked) active.family = true;
      render();
    });
    // 출산 라디오
    $$('input[name="c-birth"]').forEach(function (r) {
      r.addEventListener('change', function () {
        if (r.checked) { state.birth = Number(r.value); active.events = true; render(); }
      });
    });

    // 결과 보기 버튼들
    $('#q-go-result').addEventListener('click', function () { scrollToEl($('#res-card')); });
    function goResult() { setTab('quick'); scrollToEl($('#res-card')); }
    $('#c-go-result').addEventListener('click', goResult);
    $('#ks-go-result').addEventListener('click', goResult);
    $('#c-edit-family').addEventListener('click', function () { setTab('quick'); scrollToEl($('#family-steppers')); });

    $('#btn-copy').addEventListener('click', copyResult);
    $('#btn-reset').addEventListener('click', resetAll);

    // 해시로 체크리스트 바로 열기
    if (location.hash === '#check' || location.hash === '#checklist') setTab('check');
    if (location.hash === '#result') scrollToEl($('#res-card'));
  }

  /* ---------------- 시작 ---------------- */
  function init() {
    bindInputs();
    bindEvents();
    ensureActiveFromState();
    render();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
