/* ==========================================================================
   2027 자동차세 1월 연납 & 유지비 계산기 — 번제로 (번거로움 ZERO)
   지방세법 제127조·제128조·제150조·제151조, 시행령 제122조·제123조·제125조제6항
   100% 브라우저 로컬 계산 (서버 전송 없음)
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
  function parseDec(v) {
    var s = String(v == null ? '' : v).replace(/[^0-9.]/g, '');
    var m = s.match(/^\d*\.?\d*/);
    return m ? (parseFloat(m[0]) || 0) : 0;
  }
  function clamp(n, lo, hi) { n = Number(n) || 0; return Math.max(lo, Math.min(hi, n)); }
  function floor10(n) { return Math.floor((Number(n) || 0) / 10 + 1e-7) * 10; }
  function pctOf(ratio) { return (ratio * 100).toFixed(2).replace(/\.?0+$/, '') + '%'; }
  function pct2(ratio) { return (ratio * 100).toFixed(2) + '%'; }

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

  /* ---------------- 기준·상수 ---------------- */
  var TAX_YEAR = 2027;          // 2027년 자동차세(2027년 1월 연납 대상)
  var DAYS_IN_YEAR = 365;       // 2027년은 평년
  var DEDUCTION_RATE = 0.05;    // 지방세법 시행령 제125조제6항 이자율 연 5%
  var DAYS_JAN = 334;           // 2월 1일 ~ 12월 31일
  var DAYS_MAR = 275;           // 4월 1일 ~ 12월 31일
  var DAYS_SEP = 92;            // 10월 1일 ~ 12월 31일 (제2기분 184일 중)
  var EDU_RATE = 0.30;          // 지방교육세 = 자동차세의 30%
  var EV_TAX = 100000;          // 전기·수소 승용차 연 자동차세 정액

  var FUELS = {
    gasoline: { name: '휘발유', price: 1819, eff: 15, unit: 'km/L', priceUnit: '원/L', effChips: [12, 15, 18, 22], src: '2026.12.18 오피넷 전국 평균' },
    diesel:   { name: '경유',   price: 1811, eff: 18, unit: 'km/L', priceUnit: '원/L', effChips: [14, 18, 22, 26], src: '2026.12.18 오피넷 전국 평균' },
    lpg:      { name: 'LPG',    price: 1178, eff: 11, unit: 'km/L', priceUnit: '원/L', effChips: [9, 11, 14], src: '2026.12.18 오피넷 전국 평균' },
    ev:       { name: '전기',   price: 350,  eff: 6.5, unit: 'km/kWh', priceUnit: '원/kWh', effChips: [5.5, 6.5, 7.5, 8.5], src: '완속 충전 기본값(350원/kWh) — 내 요금으로 바꾸시기 바랍니다' }
  };

  var DEFAULTS = { vtype: 'ice', cc: 1999, regYear: 2022, half: 'h1', month: 1 };
  var state = {
    tab: 'tax',
    vtype: DEFAULTS.vtype,
    cc: DEFAULTS.cc,
    regYear: DEFAULTS.regYear,
    half: DEFAULTS.half,
    month: DEFAULTS.month,
    fuel: 'gasoline',
    km: 1000,
    eff: 15,
    price: 1819,
    ins: 700000,
    maint: 300000,
    taxMode: 'annual'
  };

  /* ---------------- 자동차세 계산 ---------------- */
  function ccRate(cc) {
    if (cc <= 1000) return 80;
    if (cc <= 1600) return 140;
    return 200;
  }
  // 차령 n에 따른 경감률: 3년차 5% → 1년마다 +5%p → 12년차 이상 50%
  function reductionRate(n) {
    if (!n || n < 3) return 0;
    return 0.05 * Math.max(0, Math.min(n, 12) - 2);
  }

  function netAfterDeduction(autoTax, d) {
    var ded = floor10(autoTax * d);
    if (ded > autoTax) ded = autoTax;
    var net = autoTax - ded;
    var edu = floor10(net * EDU_RATE);
    return { ded: ded, net: net, edu: edu, pay: net + edu };
  }

  function calcTax(s) {
    var isEv = s.vtype === 'ev';
    var cc = clamp(Math.round(s.cc), 0, 9999);
    var base, rate = 0, I1, I2, r1 = 0, r2 = 0, n1 = 0, n2 = 0;

    if (isEv) {
      base = EV_TAX;
      I1 = EV_TAX / 2;
      I2 = EV_TAX / 2;
    } else {
      rate = ccRate(cc);
      base = cc * rate;
      n1 = s.half === 'h1' ? (TAX_YEAR - s.regYear + 1) : (TAX_YEAR - s.regYear);
      n2 = s.half === 'h1' ? n1 : n1 + 1;
      r1 = reductionRate(n1);
      r2 = reductionRate(n2);
      I1 = Math.round(base / 2 * (1 - r1));
      I2 = Math.round(base / 2 * (1 - r2));
    }
    var edu1 = floor10(I1 * EDU_RATE);
    var edu2 = floor10(I2 * EDU_RATE);
    var autoAnnual = I1 + I2;
    var eduAnnual = edu1 + edu2;
    var annual = autoAnnual + eduAnnual;

    var d1 = DAYS_JAN / DAYS_IN_YEAR * DEDUCTION_RATE;
    var d3 = DAYS_MAR / DAYS_IN_YEAR * DEDUCTION_RATE;
    var d6 = DEDUCTION_RATE;
    var d9 = DAYS_SEP / 184 * DEDUCTION_RATE;

    var jan = netAfterDeduction(autoAnnual, d1);
    var mar = netAfterDeduction(autoAnnual, d3);
    var jun2 = netAfterDeduction(I2, d6);
    var sep2 = netAfterDeduction(I2, d9);
    var firstHalf = I1 + edu1;

    var months = {
      1: {
        key: 1, name: '1월 연납', period: '1.16(토)~1.31(일) → 2.1(월)까지', short: '1.16~31',
        desc: '연세액 × 334/365 × 5%', pay: jan.pay, dedAuto: jan.ded, eduNet: jan.edu,
        payLabel: '1월 연납 실납부액', payNote: '연세액 − 공제 · 2월 1일부터 12월 31일까지 334일',
        badge: '가장 유리'
      },
      3: {
        key: 3, name: '3월 연납', period: '3.16(화)~3.31(수)', short: '3.16~31',
        desc: '연세액 × 275/365 × 5%', pay: mar.pay, dedAuto: mar.ded, eduNet: mar.edu,
        payLabel: '3월 연납 실납부액', payNote: '연세액 − 공제 · 4월 1일부터 12월 31일까지 275일',
        badge: '2번째로 유리'
      },
      6: {
        key: 6, name: '6월 연납', period: '6.16(수)~6.30(수)', short: '6.16~30',
        desc: '2기분 세액 × 5%', pay: firstHalf + jun2.pay, dedAuto: jun2.ded, eduNet: jun2.edu,
        payLabel: '6월 연납 실납부액', payNote: '1기분 정상 납부 + 2기분 5% 공제 (1기분 포함 금액)',
        badge: '2기분만 선납'
      },
      9: {
        key: 9, name: '9월 연납', period: '9.16(목)~9.30(목)', short: '9.16~30',
        desc: '2기분 × 92/184 × 5%', pay: firstHalf + sep2.pay, dedAuto: sep2.ded, eduNet: sep2.edu,
        payLabel: '9월 연납 실납부액', payNote: '1기분 정상 납부 + 2기분의 10~12월분 공제 (1기분 포함 금액)',
        badge: '2기분 일부'
      }
    };
    [1, 3, 6, 9].forEach(function (k) {
      var m = months[k];
      m.save = annual - m.pay;
      m.rate = annual > 0 ? m.save / annual : 0;
      m.eduSaving = eduAnnual - m.eduNet;
    });

    return {
      isEv: isEv, cc: cc, rate: rate, base: base, n1: n1, n2: n2, r1: r1, r2: r2,
      I1: I1, I2: I2, edu1: edu1, edu2: edu2, autoAnnual: autoAnnual, eduAnnual: eduAnnual,
      annual: annual, firstHalf: firstHalf, months: months,
      lowRule: autoAnnual <= 100000,
      ageFirst: n1, ageSecond: n2, regYear: s.regYear
    };
  }

  /* ---------------- 화면 렌더: 자동차세 ---------------- */
  var elCC = $('#cc');
  var elRegYear = $('#reg-year');

  function regYearLabel(y) {
    return y <= (TAX_YEAR - 11) ? y + '년 (차령 12년차 이상)' : y + '년';
  }

  function fillRegYears() {
    var html = '';
    for (var y = TAX_YEAR; y >= 1995; y--) {
      html += '<option value="' + y + '">' + regYearLabel(y) + '</option>';
    }
    elRegYear.innerHTML = html;
    elRegYear.value = String(state.regYear);
  }

  function renderTax() {
    var s = state;
    var r = calcTax(s);
    var m = r.months[s.month];

    // 차종 표시
    $$('.vtype-btn').forEach(function (b) {
      b.setAttribute('aria-pressed', b.getAttribute('data-vtype') === s.vtype ? 'true' : 'false');
    });
    var isEv = r.isEv;
    $('#cc-field').hidden = isEv;
    $('#ev-note').hidden = !isEv;
    $('#year-block').hidden = isEv;

    // 배기량 힌트
    if (!isEv) {
      var rateDesc = r.cc <= 1000 ? '1,000cc 이하 → cc당 80원' : (r.cc <= 1600 ? '1,600cc 이하 → cc당 140원' : '1,600cc 초과 → cc당 200원');
      $('#cc-rate-hint').textContent = fmt(r.cc) + 'cc · ' + rateDesc + ' = 연 ' + won(r.base);
      $$('.chip[data-cc]').forEach(function (c) {
        c.setAttribute('aria-pressed', Number(c.getAttribute('data-cc')) === r.cc ? 'true' : 'false');
      });
      $$('.chip[data-cc-ev]').forEach(function (c) { c.setAttribute('aria-pressed', 'false'); });
    } else {
      $$('.chip[data-cc]').forEach(function (c) { c.setAttribute('aria-pressed', 'false'); });
      $$('.chip[data-cc-ev]').forEach(function (c) { c.setAttribute('aria-pressed', 'true'); });
    }

    // 등록 시기 버튼
    $$('.half-btn').forEach(function (b) {
      b.setAttribute('aria-pressed', b.getAttribute('data-half') === s.half ? 'true' : 'false');
    });

    // 차령 힌트
    if (!isEv) {
      var hint = '';
      if (r.n1 === r.n2) {
        hint = r.regYear + '년 등록 → 2027년 차령 ' + r.n1 + '년차 · 경감 ' + Math.round(r.r1 * 100) + '%'
          + (r.r1 === 0 ? ' (3년차 미만은 경감 없음)' : '');
      } else {
        hint = r.regYear + '년 등록(7~12월) → 2027년 1기분 차령 ' + r.n1 + '년차(' + Math.round(r.r1 * 100) + '%) · 2기분 차령 ' + r.n2 + '년차(' + Math.round(r.r2 * 100) + '%)';
      }
      $('#age-hint').textContent = hint;
    }

    // 결과 요약
    $('#res-now-badge').textContent = '🚗 ' + m.name + ' 실납부액';
    $('#res-now-period').textContent = m.period + ' 신청';
    $('#res-now-sub').textContent = isEv
      ? '2027년 자동차세 · 전기차 정액 (연 자동차세 100,000원 · 차령 경감 없음)'
      : '2027년 자동차세 · ' + fmt(r.cc) + 'cc · ' + r.regYear + '년 등록 (차령 ' + (r.n1 === r.n2 ? r.n1 + '년차' : r.n1 + '→' + r.n2 + '년차') + ' · 경감 ' + (r.n1 === r.n2 ? Math.round(r.r1 * 100) + '%' : Math.round(r.r1 * 100) + '→' + Math.round(r.r2 * 100) + '%') + ')';
    $('#pay-now').innerHTML = fmt(m.pay) + '<small>원</small>';
    $('#pay-now-word').textContent = toKoreanAmount(m.pay);
    $('#pay-oneline').innerHTML = m.key === 1
      ? '<b>' + m.name + '</b>으로 내면 정기분 합계 <b>' + won(r.annual) + '</b>보다 <b>' + won(m.save) + '</b> 아낍니다 (연세액의 ' + pct2(m.rate) + ' 절약). ' + m.short + '이 지나면 공제가 줄어듭니다.'
      : '<b>' + m.name + '</b>으로 내면 정기분 합계 <b>' + won(r.annual) + '</b>보다 <b>' + won(m.save) + '</b> 아낍니다 (연세액의 ' + pct2(m.rate) + ' 절약). 1월 연납(' + won(r.months[1].pay) + ')보다 ' + won(m.pay - r.months[1].pay) + ' 더 냅니다.';

    $('#ann-total').textContent = won(r.annual);
    $('#save-label').textContent = m.name + ' 아끼는 돈';
    $('#save-amt').textContent = won(m.save);
    $('#reduct-rate').textContent = isEv ? '없음' : (r.n1 === r.n2 ? Math.round(r.r1 * 100) + '%' : Math.round(r.r1 * 100) + '→' + Math.round(r.r2 * 100) + '%');
    $('#reduct-sub').textContent = isEv ? '전기차 정액' : (r.n1 === r.n2 ? r.n1 + '년차' : r.n1 + '→' + r.n2 + '년차');

    // 시기별 4칸
    var tg = $('#time-grid');
    var html = '';
    [1, 3, 6, 9].forEach(function (k) {
      var mm = r.months[k];
      var on = k === s.month;
      html += '<button type="button" class="time-cell' + (k === 1 ? ' is-best' : '') + '" data-month="' + k + '" aria-pressed="' + (on ? 'true' : 'false') + '"'
        + ' data-gc="cartax_month_' + k + '" data-gc-title="연납 시기 → ' + mm.name + '">'
        + '<span class="tc-top"><span class="tc-name">' + mm.name + '</span><span class="tc-badge">' + mm.badge + '</span></span>'
        + '<span class="tc-pay">' + fmt(mm.pay) + '<small>원</small></span>'
        + '<span class="tc-row"><span>아끼는 돈</span><b>−' + won(mm.save) + '</b></span>'
        + '<span class="tc-row is-rate"><span>신청 기간</span><b>' + mm.short + '</b></span>'
        + '<span class="tc-row is-rate"><span>연세액 대비</span><b>' + pct2(mm.rate) + ' 절약</b></span>'
        + '</button>';
    });
    tg.innerHTML = html;

    // 계산 내역
    if (isEv) {
      $('#bd-base-l').textContent = '전기차 정액 자동차세';
      $('#bd-base-note').textContent = '그 밖의 승용자동차 · 배기량 무관 (지방세법 제127조제1항제3호)';
      $('#bd-base').textContent = won(r.base);
      $('#bd-red-row').hidden = true;
    } else {
      $('#bd-base-l').textContent = '배기량 × cc당 세액';
      $('#bd-base-note').textContent = fmt(r.cc) + 'cc × ' + r.rate + '원 = 연 자동차세(경감 전)';
      $('#bd-base').textContent = won(r.base);
      $('#bd-red-row').hidden = false;
      var redTotal = r.base - r.autoAnnual;
      $('#bd-red').textContent = '−' + won(redTotal);
      $('#bd-red-note').textContent = r.n1 === r.n2
        ? '차령 ' + r.n1 + '년차 · 경감률 ' + Math.round(r.r1 * 100) + '% (A/2 × 5% × (차령−2))'
        : '1기분 차령 ' + r.n1 + '년차(' + Math.round(r.r1 * 100) + '%) · 2기분 차령 ' + r.n2 + '년차(' + Math.round(r.r2 * 100) + '%)';
    }
    $('#bd-i1-note').textContent = '6월 16~30일 납기' + (r.n1 !== r.n2 ? ' · 차령 ' + r.n1 + '년차' : '') + ' · 지방교육세 별도';
    $('#bd-i2-note').textContent = '12월 16~31일 납기' + (r.n1 !== r.n2 ? ' · 차령 ' + r.n2 + '년차' : '') + ' · 지방교육세 별도';
    $('#bd-i1').textContent = won(r.I1);
    $('#bd-i2').textContent = won(r.I2);
    $('#bd-edu').textContent = won(r.eduAnnual);
    $('#bd-edu-note').textContent = '자동차세의 30% (' + won(r.edu1) + ' + ' + won(r.edu2) + ')';
    $('#bd-annual').textContent = won(r.annual);

    $('#bd-ded-l').textContent = m.name + ' 공제';
    $('#bd-ded').textContent = '−' + won(m.save);
    var dedNote = '자동차세 공제 ' + won(m.dedAuto) + ' + 지방교육세 감소 ' + won(m.eduSaving) + ' · ' + m.desc;
    if (m.key === 1) dedNote += ' (2~12월분)';
    if (m.key === 3) dedNote += ' (4~12월분)';
    $('#bd-ded-note').textContent = dedNote;
    $('#bd-pay-l').textContent = m.payLabel;
    $('#bd-pay').textContent = won(m.pay);
    $('#bd-pay-note').textContent = m.payNote;

    // 10만 원 이하 안내
    var low = $('#low-note');
    if (r.lowRule) {
      low.hidden = false;
      low.innerHTML = '💡 <b>자동차세 본세가 연 10만 원 이하</b>(' + won(r.autoAnnual) + ')라 6월 제1기분 부과 시 1년 치가 <b>한꺼번에 고지</b>될 수 있습니다(지방세법 제128조제4항). 이때 2기분의 5%가 이미 공제돼 6월 금액은 위 <b>6월 연납</b>과 같습니다. 10만 원 이하 차량은 1월·3월 연납만 신청할 수 있는 경우가 있습니다.';
    } else {
      low.hidden = true;
    }

    // 유지비 탭 자동차세 연동 금액 갱신
    $('#taxmode-annual-amt').textContent = won(r.months[1].pay);
    $('#taxmode-regular-amt').textContent = won(r.annual);
    renderCost();
  }

  /* ---------------- 유지비 계산 ---------------- */
  function calcCost() {
    var r = calcTax(state);
    var f = FUELS[state.fuel];
    var km = Math.max(0, state.km), eff = state.eff, price = state.price;
    var units = eff > 0 ? km / eff : 0;                 // 월 사용량 (L 또는 kWh)
    var monthlyFuel = Math.round(units * price);
    var yearlyFuel = monthlyFuel * 12;
    var taxAmt = state.taxMode === 'annual' ? r.months[1].pay : r.annual;
    var ins = Math.max(0, state.ins), maint = Math.max(0, state.maint);
    var total = yearlyFuel + ins + taxAmt + maint;
    var regularTax = { 6: r.I1 + r.edu1, 12: r.I2 + r.edu2 };

    var perMonth = [];
    for (var m = 1; m <= 12; m++) {
      var t = 0;
      if (state.taxMode === 'annual') { t = (m === 1) ? r.months[1].pay : 0; }
      else { t = regularTax[m] || 0; }
      perMonth.push({ m: m, fuel: monthlyFuel, tax: t });
    }
    return {
      r: r, f: f, km: km, eff: eff, price: price, units: units, monthlyFuel: monthlyFuel,
      yearlyFuel: yearlyFuel, taxAmt: taxAmt, ins: ins, maint: maint, total: total,
      perMonth: perMonth, regularTax: regularTax
    };
  }

  function renderCost() {
    var c = calcCost();
    var r = c.r, f = c.f;

    $('#m-fuel-sub').textContent = '월 ' + fmt(c.km) + 'km · ' + c.eff + f.unit + ' · ' + fmt(c.price) + f.priceUnit + ' 기준';
    $('#m-fuel-period').textContent = '연 ' + fmt(c.km * 12) + 'km 주행 기준';
    $('#m-fuel').innerHTML = fmt(c.monthlyFuel) + '<small>원</small>';
    $('#m-fuel-word').textContent = toKoreanAmount(c.monthlyFuel);
    $('#m-fuel-oneline').innerHTML = '한 달에 <b>' + c.units.toFixed(1) + 'L</b> 정도 쓰고, 1년 유류비는 <b>' + won(c.yearlyFuel) + '</b>입니다. 여기에 보험료·자동차세·정비비를 더하면 1년 총 유지비는 <b>' + won(c.total) + '</b>입니다.'.replace('L</b>', (state.fuel === 'ev' ? 'kWh</b>' : 'L</b>'));

    $('#y-total').textContent = won(c.total);
    $('#y-month').textContent = won(Math.round(c.total / 12));
    $('#y-day').textContent = won(Math.round(c.total / 365));

    // 구성 비율
    var pct = function (v) { return c.total > 0 ? (v / c.total * 100) : 0; };
    $('#cb-fuel').style.width = pct(c.yearlyFuel).toFixed(2) + '%';
    $('#cb-ins').style.width = pct(c.ins).toFixed(2) + '%';
    $('#cb-tax').style.width = pct(c.taxAmt).toFixed(2) + '%';
    $('#cb-maint').style.width = pct(c.maint).toFixed(2) + '%';
    $('#lg-fuel').textContent = pct(c.yearlyFuel).toFixed(1) + '%';
    $('#lg-ins').textContent = pct(c.ins).toFixed(1) + '%';
    $('#lg-tax').textContent = pct(c.taxAmt).toFixed(1) + '%';
    $('#lg-maint').textContent = pct(c.maint).toFixed(1) + '%';

    $('#bd-yfuel-note').textContent = '월 유류비 ' + won(c.monthlyFuel) + ' × 12개월';
    $('#y-fuel').textContent = won(c.yearlyFuel);
    $('#y-ins').textContent = won(c.ins);
    $('#y-tax').textContent = won(c.taxAmt);
    $('#bd-ytax-note').textContent = state.taxMode === 'annual' ? '1월 연납 실납부액 반영 (정기분 ' + won(r.annual) + ')' : '정기분 합계 반영 (1월 연납 시 ' + won(r.months[1].pay) + ')';
    $('#y-maint').textContent = won(c.maint);
    $('#y-total2').textContent = won(c.total);

    // 월별 표
    var rows = '';
    c.perMonth.forEach(function (p) {
      var rowTotal = p.fuel + p.tax;
      rows += '<tr class="' + (p.tax > 0 ? 'is-highlight' : '') + '"><td>' + p.m + '월</td>'
        + '<td>' + won(p.fuel) + '</td>'
        + '<td class="' + (p.tax > 0 ? 'is-tax' : 'is-zero') + '">' + (p.tax > 0 ? won(p.tax) : '—') + '</td>'
        + '<td>' + won(rowTotal) + '</td></tr>';
    });
    $('#month-body').innerHTML = rows;
    $('#mt-fuel').textContent = won(c.yearlyFuel);
    $('#mt-tax').textContent = won(c.taxAmt);
    $('#mt-total').textContent = won(c.yearlyFuel + c.taxAmt);

    $('#month-note').textContent = (state.taxMode === 'annual'
      ? '1월 연납 기준이라 자동차세 ' + won(c.taxAmt) + '이 1월에 한 번에 들어갑니다. '
      : '정기분 기준이라 자동차세 1기분 ' + won(c.regularTax[6]) + '(6월)과 2기분 ' + won(c.regularTax[12]) + '(12월)이 나뉘어 들어갑니다. ')
      + '보험료(' + won(c.ins) + ')와 정비비(' + won(c.maint) + ')는 연 1회 지출로 보고 월별 표에는 넣지 않았습니다. 주차비·통행료·할부금·감가상각은 제외입니다.';

    // chips/inputs 상태
    $$('.fuel-btn').forEach(function (b) {
      b.setAttribute('aria-pressed', b.getAttribute('data-fuel') === state.fuel ? 'true' : 'false');
    });
    $$('.taxmode-btn').forEach(function (b) {
      b.setAttribute('aria-pressed', b.getAttribute('data-taxmode') === state.taxMode ? 'true' : 'false');
    });
    $$('.chip[data-km]').forEach(function (c2) { c2.setAttribute('aria-pressed', Number(c2.getAttribute('data-km')) === state.km ? 'true' : 'false'); });
    $$('.chip[data-ins]').forEach(function (c2) { c2.setAttribute('aria-pressed', Number(c2.getAttribute('data-ins')) === state.ins ? 'true' : 'false'); });
    $$('.chip[data-maint]').forEach(function (c2) { c2.setAttribute('aria-pressed', Number(c2.getAttribute('data-maint')) === state.maint ? 'true' : 'false'); });

    $('#km-hint').textContent = '연 ' + fmt(c.km * 12) + 'km';
    $('#eff-hint').textContent = state.fuel === 'ev' ? '1kWh로 ' + c.eff + 'km' : '1L로 ' + c.eff + 'km';
    $('#price-hint').textContent = fmt(c.price) + f.priceUnit + ' 기준';
    $('#eff-unit').textContent = f.unit;
    $('#price-unit').textContent = f.priceUnit;
    $('#eff-sublabel').textContent = state.fuel === 'ev' ? '1kWh로 가는 거리 (km/kWh) · 내 차 평균 전비' : '1L로 가는 거리 (km/L) · 내 차 평균 연비';
    $('#price-sublabel').textContent = f.src + (state.fuel === 'ev' ? '' : ' · 직접 바꿔도 됩니다');
  }

  function renderEffChips() {
    var f = FUELS[state.fuel];
    $('#eff-chips').innerHTML = f.effChips.map(function (v) {
      return '<button type="button" class="chip" data-eff="' + v + '" data-gc="cartax_eff_' + String(v).replace('.', '_') + '" data-gc-title="연비 ' + v + '">' + v + '</button>';
    }).join('');
    $$('#eff-chips .chip').forEach(function (c) {
      c.addEventListener('click', function () {
        state.eff = Number(c.getAttribute('data-eff'));
        $('#eff').value = String(state.eff);
        renderCost();
      });
      c.setAttribute('aria-pressed', Number(c.getAttribute('data-eff')) === state.eff ? 'true' : 'false');
    });
  }

  /* ---------------- 이벤트 ---------------- */
  // 탭
  var tabBtns = $$('.mode-tab');
  function selectTab(name, focus) {
    state.tab = name;
    tabBtns.forEach(function (b) {
      var on = b.getAttribute('data-tab') === name;
      b.setAttribute('aria-selected', on ? 'true' : 'false');
      b.setAttribute('tabindex', on ? '0' : '-1');
      if (on && focus) b.focus();
    });
    $('#panel-tax').hidden = name !== 'tax';
    $('#panel-cost').hidden = name !== 'cost';
  }
  tabBtns.forEach(function (b, i) {
    b.addEventListener('click', function () { selectTab(b.getAttribute('data-tab')); });
    b.addEventListener('keydown', function (e) {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      e.preventDefault();
      var dir = e.key === 'ArrowRight' ? 1 : -1;
      selectTab(tabBtns[(i + dir + tabBtns.length) % tabBtns.length].getAttribute('data-tab'), true);
    });
  });

  // 차종
  $$('.vtype-btn').forEach(function (b) {
    b.addEventListener('click', function () {
      state.vtype = b.getAttribute('data-vtype');
      if (state.vtype === 'ev' && state.fuel !== 'ev') {
        // 유지비 탭 연료도 전기로 맞춰 둠
        state.fuel = 'ev'; state.price = FUELS.ev.price; state.eff = FUELS.ev.eff;
        $('#price').value = String(state.price); $('#eff').value = String(state.eff);
        renderEffChips();
      }
      renderTax();
    });
  });

  // 배기량
  elCC.addEventListener('input', function () {
    var n = Math.min(parseNum(elCC.value), 9999);
    state.cc = n;
    elCC.value = n ? fmt(n) : '';
    renderTax();
  });
  $$('.chip[data-cc]').forEach(function (c) {
    c.addEventListener('click', function () {
      state.vtype = 'ice';
      state.cc = Number(c.getAttribute('data-cc'));
      elCC.value = fmt(state.cc);
      renderTax();
    });
  });
  $$('.chip[data-cc-ev]').forEach(function (c) {
    c.addEventListener('click', function () {
      state.vtype = 'ev';
      renderTax();
    });
  });

  // 등록연도·등록 시기
  elRegYear.addEventListener('change', function () {
    state.regYear = Number(elRegYear.value) || TAX_YEAR;
    renderTax();
  });
  $$('.half-btn').forEach(function (b) {
    b.addEventListener('click', function () {
      state.half = b.getAttribute('data-half');
      renderTax();
    });
  });

  // 시기별 4칸 (위임)
  $('#time-grid').addEventListener('click', function (e) {
    var cell = e.target && e.target.closest ? e.target.closest('.time-cell') : null;
    if (!cell) return;
    state.month = Number(cell.getAttribute('data-month')) || 1;
    renderTax();
  });

  // 결과 복사 / 초기화
  $('#copy-btn').addEventListener('click', function () {
    var r = calcTax(state), m = r.months[state.month];
    var lines = [
      '[2027 자동차세 1월 연납 · 번제로]',
      r.isEv ? '차량: 전기차 (연 자동차세 100,000원 정액 · 차령 경감 없음)'
             : '차량: ' + fmt(r.cc) + 'cc · ' + r.regYear + '년 등록 (차령 ' + (r.n1 === r.n2 ? r.n1 + '년차' : r.n1 + '→' + r.n2 + '년차') + ')',
      '정기분 합계(연세액): ' + won(r.annual) + ' (자동차세 ' + won(r.autoAnnual) + ' + 지방교육세 ' + won(r.eduAnnual) + ')',
      '1월 연납: ' + won(r.months[1].pay) + ' (아끼는 돈 ' + won(r.months[1].save) + ', ' + pct2(r.months[1].rate) + ')',
      '3월 연납: ' + won(r.months[3].pay) + ' (아끼는 돈 ' + won(r.months[3].save) + ', ' + pct2(r.months[3].rate) + ')',
      '6월 연납: ' + won(r.months[6].pay) + ' (아끼는 돈 ' + won(r.months[6].save) + ', ' + pct2(r.months[6].rate) + ')',
      '9월 연납: ' + won(r.months[9].pay) + ' (아끼는 돈 ' + won(r.months[9].save) + ', ' + pct2(r.months[9].rate) + ')',
      '선택: ' + m.name + ' 실납부액 ' + won(m.pay) + ' (' + toKoreanAmount(m.pay) + ')',
      '※ 지자체 조례·중도 취득에 따라 고지서와 소액 차이 가능 · 위택스(wetax.go.kr) 확인'
    ];
    copyText(lines.join('\n'), '자동차세 연납 결과를 복사했습니다!');
  });
  $('#reset-btn').addEventListener('click', function () {
    state.vtype = DEFAULTS.vtype; state.cc = DEFAULTS.cc; state.regYear = DEFAULTS.regYear;
    state.half = DEFAULTS.half; state.month = DEFAULTS.month;
    elCC.value = fmt(state.cc);
    elRegYear.value = String(state.regYear);
    renderTax();
    toast('처음 값으로 되돌렸습니다.');
  });

  // 유지비: 연료 종류
  $$('.fuel-btn').forEach(function (b) {
    b.addEventListener('click', function () {
      var fk = b.getAttribute('data-fuel');
      state.fuel = fk;
      state.price = FUELS[fk].price;
      state.eff = FUELS[fk].eff;
      $('#price').value = String(state.price);
      $('#eff').value = String(state.eff);
      if (fk === 'ev' && state.vtype !== 'ev') { /* 차종은 그대로 두고 연료만 변경 */ }
      renderEffChips();
      renderCost();
    });
  });

  var elKM = $('#km'), elEff = $('#eff'), elPrice = $('#price'), elIns = $('#ins'), elMaint = $('#maint');
  elKM.addEventListener('input', function () {
    var n = Math.min(parseNum(elKM.value), 999999);
    state.km = n; elKM.value = n ? fmt(n) : '';
    renderCost();
  });
  $$('.chip[data-km]').forEach(function (c) {
    c.addEventListener('click', function () { state.km = Number(c.getAttribute('data-km')); elKM.value = fmt(state.km); renderCost(); });
  });
  elEff.addEventListener('input', function () {
    state.eff = Math.min(parseDec(elEff.value), 99);
    renderCost();
  });
  elPrice.addEventListener('input', function () {
    var n = Math.min(parseNum(elPrice.value), 99999);
    state.price = n; elPrice.value = n ? fmt(n) : '';
    renderCost();
  });
  elIns.addEventListener('input', function () {
    var n = Math.min(parseNum(elIns.value), 999999999);
    state.ins = n; elIns.value = n ? fmt(n) : '';
    renderCost();
  });
  $$('.chip[data-ins]').forEach(function (c) {
    c.addEventListener('click', function () { state.ins = Number(c.getAttribute('data-ins')); elIns.value = fmt(state.ins); renderCost(); });
  });
  elMaint.addEventListener('input', function () {
    var n = Math.min(parseNum(elMaint.value), 999999999);
    state.maint = n; elMaint.value = n ? fmt(n) : '';
    renderCost();
  });
  $$('.chip[data-maint]').forEach(function (c) {
    c.addEventListener('click', function () { state.maint = Number(c.getAttribute('data-maint')); elMaint.value = state.maint ? fmt(state.maint) : '0'; renderCost(); });
  });
  $$('.taxmode-btn').forEach(function (b) {
    b.addEventListener('click', function () { state.taxMode = b.getAttribute('data-taxmode'); renderCost(); });
  });

  $('#cost-copy').addEventListener('click', function () {
    var c = calcCost();
    var lines = [
      '[연간 차량 유지비 간이 계산 · 번제로]',
      '연료: ' + c.f.name + ' · 월 ' + fmt(c.km) + 'km · ' + c.eff + c.f.unit + ' · ' + fmt(c.price) + c.f.priceUnit,
      '월 유류비: ' + won(c.monthlyFuel) + ' (' + toKoreanAmount(c.monthlyFuel) + ')',
      '연 유류비: ' + won(c.yearlyFuel),
      '연 보험료: ' + won(c.ins),
      '연 자동차세: ' + won(c.taxAmt) + (state.taxMode === 'annual' ? ' (1월 연납 반영)' : ' (정기분 합계 반영)'),
      '연 정비·소모품비: ' + won(c.maint),
      '연간 총 유지비: ' + won(c.total) + ' (월평균 ' + won(Math.round(c.total / 12)) + ', 하루 ' + won(Math.round(c.total / 365)) + ')',
      '※ 주차비·통행료·할부금·감가상각 제외 간이 계산'
    ];
    copyText(lines.join('\n'), '유지비 결과를 복사했습니다!');
  });

  /* ---------------- 초기화 ---------------- */
  fillRegYears();
  elCC.value = fmt(state.cc);
  renderEffChips();
  renderTax();

  // ?tab=cost / #cost 바로 열기
  (function () {
    var q = (location.search.match(/[?&]tab=(tax|cost)/) || [])[1];
    var h = (location.hash || '').replace('#', '');
    var name = q || (h === 'cost' || h === 'tax' ? h : '');
    if (name) selectTab(name);
  })();
})();
