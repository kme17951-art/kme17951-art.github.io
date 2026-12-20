/* ==========================================================================
   2027 연봉 실수령액·프리랜서 3.3%·부가세 계산기 — 번제로 (번거로움 ZERO)
   2026~2027년 4대보험 요율 · 근로소득 간이세액표 · 100% 브라우저 로컬 계산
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
  function minusWon(n) {
    n = Math.round(Number(n) || 0);
    return (Math.abs(n) === 0 ? '' : '−') + won(n);
  }
  function parseNum(v) { return Number(String(v == null ? '' : v).replace(/[^\d]/g, '')) || 0; }
  function clamp(n, lo, hi) { n = Number(n) || 0; return Math.max(lo, Math.min(hi, n)); }
  function floor10(n) { return Math.floor((Number(n) || 0) / 10 + 1e-7) * 10; }
  function fmtPct(ratio) { return (ratio * 100).toFixed(2).replace(/(\.\d)0$/, '$1') + '%'; }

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

  function copyText(text, okMsg) {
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
      toast(ok ? (okMsg || '복사했습니다!') : '복사가 안 됐습니다. 길게 눌러 복사하시기 바랍니다.');
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { toast(okMsg || '복사했습니다!'); }, fallback);
    } else fallback();
  }

  /* ---------------- 요율·기준 ---------------- */
  var RATES = {
    2026: { year: 2026, nps: 0.0475, health: 0.03595, ltcOfHealth: 0.1314, employ: 0.009 },
    2027: { year: 2027, nps: 0.0500, health: 0.03595, ltcOfHealth: 0.1390, employ: 0.009 }
  };
  var EMPLOY_2027_PROPOSED = 0.010;   // 2027년 고용보험 실업급여 근로자 몫 인상안 (입법예고, 2026.12.18 공포 전)
  var NPS_MIN = 410000;               // 기준소득월액 하한 (2026.7~2027.6)
  var NPS_MAX = 6590000;              // 기준소득월액 상한 (2026.7~2027.6)
  var MEAL_CAP = 200000;              // 비과세 식대 한도 (월)
  var T10 = [1507400, 1431570, 1200840, 1170840, 1140840, 1110840, 1080840, 1050840, 1020840, 990840, 960840];

  /* 간이세액표 (2026. 2. 27. 개정 별표 2) — 2027년 1월 기준 변경 공표 없음 */
  var tableRows = null;
  function getRows() {
    if (tableRows) return tableRows;
    var raw = window.SALARY_TAX_WITHHOLDING_2026;
    if (!raw || !raw.ROWS) { tableRows = []; return tableRows; }
    tableRows = raw.ROWS.split(';').map(function (part) {
      var seg = part.split(':');
      return {
        start: Number(seg[0]) * 1000,
        vals: seg[1].split(',').map(function (x) { return parseInt(x, 36) * raw.UNIT; })
      };
    });
    return tableRows;
  }
  function tableTax(taxableMonthly, family) {
    var rows = getRows();
    if (!rows.length || taxableMonthly < rows[0].start) return 0;
    var lo = 0, hi = rows.length - 1, idx = 0;
    while (lo <= hi) {
      var mid = (lo + hi) >> 1;
      if (rows[mid].start <= taxableMonthly) { idx = mid; lo = mid + 1; } else hi = mid - 1;
    }
    return rows[idx].vals[clamp(family, 1, 11) - 1] || 0;
  }
  function childSubMonthly(children) {
    var n = clamp(children, 0, 10);
    if (n === 1) return 20830;
    if (n === 2) return 45830;
    if (n >= 3) return 45830 + (n - 2) * 33330;
    return 0;
  }
  function monthlyIncomeTax(taxableMonthly, family, children) {
    var out = { base: 0, child: 0, tax: 0, high: false };
    if (taxableMonthly < 1000000) return out;   // 간이세액표 1,000천원 미만 = 0원
    var fam = clamp(family, 1, 11);
    if (taxableMonthly < 10000000) {
      out.base = tableTax(taxableMonthly, fam);
    } else {
      out.high = true;
      var w = taxableMonthly, t = T10[fam - 1], add;
      if (w <= 14000000) add = 25000 + (w - 10000000) * 0.98 * 0.35;
      else if (w <= 28000000) add = 1397000 + (w - 14000000) * 0.98 * 0.38;
      else if (w <= 30000000) add = 6610600 + (w - 28000000) * 0.98 * 0.40;
      else if (w <= 45000000) add = 7394600 + (w - 30000000) * 0.40;
      else if (w <= 87000000) add = 13394600 + (w - 45000000) * 0.42;
      else add = 31034600 + (w - 87000000) * 0.45;
      out.base = floor10(t + add);
    }
    out.child = childSubMonthly(children);
    out.tax = Math.max(0, out.base - out.child);
    return out;
  }

  /* ---------------- 급여 실수령액 계산 ---------------- */
  function calcSalary(year, s) {
    var monthlyGross = s.inmode === 'annual'
      ? Math.round(s.amount / 12 / 10) * 10
      : Math.round(s.amount);
    var nonTaxable = Math.min(s.meal, MEAL_CAP, monthlyGross);
    var mealExcess = Math.max(0, s.meal - MEAL_CAP);
    var taxable = Math.max(0, monthlyGross - nonTaxable);
    var R = RATES[year];
    var employProposed = !!(s.employProposed && year === 2027);
    var employRate = employProposed ? EMPLOY_2027_PROPOSED : R.employ;
    var res = {
      year: year, monthlyGross: monthlyGross, nonTaxable: nonTaxable, mealExcess: mealExcess, taxable: taxable,
      npsBase: 0, nps: 0, health: 0, ltc: 0, employ: 0, employRate: employRate, employProposed: employProposed,
      taxBase: 0, child: 0, tax: 0, local: 0,
      totalDed: 0, net: 0, netYear: 0, netClamped: false, rawNet: 0, highTax: false, npsCapped: 'none', R: R
    };
    if (taxable <= 0) { res.net = monthlyGross; res.netYear = monthlyGross * 12; return res; }

    res.npsBase = clamp(taxable, NPS_MIN, NPS_MAX);
    res.npsCapped = taxable > NPS_MAX ? 'max' : (taxable < NPS_MIN ? 'min' : 'none');
    res.nps = floor10(res.npsBase * R.nps);
    res.health = floor10(taxable * R.health);
    res.ltc = floor10(res.health * R.ltcOfHealth);
    res.employ = floor10(taxable * employRate);

    var ti = monthlyIncomeTax(taxable, s.family, s.children);
    res.taxBase = ti.base; res.child = ti.child; res.tax = ti.tax; res.highTax = ti.high;
    res.local = floor10(res.tax * 0.10);

    res.totalDed = res.nps + res.health + res.ltc + res.employ + res.tax + res.local;
    var rawNet = monthlyGross - res.totalDed;
    res.netClamped = rawNet < 0;
    res.rawNet = rawNet;
    res.net = Math.max(0, rawNet);   // 초저임금에서 4대보험 하한 때문에 음수로 나오지 않게 0원 하한
    res.netYear = res.net * 12;
    return res;
  }

  /* ---------------- 프리랜서 3.3% ---------------- */
  function calcFreeToNet(gross) {
    var incomeTax = floor10(gross * 0.03);
    var localTax = floor10(incomeTax * 0.10);
    var withheld = incomeTax + localTax;
    return { gross: gross, incomeTax: incomeTax, localTax: localTax, withheld: withheld, net: gross - withheld };
  }
  function calcFreeToGross(target) {
    if (!(target > 0)) return { target: 0, gross: 0, incomeTax: 0, localTax: 0, withheld: 0, net: 0 };
    /* 10원 미만(1원, 330원 같은 소액)은 세금을 떼도 10원 미만 절사로 0원이므로 입력값 그대로 청구 */
    if (target < 10) {
      var r0 = calcFreeToNet(target);
      r0.target = target;
      return r0;
    }
    var g = Math.floor(target / 0.967 / 10) * 10;
    if (g < 10) g = 10;
    var r = calcFreeToNet(g);
    var guard = 0;
    while (r.net < target && guard < 50) { g += 10; r = calcFreeToNet(g); guard++; }
    r.target = target;
    return r;
  }

  /* ---------------- 부가세 10% ---------------- */
  function calcVat(mode, amount) {
    var supply, vat, total;
    if (mode === 'incl') {
      total = amount;
      vat = Math.round(amount / 11);
      supply = total - vat;
    } else {
      supply = amount;
      vat = Math.round(amount * 0.1);
      total = supply + vat;
    }
    return { supply: supply, vat: vat, total: total };
  }
  function calcSimpleVat(sales, ratePct, buy) {
    var baseTax = Math.floor(sales * (ratePct / 100) * 0.10);
    var credit = floor10(buy * 0.005);
    var exempt = sales > 0 && sales < 48000000;
    var over = sales >= 104000000;
    var payable = exempt ? 0 : Math.max(0, baseTax - credit);
    return { baseTax: baseTax, credit: credit, payable: payable, exempt: exempt, over: over };
  }

  /* ---------------- 상태 ---------------- */
  var state = {
    tab: 'salary',
    salary: { year: 2027, inmode: 'annual', amount: 50000000, meal: 200000, family: 1, children: 0, employProposed: false },
    free: { dir: 'toNet', amount: 3000000 },
    vat: { mode: 'excl', amount: 3000000, biz: '15', sales: 60000000, buy: 0 }
  };

  /* ======================================================================
     탭 전환
     ====================================================================== */
  var tabBtns = $$('.mode-tab');
  var panels = { salary: $('#panel-salary'), free: $('#panel-free'), vat: $('#panel-vat') };
  function selectTab(name, focus) {
    if (!panels[name]) name = 'salary';
    state.tab = name;
    tabBtns.forEach(function (b) {
      var on = b.getAttribute('data-tab') === name;
      b.setAttribute('aria-selected', on ? 'true' : 'false');
      b.setAttribute('tabindex', on ? '0' : '-1');
      if (on && focus) b.focus();
    });
    Object.keys(panels).forEach(function (k) { panels[k].hidden = (k !== name); });
  }
  tabBtns.forEach(function (b, i) {
    b.addEventListener('click', function () { selectTab(b.getAttribute('data-tab')); });
    b.addEventListener('keydown', function (e) {
      var dir = e.key === 'ArrowRight' ? 1 : (e.key === 'ArrowLeft' ? -1 : 0);
      if (!dir) return;
      e.preventDefault();
      selectTab(tabBtns[(i + dir + tabBtns.length) % tabBtns.length].getAttribute('data-tab'), true);
    });
  });

  /* ======================================================================
     탭 1 — 연봉·월급 실수령액
     ====================================================================== */
  var elAmount = $('#s-amount'), elMeal = $('#s-meal'), elEmployChk = $('#chk-employ-proposed');

  function syncAmountMode() {
    var annual = state.salary.inmode === 'annual';
    $('#s-amount-label').innerHTML = annual
      ? '연봉 (세전) <span>1년 동안 받는 계약 연봉 · 12개월로 나눠 월급을 계산합니다</span>'
      : '월급 (세전) <span>한 달 동안 받는 계약 급여 · ×12개월로 연봉을 계산합니다</span>';
    $('#s-inmode-note').textContent = annual
      ? '연봉을 넣으면 12로 나눠 월급여로 계산합니다. 상여금·성과급이 따로 있으면 빼고 입력하시는 편이 더 정확합니다.'
      : '월급을 넣으면 ×12개월로 연봉을 환산합니다. 상여금·성과급이 따로 있으면 빼고 입력하시는 편이 더 정확합니다.';
    $$('.inmode-btn').forEach(function (b) {
      b.setAttribute('aria-pressed', b.getAttribute('data-inmode') === state.salary.inmode ? 'true' : 'false');
    });
    $$('.chip[data-amt-annual]').forEach(function (c) {
      c.textContent = annual
        ? c.getAttribute('data-gc-title').replace('연봉 ', '')
        : fmt(Math.round(Number(c.getAttribute('data-amt-monthly')) / 10000) / 100) + '만';
    });
  }

  function renderSalary() {
    var s = state.salary;
    elAmount.value = s.amount ? fmt(s.amount) : '';
    elMeal.value = s.meal ? fmt(s.meal) : '0';
    $('#s-amount-kr').textContent = '한글 금액: ' + toKoreanAmount(s.amount);
    $('#s-meal-kr').textContent = '한글 금액: ' + toKoreanAmount(s.meal);
    $('#v-family').textContent = String(s.family);
    $('#v-children').textContent = String(s.children);
    $$('.year-btn').forEach(function (b) {
      b.setAttribute('aria-pressed', b.getAttribute('data-year') === String(s.year) ? 'true' : 'false');
    });
    if (elEmployChk) {
      elEmployChk.checked = !!s.employProposed;
      var empLabel = elEmployChk.closest ? elEmployChk.closest('.emp-toggle') : null;
      if (empLabel) empLabel.classList.toggle('is-on', !!s.employProposed);
    }
    $$('.step-btn[data-step="family"]').forEach(function (b) {
      var dir = Number(b.getAttribute('data-dir'));
      b.disabled = (dir < 0 && s.family <= 1) || (dir > 0 && s.family >= 11);
    });
    $$('.step-btn[data-step="children"]').forEach(function (b) {
      var dir = Number(b.getAttribute('data-dir'));
      b.disabled = (dir < 0 && s.children <= 0) || (dir > 0 && s.children >= 10);
    });

    var body = $('#s-res-body'), empty = $('#s-res-empty');
    if (s.amount <= 0) { body.hidden = true; empty.hidden = false; return; }
    body.hidden = false; empty.hidden = true;

    var r = calcSalary(s.year, s);
    var r26 = calcSalary(2026, s), r27 = calcSalary(2027, s);
    var diff = r27.net - r26.net;
    var R = r.R;

    $('#s-badge').textContent = s.year + '년 · 월 실수령액';
    $('#s-payday').textContent = '세전 월급여 ' + won(r.monthlyGross) + ' 기준';
    $('#s-net').innerHTML = fmt(r.net) + '<small>원</small>';
    $('#s-net-word').textContent = toKoreanAmount(r.net);

    var insSum = r.nps + r.health + r.ltc + r.employ;
    var taxSum = r.tax + r.local;
    $('#s-oneline').innerHTML = '세전 월 ' + won(r.monthlyGross) + '에서 4대보험 <b>' + won(insSum) + '</b>, 소득세·지방소득세 <b>' + won(taxSum) + '</b>를 빼면 통장에 <b>' + won(r.net) + '</b>이 들어옵니다.';
    var clampNote = $('#s-clamp-note');
    if (clampNote) {
      if (r.netClamped) {
        clampNote.hidden = false;
        clampNote.innerHTML = '⚠️ 세전 월급여 ' + won(r.monthlyGross) + '이 4대보험 하한(국민연금 기준소득월액 하한 41만 원 등) 때문에 생기는 공제액 <b>' + won(r.totalDed) + '</b>보다 적습니다. 이 경우 월 실수령액은 <b>0원</b>으로 처리했으며, 실제 급여명세서에서는 회사·공단 기준에 따라 달라질 수 있습니다.';
      } else {
        clampNote.hidden = true;
        clampNote.innerHTML = '';
      }
    }

    $('#s-net-year').textContent = won(r.netYear);
    $('#s-ded-total').textContent = won(r.totalDed);
    var diffEl = $('#s-diff');
    if (diff === 0) diffEl.textContent = '0원 (동일)';
    else diffEl.textContent = (diff > 0 ? '+' : '−') + won(Math.abs(diff));

    /* 공제 내역 */
    $('#bd-gross').textContent = won(r.monthlyGross);
    var mealRow = $('#bd-meal-row');
    if (r.nonTaxable > 0) {
      mealRow.hidden = false;
      $('#bd-meal').textContent = minusWon(r.nonTaxable);
      $('#bd-meal-note').textContent = r.mealExcess > 0
        ? '비과세 한도 20만 원 초과분 ' + won(r.mealExcess) + '은 과세에 포함됩니다'
        : '월 20만 원까지 비과세 (세금·4대보험 제외)';
    } else { mealRow.hidden = true; }
    $('#bd-taxable').textContent = won(r.taxable);
    $('#bd-taxable-note').textContent = r.nonTaxable > 0 ? '세전 월급여 − 비과세 식대 · 4대보험·소득세 기준' : '4대보험·소득세를 매기는 기준 금액';

    $('#bd-nps').textContent = minusWon(r.nps);
    $('#bd-nps-note').textContent = '기준소득월액 ' + won(r.npsBase) + ' × ' + fmtPct(R.nps)
      + (r.npsCapped === 'max' ? ' (상한 659만 원 적용)' : (r.npsCapped === 'min' ? ' (하한 41만 원 적용)' : ''));
    $('#bd-health').textContent = minusWon(r.health);
    $('#bd-health-note').textContent = '과세 월급여 × 3.595% (총 7.19%의 절반)';
    $('#bd-ltc').textContent = minusWon(r.ltc);
    $('#bd-ltc-note').textContent = '건강보험료 × ' + fmtPct(R.ltcOfHealth)
      + (s.year === 2027 ? ' (2026년 13.14%)' : ' (2026년 기준)');
    $('#bd-employ').textContent = minusWon(r.employ);
    $('#bd-employ-note').textContent = r.employProposed
      ? '과세 월급여 × 1.0% (2027년 인상안 적용)'
      : (s.employProposed && s.year === 2026
        ? '과세 월급여 × 0.9% (2026년 현행 · 인상안은 2027년에 적용)'
        : '과세 월급여 × 0.9% (실업급여 1.8%의 절반)');
    $('#bd-tax').textContent = minusWon(r.tax);
    $('#bd-tax-note').textContent = '근로소득 간이세액표 · 공제대상가족 ' + s.family + '명'
      + (s.children > 0 ? ' · 8~20세 자녀 ' + s.children + '명 차감 −' + won(r.child) : '')
      + (r.highTax ? ' · 월 1,000만 원 초과 계산식' : '');
    $('#bd-local').textContent = minusWon(r.local);
    $('#bd-local-note').textContent = '소득세 × 10%' + (r.tax === 0 ? ' (소득세 0원)' : '');
    $('#bd-total').textContent = minusWon(r.totalDed);
    $('#bd-net').textContent = won(r.net);

    /* 2026 vs 2027 비교 */
    $('#cmp-2026').textContent = won(r26.net);
    $('#cmp-2027').textContent = won(r27.net);
    $('#cmp-cell-2026').classList.toggle('is-on', s.year === 2026);
    $('#cmp-cell-2027').classList.toggle('is-on', s.year === 2027);
    var cd = $('#cmp-diff');
    if (diff === 0) {
      cd.innerHTML = '2026년과 2027년 월 실수령액이 <b>같습니다</b>.';
    } else if (diff < 0) {
      cd.innerHTML = '2027년에는 같은 급여로 2026년보다 월 <span class="is-down">' + won(-diff) + '</span> 덜 받습니다 (연 ' + won(-diff * 12) + ').';
    } else {
      cd.innerHTML = '2027년에는 같은 급여로 2026년보다 월 <span class="is-up">' + won(diff) + '</span> 더 받습니다 (연 ' + won(diff * 12) + ').';
    }
    var extraEmploy = floor10(r27.taxable * EMPLOY_2027_PROPOSED) - r27.employ;
    if (s.employProposed) {
      $('#cmp-emp-note').innerHTML = '고용보험 <b>1.0% 인상안</b>을 2027년에 적용해 계산했습니다(2026년은 현행 0.9%). 2027년 차이는 <b>국민연금 4.75% → 5.0%</b>, <b>장기요양 13.14% → 13.9%</b>, <b>고용보험 0.9% → 1.0%</b>에서 나옵니다(건강보험 7.19% 동결).';
    } else {
      $('#cmp-emp-note').innerHTML = '2027년 차이는 <b>국민연금 4.75% → 5.0%</b>, <b>장기요양 13.14% → 13.9%</b>에서 나옵니다(건강보험 7.19% 동결). '
        + '고용보험은 현행 0.9% 기준이고, 1.0% 인상안(입법예고)이 확정되면 2027년엔 월 <b>' + won(Math.max(0, extraEmploy)) + '</b>이 더 빠집니다. 위의 <b>고용보험 1.0% 적용(인상안)</b>을 체크하면 바로 반영됩니다.';
    }
  }

  /* 입력 이벤트 */
  elAmount.addEventListener('input', function () {
    var n = Math.min(parseNum(elAmount.value), 999999999999);
    state.salary.amount = n;
    elAmount.value = n ? fmt(n) : '';
    renderSalary();
  });
  elMeal.addEventListener('input', function () {
    var n = Math.min(parseNum(elMeal.value), 999999999);
    state.salary.meal = n;
    elMeal.value = n ? fmt(n) : '0';
    renderSalary();
  });
  $$('.year-btn').forEach(function (b) {
    b.addEventListener('click', function () {
      state.salary.year = Number(b.getAttribute('data-year'));
      renderSalary();
    });
  });
  if (elEmployChk) {
    elEmployChk.addEventListener('change', function () {
      state.salary.employProposed = elEmployChk.checked;
      renderSalary();
    });
  }
  $$('.inmode-btn').forEach(function (b) {
    b.addEventListener('click', function () {
      var next = b.getAttribute('data-inmode');
      if (next === state.salary.inmode) return;
      var a = state.salary.amount;
      if (next === 'monthly') state.salary.amount = a ? Math.round(a / 12 / 10) * 10 : 0;
      else state.salary.amount = a ? Math.round(a * 12 / 10000) * 10000 : 0;
      state.salary.inmode = next;
      syncAmountMode();
      renderSalary();
    });
  });
  $$('.chip[data-amt-annual]').forEach(function (c) {
    c.addEventListener('click', function () {
      state.salary.amount = Number(c.getAttribute(state.salary.inmode === 'annual' ? 'data-amt-annual' : 'data-amt-monthly'));
      renderSalary();
    });
  });
  $$('.chip[data-meal]').forEach(function (c) {
    c.addEventListener('click', function () {
      state.salary.meal = Number(c.getAttribute('data-meal'));
      renderSalary();
    });
  });
  $$('.step-btn[data-step="family"]').forEach(function (b) {
    b.addEventListener('click', function () {
      var dir = Number(b.getAttribute('data-dir'));
      state.salary.family = clamp(state.salary.family + dir, 1, 11);
      renderSalary();
    });
  });
  $$('.step-btn[data-step="children"]').forEach(function (b) {
    b.addEventListener('click', function () {
      var dir = Number(b.getAttribute('data-dir'));
      state.salary.children = clamp(state.salary.children + dir, 0, 10);
      if (state.salary.children > state.salary.family) state.salary.family = Math.min(11, state.salary.children + 1);
      renderSalary();
    });
  });
  $('#s-copy').addEventListener('click', function () {
    if (!state.salary.amount) { toast('금액을 먼저 넣어 주시기 바랍니다.'); return; }
    var s = state.salary, r = calcSalary(s.year, s), r26 = calcSalary(2026, s), r27 = calcSalary(2027, s);
    var lines = [
      '[' + s.year + '년 월 실수령액 · 번제로]',
      '세전 월급여: ' + won(r.monthlyGross) + (s.inmode === 'annual' ? ' (연봉 ' + won(s.amount) + ' ÷ 12)' : ''),
      '비과세 식대: ' + won(r.nonTaxable),
      '과세 월급여: ' + won(r.taxable),
      '국민연금: ' + won(r.nps) + ' (' + fmtPct(r.R.nps) + ')',
      '건강보험: ' + won(r.health) + ' (3.595%)',
      '장기요양보험: ' + won(r.ltc) + ' (건강보험료의 ' + fmtPct(r.R.ltcOfHealth) + ')',
      '고용보험: ' + won(r.employ) + ' (' + (r.employProposed ? '1.0% 인상안 적용' : '0.9%') + ')',
      '소득세: ' + won(r.tax) + ' (간이세액표 · 공제대상가족 ' + s.family + '명)',
      '지방소득세: ' + won(r.local) + ' (소득세의 10%)',
      '공제 합계: ' + won(r.totalDed),
      '→ 월 실수령액: ' + won(r.net) + ' (' + toKoreanAmount(r.net) + ')',
      '→ 연 실수령액: ' + won(r.netYear),
      '2026년 대비: ' + (r27.net - r26.net === 0 ? '0원' : (r27.net - r26.net > 0 ? '+' : '-') + won(Math.abs(r27.net - r26.net)))
    ];
    copyText(lines.join('\n'), '실수령액 결과를 복사했습니다!');
  });
  $('#s-reset').addEventListener('click', function () {
    state.salary.amount = 0; state.salary.meal = 200000; state.salary.family = 1; state.salary.children = 0;
    renderSalary();
    elAmount.focus();
  });

  /* ======================================================================
     탭 2 — 프리랜서 3.3%
     ====================================================================== */
  var elFree = $('#f-amount');
  function syncFreeDir() {
    var toNet = state.free.dir === 'toNet';
    $('#f-label').innerHTML = toNet
      ? '계약금액 (세전) <span>용역 계약서에 적힌 돈 · 3.3%를 떼기 전 금액</span>'
      : '받고 싶은 실수령액 <span>통장에 딱 들어와야 하는 금액 · 여기서 세전 청구금액을 거꾸로 계산합니다</span>';
    $$('.dir-btn').forEach(function (b) {
      b.setAttribute('aria-pressed', b.getAttribute('data-dir') === state.free.dir ? 'true' : 'false');
    });
    $('#f-out-tonet').hidden = !toNet;
    $('#f-out-togross').hidden = toNet;
  }
  function renderFree() {
    var f = state.free;
    elFree.value = f.amount ? fmt(f.amount) : '';
    $('#f-amount-kr').textContent = '한글 금액: ' + toKoreanAmount(f.amount);
    syncFreeDir();
    if (f.dir === 'toNet') {
      var r = calcFreeToNet(f.amount);
      $('#f-tonet-base').textContent = '세전 ' + won(r.gross) + ' 기준';
      $('#f-net').innerHTML = fmt(r.net) + '<small>원</small>';
      $('#f-net-word').textContent = toKoreanAmount(r.net);
      $('#f-tonet-oneline').innerHTML = '계약금액 <b>' + won(r.gross) + '</b>에서 소득세 3% <b>' + won(r.incomeTax) + '</b>, 지방소득세 0.3% <b>' + won(r.localTax) + '</b>를 떼고 <b>' + won(r.net) + '</b>이 들어옵니다.';
      $('#f-gross').textContent = won(r.gross);
      $('#f-tax').textContent = minusWon(r.incomeTax);
      $('#f-local').textContent = minusWon(r.localTax);
      $('#f-withheld').textContent = minusWon(r.withheld);
      $('#f-tonet-final').textContent = won(r.net);
    } else {
      var g = calcFreeToGross(f.amount);
      $('#f-togross-base').textContent = '실수령 ' + won(f.amount) + ' 기준';
      $('#f-gross2').innerHTML = fmt(g.gross) + '<small>원</small>';
      $('#f-gross2-word').textContent = toKoreanAmount(g.gross);
      $('#f-togross-oneline').innerHTML = '통장에 <b>' + won(f.amount) + '</b>을 받으려면 <b>' + won(g.gross) + '</b>을 청구하시기 바랍니다. 소득세·지방소득세 <b>' + won(g.withheld) + '</b>이 빠지고 <b>' + won(g.net) + '</b>이 들어옵니다.';
      $('#f-target').textContent = won(f.amount);
      $('#f-tax2').textContent = minusWon(g.incomeTax);
      $('#f-local2').textContent = minusWon(g.localTax);
      $('#f-withheld2').textContent = minusWon(g.withheld);
      $('#f-net2').textContent = won(g.net);
    }
  }
  elFree.addEventListener('input', function () {
    var n = Math.min(parseNum(elFree.value), 999999999999);
    state.free.amount = n;
    elFree.value = n ? fmt(n) : '';
    renderFree();
  });
  $$('.dir-btn').forEach(function (b) {
    b.addEventListener('click', function () {
      state.free.dir = b.getAttribute('data-dir');
      renderFree();
    });
  });
  $$('.chip[data-famt]').forEach(function (c) {
    c.addEventListener('click', function () {
      state.free.amount = Number(c.getAttribute('data-famt'));
      renderFree();
    });
  });
  $('#f-copy').addEventListener('click', function () {
    var f = state.free;
    if (!f.amount) { toast('금액을 먼저 넣어 주시기 바랍니다.'); return; }
    var lines;
    if (f.dir === 'toNet') {
      var r = calcFreeToNet(f.amount);
      lines = [
        '[프리랜서 3.3% · 번제로]',
        '계약금액(세전): ' + won(r.gross),
        '소득세 3%: ' + won(r.incomeTax),
        '지방소득세 0.3%: ' + won(r.localTax),
        '원천징수 합계: ' + won(r.withheld),
        '→ 실수령액: ' + won(r.net) + ' (' + toKoreanAmount(r.net) + ')'
      ];
    } else {
      var g = calcFreeToGross(f.amount);
      lines = [
        '[프리랜서 3.3% 역산 · 번제로]',
        '받고 싶은 실수령액: ' + won(f.amount),
        '→ 청구금액(세전): ' + won(g.gross) + ' (' + toKoreanAmount(g.gross) + ')',
        '소득세 3%: ' + won(g.incomeTax),
        '지방소득세 0.3%: ' + won(g.localTax),
        '원천징수 합계: ' + won(g.withheld),
        '실제 입금액: ' + won(g.net)
      ];
    }
    copyText(lines.join('\n'), '3.3% 결과를 복사했습니다!');
  });

  /* ======================================================================
     탭 3 — 부가세 10%
     ====================================================================== */
  var elVat = $('#v-amount');
  function syncVatMode() {
    var incl = state.vat.mode === 'incl';
    $('#v-label').innerHTML = incl
      ? '합계금액 (부가세 포함) <span>부가세가 이미 포함된 금액 · 공급가액과 부가세로 나눕니다</span>'
      : '공급가액 (부가세 별도) <span>부가세를 붙이기 전 본래 가격</span>';
    $$('.vatmode-btn').forEach(function (b) {
      b.setAttribute('aria-pressed', b.getAttribute('data-vatmode') === state.vat.mode ? 'true' : 'false');
    });
  }
  function renderVat() {
    var v = state.vat;
    elVat.value = v.amount ? fmt(v.amount) : '';
    $('#v-amount-kr').textContent = '한글 금액: ' + toKoreanAmount(v.amount);
    syncVatMode();
    var r = calcVat(v.mode, v.amount);
    $('#v-supply').textContent = won(r.supply);
    $('#v-vat').textContent = won(r.vat);
    $('#v-total').textContent = won(r.total);
    $('#v-total-word').textContent = '한글 금액: ' + toKoreanAmount(r.total);
    $('#v-formula').textContent = v.mode === 'incl'
      ? '합계금액 ÷ 11 = 부가세 · 공급가액 = 합계 − 부가세'
      : '공급가액 × 10% = 부가세 · 합계 = 공급가액 + 부가세';
  }
  function renderSimple() {
    var v = state.vat;
    var rate = parseInt(v.biz, 10) || 15;
    var r = calcSimpleVat(v.sales, rate, v.buy);
    $('#v-simple-pay').textContent = won(r.payable);
    $('#v-simple-break').textContent = '공급대가 ' + won(v.sales) + ' × ' + rate + '% × 10% = ' + won(r.baseTax)
      + (r.credit > 0 ? ' − 매입 공제 ' + won(r.credit) : '');
    var note = $('#v-simple-note');
    note.classList.remove('is-warn');
    if (v.sales <= 0) {
      note.textContent = '1년 공급대가(부가세 포함 매출)를 넣으면 간이과세 예상 납부세액을 계산합니다.';
    } else if (r.exempt) {
      note.classList.add('is-warn');
      note.innerHTML = '<b>연 공급대가 4,800만 원 미만 → 납부의무 면제 (납부세액 0원).</b> 다만 확정신고는 다음 해 1월 25일까지 해야 합니다.';
    } else if (r.over) {
      note.classList.add('is-warn');
      note.innerHTML = '<b>연 공급대가 1억 400만 원 이상 → 다음 해 7월 1일부터 일반과세자로 전환됩니다.</b> 일반과세(매출세액 − 매입세액)와 비교해 보시기 바랍니다.';
    } else {
      note.innerHTML = '예상 납부세액은 <b>' + won(r.payable) + '</b>입니다. 세금계산서·카드 매입 공제(0.5%)만 반영했고, 신용카드·현금영수증 발행세액공제(2027년 1%·연 500만 원 한도) 등은 넣지 않았습니다.';
    }
  }
  elVat.addEventListener('input', function () {
    var n = Math.min(parseNum(elVat.value), 999999999999);
    state.vat.amount = n;
    elVat.value = n ? fmt(n) : '';
    renderVat();
  });
  $$('.vatmode-btn').forEach(function (b) {
    b.addEventListener('click', function () {
      state.vat.mode = b.getAttribute('data-vatmode');
      renderVat();
    });
  });
  $$('.chip[data-vamt]').forEach(function (c) {
    c.addEventListener('click', function () {
      state.vat.amount = Number(c.getAttribute('data-vamt'));
      renderVat();
    });
  });
  $('#v-copy').addEventListener('click', function () {
    var v = state.vat, r = calcVat(v.mode, v.amount);
    var text = [
      '[부가세(VAT 10%) · 번제로]',
      '공급가액: ' + won(r.supply),
      '부가세 10%: ' + won(r.vat),
      '합계금액: ' + won(r.total) + ' (' + toKoreanAmount(r.total) + ')'
    ].join('\n');
    copyText(text, '부가세 결과를 복사했습니다!');
  });
  $('#v-simple-biz').addEventListener('change', function () {
    state.vat.biz = this.value;
    renderSimple();
  });
  $('#v-simple-sales').addEventListener('input', function () {
    var n = Math.min(parseNum(this.value), 999999999999);
    state.vat.sales = n;
    this.value = n ? fmt(n) : '';
    renderSimple();
  });
  $('#v-simple-buy').addEventListener('input', function () {
    var n = Math.min(parseNum(this.value), 999999999999);
    state.vat.buy = n;
    this.value = n ? fmt(n) : '0';
    renderSimple();
  });

  /* ---------------- 초기화 ---------------- */
  // 첫 화면: 연봉 5,000만 원 예시로 바로 결과가 보이게
  if (!elAmount.value) elAmount.value = fmt(state.salary.amount);
  $('#v-simple-sales').value = fmt(state.vat.sales);
  $('#v-simple-buy').value = fmt(state.vat.buy);
  syncAmountMode();
  renderSalary();
  renderFree();
  renderVat();
  renderSimple();

  // ?tab=free / ?tab=vat / #free / #vat 바로 열기
  (function () {
    var q = (location.search.match(/[?&]tab=(salary|free|vat)/) || [])[1];
    var h = (location.hash || '').replace('#', '');
    var name = q || (h === 'free' || h === 'vat' || h === 'salary' ? h : '');
    if (name) selectTab(name);
  })();
})();
