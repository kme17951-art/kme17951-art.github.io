/* ==========================================================================
   💧 정수기 렌탈 vs 일시불 · 통신비 3년 총액 비교기 — 번제로 (번거로움 ZERO)
   · 1) 정수기·공기청정기 렌탈 vs 일시불: 총액·손익분기점 + 중도 해지 위약금
   · 2) 통신비 3년 총액 비교 + 인터넷 할인반환금 + 휴대폰 구매 비교
   · 모든 처리는 브라우저 안에서만 이루어지며 입력값을 서버로 보내지 않습니다.
   ========================================================================== */
(function () {
  'use strict';

  var D = window.RT_DATA || {};
  var M = D.META || {};

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function fmt(n) { return Math.round(Number(n) || 0).toLocaleString('ko-KR'); }
  function toNum(s) {
    var d = String(s == null ? '' : s).replace(/[^0-9]/g, '');
    return d ? parseInt(d, 10) : 0;
  }

  /* ---------- 한글 금액 (예: 2200000 → 이백이십만 원) ---------- */
  function toKorean(n) {
    n = Math.round(Number(n) || 0);
    if (n === 0) return '영 원';
    var digits = ['', '일', '이', '삼', '사', '오', '육', '칠', '팔', '구'];
    var small = ['', '십', '백', '천'];
    var big = ['', '만', '억', '조'];
    var s = String(n);
    var groups = [];
    for (var i = s.length; i > 0; i -= 4) groups.unshift(s.substring(Math.max(0, i - 4), i));
    var out = '';
    for (var g = 0; g < groups.length; g++) {
      var val = parseInt(groups[g], 10);
      if (!val) continue;
      var part = '';
      var gs = String(val);
      for (var k = 0; k < gs.length; k++) {
        var d = parseInt(gs[k], 10);
        if (!d) continue;
        var pos = gs.length - 1 - k;
        if (d === 1 && pos > 0) part += small[pos];
        else part += digits[d] + small[pos];
      }
      var bigIdx = groups.length - 1 - g;
      if (val === 1 && bigIdx === 1) part = '';
      out += part + big[bigIdx];
    }
    return out + ' 원';
  }

  /* ---------- 읽기 좋은 금액 (억/만) ---------- */
  function shortWon(n) {
    n = Math.round(Number(n) || 0);
    if (n === 0) return '0원';
    if (Math.abs(n) < 10000 || n % 10000 !== 0) return fmt(n) + '원';
    var neg = n < 0; n = Math.abs(n);
    var eok = Math.floor(n / 100000000);
    var man = Math.round((n % 100000000) / 10000);
    if (man >= 10000) { eok += 1; man -= 10000; }
    var out = '';
    if (eok > 0) out += (eok >= 10000 ? fmt(eok) : eok) + '억 ';
    if (man > 0) out += fmt(man) + '만 ';
    return (neg ? '-' : '') + out.trim() + ' 원';
  }

  var toastEl = $('#toast');
  var toastTimer = null;
  function showToast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add('is-show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('is-show'); }, 2200);
  }

  /* ---------- 입력 → 쉼표 서식 ---------- */
  function formatNumInput(el) {
    var raw = toNum(el.value);
    if (raw === 0) { if (el.value && el.value.trim()) el.value = ''; return; }
    var pos = el.selectionStart;
    var before = el.value.slice(0, pos == null ? el.value.length : pos).replace(/[^0-9]/g, '').length;
    var formatted = fmt(raw);
    el.value = formatted;
    if (document.activeElement === el && pos != null) {
      var count = 0, idx = 0;
      for (; idx < formatted.length; idx++) {
        if (/[0-9]/.test(formatted[idx])) count++;
        if (count >= before) { idx++; break; }
      }
      try { el.setSelectionRange(idx, idx); } catch (e) { /* ignore */ }
    }
  }
  function setVal(el, v) { if (el) el.value = (Number(v) ? fmt(v) : ''); }

  /* ======================================================================
     상태
     ====================================================================== */
  var rentalState = { term: 36 };
  var telecomState = { inetFormula: 'sk', inetTerm: 36, phTerm: 24 };

  /* ======================================================================
     1. 정수기·공기청정기 렌탈 vs 일시불 + 중도 해지 위약금
     ====================================================================== */
  function getRentalInputs() {
    return {
      monthly: toNum($('#rc-monthly').value),
      tier: toNum($('#rc-tier').value),
      install: toNum($('#rc-install').value),
      card: toNum($('#rc-card').value),
      price: toNum($('#rc-price').value),
      filterY: toNum($('#rc-filter').value),
      use: toNum($('#rc-use').value),
      term: rentalState.term,
      used: toNum($('#ec-used').value),
      exempt: toNum($('#ec-exempt').value),
      remove: toNum($('#ec-remove').value)
    };
  }

  /* 소비자분쟁해결기준 — 장기 물품대여서비스업 (개월 단위 근사) */
  function calcEarly(contractMonthly, term, used, exempt, remove) {
    var rem = Math.max(0, term - used);
    var basePenalty = 0, rule = 'none', capped = false;
    if (rem > 0 && contractMonthly > 0) {
      if (term > 12) {
        basePenalty = Math.round(rem * contractMonthly * (M.penLongRate || 0.10));
        rule = 'long';
      } else {
        var a = rem * contractMonthly * (M.penShortRate || 0.30);
        var b = term * contractMonthly * (M.penShortCap || 0.10);
        basePenalty = Math.round(Math.min(a, b));
        capped = b < a;
        rule = 'short';
      }
    }
    var exemptBack = (rem > 0 && exempt > 0) ? Math.round(exempt * rem / term) : 0;
    var removeFee = remove > 0 ? remove : 0;
    return {
      rem: rem,
      basePenalty: basePenalty,
      exemptBack: exemptBack,
      removeFee: removeFee,
      total: basePenalty + exemptBack + removeFee,
      rule: rule,
      capped: capped
    };
  }

  function breakEven(monthlyPay, price, install, perMonthOwn) {
    if (monthlyPay <= perMonthOwn) return null;
    if (price <= install) return 0;
    var n = Math.floor((price - install) / (monthlyPay - perMonthOwn) + 1e-9);
    return n < 1 ? 0 : n;
  }
  function beText(be) {
    if (be === null) return '계속 렌탈이 유리 (월 렌탈료 ≤ 월 소모품비)';
    if (be === 0) return '처음부터 일시불이 더 쌈';
    if (be > 600) return '600개월 이상 (사실상 렌탈 유지)';
    return be + '개월 넘으면 일시불이 더 쌈';
  }

  function syncUseChips() {
    var cur = toNum($('#rc-use').value);
    $$('#rc-use-chips [data-use]').forEach(function (b) {
      b.setAttribute('aria-pressed', String(Number(b.getAttribute('data-use')) === cur));
    });
  }

  function renderRental() {
    var v = getRentalInputs();
    var contractMonthly = Math.max(0, v.monthly - v.tier);
    var cardDisc = Math.min(v.card, contractMonthly);
    var payMonthly = contractMonthly - cardDisc;
    var perMonthOwn = v.filterY / 12;

    var labelEl = $('#rc-r-label'), diffEl = $('#rc-diff'), koreanEl = $('#rc-korean'),
      lineEl = $('#rc-line'), badgeEl = $('#rc-badge'), detailEl = $('#rc-detail'), noteEl = $('#rc-note');

    syncUseChips();

    if (!v.monthly || !v.use || !v.price) {
      labelEl.textContent = '총액 비교 · 렌탈 vs 일시불';
      diffEl.textContent = '0';
      koreanEl.textContent = '금액을 입력하면 한글로도 읽어 드립니다';
      lineEl.textContent = '월 렌탈료와 구매가, 사용 예정 개월 수를 입력하시기 바랍니다.';
      badgeEl.hidden = true;
      detailEl.innerHTML = '';
      noteEl.textContent = '';
      return;
    }

    var early = calcEarly(contractMonthly, v.term, v.use, v.exempt, v.remove);
    var earlyApplies = v.use < v.term;
    var rentalTotal = Math.round(payMonthly * v.use + v.install + (earlyApplies ? early.total : 0));
    var ownTotal = Math.round(v.price + v.filterY * (v.use / 12));
    var diff = rentalTotal - ownTotal;     // 양수 → 일시불이 더 저렴
    var absDiff = Math.abs(diff);
    var rentalCheaper = diff < 0;

    labelEl.textContent = v.use + '개월 총액 비교 · 렌탈 vs 일시불';
    diffEl.textContent = fmt(absDiff);
    if (absDiff === 0) {
      koreanEl.textContent = toKorean(0);
      lineEl.textContent = v.use + '개월 기준 렌탈과 일시불 총액이 같습니다.';
    } else {
      koreanEl.textContent = toKorean(absDiff) + (rentalCheaper ? ' · 렌탈이 더 저렴' : ' · 일시불이 더 저렴');
      lineEl.textContent = v.use + '개월 기준 ' + (rentalCheaper ? '렌탈' : '일시불') + '이 ' + fmt(absDiff) + '원 더 저렴합니다.';
    }

    var be = breakEven(payMonthly, v.price, v.install, perMonthOwn);
    var noCardPay = contractMonthly;
    var noCardTotal = Math.round(noCardPay * v.use + v.install + (earlyApplies ? early.total : 0));
    var noCardBe = breakEven(noCardPay, v.price, v.install, perMonthOwn);

    badgeEl.hidden = false;
    badgeEl.className = 'rb-badge';
    if (be === null) {
      badgeEl.textContent = '🔁 월 렌탈료가 월 소모품비보다 낮아 계속 렌탈이 유리합니다';
    } else if (be === 0) {
      badgeEl.classList.add('is-warn');
      badgeEl.textContent = '💸 처음부터 일시불이 더 쌉니다';
    } else if (be <= v.use) {
      badgeEl.classList.add('is-warn');
      badgeEl.textContent = be + '개월 넘기면 일시불이 더 쌈 — 지금 ' + v.use + '개월이면 이미 지났습니다';
    } else {
      badgeEl.textContent = be + '개월 넘기면 일시불이 더 쌈 — ' + v.use + '개월이면 아직 렌탈이 유리합니다';
    }

    var rows = [];
    rows.push(['렌탈 월 실부담', fmt(payMonthly) + '원' + (cardDisc > 0 ? ' (카드 할인 ' + fmt(cardDisc) + '원 반영)' : '')]);
    rows.push(['렌탈 총액 (' + v.use + '개월)', fmt(rentalTotal) + '원']);
    rows.push([' · 월 렌탈료 × ' + v.use + '개월', fmt(payMonthly * v.use) + '원']);
    if (v.install > 0) rows.push([' · 등록·설치비', fmt(v.install) + '원']);
    if (earlyApplies) rows.push([' · 중도해지 비용 (' + (v.term - v.use) + '개월 남음)', fmt(early.total) + '원']);
    rows.push(['일시불 총액 (' + v.use + '개월)', fmt(ownTotal) + '원']);
    rows.push([' · 구매가', fmt(v.price) + '원']);
    rows.push([' · 필터·소모품비 (' + v.use + '개월)', fmt(v.filterY * v.use / 12) + '원']);
    rows.push(['손익분기점', beText(be)]);
    rows.push(['의무사용기간', v.term + '개월' + (earlyApplies ? ' (사용 ' + v.use + '개월 → 중도해지 기준)' : '')]);
    if (cardDisc > 0) {
      rows.push(['카드 할인 없을 때 렌탈 총액', fmt(noCardTotal) + '원']);
      rows.push(['카드 할인 없을 때 손익분기', beText(noCardBe)]);
    }
    detailEl.innerHTML = rows.map(function (r) {
      return '<dt>' + r[0] + '</dt><dd>' + r[1] + '</dd>';
    }).join('');

    var notes = [];
    if (v.tier > 0) notes.push('약정 구간 할인 ' + fmt(v.tier) + '원을 반영한 계약서상 월 렌탈료는 ' + fmt(contractMonthly) + '원입니다.');
    if (cardDisc > 0) {
      notes.push('제휴카드 월 할인 ' + fmt(cardDisc) + '원(총 ' + fmt(cardDisc * v.use) + '원)은 전월 실적 조건을 못 채우면 0원이 됩니다. 그 경우 렌탈 총액은 ' + fmt(noCardTotal) + '원으로 늘고, 손익분기점은 "' + beText(noCardBe) + '"로 바뀝니다.');
    }
    if (earlyApplies) {
      notes.push('⚠️ 사용 예정 ' + v.use + '개월이 의무사용기간 ' + v.term + '개월보다 짧아, 기준 중도해지 비용 ' + fmt(early.total) + '원(위약금 ' + fmt(early.basePenalty) + '원' +
        (early.exemptBack > 0 ? ' + 면제금 반환 ' + fmt(early.exemptBack) + '원' : '') +
        (early.removeFee > 0 ? ' + 철거비 ' + fmt(early.removeFee) + '원' : '') + ')을 렌탈 총액에 더했습니다.');
    }
    notes.push('손익분기점은 의무사용기간 이후에도 같은 월 렌탈료가 유지된다고 가정한 값입니다. 의무기간이 지나면 월 렌탈료가 바뀔 수 있습니다.');
    noteEl.textContent = notes.join(' ');
  }

  function renderEarly() {
    var v = getRentalInputs();
    var contractMonthly = Math.max(0, v.monthly - v.tier);
    var labelEl = $('#ec-r-label'), totalEl = $('#ec-total'), koreanEl = $('#ec-korean'), reasonEl = $('#ec-reason'),
      badgeEl = $('#ec-badge'), detailEl = $('#ec-detail'), noteEl = $('#ec-note');

    if (!contractMonthly || !v.term) {
      labelEl.textContent = '예상 중도 해지 비용';
      totalEl.textContent = '0';
      koreanEl.textContent = '월 렌탈료를 입력하면 위약금을 계산해 드립니다';
      reasonEl.textContent = '위 1번에서 월 렌탈료를 먼저 입력하시기 바랍니다.';
      badgeEl.hidden = true;
      detailEl.innerHTML = '';
      noteEl.textContent = '';
      return;
    }

    var used = v.used;
    var e = calcEarly(contractMonthly, v.term, used, v.exempt, v.remove);
    var remRent = e.rem * contractMonthly;

    labelEl.textContent = '예상 중도 해지 비용 (기준 위약금 + 면제금 반환 + 철거비)';
    totalEl.textContent = fmt(e.total);
    koreanEl.textContent = toKorean(e.total);
    badgeEl.hidden = false;
    badgeEl.className = 'rb-badge';

    if (used < v.term) {
      if (v.term > 12) {
        reasonEl.textContent = '의무사용기간 ' + v.term + '개월 중 ' + used + '개월 사용 → 남은 ' + e.rem + '개월분 ' + fmt(remRent) + '원의 10% = ' + fmt(e.basePenalty) + '원이 기준 위약금입니다.' +
          (e.exemptBack > 0 || e.removeFee > 0 ? ' 여기에 ' + (e.exemptBack > 0 ? '면제 등록·설치비 잔존기간분 ' + fmt(e.exemptBack) + '원' : '') + (e.exemptBack > 0 && e.removeFee > 0 ? ' + ' : '') + (e.removeFee > 0 ? '명시된 철거비 ' + fmt(e.removeFee) + '원' : '') + '을 더하면 합계 ' + fmt(e.total) + '원입니다.' : '');
        badgeEl.textContent = '✅ 의무사용기간 1년 초과 → 잔여월 임대료의 10% 기준';
      } else {
        var r30 = Math.round(e.rem * contractMonthly * (M.penShortRate || 0.30));
        var c10 = Math.round(v.term * contractMonthly * (M.penShortCap || 0.10));
        reasonEl.textContent = '의무사용기간이 1년 이하(' + v.term + '개월) → 남은 ' + e.rem + '개월분의 30%(' + fmt(r30) + '원)와 총액 ' + fmt(v.term * contractMonthly) + '원의 10%(' + fmt(c10) + '원) 중 적은 ' + fmt(e.basePenalty) + '원이 기준 위약금입니다.' +
          (e.exemptBack > 0 || e.removeFee > 0 ? ' 여기에 ' + (e.exemptBack > 0 ? '면제 등록·설치비 잔존기간분 ' + fmt(e.exemptBack) + '원' : '') + (e.exemptBack > 0 && e.removeFee > 0 ? ' + ' : '') + (e.removeFee > 0 ? '명시된 철거비 ' + fmt(e.removeFee) + '원' : '') + '을 더하면 합계 ' + fmt(e.total) + '원입니다.' : '');
        badgeEl.textContent = '✅ 의무사용기간 1년 이하 → 30%와 총액 10% 중 적은 금액 기준';
      }
    } else {
      reasonEl.textContent = '의무사용기간 ' + v.term + '개월을 채웠습니다. 기준 위약금은 0원입니다.' +
        (e.removeFee > 0 ? ' 계약서에 적힌 철거비 ' + fmt(e.removeFee) + '원은 따로 붙을 수 있습니다.' : '') +
        ' 전체 렌탈기간이 남아 있으면 철거비·면제 등록비 반환·할인 렌탈료가 청구될 수 있습니다.';
      badgeEl.textContent = '✅ 의무사용기간 충족 → 위약금 0원 (전체 렌탈기간은 확인)';
      if (used > v.term) badgeEl.classList.add('is-warn');
    }

    var rows = [
      ['의무사용기간', v.term + '개월'],
      ['사용한 개월', used + '개월'],
      ['남은 개월', e.rem + '개월'],
      ['계약서상 월 렌탈료', fmt(contractMonthly) + '원 (카드 할인 전)'],
      ['잔여월 임대료', fmt(remRent) + '원'],
      ['기준 위약금', fmt(e.basePenalty) + '원'],
      ['면제 등록·설치비 반환', fmt(e.exemptBack) + '원'],
      ['명시된 철거비', fmt(e.removeFee) + '원'],
      ['예상 합계', fmt(e.total) + '원']
    ];
    detailEl.innerHTML = rows.map(function (r) {
      return '<dt>' + r[0] + '</dt><dd>' + r[1] + '</dd>';
    }).join('');

    noteEl.textContent = '소비자분쟁해결기준(공정거래위원회 고시 제2025-14호, 2025. 12. 18. 시행) 기준 예상치입니다. 기준 원문은 일 단위(월임대료 × (의무사용일수 − 실제사용일수) ÷ 30)로 계산합니다. 실제 청구는 계약서·약관에 따라 다를 수 있으니, 업체에 위약금·등록비 반환·철거비·미납 요금을 항목별로 나눠 달라고 요청해 비교해 보시기 바랍니다.';
  }

  function renderRentalPresets() {
    var box = $('#rc-presets');
    if (!box) return;
    box.innerHTML = (D.PRESETS && D.PRESETS.rental || []).map(function (p, i) {
      return '<button type="button" class="chip" data-preset="' + i + '" data-gc="rt_rental_preset" data-gc-title="렌탈 예시: ' + p.label + '">' + p.label + '</button>';
    }).join('');
    $$('[data-preset]', box).forEach(function (btn) {
      btn.addEventListener('click', function () {
        var p = D.PRESETS.rental[Number(btn.getAttribute('data-preset'))];
        if (!p) return;
        applyRentalPreset(p);
        showToast('예시 금액을 채웠습니다 — 내 조건으로 바꿔 보시기 바랍니다.');
      });
    });
  }

  function applyRentalPreset(p) {
    rentalState.term = p.term;
    $$('#rc-term [data-term]').forEach(function (b) { b.setAttribute('aria-pressed', String(Number(b.getAttribute('data-term')) === p.term)); });
    setVal($('#rc-monthly'), p.monthly);
    setVal($('#rc-tier'), p.tier);
    setVal($('#rc-install'), p.install);
    setVal($('#rc-card'), p.card);
    setVal($('#rc-price'), p.price);
    setVal($('#rc-filter'), p.filter);
    setVal($('#rc-use'), p.use);
    setVal($('#ec-used'), p.used);
    setVal($('#ec-exempt'), p.exempt);
    setVal($('#ec-remove'), p.remove);
    renderRental();
    renderEarly();
  }

  /* ======================================================================
     2. 통신비 3년 총액 비교 + 인터넷 할인반환금 + 휴대폰 구매 비교
     ====================================================================== */
  function renderTelecom() {
    var curInet = toNum($('#tc-cur-inet').value), curTv = toNum($('#tc-cur-tv').value), curMobile = toNum($('#tc-cur-mobile').value);
    var newInet = toNum($('#tc-new-inet').value), newTv = toNum($('#tc-new-tv').value), newMobile = toNum($('#tc-new-mobile').value);
    var gift = toNum($('#tc-gift').value), install = toNum($('#tc-install').value),
      penalty = toNum($('#tc-penalty').value), device = toNum($('#tc-device').value);
    var curSum = curInet + curTv + curMobile;
    var newSum = newInet + newTv + newMobile;
    $('#tc-cur-sum').textContent = fmt(curSum) + '원';
    $('#tc-new-sum').textContent = fmt(newSum) + '원';

    var labelEl = $('#tc-r-label'), diffEl = $('#tc-diff'), koreanEl = $('#tc-korean'),
      lineEl = $('#tc-line'), badgeEl = $('#tc-badge'), detailEl = $('#tc-detail'), noteEl = $('#tc-note');

    if (!curSum) {
      labelEl.textContent = '36개월(3년) 총액 비교 · 지금 vs 바꾸면';
      diffEl.textContent = '0';
      koreanEl.textContent = '금액을 입력하면 한글로도 읽어 드립니다';
      lineEl.textContent = '지금 내는 월 통신비를 입력하시기 바랍니다.';
      badgeEl.hidden = true;
      detailEl.innerHTML = '';
      noteEl.textContent = '';
      return;
    }

    var cur3 = curSum * 36;
    var new3 = newSum * 36 + install + penalty + device - gift;
    var diff = cur3 - new3;               // 양수 → 바꾸는 게 3년 동안 이득
    var absDiff = Math.abs(diff);
    var monthlyDiff = curSum - newSum;
    var oneOff = install + penalty + device - gift;
    var yearly = monthlyDiff * 12;

    var recovery = null;                  // null → 회수 불가/해당 없음
    var recoveryText = '';
    if (oneOff <= 0) {
      recovery = 0;
      recoveryText = '0개월 (처음부터 이득)';
    } else if (monthlyDiff > 0) {
      recovery = oneOff / monthlyDiff;
      recoveryText = (Math.round(recovery * 10) / 10).toLocaleString('ko-KR') + '개월' + (recovery > 36 ? ' (3년 초과)' : '');
    } else {
      recovery = null;
      recoveryText = '회수 불가 (월 요금이 줄지 않습니다)';
    }

    labelEl.textContent = '36개월(3년) 총액 비교 · 지금 vs 바꾸면';
    diffEl.textContent = fmt(absDiff);
    if (diff > 0) {
      koreanEl.textContent = toKorean(absDiff) + ' · 3년 절약';
      lineEl.textContent = '3년(36개월) 동안 바꾸면 ' + fmt(absDiff) + '원 절약합니다.';
      badgeEl.hidden = false;
      badgeEl.className = 'rb-badge';
      badgeEl.textContent = recovery === 0
        ? '✅ 사은품이 커서 처음부터 이득 — 3년 동안 ' + fmt(absDiff) + '원 절약'
        : '✅ 위약금·설치비까지 넣어도 ' + recoveryText + '이면 회수 — 3년 동안 ' + fmt(absDiff) + '원 절약';
    } else if (diff < 0) {
      koreanEl.textContent = toKorean(absDiff) + ' · 3년 손해';
      lineEl.textContent = '3년 총액이 ' + fmt(absDiff) + '원 더 비쌉니다 — 바꾸지 않으시기 바랍니다.';
      badgeEl.hidden = false;
      badgeEl.className = 'rb-badge is-bad';
      badgeEl.textContent = '⚠️ 3년 안에 비용이 안 돌아옵니다' + (recovery !== null && recovery > 36 ? ' (' + recoveryText + ')' : '');
    } else {
      koreanEl.textContent = toKorean(0);
      lineEl.textContent = '3년 기준 지금과 바꿨을 때 총액이 같습니다.';
      badgeEl.hidden = false;
      badgeEl.className = 'rb-badge is-warn';
      badgeEl.textContent = '3년 총액이 같습니다 — 약정·서비스 조건을 비교해 보시기 바랍니다';
    }

    var rows = [];
    rows.push(['지금 월 통신비', fmt(curSum) + '원 (인터넷 ' + fmt(curInet) + ' + TV ' + fmt(curTv) + ' + 모바일 ' + fmt(curMobile) + ')']);
    rows.push(['바꾸면 월 요금', fmt(newSum) + '원 (인터넷 ' + fmt(newInet) + ' + TV ' + fmt(newTv) + ' + 모바일 ' + fmt(newMobile) + ')']);
    rows.push(['월 절약액', (monthlyDiff < 0 ? '-' : '') + fmt(Math.abs(monthlyDiff)) + '원']);
    rows.push(['1년 절약액', (yearly < 0 ? '-' : '') + fmt(Math.abs(yearly)) + '원']);
    rows.push(['지금 3년 총액', fmt(cur3) + '원']);
    rows.push(['바꾸면 3년 총액', fmt(new3) + '원']);
    rows.push([' · 월 요금 × 36개월', fmt(newSum * 36) + '원']);
    if (install > 0) rows.push([' · 설치비', fmt(install) + '원']);
    if (penalty > 0) rows.push([' · 해지 위약금', fmt(penalty) + '원']);
    if (device > 0) rows.push([' · 자급제 기기값', fmt(device) + '원']);
    if (gift > 0) rows.push([' · 사은품 (빼기)', '-' + fmt(gift) + '원']);
    rows.push(['3년 총액 차이', fmt(absDiff) + '원 ' + (diff > 0 ? '절약' : (diff < 0 ? '손해' : '같음'))]);
    rows.push(['위약금·설치비 회수', recoveryText]);
    detailEl.innerHTML = rows.map(function (r) {
      return '<dt>' + r[0] + '</dt><dd>' + r[1] + '</dd>';
    }).join('');

    var notes = [];
    if (gift > 0) {
      notes.push('사은품은 1년 이내 해지하면 남은 개월만큼 돌려줘야 합니다(예: ' + fmt(gift) + '원 받고 6개월 해지 → 약 ' + fmt(Math.round(gift * 6 / 12)) + '원). 계약서에 금액·유지 조건이 적혀 있어야 효력이 있습니다.');
    }
    if (monthlyDiff <= 0) notes.push('바꿔도 월 요금이 줄지 않습니다. 월 요금이 그대로면 위약금·설치비는 회수할 수 없습니다.');
    if (recovery !== null && recovery > 36) notes.push('위약금·설치비를 회수하는 데 ' + recoveryText + '이 걸려 3년이 넘습니다.');
    notes.push('결합할인·제휴카드 할인은 조건이 바뀌면 사라질 수 있습니다.');
    noteEl.textContent = notes.join(' ');
  }

  function renderInet() {
    var f = telecomState.inetFormula;
    var term = telecomState.inetTerm;
    var disc = toNum($('#inet-discount').value);
    var usedRaw = toNum($('#inet-used').value);
    var gift = toNum($('#inet-gift').value);

    var labelEl = $('#inet-r-label'), totalEl = $('#inet-total'), koreanEl = $('#inet-korean'), reasonEl = $('#inet-reason'),
      badgeEl = $('#inet-badge'), detailEl = $('#inet-detail'), noteEl = $('#inet-note');

    if (!disc) {
      labelEl.textContent = '예상 할인반환금 (위약금)';
      totalEl.textContent = '0';
      koreanEl.textContent = '월 약정할인액을 입력하면 계산해 드립니다';
      reasonEl.textContent = '청구서에서 무약정 요금과 약정 요금의 차이를 입력하시기 바랍니다.';
      badgeEl.hidden = true;
      detailEl.innerHTML = '';
      noteEl.textContent = '';
      return;
    }

    var used = Math.max(0, usedRaw);
    var usedCalc = Math.min(used, term);
    var cum = disc * usedCalc;
    var inetConf = (M.inet && M.inet[String(term)]) || { skFree: 8, ktFree: 6 };
    var free = f === 'kt' ? inetConf.ktFree : inetConf.skFree;
    var denom = term - free;
    var back = 0;
    if (used < term) {
      if (used <= free) back = cum;
      else back = Math.round(cum * (term - used) / denom);
    }
    var giftBack = used < 12 ? Math.round(gift * (12 - used) / 12) : 0;
    var totalBoth = back + giftBack;

    labelEl.textContent = '예상 할인반환금 (위약금)';
    totalEl.textContent = fmt(back);
    koreanEl.textContent = toKorean(back);
    badgeEl.hidden = false;
    badgeEl.className = 'rb-badge';

    if (used >= term) {
      reasonEl.textContent = '약정기간 ' + term + '개월을 다 채웠습니다. 할인반환금은 0원입니다.' + (giftBack > 0 ? ' 사은품 반환 ' + fmt(giftBack) + '원은 남아 있습니다.' : ' 자동연장 기간에 해지하면 위약금이 없습니다.');
      badgeEl.textContent = '✅ 약정 만료 — 할인반환금 0원';
    } else if (used <= free) {
      reasonEl.textContent = '사용 ' + used + '개월은 100% 구간(' + free + '개월 이하)이라 누적 할인액 ' + fmt(cum) + '원을 그대로 돌려줍니다.' +
        (giftBack > 0 ? ' 여기에 사은품 일할 반환 ' + fmt(giftBack) + '원을 더하면 합계 ' + fmt(totalBoth) + '원입니다.' : '');
      badgeEl.classList.add('is-warn');
      badgeEl.textContent = '⚠️ ' + free + '개월 이하 해지 → 누적 할인액 100% 반환';
    } else {
      reasonEl.textContent = '누적 할인액 ' + fmt(cum) + '원 × 남은 ' + (term - used) + '개월 ÷ (' + term + ' − ' + free + ')개월 = ' + fmt(back) + '원입니다.' +
        (giftBack > 0 ? ' 여기에 사은품 일할 반환 ' + fmt(giftBack) + '원을 더하면 합계 ' + fmt(totalBoth) + '원입니다.' : '');
      badgeEl.classList.add('is-warn');
      badgeEl.textContent = '⚠️ 약정 ' + term + '개월 중 ' + used + '개월 사용 → 잔여 약정 비율로 반환';
    }

    var rows = [
      ['통신사 산식', f === 'kt' ? 'KT (감면율 = (이용 개월 − 6) ÷ (약정 − 6))' : 'SK브로드밴드·LG U+ (남은 약정 ÷ (약정 − ' + free + '))'],
      ['약정기간', term + '개월'],
      ['사용 개월', used + '개월' + (used > term ? ' (약정 만료)' : '')],
      ['월 약정할인액', fmt(disc) + '원'],
      ['누적 할인액', fmt(cum) + '원'],
      ['할인반환금', fmt(back) + '원'],
      ['사은품 일할 반환', fmt(giftBack) + '원 (1년 이내 해지 시)'],
      ['합계 (사은품 포함)', fmt(totalBoth) + '원']
    ];
    detailEl.innerHTML = rows.map(function (r) {
      return '<dt>' + r[0] + '</dt><dd>' + r[1] + '</dd>';
    }).join('');

    noteEl.textContent = '2023년 9~11월 이후 가입·약정 고객 약관을 개월 단위로 단순화한 예상치입니다(SK브로드밴드 2023. 9. 27. / KT 2023. 9. 8. / LG U+ 2023. 11. 1. 이후). 면제받은 설치비도 1년 이내 해지 시 반환될 수 있습니다. 실제 청구는 가입 시점·상품 약관과 해지 상담을 따르시기 바랍니다.';
  }

  function instInterest(principal, annualRate, months) {
    if (principal <= 0 || months <= 0) return 0;
    var r = annualRate / 100 / 12;
    if (r === 0) return 0;
    var pay = principal * r / (1 - Math.pow(1 + r, -months));
    return Math.round(pay * months - principal);
  }

  function renderPhone() {
    var term = telecomState.phTerm;
    var plan = toNum($('#ph-plan').value), price = toNum($('#ph-price').value);
    var carrierSub = toNum($('#ph-carrier-sub').value), retailSub = toNum($('#ph-retail-sub').value);
    var selectRetail = toNum($('#ph-select-retail').value);
    var unlocked = toNum($('#ph-unlocked').value), mvno = toNum($('#ph-mvno').value);

    var cardsEl = $('#ph-cards'), hintEl = $('#ph-hint');

    if (!price && !plan) {
      cardsEl.innerHTML = '<p class="cv-note">요금제 월정액과 단말 출고가를 입력하면 세 가지 방법의 총비용을 비교해 드립니다.</p>';
      hintEl.innerHTML = '';
      return;
    }

    var rate = M.installmentRate || 5.9;
    var subA = Math.min(price, carrierSub + retailSub);
    var devA = Math.max(0, price - subA);
    var intA = instInterest(devA, rate, term);
    var planA = plan * term;
    var totalA = devA + intA + planA;

    var devB = Math.max(0, price - selectRetail);
    var intB = instInterest(devB, rate, term);
    var planB = Math.round(plan * (1 - (M.selectRate || 0.25)) * term);
    var totalB = devB + intB + planB;

    var planC = mvno * term;
    var totalC = unlocked + planC;

    var best = Math.min(totalA, totalB, totalC);
    var items = [
      { key: 'A', name: '① 공통지원금형', total: totalA,
        lines: ['단말 실부담 <b>' + fmt(devA) + '원</b> (출고가 − 지원금 ' + fmt(subA) + '원)', '할부이자 <b>' + fmt(intA) + '원</b> (연 ' + rate + '%)', '요금 ' + term + '개월 <b>' + fmt(planA) + '원</b>'] },
      { key: 'B', name: '② 선택약정 25%', total: totalB,
        lines: ['단말 실부담 <b>' + fmt(devB) + '원</b> (유통점 지원 ' + fmt(selectRetail) + '원)', '할부이자 <b>' + fmt(intB) + '원</b> (연 ' + rate + '%)', '요금 ' + term + '개월 <b>' + fmt(planB) + '원</b> (25% 할인)'] },
      { key: 'C', name: '③ 자급제+알뜰폰', total: totalC,
        lines: ['자급제 구매가 <b>' + fmt(unlocked) + '원</b>', '알뜰폰 ' + term + '개월 <b>' + fmt(planC) + '원</b>', '할부이자 <b>0원</b>'] }
    ];

    cardsEl.innerHTML = items.map(function (it) {
      var isBest = it.total === best;
      var chip = isBest
        ? '<span class="cv-chip ok">가장 저렴</span>'
        : '<span class="cv-chip bad">최저보다 +' + fmt(it.total - best) + '원</span>';
      return '<div class="cv-card' + (isBest ? ' is-best' : '') + '" data-card="' + it.key + '">' +
        '<div class="cv-top"><span class="cv-name">' + it.name + '</span>' + (isBest ? '<span class="cv-best">최저</span>' : '') + '</div>' +
        '<p class="cv-big">' + fmt(it.total) + '<small>원</small></p>' +
        it.lines.map(function (l) { return '<p class="cv-line">' + l + '</p>'; }).join('') +
        chip +
        '</div>';
    }).join('');

    var selDiscountTotal = plan * (M.selectRate || 0.25) * term;
    var subTotal = carrierSub + retailSub;
    var html = '';
    if (subTotal > selDiscountTotal) {
      html += '<b>지원금 vs 선택약정 기준선</b> — 공통·유통점 지원금 합계 <b>' + fmt(subTotal) + '원</b>이 선택약정 ' + term + '개월 할인(<b>' + fmt(selDiscountTotal) + '원</b> = 월정액 × 25% × ' + term + '개월)보다 큽니다. 지원금형이 조금 유리해 보여도 6개월 고가 요금제 유지·차액정산금 조건을 꼭 확인하시기 바랍니다.';
    } else {
      html += '<b>지원금 vs 선택약정 기준선</b> — 선택약정 ' + term + '개월 할인(<b>' + fmt(selDiscountTotal) + '원</b>)이 공통·유통점 지원금 합계(<b>' + fmt(subTotal) + '원</b>)보다 큽니다. 요금제가 비쌀수록 선택약정이 유리합니다.';
    }
    html += '<br>세 방법 중 <b>' + (totalC === best ? '자급제+알뜰폰' : (totalA === best ? '공통지원금형' : '선택약정 25%')) + '</b>이 가장 저렴합니다' + (totalC === best ? ' (다음으로 싼 방법보다 ' + fmt(Math.min(totalA, totalB) - totalC) + '원 저렴)' : '') + '. 선택약정·공통지원금은 통신사 지원금과 함께 못 받지만, 유통점 추가지원금은 선택약정과도 함께 받을 수 있습니다.';
    hintEl.innerHTML = html;
  }

  function renderTelecomPresets() {
    var box = $('#tc-presets');
    if (!box) return;
    box.innerHTML = (D.PRESETS && D.PRESETS.telecom || []).map(function (p, i) {
      return '<button type="button" class="chip" data-preset="' + i + '" data-gc="rt_telecom_preset" data-gc-title="통신비 예시: ' + p.label + '">' + p.label + '</button>';
    }).join('');
    $$('[data-preset]', box).forEach(function (btn) {
      btn.addEventListener('click', function () {
        var p = D.PRESETS.telecom[Number(btn.getAttribute('data-preset'))];
        if (!p) return;
        applyTelecomPreset(p);
        showToast('예시 금액을 채웠습니다 — 내 청구서로 바꿔 보시기 바랍니다.');
      });
    });
  }

  function applyTelecomPreset(p) {
    setVal($('#tc-cur-inet'), p.curInet); setVal($('#tc-cur-tv'), p.curTv); setVal($('#tc-cur-mobile'), p.curMobile);
    setVal($('#tc-new-inet'), p.newInet); setVal($('#tc-new-tv'), p.newTv); setVal($('#tc-new-mobile'), p.newMobile);
    setVal($('#tc-gift'), p.gift); setVal($('#tc-install'), p.install); setVal($('#tc-penalty'), p.penalty); setVal($('#tc-device'), p.device);
    setVal($('#inet-discount'), p.inetDiscount); setVal($('#inet-used'), p.inetUsed); setVal($('#inet-gift'), p.inetGift);
    renderTelecom();
    renderInet();
  }

  /* ======================================================================
     탭 · 이벤트 연결
     ====================================================================== */
  function initTabs() {
    var tabs = $$('.tabs .tab');
    var panels = { rental: $('#panel-rental'), telecom: $('#panel-telecom') };
    if (!tabs.length) return;
    function apply(key, sync) {
      if (!panels[key]) key = 'rental';
      tabs.forEach(function (t) {
        var on = t.getAttribute('data-tab') === key;
        t.setAttribute('aria-selected', String(on));
        t.setAttribute('tabindex', on ? '0' : '-1');
      });
      Object.keys(panels).forEach(function (k) { if (panels[k]) panels[k].hidden = (k !== key); });
      if (sync && window.history && history.replaceState) {
        try { history.replaceState(null, '', location.pathname + location.search + (key === 'telecom' ? '#telecom' : '#rental')); } catch (e) { /* ignore */ }
      }
    }
    tabs.forEach(function (t, i) {
      t.addEventListener('click', function () { apply(t.getAttribute('data-tab'), true); });
      t.addEventListener('keydown', function (e) {
        var next = -1;
        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = (i + 1) % tabs.length;
        else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = (i - 1 + tabs.length) % tabs.length;
        else if (e.key === 'Home') next = 0;
        else if (e.key === 'End') next = tabs.length - 1;
        if (next < 0) return;
        e.preventDefault();
        tabs[next].focus();
        apply(tabs[next].getAttribute('data-tab'), true);
      });
    });
    var h = (location.hash || '').replace('#', '').toLowerCase();
    var q = /[?&]tab=(telecom|rental)/.exec(location.search || '');
    var key = 'rental';
    if (h === 'telecom' || h === 'sec-telecom' || h === 'sec-inet' || h === 'sec-phone') key = 'telecom';
    else if (h === 'rental' || h === 'sec-rental' || h === 'sec-early') key = 'rental';
    else if (q) key = q[1];
    apply(key, false);
    if (h && h.indexOf('sec-') === 0) {
      setTimeout(function () {
        var el = document.getElementById(h);
        if (el) el.scrollIntoView();
      }, 60);
    }
    window.addEventListener('hashchange', function () {
      var hh = (location.hash || '').replace('#', '').toLowerCase();
      if (hh === 'telecom') apply('telecom', false);
      else if (hh === 'rental') apply('rental', false);
    });
  }

  function bindEvents() {
    // 숫자 입력 서식
    $$('input.num').forEach(function (el) {
      el.addEventListener('input', function () { formatNumInput(el); });
    });
    // 렌탈 탭
    ['rc-monthly', 'rc-tier', 'rc-install', 'rc-card', 'rc-price', 'rc-filter', 'rc-use'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.addEventListener('input', function () { renderRental(); renderEarly(); });
    });
    ['ec-used', 'ec-exempt', 'ec-remove'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.addEventListener('input', function () { renderRental(); renderEarly(); });
    });
    $$('#rc-term [data-term]').forEach(function (b) {
      b.addEventListener('click', function () {
        rentalState.term = Number(b.getAttribute('data-term'));
        $$('#rc-term [data-term]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
        renderRental(); renderEarly();
      });
    });
    $$('#rc-use-chips [data-use]').forEach(function (b) {
      b.addEventListener('click', function () {
        setVal($('#rc-use'), Number(b.getAttribute('data-use')));
        renderRental(); renderEarly();
      });
    });
    // 통신비 탭
    ['tc-cur-inet', 'tc-cur-tv', 'tc-cur-mobile', 'tc-new-inet', 'tc-new-tv', 'tc-new-mobile', 'tc-gift', 'tc-install', 'tc-penalty', 'tc-device'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.addEventListener('input', renderTelecom);
    });
    ['inet-discount', 'inet-used', 'inet-gift'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.addEventListener('input', renderInet);
    });
    $$('#inet-formula [data-formula]').forEach(function (b) {
      b.addEventListener('click', function () {
        telecomState.inetFormula = b.getAttribute('data-formula');
        $$('#inet-formula [data-formula]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
        renderInet();
      });
    });
    $$('#inet-term [data-term]').forEach(function (b) {
      b.addEventListener('click', function () {
        telecomState.inetTerm = Number(b.getAttribute('data-term'));
        $$('#inet-term [data-term]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
        renderInet();
      });
    });
    var applyBtn = $('#inet-apply');
    if (applyBtn) {
      applyBtn.addEventListener('click', function () {
        var f = telecomState.inetFormula, term = telecomState.inetTerm;
        var disc = toNum($('#inet-discount').value), usedRaw = toNum($('#inet-used').value), gift = toNum($('#inet-gift').value);
        var usedCalc = Math.min(usedRaw, term);
        var cum = disc * usedCalc;
        var free = f === 'kt' ? M.inet[String(term)].ktFree : M.inet[String(term)].skFree;
        var denom = term - free;
        var back = 0;
        if (usedRaw < term) back = usedRaw <= free ? cum : Math.round(cum * (term - usedRaw) / denom);
        var giftBack = usedRaw < 12 ? Math.round(gift * (12 - usedRaw) / 12) : 0;
        var totalBoth = back + giftBack;
        setVal($('#tc-penalty'), totalBoth);
        renderTelecom();
        showToast('해지 위약금 칸에 ' + fmt(totalBoth) + '원을 넣었습니다.');
      });
    }
    $$('#ph-term [data-term]').forEach(function (b) {
      b.addEventListener('click', function () {
        telecomState.phTerm = Number(b.getAttribute('data-term'));
        $$('#ph-term [data-term]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
        renderPhone();
      });
    });
    ['ph-plan', 'ph-price', 'ph-carrier-sub', 'ph-retail-sub', 'ph-select-retail', 'ph-unlocked', 'ph-mvno'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.addEventListener('input', renderPhone);
    });
  }

  function renderGlossary() {
    var grid = $('#glossary-grid');
    if (!grid) return;
    grid.innerHTML = (D.GLOSSARY || []).map(function (g) {
      return '<div class="gl"><dt>' + g.read + '</dt><dd>' + g.desc + '</dd></div>';
    }).join('');
  }

  function init() {
    initTabs();
    bindEvents();
    renderRentalPresets();
    renderTelecomPresets();
    renderGlossary();

    // 첫 화면 예시 값 (사용자가 바꿀 수 있습니다)
    applyRentalPreset(D.PRESETS.rental[0]);
    applyTelecomPreset(D.PRESETS.telecom[0]);
    setVal($('#ph-plan'), 69000);
    setVal($('#ph-price'), 1300000);
    setVal($('#ph-carrier-sub'), 300000);
    setVal($('#ph-retail-sub'), 150000);
    setVal($('#ph-select-retail'), 50000);
    setVal($('#ph-unlocked'), 1150000);
    setVal($('#ph-mvno'), 30000);

    renderPhone();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
