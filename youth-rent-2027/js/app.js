/* ==========================================================================
   🏠 2027 청년월세 특별지원·월세 세액공제 계산기 — 번제로 (번거로움 ZERO)
   - 청년월세 특별지원: 2027년 소득요건 기준 중위소득 100% 이하(1인 월 274만 원),
     월 최대 20만 원 × 최대 24개월(총 480만 원). 2026년 기준 60%(1인 월 154만 원).
   - 월세 세액공제: 2026년 한도 1,000만 원 → 2027년 1,400만 원,
     총급여 5,500만 원 이하 17% · 8,000만 원 이하 15% · 청년 15~34세 17% 우대(2027~2029년 지급분).
   - 저장: localStorage 'bunzero.youthrent2027.v1' (이 기기에만, 서버 전송 0)
   ========================================================================== */
(function () {
  'use strict';

  var STORE_KEY = 'bunzero.youthrent2027.v1';
  var INC_2026 = 1540000;     /* 2026 기준 중위소득 60% (1인 가구 약 154만 원) */
  var INC_2027 = 2740000;     /* 2027 기준 중위소득 100% (1인 가구 월 274만 원) */
  var LIMIT_2026 = 10000000;  /* 2026년 귀속 월세 세액공제 한도 1,000만 원 */
  var LIMIT_2027 = 14000000;  /* 2027년 귀속 한도 1,400만 원 */
  var RATE_LOW = 0.17;        /* 총급여 5,500만 원 이하 */
  var RATE_MID = 0.15;        /* 총급여 5,500만 원 초과 ~ 8,000만 원 이하 */
  var RATE_YOUTH = 0.17;      /* 2027년 청년 15~34세 우대 */
  var SUPPORT_MONTHLY = 200000;
  var SUPPORT_MONTHS = 24;

  var GROSS_LABEL = {
    low: '총급여 5,500만 원 이하',
    mid: '총급여 5,500만 원 초과~8,000만 원 이하',
    high: '총급여 8,000만 원 초과'
  };

  var S = {
    age: 27, home: 'no', sep: 'yes', income: 2500000, orig: 'unknown', hist: 'no',
    rent: 12000000, gross: 'mid', youth: 'yes'
  };

  /* ---------- 도우미 ---------- */
  function $(id) { return document.getElementById(id); }
  function $$(sel) { return Array.prototype.slice.call(document.querySelectorAll(sel)); }
  function fmt(n) { return Math.round(n).toLocaleString('ko-KR'); }
  function won(n) { return fmt(n) + '원'; }
  function signed(n) { return (n > 0 ? '+' : (n < 0 ? '−' : '')) + won(Math.abs(n)); }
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
      if (typeof o.age === 'number' && isFinite(o.age)) S.age = Math.max(0, Math.min(99, Math.round(o.age)));
      if (o.home === 'yes' || o.home === 'no') S.home = o.home;
      if (o.sep === 'yes' || o.sep === 'no' || o.sep === 'na') S.sep = o.sep;
      if (typeof o.income === 'number' && isFinite(o.income)) S.income = Math.max(0, Math.min(50000000, Math.round(o.income)));
      if (o.orig === 'ok' || o.orig === 'no' || o.orig === 'unknown') S.orig = o.orig;
      if (o.hist === 'no' || o.hist === 'full') S.hist = o.hist;
      if (typeof o.rent === 'number' && isFinite(o.rent)) S.rent = Math.max(0, Math.min(100000000, Math.round(o.rent)));
      if (o.gross === 'low' || o.gross === 'mid' || o.gross === 'high') S.gross = o.gross;
      if (o.youth === 'yes' || o.youth === 'no') S.youth = o.youth;
    } catch (e) { /* 저장값이 깨졌으면 기본값 사용 */ }
  }
  function save() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(S)); } catch (e) { /* 저장 실패는 무시 */ }
  }

  /* ---------- 청년월세 특별지원 자격 진단 ---------- */
  var CHECK = {
    ok: {
      cls: 'is-ok', label: '신청 가능성 높음', sub: '2026·2027 기준 모두 충족',
      title: '2027년 청년월세 특별지원 대상으로 보입니다',
      line: '무주택·분리 거주·소득요건을 모두 충족한다고 답했습니다. 실제 선정 여부는 2027년 모집 공고와 복지로·지자체 심사에 따릅니다.',
      next: [
        '<b>모집 공고 확인</b> — 2027년 신청 일정과 원가구 소득·재산 기준은 아직 공고 전입니다. 복지로 공고를 확인하시기 바랍니다.',
        '<b>서류 준비</b> — 임대차계약서, 월세 이체 내역, 주민등록등본, 소득 증빙을 미리 준비합니다.',
        '<b>가구 소득 유지</b> — 선정 후 24개월 동안 소득·재산·거주 요건을 계속 유지해야 합니다.',
        '<b>월 지원액</b> — 월세가 20만 원 이상이면 월 최대 20만 원 × 24개월 = 총 480만 원입니다.'
      ]
    },
    relaxed: {
      cls: 'is-ok', label: '2027 완화 기준 충족', sub: '2026 기준 초과 · 2027 기준 이하',
      title: '2027년부터 신청할 수 있는 소득 구간입니다',
      line: '청년가구 월 소득이 2026년 기준(중위소득 60% 이하, 1인 가구 약 154만 원)은 넘지만 2027년 완화 기준(중위소득 100% 이하, 1인 가구 월 274만 원) 이하입니다. 2027년부터는 소득 공제 없이 이 기준을 그대로 적용합니다.',
      next: [
        '<b>2027년 기준 적용</b> — 2027년 예산 확정으로 소득요건이 중위소득 100% 이하로 완화됩니다(2026.12.22. 「2027년 경제정책방향」).',
        '<b>원가구 소득 확인</b> — 30세 미만이면 부모를 포함한 원가구 소득요건도 확인합니다.',
        '<b>모집 공고 확인</b> — 2027년 신청 일정과 세부 요건은 공고 전입니다.',
        '<b>서류 준비</b> — 임대차계약서, 월세 이체 내역, 주민등록등본, 소득 증빙을 준비합니다.'
      ]
    },
    income: {
      cls: 'is-bad', label: '소득요건 초과', sub: '2027 기준 1인 월 274만 원 초과',
      title: '2027년 기준(1인 가구 월 274만 원)을 초과합니다',
      line: '청년가구 월 소득이 2027년 기준 중위소득 100%(1인 가구 월 274만 원)를 넘습니다. 2인 이상 가구는 기준 중위소득 100% 금액이 달라지므로 2027년 공고를 확인하시기 바랍니다.',
      next: [
        '<b>가구원 수 기준 확인</b> — 2인 이상 가구는 기준 중위소득 100% 금액이 달라집니다.',
        '<b>소득 기준 확인</b> — 소득은 세전 기준으로 산정하므로 근로소득 원천징수영수증·소득금액증명원으로 확인합니다.',
        '<b>다른 지원</b> — 월세 세액공제(연말정산)와 전월세 안전점검 도구를 함께 확인하시기 바랍니다.'
      ]
    },
    origNo: {
      cls: 'is-bad', label: '원가구 소득요건 확인 필요', sub: '부모 포함 원가구 소득 기준',
      title: '원가구(부모 포함) 소득요건을 초과했습니다',
      line: '30세 미만이면서 부모와 따로 사는 경우 부모를 포함한 원가구 소득요건도 봅니다. 2026년 기준 원가구 소득은 기준 중위소득 100% 이하여야 했으며, 2027년 기준은 공고에서 확인하시기 바랍니다.',
      next: [
        '<b>원가구 기준 확인</b> — 2027년 원가구 소득 기준은 모집 공고에서 확정됩니다.',
        '<b>30세 이상·혼인</b> — 30세 이상이거나 혼인한 경우(미혼부모 등 포함)는 원가구 소득을 보지 않습니다.',
        '<b>복지로 상담</b> — 복지로 또는 주민센터에서 원가구 소득 산정 방식을 확인합니다.'
      ]
    },
    origUnknown: {
      cls: 'is-warn', label: '확인 필요', sub: '원가구(부모) 소득요건 확인 필요',
      title: '원가구 소득요건을 확인하시기 바랍니다',
      line: '30세 미만이면서 부모와 따로 사는 경우 부모를 포함한 원가구 소득요건도 확인합니다. ‘모르겠음’으로 답했으므로 복지로·주민센터에서 확인하시기 바랍니다.',
      next: [
        '<b>원가구 소득요건</b> — 2026년 기준 원가구 소득 기준 중위소득 100% 이하. 2027년 기준은 공고 전입니다.',
        '<b>30세 이상·혼인</b> — 30세 이상이거나 혼인한 경우는 원가구 소득을 보지 않으므로 3번 문항에서 ‘해당 없음’을 고르시기 바랍니다.',
        '<b>서류 준비</b> — 부모 가구의 소득·재산 확인 서류가 필요할 수 있습니다.'
      ]
    },
    home: {
      cls: 'is-bad', label: '무주택 요건 미충족', sub: '주택·분양권·입주권 보유',
      title: '주택을 보유하고 있어 대상이 아닙니다',
      line: '본인 또는 배우자 명의의 주택(분양권·입주권 포함)이 있으면 청년월세 특별지원 대상이 아닙니다.',
      next: [
        '<b>무주택 요건</b> — 본인과 배우자 모두 주택·분양권·입주권이 없어야 합니다.',
        '<b>다른 지원</b> — 월세 세액공제도 무주택 세대주·세대원 요건이 있습니다. 반드시 무주택 여부를 확인하시기 바랍니다.',
        '<b>복지로 상담</b> — 처분 시점·기준일 등 세부 기준은 모집 공고를 확인하시기 바랍니다.'
      ]
    },
    sep: {
      cls: 'is-bad', label: '거주 요건 미충족', sub: '부모·혈족 집 · 공공임대',
      title: '부모·혈족 집이나 공공임대에 사는 경우 대상이 아닙니다',
      line: '부모·형제자매 등 2촌 이내 혈족의 집을 빌린 경우나 공공임대주택에 거주하는 경우에는 청년월세 특별지원을 받을 수 없습니다.',
      next: [
        '<b>거주 요건</b> — 부모와 따로 살며, 부모·2촌 이내 혈족의 집이 아닌 곳에서 임차해야 합니다.',
        '<b>공공임대 제외</b> — 공공임대주택 거주자는 대상에서 제외됩니다.',
        '<b>다른 지원</b> — 월세 세액공제는 국민주택규모·기준시가 요건을 충족하지 않으면 받을 수 있습니다.'
      ]
    },
    age: {
      cls: 'is-bad', label: '나이 요건 확인', sub: '만 19~34세 (군 복무기간 연장 추진)',
      title: '지원 대상 나이를 확인하시기 바랍니다',
      line: '청년월세 특별지원은 만 19~34세 무주택 청년이 대상입니다. 2027년에는 군 복무 기간만큼 지원 나이 상한을 연장하는 방안이 추진됩니다.',
      next: [
        '<b>나이 계산</b> — 만 나이는 생일이 지나야 1살이 올라갑니다. 2026년 기준 만 19~34세입니다.',
        '<b>군 복무 기간</b> — 군 복무 기간만큼 연령 상한을 연장하는 방안이 추진 중이며 세부 기준은 공고 전입니다.',
        '<b>2027년 공고</b> — 최종 나이 기준은 모집 공고에서 확인하시기 바랍니다.'
      ]
    },
    hist: {
      cls: 'is-bad', label: '재수급 어려움', sub: '24개월 모두 수령 · 생애 1회',
      title: '이미 24개월을 모두 받아 재수급이 어렵습니다',
      line: '청년월세 특별지원은 생애 1회, 최대 24개월 지원입니다. 과거 특별지원으로 24개월을 모두 받은 경우 다시 지원받을 수 없습니다(2026년 공고 기준).',
      next: [
        '<b>수급 이력 확인</b> — 24개월을 다 받지 않았다면 남은 기간만 받을 수 있는지 복지로에서 확인합니다.',
        '<b>월세 세액공제</b> — 연말정산 월세 세액공제는 별개 제도이므로 요건을 충족하면 받을 수 있습니다.',
        '<b>지자체 지원</b> — 지자체 자체 월세 지원 사업이 있는지 확인해 보시기 바랍니다.'
      ]
    },
    none: {
      cls: '', label: '진단 전', sub: '6문항 응답 대기',
      title: '답을 고르면 2027년 신청 가능성이 표시됩니다',
      line: '위 문항은 이 기기에서만 계산되며 서버로 전송되지 않습니다. 답을 고르면 가능성 등급과 다음 조치가 바로 표시됩니다.',
      next: []
    }
  };

  function gradeKey() {
    if (S.hist === 'full') return 'hist';
    if (S.home === 'yes') return 'home';
    if (S.sep === 'no') return 'sep';
    if (!(S.age >= 19 && S.age <= 34)) return 'age';
    if (S.sep === 'yes') {
      if (S.orig === 'no') return 'origNo';
      if (S.orig === 'unknown') return 'origUnknown';
    }
    if (S.income > INC_2027) return 'income';
    if (S.income > INC_2026) return 'relaxed';
    return 'ok';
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
    var ref = $('check-ref');
    if (ref) {
      if (S.income > 0) {
        var ratio = Math.round(S.income / INC_2027 * 100);
        ref.textContent = '참고: 청년가구 월 소득 ' + won(S.income) + '은 2027년 기준 중위소득 100%(1인 가구 월 ' + won(INC_2027) +
          ')의 ' + ratio + '% 수준입니다. 월세가 20만 원 이상이면 최대 지원액은 월 20만 원 × 24개월 = ' + won(SUPPORT_MONTHLY * SUPPORT_MONTHS) + '입니다.';
      }
    }
  }

  /* ---------- 월세 세액공제 계산 ---------- */
  function calcTax(year, rent, gross, youth) {
    var limit = year === 2027 ? LIMIT_2027 : LIMIT_2026;
    var base = Math.min(rent, limit);
    var rate = 0, rateLabel = '공제 대상 아님';
    if (gross !== 'high') {
      if (year === 2027 && youth === 'yes') { rate = RATE_YOUTH; rateLabel = '17% (청년 우대)'; }
      else if (gross === 'low') { rate = RATE_LOW; rateLabel = '17%'; }
      else { rate = RATE_MID; rateLabel = '15%'; }
    }
    var credit = Math.round(base * rate);
    return { year: year, limit: limit, base: base, rate: rate, rateLabel: rateLabel, credit: credit };
  }

  function renderTax() {
    var c26 = calcTax(2026, S.rent, S.gross, S.youth);
    var c27 = calcTax(2027, S.rent, S.gross, S.youth);
    var diff = c27.credit - c26.credit;
    var high = (S.gross === 'high');

    var hero = $('tax-hero');
    if (hero) hero.classList.toggle('is-bad', high);
    var badge = $('tax-badge');
    if (badge) {
      badge.textContent = high ? '2027 · 공제 대상 아님 (총급여 8,000만 원 초과)'
        : ('2027 · ' + c27.rateLabel + ' · 한도 1,400만 원' + (S.youth === 'yes' ? '' : ''));
    }
    var title = $('tax-title');
    if (title) {
      title.textContent = '연간 월세 ' + won(S.rent) + ' · ' + GROSS_LABEL[S.gross] + (S.youth === 'yes' ? ' · 만 15~34세 청년' : ' · 청년 아님');
    }
    var big = $('tax-big');
    if (big) big.innerHTML = fmt(c27.credit) + '<small>원</small>';
    var line = $('tax-line');
    if (line) {
      if (high) line.innerHTML = '총급여 8,000만 원(종합소득금액 7,000만 원) 초과 — 월세 세액공제 대상이 아닙니다.';
      else line.innerHTML = '2026년 <b>' + won(c26.credit) + '</b> → 2027년 <b>' + won(c27.credit) + '</b> · 절세 증가 <b>' + signed(diff) + '</b>';
    }
    var t26 = $('tax-2026'); if (t26) t26.textContent = won(c26.credit);
    var t27 = $('tax-2027'); if (t27) t27.textContent = won(c27.credit);
    var td = $('tax-diff'); if (td) td.textContent = signed(diff);

    var bd = $('tax-breakdown');
    if (bd) {
      var rows = [];
      rows.push(row('연간 월세액', '실제 지급한 월세 합계(현금영수증·계좌이체 등)', won(S.rent)));
      rows.push(row('2026년 공제 대상 월세', 'min(연간 월세, 한도 1,000만 원)', won(c26.base)));
      rows.push(row('2026년 공제율', GROSS_LABEL[S.gross] + ' · 2026년은 청년 우대 없음', c26.rateLabel));
      rows.push(row('2026년 세액공제액', won(c26.base) + ' × ' + Math.round(c26.rate * 100) + '%', won(c26.credit)));
      rows.push(row('2027년 공제 대상 월세', 'min(연간 월세, 한도 1,400만 원)', won(c27.base)));
      rows.push(row('2027년 공제율', S.youth === 'yes' && !high ? '만 15~34세 청년 · 총급여와 관계없이 17% 우대' : GROSS_LABEL[S.gross], c27.rateLabel));
      rows.push(row('2027년 세액공제액', won(c27.base) + ' × ' + Math.round(c27.rate * 100) + '%', won(c27.credit), true));
      rows.push(row('절세 증가액', '2027년 세액공제 − 2026년 세액공제', signed(diff), true));
      rows.push(row('한도 확대로 추가된 공제 대상 월세', '2027년 공제 대상 월세 − 2026년 공제 대상 월세', won(c27.base - c26.base)));
      rows.push(row('2027년 최대 공제 가능액', '한도 1,400만 원 × 내 공제율 ' + Math.round(c27.rate * 100) + '%', won(Math.round(LIMIT_2027 * c27.rate))));
      bd.innerHTML = rows.join('');
    }

    var body = $('compare-body');
    if (body) {
      var items = [
        { key: '2026', label: '2026년 귀속', sub: '2027년 1~2월 연말정산 · 한도 1,000만 원', c: c26 },
        { key: '2027', label: '2027년 귀속', sub: '2028년 1~2월 연말정산 · 한도 1,400만 원·청년 17%', c: c27 }
      ];
      var html = '';
      items.forEach(function (it) {
        var d = it.c.credit - c26.credit;
        var dTxt = it.key === '2026' ? '기준' : signed(d);
        var dCls = (it.key === '2026' || d === 0) ? 'diff-zero' : 'diff-up';
        html += '<tr' + (it.key === '2027' ? ' class="is-pick"' : '') + '>' +
          '<td class="ct-title">' + it.label + '<small>' + it.sub + '</small></td>' +
          '<td class="num" data-label="공제 대상 월세">' + won(it.c.base) + '</td>' +
          '<td class="num" data-label="공제율">' + it.c.rateLabel + '</td>' +
          '<td class="num" data-label="세액공제">' + won(it.c.credit) + '</td>' +
          '<td class="num ' + dCls + '" data-label="2026 대비">' + dTxt + '</td>' +
          '</tr>';
      });
      body.innerHTML = html;
    }

    var note = $('tax-note');
    if (note) {
      if (high) {
        note.textContent = '총급여 8,000만 원(종합소득금액 7,000만 원)을 초과하면 월세 세액공제 대상이 아닙니다. 총급여는 원천징수영수증의 ‘총급여’ 칸으로 확인하시기 바랍니다.';
      } else {
        note.textContent = '월세 세액공제 한도 상향(연 1,000만 → 1,400만 원)과 청년 17% 우대 공제율은 2026년 12월 2일 국회 본회의를 통과한 조세특례제한법 개정안 내용으로, 공포 절차가 남아 있습니다. 2027년 1월 1일 이후 지급한 월세분부터 적용됩니다.';
      }
    }

    lastTax = { c26: c26, c27: c27, diff: diff };
  }

  function row(label, em, value, pick) {
    return '<div class="bd-row' + (pick ? ' is-pick' : '') + '"><div class="bd-l"><b>' + esc(label) + '</b><em>' + esc(em) + '</em></div><b>' + esc(value) + '</b></div>';
  }

  var lastTax = null;

  /* ---------- 입력 동기화 ---------- */
  function syncInputs() {
    var age = $('in-age');
    if (age && document.activeElement !== age) age.value = String(S.age);
    var inc = $('in-income');
    if (inc && document.activeElement !== inc) inc.value = fmt(S.income);
    var incR = $('in-income-range');
    if (incR) {
      var rvI = Math.max(500000, Math.min(5000000, S.income));
      incR.value = String(rvI);
      incR.style.setProperty('--pct', ((rvI - 500000) / (5000000 - 500000) * 100) + '%');
    }
    var rent = $('in-rent');
    if (rent && document.activeElement !== rent) rent.value = fmt(S.rent);
    var rentR = $('in-rent-range');
    if (rentR) {
      var rvR = Math.max(1000000, Math.min(30000000, S.rent));
      rentR.value = String(rvR);
      rentR.style.setProperty('--pct', ((rvR - 1000000) / (30000000 - 1000000) * 100) + '%');
    }
    $$('[data-home]').forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-home') === S.home ? 'true' : 'false'); });
    $$('[data-sep]').forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-sep') === S.sep ? 'true' : 'false'); });
    $$('[data-orig]').forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-orig') === S.orig ? 'true' : 'false'); });
    $$('[data-hist]').forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-hist') === S.hist ? 'true' : 'false'); });
    $$('[data-gross]').forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-gross') === S.gross ? 'true' : 'false'); });
    $$('[data-youth]').forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-youth') === S.youth ? 'true' : 'false'); });
    $$('[data-income-preset]').forEach(function (b) { b.setAttribute('aria-pressed', Number(b.getAttribute('data-income-preset')) === S.income ? 'true' : 'false'); });
    $$('[data-rent-preset]').forEach(function (b) { b.setAttribute('aria-pressed', Number(b.getAttribute('data-rent-preset')) === S.rent ? 'true' : 'false'); });
  }

  /* ---------- 결과 복사 ---------- */
  function copyTax() {
    if (!lastTax) return;
    var lines = [];
    lines.push('[번제로 2027 청년월세 특별지원·월세 세액공제 계산기]');
    lines.push('· 월세 세액공제: 연간 월세 ' + won(S.rent) + ' · ' + GROSS_LABEL[S.gross] + (S.youth === 'yes' ? ' · 만 15~34세 청년' : ''));
    lines.push('· 2026년 귀속(한도 1,000만 원 · ' + lastTax.c26.rateLabel + '): 세액공제 ' + won(lastTax.c26.credit));
    lines.push('· 2027년 귀속(한도 1,400만 원 · ' + lastTax.c27.rateLabel + '): 세액공제 ' + won(lastTax.c27.credit));
    lines.push('· 절세 증가액: ' + signed(lastTax.diff));
    lines.push('참고용 계산이며 실제 공제액은 결정세액 한도와 국세청 안내에 따라 달라집니다.');
    copyText(lines.join('\n'), '세액공제 계산 결과를 복사했습니다.');
  }

  /* ---------- 탭 ---------- */
  var TAB_IDS = { calc: 'panel-calc', tax: 'panel-tax', guide: 'panel-guide' };

  function tabFromUrl() {
    var h = (location.hash || '').replace('#', '');
    if (h === 'tax') return 'tax';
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
        var keys = ['calc', 'tax', 'guide'];
        var cur = keys.indexOf(btn.getAttribute('data-tab'));
        var next = keys[(cur + (e.key === 'ArrowRight' ? 1 : keys.length - 1)) % keys.length];
        showTab(next, true);
        var nt = document.getElementById('tab-' + next);
        if (nt) nt.focus();
      });
    });

    function bindNumber(inp, rng, key, min, max, rmin, rmax, after) {
      if (inp) {
        inp.addEventListener('input', function () {
          var v = parseInt(String(inp.value).replace(/[^0-9]/g, ''), 10);
          if (isNaN(v)) v = 0;
          v = Math.max(0, Math.min(max, v));
          S[key] = v; save();
          if (rng) {
            var rv = Math.max(rmin, Math.min(rmax, v));
            rng.value = String(rv);
            rng.style.setProperty('--pct', ((rv - rmin) / (rmax - rmin) * 100) + '%');
          }
          if (after) after();
        });
        inp.addEventListener('blur', function () {
          var v = parseInt(String(inp.value).replace(/[^0-9]/g, ''), 10);
          if (isNaN(v) || v < min) v = min;
          if (v > max) v = max;
          S[key] = v; save();
          inp.value = fmt(v);
          syncInputs();
          if (after) after();
        });
      }
      if (rng) {
        rng.addEventListener('input', function () {
          var v = Number(rng.value);
          S[key] = v; save();
          if (inp) inp.value = fmt(v);
          rng.style.setProperty('--pct', ((v - rmin) / (rmax - rmin) * 100) + '%');
          if (key === 'income') {
            $$('[data-income-preset]').forEach(function (b) { b.setAttribute('aria-pressed', Number(b.getAttribute('data-income-preset')) === v ? 'true' : 'false'); });
          }
          if (key === 'rent') {
            $$('[data-rent-preset]').forEach(function (b) { b.setAttribute('aria-pressed', Number(b.getAttribute('data-rent-preset')) === v ? 'true' : 'false'); });
          }
          if (after) after();
        });
      }
    }
    bindNumber($('in-age'), null, 'age', 0, 99, 0, 0, renderCheck);
    bindNumber($('in-income'), $('in-income-range'), 'income', 0, 50000000, 500000, 5000000, renderCheck);
    bindNumber($('in-rent'), $('in-rent-range'), 'rent', 1000000, 100000000, 1000000, 30000000, renderTax);

    document.addEventListener('click', function (e) {
      var t = e.target && e.target.closest ? e.target.closest('button') : null;
      if (!t) return;

      if (t.hasAttribute('data-home')) { S.home = t.getAttribute('data-home'); save(); syncInputs(); renderCheck(); return; }
      if (t.hasAttribute('data-sep')) { S.sep = t.getAttribute('data-sep'); save(); syncInputs(); renderCheck(); return; }
      if (t.hasAttribute('data-orig')) { S.orig = t.getAttribute('data-orig'); save(); syncInputs(); renderCheck(); return; }
      if (t.hasAttribute('data-hist')) { S.hist = t.getAttribute('data-hist'); save(); syncInputs(); renderCheck(); return; }
      if (t.hasAttribute('data-gross')) { S.gross = t.getAttribute('data-gross'); save(); syncInputs(); renderTax(); return; }
      if (t.hasAttribute('data-youth')) { S.youth = t.getAttribute('data-youth'); save(); syncInputs(); renderTax(); return; }
      if (t.hasAttribute('data-income-preset')) {
        var inc = Number(t.getAttribute('data-income-preset'));
        if (inc >= 0) { S.income = inc; save(); syncInputs(); renderCheck(); toast('청년가구 월 소득을 ' + won(inc) + '으로 설정했습니다.'); }
        return;
      }
      if (t.hasAttribute('data-rent-preset')) {
        var rn = Number(t.getAttribute('data-rent-preset'));
        if (rn >= 0) { S.rent = rn; save(); syncInputs(); renderTax(); toast('연간 월세액을 ' + won(rn) + '으로 설정했습니다.'); }
        return;
      }
      if (t.id === 'copy-tax') { copyTax(); return; }
    });

    window.addEventListener('hashchange', function () { showTab(tabFromUrl(), false); });
  }

  function init() {
    load();
    syncInputs();
    renderCheck();
    renderTax();
    bindAll();
    showTab(tabFromUrl(), false);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
