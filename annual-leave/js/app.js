/* ==========================================================================
   🏖️ 연차·미사용 연차수당 3초 계산기 — 화면 조작 (번제로)
   - 입력: 입사일 · 기준일(오늘/연말/퇴사 예정일) · 산정 방식 · 이미 쓴 연차 · 월 통상임금
   - 출력: 발생 연차 · 남은 연차 · 1일 통상임금 · 미사용 연차수당 · 회계연도/입사일 비교
   ========================================================================== */
(function () {
  'use strict';

  var C = window.AnnualLeaveCalc;
  if (!C) return;

  function $(id) { return document.getElementById(id); }
  function $$(sel) { return Array.prototype.slice.call(document.querySelectorAll(sel)); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }
  function fmtNum1(x) {
    var n = Math.round((Number(x) || 0) * 10) / 10;
    var s = n.toFixed(1);
    var parts = s.split('.');
    var intPart = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return intPart + '.' + parts[1];
  }
  function parseDigits(v) { return Number(String(v == null ? '' : v).replace(/[^\d]/g, '')) || 0; }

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
      toast(ok ? '계산 결과를 복사했습니다!' : '복사가 안 됐습니다. 길게 눌러 복사하시기 바랍니다.');
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { toast('계산 결과를 복사했습니다!'); }, fallback);
    } else fallback();
  }

  /* ---------------- 상태 ---------------- */
  var state = {
    basisMode: 'today',   // today | yearend | quit
    method: 'hire',       // hire | fiscal
    used: 0,
    wage: 3000000,
    usedMax: 0,
    last: null
  };

  var T = C.today();
  var TODAY_ISO = C.iso(T);

  /* ---------------- 초기값 ---------------- */
  function initDefaults() {
    var hireEl = $('hire-date');
    if (!hireEl.value) hireEl.value = C.iso(C.addYears(T, -3));
    var quitEl = $('quit-date');
    if (!quitEl.value) quitEl.value = C.iso(C.addDays(T, 30));

    $('basis-today-sub').textContent = TODAY_ISO;
    $('basis-yearend-sub').textContent = T.getFullYear() + '-12-31';

    var wageEl = $('wage');
    wageEl.value = C.fmt(state.wage);
    $('wage-kr').textContent = '한글 금액: ' + C.toKoreanAmount(state.wage);
    syncWageChips();
  }

  function syncWageChips() {
    $$('.chip[data-wage]').forEach(function (b) {
      var v = Number(b.getAttribute('data-wage')) || 0;
      b.setAttribute('aria-pressed', v === Number(state.wage) ? 'true' : 'false');
    });
  }

  function setBasis(mode) {
    state.basisMode = mode;
    $$('.basis-btn').forEach(function (b) {
      b.setAttribute('aria-pressed', b.getAttribute('data-basis') === mode ? 'true' : 'false');
    });
    $('quit-wrap').hidden = mode !== 'quit';
    var note = $('basis-note');
    if (mode === 'today') {
      note.innerHTML = '<b>오늘(' + TODAY_ISO + ')</b> 기준으로 계산합니다. 연말 정산은 <b>연말 12/31</b>, 퇴사 정산은 <b>퇴사 예정일</b>을 골라 보시기 바랍니다.';
    } else if (mode === 'yearend') {
      note.innerHTML = '<b>올해 12월 31일(' + T.getFullYear() + '-12-31)</b> 기준으로 연말 정산을 미리 계산합니다. 회계연도 기준이면 12/31이 연차 사용기한의 마지막 날입니다.';
    } else {
      note.innerHTML = '<b>퇴사 예정일</b> 기준으로 남은 연차와 연차수당을 계산합니다. 퇴사하면서 못 쓴 연차는 수당으로 정산됩니다(퇴사일부터 14일 이내 지급).';
    }
    render();
  }

  function setMethod(method) {
    state.method = method === 'fiscal' ? 'fiscal' : 'hire';
    $$('.method-btn').forEach(function (b) {
      b.setAttribute('aria-pressed', b.getAttribute('data-method') === state.method ? 'true' : 'false');
    });
    render();
  }

  function getBasisDate() {
    if (state.basisMode === 'today') return C.today();
    if (state.basisMode === 'yearend') {
      var n = C.today();
      return new Date(n.getFullYear(), 11, 31, 12, 0, 0, 0);
    }
    return C.parseISO($('quit-date').value);
  }

  function setUsed(v) {
    v = Math.round((Number(v) || 0) * 2) / 2;
    if (v < 0) v = 0;
    if (v > state.usedMax) v = state.usedMax;
    state.used = Math.round(v * 10) / 10;
    render();
  }

  /* ---------------- 기준일·오류 문구 ---------------- */
  function showResultError(kind) {
    var box = $('res-error');
    box.hidden = false;
    if (kind === 'basis_before_hire') {
      var h = $('hire-date').value, b = getBasisDate() ? C.iso(getBasisDate()) : '';
      box.innerHTML = '입사일(' + esc(h) + ')이 기준일(' + esc(b) + ')보다 늦습니다. <b>기준일을 입사일 이후</b>로 바꿔 주시기 바랍니다.';
    } else if (kind === 'invalid_hire') {
      box.innerHTML = '<b>입사일</b>을 먼저 선택하시기 바랍니다.';
    } else if (kind === 'invalid_basis') {
      box.innerHTML = '<b>퇴사 예정일</b>을 선택하시기 바랍니다.';
    } else {
      box.innerHTML = '입력값을 다시 확인하시기 바랍니다.';
    }
    $('res-body').hidden = true;
    $('pay-body').hidden = true;
    $('pay-empty').hidden = false;
    $('pay-empty').innerHTML = '기준일을 올바르게 입력하면 <b>1일 통상임금</b>과 <b>미사용 연차수당</b>을 계산해 드립니다.';
    $('cmp-date-label').textContent = '—';
    ['cmp-hire-days', 'cmp-fiscal-days'].forEach(function (id) { $(id).textContent = '—'; });
    $('cmp-hire-desc').textContent = '입사일과 기준일을 올바르게 입력하시기 바랍니다.';
    $('cmp-fiscal-desc').textContent = '입사일과 기준일을 올바르게 입력하시기 바랍니다.';
    $('cmp-diff').textContent = '';
    $('s2-sub').textContent = (state.method === 'fiscal' ? '회계연도(1/1) 기준' : '입사일 기준') + ' · 기준일 확인 필요';
  }

  /* ---------------- 렌더 ---------------- */
  function render() {
    var hireVal = $('hire-date').value;
    var basisDate = getBasisDate();
    var basisStr = basisDate ? C.iso(basisDate) : '';
    var methodName = state.method === 'fiscal' ? '회계연도(1/1) 기준' : '입사일 기준';

    var c = C.calcAll({ hire: hireVal, basis: basisStr, method: state.method, used: state.used, wage: state.wage });
    if (!c.ok) { showResultError(c.error); state.last = null; return; }

    // 이미 쓴 연차 슬라이더 범위: 발생 연차를 0.5일 단위로 올림 (예: 7.6일 → 8.0까지)
    state.usedMax = c.granted <= 0 ? 0 : Math.max(0.5, Math.ceil(c.granted * 2 - 1e-9) / 2);
    if (state.used > state.usedMax) {
      state.used = state.usedMax;
      c = C.calcAll({ hire: hireVal, basis: basisStr, method: state.method, used: state.used, wage: state.wage });
    }
    state.last = c;

    $('res-error').hidden = true;
    $('res-body').hidden = false;
    $('s2-sub').textContent = methodName + ' · ' + c.basisISO + ' 기준';

    var L = c.leave;
    var badge = L.period.label;
    if (state.method === 'hire' && L.under1) badge = '입사 1년 미만';
    if (state.method === 'fiscal' && L.under1) badge = '회계연도 · 1년 미만';
    $('res-period-badge').textContent = badge;
    $('res-cycle').textContent = L.period.range;

    $('res-remain').textContent = C.fmtDays(c.remain);
    var desc = '올해 발생 ' + C.fmtDays(c.granted) + '일 − 이미 쓴 ' + C.fmtDays(c.used) + '일 = 남은 ' + C.fmtDays(c.remain) + '일';
    if (c.overUsed) desc += ' (' + C.fmtDays(c.overBy) + '일 초과 사용)';
    $('res-remain-desc').textContent = desc;

    $('res-granted').textContent = C.fmtDays(c.granted) + '일';
    $('res-used').textContent = C.fmtDays(c.used) + '일';
    $('res-remain2').textContent = C.fmtDays(c.remain) + '일';

    var pct = c.granted > 0 ? Math.min(100, (c.used / c.granted) * 100) : 0;
    $('bar-used').style.width = pct.toFixed(1) + '%';
    $('bar-used-label').textContent = '쓴 것 ' + Math.round(pct) + '%';
    $('bar-remain-label').textContent = '남은 것 ' + Math.round(100 - pct) + '%';

    // 계산 과정
    var html = '';
    L.formula.forEach(function (row) {
      html += '<div class="bd-row"><div class="bd-l"><b>' + esc(row.label) + '</b><em>' + esc(row.desc) + '</em></div><b>' + esc(row.value) + '</b></div>';
    });
    html += '<div class="bd-row is-minus"><div class="bd-l"><b>이미 쓴 연차</b><em>반차 0.5일 포함 · 슬라이더로 조절</em></div><b>−' + C.fmtDays(c.used) + '일</b></div>';
    html += '<div class="bd-row is-final"><div class="bd-l"><b>남은 연차</b><em>' + C.fmtDays(c.granted) + '일 − ' + C.fmtDays(c.used) + '일</em></div><b>' + C.fmtDays(c.remain) + '일</b></div>';
    $('res-steps').innerHTML = html;

    // 초과 사용 경고
    var over = $('res-overwarn');
    if (c.overUsed) {
      over.hidden = false;
      over.innerHTML = '이미 쓴 연차(' + C.fmtDays(c.used) + '일)가 발생 연차(' + C.fmtDays(c.granted) + '일)보다 <b>' + C.fmtDays(c.overBy) + '일</b> 많습니다. 남은 연차는 0일로 계산했습니다. 초과 사용분은 회사 인사팀에 확인해 보시기 바랍니다.';
    } else {
      over.hidden = true;
    }

    // 다음 연차 발생 안내
    if (L.nextEvent) {
      var ne = $('res-extra-note');
      ne.hidden = false;
      var dday = ne && L.nextEvent.dday;
      var ddayLabel = dday === 0 ? 'D-DAY' : 'D-' + dday;
      ne.innerHTML = '<span class="dday">' + esc(ddayLabel) + '</span> <b>' + esc(L.nextEvent.date) + '</b> · ' + esc(L.nextEvent.note);
    } else {
      $('res-extra-note').hidden = true;
    }

    // 슬라이더·버튼 상태
    var range = $('used-range');
    range.max = state.usedMax > 0 ? String(state.usedMax) : '0';
    range.value = String(Math.min(state.used, state.usedMax));
    range.disabled = state.usedMax <= 0;
    var fill = state.usedMax > 0 ? (state.used / state.usedMax) * 100 : 0;
    range.style.setProperty('--fill', fill.toFixed(1) + '%');
    $('used-val').textContent = C.fmtDays(state.used);
    $('used-range-max').textContent = state.usedMax > 0 ? '최대 ' + C.fmtDays(state.usedMax) + '일' : '발생 연차 없음';
    $('used-minus').disabled = state.used <= 0;
    $('used-plus').disabled = state.used >= state.usedMax - 1e-9;

    renderPay(c);
    renderCompare(hireVal, basisStr);
  }

  function renderPay(c) {
    var empty = $('pay-empty');
    var body = $('pay-body');
    if (!c.pay) {
      body.hidden = true;
      empty.hidden = false;
      empty.innerHTML = '월 통상임금을 넣으면 <b>1일 통상임금(월급 ÷ 209시간 × 8시간)</b>과 <b>미사용 연차수당</b>을 계산해 드립니다.';
      return;
    }
    var p = c.pay;
    empty.hidden = true;
    body.hidden = false;

    $('pay-total').textContent = C.fmt(p.total);
    $('pay-total-word').textContent = C.toKoreanAmount(p.total);
    $('pay-day').textContent = C.won(p.daily);
    $('pay-days').textContent = C.fmtDays(c.remain) + '일';
    $('pay-total2').textContent = C.won(p.total);
    $('pay-days-badge').textContent = '남은 연차 ' + C.fmtDays(c.remain) + '일 기준';

    $('st-wage').textContent = C.won(p.wage);
    $('st-hourly').textContent = fmtNum1(p.hourly1) + '원';
    $('st-hourly-desc').textContent = C.fmt(p.wage) + ' ÷ 209시간 = ' + fmtNum1(p.hourly1) + '원 (통상시급)';
    $('st-daily').textContent = C.won(p.daily);
    $('st-daily-desc').textContent = '월 통상임금 ÷ 209시간 × 8시간 = ' + C.fmt(p.wage) + ' ÷ 209 × 8';
    $('st-total').textContent = C.won(p.total);
    $('st-total-desc').textContent = '1일 통상임금 ' + C.won(p.daily) + ' × 남은 연차 ' + C.fmtDays(c.remain) + '일';

    var mw = $('pay-minwarn');
    if (c.belowMinWage) {
      mw.hidden = false;
      mw.innerHTML = '내 월 통상임금(' + C.won(p.wage) + ')이 <b>' + c.minWageYear + '년 최저임금 월 환산액(' + C.won(c.minWage.monthly) + ')</b>보다 낮습니다. 주 40시간 근무라면 최저임금법 위반일 수 있으니 인사팀에 확인해 보시기 바랍니다.';
    } else {
      mw.hidden = true;
    }

    var note;
    if (c.remain <= 0) {
      note = '<b>남은 연차가 0일</b>이라 미사용 연차수당이 0원입니다. 이미 쓴 연차를 줄이면 남은 연차와 수당이 다시 계산됩니다.';
    } else {
      note = '세전 예상액입니다. 실제 지급액은 회사 취업규칙(통상임금 또는 평균임금), 통상임금 범위(상여·식대·수당 포함 여부), 세금에 따라 달라질 수 있습니다. 퇴사하면 미사용 연차수당은 퇴사일부터 14일 이내에 지급됩니다(근로기준법 제36조).';
    }
    $('pay-note').innerHTML = note;
  }

  function renderCompare(hireVal, basisStr) {
    var ch = C.calcAll({ hire: hireVal, basis: basisStr, method: 'hire', used: 0, wage: 0 });
    var cf = C.calcAll({ hire: hireVal, basis: basisStr, method: 'fiscal', used: 0, wage: 0 });
    if (!ch.ok || !cf.ok) return;

    $('cmp-date-label').textContent = basisStr;
    $('cmp-hire-days').textContent = C.fmtDays(ch.granted);
    $('cmp-hire-desc').textContent = ch.leave.stepSummary;
    $('cmp-fiscal-days').textContent = C.fmtDays(cf.granted);
    $('cmp-fiscal-desc').textContent = cf.leave.stepSummary;

    var delta = C.round1(ch.granted - cf.granted);
    var diff = $('cmp-diff');
    if (Math.abs(delta) < 0.05) {
      diff.textContent = '두 방식 모두 ' + C.fmtDays(ch.granted) + '일로 같습니다.';
    } else if (delta > 0) {
      diff.innerHTML = '<span class="is-hire">입사일 기준</span>이 회계연도 기준보다 <b>' + C.fmtDays(delta) + '일</b> 더 많습니다.';
    } else {
      diff.innerHTML = '<span class="is-fiscal">회계연도 기준</span>이 입사일 기준보다 <b>' + C.fmtDays(-delta) + '일</b> 더 많습니다.';
    }
  }

  /* ---------------- 복사 ---------------- */
  function buildCopyText() {
    var c = state.last;
    if (!c) return '';
    var L = c.leave;
    var lines = [];
    lines.push('🏖️ 연차 계산 결과 (' + c.basisISO + ' 기준)');
    lines.push('· 입사일: ' + c.hireISO + ' (' + (c.method === 'fiscal' ? '회계연도(1/1) 기준' : '입사일 기준') + ' · ' + L.period.label + ')');
    lines.push('· 올해 발생 연차: ' + C.fmtDays(c.granted) + '일');
    lines.push('· 이미 쓴 연차: ' + C.fmtDays(c.used) + '일');
    lines.push('· 남은 연차: ' + C.fmtDays(c.remain) + '일');
    if (c.pay) {
      lines.push('· 1일 통상임금: ' + C.won(c.pay.daily) + ' (월 통상임금 ' + C.won(c.pay.wage) + ' ÷ 209시간 × 8시간)');
      lines.push('· 미사용 연차수당(세전): ' + C.won(c.pay.total) + ' (' + C.toKoreanAmount(c.pay.total) + ')');
    }
    lines.push('※ 근로기준법 제60조 기준 참고용 모의 계산 · 번제로');
    return lines.join('\n');
  }

  /* ---------------- 이벤트 ---------------- */
  function bind() {
    $('hire-date').addEventListener('change', render);
    $('hire-date').addEventListener('input', render);

    $$('.basis-btn').forEach(function (b) {
      b.addEventListener('click', function () { setBasis(b.getAttribute('data-basis')); });
    });
    $('quit-date').addEventListener('change', render);
    $('quit-date').addEventListener('input', render);

    $$('.method-btn').forEach(function (b) {
      b.addEventListener('click', function () { setMethod(b.getAttribute('data-method')); });
    });

    $$('.chip[data-hire-ago]').forEach(function (b) {
      b.addEventListener('click', function () {
        var key = b.getAttribute('data-hire-ago');
        var base = C.today();
        var d;
        if (key === '6m') d = C.addMonths(base, -6);
        else d = C.addYears(base, -(parseInt(key, 10) || 1));
        $('hire-date').value = C.iso(d);
        render();
      });
    });

    $('used-minus').addEventListener('click', function () { setUsed(state.used - 0.5); });
    $('used-plus').addEventListener('click', function () { setUsed(state.used + 0.5); });
    $('used-range').addEventListener('input', function () { setUsed(Number(this.value)); });

    var wageEl = $('wage');
    wageEl.addEventListener('focus', function () { try { wageEl.select(); } catch (e) {} });
    wageEl.addEventListener('input', function () {
      var digits = parseDigits(wageEl.value);
      if (digits > 999999999999) digits = 999999999999;
      state.wage = digits;
      wageEl.value = digits ? C.fmt(digits) : '';
      $('wage-kr').textContent = '한글 금액: ' + C.toKoreanAmount(digits);
      syncWageChips();
      render();
    });
    $$('.chip[data-wage]').forEach(function (b) {
      b.addEventListener('click', function () {
        var v = Number(b.getAttribute('data-wage')) || 0;
        state.wage = v;
        wageEl.value = C.fmt(v);
        $('wage-kr').textContent = '한글 금액: ' + C.toKoreanAmount(v);
        syncWageChips();
        render();
      });
    });

    $('copy-btn').addEventListener('click', function () {
      var txt = buildCopyText();
      if (txt) copyText(txt);
    });
  }

  function init() {
    initDefaults();
    bind();
    setBasis('today');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  // 테스트용 노출
  window.AnnualLeaveApp = { render: render, state: state, setBasis: setBasis, setMethod: setMethod, setUsed: setUsed, buildCopyText: buildCopyText };
})();
