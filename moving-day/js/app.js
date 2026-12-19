/* ==========================================================================
   이사 D-day 체크리스트 + 손없는날 달력 — 번제로 (번거로움 ZERO)
   - 음력 변환: js/lunar.js (한국천문연구원/우주항공청 달력자료 기반, 1900~2050)
   - 이사 날짜를 고르면 D-30 ~ D+7 타임라인 자동 생성
   - 체크 상태는 이 브라우저의 localStorage에만 저장(서버 전송 없음)
   ========================================================================== */
(function () {
  'use strict';

  var LUNAR = window.BUNZERO_LUNAR;
  var STORE_KEY = 'bunzero_moving_v1';
  var WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];
  var CAL_YEARS = [2026, 2027];

  /* ---------- 체크리스트 항목 (offset: 이사일 기준 일수) ---------- */
  var PHASES = [
    { id: 'pre',   tag: 'D-30 ~ D-14', name: '견적 · 예약 · 정리' },
    { id: 'week',  tag: 'D-7 ~ D-1',   name: '정산 · 주소이전 · 마무리' },
    { id: 'day',   tag: 'D-day',       name: '잔금 · 열쇠 · 안전 확인' },
    { id: 'after', tag: 'D+1 ~ D+7',   name: '전입신고 · 확정일자 · 반환' }
  ];

  var ITEMS = [
    /* D-30 ~ D-14 */
    { id: 'date_check', phase: 'pre', d: -30, title: '이사 날짜 · 잔금일 · 계약 만료일 확인',
      desc: '새 집 잔금일과 구 집 계약 만료일을 달력에 적어 두시기 바랍니다. 계약 만료 2개월 전까지 갱신 통지를 안 하면 같은 조건으로 자동 연장(묵시적 갱신)됩니다.' },
    { id: 'quote', phase: 'pre', d: -30, title: '포장이사 · 용달 견적 2~3곳 비교',
      desc: '짐 양·엘리베이터 유무·사다리차 필요 여부를 알려 주고 받아 보시기 바랍니다. 이사 성수기(2~3월·월말)는 2~3주 전에 예약이 마감될 수 있습니다.' },
    { id: 'ladder', phase: 'pre', d: -21, title: '사다리차 · 엘리베이터 예약',
      desc: '아파트·빌라 관리사무소에 사다리차 사용 신청과 엘리베이터 예약을 합니다. 관리규약에 따라 사용 시간·요금이 정해져 있습니다.' },
    { id: 'waste', phase: 'pre', d: -14, title: '폐기물 스티커 · 대형폐기물 배출 신고',
      desc: '버릴 가구·가전은 지자체(주민센터·홈페이지)에 신고하고 수수료 스티커를 붙여 배출합니다. 수거일을 이사일 전으로 잡으시기 바랍니다.' },
    { id: 'address_list', phase: 'pre', d: -14, title: '주소 바꿀 곳 목록 만들기',
      desc: '은행·카드사·보험·통신사·건강보험공단·학교·어린이집. 전입신고 뒤 한 번에 바꾸면 빠뜨리지 않습니다.' },

    /* D-7 ~ D-1 */
    { id: 'utility', phase: 'week', d: -7, title: '관리비 · 공과금 정산 예약',
      desc: '관리사무소에 이사일을 알리고 관리비 정산 방법을 물어보시기 바랍니다. 도시가스는 이사 며칠 전에 전출 신청하면 미리 끊을 수 있습니다.' },
    { id: 'mail', phase: 'week', d: -5, title: '우편물 주소이전 신청',
      desc: '인터넷우체국(epost.go.kr)에서 무료 ‘주소이전 서비스’를 신청하면 새 주소로 우편물이 옮겨집니다. 전입신고 때 함께 신청할 수도 있습니다.' },
    { id: 'install', phase: 'week', d: -4, title: '인터넷 · TV · 정수기 이전 설치 예약',
      desc: '방문 시간을 이사 당일이나 D+1로 잡습니다. 인터넷·TV는 이사 1주 전에 예약하는 게 안전하고, 정수기는 이전 설치비가 붙을 수 있습니다.' },
    { id: 'finance', phase: 'week', d: -3, title: '금융 · 보험 · 통신사 주소 변경',
      desc: '은행·카드사·자동차보험·건강보험공단 앱이나 고객센터에서 주소를 바꿉니다. 전세대출·건강보험은 전입신고서 제출이 필요할 수 있습니다.' },
    { id: 'essentials', phase: 'week', d: -2, title: '꼭 챙길 것 한 상자 따로 싸기',
      desc: '신분증·계약서·도장·현금·상비약·충전기·첫날 쓸 침구. 이사 당일 마지막에 실리니 첫 상자로 챙기시기 바랍니다.' },
    { id: 'final_check', phase: 'week', d: -1, title: '잔금 · 열쇠 일정 최종 확인',
      desc: '새 집 잔금 지급 시간과 열쇠 수령 방법(부동산·임대인)을 다시 확인하고, 전세보증금을 돌려받을 계좌를 적어 두시기 바랍니다.' },
    { id: 'old_clean', phase: 'week', d: -1, title: '구 집 청소 · 쓰레기 배출 · 계량기 확인',
      desc: '원상복구와 대청소, 남은 짐을 정리하고 이사 당일 전후 계량기(전기·가스·수도) 숫자를 사진으로 남기시기 바랍니다.' },

    /* D-day */
    { id: 'balance', phase: 'day', d: 0, title: '잔금 지급 · 열쇠 수령',
      desc: '잔금은 이체 확인증을 남기고 열쇠·비밀번호·관리사무소 연락처를 받으시기 바랍니다. 전세라면 보증금 반환일도 함께 확인합니다.' },
    { id: 'meter', phase: 'day', d: 0, title: '계량기 지침 사진 찍기',
      desc: '이사 직후 전기·가스·수도 계량기 숫자를 사진으로 찍어 관리비·공과금 정산 분쟁을 막습니다.' },
    { id: 'damage', phase: 'day', d: 0, title: '이삿짐 파손 · 분실 확인',
      desc: '운송사가 갈 때까지 상자와 큰 가전을 꼼꼼히 확인하고, 파손은 그 자리에서 사진과 함께 알리시기 바랍니다.' },
    { id: 'move_in_office', phase: 'day', d: 0, title: '새 집 입주 신고 · 관리비 예치금',
      desc: '아파트·빌라 관리사무소에 입주를 알리고 관리비 예치금·주차 등록 방법을 물어보시기 바랍니다.' },

    /* D+1 ~ D+7 */
    { id: 'move_in', phase: 'after', d: 1, title: '전입신고 (이사한 날부터 14일 이내)',
      desc: '주민센터·정부24에서 신고합니다. 신분증·임대차계약서를 챙기고, 신고하면서 우편물 주소이전도 함께 신청할 수 있습니다. 늦으면 과태료가 붙을 수 있습니다.' },
    { id: 'fixed_date', phase: 'after', d: 1, title: '확정일자 받기',
      desc: '임대차계약서에 주민센터(또는 인터넷등기소)에서 확정일자를 받으면 후순위 세입자보다 먼저 보증금을 받을 권리(우선변제권)가 생깁니다.' },
    { id: 'opposability', phase: 'after', d: 1, title: '대항력 확인',
      desc: '전입신고를 마치고 그 집에 실제로 살기 시작하면 그 다음 날 0시부터 대항력이 생깁니다. 집주인이 바뀌어도 보증금을 지킬 수 있습니다.' },
    { id: 'lease_report', phase: 'after', d: 3, title: '주택임대차 신고 (30일 이내)',
      desc: '보증금 6천만 원 초과 또는 월세 30만 원 초과 계약은 계약일부터 30일 이내 신고합니다. 주민센터 또는 부동산거래관리시스템에서 임대인·임차인 모두 신고할 의무가 있습니다.' },
    { id: 'car_address', phase: 'after', d: 3, title: '자동차 주소이전 (30일 이내)',
      desc: '자동차등록사업소·자동차민원 대국민포털에서 사용본거지를 바꿉니다. 자동차보험·운전면허 주소도 함께 바꾸면 좋습니다.' },
    { id: 'sinking_fund', phase: 'after', d: 7, title: '장기수선충당금 반환 요청',
      desc: '아파트 등 공동주택 세입자가 그동안 냈던 장기수선충당금은 이사 나갈 때 임대인에게 돌려받을 수 있습니다. 관리사무소에서 납부 내역을 받아 청구하시기 바랍니다.' },
    { id: 'defect', phase: 'after', d: 7, title: '새 집 하자 점검 · 수리 요청',
      desc: '수압·누수·보일러·콘센트·방충망을 점검하고 하자는 임대인에게 문자로 남겨 두시기 바랍니다. 나중에 책임 소재가 분명해집니다.' }
  ];

  var state = { moveISO: '', year: 2026 };
  var store = { lastDate: null, byDate: {} };
  var toastTimer = null;

  /* ---------- helpers ---------- */
  function $(id) { return document.getElementById(id); }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function isoOf(dt) { return dt.getFullYear() + '-' + pad2(dt.getMonth() + 1) + '-' + pad2(dt.getDate()); }
  function fromISO(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
    if (!m) return null;
    var y = +m[1], mo = +m[2], d = +m[3];
    var dt = new Date(y, mo - 1, d);
    if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) return null;
    return dt;
  }
  function addDays(dt, n) { return new Date(dt.getFullYear(), dt.getMonth(), dt.getDate() + n); }
  function todayDate() { var t = new Date(); return new Date(t.getFullYear(), t.getMonth(), t.getDate()); }
  function lunarOf(dt) {
    if (!LUNAR) return null;
    return LUNAR.solarToLunar(dt.getFullYear(), dt.getMonth() + 1, dt.getDate());
  }
  function isSon(dt) { return LUNAR ? LUNAR.isSonEomneun(lunarOf(dt)) : false; }
  function fmtFull(dt) {
    return dt.getFullYear() + '년 ' + (dt.getMonth() + 1) + '월 ' + dt.getDate() + '일 (' + WEEKDAYS[dt.getDay()] + ')';
  }
  function fmtShort(dt) { return (dt.getMonth() + 1) + '.' + dt.getDate() + ' (' + WEEKDAYS[dt.getDay()] + ')'; }
  function fmtShortDash(dt) { return pad2(dt.getMonth() + 1) + '.' + pad2(dt.getDate()); }
  function lunarText(lu) {
    if (!lu) return '음력 변환 범위 밖';
    return '음력 ' + lu.year + '년 ' + (lu.leap ? '윤' : '') + lu.month + '월 ' + lu.day + '일';
  }
  function dLabel(d) { return d === 0 ? 'D-day' : (d > 0 ? 'D+' + d : 'D' + d); }

  function toast(msg) {
    var el = $('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('is-show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('is-show'); }, 2200);
  }

  function copyText(text, okMsg) {
    function fallback() {
      try {
        var ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed'; ta.style.top = '-1000px'; ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        var ok = document.execCommand('copy');
        document.body.removeChild(ta);
        if (ok) toast(okMsg); else toast('복사가 안 됐습니다. 길게 눌러 복사하시기 바랍니다.');
      } catch (e) { toast('복사가 안 됐습니다. 길게 눌러 복사하시기 바랍니다.'); }
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { toast(okMsg); }, fallback);
    } else fallback();
  }

  /* ---------- localStorage ---------- */
  function loadStore() {
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (raw) {
        var v = JSON.parse(raw);
        if (v && typeof v === 'object') {
          store.lastDate = typeof v.lastDate === 'string' ? v.lastDate : null;
          store.byDate = (v.byDate && typeof v.byDate === 'object') ? v.byDate : {};
        }
      }
    } catch (e) { /* 저장소를 못 쓰는 환경에서도 동작 */ }
  }
  function saveStore() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(store)); } catch (e) {}
  }
  function checksFor(iso) {
    var c = store.byDate[iso];
    return (c && typeof c === 'object') ? c : {};
  }
  function isChecked(iso, id) { return !!checksFor(iso)[id]; }

  /* ---------- 손없는날 이전/다음 ---------- */
  function findSon(dt, dir) {
    var cur = dt;
    for (var i = 0; i < 70; i++) {
      cur = addDays(cur, dir);
      if (isSon(cur)) return cur;
    }
    return null;
  }

  /* ---------- 타임라인 렌더 ---------- */
  var timelineBuilt = false;
  function buildTimeline() {
    var tl = $('timeline');
    var html = '';
    PHASES.forEach(function (ph) {
      var rows = ITEMS.filter(function (it) { return it.phase === ph.id; });
      html += '<section class="phase" data-phase="' + ph.id + '" aria-label="' + ph.tag + ' ' + ph.name + '">';
      html += '<div class="phase-head"><span class="phase-tag">' + ph.tag + '</span><span class="phase-name">' + ph.name + '</span>';
      html += '<span class="phase-count" data-pcount="' + ph.id + '"></span></div>';
      html += '<ul class="titems">';
      rows.forEach(function (it) {
        html += '<li class="titem" data-id="' + it.id + '">';
        html += '<label class="titem-row">';
        html += '<input type="checkbox" class="titem-check" id="chk-' + it.id + '" data-id="' + it.id + '" aria-label="' + it.title + '">';
        html += '<span class="titem-body">';
        html += '<span class="titem-top"><span class="titem-when" data-when="' + it.id + '"></span>';
        html += '<span class="titem-title">' + it.title + '</span></span>';
        html += '<span class="titem-desc">' + it.desc + '</span>';
        html += '</span></label></li>';
      });
      html += '</ul></section>';
    });
    tl.innerHTML = html;
    timelineBuilt = true;
  }

  function refreshChecklist() {
    var iso = state.moveISO;
    var moveDt = fromISO(iso);
    if (!moveDt) return;
    var total = ITEMS.length, done = 0;
    ITEMS.forEach(function (it) {
      var dt = addDays(moveDt, it.d);
      var els = document.querySelectorAll('[data-when="' + it.id + '"]');
      for (var i = 0; i < els.length; i++) els[i].textContent = dLabel(it.d) + ' · ' + fmtShort(dt);
      var chk = $('chk-' + it.id);
      var row = document.querySelector('.titem[data-id="' + it.id + '"]');
      var on = isChecked(iso, it.id);
      if (chk) chk.checked = on;
      if (row) row.classList.toggle('is-done', on);
      if (on) done++;
    });
    PHASES.forEach(function (ph) {
      var rows = ITEMS.filter(function (it) { return it.phase === ph.id; });
      var d = rows.filter(function (it) { return isChecked(iso, it.id); }).length;
      var el = document.querySelector('[data-pcount="' + ph.id + '"]');
      if (el) {
        el.textContent = d + '/' + rows.length;
        el.classList.toggle('is-done', d === rows.length);
      }
    });
    var pct = total ? Math.round(done / total * 100) : 0;
    var fill = $('progressFill');
    if (fill) fill.style.width = pct + '%';
    var ptxt = $('progressText');
    if (ptxt) ptxt.innerHTML = '<strong>' + done + '</strong> / ' + total + ' 완료 · ' + pct + '%';
    var pbar = $('progressBar');
    if (pbar) pbar.setAttribute('aria-valuenow', String(pct));
    var pnote = $('progressNote');
    if (pnote) pnote.textContent = done === total && total > 0
      ? '🎉 오늘 이사 준비를 모두 끝냈습니다. 체크 상태는 이 브라우저에만 저장됩니다.'
      : '체크한 내용은 이 브라우저(localStorage)에만 저장됩니다. 다른 기기로 옮겨지지 않습니다.';
  }

  /* ---------- 달력 렌더 ---------- */
  function renderCalendar(year) {
    state.year = year;
    var tabs = document.querySelectorAll('.cal-year-tab');
    for (var i = 0; i < tabs.length; i++) {
      tabs[i].setAttribute('aria-selected', tabs[i].getAttribute('data-year') === String(year) ? 'true' : 'false');
    }
    var todayISO = isoOf(todayDate());
    var grid = $('calGrid');
    var html = '';
    for (var m = 1; m <= 12; m++) {
      var firstDow = new Date(year, m - 1, 1).getDay();
      var daysInMonth = new Date(year, m, 0).getDate();
      html += '<div class="cal-month" data-month="' + year + '-' + pad2(m) + '">';
      html += '<div class="cal-month-h"><b>' + m + '월</b></div>';
      html += '<div class="cal-dows" aria-hidden="true"><span>일</span><span>월</span><span>화</span><span>수</span><span>목</span><span>금</span><span>토</span></div>';
      html += '<div class="cal-days" role="group" aria-label="' + year + '년 ' + m + '월">';
      for (var e = 0; e < firstDow; e++) html += '<span class="cal-day is-empty" aria-hidden="true"></span>';
      for (var d = 1; d <= daysInMonth; d++) {
        var dt = new Date(year, m - 1, d);
        var iso = isoOf(dt);
        var dow = dt.getDay();
        var lu = lunarOf(dt);
        var son = LUNAR ? LUNAR.isSonEomneun(lu) : false;
        var cls = 'cal-day';
        if (dow === 0) cls += ' is-sun';
        if (dow === 6) cls += ' is-sat';
        if (son) cls += ' is-son';
        if (iso === todayISO) cls += ' is-today';
        var aria = year + '년 ' + m + '월 ' + d + '일 ' + WEEKDAYS[dow] + '요일' + (lu ? ', 음력 ' + lu.month + '월 ' + lu.day + '일' : '') + (son ? ', 손없는날' : '');
        html += '<button type="button" class="' + cls + '" data-date="' + iso + '" aria-label="' + aria + '" title="' + aria + '">' + d + '</button>';
      }
      html += '</div></div>';
    }
    grid.innerHTML = html;

    /* 연도 요약 */
    var count = 0, weekend = 0;
    for (var dt2 = new Date(year, 0, 1); dt2.getFullYear() === year; dt2 = addDays(dt2, 1)) {
      if (isSon(dt2)) {
        count++;
        var w = dt2.getDay();
        if (w === 0 || w === 6) weekend++;
      }
    }
    var sum = $('calSummary');
    if (sum) sum.innerHTML = '<b>' + year + '년 손없는날은 ' + count + '일</b> · 그중 주말(토·일)과 겹치는 날은 ' + weekend + '일입니다. 날짜를 누르면 그날이 이사일로 바뀝니다.';
    highlightSel();
  }

  function highlightSel() {
    var cells = document.querySelectorAll('.cal-day[data-date]');
    for (var i = 0; i < cells.length; i++) {
      var on = cells[i].getAttribute('data-date') === state.moveISO;
      cells[i].classList.toggle('is-sel', on);
      if (on) cells[i].setAttribute('aria-current', 'date'); else cells[i].removeAttribute('aria-current');
    }
  }

  /* ---------- 판정/결과 갱신 ---------- */
  function refreshVerdict() {
    var dt = fromISO(state.moveISO);
    if (!dt) return;
    var lu = lunarOf(dt);
    var son = LUNAR ? LUNAR.isSonEomneun(lu) : false;
    var hero = $('verdictHero');
    hero.classList.toggle('is-son', son);
    var badge = $('sonBadge');
    if (badge) badge.textContent = son ? '🍀 손없는날' : '손있는날 · 손없는날 아님';
    var sub = $('sonSub');
    if (sub) sub.textContent = lu ? (lu.leap ? '윤' : '') + lu.month + '월 ' + lu.day + '일' : '음력 정보 없음';
    $('verdictDate').textContent = fmtFull(dt);
    $('verdictLunar').textContent = lunarText(lu);
    var msg = $('verdictMsg');
    if (son) {
      msg.textContent = '음력 ' + lu.month + '월 ' + lu.day + '일 — 끝자리가 9·0이라 전통적으로 이사·입주하기 좋다고 여기는 날입니다.';
    } else if (lu) {
      msg.textContent = '음력 ' + lu.month + '월 ' + lu.day + '일 — 끝자리가 9·0(9·10·19·20·29·30일)이 아니라서 전통적인 손없는날은 아닙니다.';
    } else {
      msg.textContent = '음력 변환은 1900~2050년 사이 날짜만 지원합니다.';
    }
    var near = $('nearSon');
    var prev = findSon(dt, -1), next = findSon(dt, 1);
    near.innerHTML = '<span>가장 가까운 다른 손없는날</span>';
    if (prev) near.innerHTML += '<button type="button" class="near-btn" data-goto="' + isoOf(prev) + '">← ' + fmtShort(prev) + '<small>' + lunarText(lunarOf(prev)).replace('음력 ', '음 ') + '</small></button>';
    if (next) near.innerHTML += '<button type="button" class="near-btn" data-goto="' + isoOf(next) + '">' + fmtShort(next) + ' →<small>' + lunarText(lunarOf(next)).replace('음력 ', '음 ') + '</small></button>';
    $('verdictOneline').innerHTML = '이사일 <b>' + fmtFull(dt) + '</b> 기준으로 아래 타임라인의 날짜가 자동으로 바뀝니다.';
  }

  function refreshAll() {
    refreshVerdict();
    refreshChecklist();
    highlightSel();
  }

  function setMoveDate(iso, opts) {
    var dt = fromISO(iso);
    if (!dt) return;
    if (LUNAR && (dt.getFullYear() < LUNAR.MIN_YEAR || dt.getFullYear() > LUNAR.MAX_YEAR)) {
      toast('1900~2050년 사이 날짜를 골라 주시기 바랍니다.');
      return;
    }
    state.moveISO = iso;
    var input = $('moveDate');
    if (input && input.value !== iso) input.value = iso;
    store.lastDate = iso;
    saveStore();
    var y = dt.getFullYear();
    if (CAL_YEARS.indexOf(y) >= 0 && state.year !== y) renderCalendar(y);
    refreshAll();
    if (opts && opts.scroll) {
      var tl = $('timelineCard');
      if (tl && tl.scrollIntoView) tl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  /* ---------- 결과 복사 / .ics ---------- */
  function buildResultText() {
    var dt = fromISO(state.moveISO);
    var lu = lunarOf(dt);
    var son = LUNAR ? LUNAR.isSonEomneun(lu) : false;
    var iso = state.moveISO;
    var done = ITEMS.filter(function (it) { return isChecked(iso, it.id); }).length;
    var pct = Math.round(done / ITEMS.length * 100);
    var lines = [];
    lines.push('📦 이사 D-day 체크리스트 — 번제로');
    lines.push('이사일: ' + fmtFull(dt));
    lines.push('음력: ' + (lu ? (lu.year + '년 ' + (lu.leap ? '윤' : '') + lu.month + '월 ' + lu.day + '일') : '변환 범위 밖') + (son ? ' · 손없는날 🍀' : ' · 손있는날'));
    lines.push('진행률: ' + done + '/' + ITEMS.length + ' 완료 (' + pct + '%)');
    lines.push('');
    PHASES.forEach(function (ph) {
      lines.push('[' + ph.tag + ' · ' + ph.name + ']');
      ITEMS.filter(function (it) { return it.phase === ph.id; }).forEach(function (it) {
        var d2 = addDays(dt, it.d);
        lines.push((isChecked(iso, it.id) ? '[✓] ' : '[ ] ') + dLabel(it.d) + ' (' + fmtShortDash(d2) + ' ' + WEEKDAYS[d2.getDay()] + ') ' + it.title);
      });
      lines.push('');
    });
    lines.push('※ 참고용 체크리스트 · 손없는날은 민속 풍습이며 법적 효력이 없습니다.');
    return lines.join('\n');
  }

  function pad2ics(n) { return (n < 10 ? '0' : '') + n; }
  function icsDate(dt) { return dt.getFullYear() + pad2ics(dt.getMonth() + 1) + pad2ics(dt.getDate()); }
  function escIcs(s) { return String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n'); }
  function downloadICS() {
    var dt = fromISO(state.moveISO);
    if (!dt) return;
    var iso = state.moveISO;
    var stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
    var out = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Bunzero//Moving Day Checklist//KO', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
    /* 이사일 종일 일정 */
    out.push('BEGIN:VEVENT');
    out.push('UID:moving-day-' + iso + '@kme17951-art.github.io');
    out.push('DTSTAMP:' + stamp);
    out.push('DTSTART;VALUE=DATE:' + icsDate(dt));
    out.push('DTEND;VALUE=DATE:' + icsDate(addDays(dt, 1)));
    out.push('SUMMARY:' + escIcs('📦 이사일' + (isSon(dt) ? ' (손없는날)' : '')));
    out.push('DESCRIPTION:' + escIcs('이사일 · 번제로 이사 D-day 체크리스트'));
    out.push('END:VEVENT');
    ITEMS.forEach(function (it) {
      var d2 = addDays(dt, it.d);
      var checked = isChecked(iso, it.id);
      out.push('BEGIN:VEVENT');
      out.push('UID:moving-' + it.id + '-' + iso + '@kme17951-art.github.io');
      out.push('DTSTAMP:' + stamp);
      out.push('DTSTART;VALUE=DATE:' + icsDate(d2));
      out.push('DTEND;VALUE=DATE:' + icsDate(addDays(d2, 1)));
      out.push('SUMMARY:' + escIcs((checked ? '✓ ' : '') + dLabel(it.d) + ' ' + it.title));
      out.push('DESCRIPTION:' + escIcs(it.desc));
      out.push('END:VEVENT');
    });
    out.push('END:VCALENDAR');
    var text = out.join('\r\n') + '\r\n';
    try {
      var blob = new Blob([text], { type: 'text/calendar;charset=utf-8' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = 'moving-day-' + iso + '.ics';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
      toast('캘린더 파일(.ics)을 만들었습니다');
    } catch (e) { toast('캘린더 파일을 만들지 못했습니다.'); }
  }

  /* ---------- 이벤트 연결 ---------- */
  function bindEvents() {
    $('moveDate').addEventListener('change', function () {
      var v = this.value;
      if (fromISO(v)) setMoveDate(v, { scroll: false });
    });

    /* 빠른 날짜 칩 */
    var chips = document.querySelectorAll('.date-chip');
    for (var i = 0; i < chips.length; i++) {
      chips[i].addEventListener('click', function () {
        var kind = this.getAttribute('data-pick');
        var base = todayDate();
        if (kind === 'today') setMoveDate(isoOf(base));
        else if (kind === 'plus30') setMoveDate(isoOf(addDays(base, 30)));
        else if (kind === 'nextSon') {
          var t = base;
          for (var k = 0; k < 70; k++) { if (isSon(t)) break; t = addDays(t, 1); }
          setMoveDate(isoOf(t));
        }
      });
    }

    /* 가까운 손없는날 버튼 */
    $('nearSon').addEventListener('click', function (e) {
      var btn = e.target.closest ? e.target.closest('[data-goto]') : null;
      if (!btn) return;
      setMoveDate(btn.getAttribute('data-goto'));
    });

    /* 달력 날짜 클릭 */
    $('calGrid').addEventListener('click', function (e) {
      var btn = e.target.closest ? e.target.closest('.cal-day[data-date]') : null;
      if (!btn) return;
      setMoveDate(btn.getAttribute('data-date'));
    });

    /* 연도 탭 */
    var ytabs = document.querySelectorAll('.cal-year-tab');
    for (var j = 0; j < ytabs.length; j++) {
      ytabs[j].addEventListener('click', function () {
        renderCalendar(parseInt(this.getAttribute('data-year'), 10));
      });
    }

    /* 체크박스 */
    $('timeline').addEventListener('change', function (e) {
      var chk = e.target;
      if (!chk || !chk.classList.contains('titem-check')) return;
      var id = chk.getAttribute('data-id');
      var iso = state.moveISO;
      var c = store.byDate[iso];
      if (!c || typeof c !== 'object') c = store.byDate[iso] = {};
      if (chk.checked) c[id] = true; else delete c[id];
      if (!Object.keys(c).length) delete store.byDate[iso];
      saveStore();
      refreshChecklist();
    });

    /* 결과 복사 */
    $('copyResult').addEventListener('click', function () {
      copyText(buildResultText(), '체크리스트를 복사했습니다');
    });

    /* 초기화 */
    $('resetCheck').addEventListener('click', function () {
      var iso = state.moveISO;
      if (store.byDate[iso]) delete store.byDate[iso];
      saveStore();
      refreshChecklist();
      toast('이 날짜의 체크를 모두 지웠습니다');
    });

    /* .ics 저장 */
    var icsBtn = $('saveIcs');
    if (icsBtn) icsBtn.addEventListener('click', downloadICS);
  }

  /* ---------- 시작 ---------- */
  function init() {
    loadStore();
    buildTimeline();

    var saved = store.lastDate && fromISO(store.lastDate) ? store.lastDate : null;
    var initialISO = saved || isoOf(addDays(todayDate(), 30));
    state.moveISO = initialISO;
    $('moveDate').value = initialISO;

    var initYear = fromISO(initialISO).getFullYear();
    var calYear = CAL_YEARS.indexOf(initYear) >= 0 ? initYear : 2026;
    renderCalendar(calYear);
    bindEvents();
    refreshAll();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
