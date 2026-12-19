/* ==========================================================================
   ✈️ 해외직구 관부가세·총액 계산기 — 번제로 (번거로움 ZERO)
   2026 관세청 기준 · 모든 계산은 브라우저 안에서만 (서버 전송 0)
   - 저장: localStorage 'bunzero.customsTax.v1' (이 기기에만)
   - 근거: 관세법 제30조·제40조·제94조, 시행규칙 제45조·제48조, 시행령 제37조
           수입통관 사무처리에 관한 고시 제67조·제68조·별표 11
           부가가치세법 제29조·제30조, 개별소비세법 제1조·시행령 제4조
           교육세법 제5조, 농어촌특별세법 제3조
   ========================================================================== */
(function () {
  'use strict';

  var STORE_KEY = 'bunzero.customsTax.v1';

  /* ---------- 품목별 대표 관세율 (2026-12-19 확인) ---------- */
  var ITEMS = {
    clothes:    { name: '의류·속옷·양말', rate: 13, list: true,
                  hint: '관세 13% · 목록통관 대상 — 미국발 $200 / 그 외 $150 이하까지 면세. 같은 의류도 소재·편직 여부에 따라 8~13%로 달라질 수 있습니다.' },
    shoes:      { name: '신발·운동화', rate: 13, list: true,
                  hint: '관세 13% · 목록통관 대상 — 고무·플라스틱 방수화 등 일부는 8%입니다.' },
    bag:        { name: '가방·지갑', rate: 8, list: true, excise: 2000000,
                  hint: '관세 8% · 목록통관 대상 — 고급 가방은 (과세가격 + 관세)가 1개당 200만원을 넘는 부분에 개별소비세 20% + 교육세 30%가 따로 붙습니다.' },
    watch:      { name: '시계', rate: 8, list: true, excise: 2000000,
                  hint: '관세 8% · 목록통관 대상 — 고급 시계는 (과세가격 + 관세)가 1개당 200만원을 넘는 부분에 개별소비세 20% + 교육세 30%가 붙습니다.' },
    jewelry:    { name: '보석·귀금속·액세서리', rate: 8, list: true, excise: 5000000,
                  hint: '관세 8% · 목록통관 대상 — 보석·진주·귀금속 제품은 (과세가격 + 관세)가 1개당 500만원을 넘는 부분에 개별소비세 20% + 교육세 30%가 붙습니다.' },
    cosmetics:  { name: '화장품 (기초·색조)', rate: 6.5, list: true,
                  hint: '관세 6.5%(WTO 협정세율, 기본세율 8%) · 목록통관 대상 — 기능성(SPF·미백·주름개선 등)이면 일반통관으로 바뀌어 미국발이어도 $150 기준입니다.' },
    perfume:    { name: '향수', rate: 8, list: true,
                  hint: '관세 8% · 목록통관 대상 — 자가사용 인정 기준은 60mL입니다. 개별소비세는 2016년부터 없어졌습니다.' },
    supplement: { name: '영양제·건강기능식품', rate: 8, list: false,
                  hint: '관세 8% · 목록통관 배제 → 일반통관(수입신고) · 미국발이어도 $150 기준. 자가사용 인정 기준은 6병(6개월분) 이내입니다.' },
    food:       { name: '식품·커피·차·초콜릿', rate: 8, list: false,
                  hint: '관세 8% 안팎(품목별 5~20% 이상 차이) · 목록통관 배제 → 일반통관(수입신고) · 미국발이어도 $150 기준입니다.' },
    digital:    { name: '스마트폰·노트북·태블릿·디지털카메라', rate: 0, list: true,
                  hint: '관세 0%(정보기술협정 ITA) · 목록통관 대상 — 세금은 부가가치세 10%만 붙습니다.' },
    gadget:     { name: '이어폰·스피커·TV·소형가전', rate: 8, list: true,
                  hint: '관세 8% · 목록통관 대상 — 이어폰·헤드폰·스피커·TV·소형가전이 해당합니다.' },
    toy:        { name: '완구·취미·피규어', rate: 8, list: true,
                  hint: '관세 8% · 목록통관 대상 — 피규어·블록·인형 등이 해당합니다.' },
    sports:     { name: '스포츠·캠핑·아웃도어', rate: 8, list: true,
                  hint: '관세 8% · 목록통관 대상 — 자전거·등산·캠핑용품 등 아웃도어 용품이 해당합니다.' },
    book:       { name: '도서·잡지', rate: 0, list: true, vatExempt: true,
                  hint: '관세 0% · 부가가치세도 면제 — 한도와 관계없이 세금이 0원입니다.' },
    other:      { name: '기타 일반 물품', rate: 8, list: true,
                  hint: '관세 8%(대표값) · 목록통관 대상 — 실제 세율은 HS 코드(품목 분류)에 따라 달라집니다.' }
  };

  /* ---------- 통화 · 기본 환율 (2026.12.18 한국수출입은행 매매기준율, 참고용) ---------- */
  var CURRENCIES = {
    USD: { code: 'USD', label: '미국 달러', per: 1,   rate: 1349.90, unit: 'USD' },
    JPY: { code: 'JPY', label: '일본 엔',   per: 100, rate: 835.72,  unit: 'JPY' },
    EUR: { code: 'EUR', label: '유로',      per: 1,   rate: 1448.31, unit: 'EUR' },
    CNY: { code: 'CNY', label: '중국 위안', per: 1,   rate: 200.75,  unit: 'CNY' },
    GBP: { code: 'GBP', label: '영국 파운드', per: 1, rate: 1726.52, unit: 'GBP' }
  };

  /* ---------- 도우미 ---------- */
  function $(id) { return document.getElementById(id); }
  function $$(sel) { return Array.prototype.slice.call(document.querySelectorAll(sel)); }
  function fmt(n) {
    n = Math.round(Number(n) || 0);
    return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }
  function fmtForeign(n) {
    n = Math.round((Number(n) || 0) * 100) / 100;
    var neg = n < 0; n = Math.abs(n);
    var i = Math.floor(n);
    var f = Math.round((n - i) * 100);
    if (f === 100) { i += 1; f = 0; }
    var s = fmt(i);
    if (f > 0) s += '.' + (f < 10 ? '0' : '') + f;
    return (neg ? '-' : '') + s;
  }
  function parseAmt(v) {
    var s = String(v == null ? '' : v).replace(/,/g, '').replace(/[^\d.]/g, '');
    if (!s) return 0;
    var n = parseFloat(s);
    if (!isFinite(n) || n < 0) return 0;
    return Math.min(Math.round(n * 100) / 100, 99999999);
  }
  function parseRate(v) {
    var s = String(v == null ? '' : v).replace(/,/g, '').replace(/[^\d.]/g, '');
    if (!s) return 0;
    var n = parseFloat(s);
    if (!isFinite(n) || n < 0) return 0;
    return Math.min(Math.round(n * 100) / 100, 100000);
  }
  function clamp(n, a, b) { return Math.max(a, Math.min(b, n)); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }

  function koAmount(value) {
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
      toast(ok ? (okMsg || '복사했습니다!') : '복사가 안 됐습니다. 길게 눌러 복사하시기 바랍니다.');
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { toast(okMsg || '복사했습니다!'); }, fallback);
    } else fallback();
  }

  /* ---------- 상태 · 기본값 ---------- */
  var DEFAULTS = {
    country: 'us',
    item: 'clothes',
    functional: false,
    currency: 'USD',
    amount: 250,
    shipping: 20,
    rates: { USD: 1349.90, JPY: 835.72, EUR: 1448.31, CNY: 200.75, GBP: 1726.52 },
    combine: false,
    extra: 0,
    fta: false
  };

  function copyDefaults() {
    var o = {};
    Object.keys(DEFAULTS).forEach(function (k) {
      if (k === 'rates') { o.rates = {}; Object.keys(DEFAULTS.rates).forEach(function (c) { o.rates[c] = DEFAULTS.rates[c]; }); }
      else o[k] = DEFAULTS[k];
    });
    return o;
  }
  var S = copyDefaults();

  function save() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(S)); } catch (e) { /* 저장소 막힘 무시 */ }
  }
  function load() {
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (!raw) return;
      var o = JSON.parse(raw);
      if (!o || typeof o !== 'object') return;
      var d = copyDefaults();
      if (o.country === 'us' || o.country === 'other') d.country = o.country;
      if (ITEMS[o.item]) d.item = o.item;
      if (typeof o.functional === 'boolean') d.functional = o.functional;
      if (CURRENCIES[o.currency]) d.currency = o.currency;
      ['amount', 'shipping', 'extra'].forEach(function (k) {
        if (typeof o[k] === 'number' && isFinite(o[k]) && o[k] >= 0) d[k] = Math.min(Math.round(o[k] * 100) / 100, 99999999);
      });
      if (o.rates && typeof o.rates === 'object') {
        Object.keys(CURRENCIES).forEach(function (c) {
          if (typeof o.rates[c] === 'number' && isFinite(o.rates[c]) && o.rates[c] >= 0) d.rates[c] = clamp(Math.round(o.rates[c] * 100) / 100, 0, 100000);
        });
      }
      if (typeof o.combine === 'boolean') d.combine = o.combine;
      if (typeof o.fta === 'boolean') d.fta = o.fta;
      S = d;
    } catch (e) { /* 손상된 저장값은 기본값으로 */ }
  }

  /* ==========================================================================
     🧮 관부가세 계산
     ========================================================================== */
  function compute() {
    var item = ITEMS[S.item] || ITEMS.other;
    var cur = CURRENCIES[S.currency] || CURRENCIES.USD;
    var per = cur.per;
    var rate = Number(S.rates[S.currency]);
    if (!isFinite(rate) || rate <= 0) rate = cur.rate;
    var usdRate = Number(S.rates.USD);
    if (!isFinite(usdRate) || usdRate <= 0) usdRate = DEFAULTS.rates.USD;

    var functional = S.item === 'cosmetics' && S.functional;
    var listExcluded = !item.list || functional;         /* 목록통관 배제 여부 */
    var isList = !listExcluded;                           /* 목록통관 대상 여부 */
    var limit = (isList && S.country === 'us') ? 200 : 150;
    var limitReason = listExcluded
      ? (functional ? '기능성 화장품 → 일반통관 $150 기준' : '목록통관 배제 품목 → 일반통관 $150 기준')
      : (S.country === 'us' ? '미국발 목록통관 $200 기준' : '그 외 국가 목록통관 $150 기준');

    var extra = S.combine ? (Number(S.extra) || 0) : 0;
    var goodsAmt = (Number(S.amount) || 0) + extra;      /* 면세 판정·과세 기준 물품가격(합산 포함) */
    var shipAmt = Number(S.shipping) || 0;

    var goodsKRW = goodsAmt * rate / per;
    var shipKRW = shipAmt * rate / per;
    var goodsUSD = usdRate > 0 ? goodsKRW / usdRate : 0;
    var limitKRW = limit * usdRate;

    var exempt = goodsUSD <= limit + 1e-9;
    var overUSD = Math.max(0, goodsUSD - limit);

    var taxableValue = Math.floor(goodsKRW + shipKRW);
    var dutyRate = S.fta ? 0 : item.rate;
    var duty = exempt ? 0 : Math.floor(taxableValue * dutyRate / 100);

    var exciseBase = 0, excise = 0, edu = 0;
    if (!exempt && item.excise) {
      exciseBase = Math.max(0, taxableValue + duty - item.excise);
      if (exciseBase > 0) {
        excise = Math.floor(exciseBase * 0.20);
        edu = Math.floor(excise * 0.30);
      }
    }
    var vat = (!exempt && !item.vatExempt) ? Math.floor((taxableValue + duty + excise + edu) * 0.10) : 0;
    var total = duty + excise + edu + vat;
    var minRule = total > 0 && total < 10000;
    var payable = minRule ? 0 : total;
    var totalCost = Math.round(goodsKRW + shipKRW) + payable;

    return {
      item: item, cur: cur, rate: rate, per: per, usdRate: usdRate,
      functional: functional, listExcluded: listExcluded, isList: isList,
      limit: limit, limitReason: limitReason, limitKRW: limitKRW,
      extra: extra, goodsAmt: goodsAmt, shipAmt: shipAmt,
      goodsKRW: goodsKRW, shipKRW: shipKRW, goodsUSD: goodsUSD,
      exempt: exempt, overUSD: overUSD,
      taxableValue: taxableValue, dutyRate: dutyRate, duty: duty,
      exciseBase: exciseBase, excise: excise, edu: edu, vat: vat,
      total: total, minRule: minRule, payable: payable, totalCost: totalCost,
      exciseThreshold: item.excise || 0,
      exciseHit: excise > 0
    };
  }

  function curText(cur, amt) { return cur.code + ' ' + fmtForeign(amt); }

  var lastCopy = '';

  function renderCalc() {
    var r = compute();
    var res = $('calc-result');
    if (!res) return;

    var cur = r.cur;
    var goodsTxt = curText(cur, r.goodsAmt);
    var shipTxt = curText(cur, r.shipAmt);
    var payableTxt = fmt(r.payable) + '원';
    var html = '';

    /* ---------- 히어로 ---------- */
    if (r.exempt) {
      html += '<div class="result-hero is-ok">';
      html += '<div class="res-badge-row"><span class="rh-label">✅ 면세</span><span class="rh-label rh-sub">' + esc(r.isList ? '목록통관' : '일반통관(수입신고)') + ' · ' + esc(r.limitReason) + '</span></div>';
      html += '<span class="rh-title">예상 관부가세</span>';
      html += '<b class="rh-amount">0<small>원</small></b>';
      html += '<p class="rh-korean">세금 없이 받습니다</p>';
      html += '<p class="rh-oneline">물품가격 <b>' + esc(goodsTxt) + '</b>(' + fmt(Math.round(r.goodsUSD * 100) / 100) + '달러) ≤ 한도 <b>$' + r.limit + '</b> → 세금 0원 · 총 결제 예상액 <b>' + fmt(r.totalCost) + '원</b></p>';
      html += '</div>';
    } else if (r.minRule) {
      html += '<div class="result-hero is-caution">';
      html += '<div class="res-badge-row"><span class="rh-label">⚠️ 세액 1만원 미만</span><span class="rh-label rh-sub">' + esc(r.isList ? '목록통관' : '일반통관(수입신고)') + ' · ' + esc(r.limitReason) + '</span></div>';
      html += '<span class="rh-title">예상 관부가세 (징수 최저한 미만)</span>';
      html += '<b class="rh-amount">0<small>원</small></b>';
      html += '<p class="rh-korean">계산 세액 ' + fmt(r.total) + '원 · 1만원 미만은 징수하지 않습니다</p>';
      html += '<p class="rh-oneline">관세법 제40조·시행령 제37조에 따라 낼 세액이 <b>1만원 미만</b>이면 세관이 징수하지 않습니다. · 총 결제 예상액 <b>' + fmt(r.totalCost) + '원</b></p>';
      html += '</div>';
    } else {
      html += '<div class="result-hero">';
      html += '<div class="res-badge-row"><span class="rh-label">💸 과세</span><span class="rh-label rh-sub">' + esc(r.isList ? '목록통관' : '일반통관(수입신고)') + ' · ' + esc(r.limitReason) + '</span></div>';
      html += '<span class="rh-title">예상 관부가세 (관세 + 부가세' + ((r.excise > 0) ? ' + 개소세·교육세' : '') + ')</span>';
      html += '<b class="rh-amount">' + fmt(r.payable) + '<small>원</small></b>';
      html += '<p class="rh-korean">' + esc(koAmount(r.payable)) + '</p>';
      html += '<p class="rh-oneline">물품가격 <b>' + esc(goodsTxt) + '</b> > 한도 <b>$' + r.limit + '</b> (+$' + fmtForeign(r.overUSD) + ') · 과세가격 <b>' + fmt(r.taxableValue) + '원</b> · 총 결제 예상액 <b>' + fmt(r.totalCost) + '원</b></p>';
      html += '</div>';
    }

    /* ---------- 면세 판정 요약 ---------- */
    html += '<div class="bd-list">';
    html += '<p class="bd-title">면세 판정</p>';
    html += bdRow('물품가격 (면세 판정 기준)', esc(goodsTxt) + ' · ' + fmt(Math.round(r.goodsKRW)) + '원', '상품가 + 현지 세금 + 현지 내륙 운송비' + (r.extra > 0 ? ' · 합산 주문 ' + esc(curText(cur, r.extra)) + ' 포함' : ''));
    html += bdRow('면세 한도', '$' + r.limit + ' · ' + fmt(r.limitKRW) + '원', r.limitReason);
    html += bdRow('통관 유형', r.isList ? '목록통관' : '일반통관(수입신고)', r.listExcluded ? (r.functional ? '기능성 화장품은 목록통관 배제' : '목록통관 배제 품목') : (r.isList ? '목록통관 대상 품목' : ''));
    if (r.exempt) {
      html += bdRow('판정', '면세 (' + fmtForeign(Math.max(0, r.limit - r.goodsUSD)) + '달러 여유)', '한도 이하 → 관세·부가세 0원');
    } else {
      html += bdRow('판정', '과세 (+$' + fmtForeign(r.overUSD) + ' 초과)', '초과분만이 아니라 <b>전체 금액</b>에 세금');
    }
    html += '</div>';

    /* ---------- 세금 계산 내역 (과세일 때) ---------- */
    if (!r.exempt) {
      html += '<div class="bd-list">';
      html += '<p class="bd-title">세금 계산 내역 (각 세목 1원 미만 버림)</p>';
      html += bdRow('과세가격', fmt(r.taxableValue) + '원', '(' + esc(fmtForeign(r.goodsAmt)) + ' + ' + esc(fmtForeign(r.shipAmt)) + ') × ' + (r.per > 1 ? ('100' + cur.code + ' ' + fmt(r.rate) + '원') : (cur.code + ' ' + fmt(r.rate) + '원')));
      html += bdRow('관세 (' + (r.fta ? 'FTA 0%' : r.item.rate + '%') + ')', fmt(r.duty) + '원', r.fta ? 'FTA 협정세율 적용 · ' + r.item.name : r.item.name + ' 대표 관세율');
      if (r.exciseThreshold) {
        html += bdRow('개별소비세 (초과분 20%)', fmt(r.excise) + '원', r.excise > 0
          ? '(과세가격 + 관세 ' + fmt(r.taxableValue + r.duty) + '원 − 기준 ' + fmt(r.exciseThreshold) + '원) × 20%'
          : '과세가격 + 관세가 1개당 기준 ' + fmt(r.exciseThreshold) + '원 이하 → 0원');
        html += bdRow('교육세 (개별소비세의 30%)', fmt(r.edu) + '원', '개별소비세 × 30%');
      }
      html += bdRow('부가가치세 (10%)', fmt(r.vat) + '원', r.item.vatExempt ? '도서 — 부가세 면제' : '(과세가격 + 관세' + (r.exciseThreshold ? ' + 개소세 + 교육세' : '') + ') × 10%');
      html += bdRow('세금 합계', fmt(r.total) + '원', r.minRule ? '1만원 미만 → 징수하지 않음' : '관세 + 부가세' + (r.exciseThreshold ? ' + 개소세 + 교육세' : ''));
      html += bdRow('징수 예상 세액', fmt(r.payable) + '원', r.minRule ? '관세법 제40조 — 세액 1만원 미만 징수 면제' : '');
      html += '</div>';
    }

    /* ---------- 총 결제액 ---------- */
    html += '<div class="bd-list">';
    html += '<p class="bd-title">총 결제 예상액</p>';
    html += bdRow('물품가격 + 국제 배송비', fmt(Math.round(r.goodsKRW + r.shipKRW)) + '원', esc(curText(cur, r.goodsAmt)) + ' + ' + esc(curText(cur, r.shipAmt)));
    html += bdRow('징수 예상 세액', fmt(r.payable) + '원', r.exempt ? '면세' : (r.minRule ? '1만원 미만 징수 면제' : '관부가세'));
    html += '<div class="bd-row is-total"><div class="bd-l"><b>총 결제 예상액</b><em>물품가 + 국제 배송비 + 세금</em></div><b>' + fmt(r.totalCost) + '원</b></div>';
    html += '</div>';

    /* ---------- 인사이트 ---------- */
    var insights = [];
    if (r.exempt) {
      var remaining = r.limit - r.goodsUSD;
      if (remaining <= r.limit * 0.12) {
        insights.push('<b>한도까지 $' + fmtForeign(remaining) + ' 남았습니다.</b> 현지 세금·현지 배송비가 더 붙거나 플랫폼이 합포장하면 한도를 넘길 수 있으니 주의하시기 바랍니다.');
      } else {
        insights.push('<b>면세 한도 안입니다.</b> 다만 한도를 넘는 순간 초과분이 아니라 <b>물품가격 전체 + 국제 배송비</b>에 세금이 붙으니, 추가 주문은 같은 판매자·같은 날짜를 피하시기 바랍니다.');
      }
    } else {
      insights.push('<b>한도를 넘으면 전체 금액에 세금이 붙습니다.</b> 151달러짜리 물건도 151달러 전부(+국제 배송비)가 과세 대상입니다. 물품가격의 약 <b>' + (r.taxableValue > 0 ? (Math.round(r.payable / Math.round(r.goodsKRW) * 1000) / 10) : 0) + '%</b>가 세금입니다.');
    }
    if (r.listExcluded) {
      insights.push('<b>목록통관 배제 품목입니다.</b> ' + (r.functional ? '기능성 화장품은' : '건강기능식품·식품 등은') + ' 일반통관(수입신고)을 거쳐 미국발이어도 <b>$150</b> 기준입니다. 자가사용 인정 수량(영양제 6병, 향수 60mL 등)을 넘으면 금액이 이하여도 통관이 보류될 수 있습니다.');
    }
    if (r.item.excise && !r.exempt) {
      if (r.exciseHit) {
        insights.push('<b>고급품 개별소비세가 붙었습니다.</b> (과세가격 + 관세)가 1개당 기준 ' + fmt(r.exciseThreshold) + '원을 넘는 부분에만 20%가 붙고, 그 30%가 교육세입니다. 기준은 <b>1개당 가격</b>이라 여러 개를 샀다면 1개 가격으로 다시 계산해 보시기 바랍니다.');
      } else if (r.exciseThreshold) {
        insights.push('<b>개별소비세는 0원입니다.</b> 과세가격 + 관세(' + fmt(r.taxableValue + r.duty) + '원)가 1개당 기준 ' + fmt(r.exciseThreshold) + '원을 넘지 않습니다.');
      }
    }
    if (r.item === ITEMS.perfume) {
      insights.push('<b>향수 주의:</b> 자가사용 인정 기준은 <b>60mL</b>(100mL 한 병도 기준 초과)입니다. 개별소비세는 2016년부터 폐지되어 관세 8%와 부가세 10%만 붙습니다.');
    }
    if (r.item === ITEMS.supplement) {
      insights.push('<b>건강기능식품 주의:</b> 자가사용 인정 기준은 <b>6병(또는 6개월분) 이내</b>입니다.');
    }
    if (S.combine && r.extra > 0) {
      insights.push('<b>합산과세 적용 중:</b> 같은 판매자·같은 날 구매한 다른 주문 ' + esc(curText(cur, r.extra)) + '을(를) 합쳐 판정했습니다. 합산 물품가격은 ' + esc(curText(cur, r.goodsAmt)) + '입니다.');
    }
    if (S.fta) {
      insights.push('<b>FTA 협정세율 0%를 적용했습니다.</b> 원산지 증명이 없으면 관세 ' + r.item.rate + '%가 붙습니다. 부가세 10%는 FTA와 관계없이 그대로입니다.');
    }
    if (r.item === ITEMS.book) {
      insights.push('<b>도서는 관세 0%·부가세 면제</b>라 한도와 관계없이 세금이 0원입니다.');
    }
    if (r.minRule) {
      insights.push('<b>세액 합계 ' + fmt(r.total) + '원은 1만원 미만</b>이라 세관이 징수하지 않습니다(관세법 제40조, 시행령 제37조).');
    }

    html += '<div class="insight"><h3>💡 확인할 점</h3>';
    for (var i = 0; i < insights.length; i++) html += '<p>' + insights[i] + '</p>';
    html += '</div>';

    /* ---------- 주의 팁 ---------- */
    html += '<div class="tip-box"><h3>⚠️ 놓치기 쉬운 주의</h3><ul>';
    html += '<li><b>합산과세</b>: 같은 날 입항만으로 합산하던 규정은 2022.11.17 폐지됐지만, <b>같은 판매자·같은 날 구매</b> 후 나눠 받거나 <b>하나의 운송장(B/L·AWB)</b> 분할, 플랫폼·배대지 <b>합포장</b>은 합산됩니다.</li>';
    html += '<li><b>과세환율</b>: 관세청 주간 고시(수입신고일이 속한 주 전주 평균)를 씁니다. 위 기본 환율은 2026.12.18 한국수출입은행 매매기준율(참고용)입니다.</li>';
    html += '<li><b>개인통관고유부호</b>: 받는 사람의 성명·전화번호가 등록 정보와 맞아야 합니다. 2026년부터 유효기간 1년·배송지 우편번호 대조가 적용됩니다.</li>';
    html += '<li>실제 세액은 세관의 품목 분류(HS 코드)·과세가격 심사에 따라 달라질 수 있습니다. 관세청 예상세액 조회나 고객지원센터 <b>125</b>로 확인하시기 바랍니다.</li>';
    html += '</ul></div>';

    /* ---------- 버튼 ---------- */
    html += '<div class="result-actions">';
    html += '<button type="button" class="btn primary" id="calc-copy" data-gc="ctax_copy" data-gc-title="결과 복사">📋 결과 복사</button>';
    html += '<button type="button" class="btn" id="calc-reset" data-gc="ctax_reset" data-gc-title="예시 값으로 되돌리기">↺ 예시 값으로 되돌리기</button>';
    html += '</div>';
    html += '<p class="res-note">이 계산기는 참고용 예상치입니다. 최종 세액은 세관의 품목 분류·과세가격 심사·과세환율에 따라 달라집니다.</p>';

    res.innerHTML = html;

    /* ---------- 복사 텍스트 ---------- */
    var lines = [];
    lines.push('✈️ 해외직구 관부가세 예상 (번제로)');
    lines.push('· 발송 국가: ' + (S.country === 'us' ? '미국' : '그 외 국가'));
    lines.push('· 품목: ' + r.item.name + (r.functional ? ' (기능성 화장품)' : ''));
    lines.push('· 물품가격: ' + curText(cur, r.goodsAmt) + (r.extra > 0 ? ' (합산 포함)' : '') + ' → ' + fmt(Math.round(r.goodsKRW)) + '원');
    lines.push('· 국제 배송비·보험료: ' + curText(cur, r.shipAmt) + ' → ' + fmt(Math.round(r.shipKRW)) + '원');
    lines.push('· 통관 유형: ' + (r.isList ? '목록통관' : '일반통관(수입신고)') + ' / 면세 한도 $' + r.limit + ' (' + r.limitReason + ')');
    if (r.exempt) {
      lines.push('· 판정: 면세 (세금 0원)');
    } else {
      lines.push('· 판정: 과세 (한도 초과 +$' + fmtForeign(r.overUSD) + ')');
      lines.push('· 과세가격: ' + fmt(r.taxableValue) + '원');
      lines.push('· 관세: ' + fmt(r.duty) + '원 (' + (r.fta ? 'FTA 0%' : r.item.rate + '%') + ')');
      if (r.exciseThreshold) {
        lines.push('· 개별소비세: ' + fmt(r.excise) + '원 / 교육세: ' + fmt(r.edu) + '원');
      }
      lines.push('· 부가가치세: ' + fmt(r.vat) + '원');
      lines.push('· 세금 합계: ' + fmt(r.total) + '원' + (r.minRule ? ' → 1만원 미만 징수 면제' : ''));
    }
    lines.push('· 징수 예상 세액: ' + fmt(r.payable) + '원');
    lines.push('· 총 결제 예상액: ' + fmt(r.totalCost) + '원');
    lines.push('· 환율: ' + (r.per > 1 ? '100' + cur.code : cur.code) + ' = ' + fmt(r.rate) + '원 (참고용, 관세청 과세환율 확인)');
    lines.push('※ 참고용 예상치 · 관세청 고객지원센터 125');
    lastCopy = lines.join('\n');
  }

  function bdRow(label, value, em) {
    return '<div class="bd-row"><div class="bd-l"><b>' + label + '</b>' + (em ? '<em>' + em + '</em>' : '') + '</div><b>' + value + '</b></div>';
  }

  /* ==========================================================================
     입력 동기화 · 이벤트
     ========================================================================== */
  function syncInputs() {
    $$('[data-country]').forEach(function (b) {
      b.setAttribute('aria-pressed', b.getAttribute('data-country') === S.country ? 'true' : 'false');
    });
    var itemSel = $('in-item');
    if (itemSel) itemSel.value = S.item;
    var cur = CURRENCIES[S.currency] || CURRENCIES.USD;

    var item = ITEMS[S.item] || ITEMS.other;
    var hint = $('item-hint');
    if (hint) hint.innerHTML = esc(item.hint);

    var blkFunc = $('blk-functional');
    if (blkFunc) blkFunc.hidden = (S.item !== 'cosmetics');
    var chkFunc = $('chk-functional');
    if (chkFunc) chkFunc.checked = !!S.functional;

    var curSel = $('in-currency');
    if (curSel) curSel.value = S.currency;
    var unitText = cur.unit;
    ['unit-amount', 'unit-shipping', 'unit-extra'].forEach(function (id) { var el = $(id); if (el) el.textContent = unitText; });

    var rateLabel = $('rate-label');
    if (rateLabel) {
      rateLabel.innerHTML = (cur.per > 1 ? ('환율 (100 ' + cur.code + ' = ? 원)') : ('환율 (1 ' + cur.code + ' = ? 원)')) + ' <span>과세환율로 바꿔 넣으면 더 정확합니다</span>';
    }
    var rateEl = $('in-rate');
    if (rateEl) rateEl.value = fmtRateValue(S.rates[S.currency] != null ? S.rates[S.currency] : cur.rate);

    var amtEl = $('in-amount');
    if (amtEl) amtEl.value = fmtForeign(S.amount);
    var shipEl = $('in-shipping');
    if (shipEl) shipEl.value = fmtForeign(S.shipping);

    var chkComb = $('chk-combine');
    if (chkComb) chkComb.checked = !!S.combine;
    var blkExtra = $('blk-extra');
    if (blkExtra) blkExtra.hidden = !S.combine;
    var extraEl = $('in-extra');
    if (extraEl) extraEl.value = fmtForeign(S.extra);

    var chkFta = $('chk-fta');
    if (chkFta) chkFta.checked = !!S.fta;

    /* 원화 환산 미리보기 */
    var rate = Number(S.rates[S.currency]) || cur.rate;
    var k1 = $('amount-krw');
    if (k1) k1.textContent = (S.amount > 0 && rate > 0) ? ('≈ ' + fmt(Math.round(S.amount * rate / cur.per)) + '원') : '';
    var k2 = $('shipping-krw');
    if (k2) k2.textContent = (S.shipping > 0 && rate > 0) ? ('≈ ' + fmt(Math.round(S.shipping * rate / cur.per)) + '원') : '';

    /* 품목별 세율표 행 강조 */
    $$('[data-rate-row]').forEach(function (tr) {
      tr.classList.toggle('is-on', tr.getAttribute('data-rate-row') === S.item);
    });
  }

  function fmtRateValue(v) {
    var n = Math.round((Number(v) || 0) * 100) / 100;
    if (Math.abs(n - Math.round(n)) < 0.005) return fmt(Math.round(n));
    return fmt(Math.floor(n)) + '.' + String(Math.round((n - Math.floor(n)) * 100)).replace(/^(\d)$/, '0$1').replace(/0+$/, '').replace(/\.$/, '');
  }

  var tabs = [];
  function showTab(name, focus) {
    if (!tabs.length) tabs = $$('.mode-tab');
    var valid = tabs.some(function (t) { return t.getAttribute('data-tab') === name; });
    if (!valid) name = 'calc';
    tabs.forEach(function (t) {
      var on = t.getAttribute('data-tab') === name;
      t.setAttribute('aria-selected', on ? 'true' : 'false');
      t.tabIndex = on ? 0 : -1;
      var panel = $('panel-' + t.getAttribute('data-tab'));
      if (panel) panel.hidden = !on;
    });
    if (focus) {
      var cur = tabs.filter(function (t) { return t.getAttribute('data-tab') === name; })[0];
      if (cur) cur.focus();
    }
  }
  function tabFromUrl() {
    var h = String(location.hash || '').replace('#', '');
    return (h === 'rates' || h === 'pcr' || h === 'guide') ? h : 'calc';
  }

  function bindInput(id, key, kind) {
    var el = $(id);
    if (!el) return;
    if (kind === 'amount') {
      el.addEventListener('input', function () {
        S[key] = parseAmt(el.value);
        save(); syncKrwOnly(); renderCalc();
      });
      el.addEventListener('blur', function () {
        S[key] = parseAmt(el.value);
        el.value = fmtForeign(S[key]);
        save(); syncKrwOnly(); renderCalc();
      });
    }
  }

  function syncKrwOnly() {
    /* 금액 입력 중엔 다른 칸을 건드리지 않고 원화 미리보기만 갱신 */
    var cur = CURRENCIES[S.currency] || CURRENCIES.USD;
    var rate = Number(S.rates[S.currency]) || cur.rate;
    var k1 = $('amount-krw');
    if (k1) k1.textContent = (S.amount > 0 && rate > 0) ? ('≈ ' + fmt(Math.round(S.amount * rate / cur.per)) + '원') : '';
    var k2 = $('shipping-krw');
    if (k2) k2.textContent = (S.shipping > 0 && rate > 0) ? ('≈ ' + fmt(Math.round(S.shipping * rate / cur.per)) + '원') : '';
  }

  function bindAll() {
    tabs = $$('.mode-tab');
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

    $$('[data-country]').forEach(function (b) {
      b.addEventListener('click', function () { S.country = b.getAttribute('data-country'); save(); syncInputs(); renderCalc(); });
    });

    var itemSel = $('in-item');
    if (itemSel) itemSel.addEventListener('change', function () {
      S.item = ITEMS[itemSel.value] ? itemSel.value : 'other';
      if (S.item !== 'cosmetics') S.functional = false;
      save(); syncInputs(); renderCalc();
    });

    var chkFunc = $('chk-functional');
    if (chkFunc) chkFunc.addEventListener('change', function () { S.functional = chkFunc.checked; save(); renderCalc(); });

    var curSel = $('in-currency');
    if (curSel) curSel.addEventListener('change', function () {
      S.currency = CURRENCIES[curSel.value] ? curSel.value : 'USD';
      save(); syncInputs(); renderCalc();
    });

    var rateEl = $('in-rate');
    if (rateEl) {
      rateEl.addEventListener('input', function () {
        S.rates[S.currency] = parseRate(rateEl.value);
        save(); syncKrwOnly(); renderCalc();
      });
      rateEl.addEventListener('blur', function () {
        S.rates[S.currency] = parseRate(rateEl.value);
        rateEl.value = fmtRateValue(S.rates[S.currency]);
        save(); syncKrwOnly(); renderCalc();
      });
    }

    var chkComb = $('chk-combine');
    if (chkComb) chkComb.addEventListener('change', function () { S.combine = chkComb.checked; save(); syncInputs(); renderCalc(); });

    var chkFta = $('chk-fta');
    if (chkFta) chkFta.addEventListener('change', function () { S.fta = chkFta.checked; save(); renderCalc(); });

    bindInput('in-amount', 'amount', 'amount');
    bindInput('in-shipping', 'shipping', 'amount');
    bindInput('in-extra', 'extra', 'amount');

    document.addEventListener('click', function (e) {
      var t = e.target && e.target.closest ? e.target.closest('button') : null;
      if (!t) return;
      if (t.id === 'calc-copy') {
        copyText(lastCopy, '계산 결과를 복사했습니다!');
      } else if (t.id === 'calc-reset') {
        S = copyDefaults();
        save(); syncInputs(); renderCalc();
        toast('예시 값으로 되돌렸습니다.');
      }
    });
  }

  function init() {
    load();
    bindAll();
    syncInputs();
    renderCalc();
    showTab(tabFromUrl(), false);
    window.addEventListener('hashchange', function () { showTab(tabFromUrl(), false); });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
