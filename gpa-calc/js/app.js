/* ==========================================================================
   🎓 학점(4.5/4.3)·목표학점·결석 허용 계산기 — 화면 조작 (번제로)
   - 입력: 과목(학점·등급·전공), 만점(4.5/4.3), F 포함/제외, 목표 학점, 남은 학기·학점,
           출석 기준(1/4·1/3), 주당 수업 횟수·수업 주수·총 수업일수·지각 횟수, 학점 변환
   - 저장: 100% 브라우저 localStorage (서버 전송 없음)
   ========================================================================== */
(function () {
  'use strict';

  var C = window.GpaCalc;
  if (!C) return;

  var STORAGE_KEY = 'bunzero-gpa-calc-v1';
  var EXAMPLE_COURSES = [
    { name: '예시 전공필수', credit: '3', grade: 'A+', major: true },
    { name: '예시 전공선택', credit: '3', grade: 'B+', major: true },
    { name: '예시 교양선택', credit: '3', grade: 'A', major: false }
  ];

  function $(id) { return document.getElementById(id); }
  function $$(sel) { return Array.prototype.slice.call(document.querySelectorAll(sel)); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  var uid = 0;
  function newId() { uid += 1; return 'c' + Date.now().toString(36) + uid; }

  var toastTimer = null;
  function toast(msg) {
    var el = $('toast'); if (!el) return;
    el.textContent = msg;
    el.classList.add('is-show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('is-show'); }, 2200);
  }

  function copyText(text) {
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed'; ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.select();
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      document.body.removeChild(ta);
      toast(ok ? '결과를 복사했습니다!' : '복사가 안 됐습니다. 길게 눌러 복사하시기 바랍니다.');
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { toast('결과를 복사했습니다!'); }, fallback);
    } else fallback();
  }

  function cleanNum(el, allowDot) {
    var v = el.value.replace(/,/g, '.');
    if (allowDot) {
      v = v.replace(/[^\d.]/g, '');
      var i = v.indexOf('.');
      if (i !== -1) v = v.slice(0, i + 1) + v.slice(i + 1).replace(/\./g, '');
    } else {
      v = v.replace(/[^\d]/g, '');
    }
    if (v !== el.value) el.value = v;
    return v;
  }

  function fmtNum(n) {
    var r = C.round(n, 2);
    if (r === null) return '—';
    return String(r);
  }
  function fmtDec(n) {
    var r = C.round(n, 2);
    if (r === null) return '—';
    return (Math.floor(r) === r) ? String(r) : String(r);
  }

  /* ---------------- 기본 상태 ---------------- */
  function exampleCourses() {
    return EXAMPLE_COURSES.map(function (c) {
      return { id: newId(), name: c.name, credit: c.credit, grade: c.grade, major: c.major };
    });
  }

  function defaultState() {
    return {
      scale: '4.5',
      includeF: true,
      courses: exampleCourses(),
      goal: '4.0',
      goalMode: 'semesters',
      remainSemesters: 2,
      creditsPerSem: '15',
      remainCredits: '30',
      absence: { rule: 'quarter', mode: 'weekly', weekly: 3, weeks: 15, total: '45', lates: '0' },
      convert: { gpa: '4.0', from: '4.5', method: 'ratio' },
      tab: 'gpa'
    };
  }

  var state = defaultState();

  function hydrate(raw) {
    var d = defaultState();
    if (!raw || typeof raw !== 'object') return d;
    var st = {};

    st.scale = (raw.scale === '4.3') ? '4.3' : '4.5';
    st.includeF = raw.includeF !== false;

    if (Array.isArray(raw.courses)) {
      st.courses = raw.courses.filter(function (c) { return c && typeof c === 'object'; }).map(function (c) {
        var g = String(c.grade == null ? 'A+' : c.grade).toUpperCase();
        g = C.nearestGrade(st.scale, st.scale, g);
        return {
          id: newId(),
          name: String(c.name == null ? '' : c.name).slice(0, 24),
          credit: String(c.credit == null ? '3' : c.credit).replace(/[^\d.]/g, '').slice(0, 4) || '3',
          grade: g,
          major: !!c.major
        };
      });
    } else st.courses = exampleCourses();

    st.goal = (raw.goal != null) ? String(raw.goal).replace(/[^\d.]/g, '').slice(0, 5) : '4.0';
    if (!st.goal) st.goal = '4.0';
    st.goalMode = (raw.goalMode === 'credits') ? 'credits' : 'semesters';
    var rs = Math.floor(C.num(raw.remainSemesters));
    st.remainSemesters = (rs >= 1 && rs <= 8) ? rs : 2;
    st.creditsPerSem = String(raw.creditsPerSem == null ? '15' : raw.creditsPerSem).replace(/[^\d]/g, '').slice(0, 2) || '15';
    st.remainCredits = String(raw.remainCredits == null ? '30' : raw.remainCredits).replace(/[^\d]/g, '').slice(0, 3) || '30';

    var ab = raw.absence && typeof raw.absence === 'object' ? raw.absence : {};
    var wk = Math.floor(C.num(ab.weekly));
    if (wk < 1 || wk > 3) wk = 3;
    var wks = Math.floor(C.num(ab.weeks));
    if (wks < 1 || wks > 20) wks = 15;
    st.absence = {
      rule: ab.rule === 'third' ? 'third' : 'quarter',
      mode: ab.mode === 'total' ? 'total' : 'weekly',
      weekly: wk,
      weeks: wks,
      total: String(ab.total == null ? String(wk * wks) : ab.total).replace(/[^\d]/g, '').slice(0, 3) || String(wk * wks),
      lates: String(ab.lates == null ? '0' : ab.lates).replace(/[^\d]/g, '').slice(0, 3) || '0'
    };

    var cv = raw.convert && typeof raw.convert === 'object' ? raw.convert : {};
    var method = (cv.method === 'school45' || cv.method === 'school43') ? cv.method : 'ratio';
    var from = cv.from === '4.3' ? '4.3' : '4.5';
    if (method === 'school45' && from !== '4.5') method = 'ratio';
    if (method === 'school43' && from !== '4.3') method = 'ratio';
    st.convert = {
      gpa: String(cv.gpa == null ? '4.0' : cv.gpa).replace(/[^\d.]/g, '').slice(0, 5) || '4.0',
      from: from,
      method: method
    };

    st.tab = (raw.tab === 'absence' || raw.tab === 'convert') ? raw.tab : 'gpa';
    return st;
  }

  function loadState() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultState();
      return hydrate(JSON.parse(raw));
    } catch (e) { return defaultState(); }
  }

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        scale: state.scale, includeF: state.includeF, courses: state.courses,
        goal: state.goal, goalMode: state.goalMode, remainSemesters: state.remainSemesters,
        creditsPerSem: state.creditsPerSem, remainCredits: state.remainCredits,
        absence: state.absence, convert: state.convert, tab: state.tab
      }));
      var d = new Date();
      var el = $('save-state');
      if (el) el.textContent = '💾 자동 저장됨 · ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + ' (이 브라우저에만)';
    } catch (e) { /* 저장소가 막혀 있어도 계산은 계속 */ }
  }

  /* ---------------- 탭 ---------------- */
  function setTab(tab, focus) {
    if (tab !== 'gpa' && tab !== 'absence' && tab !== 'convert') tab = 'gpa';
    state.tab = tab;
    $$('.tab').forEach(function (b) {
      var on = b.getAttribute('data-tab') === tab;
      b.setAttribute('aria-selected', on ? 'true' : 'false');
      b.tabIndex = on ? 0 : -1;
      if (on && focus) b.focus();
    });
    ['gpa', 'absence', 'convert'].forEach(function (t) {
      var p = $('panel-' + t);
      if (p) p.hidden = (t !== tab);
    });
  }

  /* ---------------- 학점: 과목 목록 ---------------- */
  function gradeOptions(scale, selected) {
    var html = C.gradeList(scale).map(function (g) {
      return '<option value="' + g.key + '"' + (g.key === selected ? ' selected' : '') + '>' + g.key + ' (' + g.point.toFixed(1) + ')</option>';
    }).join('');
    html += '<option value="P"' + (selected === 'P' ? ' selected' : '') + '>P/NP (평점 제외)</option>';
    return html;
  }

  function renderCourses() {
    var list = $('course-list');
    list.innerHTML = state.courses.map(function (c) {
      return '<div class="course-row" data-id="' + esc(c.id) + '">' +
        '<div class="cf cf-name"><label class="cf-l">과목명</label><input type="text" class="c-name" maxlength="24" placeholder="과목명 (선택)" aria-label="과목명" autocomplete="off" value="' + esc(c.name) + '"></div>' +
        '<div class="cf cf-credit"><label class="cf-l">학점</label><input type="text" class="c-credit" inputmode="decimal" maxlength="4" aria-label="과목 학점" autocomplete="off" value="' + esc(c.credit) + '"></div>' +
        '<div class="cf cf-grade"><label class="cf-l">등급</label><select class="c-grade" aria-label="과목 등급">' + gradeOptions(state.scale, c.grade) + '</select></div>' +
        '<label class="c-major"><input type="checkbox" class="c-major-cb"' + (c.major ? ' checked' : '') + '><span>전공</span></label>' +
        '<button type="button" class="c-del" aria-label="과목 삭제" title="삭제">✕</button>' +
        '</div>';
    }).join('');
    $('course-empty').hidden = state.courses.length > 0;
    var head = document.querySelector('.course-head');
    if (head) head.style.display = state.courses.length ? '' : 'none';
  }

  function findCourse(id) {
    for (var i = 0; i < state.courses.length; i++) if (state.courses[i].id === id) return state.courses[i];
    return null;
  }

  function syncSegs() {
    $$('.scale-btn').forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-scale') === state.scale ? 'true' : 'false'); });
    $$('.f-btn').forEach(function (b) { b.setAttribute('aria-pressed', (b.getAttribute('data-fincl') === '1') === !!state.includeF ? 'true' : 'false'); });
    $$('.goalmode-btn').forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-goalmode') === state.goalMode ? 'true' : 'false'); });
    $$('.rule-btn').forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-rule') === state.absence.rule ? 'true' : 'false'); });
    $$('.amode-btn').forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-amode') === state.absence.mode ? 'true' : 'false'); });
    $$('.wk-btn').forEach(function (b) { b.setAttribute('aria-pressed', Number(b.getAttribute('data-weekly')) === Number(state.absence.weekly) ? 'true' : 'false'); });
    $$('.from-btn').forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-from') === state.convert.from ? 'true' : 'false'); });
    $$('.method-btn').forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-method') === state.convert.method ? 'true' : 'false'); });
    $$('.goal-chip').forEach(function (b) { b.setAttribute('aria-pressed', Math.abs(C.num(state.goal) - C.num(b.getAttribute('data-goal'))) < 1e-9 ? 'true' : 'false'); });
    $$('.cpp-chip').forEach(function (b) { b.setAttribute('aria-pressed', C.num(state.creditsPerSem) === C.num(b.getAttribute('data-cpp')) ? 'true' : 'false'); });
    $$('.total-chip').forEach(function (b) { b.setAttribute('aria-pressed', C.num(state.absence.total) === C.num(b.getAttribute('data-total')) ? 'true' : 'false'); });
  }

  function renderGoalChips() {
    var vals = state.scale === '4.5' ? [3.5, 3.75, 4.0, 4.25, 4.3, 4.5] : [3.0, 3.3, 3.5, 3.7, 4.0, 4.3];
    $('goal-chips').innerHTML = vals.map(function (v) {
      return '<button type="button" class="chip goal-chip" data-goal="' + v + '" aria-pressed="false">' + v.toFixed(2) + '</button>';
    }).join('');
  }

  function renderAbsenceStatic() {
    var ab = state.absence;
    $('weeks-val').textContent = String(ab.weeks);
    $('weeks-minus').disabled = ab.weeks <= 1;
    $('weeks-plus').disabled = ab.weeks >= 20;
    $('sem-val').textContent = String(state.remainSemesters);
    $('sem-minus').disabled = state.remainSemesters <= 1;
    $('sem-plus').disabled = state.remainSemesters >= 8;
  }

  /* ---------------- 학점 결과 ---------------- */
  function updateGpa() {
    var r = C.computeGpa(state.courses, state.scale, state.includeF);
    $('gpa-scale-label').textContent = state.scale + ' 만점 기준';
    $('gpa-f-label').textContent = state.includeF ? 'F 포함' : 'F 제외';
    $('gpa-max').textContent = '/ ' + state.scale;

    if (r.gpa === null) {
      $('gpa-big').innerHTML = '—<small id="gpa-max">/ ' + state.scale + '</small>';
      $('gpa-oneline').textContent = '과목을 추가하고 학점·등급을 넣으면 바로 계산됩니다.';
      $('gpa-detail').textContent = '평점에 반영된 과목이 아직 없습니다.';
    } else {
      $('gpa-big').innerHTML = C.fmt(r.gpa, 2) + '<small id="gpa-max">/ ' + state.scale + '</small>';
      $('gpa-oneline').textContent = '총 ' + fmtNum(r.credits) + '학점 · 100점 환산 ' + C.fmt(r.percent, 1) + '점';
      $('gpa-detail').innerHTML = '평점 합계 <b>' + C.fmt(r.gpSum, 2) + '</b> ÷ 평점 반영 학점 <b>' + fmtNum(r.credits) + '</b> = <b>' + C.fmt(r.gpa, 2) + '</b>';
    }
    $('tile-earned').textContent = fmtNum(r.earnedCredits) + '학점';
    if (r.majorGpa === null) $('tile-major').innerHTML = '—<small> / 0학점</small>';
    else $('tile-major').innerHTML = C.fmt(r.majorGpa, 2) + '<small> / ' + fmtNum(r.majorCredits) + '학점</small>';
    $('tile-percent').textContent = r.percent === null ? '—' : C.fmt(r.percent, 1) + '점';

    var fw = $('f-warn');
    if (r.fCredits > 0) {
      fw.hidden = false;
      fw.className = 'warn-box';
      if (state.includeF) {
        fw.innerHTML = 'F <b>' + fmtNum(r.fCredits) + '학점</b>이 0점으로 평점에 포함됐습니다. F가 없을 때와 비교하려면 <b>F 제외</b>를 눌러 보시기 바랍니다.';
      } else {
        fw.innerHTML = 'F <b>' + fmtNum(r.fCredits) + '학점</b>을 평점 계산에서 뺐습니다(제외). 이때 F 학점은 이수학점에도 들어가지 않습니다.';
      }
    } else {
      fw.hidden = true;
    }
    return r;
  }

  /* ---------------- 목표 학점 ---------------- */
  function remainCredits() {
    if (state.goalMode === 'credits') return Math.floor(C.num(state.remainCredits));
    return Math.max(1, Math.floor(C.num(state.remainSemesters))) * Math.max(1, Math.floor(C.num(state.creditsPerSem)));
  }

  function updateGoal(cur) {
    var max = C.SCALES[state.scale].max;
    $('goal-max-label').textContent = state.scale;
    $('goal-max-label2').textContent = state.scale;
    $('goal-max').textContent = '/ ' + state.scale;
    $('goal-sem-wrap').hidden = state.goalMode !== 'semesters';
    $('goal-cred-wrap').hidden = state.goalMode !== 'credits';

    var sem = state.remainSemesters;
    var cpp = C.num(state.creditsPerSem);
    var rem = remainCredits();
    $('goal-remain-note').textContent = '남은 학점 = ' + sem + '학기 × ' + fmtNum(cpp) + '학점 = ' + rem + '학점';
    $('goal-tile-cur').textContent = cur.gpa === null ? '과목 없음' : C.fmt(cur.gpa, 2) + ' · ' + fmtNum(cur.credits) + '학점';
    $('goal-tile-total').textContent = fmtNum(cur.credits + Math.max(rem, 0)) + '학점';

    var box = $('goal-result');
    var warn = $('goal-warn');
    box.classList.remove('is-impossible', 'is-done');
    warn.hidden = true;
    warn.className = 'warn-box';

    var t = C.num(state.goal);
    if (!(t > 0) || t > max + 1e-9) {
      box.classList.add('is-impossible');
      $('goal-status-label').textContent = '목표 확인 필요';
      $('goal-big').innerHTML = '—<small id="goal-max">/ ' + state.scale + '</small>';
      $('goal-oneline').textContent = '목표 학점은 0보다 크고 ' + state.scale + ' 이하로 넣어 주시기 바랍니다.';
      $('goal-detail').textContent = '예: ' + (state.scale === '4.5' ? '4.0' : '3.8');
      $('goal-tile-pct').textContent = '—';
      warn.hidden = false;
      warn.classList.add('bad');
      warn.innerHTML = '목표 학점은 <b>0 초과 ~ ' + state.scale + ' 이하</b>로 넣어 주시기 바랍니다.';
      return;
    }

    if (!(rem > 0)) {
      $('goal-status-label').textContent = '목표 ' + C.fmt(t, 2);
      $('goal-big').innerHTML = '—<small id="goal-max">/ ' + state.scale + '</small>';
      $('goal-oneline').textContent = '남은 학점을 1학점 이상 입력하시기 바랍니다.';
      $('goal-detail').textContent = '남은 학점이 0이면 필요한 평균을 계산할 수 없습니다.';
      $('goal-tile-pct').textContent = '—';
      warn.hidden = false;
      warn.classList.add('bad');
      warn.innerHTML = '남은 학점(또는 남은 학기 × 학기당 학점)을 <b>1 이상</b>으로 넣어 주시기 바랍니다.';
      return;
    }

    var need = C.goalNeed(cur, t, rem, state.scale);
    if (!need.ok) return;

    $('goal-tile-total').textContent = fmtNum(need.totalCredits) + '학점';
    $('goal-tile-pct').textContent = C.fmt(need.requiredPercent, 1) + '점';

    if (need.impossible) {
      box.classList.add('is-impossible');
      $('goal-status-label').textContent = '목표 ' + C.fmt(t, 2) + ' · 달성 불가';
      $('goal-big').innerHTML = C.fmt(need.required, 2) + '<small id="goal-max">/ ' + state.scale + '</small>';
      $('goal-oneline').textContent = '남은 학점을 모두 만점 받아도 목표 ' + C.fmt(t, 2) + '에 못 미칩니다';
      $('goal-detail').textContent = '(목표 ' + C.fmt(t, 2) + ' × ' + fmtNum(need.totalCredits) + '학점 − 현재 ' + C.fmt(need.currentGpSum, 2) + ') ÷ 남은 ' + fmtNum(rem) + '학점 = ' + C.fmt(need.required, 2) + ' (만점 ' + state.scale + ' 초과)';
      var maxFinal = need.totalCredits > 0 ? (need.currentGpSum + max * rem) / need.totalCredits : max;
      warn.hidden = false;
      warn.classList.add('bad');
      warn.innerHTML = '남은 ' + fmtNum(rem) + '학점을 모두 <b>만점(' + state.scale + ')</b>으로 받아도 최종 평점은 최대 <b>' + C.fmt(maxFinal, 2) + '</b>입니다. 목표를 낮추거나 남은 학점을 늘려 보시기 바랍니다.';
    } else if (need.already) {
      box.classList.add('is-done');
      $('goal-status-label').textContent = '목표 ' + C.fmt(t, 2) + ' · 이미 달성';
      $('goal-big').innerHTML = '0.00<small id="goal-max">/ ' + state.scale + '</small>';
      $('goal-oneline').textContent = '이미 목표 ' + C.fmt(t, 2) + ' 이상입니다! 남은 학기에 F만 안 받으면 유지됩니다.';
      $('goal-detail').textContent = '현재 ' + C.fmt(need.currentGpa, 2) + ' · ' + fmtNum(need.currentCredits) + '학점 → 남은 ' + fmtNum(rem) + '학점에서 0점만 받지 않으면 목표 유지';
      warn.hidden = false;
      warn.classList.add('ok');
      warn.innerHTML = '현재 평점 <b>' + C.fmt(need.currentGpa, 2) + '</b>이 목표보다 높습니다. 남은 학기에 <b>F(0점)</b>만 받지 않으면 목표를 지킬 수 있습니다.';
    } else {
      $('goal-status-label').textContent = '목표 ' + C.fmt(t, 2) + ' · 가능합니다';
      $('goal-big').innerHTML = C.fmt(need.required, 2) + '<small id="goal-max">/ ' + state.scale + '</small>';
      $('goal-oneline').textContent = '남은 ' + fmtNum(rem) + '학점에서 매 학기 평균 ' + C.fmt(need.required, 2) + '/' + state.scale + ' 필요';
      $('goal-detail').textContent = '(목표 ' + C.fmt(t, 2) + ' × ' + fmtNum(need.totalCredits) + '학점 − 현재 ' + C.fmt(need.currentGpSum, 2) + ') ÷ 남은 ' + fmtNum(rem) + '학점 = ' + C.fmt(need.required, 2);
      warn.hidden = false;
      if (need.deltaVsCurrent !== null && need.deltaVsCurrent > 0.005) {
        warn.innerHTML = '지금 평점(' + C.fmt(need.currentGpa, 2) + ')보다 <b>' + C.fmt(need.deltaVsCurrent, 2) + '점 높습니다</b>. 남은 학기에 평균 <b>' + C.fmt(need.required, 2) + '</b> 이상을 받아야 합니다.';
      } else if (need.deltaVsCurrent !== null) {
        warn.classList.add('ok');
        warn.innerHTML = '지금 평점(' + C.fmt(need.currentGpa, 2) + ')보다 낮거나 같습니다. 꾸준히만 하면 목표 <b>' + C.fmt(t, 2) + '</b>을 지킬 수 있습니다.';
      } else {
        warn.innerHTML = '아직 과목이 없습니다. 위에서 과목을 넣으면 지금 평점 기준으로 다시 계산됩니다.';
      }
    }
  }

  /* ---------------- 결석 허용 ---------------- */
  function absTotal() {
    var ab = state.absence;
    if (ab.mode === 'weekly') return Math.max(1, Math.floor(C.num(ab.weekly))) * Math.max(1, Math.floor(C.num(ab.weeks)));
    return Math.floor(C.num(ab.total));
  }

  function updateAbsence() {
    var ab = state.absence;
    var total = absTotal();
    var r = C.absenceCalc({ total: total, rule: ab.rule, lates: ab.lates });
    var weekly = Math.max(1, Math.floor(C.num(ab.weekly)));
    var weeks = Math.max(1, Math.floor(C.num(ab.weeks)));

    $('weeks-val').textContent = String(weeks);
    $('weeks-minus').disabled = weeks <= 1;
    $('weeks-plus').disabled = weeks >= 20;
    $('abs-weekly-wrap').hidden = ab.mode !== 'weekly';
    $('abs-total-wrap').hidden = ab.mode !== 'total';
    if (ab.mode === 'weekly') $('total-preview').textContent = total + '일';

    var ruleLabel = ab.rule === 'quarter' ? '총 수업의 1/4 초과 시 F' : '총 수업의 1/3 초과 시 F';
    $('abs-rule-label').textContent = ruleLabel;
    $('abs-total-label').textContent = ab.mode === 'weekly'
      ? '총 ' + total + '일 · 주 ' + weekly + '회 × ' + weeks + '주'
      : '총 ' + total + '일 · 직접 입력';

    var warn = $('abs-warn');
    warn.hidden = true;
    warn.className = 'warn-box';

    if (total <= 0) {
      $('abs-big').innerHTML = '—<small>번</small>';
      $('abs-oneline').textContent = '총 수업일수를 1일 이상 넣어 주시기 바랍니다.';
      $('abs-detail').textContent = '총 수업일수가 0이면 결석 허용 횟수를 계산할 수 없습니다.';
      $('abs-tile-fat').textContent = '—';
      $('abs-tile-late').textContent = '—';
      $('abs-tile-remain').textContent = '—';
      $('lates-note').textContent = '총 수업일수를 먼저 넣어 주시기 바랍니다.';
      warn.hidden = false;
      warn.classList.add('bad');
      warn.innerHTML = '총 수업일수를 <b>1일 이상</b>으로 넣어 주시기 바랍니다.';
      return;
    }

    $('abs-big').innerHTML = r.allowed + '번<small>까지 OK</small>';
    $('abs-oneline').textContent = '최대 ' + r.allowed + '번까지 빠져도 F를 안 받습니다 · ' + r.fAt + '번째 결석부터 F';
    var frac = ab.rule === 'quarter' ? '1/4' : '1/3';
    $('abs-detail').textContent = '총 ' + total + '일의 ' + frac + ' = ' + fmtDec(r.threshold) + '일 → ' + fmtDec(r.threshold) + '일 초과(' + r.fAt + '일째) 결석 시 F';
    $('abs-tile-fat').textContent = r.fAt + '번째';
    $('abs-tile-late').textContent = r.lateAsAbsence + '회 환산';
    $('abs-tile-remain').textContent = r.isFail ? '초과' : (r.remaining + '번');

    var note = '지각 ' + r.lates + '회 → 결석 ' + r.lateAsAbsence + '회 환산';
    if (r.lateLeftover > 0) note += ' (지각 ' + r.lateLeftover + '회는 다음 결석 1회에 합산)';
    note += r.isFail ? ' · 이미 허용(' + r.allowed + '번) 초과!' : ' · 남은 허용 결석 ' + r.remaining + '번';
    $('lates-note').textContent = note;

    if (r.isFail) {
      warn.hidden = false;
      warn.classList.add('bad');
      warn.innerHTML = '지각 ' + r.lates + '회가 결석 <b>' + r.lateAsAbsence + '회</b>로 환산돼 허용 결석(' + r.allowed + '번)을 넘었습니다. <b>이미 F 기준</b>입니다!';
    } else if (r.remaining === 0) {
      warn.hidden = false;
      warn.innerHTML = '지각 환산 결석이 허용 결석 <b>' + r.allowed + '번</b>에 딱 맞았습니다. 이제 <b>결석 1번(또는 지각 1회 추가로 결석 1회 환산)만 더 하면 F</b>입니다.';
    }
  }

  /* ---------------- 학점 변환표 ---------------- */
  function updateConvert() {
    var cv = state.convert;
    var from = cv.from;
    var method = cv.method;
    var max = C.SCALES[from].max;
    var raw = C.num(cv.gpa);
    var over = raw > max + 1e-9;
    var val = Math.min(Math.max(raw, 0), max);

    // 100점 환산 (선택 방식)
    var pct = C.percentBy(val, from, method);
    if (pct === null) { method = cv.method = 'ratio'; pct = C.percentBy(val, from, method); }
    var labelMap = {
      ratio: '100점 환산 (비례식)',
      school45: '100점 환산 (4.5 학교식 ×10+55)',
      school43: '100점 환산 (4.3 학교식 ×10+57)'
    };
    $('conv-label-100').textContent = labelMap[method];
    $('conv-100').innerHTML = C.fmt(pct, 1) + '<small>점</small>';

    var v45 = from === '4.5' ? val : C.convertScale(val, from, '4.5');
    var v43 = from === '4.3' ? val : C.convertScale(val, from, '4.3');
    $('conv-45').textContent = C.fmt(v45, 2);
    $('conv-43').textContent = C.fmt(v43, 2);

    var note;
    if (method === 'ratio') {
      note = '비례식: ' + C.fmt(val, 2) + ' ÷ ' + max + ' × 100 = ' + C.fmt(pct, 1) + '점 · 만점끼리는 비례 환산(' + C.fmt(val, 2) + ' ÷ ' + max + ' × ' + (from === '4.5' ? '4.3' : '4.5') + ' = ' + C.fmt(from === '4.5' ? v43 : v45, 2) + ')입니다.';
    } else if (method === 'school45') {
      note = '4.5 만점 학교식: ' + C.fmt(val, 2) + ' × 10 + 55 = ' + C.fmt(pct, 1) + '점 (인하대·세종대 등 안내 방식)';
    } else {
      note = '4.3 만점 학교식: ' + C.fmt(val, 2) + ' × 10 + 57 = ' + C.fmt(pct, 1) + '점 (KAIST 등 안내 방식)';
    }
    $('conv-note').textContent = note;

    var warn = $('conv-warn');
    if (over) {
      warn.hidden = false;
      warn.innerHTML = '학점은 <b>0 ~ ' + max + '</b> 사이로 넣어 주시기 바랍니다. ' + max + '을 넘는 값은 ' + max + '으로 계산했습니다.';
    } else {
      warn.hidden = true;
    }
    syncSegs();
  }

  /* ---------------- 전체 갱신 ---------------- */
  function updateAll() {
    var cur = updateGpa();
    updateGoal(cur);
    updateAbsence();
    updateConvert();
    syncSegs();
  }

  function renderTables() {
    $('quick-table-body').innerHTML = C.quickTable().map(function (r) {
      return '<tr><th scope="row">' + r.v45.toFixed(2) + '</th><td>' + r.v43.toFixed(2) + '</td><td class="hl">' + r.p100.toFixed(1) + '점</td></tr>';
    }).join('');
    $('grade-table-body').innerHTML = C.gradeTable().map(function (g) {
      return '<tr><th scope="row">' + g.key + '</th><td>' + (g.p45 === null ? '—' : g.p45.toFixed(1)) + '</td><td>' + (g.p43 === null ? '—' : g.p43.toFixed(1)) + '</td></tr>';
    }).join('');
  }

  /* ---------------- 이벤트 연결 ---------------- */
  function bindTabs() {
    $$('.tab').forEach(function (b) {
      b.addEventListener('click', function () { setTab(b.getAttribute('data-tab')); save(); });
      b.addEventListener('keydown', function (e) {
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
        e.preventDefault();
        var tabs = $$('.tab');
        var idx = tabs.indexOf(b);
        var next = tabs[(idx + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
        setTab(next.getAttribute('data-tab'), true);
        save();
      });
    });
  }

  function bindGpa() {
    $$('.scale-btn').forEach(function (b) {
      b.addEventListener('click', function () {
        var scale = b.getAttribute('data-scale');
        if (scale === state.scale) return;
        var changed = 0;
        state.courses.forEach(function (c) {
          var ng = C.nearestGrade(scale, state.scale, c.grade);
          if (ng !== c.grade) { c.grade = ng; changed += 1; }
        });
        state.scale = scale;
        renderCourses();
        renderGoalChips();
        updateAll();
        save();
        if (changed > 0) toast('새 만점에 없는 등급은 가까운 등급으로 바꿨습니다.');
      });
    });

    $$('.f-btn').forEach(function (b) {
      b.addEventListener('click', function () {
        state.includeF = b.getAttribute('data-fincl') === '1';
        syncSegs(); updateAll(); save();
      });
    });

    $('add-course').addEventListener('click', function () {
      state.courses.push({ id: newId(), name: '', credit: '3', grade: state.scale === '4.3' ? 'A' : 'A+', major: false });
      renderCourses(); updateAll(); save();
      var rows = $$('#course-list .course-row');
      var last = rows[rows.length - 1];
      if (last) { var inp = last.querySelector('.c-name'); if (inp) inp.focus(); }
      toast('과목을 추가했습니다. 학점·등급을 골라 주시기 바랍니다.');
    });

    $('fill-example').addEventListener('click', function () {
      state.courses = exampleCourses();
      renderCourses(); renderGoalChips(); updateAll(); save();
      toast('예시 3과목을 채웠습니다.');
    });

    $('course-list').addEventListener('input', function (e) {
      var t = e.target;
      var row = t.closest ? t.closest('.course-row') : null;
      if (!row) return;
      var c = findCourse(row.getAttribute('data-id'));
      if (!c) return;
      if (t.classList.contains('c-name')) {
        c.name = t.value.slice(0, 24);
      } else if (t.classList.contains('c-credit')) {
        c.credit = cleanNum(t, true).slice(0, 4);
        updateAll(); save();
      }
    });

    $('course-list').addEventListener('change', function (e) {
      var t = e.target;
      var row = t.closest ? t.closest('.course-row') : null;
      if (!row) return;
      var c = findCourse(row.getAttribute('data-id'));
      if (!c) return;
      if (t.classList.contains('c-grade')) {
        c.grade = t.value;
        updateAll(); save();
      } else if (t.classList.contains('c-major-cb')) {
        c.major = t.checked;
        updateAll(); save();
      }
    });

    $('course-list').addEventListener('click', function (e) {
      var btn = e.target.closest ? e.target.closest('.c-del') : null;
      if (!btn) return;
      var row = btn.closest('.course-row');
      var id = row && row.getAttribute('data-id');
      state.courses = state.courses.filter(function (c) { return c.id !== id; });
      renderCourses(); updateAll(); save();
      toast('과목을 삭제했습니다.');
    });

    $('copy-result').addEventListener('click', function () {
      var r = C.computeGpa(state.courses, state.scale, state.includeF);
      var lines = [];
      lines.push('🎓 내 학점 (' + state.scale + ' 만점 · ' + (state.includeF ? 'F 포함' : 'F 제외') + ')');
      if (r.gpa === null) {
        lines.push('• 아직 입력한 과목이 없습니다.');
      } else {
        lines.push('• 평점: ' + C.fmt(r.gpa, 2) + ' / ' + state.scale + ' (100점 환산 ' + C.fmt(r.percent, 1) + '점)');
        lines.push('• 이수학점: ' + fmtNum(r.earnedCredits) + '학점');
        lines.push('• 전공 평점: ' + (r.majorGpa === null ? '—' : C.fmt(r.majorGpa, 2) + ' / ' + state.scale + ' (' + fmtNum(r.majorCredits) + '학점)'));
      }
      var rem = remainCredits();
      var need = C.goalNeed(r, C.num(state.goal), rem, state.scale);
      if (need.ok) {
        if (need.impossible) lines.push('• 목표 ' + C.fmt(need.target, 2) + ': 달성 불가 (필요 평균 ' + C.fmt(need.required, 2) + ')');
        else if (need.already) lines.push('• 목표 ' + C.fmt(need.target, 2) + ': 이미 달성');
        else lines.push('• 목표 ' + C.fmt(need.target, 2) + ' → 남은 ' + fmtNum(rem) + '학점에서 평균 ' + C.fmt(need.required, 2) + ' 필요');
      }
      var ab = state.absence;
      var ar = C.absenceCalc({ total: absTotal(), rule: ab.rule, lates: ab.lates });
      if (ar.total > 0) lines.push('• 결석 허용(' + (ab.rule === 'quarter' ? '1/4' : '1/3') + ' 초과 F, 총 ' + ar.total + '일): 최대 ' + ar.allowed + '번 · ' + ar.fAt + '번째부터 F');
      lines.push('계산기: https://kme17951-art.github.io/gpa-calc/');
      copyText(lines.join('\n'));
    });

    $('reset-all').addEventListener('click', function () {
      var ok = true;
      try { ok = window.confirm('입력한 과목·목표 학점·결석 설정을 모두 지우고 예시 상태로 되돌리겠습니까?'); } catch (e) { ok = true; }
      if (!ok) return;
      state = defaultState();
      hydrateDom();
      renderCourses(); renderGoalChips(); renderAbsenceStatic();
      setTab(state.tab);
      updateAll(); save();
      toast('처음 상태로 초기화했습니다.');
    });
  }

  function bindGoal() {
    $('goal-input').addEventListener('input', function () {
      state.goal = cleanNum($('goal-input'), true).slice(0, 5);
      updateAll(); save();
    });

    $('goal-chips').addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('.goal-chip') : null;
      if (!b) return;
      state.goal = C.fmt(C.num(b.getAttribute('data-goal')), 2);
      $('goal-input').value = state.goal;
      updateAll(); save();
    });

    $$('.goalmode-btn').forEach(function (b) {
      b.addEventListener('click', function () {
        var mode = b.getAttribute('data-goalmode');
        if (mode === state.goalMode) return;
        if (mode === 'credits') {
          state.remainCredits = String(remainCredits());
          $('rem-cred-input').value = state.remainCredits;
        } else {
          var rc = Math.floor(C.num(state.remainCredits));
          var cpp = Math.max(1, Math.floor(C.num(state.creditsPerSem)));
          state.remainSemesters = Math.min(8, Math.max(1, Math.round(rc / cpp) || 1));
        }
        state.goalMode = mode;
        renderAbsenceStatic();
        updateAll(); save();
      });
    });

    $('sem-minus').addEventListener('click', function () {
      state.remainSemesters = Math.max(1, state.remainSemesters - 1);
      renderAbsenceStatic(); updateAll(); save();
    });
    $('sem-plus').addEventListener('click', function () {
      state.remainSemesters = Math.min(8, state.remainSemesters + 1);
      renderAbsenceStatic(); updateAll(); save();
    });

    $('cpp-input').addEventListener('input', function () {
      state.creditsPerSem = cleanNum($('cpp-input'), false).slice(0, 2);
      updateAll(); save();
    });
    $('cpp-input').addEventListener('blur', function () {
      var v = Math.floor(C.num(state.creditsPerSem));
      if (v < 1) v = 1;
      if (v > 30) v = 30;
      state.creditsPerSem = String(v);
      $('cpp-input').value = state.creditsPerSem;
      updateAll(); save();
    });
    $$('.cpp-chip').forEach(function (b) {
      b.addEventListener('click', function () {
        state.creditsPerSem = b.getAttribute('data-cpp');
        $('cpp-input').value = state.creditsPerSem;
        updateAll(); save();
      });
    });

    $('rem-cred-input').addEventListener('input', function () {
      state.remainCredits = cleanNum($('rem-cred-input'), false).slice(0, 3);
      updateAll(); save();
    });
  }

  function bindAbsence() {
    $$('.rule-btn').forEach(function (b) {
      b.addEventListener('click', function () {
        state.absence.rule = b.getAttribute('data-rule');
        updateAll(); save();
      });
    });
    $$('.amode-btn').forEach(function (b) {
      b.addEventListener('click', function () {
        var mode = b.getAttribute('data-amode');
        if (mode === state.absence.mode) return;
        if (mode === 'total') {
          state.absence.total = String(absTotal());
          $('total-input').value = state.absence.total;
        }
        state.absence.mode = mode;
        updateAll(); save();
      });
    });
    $$('.wk-btn').forEach(function (b) {
      b.addEventListener('click', function () {
        state.absence.weekly = Math.floor(C.num(b.getAttribute('data-weekly')));
        if (state.absence.mode !== 'weekly') {
          state.absence.total = String(absTotal());
          $('total-input').value = state.absence.total;
        }
        updateAll(); save();
      });
    });
    $('weeks-minus').addEventListener('click', function () {
      state.absence.weeks = Math.max(1, state.absence.weeks - 1);
      renderAbsenceStatic(); updateAll(); save();
    });
    $('weeks-plus').addEventListener('click', function () {
      state.absence.weeks = Math.min(20, state.absence.weeks + 1);
      renderAbsenceStatic(); updateAll(); save();
    });
    $('total-input').addEventListener('input', function () {
      state.absence.total = cleanNum($('total-input'), false).slice(0, 3);
      updateAll(); save();
    });
    $$('.total-chip').forEach(function (b) {
      b.addEventListener('click', function () {
        state.absence.total = b.getAttribute('data-total');
        $('total-input').value = state.absence.total;
        updateAll(); save();
      });
    });
    $('lates-input').addEventListener('input', function () {
      state.absence.lates = cleanNum($('lates-input'), false).slice(0, 3);
      updateAll(); save();
    });
  }

  function bindConvert() {
    $('conv-gpa').addEventListener('input', function () {
      state.convert.gpa = cleanNum($('conv-gpa'), true).slice(0, 5);
      updateConvert(); save();
    });
    $$('.from-btn').forEach(function (b) {
      b.addEventListener('click', function () {
        state.convert.from = b.getAttribute('data-from');
        var m = state.convert.method;
        if (m === 'school45' && state.convert.from !== '4.5') state.convert.method = 'ratio';
        if (m === 'school43' && state.convert.from !== '4.3') state.convert.method = 'ratio';
        updateConvert(); save();
      });
    });
    $$('.method-btn').forEach(function (b) {
      b.addEventListener('click', function () {
        var m = b.getAttribute('data-method');
        state.convert.method = m;
        if (m === 'school45' && state.convert.from !== '4.5') state.convert.from = '4.5';
        if (m === 'school43' && state.convert.from !== '4.3') state.convert.from = '4.3';
        updateConvert(); save();
      });
    });
  }

  /* 저장된 상태를 입력칸에 반영 */
  function hydrateDom() {
    $('goal-input').value = state.goal;
    $('sem-val').textContent = String(state.remainSemesters);
    $('cpp-input').value = state.creditsPerSem;
    $('rem-cred-input').value = state.remainCredits;
    $('total-input').value = state.absence.total;
    $('lates-input').value = state.absence.lates;
    $('conv-gpa').value = state.convert.gpa;
  }

  function init() {
    state = loadState();

    // 해시(#absence, #convert)로 바로 열기 (없으면 저장된 탭)
    var h = (location.hash || '').replace('#', '');
    var initialTab = (h === 'gpa' || h === 'absence' || h === 'convert') ? h : state.tab;

    hydrateDom();
    renderTables();
    renderGoalChips();
    renderCourses();
    renderAbsenceStatic();
    bindTabs(); bindGpa(); bindGoal(); bindAbsence(); bindConvert();

    setTab(initialTab);
    updateAll();
    $('save-state').textContent = '💾 입력 내용은 이 브라우저에 자동 저장됩니다.';
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
