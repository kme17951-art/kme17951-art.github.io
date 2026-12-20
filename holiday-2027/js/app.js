/* 2027 연차 뽑뽑이 — 황금연휴 조합기
 * 공휴일 데이터: 우주항공청 「2027년 월력요항」(2026.6.29 발표) · 관공서의 공휴일에 관한 규정
 * 임시공휴일·선거일은 포함하지 않았습니다.
 * 모든 계산과 이미지 생성은 브라우저 안에서만 이루어집니다.
 */
(function () {
  'use strict';

  var WD = ['일', '월', '화', '수', '목', '금', '토'];
  var FONT = '"Pretendard","Noto Sans KR","Noto Sans CJK KR","Apple SD Gothic Neo","Malgun Gothic",sans-serif';

  /* ── 2027년 공휴일 (24일, 대체공휴일 7일 포함) ─────────────────────────── */
  var HOLIDAYS = {
    '2027-01-01': { name: '신정',              short: '신정',     sub: false },
    '2027-02-06': { name: '설 연휴',            short: '설',       sub: false },
    '2027-02-07': { name: '설날',              short: '설날',     sub: false },
    '2027-02-08': { name: '설 연휴',            short: '설',       sub: false },
    '2027-02-09': { name: '대체공휴일(설날)',    short: '설',       sub: true  },
    '2027-03-01': { name: '삼일절',             short: '삼일절',   sub: false },
    '2027-05-01': { name: '노동절',             short: '노동절',   sub: false },
    '2027-05-03': { name: '대체공휴일(노동절)',  short: '노동절',   sub: true  },
    '2027-05-05': { name: '어린이날',           short: '어린이날', sub: false },
    '2027-05-13': { name: '부처님오신날',        short: '부처님',   sub: false },
    '2027-06-06': { name: '현충일',             short: '현충일',   sub: false },
    '2027-07-17': { name: '제헌절',             short: '제헌절',   sub: false },
    '2027-07-19': { name: '대체공휴일(제헌절)',  short: '제헌절',   sub: true  },
    '2027-08-15': { name: '광복절',             short: '광복절',   sub: false },
    '2027-08-16': { name: '대체공휴일(광복절)',  short: '광복절',   sub: true  },
    '2027-09-14': { name: '추석 연휴',           short: '추석',     sub: false },
    '2027-09-15': { name: '추석',               short: '추석',     sub: false },
    '2027-09-16': { name: '추석 연휴',           short: '추석',     sub: false },
    '2027-10-03': { name: '개천절',             short: '개천절',   sub: false },
    '2027-10-04': { name: '대체공휴일(개천절)',  short: '개천절',   sub: true  },
    '2027-10-09': { name: '한글날',             short: '한글날',   sub: false },
    '2027-10-11': { name: '대체공휴일(한글날)',  short: '한글날',   sub: true  },
    '2027-12-25': { name: '성탄절',             short: '성탄절',   sub: false },
    '2027-12-27': { name: '대체공휴일(성탄절)',  short: '성탄절',   sub: true  }
  };

  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function keyOf(y, m, d) { return y + '-' + pad2(m) + '-' + pad2(d); }

  /* ── 날짜 배열: 2027-01-01 ~ 2028-01-02 (연말 연휴가 2028년 주말까지 이어지는 경우 계산용) ── */
  var days = [];
  var IDX = {};
  (function buildDays() {
    var t = Date.UTC(2027, 0, 1);
    var end = Date.UTC(2028, 0, 2);
    var i = 0;
    while (t <= end) {
      var dt = new Date(t);
      var y = dt.getUTCFullYear(), m = dt.getUTCMonth() + 1, d = dt.getUTCDate(), dow = dt.getUTCDay();
      var key = keyOf(y, m, d);
      var hol = HOLIDAYS[key] || null;
      var weekend = (dow === 0 || dow === 6);
      var rest = !!hol || weekend;
      var day = {
        i: i, t: t, y: y, m: m, d: d, dow: dow, key: key, hol: hol,
        isHoliday: !!hol, isWeekend: weekend, isRest: rest, isWork: !rest
      };
      days.push(day);
      IDX[key] = i;
      t += 86400000; i++;
    }
  })();

  var LAST_2027 = IDX['2027-12-31'];

  function fmtMD(d) { return d.m + '월 ' + d.d + '일(' + WD[d.dow] + ')'; }
  function fmtShort(d) { return d.m + '/' + d.d + '(' + WD[d.dow] + ')'; }
  function fmtRange(a, b) {
    if (a.y === b.y) return a.y + '년 ' + fmtMD(a) + ' ~ ' + fmtMD(b);
    return a.y + '년 ' + fmtMD(a) + ' ~ ' + b.y + '년 ' + fmtMD(b);
  }
  function fmtRangeShort(a, b) {
    if (a.y === b.y) return fmtMD(a) + ' ~ ' + fmtMD(b);
    return fmtMD(a) + ' ~ ' + b.y + '년 ' + fmtMD(b);
  }

  /* ── 3일 이상 기본 연휴 (연차 0일) ─────────────────────────────────────── */
  function baseRuns() {
    var runs = [], cur = null;
    for (var i = 0; i <= LAST_2027; i++) {
      var d = days[i];
      if (d.isRest) {
        if (!cur) cur = { start: i, end: i };
        else cur.end = i;
      } else if (cur) {
        if (cur.end - cur.start + 1 >= 3) runs.push(cur);
        cur = null;
      }
    }
    if (cur && cur.end - cur.start + 1 >= 3) runs.push(cur);
    return runs;
  }

  /* ── 연차 N일로 만들 수 있는 최대 연속 휴가 구간 찾기 ─────────────────── */
  function findCourses(N) {
    var n = days.length;
    var pref = [0];
    for (var i = 0; i < n; i++) pref.push(pref[i] + (days[i].isWork ? 1 : 0));
    var out = [];
    for (var s = 0; s <= LAST_2027; s++) {
      if (s > 0 && days[s - 1].isRest) continue;        // 최대 구간만 (앞에 쉬는 날이 붙으면 더 길어지므로 제외)
      for (var e = s; e < n; e++) {
        if (e < n - 1 && days[e + 1].isRest) continue;  // 최대 구간만
        var k = pref[e + 1] - pref[s];
        if (k < 1 || k > N) continue;
        // 공휴일이 하나라도 포함되어야 '황금연휴' 후보
        var hasHol = false;
        for (var x = s; x <= e; x++) { if (days[x].isHoliday) { hasHol = true; break; } }
        if (!hasHol) continue;
        out.push({ start: s, end: e, k: k, len: e - s + 1 });
      }
    }
    return out;
  }

  function rankCourses(N) {
    /* 연차 N일을 다 쓰는 코스만: 연차 일수가 같으므로 효율(총 연휴 ÷ 연차) 순 = 총 연휴가 긴 순 */
    var all = findCourses(N).filter(function (c) { return c.k === N; });
    all.sort(function (a, b) {
      if (b.len !== a.len) return b.len - a.len;
      return a.start - b.start;
    });
    var out = [];
    for (var i = 0; i < all.length; i++) {
      var c = all[i];
      var skip = false;
      for (var j = 0; j < out.length; j++) {
        var o = out[j];
        if (o.start <= c.end && o.end >= c.start) { skip = true; break; }  // 같은 휴일 구간을 겹치는 코스는 가장 긴 것만
      }
      if (!skip) out.push(c);
      if (out.length >= 10) break;
    }
    return out;
  }

  function longestCourse(N) {
    var all = findCourses(N);
    if (!all.length) return null;
    all.sort(function (a, b) {
      if (b.len !== a.len) return b.len - a.len;
      if (a.k !== b.k) return a.k - b.k;
      return a.start - b.start;
    });
    return all[0];
  }

  function courseInfo(c) {
    var leave = [], hols = [], seen = {};
    for (var i = c.start; i <= c.end; i++) {
      var d = days[i];
      if (d.isWork) leave.push(d);
      if (d.isHoliday && !seen[d.hol.name]) { seen[d.hol.name] = 1; hols.push(d.hol.name); }
    }
    var eff = Math.round((c.len / c.k) * 10) / 10;
    return {
      start: days[c.start], end: days[c.end], k: c.k, len: c.len,
      leave: leave, hols: hols, eff: eff
    };
  }

  /* ── 직접 날짜 계산 ───────────────────────────────────────────────────── */
  function calcRange(startKey, endKey) {
    var a = IDX[startKey], b = IDX[endKey];
    if (a == null || b == null || a > LAST_2027 || b > LAST_2027) return null;
    if (a > b) { var tmp = a; a = b; b = tmp; }
    var leave = [], hols = [], weekend = 0, holCount = 0;
    for (var i = a; i <= b; i++) {
      var d = days[i];
      if (d.isWork) leave.push(d);
      else if (d.isWeekend) weekend++;
      else if (d.isHoliday) { holCount++; hols.push(d); }
    }
    return {
      start: days[a], end: days[b], total: b - a + 1,
      leave: leave, hols: hols, holCount: holCount, weekend: weekend
    };
  }

  /* ── 상태 ─────────────────────────────────────────────────────────────── */
  var state = {
    N: 1,
    viewMonth: 9,
    selStart: '2027-09-11',
    selEnd: '2027-09-16',
    picking: false,
    customTouched: false,
    canvas: null
  };

  var $ = function (id) { return document.getElementById(id); };
  var elToast = $('toast'), toastTimer = null;
  function toast(msg) {
    if (!elToast) return;
    elToast.textContent = msg;
    elToast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { elToast.classList.remove('show'); }, 1900);
  }

  function copyText(text, onDone) {
    function fallback() {
      try {
        var ta = document.createElement('textarea');
        ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.top = '-1000px'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select(); ta.setSelectionRange(0, ta.value.length);
        var ok = document.execCommand('copy'); document.body.removeChild(ta);
        if (ok) onDone(); else toast('복사가 안 됐습니다. 주소창의 링크를 길게 눌러 복사하시기 바랍니다.');
      } catch (e) { toast('복사가 안 됐습니다. 주소창의 링크를 길게 눌러 복사하시기 바랍니다.'); }
    }
    if (navigator.clipboard && navigator.clipboard.writeText && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(onDone, fallback);
    } else fallback();
  }

  /* ── 1. 연차 선택 + 최장/랭킹 ─────────────────────────────────────────── */
  var MIN_LEAVE = 1, MAX_LEAVE = 25, CUSTOM_MIN = 6;
  var LEAVE_PRESETS = [10, 15, 20];

  function applyLeaveN(n) {
    n = Math.round(Number(n));
    if (!(n >= MIN_LEAVE && n <= MAX_LEAVE)) {
      toast('연차는 1일부터 ' + MAX_LEAVE + '일 사이로 넣어 주시기 바랍니다.');
      return;
    }
    if (state.N === n) { renderLeaveBtns(); return; }
    state.N = n;
    renderLeaveBtns();
    renderLongest();
    renderRank();
    if (!state.customTouched) {
      var lc = longestCourse(n);
      if (lc) setRange(days[lc.start].key, days[lc.end].key, false);
    }
  }

  function renderLeaveBtns() {
    var box = $('leave-btns');
    box.innerHTML = '';
    for (var n = 1; n <= 5; n++) {
      (function (n) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'leave-btn';
        b.setAttribute('aria-pressed', n === state.N ? 'true' : 'false');
        b.setAttribute('data-gc', 'holiday_leave_day');
        b.setAttribute('data-gc-title', '연차 ' + n + '일 선택');
        var bb = document.createElement('b'); bb.textContent = n + '일';
        var sp = document.createElement('span'); sp.textContent = '연차';
        b.appendChild(bb); b.appendChild(sp);
        b.addEventListener('click', function () { applyLeaveN(n); });
        box.appendChild(b);
      })(n);
    }

    var presets = $('leave-presets');
    if (presets) {
      presets.innerHTML = '';
      LEAVE_PRESETS.forEach(function (n) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'leave-btn';
        b.setAttribute('aria-pressed', n === state.N ? 'true' : 'false');
        b.setAttribute('data-gc', 'holiday_leave_preset');
        b.setAttribute('data-gc-title', '연차 ' + n + '일 프리셋');
        var bb = document.createElement('b'); bb.textContent = n + '일';
        var sp = document.createElement('span'); sp.textContent = '프리셋';
        b.appendChild(bb); b.appendChild(sp);
        b.addEventListener('click', function () { applyLeaveN(n); });
        presets.appendChild(b);
      });
    }

    var inp = $('leave-n-input');
    if (inp) inp.value = state.N > 5 ? String(state.N) : '';
  }

  function chipsFor(info) {
    var wrap = document.createDocumentFragment();
    info.leave.forEach(function (d) {
      var c = document.createElement('span'); c.className = 'chip leave';
      c.textContent = '연차 ' + fmtShort(d);
      wrap.appendChild(c);
    });
    info.hols.forEach(function (name) {
      var c = document.createElement('span'); c.className = 'chip hol';
      c.textContent = name;
      wrap.appendChild(c);
    });
    return wrap;
  }

  function renderLongest() {
    var box = $('longest-box');
    box.innerHTML = '';
    if (state.N > 5) { renderPlan(box); return; }
    var lc = longestCourse(state.N);
    if (!lc) { box.hidden = true; return; }
    box.hidden = false;
    var info = courseInfo(lc);

    var tag = document.createElement('span'); tag.className = 'lg-tag';
    tag.textContent = '🏆 연차 ' + state.N + '일 최장 코스';
    var title = document.createElement('p'); title.className = 'lg-title';
    title.innerHTML = '연차 <b>' + info.k + '일</b> 쓰면 <b>총 ' + info.len + '일</b> 연휴!';
    var dates = document.createElement('p'); dates.className = 'lg-dates';
    dates.textContent = fmtRange(info.start, info.end);
    var chips = document.createElement('div'); chips.className = 'lg-chips';
    chips.appendChild(chipsFor(info));
    var eff = document.createElement('span'); eff.className = 'chip need';
    eff.textContent = '연차 1일당 ' + info.eff + '일 휴가';
    chips.appendChild(eff);

    var btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'lg-btn';
    btn.setAttribute('data-gc', 'holiday_use_longest');
    btn.textContent = '이 코스로 결과 이미지·링크 만들기 ↓';
    btn.addEventListener('click', function () {
      useRange(days[lc.start].key, days[lc.end].key);
    });

    box.appendChild(tag); box.appendChild(title); box.appendChild(dates); box.appendChild(chips); box.appendChild(btn);
  }

  /* ── 연차 6일 이상: 여러 황금연휴에 나눠 쓰는 배분 추천 (구간 가중치 DP) ── */
  function planCourses(N) {
    var n = days.length;
    var cands = findCourses(N);
    var endAt = {};
    for (var c = 0; c < cands.length; c++) {
      var cd = cands[c];
      (endAt[cd.end] = endAt[cd.end] || []).push(cd);
    }
    /* dp[i][b] = { v: 총 연휴 일수 최대, u: 쓴 연차 일수 } — days[0..i-1]에서 연차 b일 이하 사용 */
    var dp = [], take = [], i, b;
    for (i = 0; i <= n; i++) {
      dp.push(new Array(N + 1)); take.push(new Array(N + 1));
      for (b = 0; b <= N; b++) { dp[i][b] = { v: 0, u: 0 }; take[i][b] = null; }
    }
    for (i = 1; i <= n; i++) {
      var ends = endAt[i - 1];
      for (b = 0; b <= N; b++) {
        var best = dp[i - 1][b], ch = null;
        if (ends) {
          for (var j = 0; j < ends.length; j++) {
            var co = ends[j];
            if (co.k > b) continue;
            var prev = dp[co.start][b - co.k];
            var v = prev.v + co.len, u = prev.u + co.k;
            if (v > best.v || (v === best.v && u < best.u)) { best = { v: v, u: u }; ch = co; }
          }
        }
        dp[i][b] = best;
        take[i][b] = ch ? { s: ch.start, k: ch.k, len: ch.len } : null;
      }
    }
    var bestB = 0;
    for (b = 1; b <= N; b++) {
      if (dp[n][b].v > dp[n][bestB].v || (dp[n][b].v === dp[n][bestB].v && dp[n][b].u < dp[n][bestB].u)) bestB = b;
    }
    var items = [], pos = n, left = bestB;
    while (pos > 0) {
      var tk = take[pos][left];
      if (!tk) { pos--; continue; }
      items.push({ start: tk.s, end: pos - 1, k: tk.k, len: tk.len });
      left -= tk.k; pos = tk.s;
    }
    items.reverse();
    return { items: items, used: dp[n][bestB].u, total: dp[n][bestB].v };
  }

  function renderPlan(box) {
    var plan = planCourses(state.N);
    if (!plan.items.length) { box.hidden = true; return; }
    box.hidden = false;

    var tag = document.createElement('span'); tag.className = 'lg-tag';
    tag.textContent = '🏆 연차 ' + state.N + '일 배분 추천';
    var title = document.createElement('p'); title.className = 'lg-title';
    title.innerHTML = '연차 <b>' + plan.used + '일</b>을 <b>' + plan.items.length + '곳</b> 황금연휴에 나눠 쓰면 <b>총 ' + plan.total + '일</b> 연휴!';
    var sub = document.createElement('p'); sub.className = 'lg-dates';
    sub.textContent = '연차 1일당 평균 ' + (Math.round((plan.total / plan.used) * 10) / 10) + '일을 쉬는 배분입니다. 위에서부터 순서대로 쓰시면 됩니다.';

    var ul = document.createElement('ul'); ul.className = 'lg-plan';
    var top = plan.items[0];
    plan.items.forEach(function (c) {
      var a = days[c.start], e = days[c.end];
      var li = document.createElement('li');
      var d = document.createElement('span'); d.className = 'lp-dates';
      d.textContent = fmtRangeShort(a, e);
      var m = document.createElement('span'); m.className = 'lp-meta';
      m.innerHTML = '<b>연차 ' + c.k + '일</b> · <span class="lp-total">총 ' + c.len + '일</span>';
      li.appendChild(d); li.appendChild(m);
      ul.appendChild(li);
      if (c.len > top.len) top = c;
    });

    box.appendChild(tag); box.appendChild(title); box.appendChild(sub); box.appendChild(ul);
    if (plan.used < state.N) {
      var rem = document.createElement('p'); rem.className = 'lg-foot';
      rem.textContent = '남은 연차 ' + (state.N - plan.used) + '일은 2027년 공휴일에 붙여 쓸 곳이 없어 배분에 넣지 않았습니다.';
      box.appendChild(rem);
    } else {
      var foot = document.createElement('p'); foot.className = 'lg-foot';
      foot.textContent = '연차 ' + plan.used + '일을 모두 써서 총 ' + plan.total + '일을 쉬는 조합입니다.';
      box.appendChild(foot);
    }

    var btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'lg-btn';
    btn.setAttribute('data-gc', 'holiday_use_plan');
    btn.textContent = '이 배분에서 가장 긴 코스로 결과 이미지·링크 만들기 ↓';
    btn.addEventListener('click', function () {
      useRange(days[top.start].key, days[top.end].key);
    });
    box.appendChild(btn);
  }

  function renderRank() {
    var box = $('rank-list');
    box.innerHTML = '';
    $('rank-n').textContent = String(state.N);
    var lead = $('rank-lead'), sub = $('rank-sub');
    if (lead && sub) {
      if (state.N > 5) {
        lead.innerHTML = '연차 <span id="rank-n">' + state.N + '</span>일을 한 번에 붙여 쓰는 최장 코스';
        sub.textContent = '(한 구간에 몰아서 쓸 때 · 총 연휴가 긴 순서)';
      } else {
        lead.innerHTML = '연차 <span id="rank-n">' + state.N + '</span>일을 다 쓰는 추천 코스';
        sub.textContent = '(효율순 = 총 연휴가 긴 순서)';
      }
    }
    var list = rankCourses(state.N).slice(0, 6);
    list.forEach(function (c, idx) {
      var info = courseInfo(c);
      var card = document.createElement('article');
      card.className = 'course';

      var top = document.createElement('div'); top.className = 'course-top';
      var no = document.createElement('span'); no.className = 'rank-no'; no.textContent = (idx + 1) + '위';
      var tt = document.createElement('span'); tt.className = 'course-title';
      tt.innerHTML = '연차 <b>' + info.k + '일</b> 쓰면 <b>총 ' + info.len + '일</b> 연휴!';
      var ef = document.createElement('span'); ef.className = 'eff'; ef.textContent = '1일당 ' + info.eff + '일';
      top.appendChild(no); top.appendChild(tt); top.appendChild(ef);

      var dt = document.createElement('p'); dt.className = 'course-dates'; dt.textContent = fmtRangeShort(info.start, info.end);
      var ch = document.createElement('div'); ch.className = 'course-chips'; ch.appendChild(chipsFor(info));

      var btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'course-btn';
      btn.setAttribute('data-gc', 'holiday_use_course');
      btn.setAttribute('data-gc-title', '추천 코스 ' + (idx + 1) + '위 사용');
      btn.textContent = '이 코스로 이미지·링크 만들기 ↓';
      btn.addEventListener('click', function () {
        useRange(days[c.start].key, days[c.end].key);
      });

      card.appendChild(top); card.appendChild(dt); card.appendChild(ch); card.appendChild(btn);
      box.appendChild(card);
    });
  }

  function useRange(sKey, eKey) {
    state.customTouched = true;
    setRange(sKey, eKey, true);
    var rc = $('range-card');
    if (rc && rc.scrollIntoView) rc.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  /* ── 2. 직접 날짜 계산 + 공유 ─────────────────────────────────────────── */
  var elStart = $('in-start'), elEnd = $('in-end');

  function setRange(sKey, eKey, notify) {
    var a = IDX[sKey], b = IDX[eKey];
    if (a == null || b == null || a > LAST_2027 || b > LAST_2027) return;
    if (a > b) { var t = sKey; sKey = eKey; eKey = t; a = IDX[sKey]; b = IDX[eKey]; }
    state.selStart = sKey;
    state.selEnd = eKey;
    state.picking = false;
    elStart.value = sKey;
    elEnd.value = eKey;
    state.viewMonth = days[a].m;
    renderRange();
    renderCalendar();
    renderMonthChips();
  }

  function renderRange() {
    var box = $('range-result');
    box.innerHTML = '';
    var calc = calcRange(state.selStart, state.selEnd);
    if (!calc) {
      var p = document.createElement('p'); p.className = 'rr-err';
      p.textContent = '2027년 1월 1일 ~ 2027년 12월 31일 사이의 날짜를 골라 주시기 바랍니다.';
      box.appendChild(p);
      return;
    }

    var title = document.createElement('p'); title.className = 'rr-title';
    title.innerHTML = '총 <b>' + calc.total + '일</b> 연휴!';
    var dates = document.createElement('p'); dates.className = 'rr-dates';
    dates.textContent = fmtRange(calc.start, calc.end);
    var chips = document.createElement('div'); chips.className = 'rr-chips';

    if (calc.leave.length) {
      var c1 = document.createElement('span'); c1.className = 'chip leave';
      c1.textContent = '연차 ' + calc.leave.length + '일 필요: ' + calc.leave.map(fmtShort).join(', ');
      chips.appendChild(c1);
    } else {
      var c0 = document.createElement('span'); c0.className = 'chip zero';
      c0.textContent = '연차 0일! 그냥 쉬는 날만으로 ' + calc.total + '일';
      chips.appendChild(c0);
    }
    var c2 = document.createElement('span'); c2.className = 'chip wk';
    c2.textContent = '주말 ' + calc.weekend + '일';
    chips.appendChild(c2);
    if (calc.holCount) {
      var c3 = document.createElement('span'); c3.className = 'chip hol';
      c3.textContent = '공휴일 ' + calc.holCount + '일';
      chips.appendChild(c3);
    }

    box.appendChild(title); box.appendChild(dates); box.appendChild(chips);

    if (calc.hols.length) {
      var hl = document.createElement('p'); hl.className = 'rr-sub';
      hl.textContent = '들어 있는 공휴일: ' + calc.hols.map(function (d) { return fmtMD(d) + ' ' + d.hol.name; }).join(' · ');
      box.appendChild(hl);
    }
    if (calc.leave.length && !calc.holCount) {
      var hint = document.createElement('p'); hint.className = 'rr-sub';
      hint.textContent = '이 기간에는 공휴일이 없습니다. 앞뒤로 주말·공휴일을 붙이면 연차를 아낄 수 있습니다.';
      box.appendChild(hint);
    }

    schedulePreview(calc);
  }

  var previewTimer = null;
  function schedulePreview(calc) {
    clearTimeout(previewTimer);
    previewTimer = setTimeout(function () {
      try {
        var canvas = drawShareCard(calc);
        state.canvas = canvas;
        var img = $('share-preview');
        if (img) img.src = canvas.toDataURL('image/png');
      } catch (e) { /* 미리보기 실패가 계산을 막지 않도록 */ }
    }, 40);
  }

  function shareUrl() {
    var base = location.origin + location.pathname;
    return base + '?s=' + state.selStart + '&e=' + state.selEnd + '&n=' + state.N;
  }

  function imageFileName() {
    var calc = calcRange(state.selStart, state.selEnd);
    if (!calc) return '2027-황금연휴.png';
    return '2027황금연휴_' + calc.start.m + '월' + calc.start.d + '일-' + calc.end.m + '월' + calc.end.d + '일_총' + calc.total + '일.png';
  }

  /* ── 결과 이미지 (1080×1350) ───────────────────────────────────────────── */
  function rr(g, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    g.beginPath();
    g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + h, r);
    g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r);
    g.arcTo(x, y, x + w, y, r);
    g.closePath();
  }

  function wrapLines(g, text, maxW) {
    var lines = [], cur = '';
    var tokens = text.split(' ');
    tokens.forEach(function (tk) {
      var test = cur ? cur + ' ' + tk : tk;
      if (g.measureText(test).width <= maxW) { cur = test; return; }
      if (cur) { lines.push(cur); cur = ''; }
      if (g.measureText(tk).width <= maxW) { cur = tk; return; }
      var chunk = '';
      for (var i = 0; i < tk.length; i++) {
        if (g.measureText(chunk + tk[i]).width > maxW && chunk) { lines.push(chunk); chunk = ''; }
        chunk += tk[i];
      }
      cur = chunk;
    });
    if (cur) lines.push(cur);
    return lines;
  }

  function drawShareCard(calc) {
    var W = 1080, H = 1350;
    var cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    var g = cv.getContext('2d');
    var padX = 92;

    g.fillStyle = '#f7f4ed'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#be185d'; g.fillRect(0, 0, W, 18);
    g.strokeStyle = '#e3dccd'; g.lineWidth = 3; rr(g, 44, 58, W - 88, H - 116, 36); g.stroke();

    g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    g.fillStyle = '#9d174d';
    g.font = '800 34px ' + FONT;
    g.fillText('2027 연차 뽑뽑이 · 황금연휴', padX, 162);

    /* 제목: 총 N일 연휴! */
    var head = '총 ' + calc.total + '일 연휴!';
    var fs = 128;
    g.font = '800 ' + fs + 'px ' + FONT;
    while (g.measureText(head).width > W - padX * 2 && fs > 56) { fs -= 6; g.font = '800 ' + fs + 'px ' + FONT; }
    g.fillStyle = '#17150f';
    g.fillText(head, padX, 326);

    /* 날짜 범위 */
    g.fillStyle = '#4a4438';
    g.font = '700 42px ' + FONT;
    var s = calc.start, e = calc.end;
    var rangeStr = (s.y === e.y)
      ? (s.y + '. ' + s.m + '. ' + s.d + '.(' + WD[s.dow] + ') ~ ' + e.m + '. ' + e.d + '.(' + WD[e.dow] + ')')
      : (s.y + '. ' + s.m + '. ' + s.d + '.(' + WD[s.dow] + ') ~ ' + e.y + '. ' + e.m + '. ' + e.d + '.(' + WD[e.dow] + ')');
    g.fillText(rangeStr, padX, 400);

    /* 연차 안내 알약 */
    var leaveTxt = calc.leave.length
      ? ('연차 ' + calc.leave.length + '일 사용: ' + calc.leave.map(function (d) { return d.m + '/' + d.d + '(' + WD[d.dow] + ')'; }).join(' · '))
      : '연차 0일! 주말·공휴일만으로 채웠습니다';
    g.font = '700 31px ' + FONT;
    var lines = wrapLines(g, leaveTxt, W - padX * 2 - 52);
    var lh = 46;
    var pillH = lines.length * lh + 26;
    g.fillStyle = calc.leave.length ? '#fdf0c2' : '#e3f7ee';
    rr(g, padX, 444, W - padX * 2, pillH, 22); g.fill();
    g.fillStyle = calc.leave.length ? '#92400e' : '#0e8a5c';
    lines.forEach(function (ln, i) { g.fillText(ln, padX + 26, 444 + 46 + i * lh); });

    /* 날짜 칸 그리드 */
    var items = [];
    for (var i = calc.start.i; i <= calc.end.i; i++) items.push(days[i]);
    var small = items.length <= 5;
    var cols = Math.min(items.length, 12);
    var gap = 10;
    var gridW = W - padX * 2;
    var maxCw = small ? 112 : 78;
    var cw = Math.min(maxCw, Math.floor((gridW - gap * (cols - 1)) / cols));
    var ch = cw >= 100 ? 138 : (cw >= 65 ? 112 : 100);
    var rowsCount = Math.ceil(items.length / cols);
    var gridTop = 444 + pillH + 64;
    var hasSub = false;

    for (var r = 0; r < rowsCount; r++) {
      var rowItems = items.slice(r * cols, r * cols + cols);
      var rowW = rowItems.length * cw + (rowItems.length - 1) * gap;
      var rx = (W - rowW) / 2;
      var ry = gridTop + r * (ch + gap);
      rowItems.forEach(function (d, j) {
        var x = rx + j * (cw + gap);
        var bg, fg, brd;
        if (d.isHoliday && d.hol.sub) { bg = '#efe7ff'; fg = '#6d28d9'; brd = '#d9c8fb'; hasSub = true; }
        else if (d.isHoliday) { bg = '#ffe4e8'; fg = '#be123c'; brd = '#f8c7ce'; }
        else if (d.isWeekend) { bg = '#efebe2'; fg = '#4a4438'; brd = '#e2ddd0'; }
        else { bg = '#fdf0c2'; fg = '#92400e'; brd = '#f1d98c'; }
        g.fillStyle = bg; rr(g, x, ry, cw, ch, 16); g.fill();
        g.strokeStyle = brd; g.lineWidth = 2; rr(g, x, ry, cw, ch, 16); g.stroke();
        g.textAlign = 'center';
        g.fillStyle = fg;
        g.font = '800 ' + Math.round(cw * (small ? 0.46 : 0.42)) + 'px ' + FONT;
        g.fillText(String(d.d), x + cw / 2, ry + Math.round(ch * 0.44));
        g.font = '700 ' + Math.round(cw * 0.3) + 'px ' + FONT;
        g.fillText(WD[d.dow], x + cw / 2, ry + Math.round(ch * 0.82));
      });
    }
    g.textAlign = 'left';

    /* 범례 */
    var legY = gridTop + rowsCount * (ch + gap) + 38;
    var legend = [{ c: '#ffe4e8', b: '#f8c7ce', t: '공휴일' }];
    if (hasSub) legend.push({ c: '#efe7ff', b: '#d9c8fb', t: '대체공휴일' });
    legend.push({ c: '#efebe2', b: '#e2ddd0', t: '주말' });
    legend.push({ c: '#fdf0c2', b: '#f1d98c', t: '연차 사용' });
    g.font = '700 26px ' + FONT;
    var legTotal = 0;
    legend.forEach(function (lg) { legTotal += 40 + g.measureText(lg.t).width + 32; });
    var lx = Math.max(padX, (W - legTotal + 32) / 2);
    legend.forEach(function (lg) {
      g.fillStyle = lg.c; rr(g, lx, legY - 24, 32, 32, 8); g.fill();
      g.strokeStyle = lg.b; g.lineWidth = 2; rr(g, lx, legY - 24, 32, 32, 8); g.stroke();
      g.fillStyle = '#4a4438';
      g.fillText(lg.t, lx + 42, legY + 2);
      lx += 40 + g.measureText(lg.t).width + 32;
    });

    /* 요약 3칸: 주말 · 공휴일 · 연차 사용 */
    var statY = Math.min(legY + 76, H - 430);
    var statH = 128;
    var statGap = 18;
    var statW = (gridW - statGap * 2) / 3;
    var stats = [
      { n: calc.weekend, t: '주말', bg: '#f1eee6', fg: '#4a4438' },
      { n: calc.holCount, t: '공휴일', bg: '#ffe4e8', fg: '#be123c' },
      { n: calc.leave.length, t: '연차 사용', bg: '#fdf0c2', fg: '#92400e' }
    ];
    stats.forEach(function (st, k) {
      var sx = padX + k * (statW + statGap);
      g.fillStyle = st.bg; rr(g, sx, statY, statW, statH, 22); g.fill();
      g.textAlign = 'center';
      g.fillStyle = st.fg;
      g.font = '800 56px ' + FONT;
      g.fillText(st.n + '일', sx + statW / 2, statY + 72);
      g.font = '700 26px ' + FONT;
      g.fillText(st.t, sx + statW / 2, statY + 108);
    });
    g.textAlign = 'left';

    /* 꼬리말 */
    g.strokeStyle = '#e3dccd'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(padX, H - 260); g.lineTo(W - padX, H - 260); g.stroke();

    g.fillStyle = '#17150f';
    g.font = '800 38px ' + FONT;
    g.fillText('내 연차, 어디에 쓸지 3초 만에', padX, H - 190);
    g.fillStyle = '#9d174d';
    g.font = '700 30px ' + FONT;
    g.fillText('kme17951-art.github.io/holiday-2027', padX, H - 132);
    g.fillStyle = '#7c7466';
    g.font = '600 24px ' + FONT;
    g.fillText('번제로 · 2027년 월력요항 기준', padX, H - 88);

    return cv;
  }

  /* ── 3. 달력 ──────────────────────────────────────────────────────────── */
  function monthHolidayDays(m) {
    return days.filter(function (d) { return d.y === 2027 && d.m === m && d.isHoliday; });
  }

  function renderMonthChips() {
    var box = $('month-chips');
    box.innerHTML = '';
    for (var m = 1; m <= 12; m++) {
      (function (m) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'mchip' + (monthHolidayDays(m).length ? ' has-hol' : '');
        b.setAttribute('aria-pressed', m === state.viewMonth ? 'true' : 'false');
        b.setAttribute('aria-label', '2027년 ' + m + '월 보기');
        b.setAttribute('data-gc', 'holiday_month');
        b.setAttribute('data-gc-title', '달력 ' + m + '월');
        b.textContent = m + '월';
        b.addEventListener('click', function () {
          state.viewMonth = m;
          renderMonthChips();
          renderCalendar();
        });
        box.appendChild(b);
      })(m);
    }
  }

  function renderCalendar() {
    var m = state.viewMonth;
    var title = $('cal-title');
    title.textContent = '2027년 ' + m + '월';

    var first = IDX[keyOf(2027, m, 1)];
    var firstDow = days[first].dow;
    var lastDay = new Date(Date.UTC(2027, m, 0)).getUTCDate();

    var selA = IDX[state.selStart], selB = IDX[state.selEnd];
    if (selA != null && selB != null && selA > selB) { var t = selA; selA = selB; selB = t; }

    var grid = $('cal-grid');
    grid.innerHTML = '';
    for (var i = 0; i < firstDow; i++) {
      var blank = document.createElement('span');
      blank.className = 'day blank';
      blank.setAttribute('aria-hidden', 'true');
      grid.appendChild(blank);
    }
    for (var d = 1; d <= lastDay; d++) {
      (function (d) {
        var idx = IDX[keyOf(2027, m, d)];
        var day = days[idx];
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'day';
        if (day.isHoliday) b.classList.add(day.hol.sub ? 'sub' : 'hol');
        else if (day.isWeekend) b.classList.add('wk', day.dow === 0 ? 'sun' : 'sat');
        if (idx >= selA && idx <= selB) {
          b.classList.add('inrange');
          if (idx === selA || idx === selB) b.classList.add('edge');
          if (selA === selB) b.classList.add('sel');
        }
        var label = '2027년 ' + m + '월 ' + d + '일 ' + WD[day.dow] + '요일';
        if (day.isHoliday) label += ' ' + day.hol.name;
        if (idx >= selA && idx <= selB) label += ' 선택됨';
        b.setAttribute('aria-label', label);
        b.setAttribute('aria-pressed', (idx >= selA && idx <= selB) ? 'true' : 'false');
        b.setAttribute('data-date', day.key);

        var n = document.createElement('span'); n.className = 'n'; n.textContent = String(d);
        b.appendChild(n);
        if (day.isHoliday && !day.hol.sub) {
          var h = document.createElement('span'); h.className = 'h'; h.textContent = day.hol.short;
          b.appendChild(h);
        } else if (day.isHoliday && day.hol.sub) {
          var hs = document.createElement('span'); hs.className = 'h'; hs.textContent = '대체';
          b.appendChild(hs);
        }

        b.addEventListener('click', function () { onDayClick(day); });
        grid.appendChild(b);
      })(d);
    }

    /* 이번 달 공휴일 목록 */
    var ul = $('month-hols');
    ul.innerHTML = '';
    var hs = monthHolidayDays(m);
    if (!hs.length) {
      var li0 = document.createElement('li'); li0.className = 'empty';
      li0.textContent = '이 달에는 공휴일이 없습니다.';
      ul.appendChild(li0);
    } else {
      hs.forEach(function (day) {
        var li = document.createElement('li');
        if (day.hol.sub) li.className = 'sub';
        li.textContent = day.m + '월 ' + day.d + '일(' + WD[day.dow] + ') ' + day.hol.name;
        ul.appendChild(li);
      });
    }
  }

  function onDayClick(day) {
    if (day.y !== 2027) return;
    if (!state.picking) {
      state.customTouched = true;
      state.selStart = day.key;
      state.selEnd = day.key;
      state.picking = true;
    } else if (IDX[day.key] >= IDX[state.selStart]) {
      state.customTouched = true;
      state.selEnd = day.key;
      state.picking = false;
    } else {
      state.customTouched = true;
      state.selStart = day.key;
      state.selEnd = day.key;
      state.picking = true;
    }
    elStart.value = state.selStart;
    elEnd.value = state.selEnd;
    renderRange();
    renderCalendar();
  }

  /* 12개월 미니 달력 */
  function renderYearGrid() {
    var box = $('year-grid');
    box.innerHTML = '';
    for (var m = 1; m <= 12; m++) {
      (function (m) {
        var card = document.createElement('div');
        card.className = 'mini';
        var h = document.createElement('h4'); h.textContent = m + '월';
        card.appendChild(h);

        var grid = document.createElement('div');
        grid.className = 'mini-grid';
        var first = IDX[keyOf(2027, m, 1)];
        var firstDow = days[first].dow;
        for (var i = 0; i < firstDow; i++) { var sp = document.createElement('span'); sp.textContent = ''; grid.appendChild(sp); }
        var lastDay = new Date(Date.UTC(2027, m, 0)).getUTCDate();
        for (var d = 1; d <= lastDay; d++) {
          var day = days[IDX[keyOf(2027, m, d)]];
          var s = document.createElement('span');
          s.textContent = String(d);
          if (day.isHoliday) s.className = day.hol.sub ? 's' : 'h';
          else if (day.dow === 0) s.className = 'w sun';
          else if (day.dow === 6) s.className = 'w sat';
          grid.appendChild(s);
        }
        card.appendChild(grid);

        var ul = document.createElement('ul');
        var hs = monthHolidayDays(m);
        if (!hs.length) {
          var li = document.createElement('li'); li.textContent = '공휴일 없음'; ul.appendChild(li);
        } else {
          hs.forEach(function (day) {
            var li = document.createElement('li');
            if (day.hol.sub) li.className = 's';
            li.textContent = day.d + '일 ' + day.hol.name.replace('대체공휴일', '대체');
            ul.appendChild(li);
          });
        }
        card.appendChild(ul);
        box.appendChild(card);
      })(m);
    }
  }

  /* ── 연차 0일 기본 연휴 목록 ──────────────────────────────────────────── */
  function renderBaseList() {
    var runs = baseRuns();
    $('base-count').textContent = runs.length + '번';
    var ul = $('base-list');
    ul.innerHTML = '';
    runs.forEach(function (r) {
      var a = days[r.start], b = days[r.end], len = r.end - r.start + 1;
      var li = document.createElement('li');
      var bd = document.createElement('span'); bd.className = 'bd'; bd.textContent = fmtRangeShort(a, b);
      var bl = document.createElement('span'); bl.className = 'bl'; bl.textContent = len + '일';
      var names = [], seen = {};
      for (var i = r.start; i <= r.end; i++) {
        if (days[i].isHoliday && !seen[days[i].hol.name]) { seen[days[i].hol.name] = 1; names.push(days[i].hol.name); }
      }
      var bn = document.createElement('span'); bn.className = 'bn'; bn.textContent = names.join(' · ');
      li.appendChild(bd); li.appendChild(bl); li.appendChild(bn);
      ul.appendChild(li);
    });
  }

  /* ── 날짜 입력 이벤트 ─────────────────────────────────────────────────── */
  function onDateInput() {
    var sv = elStart.value, ev = elEnd.value;
    if (!IDX.hasOwnProperty(sv) || IDX[sv] > LAST_2027) { sv = state.selStart; elStart.value = sv; }
    if (!IDX.hasOwnProperty(ev) || IDX[ev] > LAST_2027) { ev = state.selEnd; elEnd.value = ev; }
    if (IDX[sv] > IDX[ev]) {
      if (this === elStart) { ev = sv; elEnd.value = ev; }
      else { sv = ev; elStart.value = sv; }
    }
    state.customTouched = true;
    state.selStart = sv; state.selEnd = ev; state.picking = false;
    state.viewMonth = days[IDX[sv]].m;
    renderRange();
    renderCalendar();
    renderMonthChips();
  }
  elStart.addEventListener('change', onDateInput);
  elEnd.addEventListener('change', onDateInput);

  /* ── 연차 6~25일 직접 입력 ───────────────────────────────────────────── */
  var elLeaveN = $('leave-n-input'), elLeaveApply = $('leave-n-apply');
  function applyLeaveInput() {
    var raw = String(elLeaveN.value || '').replace(/[^\d]/g, '');
    var n = parseInt(raw, 10);
    if (!(n >= CUSTOM_MIN && n <= MAX_LEAVE)) {
      toast('연차는 ' + CUSTOM_MIN + '일부터 ' + MAX_LEAVE + '일 사이로 넣어 주시기 바랍니다.');
      return;
    }
    applyLeaveN(n);
    elLeaveN.value = String(state.N);
  }
  if (elLeaveApply) elLeaveApply.addEventListener('click', applyLeaveInput);
  if (elLeaveN) elLeaveN.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') { e.preventDefault(); applyLeaveInput(); }
  });

  /* ── 공유 버튼 ────────────────────────────────────────────────────────── */
  $('btn-img').addEventListener('click', function () {
    var calc = calcRange(state.selStart, state.selEnd);
    if (!calc) { toast('날짜를 먼저 골라 주시기 바랍니다.'); return; }
    var canvas = state.canvas || drawShareCard(calc);
    state.canvas = canvas;
    try {
      canvas.toBlob(function (blob) {
        if (!blob) { toast('이미지를 만들지 못했습니다. 다시 시도하시기 바랍니다.'); return; }
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url; a.download = imageFileName();
        document.body.appendChild(a); a.click();
        setTimeout(function () { URL.revokeObjectURL(url); if (a.parentNode) a.parentNode.removeChild(a); }, 2000);
        toast('결과 이미지 저장을 시작했습니다 🖼️');
      }, 'image/png');
    } catch (e) {
      toast('이미지를 저장하지 못했습니다. 길게 눌러 저장하시기 바랍니다.');
    }
  });

  $('btn-link').addEventListener('click', function () {
    var url = shareUrl();
    copyText(url, function () { toast('링크 복사됨 ✓ 단톡방에 붙여 넣으시기 바랍니다'); });
  });

  $('btn-prev').addEventListener('click', function () {
    state.viewMonth = state.viewMonth === 1 ? 12 : state.viewMonth - 1;
    renderMonthChips(); renderCalendar();
  });
  $('btn-next').addEventListener('click', function () {
    state.viewMonth = state.viewMonth === 12 ? 1 : state.viewMonth + 1;
    renderMonthChips(); renderCalendar();
  });

  /* ── 초기화: 주소에 담긴 값(?s=&e=&n=) 복원 ──────────────────────────── */
  (function init() {
    var qs = new URLSearchParams(location.search);
    var nParam = parseInt(qs.get('n'), 10);
    if (nParam >= MIN_LEAVE && nParam <= MAX_LEAVE) state.N = nParam;

    var sParam = qs.get('s'), eParam = qs.get('e');
    if (sParam && eParam && IDX.hasOwnProperty(sParam) && IDX.hasOwnProperty(eParam) && IDX[sParam] <= LAST_2027 && IDX[eParam] <= LAST_2027) {
      state.selStart = sParam; state.selEnd = eParam; state.customTouched = true;
      if (IDX[state.selStart] > IDX[state.selEnd]) { var t = state.selStart; state.selStart = state.selEnd; state.selEnd = t; }
    } else {
      var lc = longestCourse(state.N);
      if (lc) { state.selStart = days[lc.start].key; state.selEnd = days[lc.end].key; }
      state.customTouched = false;
    }
    elStart.value = state.selStart;
    elEnd.value = state.selEnd;
    state.viewMonth = days[IDX[state.selStart]].m;

    /* 상단 요약 숫자 */
    var holCount = 0, subCount = 0, keys = Object.keys(HOLIDAYS);
    keys.forEach(function (k) { holCount++; if (HOLIDAYS[k].sub) subCount++; });
    $('fact-hol').textContent = String(holCount);
    $('fact-sub').textContent = String(subCount);
    $('fact-runs').textContent = String(baseRuns().length);

    renderLeaveBtns();
    renderLongest();
    renderRank();
    renderMonthChips();
    renderCalendar();
    renderYearGrid();
    renderBaseList();
    renderRange();
  })();
})();
