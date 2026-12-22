/* ==========================================================================
   💰 2027 청년미래적금 기여금·만기액 계산기 — 번제로 (번거로움 ZERO)
   - 2027 개편안: 일반형 6% · 우대형 15% · 비수도권 중소기업 25%
   - 2026 현행: 일반형 6% · 우대형 12%
   - 월 납입 1,000원~50만 원, 36개월, 기본금리 5% + 우대 최대 3%p, 기여금 이자 기본금리 5% 단리
   - 저장: localStorage 'bunzero.youthsavings2027.v1' (이 기기에만, 서버 전송 0)
   ========================================================================== */
(function () {
  'use strict';

  var STORE_KEY = 'bunzero.youthsavings2027.v1';
  var MONTHS = 36;
  var FACT = MONTHS * (MONTHS + 1) / 2;      /* 666 = 36×37÷2 (적금식 단리 계수) */
  var GOV_BASE_RATE = 0.05;                  /* 정부 기여금 이자 = 기본금리 5% 단리 */
  var TAX_RATE = 0.154;                      /* 이자소득세 15.4% = 소득세 14% + 지방소득세 1.4% */

  var MIN_MONTHLY = 1000;
  var MAX_MONTHLY = 500000;
  var SLIDER_MIN = 10000;
  var SLIDER_MAX = 500000;

  var TYPES = {
    general: { label: '일반형', r2027: 0.06, r2026: 0.06, cap: 30000 },
    prefer:  { label: '우대형', r2027: 0.15, r2026: 0.12, cap: 75000 },
    local:   { label: '비수도권 중소기업', r2027: 0.25, r2026: null, cap: 125000 }
  };
  var TYPE_DESC = {
    general: '소득요건 폐지 · 월 최대 3만 원',
    prefer: '중소기업·소상공인 · 월 최대 7.5만 원',
    local: '지방 중소기업 재직 · 월 최대 12.5만 원'
  };

  var S = {
    monthly: 500000, stype: 'prefer', rate: 8,
    age: 29, work: 'office', fin: 'no', inc: 'unknown'
  };

  /* ---------- 도우미 ---------- */
  function $(id) { return document.getElementById(id); }
  function $$(sel) { return Array.prototype.slice.call(document.querySelectorAll(sel)); }
  function fmt(n) { return Math.round(n).toLocaleString('ko-KR'); }
  function won(n) { return fmt(n) + '원'; }
  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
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

  /* ---------- 저장 ---------- */
  function load() {
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (!raw) return;
      var o = JSON.parse(raw);
      if (!o || typeof o !== 'object') return;
      if (typeof o.monthly === 'number' && isFinite(o.monthly)) {
        S.monthly = Math.max(MIN_MONTHLY, Math.min(MAX_MONTHLY, Math.round(o.monthly)));
      }
      if (o.stype === 'general' || o.stype === 'prefer' || o.stype === 'local') S.stype = o.stype;
      if (typeof o.rate === 'number' && o.rate >= 5 && o.rate <= 8) S.rate = Math.round(o.rate);
      if (typeof o.age === 'number' && isFinite(o.age)) S.age = Math.max(0, Math.min(99, Math.round(o.age)));
      if (o.work === 'office' || o.work === 'sme' || o.work === 'local') S.work = o.work;
      if (o.fin === 'yes' || o.fin === 'no' || o.fin === 'unknown') S.fin = o.fin;
      if (o.inc === 'yes' || o.inc === 'no' || o.inc === 'unknown') S.inc = o.inc;
    } catch (e) { /* 저장값이 깨졌으면 기본값 사용 */ }
  }
  function save() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(S)); } catch (e) { /* 저장 실패는 무시 */ }
  }

  /* ---------- 계산 ---------- */
  function calc(monthly, ratePct, typeKey, year) {
    var t = TYPES[typeKey];
    var govRate = (year === 2027) ? t.r2027 : t.r2026;
    if (govRate === null || govRate === undefined) govRate = 0;
    var own = monthly * MONTHS;
    var ownInt = Math.round(monthly * (ratePct / 100) / 12 * FACT);
    var govMonthly = Math.round(Math.min(monthly * govRate, t.cap));
    var govTotal = govMonthly * MONTHS;
    var govInt = Math.round(govMonthly * GOV_BASE_RATE / 12 * FACT);
    var total = own + ownInt + govTotal + govInt;
    var taxSave = Math.round((ownInt + govInt) * TAX_RATE);
    var base = monthly * (FACT / 12);           /* 월 납입액 × 55.5 */
    var eqRate = base > 0 ? ((ownInt + govTotal + govInt) / (1 - TAX_RATE)) / base * 100 : 0;
    return {
      year: year, typeKey: typeKey, ratePct: ratePct, govRate: govRate,
      own: own, ownInt: ownInt, govMonthly: govMonthly, govTotal: govTotal, govInt: govInt,
      govAll: govTotal + govInt, total: total, taxSave: taxSave, eqRate: eqRate
    };
  }

  function pctText(r) { return Math.round(r.govRate * 100) + '%'; }
  function typeTitle(r) {
    return (r.year === 2027 ? '2027 개편안' : '2026 현행') + ' · ' + TYPES[r.typeKey].label + ' ' + pctText(r);
  }

  function renderCalc() {
    var cur = calc(S.monthly, S.rate, S.stype, 2027);
    var r26g = calc(S.monthly, S.rate, 'general', 2026);
    var r26p = calc(S.monthly, S.rate, 'prefer', 2026);
    var r27g = calc(S.monthly, S.rate, 'general', 2027);
    var r27p = calc(S.monthly, S.rate, 'prefer', 2027);
    var r27l = calc(S.monthly, S.rate, 'local', 2027);

    var badge = $('res-badge');
    if (badge) badge.textContent = typeTitle(cur);
    var title = $('res-title');
    if (title) {
      title.textContent = '월 ' + won(S.monthly) + ' × 36개월 · 본인 금리 ' + S.rate + '% · 정부 기여금 ' + pctText(cur);
    }
    var big = $('res-total-big');
    if (big) big.innerHTML = fmt(cur.total) + '<small>원</small>';
    var line = $('res-line');
    if (line) {
      line.innerHTML = '본인 납입 <b>' + won(cur.own) + '</b> · 본인 이자 <b>' + won(cur.ownInt) +
        '</b> · 정부 기여금 <b>' + won(cur.govTotal) + '</b> · 기여금 이자 <b>' + won(cur.govInt) + '</b>';
    }
    var govEl = $('res-gov');
    if (govEl) govEl.textContent = won(cur.govTotal);
    var taxEl = $('res-tax');
    if (taxEl) taxEl.textContent = won(cur.taxSave);
    var eqEl = $('res-eq');
    if (eqEl) eqEl.textContent = cur.eqRate.toFixed(2) + '%';

    /* 계산식 상세 */
    var bd = $('res-breakdown');
    if (bd) {
      var rows = [];
      rows.push(row('월 납입액', '최소 1,000원 ~ 최대 50만 원 · 36개월 자유적립식', won(S.monthly)));
      rows.push(row('본인 누적 납입금', '월 ' + won(S.monthly) + ' × 36개월', won(cur.own)));
      rows.push(row('본인 이자 (단리)', '월 납입액 × 연 ' + S.rate + '% ÷ 12 × 666(36×37÷2)', won(cur.ownInt)));
      rows.push(row('정부 기여금 (월)', '월 납입액 × ' + pctText(cur) + ' · 월 상한 ' + won(TYPES[S.stype].cap), won(cur.govMonthly)));
      rows.push(row('정부 기여금 누적 (36개월)', '월 ' + won(cur.govMonthly) + ' × 36개월', won(cur.govTotal)));
      rows.push(row('기여금 이자 (기본금리 5% 단리)', '월 ' + won(cur.govMonthly) + ' × 5% ÷ 12 × 666', won(cur.govInt)));
      rows.push(row('3년 만기 수령액', '본인 납입금 + 본인 이자 + 정부 기여금 + 기여금 이자', won(cur.total), true));
      rows.push(row('이자소득세 15.4% 과세라면', '(본인 이자 + 기여금 이자) × 15.4%', '−' + won(cur.taxSave)));
      rows.push(row('비과세 절세액', '만기까지 유지하면 이자소득 전액 비과세', won(cur.taxSave), true));
      rows.push(row('일반 과세 적금 환산 금리', '기여금·비과세 혜택 반영 · (기여금+이자) ÷ 0.846 ÷ (월 납입액 × 55.5)', cur.eqRate.toFixed(2) + '%'));
      bd.innerHTML = rows.join('');
    }

    /* 2026 현행 vs 2027 개편 비교표 */
    var body = $('compare-body');
    if (body) {
      var selKey = '2027-' + S.stype;
      var items = [
        { key: '2026-general', label: '2026 현행 · 일반형 6%', sub: '소득요건 있음 · 월 최대 3만 원', r: r26g },
        { key: '2026-prefer', label: '2026 현행 · 우대형 12%', sub: '중소기업·소상공인 · 월 최대 6만 원', r: r26p },
        { key: '2027-general', label: '2027 개편 · 일반형 6%', sub: '소득요건 폐지 · 월 최대 3만 원', r: r27g },
        { key: '2027-prefer', label: '2027 개편 · 우대형 15%', sub: '중소기업·소상공인 · 월 최대 7.5만 원', r: r27p },
        { key: '2027-local', label: '2027 개편 · 비수도권 중소기업 25%', sub: '지방 중소기업 재직 · 월 최대 12.5만 원', r: r27l }
      ];
      var html = '';
      items.forEach(function (it) {
        var diff = it.r.total - r26g.total;
        var diffTxt = (it.key === '2026-general') ? '기준' : (diff > 0 ? '+' + won(diff) : (diff < 0 ? '−' + won(Math.abs(diff)) : '0원'));
        var diffCls = (it.key === '2026-general' || diff === 0) ? 'diff-zero' : 'diff-up';
        html += '<tr' + (it.key === selKey ? ' class="is-pick"' : '') + '>' +
          '<td class="ct-title">' + it.label + '<small>' + it.sub + '</small></td>' +
          '<td class="num" data-label="정부 기여금(이자 포함)">' + won(it.r.govAll) + '</td>' +
          '<td class="num" data-label="만기 수령액">' + won(it.r.total) + '</td>' +
          '<td class="num ' + diffCls + '" data-label="2026 일반형 대비">' + diffTxt + '</td>' +
          '</tr>';
      });
      body.innerHTML = html;
    }

    /* 안내 문구 */
    var note = $('res-year-note');
    if (note) {
      if (S.stype === 'general') {
        note.textContent = '2027년부터 일반형은 개인·가구 소득요건이 폐지됩니다. 다만 직전 3개 과세기간 중 한 번이라도 금융소득종합과세 대상이었던 사람은 가입할 수 없습니다. 시행령·3차 모집 공고 전 발표 내용입니다.';
      } else if (S.stype === 'prefer') {
        note.textContent = '2027년 개편안에서 우대형 기여율은 12%에서 15%로 오릅니다. 우대형 소득요건(중소기업 재직자 총급여 3,600만 원·가구 중위소득 150% 이하 등)은 유지될 예정이며, 세부 기준은 3차 공고에서 확정됩니다.';
      } else {
        note.textContent = '2027년 신설 예정인 비수도권 중소기업 25% 우대트랙 기준입니다. 15% 우대형과 합산되지 않으며, 지역 범위·본사·사업장·실근무지 판정 기준은 3차 모집 공고에서 정해집니다.';
      }
    }
    var typeNote = $('type-note');
    if (typeNote) {
      if (S.stype === 'general') {
        typeNote.textContent = '일반형은 2027년부터 소득요건이 폐지되어 소득과 무관하게 가입할 수 있습니다(직전 3개 과세기간 금융소득종합과세 대상자 제외). 시행령·3차 공고 전 발표 내용입니다.';
      } else if (S.stype === 'prefer') {
        typeNote.textContent = '우대형은 기존 소득요건(중소기업 재직자 총급여 3,600만 원·가구 중위소득 150% 이하 등)이 유지될 예정이며, 세부 기준과 비수도권 중소기업 25%의 지역 범위는 3차 공고에서 확정됩니다.';
      } else {
        typeNote.textContent = '비수도권 중소기업 25% 트랙은 2027년 신설 예정입니다. 15% 우대형과 합산되지 않고 높은 한 가지 비율만 적용되며, 지역 범위·판정 기준은 3차 공고 전입니다.';
      }
    }

    renderCheckRef();
    lastResult = cur;
    lastAll = { r26g: r26g, r26p: r26p, r27g: r27g, r27p: r27p, r27l: r27l };
  }

  function row(label, em, value, pick) {
    return '<div class="bd-row' + (pick ? ' is-pick' : '') + '"><div class="bd-l"><b>' + esc(label) + '</b><em>' + esc(em) + '</em></div><b>' + esc(value) + '</b></div>';
  }

  var lastResult = null;
  var lastAll = null;

  /* ---------- 계산 탭 입력 동기화 ---------- */
  function syncCalcInputs() {
    $$('[data-stype]').forEach(function (b) {
      b.setAttribute('aria-pressed', b.getAttribute('data-stype') === S.stype ? 'true' : 'false');
    });
    $$('[data-rate]').forEach(function (b) {
      b.setAttribute('aria-pressed', Number(b.getAttribute('data-rate')) === S.rate ? 'true' : 'false');
    });
    $$('[data-monthly-preset]').forEach(function (b) {
      b.setAttribute('aria-pressed', Number(b.getAttribute('data-monthly-preset')) === S.monthly ? 'true' : 'false');
    });
    var num = $('in-monthly');
    if (num && document.activeElement !== num) num.value = fmt(S.monthly);
    var range = $('in-monthly-range');
    if (range) {
      var rv = Math.max(SLIDER_MIN, Math.min(SLIDER_MAX, S.monthly));
      range.value = String(rv);
      var pct = (rv - SLIDER_MIN) / (SLIDER_MAX - SLIDER_MIN) * 100;
      range.style.setProperty('--pct', pct + '%');
    }
    var age = $('in-age');
    if (age && document.activeElement !== age) age.value = String(S.age);
    $$('[data-work]').forEach(function (b) {
      b.setAttribute('aria-pressed', b.getAttribute('data-work') === S.work ? 'true' : 'false');
    });
    $$('[data-fin]').forEach(function (b) {
      b.setAttribute('aria-pressed', b.getAttribute('data-fin') === S.fin ? 'true' : 'false');
    });
    $$('[data-inc]').forEach(function (b) {
      b.setAttribute('aria-pressed', b.getAttribute('data-inc') === S.inc ? 'true' : 'false');
    });
  }

  /* ---------- 가입 유형 진단 ---------- */
  var CHECK = {
    prefer: {
      cls: 'is-ok', label: '우대형 15% 유력', sub: '중소기업·소상공인 · 소득요건 충족', recType: 'prefer',
      title: '우대형 15% 대상으로 보입니다',
      line: '중소기업 재직·신규 취업자 또는 소상공인으로서 우대형 소득요건을 충족한다고 답했습니다. 2027년 개편안이 시행되면 정부 기여금이 납입액의 15%(월 최대 7만 5,000원)로 오릅니다.',
      next: [
        '<b>3차 공고 확인</b> — 우대형 세부 소득·가구·근속 요건은 3차 모집 공고에서 확정됩니다.',
        '<b>근속 요건</b> — 가입일부터 만기 한 달 전까지 중소기업 근무 29개월 이상(이직 2회까지) 요건이 있습니다.',
        '<b>기존 가입자라면</b> — 12% → 15% 상향분이 2027년 1분기 중 소급 지급될 예정입니다.',
        '<b>필요 서류</b> — 소득확인증명서, 중소기업 재직·소상공인 증빙을 준비합니다.'
      ]
    },
    local: {
      cls: 'is-ok', label: '비수도권 중소기업 25% 유력', sub: '지방 중소기업 재직 · 소득요건 충족', recType: 'local',
      title: '비수도권 중소기업 25% 우대트랙 대상으로 보입니다',
      line: '비수도권(지방) 중소기업에 재직 중이고 우대형 소득요건을 충족한다고 답했습니다. 2027년 신설되는 25% 트랙이 적용되면 월 50만 원 납입 시 정부 기여금이 월 12만 5,000원(36개월 450만 원)에 이릅니다.',
      next: [
        '<b>지역 범위 확인</b> — 비수도권 중소기업의 지역 범위와 본사·사업장·실근무지 판정 기준은 3차 공고에서 정해집니다.',
        '<b>합산 불가</b> — 15% 우대형과 25% 트랙은 합산되지 않고 높은 한 가지 비율만 적용됩니다.',
        '<b>근속 요건</b> — 우대형과 같은 중소기업 근속 요건(29개월 이상·이직 2회까지)이 적용될 것으로 예상됩니다.',
        '<b>3차 공고 확인</b> — 3차 모집은 2027년 1분기 예정이며 접수일은 미공고입니다.'
      ]
    },
    general: {
      cls: '', label: '일반형 6% 대상', sub: '소득요건 폐지 · 누구나 가입', recType: 'general',
      title: '일반형 6%로 가입할 수 있습니다',
      line: '2027년부터 일반형은 개인·가구 소득요건이 폐지되어 소득과 무관하게 가입할 수 있습니다. 정부 기여금은 납입액의 6%(월 최대 3만 원·36개월 108만 원)입니다.',
      next: [
        '<b>가입 제외 사유 확인</b> — 직전 3개 과세기간 중 금융소득종합과세 대상이었다면 일반형에 가입할 수 없습니다.',
        '<b>우대형 재확인</b> — 중소기업 재직·신규 취업자나 소상공인이라면 우대형 15%(비수도권은 25%) 소득요건을 다시 확인해 보시기 바랍니다.',
        '<b>3차 모집</b> — 3차 모집은 2027년 1분기 예정이며 접수일은 미공고입니다.',
        '<b>준비물</b> — 소득확인증명서(세무서 발급), 신분증, 본인 명의 계좌를 준비합니다.'
      ]
    },
    preferUnknown: {
      cls: 'is-warn', label: '우대형 확인 필요', sub: '소득요건 확인 후 15% 가능', recType: 'prefer',
      title: '우대형 소득요건을 확인하시기 바랍니다',
      line: '중소기업 재직·신규 취업자 또는 소상공인이라면 우대형 15% 대상일 수 있습니다. 다만 소득요건 충족 여부를 모른다고 답했으므로, 국세청 소득금액으로 확인하시기 바랍니다. 확인 전까지는 일반형 6%를 기준으로 계산하시기 바랍니다.',
      next: [
        '<b>우대형 소득요건</b> — 중소기업 재직자 총급여 3,600만 원·종합소득 2,600만 원 이하, 가구 중위소득 150% 이하, 소상공인 연매출 1억 원 이하 등(2026년 기준)',
        '<b>소득 확인</b> — 국세청 홈택스에서 최근 소득금액증명원을 발급해 확인합니다.',
        '<b>3차 공고 확인</b> — 2027년 우대형 세부 요건은 3차 모집 공고에서 확정됩니다.'
      ]
    },
    localUnknown: {
      cls: 'is-warn', label: '25% 트랙 확인 필요', sub: '지역 범위·소득요건 확인', recType: 'local',
      title: '25% 트랙 요건을 확인하시기 바랍니다',
      line: '비수도권 중소기업 재직자는 25% 우대트랙 대상일 수 있습니다. 다만 소득요건과 비수도권 지역 범위를 모른다고 답했으므로, 3차 공고에서 확인하시기 바랍니다. 요건을 충족하지 못하면 일반형 6%가 적용됩니다.',
      next: [
        '<b>지역 범위</b> — 비수도권 지역 범위와 사업장 판정 기준은 3차 모집 공고에서 정해집니다.',
        '<b>소득요건</b> — 우대형 소득요건(총급여 3,600만 원·가구 중위소득 150% 이하 등)이 유지될 예정입니다.',
        '<b>3차 공고 확인</b> — 3차 모집은 2027년 1분기 예정이며 접수일은 미공고입니다.'
      ]
    },
    fin: {
      cls: 'is-bad', label: '가입 제한', sub: '금융소득종합과세 대상 이력', recType: 'general',
      title: '일반형 가입이 제한될 수 있습니다',
      line: '2027년 개편안에서 일반형은 개인·가구 소득요건은 폐지되지만, 직전 3개 과세기간 중 한 번이라도 금융소득종합과세 대상이었던 사람은 가입할 수 없습니다.',
      next: [
        '<b>금융소득종합과세 여부 확인</b> — 국세청 홈택스에서 최근 3개 과세기간 금융소득 내역을 확인합니다.',
        '<b>우대형은 별도</b> — 우대형·비수도권 중소기업 트랙의 소득요건은 3차 공고에서 확인합니다.',
        '<b>다른 상품 검토</b> — 요건에 해당하면 일반 과세 적금 등 다른 상품을 검토합니다.'
      ]
    },
    age: {
      cls: 'is-bad', label: '나이 요건 확인', sub: '만 19~34세 (병역 최대 6년 차감)', recType: 'general',
      title: '가입 나이 요건을 확인하시기 바랍니다',
      line: '청년미래적금은 가입일 현재 만 19세 이상 34세 이하인 청년이 가입할 수 있습니다. 병역을 이행한 경우 최대 6년까지 병역 이행 기간을 빼고 나이를 계산합니다.',
      next: [
        '<b>병역 기간 차감</b> — 가입일 현재 35세 이상이면 병적증명서로 병역 이행 기간(최대 6년)을 차감합니다.',
        '<b>나이 계산</b> — 만 나이는 생일이 지나야 1살이 올라갑니다.',
        '<b>다음 모집</b> — 3차 모집(2027년 1분기 예정) 공고에서 출생일 범위를 확인합니다.'
      ]
    },
    none: {
      cls: '', label: '진단 전', sub: '4문항 응답 대기', recType: null,
      title: '네 문항에 모두 답하면 추천 유형이 나옵니다',
      line: '위 문항은 이 기기에서만 계산되며 서버로 전송되지 않습니다. 답을 고르면 추천 유형과 예상 기여금이 바로 표시됩니다.',
      next: []
    }
  };

  function gradeKey() {
    var ageOk = S.age >= 19 && S.age <= 34;
    if (S.fin === 'yes') return 'fin';
    if (!ageOk) return 'age';
    if (S.work === 'local') {
      if (S.inc === 'yes') return 'local';
      if (S.inc === 'no') return 'general';
      return 'localUnknown';
    }
    if (S.work === 'sme') {
      if (S.inc === 'yes') return 'prefer';
      if (S.inc === 'no') return 'general';
      return 'preferUnknown';
    }
    return 'general';
  }

  function renderCheckRef() {
    var ref = $('check-ref');
    if (!ref) return;
    var key = gradeKey();
    var g = CHECK[key];
    if (!g || !g.recType) {
      ref.textContent = '참고: 진단 문항에 답하면 현재 계산 조건 기준 예상 기여금과 만기 수령액이 여기에 표시됩니다.';
      return;
    }
    var r = calc(S.monthly, S.rate, g.recType, 2027);
    ref.textContent = '참고: 계산 탭의 현재 조건(월 ' + won(S.monthly) + ' · 본인 금리 ' + S.rate + '%) 기준 ' +
      typeTitle(r) + ' → 정부 기여금 ' + won(r.govTotal) + '(이자 포함 ' + won(r.govAll) + ') · 만기 수령액 ' + won(r.total) + '입니다.';
  }

  function renderCheck() {
    var key = gradeKey();
    var g = CHECK[key];
    var hero = $('check-hero');
    if (hero) {
      hero.classList.remove('is-ok', 'is-warn', 'is-bad');
      if (g.cls) hero.classList.add(g.cls);
    }
    var badge = $('check-badge');
    if (badge) {
      badge.textContent = g.label;
      badge.classList.remove('is-ok', 'is-warn', 'is-bad');
      if (g.cls) badge.classList.add(g.cls);
    }
    var sub = $('check-sub');
    if (sub) sub.textContent = g.sub;
    var title = $('check-title');
    if (title) title.textContent = g.title;
    var line = $('check-line');
    if (line) line.textContent = g.line;
    var next = $('check-next');
    if (next) {
      next.innerHTML = g.next.map(function (t) { return '<li>' + t + '</li>'; }).join('');
      next.hidden = g.next.length === 0;
    }
  }

  /* ---------- 결과 복사 ---------- */
  function copyResult() {
    if (!lastResult) return;
    var r = lastResult;
    var lines = [];
    lines.push('[번제로 2027 청년미래적금 기여금·만기액 계산기]');
    lines.push('· 가입 유형: ' + typeTitle(r) + ' (' + TYPE_DESC[r.typeKey] + ')');
    lines.push('· 월 납입액: ' + won(S.monthly) + ' × 36개월 = 본인 납입금 ' + won(r.own));
    lines.push('· 본인 납입금 적용 금리: 연 ' + S.rate + '% (기본 5% + 우대 ' + (S.rate - 5) + '%p) → 본인 이자 ' + won(r.ownInt));
    lines.push('· 정부 기여금: 월 ' + won(r.govMonthly) + ' × 36개월 = ' + won(r.govTotal));
    lines.push('· 기여금 이자(기본금리 5%): ' + won(r.govInt));
    lines.push('· 3년 만기 수령액(예상): ' + won(r.total));
    lines.push('· 비과세 절세액(15.4% 기준): ' + won(r.taxSave) + ' · 일반 과세 환산 금리: ' + r.eqRate.toFixed(2) + '%');
    if (lastAll) {
      lines.push('· 비교: 2026 현행 우대형 12% ' + won(lastAll.r26p.total) + ' / 2027 개편 일반형 6% ' + won(lastAll.r27g.total) +
        ' / 2027 개편 우대형 15% ' + won(lastAll.r27p.total) + ' / 2027 비수도권 중소기업 25% ' + won(lastAll.r27l.total));
    }
    lines.push('공개된 발표 자료·예산 확정 내용 기반 참고용이며 실제 금리·기여금·가입 요건은 은행 상품설명서와 3차 모집 공고에 따라 달라질 수 있습니다.');
    copyText(lines.join('\n'), '계산 결과를 복사했습니다.');
  }

  /* ---------- 탭 ---------- */
  var TAB_IDS = { calc: 'panel-calc', check: 'panel-check', guide: 'panel-guide' };

  function tabFromUrl() {
    var h = (location.hash || '').replace('#', '');
    if (h === 'check') return 'check';
    if (h === 'guide') return 'guide';
    return 'calc';
  }

  function showTab(name, pushHash) {
    if (!TAB_IDS[name]) name = 'calc';
    Object.keys(TAB_IDS).forEach(function (k) {
      var tab = document.getElementById('tab-' + k);
      var panel = document.getElementById(TAB_IDS[k]);
      var on = k === name;
      if (tab) {
        tab.setAttribute('aria-selected', on ? 'true' : 'false');
        tab.setAttribute('tabindex', on ? '0' : '-1');
      }
      if (panel) panel.hidden = !on;
    });
    if (pushHash) {
      try { history.replaceState(null, '', '#' + name); } catch (e) { /* hash 변경 실패는 무시 */ }
    }
  }

  /* ---------- 이벤트 ---------- */
  function bindAll() {
    $$('.mode-tab').forEach(function (btn) {
      btn.addEventListener('click', function () { showTab(btn.getAttribute('data-tab'), true); });
      btn.addEventListener('keydown', function (e) {
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
        var keys = ['calc', 'check', 'guide'];
        var cur = keys.indexOf(btn.getAttribute('data-tab'));
        var next = keys[(cur + (e.key === 'ArrowRight' ? 1 : keys.length - 1)) % keys.length];
        showTab(next, true);
        var nt = document.getElementById('tab-' + next);
        if (nt) nt.focus();
      });
    });

    var num = $('in-monthly');
    if (num) {
      num.addEventListener('input', function () {
        var v = parseInt(String(num.value).replace(/[^0-9]/g, ''), 10);
        if (isNaN(v)) v = 0;
        v = Math.max(0, Math.min(MAX_MONTHLY, v));
        S.monthly = v;
        save();
        var range = $('in-monthly-range');
        if (range) {
          var rv = Math.max(SLIDER_MIN, Math.min(SLIDER_MAX, v));
          range.value = String(rv);
          range.style.setProperty('--pct', ((rv - SLIDER_MIN) / (SLIDER_MAX - SLIDER_MIN) * 100) + '%');
        }
        $$('[data-monthly-preset]').forEach(function (b) {
          b.setAttribute('aria-pressed', Number(b.getAttribute('data-monthly-preset')) === v ? 'true' : 'false');
        });
        renderCalc();
      });
      num.addEventListener('blur', function () {
        var v = parseInt(String(num.value).replace(/[^0-9]/g, ''), 10);
        if (isNaN(v) || v < MIN_MONTHLY) v = MIN_MONTHLY;
        if (v > MAX_MONTHLY) v = MAX_MONTHLY;
        S.monthly = v;
        save();
        num.value = fmt(v);
        syncCalcInputs();
        renderCalc();
        renderCheckRef();
      });
    }
    var range = $('in-monthly-range');
    if (range) {
      range.addEventListener('input', function () {
        var v = Number(range.value);
        S.monthly = v;
        save();
        if (num) num.value = fmt(v);
        range.style.setProperty('--pct', ((v - SLIDER_MIN) / (SLIDER_MAX - SLIDER_MIN) * 100) + '%');
        $$('[data-monthly-preset]').forEach(function (b) {
          b.setAttribute('aria-pressed', Number(b.getAttribute('data-monthly-preset')) === v ? 'true' : 'false');
        });
        renderCalc();
      });
    }

    var ageEl = $('in-age');
    if (ageEl) {
      ageEl.addEventListener('input', function () {
        var v = parseInt(String(ageEl.value).replace(/[^0-9]/g, ''), 10);
        if (isNaN(v)) v = 0;
        S.age = Math.max(0, Math.min(99, v));
        save();
        renderCheck();
      });
      ageEl.addEventListener('blur', function () {
        if (!ageEl.value || isNaN(parseInt(ageEl.value, 10))) { S.age = 0; ageEl.value = '0'; }
        else ageEl.value = String(S.age);
        save();
        renderCheck();
      });
    }

    document.addEventListener('click', function (e) {
      var t = e.target && e.target.closest ? e.target.closest('button') : null;
      if (!t) return;

      if (t.hasAttribute('data-stype')) {
        S.stype = t.getAttribute('data-stype');
        save(); syncCalcInputs(); renderCalc();
        toast(TYPES[S.stype].label + ' ' + Math.round(TYPES[S.stype].r2027 * 100) + '% 기준으로 계산했습니다.');
        return;
      }
      if (t.hasAttribute('data-rate')) {
        var rt = Number(t.getAttribute('data-rate'));
        if (rt >= 5 && rt <= 8) {
          S.rate = rt; save(); syncCalcInputs(); renderCalc();
          toast('본인 납입금 금리를 연 ' + rt + '%로 바꿨습니다.');
        }
        return;
      }
      if (t.hasAttribute('data-monthly-preset')) {
        var m = Number(t.getAttribute('data-monthly-preset'));
        if (m >= MIN_MONTHLY && m <= MAX_MONTHLY) {
          S.monthly = m; save(); syncCalcInputs(); renderCalc();
          toast('월 납입액을 ' + won(m) + '으로 설정했습니다.');
        }
        return;
      }
      if (t.hasAttribute('data-work')) { S.work = t.getAttribute('data-work'); save(); syncCalcInputs(); renderCheck(); renderCheckRef(); return; }
      if (t.hasAttribute('data-fin')) { S.fin = t.getAttribute('data-fin'); save(); syncCalcInputs(); renderCheck(); renderCheckRef(); return; }
      if (t.hasAttribute('data-inc')) { S.inc = t.getAttribute('data-inc'); save(); syncCalcInputs(); renderCheck(); renderCheckRef(); return; }
      if (t.id === 'copy-result') { copyResult(); return; }
    });

    window.addEventListener('hashchange', function () { showTab(tabFromUrl(), false); });
  }

  function init() {
    load();
    syncCalcInputs();
    renderCalc();
    renderCheck();
    bindAll();
    showTab(tabFromUrl(), false);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
