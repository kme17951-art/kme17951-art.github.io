/* ==========================================================================
   📐 평수·마트 가성비 1초 계산기 — 번제로 (번거로움 ZERO)
   - 1평 = 3.305785㎡ (정확히 400/121㎡), 1㎡ = 0.3025평
   - 단가 비교: g·kg → 100g당 / mL·L → 100mL당 / 개 → 1개당 / 매 → 1매당 / m → 1m당
   - 할인: 정가 → 기본 할인 → 추가 쿠폰 → 적립·카드 청구할인 순서로 차례로 적용
   - 저장: localStorage 'bunzero.unitPrice.v1' (이 기기에만, 서버 전송 0)
   ========================================================================== */
(function () {
  'use strict';

  var STORE_KEY = 'bunzero.unitPrice.v1';
  var PYEONG_M2 = 3.305785;

  /* ---------- 단위 정의 ---------- */
  var UNITS = {
    g:     { label: 'g',  base: 'g',     factor: 1,    perLabel: '100g당',  per: 100, perShort: '100g' },
    kg:    { label: 'kg', base: 'g',     factor: 1000, perLabel: '100g당',  per: 100, perShort: '100g' },
    ml:    { label: 'mL', base: 'ml',    factor: 1,    perLabel: '100mL당', per: 100, perShort: '100mL' },
    L:     { label: 'L',  base: 'ml',    factor: 1000, perLabel: '100mL당', per: 100, perShort: '100mL' },
    ea:    { label: '개', base: 'ea',    factor: 1,    perLabel: '1개당',   per: 1,   perShort: '1개' },
    sheet: { label: '매', base: 'sheet', factor: 1,    perLabel: '1매당',   per: 1,   perShort: '1매' },
    m:     { label: 'm',  base: 'm',     factor: 1,    perLabel: '1m당',    per: 1,   perShort: '1m' }
  };
  var UNIT_ORDER = ['g', 'kg', 'ml', 'L', 'ea', 'sheet', 'm'];

  /* ---------- 빠른 예시 ---------- */
  var EXAMPLES_UNIT = {
    water: {
      name: '생수',
      products: [
        { price: 2100, qty: 2,    unit: 'L' },
        { price: 1290, qty: 2,    unit: 'L' },
        { price: 980,  qty: 2,    unit: 'L' }
      ]
    },
    detergent: {
      name: '세제',
      products: [
        { price: 21900, qty: 3.2, unit: 'kg' },
        { price: 14900, qty: 2.4, unit: 'kg' },
        { price: 9900,  qty: 1.5, unit: 'kg' }
      ]
    },
    tissue: {
      name: '두루마리 휴지',
      products: [
        { price: 27900, qty: 3000, unit: 'sheet' },
        { price: 24000, qty: 2400, unit: 'sheet' },
        { price: 16800, qty: 2160, unit: 'sheet' }
      ]
    }
  };

  var EXAMPLES_DISC = {
    default: { price: 59000, basic: 20, coupon: 10, extra: 5 },
    big:     { price: 99000, basic: 30, coupon: 5,  extra: 0 },
    half:    { price: 32000, basic: 50, coupon: 10, extra: 0 }
  };

  /* ---------- 도우미 ---------- */
  function $(id) { return document.getElementById(id); }
  function $$(sel) { return Array.prototype.slice.call(document.querySelectorAll(sel)); }
  function clamp(n, a, b) { return Math.max(a, Math.min(b, n)); }

  function parseNum(v, max) {
    var s = String(v == null ? '' : v).replace(/,/g, '').replace(/[^\d.]/g, '');
    if (!s || s === '.') return 0;
    var n = parseFloat(s);
    if (!isFinite(n) || n < 0) return 0;
    return Math.min(Math.round(n * 10000) / 10000, max || 1000000000000);
  }
  function parsePct(v) { return clamp(parseNum(v, 100), 0, 100); }

  function fmt(n) {
    n = Math.round(Number(n) || 0);
    return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }
  function fmtFixed(n, d) {
    if (!isFinite(n)) n = 0;
    var p = Math.pow(10, d);
    var r = Math.round(n * p) / p;
    var parts = r.toFixed(d).split('.');
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return parts.length > 1 ? parts[0] + '.' + parts[1] : parts[0];
  }
  function fmtUnitPrice(n) {
    if (!isFinite(n) || n <= 0) return '0';
    var d = n >= 1000 ? 0 : (n >= 100 ? 1 : (n >= 1 ? 2 : 3));
    var p = Math.pow(10, d);
    var s = (Math.round(n * p) / p).toFixed(d);
    if (s.indexOf('.') >= 0) s = s.replace(/0+$/, '').replace(/\.$/, '');
    var parts = s.split('.');
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return parts.join('.');
  }
  function fmtQty(n) {
    if (!isFinite(n) || n <= 0) return '0';
    var r = Math.round(n * 1000) / 1000;
    var parts = String(r).split('.');
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return parts.join('.');
  }
  function fmtPct(n) {
    var r = Math.round((Number(n) || 0) * 100) / 100;
    var s = r.toFixed(2);
    if (s.indexOf('.') >= 0) s = s.replace(/0+$/, '').replace(/\.$/, '');
    return s;
  }
  function fmtPriceInput(n) { return n > 0 ? fmt(n) : ''; }
  function fmtNumInput(n) {
    if (!(n > 0)) return '';
    return fmtQty(n);
  }

  var toastTimer = null;
  function toast(msg) {
    var el = $('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('is-show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('is-show'); }, 2600);
  }
  function copyText(text, okMsg) {
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.select();
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      document.body.removeChild(ta);
      toast(ok ? (okMsg || '복사했습니다.') : '복사가 되지 않았습니다. 길게 눌러 복사하시기 바랍니다.');
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { toast(okMsg || '복사했습니다.'); }, fallback);
    } else fallback();
  }

  /* ---------- 상태 · 기본값 ---------- */
  function cloneProducts(arr) {
    return arr.map(function (p) { return { price: p.price, qty: p.qty, unit: p.unit }; });
  }
  function defaultState() {
    return {
      area: { dir: 'm2', val: 84 },
      unit: { products: cloneProducts(EXAMPLES_UNIT.water.products) },
      disc: { price: 59000, basic: 20, coupon: 10, extra: 5 }
    };
  }
  var S = defaultState();

  function save() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(S)); } catch (e) { /* 저장소 막힘 무시 */ }
  }
  function load() {
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (!raw) return;
      var o = JSON.parse(raw);
      if (!o || typeof o !== 'object') return;
      var d = defaultState();
      if (o.area && typeof o.area === 'object') {
        if (o.area.dir === 'm2' || o.area.dir === 'pyeong') d.area.dir = o.area.dir;
        if (typeof o.area.val === 'number' && isFinite(o.area.val) && o.area.val >= 0) d.area.val = Math.min(Math.round(o.area.val * 10000) / 10000, 1000000000);
      }
      if (o.unit && Array.isArray(o.unit.products) && o.unit.products.length === 3) {
        var ok = true;
        var pr = o.unit.products.map(function (p) {
          var price = (p && typeof p.price === 'number' && isFinite(p.price) && p.price >= 0) ? Math.min(Math.round(p.price * 100) / 100, 1000000000000) : 0;
          var qty = (p && typeof p.qty === 'number' && isFinite(p.qty) && p.qty >= 0) ? Math.min(Math.round(p.qty * 1000) / 1000, 1000000000) : 0;
          var unit = (p && UNITS[p.unit]) ? p.unit : 'g';
          if (!p || typeof p.price !== 'number' || typeof p.qty !== 'number' || !UNITS[p.unit]) ok = false;
          return { price: price, qty: qty, unit: unit };
        });
        if (ok) d.unit.products = pr;
      }
      if (o.disc && typeof o.disc === 'object') {
        if (typeof o.disc.price === 'number' && isFinite(o.disc.price) && o.disc.price >= 0) d.disc.price = Math.min(Math.round(o.disc.price), 1000000000000);
        ['basic', 'coupon', 'extra'].forEach(function (k) {
          if (typeof o.disc[k] === 'number' && isFinite(o.disc[k]) && o.disc[k] >= 0) d.disc[k] = clamp(Math.round(o.disc[k] * 100) / 100, 0, 100);
        });
      }
      S = d;
    } catch (e) { /* 손상된 저장값은 기본값으로 */ }
  }

  /* ==========================================================================
     1) 📐 평수 ↔ ㎡ 변환
     ========================================================================== */
  var lastCopyArea = '';

  function renderArea() {
    var dir = S.area.dir === 'pyeong' ? 'pyeong' : 'm2';
    var v = S.area.val;
    var outVal, outUnit, title, sub, line, resLabel, hint, unitTxt;

    if (dir === 'm2') {
      var py = v / PYEONG_M2;
      resLabel = fmtQty(v) + '㎡를 평으로';
      outVal = fmtFixed(py, 2);
      outUnit = '평';
      title = '제곱미터(㎡)를 평으로 바꾼 결과입니다';
      sub = fmtQty(v) + '㎡ = ' + fmtFixed(py, 4) + '평';
      line = '계산식: ' + fmtFixed(v, 2) + '㎡ ÷ 3.305785 = ' + fmtFixed(py, 4) + '평 · 1㎡ = 0.3025평';
      hint = '제곱미터(㎡)를 입력하시면 평으로 바로 바꿉니다';
      unitTxt = '㎡';
    } else {
      var m2 = v * PYEONG_M2;
      resLabel = fmtQty(v) + '평을 ㎡로';
      outVal = fmtFixed(m2, 2);
      outUnit = '㎡';
      title = '평을 제곱미터(㎡)로 바꾼 결과입니다';
      sub = fmtQty(v) + '평 = ' + fmtFixed(m2, 4) + '㎡';
      line = '계산식: ' + fmtFixed(v, 2) + '평 × 3.305785 = ' + fmtFixed(m2, 4) + '㎡ · 1평 = 3.305785㎡';
      hint = '평을 입력하시면 제곱미터(㎡)로 바로 바꿉니다';
      unitTxt = '평';
    }

    if ($('area-res-label')) $('area-res-label').textContent = resLabel;
    if ($('area-res-title')) $('area-res-title').textContent = title;
    if ($('area-res-amount')) $('area-res-amount').innerHTML = outVal + '<small>' + outUnit + '</small>';
    if ($('area-res-sub')) $('area-res-sub').textContent = sub;
    if ($('area-res-line')) $('area-res-line').textContent = line;
    if ($('area-hint')) $('area-hint').textContent = hint;
    if ($('area-unit')) $('area-unit').textContent = unitTxt;
    if ($('in-area')) $('in-area').setAttribute('aria-label', '면적 (' + (dir === 'm2' ? '제곱미터' : '평') + ')');

    $$('[data-area-dir]').forEach(function (b) {
      b.setAttribute('aria-pressed', b.getAttribute('data-area-dir') === dir ? 'true' : 'false');
    });
    $$('[data-area-preset]').forEach(function (b) {
      var on = dir === 'm2' && Math.abs(Number(b.getAttribute('data-area-preset')) - v) < 0.0001;
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });

    lastCopyArea = '📐 ' + sub + ' (' + line + ')';
  }

  function syncAreaInput() {
    var el = $('in-area');
    if (!el) return;
    el.value = S.area.val > 0 ? fmtQty(S.area.val) : '';
  }

  /* ==========================================================================
     2) 🛒 마트·쿠팡 단가 비교
     ========================================================================== */
  var NAMES = ['A', 'B', 'C'];
  var lastCopyUnit = '';

  function unitProductInfo(p) {
    var u = UNITS[p.unit] || UNITS.g;
    if (!(p.price > 0) || !(p.qty > 0)) return null;
    var baseQty = p.qty * u.factor;
    if (!(baseQty > 0)) return null;
    var perBase = p.price / baseQty;
    return {
      price: p.price,
      qty: p.qty,
      unitKey: p.unit,
      u: u,
      baseQty: baseQty,
      perBase: perBase,
      unitPrice: perBase * u.per
    };
  }

  function buildUnitCards() {
    var box = $('unit-products');
    if (!box) return;
    var html = '';
    for (var i = 0; i < 3; i++) {
      var opts = UNIT_ORDER.map(function (k) {
        return '<option value="' + k + '">' + UNITS[k].label + '</option>';
      }).join('');
      html +=
        '<div class="up-card" id="up-card-' + i + '">' +
          '<div class="up-head">' +
            '<span class="up-badge" aria-hidden="true">' + NAMES[i] + '</span>' +
            '<span class="up-name">상품 ' + NAMES[i] + '</span>' +
            '<span class="up-win" id="up-win-' + i + '" hidden>🏆 가장 저렴 <em id="up-save-' + i + '"></em></span>' +
          '</div>' +
          '<div class="up-fields">' +
            '<div class="up-field">' +
              '<label for="up-price-' + i + '">가격 (원)</label>' +
              '<div class="amt-input-wrap"><input type="text" id="up-price-' + i + '" inputmode="decimal" autocomplete="off" data-up-field="price" data-up-idx="' + i + '" aria-label="상품 ' + NAMES[i] + ' 가격 (원)"><span class="won">원</span></div>' +
            '</div>' +
            '<div class="up-field">' +
              '<label for="up-qty-' + i + '">용량·수량</label>' +
              '<div class="up-qty-wrap">' +
                '<input type="text" id="up-qty-' + i + '" inputmode="decimal" autocomplete="off" data-up-field="qty" data-up-idx="' + i + '" aria-label="상품 ' + NAMES[i] + ' 용량 또는 수량">' +
                '<select id="up-unit-' + i + '" data-up-field="unit" data-up-idx="' + i + '" aria-label="상품 ' + NAMES[i] + ' 단위">' + opts + '</select>' +
              '</div>' +
            '</div>' +
          '</div>' +
          '<p class="up-out is-muted" id="up-out-' + i + '" aria-live="polite">가격과 용량을 입력하시면 단가가 계산됩니다.</p>' +
        '</div>';
    }
    box.innerHTML = html;
  }

  function syncUnitInputs() {
    S.unit.products.forEach(function (p, i) {
      var pe = $('up-price-' + i), qe = $('up-qty-' + i), ue = $('up-unit-' + i);
      if (pe) pe.value = fmtPriceInput(p.price);
      if (qe) qe.value = fmtNumInput(p.qty);
      if (ue && UNITS[p.unit]) ue.value = p.unit;
    });
  }

  function renderUnit() {
    var infos = S.unit.products.map(unitProductInfo);
    var filled = [];
    infos.forEach(function (inf, i) { if (inf) { inf.idx = i; filled.push(inf); } });

    // 같은 기준 단위(g·ml·개·매·m)끼리 묶어, 상품이 가장 많은 그룹을 비교 대상으로 삼는다.
    var groups = {};
    filled.forEach(function (inf) {
      var g = inf.u.base;
      (groups[g] = groups[g] || []).push(inf);
    });
    var cmpBase = null;
    Object.keys(groups).forEach(function (g) {
      if (cmpBase === null || groups[g].length > groups[cmpBase].length) cmpBase = g;
    });
    var cmp = (cmpBase && groups[cmpBase].length >= 2) ? groups[cmpBase] : [];
    var minInf = null, maxInf = null;
    cmp.forEach(function (inf) {
      if (!minInf || inf.unitPrice < minInf.unitPrice) minInf = inf;
      if (!maxInf || inf.unitPrice > maxInf.unitPrice) maxInf = inf;
    });

    // 카드별 결과
    infos.forEach(function (inf, i) {
      var card = $('up-card-' + i), out = $('up-out-' + i), win = $('up-win-' + i), saveEl = $('up-save-' + i);
      if (!card || !out) return;
      card.classList.remove('is-win', 'is-empty');
      if (win) win.hidden = true;
      if (!inf) {
        card.classList.add('is-empty');
        out.className = 'up-out is-muted';
        out.textContent = '가격과 용량을 입력하시면 단가가 계산됩니다.';
        return;
      }
      var isCmp = cmp.indexOf(inf) >= 0;
      out.className = 'up-out' + (isCmp ? '' : ' is-off');
      var line1 = inf.u.perLabel + ' ' + fmtUnitPrice(inf.unitPrice) + '원';
      var line2;
      if (isCmp) {
        if (inf === minInf) {
          card.classList.add('is-win');
          if (win) win.hidden = false;
          var pct = (maxInf && maxInf.unitPrice > minInf.unitPrice) ? Math.round((1 - minInf.unitPrice / maxInf.unitPrice) * 100) : 0;
          if (saveEl) saveEl.textContent = (maxInf && maxInf.unitPrice > minInf.unitPrice) ? '(' + pct + '% 절약)' : '(동일 단가)';
          line2 = '가장 저렴합니다';
        } else {
          var diff = minInf.unitPrice > 0 ? Math.round((inf.unitPrice / minInf.unitPrice - 1) * 100) : 0;
          line2 = diff > 0 ? '1등(상품 ' + NAMES[minInf.idx] + ')보다 ' + diff + '% 비쌉니다' : '1등(상품 ' + NAMES[minInf.idx] + ')과 같은 단가입니다';
        }
      } else {
        line2 = '단위가 달라 비교에서 빠집니다';
      }
      out.innerHTML = line1 + '<small>' + line2 + '</small>';
    });

    // 결과 히어로
    var hero = $('unit-hero');
    if (hero) hero.classList.remove('is-caution');
    if (cmp.length >= 2) {
      var u = minInf.u;
      var pctAll = maxInf.unitPrice > minInf.unitPrice ? Math.round((1 - minInf.unitPrice / maxInf.unitPrice) * 100) : 0;
      if ($('unit-res-label')) $('unit-res-label').textContent = '단가 비교 결과 · ' + u.perLabel;
      if ($('unit-res-title')) $('unit-res-title').textContent = '가장 저렴한 상품은 ' + NAMES[minInf.idx] + '입니다';
      if ($('unit-res-amount')) $('unit-res-amount').innerHTML = fmtUnitPrice(minInf.unitPrice) + '원<small>/ ' + u.perShort + '</small>';
      if ($('unit-res-sub')) $('unit-res-sub').textContent = '상품 ' + NAMES[minInf.idx] + ' · 최고가(상품 ' + NAMES[maxInf.idx] + ') 대비 ' + (maxInf.unitPrice > minInf.unitPrice ? pctAll + '% 절약' : '같은 단가');
      var lines = cmp.map(function (inf) { return NAMES[inf.idx] + ' ' + fmtUnitPrice(inf.unitPrice) + '원'; }).join(' · ');
      if ($('unit-res-line')) $('unit-res-line').textContent = lines + ' (' + u.perLabel + ') · 총 ' + u.label + ' 기준으로 환산한 단가입니다';
      lastCopyUnit = '🛒 단가 비교 — ' + S.unit.products.map(function (p, i) {
        var inf = infos[i];
        return inf ? NAMES[i] + ' ' + inf.u.perLabel + ' ' + fmtUnitPrice(inf.unitPrice) + '원' : NAMES[i] + ' 미입력';
      }).join(' / ') + ' → 가장 저렴: 상품 ' + NAMES[minInf.idx] + ' (' + u.perLabel + ' ' + fmtUnitPrice(minInf.unitPrice) + '원' + (maxInf.unitPrice > minInf.unitPrice ? ', 최고가 대비 ' + pctAll + '% 절약' : '') + ')';
    } else if (filled.length >= 2) {
      if (hero) hero.classList.add('is-caution');
      if ($('unit-res-label')) $('unit-res-label').textContent = '단가 비교 불가';
      if ($('unit-res-title')) $('unit-res-title').textContent = '단위가 서로 달라 나란히 비교할 수 없습니다';
      if ($('unit-res-amount')) $('unit-res-amount').innerHTML = '—<small></small>';
      if ($('unit-res-sub')) $('unit-res-sub').textContent = '무게(g·kg) · 부피(mL·L) · 개수(개·매) · 길이(m) 중 같은 종류의 단위로 맞춰 입력하시기 바랍니다';
      if ($('unit-res-line')) $('unit-res-line').textContent = '단위가 다르면 단가를 같은 기준으로 환산할 수 없으므로 1등 배지를 표시하지 않습니다.';
      lastCopyUnit = '🛒 단가 비교 — 단위가 서로 달라 단가를 비교할 수 없습니다.';
    } else if (filled.length === 1) {
      var only = filled[0];
      if ($('unit-res-label')) $('unit-res-label').textContent = '단가 계산 결과 · ' + only.u.perLabel;
      if ($('unit-res-title')) $('unit-res-title').textContent = '상품 ' + NAMES[only.idx] + '의 단가입니다';
      if ($('unit-res-amount')) $('unit-res-amount').innerHTML = fmtUnitPrice(only.unitPrice) + '원<small>/ ' + only.u.perShort + '</small>';
      if ($('unit-res-sub')) $('unit-res-sub').textContent = '상품을 하나 더 입력하시면 가장 저렴한 상품을 비교합니다';
      if ($('unit-res-line')) $('unit-res-line').textContent = fmt(only.price) + '원 ÷ ' + fmtQty(only.qty) + only.u.label + ' 기준입니다';
      lastCopyUnit = '🛒 상품 ' + NAMES[only.idx] + ' ' + only.u.perLabel + ' ' + fmtUnitPrice(only.unitPrice) + '원';
    } else {
      if ($('unit-res-label')) $('unit-res-label').textContent = '단가 비교 결과';
      if ($('unit-res-title')) $('unit-res-title').textContent = '가격과 용량을 입력하시면 단가를 비교합니다';
      if ($('unit-res-amount')) $('unit-res-amount').innerHTML = '—<small></small>';
      if ($('unit-res-sub')) $('unit-res-sub').textContent = '상품은 최대 3개까지 입력할 수 있으며, 2개 이상 입력하시면 가장 저렴한 상품에 1등 배지가 붙습니다';
      if ($('unit-res-line')) $('unit-res-line').textContent = '빠른 예시 버튼(생수·세제·두루마리 휴지)으로 바로 확인할 수 있습니다.';
      lastCopyUnit = '';
    }

    // 상품별 단가 목록
    var ranks = $('unit-ranks');
    if (ranks) {
      if (!filled.length) {
        ranks.innerHTML = '';
      } else {
        var html = '<div class="bd-title">상품별 단가</div>';
        S.unit.products.forEach(function (p, i) {
          var inf = infos[i];
          if (!inf) {
            html += '<div class="bd-row"><div class="bd-l"><b>상품 ' + NAMES[i] + '</b><em>입력 없음</em></div><b>—</b></div>';
          } else {
            var pick = cmp.indexOf(inf) >= 0 && inf === minInf;
            html += '<div class="bd-row' + (pick ? ' is-pick' : '') + '">' +
              '<div class="bd-l"><b>상품 ' + NAMES[i] + (pick ? ' · 가장 저렴' : '') + '</b>' +
              '<em>' + fmt(inf.price) + '원 ÷ ' + fmtQty(inf.qty) + inf.u.label + ' = ' + inf.u.perLabel + ' ' + fmtUnitPrice(inf.unitPrice) + '원</em></div>' +
              '<b>' + inf.u.perLabel + ' ' + fmtUnitPrice(inf.unitPrice) + '원</b></div>';
          }
        });
        ranks.innerHTML = html;
      }
    }
  }

  /* ==========================================================================
     3) 🏷️ 할인율·중복쿠폰 최종가
     ========================================================================== */
  var lastCopyDisc = '';

  function renderDiscount() {
    var p0 = Math.round(clamp(S.disc.price, 0, 1000000000000));
    var b = clamp(S.disc.basic, 0, 100) / 100;
    var c = clamp(S.disc.coupon, 0, 100) / 100;
    var e = clamp(S.disc.extra, 0, 100) / 100;

    var s1 = Math.round(p0 * b); var p1 = p0 - s1;
    var s2 = Math.round(p1 * c); var p2 = p1 - s2;
    var s3 = Math.round(p2 * e); var p3 = p2 - s3;
    var totalSave = p0 - p3;
    var realRate = p0 > 0 ? (totalSave / p0 * 100) : 0;

    if ($('disc-res-label')) $('disc-res-label').textContent = '할인 적용 결과 · 실질 할인율 ' + fmtFixed(realRate, 1) + '%';
    if ($('disc-res-title')) $('disc-res-title').textContent = '적립·카드 청구할인까지 반영한 최종 결제금액입니다';
    if ($('disc-res-amount')) $('disc-res-amount').innerHTML = fmt(p3) + '<small>원</small>';
    if ($('disc-res-sub')) $('disc-res-sub').textContent = '정가 ' + fmt(p0) + '원 → 최종 ' + fmt(p3) + '원 · 총 ' + fmt(totalSave) + '원 절약 (실질 할인율 ' + fmtFixed(realRate, 1) + '%)';
    if ($('disc-res-line')) {
      $('disc-res-line').textContent = '기본 할인 ' + fmtPct(S.disc.basic) + '% → 추가 쿠폰 ' + fmtPct(S.disc.coupon) + '% → 적립·카드 청구할인 ' + fmtPct(S.disc.extra) + '% 순서로 적용했습니다.' +
        (p2 !== p3 ? ' 쿠폰까지 적용한 결제 예정 금액은 ' + fmt(p2) + '원입니다.' : '');
    }

    var bd = $('disc-bd');
    if (bd) {
      bd.innerHTML =
        '<div class="bd-title">단계별 계산</div>' +
        '<div class="bd-row"><div class="bd-l"><b>정가</b><em>할인 전 판매가격</em></div><b>' + fmt(p0) + '원</b></div>' +
        '<div class="bd-row is-minus"><div class="bd-l"><b>기본 할인 ' + fmtPct(S.disc.basic) + '%</b><em>정가 ' + fmt(p0) + '원의 ' + fmtPct(S.disc.basic) + '%</em></div><b>−' + fmt(s1) + '원</b></div>' +
        '<div class="bd-row"><div class="bd-l"><b>기본 할인 후 금액</b><em>1차 할인 적용가</em></div><b>' + fmt(p1) + '원</b></div>' +
        '<div class="bd-row is-minus"><div class="bd-l"><b>추가 쿠폰 ' + fmtPct(S.disc.coupon) + '%</b><em>' + fmt(p1) + '원의 ' + fmtPct(S.disc.coupon) + '% · 앞 단계 금액에 적용</em></div><b>−' + fmt(s2) + '원</b></div>' +
        '<div class="bd-row"><div class="bd-l"><b>쿠폰 적용 후 결제 예정 금액</b><em>장바구니에서 내는 금액</em></div><b>' + fmt(p2) + '원</b></div>' +
        '<div class="bd-row is-minus"><div class="bd-l"><b>적립·카드 청구할인 ' + fmtPct(S.disc.extra) + '%</b><em>' + fmt(p2) + '원의 ' + fmtPct(S.disc.extra) + '%</em></div><b>−' + fmt(s3) + '원</b></div>' +
        '<div class="bd-row is-total"><div class="bd-l"><b>최종 결제금액 (실부담)</b><em>적립·카드 청구할인까지 반영</em></div><b>' + fmt(p3) + '원</b></div>' +
        '<div class="bd-row"><div class="bd-l"><b>총 절약액</b><em>정가 − 최종 결제금액</em></div><b>' + fmt(totalSave) + '원</b></div>' +
        '<div class="bd-row"><div class="bd-l"><b>실질 할인율</b><em>총 절약액 ÷ 정가 × 100</em></div><b>' + fmtFixed(realRate, 1) + '%</b></div>';
    }

    lastCopyDisc = '🏷️ 할인 계산 — 정가 ' + fmt(p0) + '원 · 기본 ' + fmtPct(S.disc.basic) + '% · 쿠폰 ' + fmtPct(S.disc.coupon) + '% · 적립·카드 ' + fmtPct(S.disc.extra) + '% → 최종 결제금액 ' + fmt(p3) + '원 (총 ' + fmt(totalSave) + '원 절약, 실질 할인율 ' + fmtFixed(realRate, 1) + '%)';
  }

  function syncDiscInputs() {
    if ($('in-price')) $('in-price').value = fmtPriceInput(S.disc.price);
    if ($('in-basic')) $('in-basic').value = S.disc.basic > 0 ? fmtPct(S.disc.basic) : '';
    if ($('in-coupon')) $('in-coupon').value = S.disc.coupon > 0 ? fmtPct(S.disc.coupon) : '';
    if ($('in-extra')) $('in-extra').value = S.disc.extra > 0 ? fmtPct(S.disc.extra) : '';
  }

  /* ==========================================================================
     탭 전환 · 이벤트
     ========================================================================== */
  var tabs = $$('.mode-tab');

  function showTab(name, focus) {
    var valid = tabs.some(function (t) { return t.getAttribute('data-tab') === name; });
    if (!valid) name = 'area';
    tabs.forEach(function (t) {
      var on = t.getAttribute('data-tab') === name;
      t.setAttribute('aria-selected', on ? 'true' : 'false');
      t.setAttribute('tabindex', on ? '0' : '-1');
      var panel = $('panel-' + t.getAttribute('data-tab'));
      if (panel) {
        if (on) panel.removeAttribute('hidden'); else panel.setAttribute('hidden', '');
      }
    });
    if (focus) {
      var cur = tabs.filter(function (t) { return t.getAttribute('data-tab') === name; })[0];
      if (cur) cur.focus();
    }
    try {
      if (history.replaceState) history.replaceState(null, '', name === 'area' ? location.pathname + location.search : '#' + name);
    } catch (e) { /* 무시 */ }
  }
  function tabFromUrl() {
    var h = (location.hash || '').replace('#', '');
    return (h === 'unit' || h === 'discount' || h === 'guide' || h === 'area') ? h : 'area';
  }

  function bindAll() {
    tabs.forEach(function (t, i) {
      t.addEventListener('click', function () { showTab(t.getAttribute('data-tab'), true); });
      t.addEventListener('keydown', function (e) {
        var next = -1;
        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = (i + 1) % tabs.length;
        else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = (i - 1 + tabs.length) % tabs.length;
        else if (e.key === 'Home') next = 0;
        else if (e.key === 'End') next = tabs.length - 1;
        if (next < 0) return;
        e.preventDefault();
        showTab(tabs[next].getAttribute('data-tab'), true);
      });
    });

    // 탭 1 — 평수
    var inArea = $('in-area');
    if (inArea) {
      inArea.addEventListener('input', function () {
        S.area.val = parseNum(inArea.value, 1000000000);
        save();
        renderArea();
      });
      inArea.addEventListener('blur', function () {
        save();
        syncAreaInput();
      });
    }

    // 탭 2 — 단가 비교 (카드 입력은 위임으로 처리)
    var unitBox = $('unit-products');
    if (unitBox) {
      unitBox.addEventListener('input', function (e) {
        var t = e.target;
        if (!t || !t.getAttribute) return;
        var field = t.getAttribute('data-up-field');
        var idx = Number(t.getAttribute('data-up-idx'));
        if (!S.unit.products[idx] || field === 'unit') return;
        if (field === 'price') S.unit.products[idx].price = parseNum(t.value, 1000000000000);
        else if (field === 'qty') S.unit.products[idx].qty = parseNum(t.value, 1000000000);
        save();
        renderUnit();
      });
      unitBox.addEventListener('change', function (e) {
        var t = e.target;
        if (!t || !t.getAttribute) return;
        if (t.getAttribute('data-up-field') === 'unit') {
          var idx = Number(t.getAttribute('data-up-idx'));
          if (S.unit.products[idx] && UNITS[t.value]) {
            S.unit.products[idx].unit = t.value;
            save();
            renderUnit();
          }
        }
      });
      unitBox.addEventListener('focusout', function (e) {
        var t = e.target;
        if (!t || !t.getAttribute) return;
        var field = t.getAttribute('data-up-field');
        var idx = Number(t.getAttribute('data-up-idx'));
        if (!S.unit.products[idx]) return;
        if (field === 'price') t.value = fmtPriceInput(S.unit.products[idx].price);
        else if (field === 'qty') t.value = fmtNumInput(S.unit.products[idx].qty);
      });
    }

    // 탭 3 — 할인
    [['in-price', 'price'], ['in-basic', 'basic'], ['in-coupon', 'coupon'], ['in-extra', 'extra']].forEach(function (pair) {
      var el = $(pair[0]), key = pair[1];
      if (!el) return;
      el.addEventListener('input', function () {
        if (key === 'price') S.disc.price = Math.round(parseNum(el.value, 1000000000000));
        else S.disc[key] = parsePct(el.value);
        save();
        renderDiscount();
      });
      el.addEventListener('blur', function () {
        if (key === 'price') el.value = fmtPriceInput(S.disc.price);
        else el.value = S.disc[key] > 0 ? fmtPct(S.disc[key]) : '';
        save();
        renderDiscount();
      });
    });

    // 클릭 위임 (탭 이동 버튼·예시·복사·초기화)
    document.addEventListener('click', function (e) {
      var t = e.target && e.target.closest ? e.target.closest('button') : null;
      if (!t) return;

      if (t.hasAttribute('data-area-dir')) {
        S.area.dir = t.getAttribute('data-area-dir') === 'pyeong' ? 'pyeong' : 'm2';
        save(); renderArea();
        return;
      }
      if (t.hasAttribute('data-area-preset')) {
        S.area.dir = 'm2';
        S.area.val = parseNum(t.getAttribute('data-area-preset'), 1000000000);
        save(); syncAreaInput(); renderArea();
        return;
      }
      if (t.hasAttribute('data-unit-example')) {
        var key = t.getAttribute('data-unit-example');
        var ex = EXAMPLES_UNIT[key];
        if (ex) {
          S.unit.products = cloneProducts(ex.products);
          save(); syncUnitInputs(); renderUnit();
          toast(ex.name + ' 비교 예시를 불러왔습니다.');
        }
        return;
      }
      if (t.hasAttribute('data-disc-example')) {
        var dkey = t.getAttribute('data-disc-example');
        var dex = EXAMPLES_DISC[dkey];
        if (dex) {
          S.disc = { price: dex.price, basic: dex.basic, coupon: dex.coupon, extra: dex.extra };
          save(); syncDiscInputs(); renderDiscount();
          toast('할인 예시를 불러왔습니다.');
        }
        return;
      }
      if (t.id === 'area-copy') { copyText(lastCopyArea || '—', '변환 결과를 복사했습니다.'); return; }
      if (t.id === 'unit-copy') { copyText(lastCopyUnit || '—', '단가 비교 결과를 복사했습니다.'); return; }
      if (t.id === 'disc-copy') { copyText(lastCopyDisc || '—', '할인 계산 결과를 복사했습니다.'); return; }

      if (t.id === 'area-reset') {
        S.area = { dir: 'm2', val: 84 };
        save(); syncAreaInput(); renderArea();
        toast('예시 값(84㎡)으로 되돌렸습니다.');
        return;
      }
      if (t.id === 'unit-reset') {
        S.unit.products = cloneProducts(EXAMPLES_UNIT.water.products);
        save(); syncUnitInputs(); renderUnit();
        toast('생수 비교 예시로 되돌렸습니다.');
        return;
      }
      if (t.id === 'disc-reset') {
        S.disc = { price: 59000, basic: 20, coupon: 10, extra: 5 };
        save(); syncDiscInputs(); renderDiscount();
        toast('예시 값으로 되돌렸습니다.');
        return;
      }
    });
  }

  function init() {
    load();
    buildUnitCards();
    bindAll();
    syncAreaInput();
    syncUnitInputs();
    syncDiscInputs();
    renderArea();
    renderUnit();
    renderDiscount();
    showTab(tabFromUrl(), false);
    window.addEventListener('hashchange', function () { showTab(tabFromUrl(), false); });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
