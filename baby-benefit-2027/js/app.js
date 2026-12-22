/* ==========================================================================
   👶 2027 아이맞이지원금·아동기본수당 계산기 — 번제로 (번거로움 ZERO)
   - 아이맞이지원금: 첫째 1,000만·둘째 1,200만·셋째 이상 1,500만 원 (+우대지역 500만 원)
   - 아동기본수당: 기본 월 20만 원(현금 10+상품권 10) · 우대 월 30만 원(현금 15+상품권 15)
   - 0~1세 가정보육 가산금: 월 30만 원(현금), 어린이집 미이용 기간
   - 2026 기존 제도: 첫만남이용권(첫째 200만·둘째 이상 300만) + 부모급여(0세 100만·1세 50만) + 아동수당 월 10만
   - 저장: localStorage 'bunzero.babybenefit2027.v1' (이 기기에만, 서버 전송 0)
   ========================================================================== */
(function () {
  'use strict';

  var STORE_KEY = 'bunzero.babybenefit2027.v1';
  var GRANT = { 1: 10000000, 2: 12000000, 3: 15000000 };
  var GRANT_PREF_ADD = 5000000;
  var ALLOW = { base: 200000, pref: 300000 };
  var CARE_BONUS = 300000;
  var OLD_GRANT = { 1: 2000000, 2: 3000000, 3: 3000000 };
  var OLD_ALLOW = 100000;
  var OLD_PAY_0 = 1000000;   /* 부모급여 0세 월 100만 원 */
  var OLD_PAY_1 = 500000;    /* 부모급여 1세 월 50만 원 */

  var RANK_LABEL = { 1: '첫째', 2: '둘째', 3: '셋째 이상' };
  var AREA_LABEL = { base: '기본지역', pref: '우대지역' };
  var CARE_LABEL = { 99: '가정보육(미이용)', 6: '생후 6개월부터', 12: '생후 12개월부터', 18: '생후 18개월부터', 24: '생후 24개월부터' };

  var S = { birth: '2027-01-15', rank: 1, area: 'base', care: 99 };

  /* ---------- 도우미 ---------- */
  function $(id) { return document.getElementById(id); }
  function $$(sel) { return Array.prototype.slice.call(document.querySelectorAll(sel)); }
  function fmt(n) { return Math.round(n).toLocaleString('ko-KR'); }
  function won(n) { return fmt(n) + '원'; }
  function signed(n) { return (n > 0 ? '+' : (n < 0 ? '−' : '')) + won(Math.abs(n)); }
  function manwon(n) { return (n / 10000).toLocaleString('ko-KR') + '만 원'; }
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
      if (typeof o.birth === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(o.birth)) S.birth = o.birth;
      if (o.rank === 1 || o.rank === 2 || o.rank === 3) S.rank = o.rank;
      if (o.area === 'base' || o.area === 'pref') S.area = o.area;
      if (o.care === 99 || o.care === 6 || o.care === 12 || o.care === 18 || o.care === 24) S.care = o.care;
    } catch (e) { /* 저장값이 깨졌으면 기본값 사용 */ }
  }
  function save() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(S)); } catch (e) { /* 저장 실패는 무시 */ }
  }

  /* ---------- 계산 ---------- */
  function parseBirth(str) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str || '');
    if (!m) return null;
    var y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
    var dt = new Date(y, mo - 1, d);
    if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) return null;
    return dt;
  }
  function periodOf(dt) {
    if (!dt) return 'h1';
    var t = dt.getTime();
    var t2027 = new Date(2027, 0, 1).getTime();
    var tJul = new Date(2027, 6, 1).getTime();
    if (t < t2027) return 'old';
    if (t < tJul) return 'h1';
    return 'h2';
  }
  function careMonths() { return S.care === 99 ? 24 : Math.min(24, Math.max(0, S.care)); }

  function calcNew(rank, area, care) {
    var grant = GRANT[rank] + (area === 'pref' ? GRANT_PREF_ADD : 0);
    var allowMonthly = ALLOW[area];
    var cm = care === 99 ? 24 : Math.min(24, Math.max(0, care));
    var allow12 = allowMonthly * 12;
    var allow24 = allowMonthly * 24;
    var care12 = CARE_BONUS * Math.min(12, cm);
    var care24 = CARE_BONUS * cm;
    var total12 = grant + allow12 + care12;
    var total24 = grant + allow24 + care24;
    var cash24 = grant + (allowMonthly / 2) * 24 + care24;
    var voucher24 = (allowMonthly / 2) * 24;
    return {
      rank: rank, area: area, care: care, grant: grant, allowMonthly: allowMonthly,
      allow12: allow12, allow24: allow24, careMonths: cm, care12: care12, care24: care24,
      total12: total12, total24: total24, cash24: cash24, voucher24: voucher24
    };
  }
  function calcOld(rank) {
    var grant = OLD_GRANT[rank];
    var total12 = grant + OLD_PAY_0 * 12 + OLD_ALLOW * 12;
    var total24 = grant + OLD_PAY_0 * 12 + OLD_PAY_1 * 12 + OLD_ALLOW * 24;
    return { rank: rank, grant: grant, pay0: OLD_PAY_0 * 12, pay1: OLD_PAY_1 * 12, allow: OLD_ALLOW * 24, total12: total12, total24: total24 };
  }

  function periodInfo(period) {
    if (period === 'old') {
      return {
        label: '2026년 이전 출생 · 기존 제도 적용',
        birthNote: '2026년 12월 31일 이전 출생 — 기존 제도(첫만남이용권·부모급여·아동수당)가 적용됩니다.',
        resNote: '이 아이는 2026년 12월 31일 이전 출생으로 기존 제도(첫만남이용권·부모급여·아동수당)가 적용됩니다. 2027 개편안 금액은 비교용으로만 표시합니다.'
      };
    }
    if (period === 'h1') {
      return {
        label: '2027년 상반기 출생 · 차액 정산 대상',
        birthNote: '2027년 상반기(1~6월) 출생 — 기존 급여를 먼저 받고 7월 이후 차액을 일괄 정산받는 대상입니다.',
        resNote: '2027년 1~6월 출생아는 출생 월부터 기존 아동수당·부모급여·첫만남이용권을 먼저 받고, 2027년 7월 시행 후 개편 급여에서 기존 지급액을 차감한 차액을 일괄 지급받을 예정입니다.'
      };
    }
    return {
      label: '2027년 7월 이후 출생 · 개편 제도 바로 적용',
      birthNote: '2027년 7월 이후 출생 — 개편 제도(아이맞이지원금·아동기본수당)가 바로 적용됩니다.',
      resNote: '2027년 7월 이후 출생아는 출생 월부터 개편 급여를 바로 받습니다. 아이맞이지원금은 출생 후 1년 동안 분기 4회 지급될 예정입니다.'
    };
  }

  function dateLabel(dt) {
    if (!dt) return '—';
    return dt.getFullYear() + '-' + String(dt.getMonth() + 1).padStart(2, '0') + '-' + String(dt.getDate()).padStart(2, '0');
  }
  function monthLabel(dt) {
    return dt.getFullYear() + '년 ' + (dt.getMonth() + 1) + '월';
  }
  function addMonths(dt, n) {
    var y = dt.getFullYear(), m = dt.getMonth() + n;
    var d = new Date(y, m, 1);
    return d;
  }

  /* ---------- 계산 탭 렌더 ---------- */
  function renderCalc() {
    var dt = parseBirth(S.birth);
    if (!dt) {
      S.birth = '2027-01-15';
      dt = parseBirth(S.birth);
    }
    var period = periodOf(dt);
    var hasNew = period !== 'old';
    var nw = calcNew(S.rank, S.area, S.care);
    var od = calcOld(S.rank);
    var info = periodInfo(period);
    var diff24 = nw.total24 - od.total24;

    var hero = $('calc-hero');
    if (hero) hero.classList.toggle('is-warn', !hasNew);

    var badge = $('res-badge');
    if (badge) {
      var pTag = period === 'h1' ? '상반기 출생(차액 정산)' : (period === 'h2' ? '7월 이후 출생' : '');
      badge.textContent = hasNew ? ('2027 개편안 · ' + pTag + ' · ' + RANK_LABEL[S.rank] + ' · ' + AREA_LABEL[S.area]) : info.label;
    }
    var title = $('res-title');
    if (title) {
      title.textContent = '출생' + (hasNew ? '예정일' : '일') + ' ' + dateLabel(dt) + ' · ' + RANK_LABEL[S.rank] + ' · ' + AREA_LABEL[S.area] + ' · ' + CARE_LABEL[S.care];
    }

    var big = $('res-total-24');
    var line = $('res-line');
    if (hasNew) {
      if (big) big.innerHTML = fmt(nw.total24) + '<small>원</small>';
      if (line) {
        line.innerHTML = '아이맞이지원금 <b>' + won(nw.grant) + '</b> · 아동기본수당 <b>' + won(nw.allow24) +
          '</b> · 가정보육 가산금 <b>' + won(nw.care24) + '</b>';
      }
    } else {
      if (big) big.innerHTML = fmt(od.total24) + '<small>원</small>';
      if (line) {
        line.innerHTML = '첫만남이용권 <b>' + won(od.grant) + '</b> · 부모급여 <b>' + won(od.pay0 + od.pay1) +
          '</b> · 아동수당 <b>' + won(od.allow) + '</b>';
      }
    }

    var t12 = $('res-total-12');
    var tOld = $('res-old-24');
    var tDiff = $('res-diff-24');
    var l12 = $('tile-l12'), lOld = $('tile-lold'), lDiff = $('tile-ldiff');
    if (hasNew) {
      if (l12) l12.textContent = '12개월 누적';
      if (lOld) lOld.textContent = '2026 기존 제도 24개월';
      if (lDiff) lDiff.textContent = '2026 대비 증감 (24개월)';
      if (t12) t12.textContent = won(nw.total12);
      if (tOld) tOld.textContent = won(od.total24);
      if (tDiff) tDiff.textContent = signed(diff24);
    } else {
      if (l12) l12.textContent = '기존 제도 12개월 누적';
      if (lOld) lOld.textContent = '기존 제도 24개월 누적';
      if (lDiff) lDiff.textContent = '2027 개편안 24개월 (비교)';
      if (t12) t12.textContent = won(od.total12);
      if (tOld) tOld.textContent = won(od.total24);
      if (tDiff) tDiff.textContent = won(nw.total24);
    }

    /* 계산식 상세 */
    var bd = $('res-breakdown');
    if (bd) {
      var rows = [];
      if (hasNew) {
        rows.push(row('아이맞이지원금', RANK_LABEL[S.rank] + ' ' + manwon(GRANT[S.rank]) + (S.area === 'pref' ? ' + 우대지역 500만 원' : '') + ' · 출생 후 1년 분기 4회 현금', won(nw.grant)));
        rows.push(row('아동기본수당 (24개월)', '월 ' + won(nw.allowMonthly) + '(현금 ' + won(nw.allowMonthly / 2) + ' + 상품권 ' + won(nw.allowMonthly / 2) + ') × 24개월', won(nw.allow24)));
        rows.push(row('0~1세 가정보육 가산금', '월 ' + won(CARE_BONUS) + '(현금) × ' + nw.careMonths + '개월', won(nw.care24)));
        rows.push(row('24개월 누적 합계', '아이맞이지원금 + 아동기본수당 + 가정보육 가산금', won(nw.total24), true));
        rows.push(row('12개월 누적 합계', '아이맞이지원금 + 아동기본수당 12개월 + 가산금 ' + Math.min(12, nw.careMonths) + '개월', won(nw.total12)));
        rows.push(row('현금 지급분 (24개월)', '아이맞이지원금 + 아동기본수당 현금 절반 + 가정보육 가산금', won(nw.cash24)));
        rows.push(row('지역사랑상품권 등 (24개월)', '아동기본수당 상품권 절반 × 24개월', won(nw.voucher24)));
        rows.push(row('2026 기존 제도 24개월', '첫만남이용권 ' + won(od.grant) + ' + 부모급여 ' + won(od.pay0 + od.pay1) + ' + 아동수당 ' + won(od.allow), won(od.total24)));
        rows.push(row('2026 대비 증감 (24개월)', '2027 개편안 − 2026 기존 제도', signed(diff24), true));
      } else {
        rows.push(row('첫만남이용권', RANK_LABEL[S.rank] + ' ' + manwon(od.grant) + ' · 기존 제도', won(od.grant)));
        rows.push(row('부모급여 (24개월)', '0세 월 100만 원 × 12개월 + 1세 월 50만 원 × 12개월', won(od.pay0 + od.pay1)));
        rows.push(row('아동수당 (24개월)', '월 10만 원 × 24개월', won(od.allow)));
        rows.push(row('기존 제도 24개월 누적', '첫만남이용권 + 부모급여 + 아동수당', won(od.total24), true));
        rows.push(row('기존 제도 12개월 누적', '첫만남이용권 + 부모급여 0세 12개월 + 아동수당 12개월', won(od.total12)));
        rows.push(row('2027 개편안 24개월 (비교)', '아이맞이지원금 + 아동기본수당 + 가정보육 가산금', won(nw.total24)));
      }
      bd.innerHTML = rows.join('');
    }

    /* 2026 기존 vs 2027 개편 비교표 */
    var body = $('compare-body');
    if (body) {
      var items = [
        { key: '2026', label: '2026 기존 제도', sub: '첫만남이용권 + 부모급여 + 아동수당', t12: od.total12, t24: od.total24 },
        { key: '2027', label: '2027 개편안', sub: '아이맞이지원금 + 아동기본수당 + 가정보육 가산금', t12: nw.total12, t24: nw.total24 }
      ];
      var html = '';
      items.forEach(function (it) {
        var d = it.t24 - od.total24;
        var dTxt = it.key === '2026' ? '기준' : signed(d);
        var dCls = (it.key === '2026' || d === 0) ? 'diff-zero' : (d > 0 ? 'diff-up' : 'diff-zero');
        var pickKey = hasNew ? '2027' : '2026';
        html += '<tr' + (it.key === pickKey ? ' class="is-pick"' : '') + '>' +
          '<td class="ct-title">' + it.label + '<small>' + it.sub + '</small></td>' +
          '<td class="num" data-label="12개월 누적">' + won(it.t12) + '</td>' +
          '<td class="num" data-label="24개월 누적">' + won(it.t24) + '</td>' +
          '<td class="num ' + dCls + '" data-label="24개월 증감">' + dTxt + '</td>' +
          '</tr>';
      });
      body.innerHTML = html;
    }

    var bn = $('birth-note');
    if (bn) bn.textContent = info.birthNote;
    var rbn = $('res-birth-note');
    if (rbn) rbn.textContent = info.resNote;

    renderSchedule(dt, period, nw, od, hasNew);
    renderCash(nw, od, hasNew);
    last = { dt: dt, period: period, hasNew: hasNew, nw: nw, od: od, diff24: diff24 };
  }

  function row(label, em, value, pick) {
    return '<div class="bd-row' + (pick ? ' is-pick' : '') + '"><div class="bd-l"><b>' + esc(label) + '</b><em>' + esc(em) + '</em></div><b>' + esc(value) + '</b></div>';
  }

  var last = null;

  /* ---------- 지급 일정 탭 ---------- */
  function renderSchedule(dt, period, nw, od, hasNew) {
    var ol = $('sched-list');
    if (!ol) return;
    var html = '';
    if (!hasNew) {
      html = '<li class="tl-item"><b>기존 제도 대상 (2026년 12월 31일 이전 출생)</b><span>아이맞이지원금·아동기본수당은 2027년 1월 1일 이후 출생아부터 적용됩니다. 이 아이는 기존 제도(첫만남이용권·부모급여·아동수당)가 적용됩니다.</span></li>';
      ol.innerHTML = html;
      return;
    }
    var quarterly = Math.round(nw.grant / 4);
    var labels = ['1회차', '2회차', '3회차', '4회차'];
    for (var i = 0; i < 4; i++) {
      var m = addMonths(dt, i * 3);
      html += '<li class="tl-item' + (i === 0 ? ' is-key' : '') + '"><b>' + labels[i] + ' — ' + monthLabel(m) + '</b><span>아이맞이지원금 ' + won(quarterly) + ' (총 ' + won(nw.grant) + '의 1/4) · 아동기본수당·가정보육 가산금은 매월 지급</span></li>';
    }
    html += '<li class="tl-item"><b>매월 — 아동기본수당 ' + won(nw.allowMonthly) + (nw.careMonths > 0 ? ' + 가정보육 가산금 ' + won(CARE_BONUS) : '') + '</b><span>아동기본수당은 현금 ' + won(nw.allowMonthly / 2) + ' + 지역사랑상품권 등 ' + won(nw.allowMonthly / 2) + '으로 나뉘어 지급됩니다. 아동기본수당은 13세 생일이 도래하는 달의 전달까지 이어집니다.</span></li>';
    ol.innerHTML = html;
  }

  /* ---------- 현금 vs 상품권 표 ---------- */
  function renderCash(nw, od, hasNew) {
    var body = $('cash-body');
    if (!body) return;
    var html = '';
    if (hasNew) {
      html += '<tr><td class="ct-title">아이맞이지원금<small>' + RANK_LABEL[S.rank] + (S.area === 'pref' ? ' · 우대지역 +500만 원' : '') + '</small></td><td data-label="지급 방식">현금 · 분기 4회</td><td class="num" data-label="24개월 금액">' + won(nw.grant) + '</td></tr>';
      html += '<tr><td class="ct-title">아동기본수당 — 현금<small>월 ' + won(nw.allowMonthly / 2) + ' × 24개월</small></td><td data-label="지급 방식">매월 현금</td><td class="num" data-label="24개월 금액">' + won(nw.allowMonthly / 2 * 24) + '</td></tr>';
      html += '<tr><td class="ct-title">아동기본수당 — 상품권<small>월 ' + won(nw.allowMonthly / 2) + ' × 24개월</small></td><td data-label="지급 방식">지역사랑상품권 등</td><td class="num" data-label="24개월 금액">' + won(nw.voucher24) + '</td></tr>';
      html += '<tr><td class="ct-title">가정보육 가산금<small>월 ' + won(CARE_BONUS) + ' × ' + nw.careMonths + '개월</small></td><td data-label="지급 방식">매월 현금 · 0~1세</td><td class="num" data-label="24개월 금액">' + won(nw.care24) + '</td></tr>';
      html += '<tr class="is-pick"><td class="ct-title">합계 (24개월)</td><td data-label="지급 방식">현금 ' + won(nw.cash24) + ' · 상품권 ' + won(nw.voucher24) + '</td><td class="num" data-label="24개월 금액">' + won(nw.total24) + '</td></tr>';
    } else {
      html += '<tr><td class="ct-title">첫만남이용권<small>' + RANK_LABEL[S.rank] + ' · 기존 제도</small></td><td data-label="지급 방식">바우처</td><td class="num" data-label="24개월 금액">' + won(od.grant) + '</td></tr>';
      html += '<tr><td class="ct-title">부모급여<small>0세 월 100만·1세 월 50만 원</small></td><td data-label="지급 방식">현금 · 매월</td><td class="num" data-label="24개월 금액">' + won(od.pay0 + od.pay1) + '</td></tr>';
      html += '<tr><td class="ct-title">아동수당<small>월 10만 원 × 24개월</small></td><td data-label="지급 방식">현금 · 매월</td><td class="num" data-label="24개월 금액">' + won(od.allow) + '</td></tr>';
      html += '<tr class="is-pick"><td class="ct-title">합계 (24개월)</td><td data-label="지급 방식">기존 제도</td><td class="num" data-label="24개월 금액">' + won(od.total24) + '</td></tr>';
    }
    body.innerHTML = html;
  }

  /* ---------- 입력 동기화 ---------- */
  function syncInputs() {
    var b = $('in-birth');
    if (b && document.activeElement !== b) b.value = S.birth;
    $$('[data-rank]').forEach(function (x) { x.setAttribute('aria-pressed', Number(x.getAttribute('data-rank')) === S.rank ? 'true' : 'false'); });
    $$('[data-area]').forEach(function (x) { x.setAttribute('aria-pressed', x.getAttribute('data-area') === S.area ? 'true' : 'false'); });
    $$('[data-care]').forEach(function (x) { x.setAttribute('aria-pressed', Number(x.getAttribute('data-care')) === S.care ? 'true' : 'false'); });
  }

  /* ---------- 결과 복사 ---------- */
  function copyResult() {
    if (!last) return;
    var nw = last.nw, od = last.od;
    var lines = [];
    lines.push('[번제로 2027 아이맞이지원금·아동기본수당 계산기]');
    lines.push('· 출생' + (last.hasNew ? '예정일' : '일') + ': ' + dateLabel(last.dt) + ' · ' + RANK_LABEL[S.rank] + ' · ' + AREA_LABEL[S.area] + ' · ' + CARE_LABEL[S.care]);
    if (last.hasNew) {
      lines.push('· 아이맞이지원금: ' + won(nw.grant));
      lines.push('· 아동기본수당: 월 ' + won(nw.allowMonthly) + ' × 24개월 = ' + won(nw.allow24));
      lines.push('· 0~1세 가정보육 가산금: 월 ' + won(CARE_BONUS) + ' × ' + nw.careMonths + '개월 = ' + won(nw.care24));
      lines.push('· 12개월 누적: ' + won(nw.total12));
      lines.push('· 24개월 누적: ' + won(nw.total24));
      lines.push('· 현금/상품권: 현금 ' + won(nw.cash24) + ' · 지역사랑상품권 등 ' + won(nw.voucher24));
      lines.push('· 2026 기존 제도 24개월: ' + won(od.total24) + ' (' + signed(last.diff24) + ')');
    } else {
      lines.push('· 2026년 12월 31일 이전 출생으로 기존 제도가 적용됩니다.');
      lines.push('· 24개월 누적(기존 제도): ' + won(od.total24));
      lines.push('· 12개월 누적(기존 제도): ' + won(od.total12));
    }
    lines.push('2027년 예산 확정 내용과 발표 자료 기반 참고용이며, 실제 지급액·지급 일정은 관련 법령 개정과 사업 공고에 따라 달라질 수 있습니다.');
    copyText(lines.join('\n'), '계산 결과를 복사했습니다.');
  }

  /* ---------- 탭 ---------- */
  var TAB_IDS = { calc: 'panel-calc', schedule: 'panel-schedule', guide: 'panel-guide' };

  function tabFromUrl() {
    var h = (location.hash || '').replace('#', '');
    if (h === 'schedule') return 'schedule';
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
        var keys = ['calc', 'schedule', 'guide'];
        var cur = keys.indexOf(btn.getAttribute('data-tab'));
        var next = keys[(cur + (e.key === 'ArrowRight' ? 1 : keys.length - 1)) % keys.length];
        showTab(next, true);
        var nt = document.getElementById('tab-' + next);
        if (nt) nt.focus();
      });
    });

    var b = $('in-birth');
    if (b) {
      b.addEventListener('change', function () {
        if (parseBirth(b.value)) { S.birth = b.value; save(); renderCalc(); }
        else { toast('출생예정일을 날짜 형식으로 골라 주시기 바랍니다.'); syncInputs(); }
      });
      b.addEventListener('input', function () {
        if (parseBirth(b.value)) { S.birth = b.value; save(); renderCalc(); }
      });
    }

    document.addEventListener('click', function (e) {
      var t = e.target && e.target.closest ? e.target.closest('button') : null;
      if (!t) return;
      if (t.hasAttribute('data-rank')) {
        S.rank = Number(t.getAttribute('data-rank')); save(); syncInputs(); renderCalc();
        toast(RANK_LABEL[S.rank] + ' 기준으로 계산했습니다.');
        return;
      }
      if (t.hasAttribute('data-area')) {
        S.area = t.getAttribute('data-area'); save(); syncInputs(); renderCalc();
        toast(AREA_LABEL[S.area] + ' 기준으로 계산했습니다.');
        return;
      }
      if (t.hasAttribute('data-care')) {
        S.care = Number(t.getAttribute('data-care')); save(); syncInputs(); renderCalc();
        toast('어린이집 시작월을 ' + CARE_LABEL[S.care] + '로 설정했습니다.');
        return;
      }
      if (t.id === 'copy-result') { copyResult(); return; }
    });

    window.addEventListener('hashchange', function () { showTab(tabFromUrl(), false); });
  }

  function init() {
    load();
    syncInputs();
    renderCalc();
    bindAll();
    showTab(tabFromUrl(), false);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
