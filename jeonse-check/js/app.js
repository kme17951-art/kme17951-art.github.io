/* ==========================================================================
   전월세 계약·복비·특약 안전점검 — 번제로 (번거로움 ZERO)
   · 1) 중개보수(복비) 상한 계산: 주택·오피스텔·상가, 매매·전세·월세, 부가세
   · 2) 전세·반전세·월세 실질 월 부담 비교 + 전환율 법정 상한 + 갱신 5% 상한
   · 3) 전세가율 · HUG 전세보증금반환보증 가입 가능성 점검
   · 4) 필수 특약 8종 원클릭 복사
   · 모든 처리는 브라우저 안에서만 이루어지며 입력값을 서버로 보내지 않습니다.
   ========================================================================== */
(function () {
  'use strict';

  var D = window.JC_DATA || {};
  var M = D.META || {};

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function fmt(n) { return Math.round(Number(n) || 0).toLocaleString('ko-KR'); }
  function toNum(s) { var d = String(s == null ? '' : s).replace(/[^0-9]/g, ''); return d ? parseInt(d, 10) : 0; }
  function toRate(s) {
    var v = String(s == null ? '' : s).replace(/[^0-9.]/g, '');
    var parts = v.split('.');
    if (parts.length > 2) v = parts[0] + '.' + parts.slice(1).join('');
    var n = parseFloat(v);
    return isFinite(n) ? n : 0;
  }
  function clampRate(n) { return Math.max(0, Math.min(30, n)); }
  function pct(n) { return (Math.round((Number(n) || 0) * 100) / 100).toLocaleString('ko-KR') + '%'; }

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

  function copyText(text, okMsg) {
    function fallback() {
      try {
        var ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.left = '-9999px';
        document.body.appendChild(ta);
        ta.select();
        var ok = document.execCommand('copy');
        document.body.removeChild(ta);
        showToast(ok ? okMsg : '복사에 실패했습니다. 길게 눌러 직접 복사하시기 바랍니다.');
        return ok;
      } catch (e) { showToast('복사에 실패했습니다. 길게 눌러 직접 복사하시기 바랍니다.'); return false; }
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { showToast(okMsg); }, fallback);
    } else fallback();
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
      // 쉼표 삽입으로 밀린 커서를 숫자 개수 기준으로 되돌림
      var count = 0, idx = 0;
      for (; idx < formatted.length; idx++) {
        if (/[0-9]/.test(formatted[idx])) count++;
        if (count >= before) { idx++; break; }
      }
      try { el.setSelectionRange(idx, idx); } catch (e) { /* ignore */ }
    }
  }
  function setVal(el, v) { if (el) { el.value = v ? fmt(v) : ''; } }

  /* ======================================================================
     1. 중개보수(복비) 계산기
     ====================================================================== */
  var feeState = { kind: 'house', deal: 'sale' };

  function pickFeeRow(amount, table) {
    for (var i = 0; i < table.length; i++) {
      if (amount >= table[i].min && (amount < table[i].max || table[i].max === Infinity)) return table[i];
    }
    return table[table.length - 1];
  }

  function feeRate(kind, deal, amount) {
    if (kind === 'house') {
      var table = deal === 'sale' ? D.FEE_HOUSE_SALE : D.FEE_HOUSE_LEASE;
      var row = pickFeeRow(amount, table);
      return { rate: row.rate, cap: row.cap, band: row.label, note: '공인중개사법 시행규칙 별표 1' };
    }
    if (kind === 'officetel') {
      var r = deal === 'sale' ? D.FEE_OFFICETEL.sale : D.FEE_OFFICETEL.lease;
      return { rate: r, cap: 0, band: '주거용 오피스텔 (전용 85㎡ 이하·시설 갖춤)', note: '공인중개사법 시행규칙 별표 2' };
    }
    return { rate: D.FEE_COMMERCIAL, cap: 0, band: '상가·토지·그 밖의 오피스텔 (0.9% 이내 협의)', note: '공인중개사법 시행규칙 제20조 제4항' };
  }

  function renderFee() {
    var kind = feeState.kind, deal = feeState.deal;
    // 보여줄 입력 칸
    $('#fee-f-sale').hidden = deal !== 'sale';
    $('#fee-f-lease').hidden = deal !== 'lease';
    $('#fee-f-monthly').hidden = deal !== 'monthly';
    $('#fee-f-rent').hidden = deal !== 'monthly';

    var amount = 0, formula = '', convertNote = '';
    var price = toNum($('#fee-price').value);
    var depL = toNum($('#fee-deposit-lease').value);
    var dep = toNum($('#fee-deposit').value);
    var rent = toNum($('#fee-rent').value);

    if (deal === 'sale') {
      amount = price; formula = '매매가';
    } else if (deal === 'lease') {
      amount = depL; formula = '전세 보증금';
    } else {
      var by100 = dep + rent * 100;
      if (by100 > 0 && by100 < 50000000) {
        amount = dep + rent * 70;
        formula = '보증금 + (월세 × 70)';
        convertNote = '환산보증금 = 보증금 ' + shortWon(dep) + ' + (월세 ' + shortWon(rent) + ' × 100 = ' + shortWon(by100) + ')이 5천만 원 미만이라 월세 × 70으로 다시 계산했습니다. → 거래금액 ' + shortWon(amount) + '(' + fmt(amount) + '원)';
      } else {
        amount = by100;
        formula = '보증금 + (월세 × 100)';
        convertNote = '환산보증금 = 보증금 ' + shortWon(dep) + ' + (월세 ' + shortWon(rent) + ' × 100) = ' + shortWon(amount) + '(' + fmt(amount) + '원)';
      }
    }
    var cnote = $('#fee-convert-note');
    if (deal === 'monthly' && amount > 0) { cnote.hidden = false; cnote.textContent = convertNote; }
    else { cnote.hidden = true; cnote.textContent = ''; }

    var totalEl = $('#fee-total'), koreanEl = $('#fee-korean'), reasonEl = $('#fee-reason'),
      badgeEl = $('#fee-badge'), detailEl = $('#fee-detail'), quoteOut = $('#fee-quote-out'),
      labelEl = $('#fee-r-label');

    if (!amount) {
      labelEl.textContent = '중개보수 상한 · 부가세 포함';
      totalEl.textContent = '0';
      koreanEl.textContent = '금액을 입력하면 한글로도 읽어 드립니다';
      reasonEl.textContent = '거래 금액을 입력하면 법정 상한요율로 최대 중개보수를 계산해 드립니다.';
      badgeEl.hidden = true;
      quoteOut.hidden = true;
      detailEl.innerHTML = '';
      return;
    }

    var info = feeRate(kind, deal, amount);
    var fee = Math.round(amount * info.rate / 100);
    var capped = false;
    if (info.cap > 0 && fee > info.cap) { fee = info.cap; capped = true; }
    var vat = Math.round(fee * 0.1);
    var total = fee + vat;

    var kindName = kind === 'house' ? '주택' : (kind === 'officetel' ? '주거용 오피스텔' : '상가·토지 등');
    var dealName = deal === 'sale' ? '매매·교환' : (deal === 'lease' ? '전세' : '월세');

    labelEl.textContent = '중개보수 상한 · 부가세 포함 (한쪽 기준)';
    totalEl.textContent = fmt(total);
    koreanEl.textContent = toKorean(total) + ' (부가세 포함) · 공급가액 ' + fmt(fee) + '원 + 부가세 ' + fmt(vat) + '원';

    reasonEl.textContent = '(' + kindName + ' ' + dealName + ') ' + formula + ' ' + shortWon(amount) + ' × ' + pct(info.rate).replace('.0%', '%') +
      (capped ? ' → 한도액 ' + fmt(info.cap) + '원 적용' : ' = ' + fmt(fee) + '원') +
      ', 부가세 10%를 더하면 최대 ' + fmt(total) + '원입니다. 이보다 많이 요구하면 과다 청구입니다.';

    badgeEl.hidden = false;
    badgeEl.className = 'rb-badge';
    badgeEl.textContent = '✅ 이 금액을 넘게 요구하면 과다 청구 — 초과분 반환을 요구할 수 있습니다';

    // 상세 내역
    var rows = [
      ['물건 유형', kindName],
      ['거래 유형', dealName],
      [deal === 'monthly' ? '환산보증금(거래금액)' : '거래금액', fmt(amount) + '원'],
      ['상한요율 구간', info.band],
      ['상한요율', pct(info.rate).replace('.0%', '%')],
      ['한도액', info.cap > 0 ? fmt(info.cap) + '원' + (capped ? ' (적용됨)' : '') : '없음'],
      ['중개보수 (부가세 별도)', fmt(fee) + '원'],
      ['부가세 (10%)', fmt(vat) + '원'],
      ['부가세 포함 최대 금액', fmt(total) + '원']
    ];
    if (deal === 'monthly') rows.splice(3, 0, ['산정식', formula]);
    detailEl.innerHTML = rows.map(function (r) {
      return '<dt>' + r[0] + '</dt><dd>' + r[1] + '</dd>';
    }).join('');

    // 중개사 요구 금액 비교
    var quote = toNum($('#fee-quote').value);
    if (quote > 0) {
      quoteOut.hidden = false;
      if (quote > total) {
        quoteOut.className = 'rb-compare is-bad';
        quoteOut.innerHTML = '요구 금액 <b>' + fmt(quote) + '원</b>은 상한보다 <b>' + fmt(quote - total) + '원 초과</b>입니다. 상한을 넘겨 받은 중개보수는 돌려달라고 요구할 수 있습니다(공인중개사법 제32조).';
      } else {
        quoteOut.className = 'rb-compare is-ok';
        quoteOut.innerHTML = '요구 금액 <b>' + fmt(quote) + '원</b>은 상한 이내입니다. (상한까지 ' + fmt(total - quote) + '원 여유)';
      }
    } else {
      quoteOut.hidden = true;
    }
  }

  function renderFeePresets() {
    var box = $('#fee-presets');
    if (!box) return;
    box.innerHTML = (D.PRESETS && D.PRESETS.fee || []).map(function (p, i) {
      return '<button type="button" class="chip" data-preset="' + i + '" data-gc="jc_fee_preset" data-gc-title="복비 예시: ' + p.label + '">' + p.label + '</button>';
    }).join('');
    $$('[data-preset]', box).forEach(function (btn) {
      btn.addEventListener('click', function () {
        var p = D.PRESETS.fee[Number(btn.getAttribute('data-preset'))];
        if (!p) return;
        feeState.kind = p.type; feeState.deal = p.deal;
        $$('#fee-kind [data-kind]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-kind') === p.type)); });
        $$('#fee-deal [data-deal]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-deal') === p.deal)); });
        setVal($('#fee-price'), p.price);
        setVal($('#fee-deposit-lease'), p.deposit);
        setVal($('#fee-deposit'), p.deposit);
        setVal($('#fee-rent'), p.rent);
        renderFee();
      });
    });
  }

  /* ======================================================================
     2. 전세·반전세·월세 비교 & 전환율 + 갱신 5% 상한
     ====================================================================== */
  function currentCap() {
    var base = clampRate(toRate($('#cv-base-rate').value));
    return Math.min(M.capMax || 10, base + (M.capAdd || 2));
  }

  function renderConvert() {
    var baseRate = clampRate(toRate($('#cv-base-rate').value));
    var cap = currentCap();
    var capNow = $('#cv-cap-now');
    if (capNow) capNow.textContent = pct(cap).replace('.00%', '%').replace(/\.0+%/, '%');

    var jeonse = toNum($('#cv-jeonse').value);
    var loanRate = clampRate(toRate($('#cv-loan-rate').value));
    var banDep = toNum($('#cv-ban-deposit').value), banRent = toNum($('#cv-ban-rent').value);
    var wolDep = toNum($('#cv-wol-deposit').value), wolRent = toNum($('#cv-wol-rent').value);

    var cardsEl = $('#cv-cards'), warnEl = $('#cv-warn');
    if (!jeonse) {
      cardsEl.innerHTML = '<p class="cv-note">전세 보증금(시세)을 입력하면 세 가지 조건의 실질 월 부담을 비교해 드립니다.</p>';
      warnEl.hidden = true;
      return;
    }

    var opts = [];
    opts.push({ key: 'jeonse', name: '전세', deposit: jeonse, rent: 0 });
    if (banDep > 0 || banRent > 0) opts.push({ key: 'ban', name: '반전세', deposit: banDep, rent: banRent });
    if (wolRent > 0) opts.push({ key: 'wol', name: '월세', deposit: wolDep, rent: wolRent });

    var computed = opts.map(function (o) {
      var interest = o.deposit * loanRate / 100 / 12;
      var monthly = o.rent + interest;
      var convertedBase = jeonse - o.deposit;
      var rate = null, maxRent = null, overAmt = 0, over = false, convertible = false;
      if (o.rent > 0 && convertedBase > 0) {
        convertible = true;
        rate = o.rent * 12 / convertedBase * 100;
        maxRent = convertedBase * cap / 100 / 12;
        overAmt = Math.max(0, o.rent - maxRent);
        over = rate > cap + 1e-9;
      }
      return { o: o, interest: interest, monthly: monthly, convertedBase: convertedBase, rate: rate, maxRent: maxRent, over: over, overAmt: overAmt, convertible: convertible, higherDeposit: convertedBase <= 0 };
    });

    var minMonthly = Infinity;
    computed.forEach(function (c) { if (c.monthly < minMonthly) minMonthly = c.monthly; });

    cardsEl.innerHTML = computed.map(function (c) {
      var best = Math.abs(c.monthly - minMonthly) < 0.5 && computed.length > 1;
      var chip = '';
      if (c.o.rent === 0) {
        chip = '<span class="cv-chip na">월세 없음 · 이자만 부담</span>';
      } else if (c.higherDeposit) {
        chip = '<span class="cv-chip na">전세보다 보증금이 높아 전환율 계산 대상 아님</span>';
      } else if (!c.convertible) {
        chip = '<span class="cv-chip na">전환율 계산 불가</span>';
      } else if (c.over) {
        chip = '<span class="cv-chip bad">⚠️ 법정 상한 초과 · 월 ' + fmt(c.overAmt) + '원 초과</span>';
      } else {
        chip = '<span class="cv-chip ok">✓ 법정 상한 이내 (' + pct(cap).replace('.00%', '%').replace(/\.0+%/, '%') + ' 이하)</span>';
      }
      var rateLine = '';
      if (c.rate != null) {
        rateLine = '<p class="cv-line">전환율 <b>' + pct(c.rate).replace(/(\.\d)0%/, '$1%') + '</b> · 상한 내 최대 월세 <b>' + fmt(Math.floor(c.maxRent)) + '원</b></p>';
      }
      return '<div class="cv-card' + (best ? ' is-best' : '') + '">' +
        '<div class="cv-top"><span class="cv-name">' + c.o.name + '</span>' + (best ? '<span class="cv-best">실질 부담 최소</span>' : '') + '</div>' +
        '<p class="cv-big">' + fmt(Math.round(c.monthly)) + '원<small>/월</small></p>' +
        '<p class="cv-line">보증금 <b>' + shortWon(c.o.deposit) + '</b> · 월세 <b>' + fmt(c.o.rent) + '원</b></p>' +
        '<p class="cv-line">월 대출이자 <b>' + fmt(Math.round(c.interest)) + '원</b> (' + pct(loanRate).replace('.0%', '%') + ')</p>' +
        rateLine + chip +
        '</div>';
    }).join('');

    // 경고 문구
    var overs = computed.filter(function (c) { return c.over; });
    if (overs.length) {
      warnEl.hidden = false;
      warnEl.className = 'cv-warn';
      warnEl.innerHTML = '🚨 ' + overs.map(function (c) {
        return '<b>' + c.o.name + '</b> 전환율 ' + pct(c.rate).replace(/(\.\d)0%/, '$1%') + '는 법정 상한 <b>' + pct(cap).replace('.00%', '%').replace(/\.0+%/, '%') + '</b>를 넘습니다. 월 <b>' + fmt(c.overAmt) + '원</b> 초과 — 상한 내 최대 월세는 <b>' + fmt(Math.floor(c.maxRent)) + '원</b>입니다.';
      }).join('<br>') + '<br><span style="font-weight:600">초과분은 반환을 청구할 수 있습니다(주택임대차보호법 제10조의2). 단, 새 세입자와 새로 맺는 계약에는 이 상한이 적용되지 않을 수 있습니다.</span>';
    } else if (computed.some(function (c) { return c.convertible; })) {
      warnEl.hidden = false;
      warnEl.className = 'cv-warn is-ok';
      warnEl.innerHTML = '✅ 제안된 전환율이 모두 법정 상한 <b>' + pct(cap).replace('.00%', '%').replace(/\.0+%/, '%') + '</b> 이내입니다.';
    } else {
      warnEl.hidden = true;
    }
  }

  function renderRenew() {
    var out = $('#rn-out');
    var dep = toNum($('#rn-deposit').value), rent = toNum($('#rn-rent').value);
    var nd = toNum($('#rn-new-deposit').value), nr = toNum($('#rn-new-rent').value);
    if (!dep && !rent) {
      out.innerHTML = '지금 보증금·월세를 입력하면 5% 상한과 비교해 드립니다.';
      out.style.borderColor = ''; out.style.background = '';
      return;
    }
    var maxDep = Math.round(dep * 1.05), maxRent = Math.round(rent * 1.05);
    if (!nd && !nr) {
      out.innerHTML = '갱신 상한(5%)까지: 보증금 <b>' + fmt(maxDep) + '원</b>' + (dep ? ' (최대 +' + fmt(maxDep - dep) + '원)' : '') +
        (rent ? ' · 월세 <b>' + fmt(maxRent) + '원</b> (최대 +' + fmt(maxRent - rent) + '원)' : '') + '입니다.';
      out.style.borderColor = ''; out.style.background = '';
      return;
    }
    var depOver = dep > 0 && nd > maxDep + 1 ? nd - maxDep : 0;
    var rentOver = rent > 0 && nr > maxRent + 1 ? nr - maxRent : 0;
    // 지금 월세가 0인데 새 월세를 붙이는 경우도 5% 상한 위반
    if (rent === 0 && nr > 0) rentOver = nr;
    if (dep === 0 && nd > 0) depOver = nd;
    if (depOver > 0 || rentOver > 0) {
      out.style.borderColor = 'var(--bad-line)'; out.style.background = 'var(--bad-soft)';
      out.innerHTML = '⚠️ <span class="is-bad">5% 상한 초과!</span> ' +
        (depOver > 0 ? '보증금은 최대 <b>' + fmt(maxDep) + '원</b>까지인데 <b>' + fmt(depOver) + '원 초과</b>했습니다. ' : '') +
        (rentOver > 0 ? '월세는 최대 <b>' + fmt(maxRent) + '원</b>까지인데 <b>' + fmt(rentOver) + '원 초과</b>했습니다. ' : '') +
        '<br>갱신요구권을 행사한 갱신이라면 넘는 부분은 효력이 없고, 이미 냈다면 돌려달라고 청구할 수 있습니다(주택임대차보호법 제7조·제10조의2).';
    } else {
      out.style.borderColor = 'var(--ok-line)'; out.style.background = 'var(--ok-soft)';
      out.innerHTML = '✅ <span class="is-ok">5% 상한 이내입니다.</span> 보증금은 최대 <b>' + fmt(maxDep) + '원</b>' +
        (rent ? ' · 월세는 최대 <b>' + fmt(maxRent) + '원</b>' : '') + '까지 올릴 수 있습니다.';
    }
  }

  /* ======================================================================
     3. 전세 계약 안전 체크
     ====================================================================== */
  var safeState = { mode: 'market', region: 'metro', type: 'apt' };

  function renderSafe() {
    var mode = safeState.mode, region = safeState.region, type = safeState.type;
    var price = toNum($('#sf-price').value), deposit = toNum($('#sf-deposit').value);
    var senior = toNum($('#sf-senior').value), other = toNum($('#sf-other').value);
    $('#sf-price-label').textContent = mode === 'public' ? '공시가격 (공동주택가격·개별주택가격)' : '매매가(시세)';
    $('#sf-other-field').hidden = type !== 'danga';

    var levelEl = $('#sf-level'), rateEl = $('#sf-rate'), sumEl = $('#sf-summary'),
      detailEl = $('#sf-detail'), checksEl = $('#sf-checks');

    if (!price || !deposit) {
      levelEl.textContent = '—'; levelEl.className = 'sf-level';
      rateEl.textContent = '—';
      sumEl.textContent = '집값과 전세보증금을 입력하면 안전도를 판정해 드립니다.';
      detailEl.innerHTML = ''; checksEl.innerHTML = '';
      return;
    }

    var market = mode === 'public' ? Math.round(price * (M.hugPublicRatio || 1.4)) : price;
    var rate = (deposit + senior) / market * 100;
    var level, cls, summary;
    if (rate <= 80) {
      level = '안전'; cls = 'is-ok';
      summary = '전세가율이 80% 이하로 여유가 있습니다. 보증금을 돌려받지 못할 위험이 낮은 편입니다.';
    } else if (rate <= 90) {
      level = '주의'; cls = 'is-warn';
      summary = '90% 이내라 HUG 기준은 맞지만 여유가 적습니다. 시세가 내려가면 위험해질 수 있습니다.';
    } else if (rate <= 100) {
      level = '위험'; cls = 'is-bad';
      summary = '보증금 + 선순위가 집값의 90%를 넘습니다. HUG 보증 가입이 어렵고 깡통전세 위험이 있습니다.';
    } else {
      level = '매우 위험'; cls = 'is-bad';
      summary = '보증금 + 선순위가 집값을 넘습니다(깡통전세). 이 조건은 계약을 다시 생각해 보시기 바랍니다.';
    }
    levelEl.textContent = level;
    levelEl.className = 'sf-level ' + cls;
    rateEl.textContent = pct(rate).replace(/(\.\d)0%/, '$1%');
    sumEl.textContent = summary;

    var limit = Math.max(0, Math.round(market * (M.hugPriceRatio || 0.9) - senior));
    var room = limit - deposit;
    var limitDep = region === 'metro' ? M.hugLimitMetro : M.hugLimitLocal;

    var rows = [];
    if (mode === 'public') {
      rows.push(['공시가격', fmt(price) + '원']);
      rows.push(['주택가격 (공시가격 × 140%)', fmt(market) + '원']);
      rows.push(['공시가 기준 상한 (× 126%)', fmt(Math.round(price * (M.hugPublicMax || 1.26))) + '원 (보증금 + 선순위)']);
    } else {
      rows.push(['주택가격 (매매가·시세)', fmt(market) + '원']);
    }
    rows.push(['전세 보증금', fmt(deposit) + '원']);
    rows.push(['선순위 근저당 (채권최고액)', fmt(senior) + '원']);
    rows.push(['보증금 + 선순위', fmt(deposit + senior) + '원']);
    rows.push(['전세가율', pct(rate).replace(/(\.\d)0%/, '$1%') + ' <span class="' + (rate <= 80 ? 'is-ok' : 'is-bad') + '">(' + level + ')</span>']);
    rows.push(['HUG 예상 보증한도', fmt(limit) + '원']);
    rows.push([room >= 0 ? '보증금 여유' : '보증금 초과', (room >= 0 ? fmt(room) : fmt(-room)) + '원' + (room < 0 ? ' <span class="is-bad">(가입 불가)</span>' : '')]);
    if (type === 'danga') rows.push(['선순위 + 다른 세입자 보증금', fmt(senior + other) + '원']);
    detailEl.innerHTML = rows.map(function (r) { return '<dt>' + r[0] + '</dt><dd>' + r[1] + '</dd>'; }).join('');

    function item(ok, title, desc) {
      return '<li class="' + (ok ? 'ok' : 'bad') + '"><span class="ck" aria-hidden="true">' + (ok ? '✓' : '✕') + '</span><span><b>' + title + '</b>' + (desc ? '<span class="ck-desc">' + desc + '</span>' : '') + '</span></li>';
    }
    var checks = [];
    checks.push(item(deposit <= limitDep, '보증금 한도', '보증금 ' + shortWon(deposit) + (deposit <= limitDep ? ' ≤ ' : ' > ') + (region === 'metro' ? '수도권 7억 원' : '그 외 5억 원')));
    checks.push(item(deposit + senior <= market * (M.hugPriceRatio || 0.9) + 1, '보증금 + 선순위 ≤ 주택가격 × 90%', '기준 ' + fmt(Math.round(market * 0.9)) + '원 · 실제 ' + fmt(deposit + senior) + '원'));
    checks.push(item(senior <= market * (M.hugSeniorRatio || 0.6) + 1, '선순위 채권 ≤ 주택가격 × 60%', '기준 ' + fmt(Math.round(market * 0.6)) + '원 · 실제 ' + fmt(senior) + '원'));
    if (type === 'danga') {
      checks.push(item(senior + other <= market * (M.hugDangaRatio || 0.8) + 1, '단독·다가구: 선순위 + 다른 세입자 보증금 ≤ 주택가격 × 80%', '기준 ' + fmt(Math.round(market * 0.8)) + '원 · 실제 ' + fmt(senior + other) + '원'));
    } else {
      checks.push('<li class="na"><span class="ck" aria-hidden="true">–</span><span><b>단독·다가구 80% 기준</b><span class="ck-desc">단독·다가구·다중주택만 해당합니다</span></span></li>');
    }
    checksEl.innerHTML = checks.join('');
  }

  /* ======================================================================
     4. 특약 8종
     ====================================================================== */
  function renderClauses() {
    var list = $('#clause-list');
    if (!list) return;
    list.innerHTML = (D.CLAUSES || []).map(function (c, i) {
      return '<article class="clause" data-clause="' + c.id + '">' +
        '<div class="clause-top"><span class="clause-badge">' + (i + 1) + ' · ' + c.badge + '</span><h3 class="clause-title">' + c.title + '</h3></div>' +
        '<p class="clause-when">상황: ' + c.when + '</p>' +
        '<p class="clause-text" id="ct-' + c.id + '">' + c.text + '</p>' +
        '<button type="button" class="clause-copy" data-copy="' + c.id + '" data-gc="jc_copy_clause" data-gc-title="특약 복사: ' + c.title + '">📋 이 특약 복사</button>' +
        '</article>';
    }).join('');
    $$('[data-copy]', list).forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-copy');
        var c = (D.CLAUSES || []).filter(function (x) { return x.id === id; })[0];
        if (!c) return;
        copyText(c.text, '복사했습니다. 계약서 특약란에 붙여넣고 빈칸을 채우시기 바랍니다.');
        var card = btn.closest('.clause');
        if (card) { card.classList.add('is-copied'); setTimeout(function () { card.classList.remove('is-copied'); }, 1800); }
      });
    });
    var all = $('#clause-all');
    if (all) {
      all.addEventListener('click', function () {
        var txt = (D.CLAUSES || []).map(function (c, i) { return '[' + (i + 1) + '. ' + c.title + ']\n' + c.text; }).join('\n\n');
        copyText(txt, '특약 8종을 모두 복사했습니다. 필요한 것만 골라 쓰시기 바랍니다.');
      });
    }
  }

  function renderGlossary() {
    var grid = $('#glossary-grid');
    if (!grid) return;
    grid.innerHTML = (D.GLOSSARY || []).map(function (g) {
      return '<div class="gl"><dt>' + g.read + '</dt><dd>' + g.desc + '</dd></div>';
    }).join('');
  }

  /* ======================================================================
     이벤트 연결
     ====================================================================== */
  function bindSegs() {
    $$('#fee-kind [data-kind]').forEach(function (b) {
      b.addEventListener('click', function () {
        feeState.kind = b.getAttribute('data-kind');
        $$('#fee-kind [data-kind]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
        renderFee();
      });
    });
    $$('#fee-deal [data-deal]').forEach(function (b) {
      b.addEventListener('click', function () {
        feeState.deal = b.getAttribute('data-deal');
        $$('#fee-deal [data-deal]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
        renderFee();
      });
    });
    $$('#sf-mode [data-mode]').forEach(function (b) {
      b.addEventListener('click', function () {
        safeState.mode = b.getAttribute('data-mode');
        $$('#sf-mode [data-mode]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
        renderSafe();
      });
    });
    $$('#sf-region [data-region]').forEach(function (b) {
      b.addEventListener('click', function () {
        safeState.region = b.getAttribute('data-region');
        $$('#sf-region [data-region]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
        renderSafe();
      });
    });
    $$('#sf-type [data-type]').forEach(function (b) {
      b.addEventListener('click', function () {
        safeState.type = b.getAttribute('data-type');
        $$('#sf-type [data-type]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
        renderSafe();
      });
    });
  }

  function bindInputs() {
    // 숫자 입력: 쉼표 서식 + 실시간 계산
    var numInputs = $$('input.num');
    numInputs.forEach(function (el) {
      el.addEventListener('input', function () { formatNumInput(el); });
    });
    ['fee-price', 'fee-deposit-lease', 'fee-deposit', 'fee-rent', 'fee-quote'].forEach(function (id) {
      var el = document.getElementById(id); if (el) el.addEventListener('input', renderFee);
    });
    ['cv-jeonse', 'cv-ban-deposit', 'cv-ban-rent', 'cv-wol-deposit', 'cv-wol-rent'].forEach(function (id) {
      var el = document.getElementById(id); if (el) el.addEventListener('input', renderConvert);
    });
    ['cv-loan-rate', 'cv-base-rate'].forEach(function (id) {
      var el = document.getElementById(id); if (el) {
        el.addEventListener('input', function () { el.value = el.value.replace(/[^0-9.]/g, ''); renderConvert(); });
      }
    });
    ['rn-deposit', 'rn-rent', 'rn-new-deposit', 'rn-new-rent'].forEach(function (id) {
      var el = document.getElementById(id); if (el) el.addEventListener('input', renderRenew);
    });
    ['sf-price', 'sf-deposit', 'sf-senior', 'sf-other'].forEach(function (id) {
      var el = document.getElementById(id); if (el) el.addEventListener('input', renderSafe);
    });
  }

  function init() {
    bindSegs();
    bindInputs();
    renderFeePresets();
    renderClauses();
    renderGlossary();

    // 첫 화면에 보여 줄 예시 값 (사용자가 바꿀 수 있습니다)
    setVal($('#fee-price'), 500000000);
    setVal($('#cv-jeonse'), 300000000);
    setVal($('#cv-ban-deposit'), 200000000);
    setVal($('#cv-ban-rent'), 450000);
    setVal($('#cv-wol-deposit'), 50000000);
    setVal($('#cv-wol-rent'), 1000000);
    setVal($('#sf-price'), 400000000);
    setVal($('#sf-deposit'), 300000000);
    setVal($('#sf-senior'), 0);

    renderFee();
    renderConvert();
    renderRenew();
    renderSafe();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
