/* ==========================================================================
   📅 만 나이·띠·별자리 · 기념일 D-day · 평일·영업일 계산기 — 번제로
   - 100% 브라우저 로컬 처리 (입력값 서버 전송 0)
   - 저장: localStorage 'bunzero.ageDday.v1' (이 기기에만)
   - 음력 변환: js/lunar.js (BUNZERO_LUNAR, 1900~2050)
   ========================================================================== */
(function () {
  'use strict';

  var STORE_KEY = 'bunzero.ageDday.v1';
  var LUNAR = window.BUNZERO_LUNAR || null;

  /* ── 공휴일 (관공서의 공휴일에 관한 규정 · 2026년 22일 / 2027년 24일, 임시공휴일 제외) ── */
  var HOLIDAYS = {
    '2026-01-01': '신정', '2026-02-16': '설 연휴', '2026-02-17': '설날', '2026-02-18': '설 연휴',
    '2026-03-01': '삼일절', '2026-03-02': '대체공휴일(삼일절)', '2026-05-01': '노동절', '2026-05-05': '어린이날',
    '2026-05-24': '부처님오신날', '2026-05-25': '대체공휴일(부처님오신날)', '2026-06-03': '전국동시지방선거', '2026-06-06': '현충일',
    '2026-07-17': '제헌절', '2026-08-15': '광복절', '2026-08-17': '대체공휴일(광복절)',
    '2026-09-24': '추석 연휴', '2026-09-25': '추석', '2026-09-26': '추석 연휴',
    '2026-10-03': '개천절', '2026-10-05': '대체공휴일(개천절)', '2026-10-09': '한글날', '2026-12-25': '성탄절',
    '2027-01-01': '신정', '2027-02-06': '설 연휴', '2027-02-07': '설날', '2027-02-08': '설 연휴', '2027-02-09': '대체공휴일(설날)',
    '2027-03-01': '삼일절', '2027-05-01': '노동절', '2027-05-03': '대체공휴일(노동절)', '2027-05-05': '어린이날', '2027-05-13': '부처님오신날',
    '2027-06-06': '현충일', '2027-07-17': '제헌절', '2027-07-19': '대체공휴일(제헌절)', '2027-08-15': '광복절', '2027-08-16': '대체공휴일(광복절)',
    '2027-09-14': '추석 연휴', '2027-09-15': '추석', '2027-09-16': '추석 연휴',
    '2027-10-03': '개천절', '2027-10-04': '대체공휴일(개천절)', '2027-10-09': '한글날', '2027-10-11': '대체공휴일(한글날)',
    '2027-12-25': '성탄절', '2027-12-27': '대체공휴일(성탄절)'
  };
  var HOL_FIRST = dt(2026, 1, 1), HOL_LAST = dt(2027, 12, 31);

  /* ── 띠·별자리 데이터 ── */
  var ZODIAC = [
    { n: '쥐', e: '🐭' }, { n: '소', e: '🐮' }, { n: '호랑이', e: '🐯' }, { n: '토끼', e: '🐰' },
    { n: '용', e: '🐲' }, { n: '뱀', e: '🐍' }, { n: '말', e: '🐴' }, { n: '양', e: '🐑' },
    { n: '원숭이', e: '🐵' }, { n: '닭', e: '🐔' }, { n: '개', e: '🐶' }, { n: '돼지', e: '🐷' }
  ];
  var STEMS = ['갑', '을', '병', '정', '무', '기', '경', '신', '임', '계'];
  var BRANCHES = ['자', '축', '인', '묘', '진', '사', '오', '미', '신', '유', '술', '해'];
  var STARS = [
    [1, 20, '물병자리', '♒', '1월 20일~2월 18일'], [2, 19, '물고기자리', '♓', '2월 19일~3월 20일'],
    [3, 21, '양자리', '♈', '3월 21일~4월 19일'], [4, 20, '황소자리', '♉', '4월 20일~5월 20일'],
    [5, 21, '쌍둥이자리', '♊', '5월 21일~6월 21일'], [6, 22, '게자리', '♋', '6월 22일~7월 22일'],
    [7, 23, '사자자리', '♌', '7월 23일~8월 22일'], [8, 23, '처녀자리', '♍', '8월 23일~9월 22일'],
    [9, 23, '천칭자리', '♎', '9월 23일~10월 22일'], [10, 23, '전갈자리', '♏', '10월 23일~11월 22일'],
    [11, 23, '사수자리', '♐', '11월 23일~12월 21일'], [12, 22, '염소자리', '♑', '12월 22일~1월 19일']
  ];

  /* ── 기념일 종류 ── */
  var CATS = {
    couple:  { emoji: '💞', name: '커플', startLabel: '사귄 날 (첫 만남)', targetLabel: '다음 기념일·목표일 (선택)', startK: '사귄 지', startGoal: '목표일(다음 기념일·여행 등)을 넣으면 D-day를 계산합니다' },
    wedding: { emoji: '💍', name: '결혼', startLabel: '결혼식 날 (예식일)', targetLabel: '기념일·목표일 (선택)', startK: '결혼한 지', startGoal: '목표일(예: 신혼여행·집들이)을 넣으면 D-day를 계산합니다' },
    baby:    { emoji: '👶', name: '아기', startLabel: '태어난 날 (출산 예정일)', targetLabel: '목표일 (선택)', startK: '태어난 지', startGoal: '목표일(예: 백일잔치·첫돌)을 넣으면 D-day를 계산합니다' },
    exam:    { emoji: '📚', name: '시험', startLabel: '공부 시작일 (선택)', targetLabel: '시험 날 (D-day)', startK: '공부한 지', startGoal: '시험 날을 넣으면 D-day와 D-100·D-30·D-7·D-1 날짜를 계산합니다' },
    travel:  { emoji: '✈️', name: '여행', startLabel: '여행 준비 시작일 (선택)', targetLabel: '출발일 (D-day)', startK: '준비한 지', startGoal: '출발일을 넣으면 D-day와 D-100·D-30·D-7·D-1 날짜를 계산합니다' },
    etc:     { emoji: '🎉', name: '기타', startLabel: '시작일', targetLabel: '목표일 (선택)', startK: '시작일부터', startGoal: '목표일을 넣으면 D-day를 계산합니다' }
  };
  var MILESTONES = [
    { key: '100', label: '100일', offset: 99 },
    { key: '200', label: '200일', offset: 199 },
    { key: '300', label: '300일', offset: 299 },
    { key: '1y', label: '1주년' },
    { key: '500', label: '500일', offset: 499 },
    { key: '1000', label: '1,000일', offset: 999 }
  ];
  var BACK_DAYS = [100, 30, 7, 1];

  /* ── 날짜 유틸 (UTC 기준: 시간대·서머타임 영향 없음) ── */
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function dt(y, m, d) { return new Date(Date.UTC(y, m - 1, d)); }
  function ymd(x) { return { y: x.getUTCFullYear(), m: x.getUTCMonth() + 1, d: x.getUTCDate() }; }
  function iso(x) { var a = ymd(x); return a.y + '-' + pad2(a.m) + '-' + pad2(a.d); }
  function parseISO(s) {
    if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
    var p = s.split('-'), y = +p[0], m = +p[1], d = +p[2];
    var x = dt(y, m, d), a = ymd(x);
    if (a.y !== y || a.m !== m || a.d !== d) return null;
    return x;
  }
  function addDays(x, n) { var a = ymd(x); return dt(a.y, a.m, a.d + n); }
  function daysInMonth(y, m) { return new Date(Date.UTC(y, m, 0)).getUTCDate(); }
  function addMonths(x, n) {
    var a = ymd(x), t = a.y * 12 + (a.m - 1) + n;
    var y = Math.floor(t / 12), m = ((t % 12) + 12) % 12 + 1;
    return dt(y, m, Math.min(a.d, daysInMonth(y, m)));
  }
  function addYears(x, n) { return addMonths(x, n * 12); }
  function diffDays(a, b) { return Math.round((b.getTime() - a.getTime()) / 86400000); }
  var WK = '일월화수목금토';
  function wkName(x) { return WK.charAt(x.getUTCDay()); }
  function fmtFull(x) { var a = ymd(x); return a.y + '년 ' + a.m + '월 ' + a.d + '일 (' + wkName(x) + ')'; }
  function fmtDot(x) { var a = ymd(x); return a.y + '.' + pad2(a.m) + '.' + pad2(a.d); }
  function fmtMD(x) { var a = ymd(x); return a.m + '월 ' + a.d + '일 (' + wkName(x) + ')'; }
  function fmtNum(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }

  var now = new Date();
  var TODAY = dt(now.getFullYear(), now.getMonth() + 1, now.getDate());

  function $(id) { return document.getElementById(id); }
  function setText(id, s) { var el = $(id); if (el) el.textContent = s; }

  /* ── 나이 계산 ── */
  function fullAge(b, t) {
    var a = ymd(b), c = ymd(t);
    var y = c.y - a.y;
    if (c.m < a.m || (c.m === a.m && c.d < a.d)) y--;
    return y;
  }
  function ageDetail(b, t) {
    var years = fullAge(b, t);
    var a = ymd(b);
    var anchor = dt(a.y + years, a.m, a.d);   // 2/29생은 평년에 3/1로 굴러감(민법 제160조)
    var m = 0;
    while (addMonths(anchor, m + 1) <= t) m++;
    var last = addMonths(anchor, m);
    return { years: years, months: m, days: diffDays(last, t) };
  }
  function birthdayInYear(b, y) { var a = ymd(b); return dt(y, a.m, a.d); }
  function nextBirthday(b, t) {
    var thisYear = birthdayInYear(b, t.getUTCFullYear());
    if (thisYear.getTime() === t.getTime()) {
      return { date: thisYear, today: true, next: birthdayInYear(b, t.getUTCFullYear() + 1) };
    }
    if (thisYear < t) return { date: birthdayInYear(b, t.getUTCFullYear() + 1), today: false };
    return { date: thisYear, today: false };
  }

  /* ── 띠·별자리 ── */
  function seollalOf(y) {
    if (!LUNAR) return null;
    var r = LUNAR.lunarToSolar(y, 1, 1, false);
    if (!r) return null;
    return dt(r.y, r.m, r.d);
  }
  function zodiacInfo(b) {
    var a = ymd(b), y = a.y, zy = y, before = false, seol = seollalOf(y);
    if (seol) {
      if (b < seol) { zy = y - 1; before = true; }
    } else if (LUNAR) {
      var lu = LUNAR.solarToLunar(a.y, a.m, a.d);
      if (lu) zy = lu.year;
    }
    var idx = (((zy - 4) % 12) + 12) % 12;
    var sIdx = (((zy - 4) % 10) + 10) % 10;
    var solarIdx = (((y - 4) % 12) + 12) % 12;
    return {
      zy: zy, idx: idx, name: ZODIAC[idx].n, emoji: ZODIAC[idx].e,
      ganji: STEMS[sIdx] + BRANCHES[idx] + '년', before: before,
      solarName: ZODIAC[solarIdx].n, seollal: seol, solarYear: y
    };
  }
  function starInfo(b) {
    var a = ymd(b), m = a.m, d = a.d, res = STARS[11];
    for (var i = 0; i < STARS.length; i++) {
      var s = STARS[i];
      if (m > s[0] || (m === s[0] && d >= s[1])) res = s;
    }
    return res;
  }
  function lunarBirthText(b) {
    if (!LUNAR) return '음력 변환 범위(1900~2050년) 밖입니다';
    var a = ymd(b);
    var lu = LUNAR.solarToLunar(a.y, a.m, a.d);
    if (!lu) return '음력 변환 범위(1900~2050년) 밖입니다';
    return '음력 ' + lu.year + '년 ' + lu.month + '월 ' + lu.day + '일' + (lu.leap ? ' (윤달)' : '');
  }

  /* ── 국민연금 지급개시연령(출생연도별) ── */
  function pensionAgeOf(y) {
    if (y <= 1952) return 60;
    if (y <= 1956) return 61;
    if (y <= 1960) return 62;
    if (y <= 1964) return 63;
    if (y <= 1968) return 64;
    return 65;
  }

  /* ── 상태 ── */
  var state = {
    tab: 'age', birth: '', ddCat: 'couple', ddStart: '', ddTarget: '',
    wdStart: '', wdEnd: '', wdInclude: false, wdHoliday: true
  };
  (function loadState() {
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (!raw) return;
      var o = JSON.parse(raw);
      if (!o || typeof o !== 'object') return;
      ['tab', 'birth', 'ddCat', 'ddStart', 'ddTarget', 'wdStart', 'wdEnd'].forEach(function (k) {
        if (typeof o[k] === 'string') state[k] = o[k];
      });
      state.wdInclude = !!o.wdInclude;
      state.wdHoliday = o.wdHoliday !== false;
    } catch (e) { /* 저장값을 못 읽어도 동작에는 문제 없음 */ }
  })();
  function saveState() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) {}
  }

  /* ── 토스트 ── */
  var toastTimer = null;
  function toast(msg) {
    var el = $('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('on'); }, 2400);
  }

  /* ── 복사 ── */
  function fallbackCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed'; ta.style.left = '-9999px'; ta.style.top = '0';
    document.body.appendChild(ta);
    ta.select();
    var ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    document.body.removeChild(ta);
    if (ok) toast('📋 복사했습니다! 카톡·메모에 붙여넣어 보시기 바랍니다.');
    else toast('복사가 막혀 있습니다. 화면의 내용을 길게 눌러 복사하시기 바랍니다.');
  }
  function copyText(text) {
    if (!text) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () {
        toast('📋 복사했습니다! 카톡·메모에 붙여넣어 보시기 바랍니다.');
      }, function () { fallbackCopy(text); });
    } else fallbackCopy(text);
  }

  /* ── 상태 배지 ── */
  function relInfo(target) {
    var dd = diffDays(TODAY, target);
    if (dd === 0) return { cls: 'is-today', text: '오늘입니다' };
    if (dd > 0) return { cls: '', text: 'D-' + dd };
    return { cls: 'is-past', text: 'D+' + (-dd) + ' 지남' };
  }

  /* ======================================================================
     TAB 1 — 만 나이·띠·별자리
     ====================================================================== */
  var lastAgeText = '';

  function renderAge() {
    var b = parseISO(state.birth);
    var emptyEl = $('age-empty'), resEl = $('age-result'), lifeEmpty = $('life-empty'), lifeGrid = $('life-grid'), warnEl = $('age-warn');
    if (!b) {
      resEl.hidden = true; emptyEl.hidden = false; lifeGrid.hidden = true; lifeEmpty.hidden = false;
      emptyEl.textContent = '생년월일을 입력하면 만 나이·띠·별자리·다음 생일 D-day가 바로 나옵니다.';
      lastAgeText = '';
      return;
    }
    warnEl.hidden = true;
    if (b > TODAY) {
      resEl.hidden = true; emptyEl.hidden = false;
      emptyEl.textContent = '생일이 오늘보다 미래입니다. 생년월일을 다시 확인하시기 바랍니다.';
      lifeGrid.hidden = true; lifeEmpty.hidden = false;
      lastAgeText = '';
      return;
    }
    emptyEl.hidden = true; resEl.hidden = false; lifeEmpty.hidden = true; lifeGrid.hidden = false;
    emptyEl.textContent = '생년월일을 입력하면 만 나이·띠·별자리·다음 생일 D-day가 바로 나옵니다.';

    var a = ymd(b), t = ymd(TODAY);
    var det = ageDetail(b, TODAY);
    var yearAge = t.y - a.y;
    var krAge = t.y - a.y + 1;

    setText('r-full-age', String(det.years));
    setText('r-full-detail', det.years + '세 ' + det.months + '개월 ' + det.days + '일');
    setText('r-year-age', String(yearAge));
    setText('r-year-detail', t.y + ' − ' + a.y + ' (생일 무관)');
    setText('r-kr-age', String(krAge));

    // 다음 생일
    var nb = nextBirthday(b, TODAY);
    var ageAfter = fullAge(b, nb.today ? nb.next : nb.date);
    if (nb.today) {
      setText('r-next-bday', 'D-0');
      setText('r-next-bday-sub', '🎉 오늘이 생일입니다! 내년 생일 ' + fmtDot(nb.next) + ' (' + wkName(nb.next) + ')');
    } else {
      var left = diffDays(TODAY, nb.date);
      setText('r-next-bday', 'D-' + left);
      setText('r-next-bday-sub', fmtFull(nb.date) + ' · ' + ageAfter + '세 생일');
    }

    // 띠
    var zi = zodiacInfo(b);
    setText('r-zodiac', zi.emoji + ' ' + zi.name + '띠');
    if (zi.before) {
      setText('r-zodiac-sub', '설날(' + (zi.seollal ? fmtMD(zi.seollal) : '음력 1.1') + ') 전 출생 → 전년도 띠 기준 · 양력 연도로는 ' + zi.solarName + '띠');
    } else {
      setText('r-zodiac-sub', zi.ganji + ' · 음력 설날 기준');
    }

    // 별자리
    var st = starInfo(b);
    setText('r-star', st[2]);
    setText('r-star-sub', st[3] + ' · ' + st[4]);

    // 자세히
    setText('r-birth-line', fmtFull(b));
    setText('r-full-exact', det.years + '세 ' + det.months + '개월 ' + det.days + '일 (만 ' + det.years + '세)');
    setText('r-lunar', lunarBirthText(b));
    var thisYearBday = birthdayInYear(b, t.y);
    var relT = thisYearBday < TODAY ? '지났습니다' : (thisYearBday.getTime() === TODAY.getTime() ? '오늘입니다 🎉' : 'D-' + diffDays(TODAY, thisYearBday));
    setText('r-this-bday', fmtFull(thisYearBday) + ' · ' + relT);
    var lived = diffDays(b, TODAY) + 1;
    setText('r-days-lived', fmtNum(lived) + '일째 (' + fmtNum(Math.floor(diffDays(b, TODAY) / 365.2425)) + '년)');

    renderLife(b);

    // 복사용 텍스트
    lastAgeText = [
      '📅 번제로 만 나이 계산 결과 (' + fmtFull(TODAY) + ' 기준)',
      '• 생년월일: ' + fmtFull(b) + ' (' + lunarBirthText(b) + ')',
      '• 만 나이: ' + det.years + '세 (' + det.years + '세 ' + det.months + '개월 ' + det.days + '일)',
      '• 연 나이: ' + yearAge + '세 · 한국 나이(참고): ' + krAge + '세',
      '• 띠: ' + zi.name + '띠 (' + zi.ganji + (zi.before ? ', 설날 전 출생' : '') + ') · 별자리: ' + st[2],
      '• 다음 생일: ' + (nb.today ? '오늘이 생일 🎉 (내년 생일 ' + fmtDot(nb.next) + ')' : fmtFull(nb.date) + ' — D-' + diffDays(TODAY, nb.date) + ' (' + ageAfter + '세 생일)'),
      '• 태어난 지: ' + fmtNum(lived) + '일째'
    ].join('\n');
  }

  function renderLife(b) {
    var grid = $('life-grid');
    if (!grid) return;
    var a = ymd(b), y = a.y;
    var pa = pensionAgeOf(y);
    var past = function (x) { return fmtDot(x); };
    var items = [
      { icon: '🎒', title: '초등학교 입학', date: dt(y + 7, 3, 1), dateText: (y + 7) + '년 3월 1일', desc: '출생연도 + 7 · <b>초·중등교육법 제13조</b> (만 6세가 된 해의 다음 해 3월 1일)' },
      { icon: '⚡', title: '빠른 입학 (조기입학)', date: dt(y + 6, 3, 1), dateText: (y + 6) + '년 3월 1일', desc: '1년 빠른 입학 · 보호자 신청 <b>' + (y + 5) + '년 10.1~12.31</b> (만 5세가 되는 해)' },
      { icon: '🐢', title: '입학 연기 (1년 늦춤)', date: dt(y + 8, 3, 1), dateText: (y + 8) + '년 3월 1일', desc: '1년 늦은 입학 · 보호자 신청 <b>' + (y + 6) + '년 10.1~12.31</b> (만 6세가 되는 해)' },
      { icon: '🏫', title: '중학교 입학', date: dt(y + 13, 3, 1), dateText: (y + 13) + '년 3월 1일', desc: '초등학교 입학 + 6년' },
      { icon: '🎓', title: '고등학교 입학', date: dt(y + 16, 3, 1), dateText: (y + 16) + '년 3월 1일', desc: '초등학교 입학 + 9년' }
    ];
    var later = [
      { icon: '🚗', title: '운전면허 (2종 보통)', date: dt(y + 18, a.m, a.d), dateText: '만 18세 생일 (' + past(dt(y + 18, a.m, a.d)) + ')', desc: '<b>만 18세 생일</b>부터 응시 · 원동기 16세 · 1종 보통 19세' },
      { icon: '🗳️', title: '선거권', date: dt(y + 18, a.m, a.d), dateText: '만 18세 생일 (' + past(dt(y + 18, a.m, a.d)) + ')', desc: '<b>만 18세 생일</b>부터 · 공직선거법 (선거일 현재 만 18세 이상)' },
      { icon: '🪪', title: '성년 (민법)', date: dt(y + 19, a.m, a.d), dateText: '만 19세 생일 (' + past(dt(y + 19, a.m, a.d)) + ')', desc: '<b>만 19세 생일</b> · 계약·통장 개설 등 단독으로 가능' },
      { icon: '🍺', title: '음주·담배 구매 가능', date: dt(y + 19, 1, 1), dateText: (y + 19) + '년 1월 1일부터', desc: '<b>19세가 되는 해 1월 1일</b>부터 (생일 전이라도) · 청소년보호법 제2조' },
      { icon: '🪖', title: '병역판정검사', date: dt(y + 19, 1, 1), dateText: (y + 19) + '년 (19세가 되는 해)', desc: '<b>남성 기준</b> · 19세가 되는 해 검사 · ‘20세 검사 후 입영’ 선택 가능 (병무청)' },
      { icon: '💼', title: '국민연금 조기노령연금', date: dt(y + pa - 5, a.m, a.d), dateText: '만 ' + (pa - 5) + '세 생일 (' + past(dt(y + pa - 5, a.m, a.d)) + ')', desc: '노령연금보다 최대 5년 먼저 · <b>최대 30% 감액</b> · 소득 있으면 제한' },
      { icon: '💰', title: '국민연금 노령연금', date: dt(y + pa, a.m, a.d), dateText: '만 ' + pa + '세 생일 (' + past(dt(y + pa, a.m, a.d)) + ')', desc: '출생연도별 지급개시연령 <b>만 ' + pa + '세</b> · 가입 10년 이상' },
      { icon: '👴', title: '경로우대 (만 65세)', date: dt(y + 65, a.m, a.d), dateText: '만 65세 생일 (' + past(dt(y + 65, a.m, a.d)) + ')', desc: '지하철·버스 무임 등 <b>만 65세 생일</b>부터 · 지자체·시설별 기준 다를 수 있음' }
    ];
    later.sort(function (p, q) { return p.date - q.date; });
    var all = items.concat(later);

    var html = '';
    all.forEach(function (it) {
      var rel = relInfo(it.date);
      var badgeCls = 'life-badge' + (rel.cls === 'is-today' ? ' is-today' : (rel.cls === '' ? ' is-soon' : ''));
      html += '<div class="life-item' + (rel.cls === 'is-past' ? ' is-past' : '') + '">' +
        '<div class="life-top"><span class="life-title"><span class="e" aria-hidden="true">' + it.icon + '</span>' + it.title + '</span>' +
        '<span class="' + badgeCls + '">' + rel.text + '</span></div>' +
        '<p class="life-date">' + it.dateText + '</p>' +
        '<p class="life-desc">' + it.desc + '</p></div>';
    });
    grid.innerHTML = html;
  }

  /* ======================================================================
     TAB 2 — 기념일·D-day
     ====================================================================== */
  var lastDdayText = '';
  var lastDdayIcs = null;

  function ddMilestoneDates(start) {
    var out = [];
    MILESTONES.forEach(function (m) {
      var d;
      if (m.key === '1y') d = addYears(start, 1);
      else d = addDays(start, m.offset);
      out.push({ key: m.key, label: m.label, date: d });
    });
    return out;
  }
  function mileRowHTML(label, date) {
    var rel = relInfo(date);
    var cls = 'mile-row' + (rel.cls === 'is-today' ? ' is-today' : (rel.cls === 'is-past' ? ' is-past' : ''));
    return '<div class="' + cls + '">' +
      '<span class="mile-name">' + label + '</span>' +
      '<span class="mile-date">' + fmtFull(date) + '</span>' +
      '<span class="mile-dday">' + rel.text + '</span></div>';
  }

  function renderDday() {
    var cat = CATS[state.ddCat] || CATS.couple;
    var start = parseISO(state.ddStart), target = parseISO(state.ddTarget);
    var emptyEl = $('dday-empty'), resEl = $('dday-result'), warnEl = $('dday-warn');
    var goalTitle = $('dd-back-title'), goalList = $('dday-back-list');
    var mileTitle = $('dd-mile-title'), mileList = $('dday-mile-list');
    var hasStart = !!start, hasTarget = !!target;

    setText('dd-goal-k', cat.emoji + ' 목표일까지');
    setText('dd-start-k', cat.startK);

    if (!hasStart && !hasTarget) {
      resEl.hidden = true; emptyEl.hidden = false;
      emptyEl.textContent = '기준일이나 목표일을 하나 이상 넣으면 D-day와 기념일 날짜가 바로 나옵니다.';
      lastDdayText = ''; lastDdayIcs = null;
      return;
    }
    emptyEl.hidden = true; resEl.hidden = false;

    // 경고: 기준일이 목표일보다 늦음
    if (hasStart && hasTarget && start > target) {
      warnEl.hidden = false;
      warnEl.innerHTML = '⚠️ <b>기준일이 목표일보다 늦습니다.</b> 날짜를 한 번 더 확인하시기 바랍니다. (그래도 두 날짜 각각은 아래에 계산했습니다)';
    } else {
      warnEl.hidden = true;
    }

    // 목표일 D-day
    if (hasTarget) {
      var dd = diffDays(TODAY, target);
      var ddayTxt, sub;
      if (dd > 0) { ddayTxt = 'D-' + dd; sub = fmtFull(target) + ' · ' + fmtNum(dd) + '일 남음'; }
      else if (dd === 0) { ddayTxt = 'D-day'; sub = fmtFull(target) + ' · 🎉 오늘이 바로 그날입니다!'; }
      else { ddayTxt = 'D+' + (-dd); sub = fmtFull(target) + ' · ' + fmtNum(-dd) + '일 지났습니다'; }
      setText('r-dday', ddayTxt);
      setText('r-dday-sub', sub);
    } else {
      setText('r-dday', '—');
      setText('r-dday-sub', cat.startGoal);
    }

    // 기준일 D+ (기준일을 1일째로)
    if (hasStart) {
      var dplus = diffDays(start, TODAY);
      if (dplus >= 0) {
        setText('r-dplus', 'D+' + fmtNum(dplus + 1));
        setText('r-dplus-sub', fmtFull(start) + ' 기준 · 오늘은 ' + fmtNum(dplus + 1) + '일째');
      } else {
        setText('r-dplus', 'D-' + fmtNum(-dplus));
        setText('r-dplus-sub', fmtFull(start) + ' · 아직 시작 전입니다');
      }
    } else {
      setText('r-dplus', '—');
      setText('r-dplus-sub', '기준일을 넣으면 D+N일째와 기념일 날짜를 계산합니다');
    }

    // 목표일 기준 역산
    if (hasTarget) {
      goalTitle.hidden = false; goalList.hidden = false;
      var backHtml = '';
      BACK_DAYS.forEach(function (n) {
        backHtml += mileRowHTML('D-' + n, addDays(target, -n));
      });
      backHtml += mileRowHTML('D-day', target);
      goalList.innerHTML = backHtml;
    } else {
      goalTitle.hidden = true; goalList.hidden = true; goalList.innerHTML = '';
    }

    // 기념일 마일스톤
    var miles = [];
    if (hasStart) {
      mileTitle.hidden = false; mileList.hidden = false;
      miles = ddMilestoneDates(start);
      var mh = '';
      miles.forEach(function (m) { mh += mileRowHTML(m.label, m.date); });
      mileList.innerHTML = mh;
    } else {
      mileTitle.hidden = true; mileList.hidden = true; mileList.innerHTML = '';
    }

    // 캘린더(.ics) 데이터 만들기
    var stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
    var lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Bunzero//Age DDay//KO', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
    var slugBase = state.ddCat;
    function icsDate(x) { var a = ymd(x); return '' + a.y + pad2(a.m) + pad2(a.d); }
    function escIcs(s) { return String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n'); }
    function pushEvent(uid, date, summary, desc) {
      lines.push('BEGIN:VEVENT');
      lines.push('UID:' + uid + '@kme17951-art.github.io');
      lines.push('DTSTAMP:' + stamp);
      lines.push('DTSTART;VALUE=DATE:' + icsDate(date));
      lines.push('DTEND;VALUE=DATE:' + icsDate(addDays(date, 1)));
      lines.push('SUMMARY:' + escIcs(summary));
      lines.push('DESCRIPTION:' + escIcs(desc));
      lines.push('END:VEVENT');
    }
    if (hasStart) {
      lines.push('BEGIN:VEVENT');
      lines.push('UID:agedday-' + slugBase + '-start-' + iso(start) + '@kme17951-art.github.io');
      lines.push('DTSTAMP:' + stamp);
      lines.push('DTSTART;VALUE=DATE:' + icsDate(start));
      lines.push('DTEND;VALUE=DATE:' + icsDate(addDays(start, 1)));
      lines.push('SUMMARY:' + escIcs(cat.emoji + ' ' + cat.name + ' 기준일'));
      lines.push('DESCRIPTION:' + escIcs('기준일 · 번제로 만 나이·디데이 계산기'));
      lines.push('END:VEVENT');
      miles.forEach(function (m) {
        pushEvent('agedday-' + slugBase + '-' + m.key + '-' + iso(m.date), m.date,
          cat.emoji + ' ' + m.label + ' — ' + cat.name, '기준일 ' + iso(start) + ' · 번제로 디데이 계산기');
      });
    }
    if (hasTarget) {
      pushEvent('agedday-' + slugBase + '-dday-' + iso(target), target,
        '🎯 ' + cat.name + ' D-day', '목표일 · 번제로 만 나이·디데이 계산기');
      BACK_DAYS.forEach(function (n) {
        var d = addDays(target, -n);
        pushEvent('agedday-' + slugBase + '-d' + n + '-' + iso(d), d,
          cat.emoji + ' D-' + n + ' (' + cat.name + ')', '목표일 ' + iso(target) + ' 기준 · 번제로 디데이 계산기');
      });
    }
    lines.push('END:VCALENDAR');
    var icsText = lines.join('\r\n') + '\r\n';
    var fileName = 'bunzero-dday-' + state.ddCat + '-' + (hasTarget ? iso(target) : iso(start)) + '.ics';
    lastDdayIcs = { text: icsText, name: fileName };

    // 복사용 텍스트 카드
    var rows = ['📅 번제로 D-day 계산 결과 (' + fmtFull(TODAY) + ' 기준)'];
    rows.push('• 종류: ' + cat.emoji + ' ' + cat.name);
    if (hasStart) rows.push('• 기준일: ' + fmtFull(start) + ' — 오늘은 ' + (diffDays(start, TODAY) >= 0 ? 'D+' + fmtNum(diffDays(start, TODAY) + 1) + '일째' : 'D-' + fmtNum(diffDays(TODAY, start))));
    if (hasTarget) {
      var dd2 = diffDays(TODAY, target);
      rows.push('• 목표일: ' + fmtFull(target) + ' — ' + (dd2 > 0 ? 'D-' + dd2 : dd2 === 0 ? 'D-day (오늘!)' : 'D+' + (-dd2)));
    }
    if (hasStart) {
      rows.push('');
      rows.push('🎉 기념일');
      miles.forEach(function (m) {
        var rel = relInfo(m.date);
        rows.push('• ' + m.label + ': ' + fmtFull(m.date) + ' — ' + rel.text);
      });
    }
    if (hasTarget) {
      rows.push('');
      rows.push('🎯 목표일 기준');
      BACK_DAYS.forEach(function (n) { rows.push('• D-' + n + ': ' + fmtFull(addDays(target, -n))); });
      rows.push('• D-day: ' + fmtFull(target));
    }
    lastDdayText = rows.join('\n');
  }

  function downloadIcs() {
    if (!lastDdayIcs) { toast('먼저 기준일이나 목표일을 넣어 주시기 바랍니다.'); return; }
    try {
      var blob = new Blob([lastDdayIcs.text], { type: 'text/calendar;charset=utf-8' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url; a.download = lastDdayIcs.name;
      document.body.appendChild(a); a.click();
      setTimeout(function () { document.body.removeChild(a); URL.revokeObjectURL(url); }, 1200);
      toast('📅 캘린더 파일(.ics)을 저장했습니다. 파일을 열면 캘린더 앱에 추가할 수 있습니다.');
    } catch (e) {
      toast('캘린더 파일을 만들지 못했습니다. 브라우저를 다시 열어 시도하시기 바랍니다.');
    }
  }

  function applyCat() {
    var cat = CATS[state.ddCat] || CATS.couple;
    setText('dday-start-label', cat.startLabel);
    setText('dday-target-label', cat.targetLabel);
    setText('dd-sub', cat.emoji + ' ' + cat.name + ' — ' + cat.startGoal);
    var chips = document.querySelectorAll('[data-dd-cat]');
    for (var i = 0; i < chips.length; i++) {
      chips[i].setAttribute('aria-pressed', chips[i].getAttribute('data-dd-cat') === state.ddCat ? 'true' : 'false');
    }
    var stEl = $('dday-start');
    if (stEl) stEl.setAttribute('aria-label', cat.startLabel);
    var tgEl = $('dday-target');
    if (tgEl) tgEl.setAttribute('aria-label', cat.targetLabel);
  }

  /* ======================================================================
     TAB 3 — 평일·영업일
     ====================================================================== */
  var lastWdText = '';

  function calcWD(s, e, includeStart, useHoliday) {
    var swapped = s > e;
    var a = swapped ? e : s, b2 = swapped ? s : e;
    var diff = diffDays(a, b2);
    var count = includeStart ? diff + 1 : diff;
    var first = includeStart ? a : addDays(a, 1);
    var weekdays = 0, weekend = 0, holCount = 0, holWeekday = 0, holList = [], loopDays = 0;
    for (var d = first; d <= b2; d = addDays(d, 1)) {
      loopDays++;
      var wd = d.getUTCDay();
      var k = iso(d);
      var isH = Object.prototype.hasOwnProperty.call(HOLIDAYS, k);
      var isWeekend = (wd === 0 || wd === 6);
      if (isWeekend) weekend++; else weekdays++;
      if (isH) { holCount++; if (!isWeekend) holWeekday++; holList.push({ date: d, name: HOLIDAYS[k] }); }
    }
    var covered = (a >= HOL_FIRST && b2 <= HOL_LAST);
    var anyHolData = !(b2 < HOL_FIRST || a > HOL_LAST);
    var bizdays = useHoliday ? (weekdays - holWeekday) : weekdays;
    return {
      swapped: swapped, start: a, end: b2, diff: diff, count: count, weekdays: weekdays, weekend: weekend,
      holCount: holCount, holWeekday: holWeekday, holList: holList, covered: covered, anyHolData: anyHolData,
      bizdays: bizdays, weeks: Math.floor(count / 7), rem: count % 7
    };
  }

  function renderWD() {
    var s = parseISO(state.wdStart), e = parseISO(state.wdEnd);
    var emptyEl = $('wd-empty'), resEl = $('wd-result'), warnEl = $('wd-warn');
    if (!s || !e) {
      resEl.hidden = true; emptyEl.hidden = false;
      lastWdText = '';
      return;
    }
    emptyEl.hidden = true; resEl.hidden = false;
    var r = calcWD(s, e, !!state.wdInclude, state.wdHoliday !== false);

    setText('r-wd-total', fmtNum(r.count));
    setText('r-wd-total-sub', (state.wdInclude ? '시작일 포함' : '시작일 미포함 (날짜 차이)') + (r.swapped ? ' · 두 날짜를 바꿔 계산' : ''));
    setText('r-wd-weeks', r.weeks + '주 ' + r.rem + '일');
    setText('r-wd-weeks-sub', '총 ' + fmtNum(r.count) + '일 ÷ 7');
    setText('r-wd-weekdays', fmtNum(r.weekdays));
    setText('r-wd-weekdays-sub', '월~금 · 주말(토·일) ' + fmtNum(r.weekend) + '일');
    setText('r-wd-bizdays', fmtNum(r.bizdays));
    setText('r-wd-bizdays-sub', state.wdHoliday !== false ? ('평일 − 공휴일 ' + fmtNum(r.holWeekday) + '일') : '공휴일 제외 꺼짐 (평일 그대로)');
    setText('r-wd-start-line', fmtFull(r.start) + (r.swapped ? ' (원래 종료일)' : ''));
    setText('r-wd-end-line', fmtFull(r.end) + (r.swapped ? ' (원래 시작일)' : ''));
    setText('r-wd-weekend', fmtNum(r.weekend) + '일');
    setText('r-wd-holidays', fmtNum(r.holCount) + '일 (평일 공휴일 ' + fmtNum(r.holWeekday) + '일)' + (r.covered ? '' : ' · 공휴일 데이터는 2026~2027년만 반영'));

    var hl = $('r-wd-holiday-list');
    if (r.holList.length) {
      hl.hidden = false;
      hl.innerHTML = '<b>기간 안 공휴일:</b> ' + r.holList.map(function (h) {
        return '<span>' + fmtMD(h.date) + ' ' + h.name + '</span>';
      }).join('');
    } else { hl.hidden = true; hl.innerHTML = ''; }

    var warns = [];
    if (r.swapped) warns.push('ℹ️ 종료일이 시작일보다 빨라서 두 날짜를 바꿔 계산했습니다.');
    if (!r.covered && r.anyHolData) warns.push('ℹ️ 공휴일 데이터는 2026~2027년만 있습니다. 그 밖의 날짜는 공휴일 없이 평일만 셌습니다.');
    if (!r.anyHolData) warns.push('ℹ️ 2026~2027년 밖의 날짜입니다. 공휴일을 빼지 않고 평일 수만 계산했습니다.');
    if (warns.length) { warnEl.hidden = false; warnEl.innerHTML = warns.join('<br>'); }
    else { warnEl.hidden = true; warnEl.innerHTML = ''; }

    // 복사용 텍스트
    var lines = ['📅 번제로 평일·영업일 계산 (' + fmtFull(TODAY) + ' 기준)'];
    lines.push('• 시작일: ' + fmtFull(r.start));
    lines.push('• 종료일: ' + fmtFull(r.end));
    lines.push('• 총 일수: ' + fmtNum(r.count) + '일 (' + (state.wdInclude ? '시작일 포함' : '시작일 미포함') + ')');
    lines.push('• 주수: ' + r.weeks + '주 ' + r.rem + '일');
    lines.push('• 평일(월~금): ' + fmtNum(r.weekdays) + '일 · 주말(토·일): ' + fmtNum(r.weekend) + '일');
    lines.push('• 공휴일: ' + fmtNum(r.holCount) + '일 (평일 공휴일 ' + fmtNum(r.holWeekday) + '일)');
    lines.push('• 영업일(평일 − 공휴일): ' + fmtNum(r.bizdays) + '일' + (state.wdHoliday !== false ? '' : ' (공휴일 제외 꺼짐)'));
    if (r.holList.length) lines.push('• 기간 안 공휴일: ' + r.holList.map(function (h) { return fmtMD(h.date) + ' ' + h.name; }).join(', '));
    lastWdText = lines.join('\n');
  }

  /* ======================================================================
     탭 전환
     ====================================================================== */
  var TAB_IDS = ['age', 'dday', 'wd'];
  function activateTab(key, focus) {
    if (TAB_IDS.indexOf(key) < 0) key = 'age';
    state.tab = key;
    saveState();
    TAB_IDS.forEach(function (k) {
      var btn = $('tab-' + k), panel = $('panel-' + k);
      var on = (k === key);
      if (btn) {
        btn.setAttribute('aria-selected', on ? 'true' : 'false');
        btn.tabIndex = on ? 0 : -1;
        if (on && focus) btn.focus();
      }
      if (panel) { if (on) panel.removeAttribute('hidden'); else panel.setAttribute('hidden', ''); }
    });
    try { history.replaceState(null, '', location.pathname + (location.search || '') + (key === 'age' ? '' : '#' + key)); } catch (e) {}
  }

  function initTabs() {
    var btns = document.querySelectorAll('.tab-btn');
    for (var i = 0; i < btns.length; i++) {
      (function (btn) {
        btn.addEventListener('click', function () { activateTab(btn.getAttribute('data-tab')); });
        btn.addEventListener('keydown', function (ev) {
          var idx = TAB_IDS.indexOf(btn.getAttribute('data-tab'));
          var next = -1;
          if (ev.key === 'ArrowRight') next = (idx + 1) % TAB_IDS.length;
          else if (ev.key === 'ArrowLeft') next = (idx - 1 + TAB_IDS.length) % TAB_IDS.length;
          else if (ev.key === 'Home') next = 0;
          else if (ev.key === 'End') next = TAB_IDS.length - 1;
          if (next >= 0) { ev.preventDefault(); activateTab(TAB_IDS[next], true); }
        });
      })(btns[i]);
    }
  }

  /* ======================================================================
     이벤트 연결
     ====================================================================== */
  function init() {
    // 초기 입력값
    $('birth').value = state.birth || '';
    $('dday-start').value = state.ddStart || '';
    $('dday-target').value = state.ddTarget || '';
    if (!state.wdStart) state.wdStart = iso(TODAY);
    if (!state.wdEnd) state.wdEnd = iso(addDays(TODAY, 30));
    $('wd-start').value = state.wdStart;
    $('wd-end').value = state.wdEnd;
    $('wd-include').checked = !!state.wdInclude;
    $('wd-holiday').checked = state.wdHoliday !== false;
    if (!CATS[state.ddCat]) state.ddCat = 'couple';
    applyCat();

    // 탭 초기화 (해시 우선)
    initTabs();
    var hash = (location.hash || '').replace('#', '');
    var startTab = TAB_IDS.indexOf(hash) >= 0 ? hash : (TAB_IDS.indexOf(state.tab) >= 0 ? state.tab : 'age');
    activateTab(startTab);

    // 만 나이 입력
    $('birth').addEventListener('input', function () {
      state.birth = this.value; saveState(); renderAge();
    });
    $('birth').addEventListener('change', function () {
      state.birth = this.value; saveState(); renderAge();
    });
    var exBtns = document.querySelectorAll('[data-example-birth]');
    for (var i = 0; i < exBtns.length; i++) {
      (function (btn) {
        btn.addEventListener('click', function () {
          state.birth = btn.getAttribute('data-example-birth');
          $('birth').value = state.birth;
          saveState(); renderAge();
        });
      })(exBtns[i]);
    }

    // D-day 입력
    $('dday-start').addEventListener('input', function () { state.ddStart = this.value; saveState(); renderDday(); });
    $('dday-target').addEventListener('input', function () { state.ddTarget = this.value; saveState(); renderDday(); });
    $('dday-start').addEventListener('change', function () { state.ddStart = this.value; saveState(); renderDday(); });
    $('dday-target').addEventListener('change', function () { state.ddTarget = this.value; saveState(); renderDday(); });
    var chips = document.querySelectorAll('[data-dd-cat]');
    for (var j = 0; j < chips.length; j++) {
      (function (chip) {
        chip.addEventListener('click', function () {
          state.ddCat = chip.getAttribute('data-dd-cat');
          saveState(); applyCat(); renderDday();
        });
      })(chips[j]);
    }
    $('dday-start-today').addEventListener('click', function () {
      state.ddStart = iso(TODAY);
      $('dday-start').value = state.ddStart;
      saveState(); renderDday();
    });

    // 평일 계산 입력
    $('wd-start').addEventListener('input', function () { state.wdStart = this.value; saveState(); renderWD(); });
    $('wd-end').addEventListener('input', function () { state.wdEnd = this.value; saveState(); renderWD(); });
    $('wd-start').addEventListener('change', function () { state.wdStart = this.value; saveState(); renderWD(); });
    $('wd-end').addEventListener('change', function () { state.wdEnd = this.value; saveState(); renderWD(); });
    $('wd-include').addEventListener('change', function () { state.wdInclude = this.checked; saveState(); renderWD(); });
    $('wd-holiday').addEventListener('change', function () { state.wdHoliday = this.checked; saveState(); renderWD(); });

    // 복사·저장 버튼
    $('age-copy').addEventListener('click', function () {
      if (!lastAgeText) { toast('생년월일을 먼저 넣어 주시기 바랍니다.'); return; }
      copyText(lastAgeText);
    });
    $('dday-copy').addEventListener('click', function () {
      if (!lastDdayText) { toast('기준일이나 목표일을 먼저 넣어 주시기 바랍니다.'); return; }
      copyText(lastDdayText);
    });
    $('dday-ics').addEventListener('click', downloadIcs);
    $('wd-copy').addEventListener('click', function () {
      if (!lastWdText) { toast('시작일과 종료일을 먼저 넣어 주시기 바랍니다.'); return; }
      copyText(lastWdText);
    });

    // 첫 계산
    renderAge();
    renderDday();
    renderWD();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
