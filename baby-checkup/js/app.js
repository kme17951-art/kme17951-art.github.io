/* ==========================================================================
   🍼 아기 예방접종·영유아 건강검진 일정 계산기 — 화면 조작 (번제로)
   - 입력: 생년월일 · 일본뇌염 백신 종류 · 로타바이러스 백신 종류 · 완료 체크
   - 출력: 다음 접종/검진 D-day · 접종 일정(지남/지금/예정) · 검진 8회 · 구강검진 4회 · .ics
   ========================================================================== */
(function () {
  'use strict';

  var C = window.BabyCheckup;
  if (!C) return;

  var STORE_KEY = 'bunzero.babycheckup.v1';

  function $(id) { return document.getElementById(id); }
  function $$(sel) { return Array.prototype.slice.call(document.querySelectorAll(sel)); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  var toastTimer = null;
  function toast(msg) {
    var el = $('toast'); if (!el) return;
    el.textContent = msg;
    el.classList.add('is-show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('is-show'); }, 2400);
  }

  /* ---------------- 저장 ---------------- */
  var state = {
    birthISO: '',
    je: 'ijev',
    rv: 'rv5',
    done: {}
  };

  function load() {
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (!raw) return;
      var o = JSON.parse(raw);
      if (o && typeof o === 'object') {
        if (C.fromISO(o.birthISO)) state.birthISO = o.birthISO;
        if (o.je === 'ljev' || o.je === 'ijev') state.je = o.je;
        if (o.rv === 'rv1' || o.rv === 'rv5') state.rv = o.rv;
        if (o.done && typeof o.done === 'object') {
          Object.keys(o.done).forEach(function (k) { if (o.done[k]) state.done[k] = true; });
        }
      }
    } catch (e) {}
  }
  function save() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify({
        birthISO: state.birthISO, je: state.je, rv: state.rv, done: state.done
      }));
    } catch (e) {}
  }

  /* ---------------- 배지 · 라벨 ---------------- */
  function statusBadge(it) {
    if (it.done) return '<span class="badge b-done">완료</span>';
    if (it.annual) return '<span class="badge b-annual">매년</span>';
    if (it.status === 'now') {
      return '<span class="badge b-now">지금<em>' + (it.dday === 0 ? '오늘 마감' : 'D-' + it.dday) + '</em></span>';
    }
    if (it.status === 'future') {
      return '<span class="badge b-future">예정<em>D-' + it.dday + '</em></span>';
    }
    var pastTxt = it.dday > 99 ? '' : (it.dday === 0 ? '오늘 마감' : 'D+' + it.dday);
    return '<span class="badge b-past">지남' + (pastTxt ? '<em>' + pastTxt + '</em>' : '') + '</span>';
  }

  function kindIcon(kind) {
    return kind === 'vac' ? '💉' : (kind === 'chk' ? '🏥' : '🦷');
  }
  function kindName(kind) {
    return kind === 'vac' ? '예방접종' : (kind === 'chk' ? '건강검진' : '구강검진');
  }
  function itemTitle(it) {
    if (it.kind === 'vac') return it.name + (it.dose ? ' ' + it.dose : '');
    return it.no + '차 ' + kindName(it.kind);
  }
  function periodText(it) {
    if (it.annual) return C.fmtDateW(it.start) + '부터 매년 (9~4월)';
    if (it.startISO === it.endISO) return C.fmtDateW(it.start);
    return C.fmtDateW(it.start) + ' ~ ' + C.fmtDateW(it.end);
  }

  /* ---------------- 요약 ---------------- */
  function renderSummary(p) {
    var age = C.ageLabel(p.birth, p.today);
    $('sum-empty').hidden = true;
    $('sum-body').hidden = false;

    $('sum-age').textContent = age.main;
    $('sum-days').textContent = age.sub;

    var next = p.next;
    if (next) {
      var startsToday = next.isNow && C.diffDays(p.today, next.start) === 0;
      if (startsToday) {
        $('sum-dday-num').textContent = '오늘';
        $('sum-dday-unit').textContent = ' 지금';
      } else {
        $('sum-dday-num').textContent = 'D-' + next.dday;
        $('sum-dday-unit').textContent = next.isNow ? ' 마감' : ' 시작';
      }
      $('sum-next-title').textContent = kindIcon(next.kind) + ' ' + itemTitle(next) + (next.isNow ? ' — 지금 받을 때입니다' : ' — 다음 일정');
      $('sum-next-when').textContent = periodText(next) + (next.kind === 'vac' ? ' · 표준 ' + next.timing : ' · ' + next.timing);
    } else {
      $('sum-dday-num').textContent = '완료';
      $('sum-dday-unit').textContent = '';
      $('sum-next-title').textContent = '표준 일정을 모두 체크했습니다';
      $('sum-next-when').textContent = '아이가 자라면서 새 일정이 생기면 다시 확인하시기 바랍니다.';
    }

    var live = p.vaccines.concat(p.checkups, p.dental).filter(function (i) { return i.id !== 'flu'; });
    var nowItems = live.filter(function (i) { return !i.done && i.status === 'now'; });
    var pastItems = live.filter(function (i) { return !i.done && i.status === 'past'; });
    $('sum-now').textContent = nowItems.length + '개';
    $('sum-past').textContent = pastItems.length + '개';
    $('sum-done').textContent = p.doneCount + '개';

    var pct = p.total ? Math.round(p.doneCount / p.total * 100) : 0;
    $('sum-bar').style.width = pct + '%';
    $('sum-bar-left').textContent = '완료 ' + pct + '%';
    $('sum-total').textContent = p.total;

    var tip = $('sum-tip');
    var lines = [];
    if (nowItems.length) {
      var shown = nowItems.slice(0, 3).map(function (i) { return itemTitle(i) + '(' + C.fmtDot(i.end) + ' 마감)'; });
      var more = nowItems.length > 3 ? ' 외 ' + (nowItems.length - 3) + '개' : '';
      lines.push('<b>지금 기간인 일정 ' + nowItems.length + '개</b> — ' + shown.join(', ') + more);
    }
    if (pastItems.length) {
      lines.push('<b>지난 일정 ' + pastItems.length + '개</b> — 접종은 늦었어도 지금 맞을 수 있습니다. 검진은 그 차수를 놓치면 다음 차수로 넘어갑니다.');
    }
    if (age.months >= 6) lines.push('독감(인플루엔자)은 <b>매년</b> 맞습니다. 2026-27절기는 생후 6개월~14세 무료입니다.');
    if (!lines.length && p.doneCount === 0) lines.push('생년월일을 넣으면 <b>다음 접종·검진</b>을 여기서 알려 드립니다.');
    tip.innerHTML = lines.length ? lines.join('<br>') : '지금 기간에 해당하는 일정이 없습니다. 아래 일정표에서 다음 일정을 확인하시기 바랍니다.';
    tip.hidden = false;

    $('s2-sub').textContent = '오늘(' + C.fmtDateW(p.today) + ') 기준 · ' + age.main;
  }

  /* ---------------- 예방접종 목록 ---------------- */
  function renderVaccines(p) {
    var host = $('vac-groups');
    var groups = p.groups.filter(function (g) {
      return p.vaccines.some(function (v) { return v.group === g.id; });
    });
    if (!groups.length) {
      host.innerHTML = '<div class="result-empty">생년월일을 넣으면 <b>출생부터 만 12세까지</b> 접종 일정이 여기에 나옵니다.</div>';
      return;
    }
    var html = '';
    groups.forEach(function (g) {
      var items = p.vaccines.filter(function (v) { return v.group === g.id; })
        .sort(function (a, b) { return a.start - b.start || a.id.localeCompare(b.id); });
      html += '<section class="vac-group">' +
        '<h3 class="vg-head"><span>' + esc(g.name) + '</span><em>' + esc(g.sub) + '</em></h3>' +
        '<ul class="vac-list">';
      items.forEach(function (it) {
        var cid = 'ck-' + it.id;
        html += '<li class="vac-item st-' + it.status + (it.done ? ' is-done' : '') + '">' +
          '<label class="ck" for="' + cid + '">' +
            '<input type="checkbox" id="' + cid + '" data-done="' + it.id + '"' + (it.done ? ' checked' : '') + ' data-gc="baby_done_' + it.id + '" data-gc-title="완료 체크 → ' + esc(it.name + ' ' + it.dose) + '">' +
            '<span class="ck-box" aria-hidden="true"></span>' +
            '<span class="sr-only">' + esc(itemTitle(it)) + ' 맞았습니다</span>' +
          '</label>' +
          '<div class="vac-main">' +
            '<div class="vac-top"><b>' + esc(it.name) + '</b>' + (it.dose ? '<span class="dose">' + esc(it.dose) + '</span>' : '') + '</div>' +
            '<div class="vac-when">' + periodText(it) + '</div>' +
            '<div class="vac-timing">표준 시기: ' + esc(it.timing) + '</div>' +
            (it.hard ? '<div class="vac-hard">⚠️ ' + esc(it.hard) + '</div>' : '') +
            (it.note ? '<details class="vac-det"><summary>설명 보기</summary><p>' + esc(it.note) + '</p></details>' : '') +
          '</div>' +
          statusBadge(it) +
        '</li>';
      });
      html += '</ul></section>';
    });
    host.innerHTML = html;
  }

  /* ---------------- 검진 · 구강검진 ---------------- */
  function renderCheckups(p, hostId, list, label) {
    var host = $(hostId);
    if (!list.length) return;
    var html = '<ul class="chk-list-in">';
    list.forEach(function (it) {
      var cid = 'ck-' + it.id;
      var bar = '';
      if (it.status === 'now') {
        bar = '<div class="winbar" aria-hidden="true"><i style="width:' + it.progress + '%"></i></div>';
      }
      html += '<li class="chk-item st-' + it.status + (it.done ? ' is-done' : '') + '">' +
        '<label class="ck" for="' + cid + '">' +
          '<input type="checkbox" id="' + cid + '" data-done="' + it.id + '"' + (it.done ? ' checked' : '') + ' data-gc="baby_done_' + it.id + '" data-gc-title="완료 체크 → ' + esc(label + ' ' + it.no + '차') + '">' +
          '<span class="ck-box" aria-hidden="true"></span>' +
          '<span class="sr-only">' + esc(label + ' ' + it.no + '차 받았습니다') + '</span>' +
        '</label>' +
        '<div class="chk-main">' +
          '<div class="chk-top"><b>' + it.no + '차 ' + esc(label) + '</b>' + statusBadge(it) + '</div>' +
          '<div class="chk-period">' + periodText(it) + '<span>' + esc(it.timing) + '</span></div>' +
          bar +
          '<div class="chk-items">' + esc(it.items) + '</div>' +
          (it.note ? '<div class="chk-tip">💡 ' + esc(it.note) + '</div>' : '') +
        '</div>' +
      '</li>';
    });
    html += '</ul>';
    host.innerHTML = html;
  }

  /* ---------------- 그리기 ---------------- */
  var lastPlan = null;

  function render() {
    var birth = C.fromISO(state.birthISO);
    if (!birth) {
      $('sum-empty').hidden = false;
      $('sum-body').hidden = true;
      $('vac-groups').innerHTML = '<div class="result-empty">생년월일을 넣으면 <b>출생부터 만 12세까지</b> 접종 일정이 여기에 나옵니다.</div>';
      $('chk-list').innerHTML = '<div class="result-empty">생년월일을 넣으면 <b>차수별 시작일과 마감일</b>이 여기에 나옵니다.</div>';
      $('dent-list').innerHTML = '<div class="result-empty">생년월일을 넣으면 <b>구강검진 기간</b>이 여기에 나옵니다.</div>';
      $('s2-sub').textContent = '생년월일을 넣으면 바로 계산해 드립니다';
      lastPlan = null;
      return;
    }
    var plan = C.buildPlan(birth, { je: state.je, rv: state.rv, done: state.done }, C.todayKST());
    lastPlan = plan;
    renderSummary(plan);
    renderVaccines(plan);
    renderCheckups(plan, 'chk-list', plan.checkups, '건강검진');
    renderCheckups(plan, 'dent-list', plan.dental, '구강검진');
  }

  /* ---------------- 이벤트 ---------------- */
  function setBirth(isoVal) {
    if (!C.fromISO(isoVal)) return;
    state.birthISO = isoVal;
    var el = $('birth');
    if (el.value !== isoVal) el.value = isoVal;
    save();
    render();
  }

  function syncSegs() {
    $$('.opt-btn[data-je]').forEach(function (b) {
      b.setAttribute('aria-pressed', b.getAttribute('data-je') === state.je ? 'true' : 'false');
    });
    $$('.opt-btn[data-rv]').forEach(function (b) {
      b.setAttribute('aria-pressed', b.getAttribute('data-rv') === state.rv ? 'true' : 'false');
    });
  }

  function bind() {
    $('birth').addEventListener('change', function () { setBirth(this.value); });
    $('birth').addEventListener('input', function () { if (C.fromISO(this.value)) setBirth(this.value); });

    $$('.chip[data-birth-ago]').forEach(function (b) {
      b.addEventListener('click', function () {
        var key = b.getAttribute('data-birth-ago');
        var t = C.todayKST();
        var d;
        if (key === '0') d = t;
        else if (/^(\d+)m$/.test(key)) d = C.addMonths(t, -parseInt(RegExp.$1, 10));
        else d = t;
        setBirth(C.iso(d));
      });
    });

    $$('.opt-btn[data-je]').forEach(function (b) {
      b.addEventListener('click', function () {
        state.je = b.getAttribute('data-je');
        syncSegs(); save(); render();
      });
    });
    $$('.opt-btn[data-rv]').forEach(function (b) {
      b.addEventListener('click', function () {
        state.rv = b.getAttribute('data-rv');
        syncSegs(); save(); render();
      });
    });

    /* 완료 체크 (동적으로 그려지므로 위임) */
    document.addEventListener('change', function (e) {
      var t = e.target;
      if (!t || t.getAttribute('data-done') == null) return;
      var id = t.getAttribute('data-done');
      if (t.checked) state.done[id] = true; else delete state.done[id];
      save();
      var li = t.closest ? t.closest('.vac-item, .chk-item') : null;
      if (li) {
        if (t.checked) li.classList.add('is-done'); else li.classList.remove('is-done');
      }
      render();
      toast(t.checked ? '체크했습니다. 이 기기에 저장했습니다.' : '체크를 지웠습니다.');
    });

    $('ics-btn').addEventListener('click', downloadICS);
    $('ics-btn-top').addEventListener('click', downloadICS);
    $('copy-btn').addEventListener('click', function () { copyText(buildCopyText()); });
    $('copy-btn-top').addEventListener('click', function () { copyText(buildCopyText()); });

    $('reset-btn').addEventListener('click', function () {
      if (!window.confirm('체크한 접종·검진과 생년월일을 모두 지우겠습니까?\n(이 기기에 저장된 내용만 지워집니다)')) return;
      state.birthISO = '';
      state.done = {};
      state.je = 'ijev';
      state.rv = 'rv5';
      try { localStorage.removeItem(STORE_KEY); } catch (e) {}
      $('birth').value = '';
      syncSegs();
      render();
      toast('지웠습니다. 새로 시작할 수 있습니다.');
    });
  }

  /* ---------------- 복사 ---------------- */
  function buildCopyText() {
    var p = lastPlan;
    if (!p) return '';
    var age = C.ageLabel(p.birth, p.today);
    var L = [];
    L.push('🍼 우리 아기 예방접종·검진 일정 (' + C.fmtDate(p.today) + ' 기준)');
    L.push('· 생년월일: ' + C.fmtDate(p.birth) + ' · ' + age.main);
    if (p.next) {
      L.push('· ' + (p.next.isNow ? '지금 받을 것' : '다음 일정') + ': ' + itemTitle(p.next) + ' — ' + periodText(p.next) + ' (D-' + p.next.dday + ')');
    }
    L.push('');
    L.push('[예방접종]');
    p.vaccines.forEach(function (it) {
      if (it.status === 'past' && !it.done) return;
      L.push((it.done ? '[✓] ' : '[ ] ') + itemTitle(it) + ' — ' + periodText(it));
    });
    L.push('');
    L.push('[건강검진]');
    p.checkups.forEach(function (it) {
      L.push((it.done ? '[✓] ' : '[ ] ') + it.no + '차 — ' + periodText(it) + ' (' + it.timing + ')');
    });
    L.push('[구강검진]');
    p.dental.forEach(function (it) {
      L.push((it.done ? '[✓] ' : '[ ] ') + it.no + '차 — ' + periodText(it) + ' (' + it.timing + ')');
    });
    L.push('');
    L.push('※ 질병관리청 표준예방접종일정표(2026)·국민건강보험공단 기준 참고용 · 번제로');
    return L.join('\n');
  }

  function copyText(text) {
    if (!text) { toast('먼저 생년월일을 넣어 주시기 바랍니다.'); return; }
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
      toast(ok ? '일정을 복사했습니다! 카톡에 붙여 넣으시기 바랍니다.' : '복사가 안 됐습니다. 길게 눌러 복사하시기 바랍니다.');
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { toast('일정을 복사했습니다! 카톡에 붙여 넣으시기 바랍니다.'); }, fallback);
    } else fallback();
  }

  /* ---------------- 캘린더(.ics) ---------------- */
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function icsDate(d) { return d.getFullYear() + pad2(d.getMonth() + 1) + pad2(d.getDate()); }
  function escIcs(s) {
    return String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
  }

  function downloadICS() {
    var p = lastPlan;
    if (!p) { toast('먼저 생년월일을 넣어 주시기 바랍니다.'); return; }
    var stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
    var out = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Bunzero//Baby Checkup//KO', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
    var all = p.vaccines.concat(p.checkups, p.dental);
    all.forEach(function (it) {
      if (it.status === 'past' && !it.done) return;   /* 이미 지난 일정은 캘린더에 넣지 않습니다 */
      var longSpan = it.span > 31 || it.annual;   /* 두 달 넘는 기간·매년 접종은 시작일에 하루 일정으로 */
      var summary = (it.done ? '✓ ' : '') + kindIcon(it.kind) + ' ' + itemTitle(it) +
        (longSpan && !it.annual ? ' (마감 ' + C.fmtDot(it.end) + ')' : '');
      var desc = '표준 시기: ' + it.timing + ' / 기간: ' + periodText(it) +
        (it.note ? ' / ' + it.note : '') + ' — 번제로 아기 접종·검진 계산기';
      out.push('BEGIN:VEVENT');
      out.push('UID:baby-' + it.id + '@kme17951-art.github.io');
      out.push('DTSTAMP:' + stamp);
      out.push('DTSTART;VALUE=DATE:' + icsDate(it.start));
      out.push('DTEND;VALUE=DATE:' + icsDate(C.addDays(longSpan ? it.start : it.end, 1)));
      out.push('SUMMARY:' + escIcs(summary));
      out.push('DESCRIPTION:' + escIcs(desc));
      out.push('TRANSP:TRANSPARENT');
      out.push('BEGIN:VALARM');
      out.push('ACTION:DISPLAY');
      out.push('DESCRIPTION:' + escIcs(summary));
      out.push('TRIGGER:-PT15H');
      out.push('END:VALARM');
      out.push('END:VEVENT');
    });
    out.push('END:VCALENDAR');
    var text = out.join('\r\n') + '\r\n';
    try {
      var blob = new Blob([text], { type: 'text/calendar;charset=utf-8' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = 'baby-checkup-' + C.iso(p.birth) + '.ics';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
      toast('캘린더 파일을 만들었습니다. 열어서 가져오시기 바랍니다.');
    } catch (e) {
      toast('캘린더 파일을 만들지 못했습니다.');
    }
  }

  /* ---------------- 시작 ---------------- */
  function init() {
    load();
    syncSegs();
    if (state.birthISO) $('birth').value = state.birthISO;
    bind();
    render();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  /* 테스트용 노출 */
  window.BabyCheckupApp = {
    render: render, state: state, setBirth: setBirth,
    buildCopyText: buildCopyText, downloadICS: downloadICS,
    getPlan: function () { return lastPlan; }
  };
})();
