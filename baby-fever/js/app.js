/* ==========================================================================
   💊 아기 해열제 교차복용·용량 계산기 — 화면 조작 (번제로)
   - 몸무게·개월 수 → 성분별 1회 용량(mL) · 1일 최대 횟수
   - 먹인 약 + 시각 → 같은 약 다음 복용 시각 · 다른 계열 교차 가능 시각(2시간 뒤)
   - 복용 기록: 이 기기의 localStorage에만 저장 (서버 전송 없음)
   ========================================================================== */
(function () {
  'use strict';

  var DATA = window.BabyFeverData;
  var C = window.BabyFeverCalc;
  if (!DATA || !C) return;
  var DRUGS = DATA.DRUGS, IDS = DATA.DRUG_IDS;
  var STORAGE_KEY = 'bunzero.babyFever.v1';
  var MAX_RECORDS = 30;

  function $(id) { return document.getElementById(id); }
  function $$(sel) { return Array.prototype.slice.call(document.querySelectorAll(sel)); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function nowHM() { var d = new Date(); return pad2(d.getHours()) + ':' + pad2(d.getMinutes()); }
  function parseDec(v) {
    var s = String(v == null ? '' : v).replace(/[^\d.]/g, '');
    var i = s.indexOf('.');
    if (i >= 0) s = s.slice(0, i + 1) + s.slice(i + 1).replace(/\./g, '');
    return s;
  }

  var toastTimer = null;
  function toast(msg) {
    var el = $('toast'); if (!el) return;
    el.textContent = msg;
    el.classList.add('is-show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('is-show'); }, 2200);
  }

  /* ---------------- 상태 ---------------- */
  var state = {
    weight: '10',
    months: '12',
    prod: { acet: 'tylenol', ibu: 'bruphen', dexi: 'maxiphen' },
    conc: { acet: 32, ibu: 20, dexi: 12 },
    pickedDrug: 'acet',
    takenTime: nowHM(),
    records: [],
    lastTiming: null,
    clearArmed: false
  };

  /* ---------------- localStorage ---------------- */
  function loadState() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      var s = JSON.parse(raw);
      if (!s || typeof s !== 'object') return;
      if (typeof s.weight === 'string' || typeof s.weight === 'number') state.weight = String(s.weight);
      if (typeof s.months === 'string' || typeof s.months === 'number') state.months = String(s.months);
      if (s.prod && typeof s.prod === 'object') {
        IDS.forEach(function (id) {
          var v = s.prod[id];
          if (v && DRUGS[id].products.some(function (p) { return p.id === v; })) state.prod[id] = v;
        });
      }
      if (s.conc && typeof s.conc === 'object') {
        IDS.forEach(function (id) {
          var c = Number(s.conc[id]);
          if (isFinite(c) && c > 0 && c <= 200) state.conc[id] = c;
        });
      }
      if (s.pickedDrug && DRUGS[s.pickedDrug]) state.pickedDrug = s.pickedDrug;
      if (typeof s.takenTime === 'string' && /^\d{1,2}:\d{2}$/.test(s.takenTime)) state.takenTime = s.takenTime;
      if (Array.isArray(s.records)) {
        state.records = s.records.filter(function (r) {
          return r && DRUGS[r.drug] && isFinite(Number(r.at)) && Number(r.at) > 0;
        }).map(function (r) {
          return {
            id: String(r.id || (r.at + '-' + r.drug)),
            drug: r.drug,
            at: Number(r.at),
            weight: Number(r.weight) || null,
            months: (r.months === null || r.months === undefined || r.months === '') ? null : Number(r.months),
            conc: Number(r.conc) || null,
            productName: String(r.productName || ''),
            doseText: String(r.doseText || ''),
            mgText: String(r.mgText || '')
          };
        }).slice(0, MAX_RECORDS);
      }
      if (typeof s.clearArmed === 'boolean') state.clearArmed = false;
    } catch (e) { /* 저장소를 못 읽어도 기본값으로 동작 */ }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        weight: state.weight,
        months: state.months,
        prod: state.prod,
        conc: state.conc,
        pickedDrug: state.pickedDrug,
        takenTime: state.takenTime,
        records: state.records
      }));
    } catch (e) { /* 저장소가 막혀 있어도 화면은 그대로 동작 */ }
  }

  /* ---------------- 제품 선택 상자 채우기 ---------------- */
  function fillProducts() {
    IDS.forEach(function (id) {
      var sel = $('prod-' + id);
      if (!sel) return;
      sel.innerHTML = DRUGS[id].products.map(function (p) {
        return '<option value="' + esc(p.id) + '">' + esc(p.name) + '</option>';
      }).join('');
    });
  }

  function currentConc(id) {
    var d = DRUGS[id];
    var p = d.products.filter(function (x) { return x.id === state.prod[id]; })[0];
    if (p && p.conc != null) return p.conc;
    return Number(state.conc[id]) || d.defaultConc;
  }

  function syncProductUI() {
    IDS.forEach(function (id) {
      var sel = $('prod-' + id);
      if (sel) sel.value = state.prod[id];
      var p = DRUGS[id].products.filter(function (x) { return x.id === state.prod[id]; })[0];
      var custom = !p || p.conc == null;
      var wrap = $('concwrap-' + id);
      if (wrap) wrap.hidden = !custom;
      var inp = $('conc-' + id);
      if (inp && document.activeElement !== inp) inp.value = String(state.conc[id]);
    });
  }

  /* ---------------- 입력값 표시 동기화 ---------------- */
  function syncChips() {
    var w = Number(state.weight), m = state.months === '' ? NaN : Number(state.months);
    $$('.chip[data-weight]').forEach(function (b) {
      b.setAttribute('aria-pressed', Number(b.getAttribute('data-weight')) === w ? 'true' : 'false');
    });
    $$('.chip[data-months]').forEach(function (b) {
      b.setAttribute('aria-pressed', Number(b.getAttribute('data-months')) === m ? 'true' : 'false');
    });
  }

  function setWeight(v, fromInput) {
    state.weight = v;
    if (!fromInput) $('weight').value = v;
    syncChips();
    renderDoses();
    saveState();
  }
  function setMonths(v, fromInput) {
    state.months = v;
    if (!fromInput) $('months').value = v;
    syncChips();
    renderAge();
    renderDoses();
    saveState();
  }

  function pickDrug(id) {
    if (!DRUGS[id]) return;
    state.pickedDrug = id;
    $$('.pick-drug').forEach(function (b) {
      b.setAttribute('aria-pressed', b.getAttribute('data-drug') === id ? 'true' : 'false');
    });
    renderTime();
    saveState();
  }

  function setTakenTime(hhmm, fromInput) {
    state.takenTime = hhmm;
    if (!fromInput) $('taken-time').value = hhmm;
    renderTime();
    saveState();
  }

  /* ---------------- 1. 월령 경고 ---------------- */
  function renderAge() {
    var age = C.ageInfo(state.months);
    var box = $('age-alert');
    if (!age.known) {
      box.hidden = true;
      box.innerHTML = '';
      return;
    }
    box.hidden = false;
    box.classList.remove('is-warn');
    if (age.level === 'emergency') {
      box.innerHTML = '🚨 <b>생후 3개월 미만 · 지금 바로 진료!</b> 생후 3개월 미만 아기가 38℃ 이상 열이 나면 해열제를 먹이기 전에 <b>즉시 119 또는 응급실</b>로 가시기 바랍니다. 컨디션이 좋아 보여도 진료가 먼저입니다.' +
        '<span>아래 용량은 표시하지 않습니다 — 의료진 안내를 따르시기 바랍니다.</span>';
    } else if (age.level === 'acet_caution') {
      box.classList.add('is-warn');
      box.innerHTML = '⚠️ <b>생후 4개월 미만 (' + esc(age.months) + '개월)</b> — 아세트아미노펜 시럽 허가사항은 생후 4개월부터입니다. <b>의사·약사 상담 후</b> 사용하고, <b>이부프로펜·덱시부프로펜은 사용하지 않으시기 바랍니다.</b>' +
        '<span>생후 3개월 미만에서 38℃ 이상이면 즉시 119·응급실입니다.</span>';
    } else if (age.level === 'acet_only') {
      box.classList.add('is-warn');
      box.innerHTML = '⚠️ <b>생후 6개월 미만 (' + esc(age.months) + '개월)</b> — <b>아세트아미노펜만</b> 사용할 수 있습니다. <b>이부프로펜·덱시부프로펜은 생후 6개월 미만에게 사용하지 않습니다.</b>' +
        '<span>아세트아미노펜도 제품 설명서·의사·약사 안내를 우선하시기 바랍니다.</span>';
    } else {
      box.hidden = true;
      box.innerHTML = '';
    }
  }

  /* ---------------- 2. 성분별 1회 용량 ---------------- */
  function renderDoses() {
    var w = state.weight;
    IDS.forEach(function (id) {
      var d = DRUGS[id];
      var status = C.drugStatus(id, state.months);
      var card = $('card-' + id);
      var lock = $('lock-' + id);
      var caution = $('caution-' + id);
      var doseEl = $('dose-' + id);
      var mgEl = $('dosemg-' + id);
      var maxEl = $('max-' + id);
      var conc = currentConc(id);
      var dose = C.doseFor(id, w, conc);

      card.classList.remove('is-locked', 'is-caution');
      if (caution) caution.hidden = true;

      if (status === 'blocked_emergency' || status === 'blocked_age') {
        card.classList.add('is-locked');
        if (lock) lock.hidden = false;
        if (status === 'blocked_emergency') {
          $('lock-title-' + id).textContent = '생후 3개월 미만 — 즉시 진료';
          $('lock-desc-' + id).textContent = '38℃ 이상 열이 나면 해열제보다 119·응급실 진료가 먼저입니다.';
          doseEl.textContent = '즉시 진료';
        } else {
          doseEl.textContent = '사용 금지';
        }
        mgEl.textContent = status === 'blocked_age'
          ? '생후 6개월 미만은 이부프로펜·덱시부프로펜을 사용하지 않습니다.'
          : '의료진 안내를 따르시기 바랍니다.';
        maxEl.textContent = d.maxPerDay + '회 · ' + d.dailyLabel;
        return;
      }

      if (lock) lock.hidden = true;
      if (status === 'caution' && caution) {
        card.classList.add('is-caution');
        caution.hidden = false;
      }

      if (!dose.ok) {
        doseEl.textContent = '--';
        mgEl.textContent = dose.reason === 'conc'
          ? '시럽 농도를 1~200mg/mL 사이로 넣어 주시기 바랍니다.'
          : '몸무게를 2.5~60kg 사이로 넣어 주시기 바랍니다.';
        maxEl.textContent = d.maxPerDay + '회';
        return;
      }

      doseEl.textContent = C.fmtMlRange(dose);
      mgEl.textContent = C.fmtMgRange(dose) + ' · 중간값 ' + dose.midMl.toFixed(1) + 'mL' + (dose.capped ? ' · 1회 최대량 적용' : '');
      maxEl.textContent = d.maxPerDay + '회 · ' + C.fmtNum(dose.dailyMg) + 'mg (' + dose.dailyMl.toFixed(1) + 'mL)';
    });
  }

  /* ---------------- 3. 다음 복용·교차복용 시각 ---------------- */
  function renderTime() {
    var now = new Date();
    var id = state.pickedDrug;
    var d = DRUGS[id];
    var takenAt = C.resolveTakenAt(state.takenTime, now);
    var note = $('taken-date-note');

    if (!takenAt) {
      $('next-same-time').textContent = '--:--';
      $('cross-time').textContent = '--:--';
      $('next-same-range').textContent = '먹인 시각을 넣어 주시기 바랍니다.';
      $('cross-range').textContent = '먹인 시각을 넣어 주시기 바랍니다.';
      $('next-same-countdown').textContent = '--';
      $('cross-countdown').textContent = '--';
      $('next-same-countdown').classList.remove('is-now');
      $('cross-countdown').classList.remove('is-now');
      note.textContent = '먹인 시각을 넣으면 다음 복용 시각을 계산합니다.';
      state.lastTiming = null;
      return;
    }

    var t = C.timingFor(id, takenAt);
    state.lastTiming = { drug: id, at: takenAt.getTime(), sameMinAt: t.sameMinAt.getTime(), sameMaxAt: t.sameMaxAt.getTime(), crossAt: t.crossAt.getTime() };

    $('next-same-time').textContent = C.fmtWhen(t.sameMinAt, now);
    $('next-same-range').innerHTML = '먹인 시각 <b>' + esc(C.fmtWhen(takenAt, now)) + '</b> + ' + d.intervalMinH + '~' + d.intervalMaxH + '시간 → <b>' + esc(C.fmtWhen(t.sameMinAt, now)) + ' ~ ' + esc(C.fmtWhen(t.sameMaxAt, now)) + '</b>';
    $('next-same-sub').textContent = d.name + ': ' + d.intervalLabel + ' 간격 · 1일 최대 ' + d.dailyLabel + ' (최대 ' + d.maxPerDay + '회). 가장 빠른 시각입니다.';

    var others = t.crossDrugIds.map(function (x) { return DRUGS[x].name; }).join(' 또는 ');
    $('cross-time').textContent = C.fmtWhen(t.crossAt, now);
    $('cross-range').innerHTML = '먹인 시각 <b>' + esc(C.fmtWhen(takenAt, now)) + '</b> + 2시간 → <b>' + esc(others) + '</b> 중 하나만 교차복용 가능';
    $('cross-sub').textContent = '2시간이 지나도 아이가 매우 힘들어할 때만 고려하고, 다른 계열 약의 복용 간격과 1일 최대 횟수도 지켜야 합니다.';

    var rule = $('cross-rule');
    if (id === 'acet') {
      rule.textContent = '⛔ 가능한 다른 계열: 이부프로펜 또는 덱시부프로펜 중 하나만 — 이부프로펜 ↔ 덱시부프로펜은 같은 NSAIDs 계열이라 절대 교차복용 금지!';
    } else {
      rule.textContent = '⛔ 지금은 아세트아미노펜만 교차복용 가능 — 이부프로펜 ↔ 덱시부프로펜은 같은 NSAIDs 계열이라 절대 교차복용 금지!';
    }

    var rolled = C.dayDiff(takenAt, now) < 0 ? ' (밤 12시가 넘어 어제로 계산했습니다)' : '';
    note.innerHTML = '먹인 약: <b>' + esc(d.name) + '</b> · 먹인 시각: <b>' + esc(C.fmtFullWhen(takenAt, now)) + '</b>' + rolled;
    updateCountdowns();
  }

  /* ---------------- 4. 최근 24시간 복용 횟수 ---------------- */
  function renderCounts() {
    var nowMs = Date.now();
    IDS.forEach(function (id) {
      var n = C.countIn24h(state.records, id, nowMs);
      var max = DRUGS[id].maxPerDay;
      var pill = $('countpill-' + id);
      $('count-' + id).textContent = n + ' / ' + max + '회' + (n >= max ? ' · 최대!' : '');
      if (pill) pill.classList.toggle('is-max', n >= max);
    });
  }

  /* ---------------- 5. 복용 기록 그리기 ---------------- */
  function recordTiming(r) {
    var t = C.timingFor(r.drug, new Date(r.at));
    return t;
  }

  function recordHtml(r, now) {
    var d = DRUGS[r.drug];
    var t = recordTiming(r);
    var sameNow = now.getTime() >= t.sameMinAt.getTime();
    var crossNow = now.getTime() >= t.crossAt.getTime();
    var at = new Date(r.at);
    var others = t.crossDrugIds.map(function (x) { return DRUGS[x].name; }).join('/');
    return '<li class="rec-item drug-' + esc(r.drug) + '" data-id="' + esc(r.id) + '">' +
      '<div class="rec-top">' +
        '<span class="rec-badge"><span class="dot dot-' + esc(r.drug) + '" aria-hidden="true"></span>' + esc(d.name) + '</span>' +
        '<span class="rec-when">' + esc(C.fmtFullWhen(at, now)) + '</span>' +
        '<span class="rec-dose">' + esc(r.doseText || '용량 미계산') + '</span>' +
      '</div>' +
      '<div class="rec-times">' +
        '<span>같은 약 <b>' + esc(C.fmtWhen(t.sameMinAt, now)) + '</b>~' + esc(C.fmtClock(t.sameMaxAt)) + '</span>' +
        '<span>다른 계열(' + esc(others) + ') <b>' + esc(C.fmtWhen(t.crossAt, now)) + '</b>부터</span>' +
      '</div>' +
      '<div class="rec-status">' +
        '<span class="rec-chip' + (sameNow ? ' is-now' : '') + '" data-role="same" data-target="' + t.sameMinAt.getTime() + '">' +
          (sameNow ? '같은 약 지금 가능' : '같은 약 ' + esc(C.fmtCountdown(t.sameMinAt.getTime(), now.getTime()))) + '</span>' +
        '<span class="rec-chip is-cross' + (crossNow ? ' is-now' : '') + '" data-role="cross" data-target="' + t.crossAt.getTime() + '">' +
          (crossNow ? '다른 계열 지금 가능' : '교차 가능 ' + esc(C.fmtCountdown(t.crossAt.getTime(), now.getTime()))) + '</span>' +
      '</div>' +
      '<div class="rec-actions">' +
        '<button type="button" class="rec-btn rec-use" data-id="' + esc(r.id) + '">이 기록으로 다시 계산</button>' +
        '<button type="button" class="rec-btn del rec-del" data-id="' + esc(r.id) + '">삭제</button>' +
      '</div>' +
    '</li>';
  }

  function renderRecords() {
    var now = new Date();
    var list = $('records-list');
    var empty = $('records-empty');
    var recs = state.records.slice().sort(function (a, b) { return b.at - a.at; });
    if (!recs.length) {
      list.innerHTML = '';
      empty.hidden = false;
      return;
    }
    empty.hidden = true;
    list.innerHTML = recs.map(function (r) { return recordHtml(r, now); }).join('');
  }

  /* ---------------- 6. 실시간 카운트다운 ---------------- */
  function updateCountdowns() {
    var now = new Date();
    var nowMs = now.getTime();
    var t = state.lastTiming;
    if (t) {
      var sameCd = $('next-same-countdown');
      var crossCd = $('cross-countdown');
      var sameText = C.fmtCountdown(t.sameMinAt, nowMs);
      var crossText = C.fmtCountdown(t.crossAt, nowMs);
      sameCd.textContent = sameText;
      crossCd.textContent = crossText;
      sameCd.classList.toggle('is-now', nowMs >= t.sameMinAt);
      crossCd.classList.toggle('is-now', nowMs >= t.crossAt);
    }
    $$('#records-list .rec-chip').forEach(function (chip) {
      var target = Number(chip.getAttribute('data-target'));
      if (!isFinite(target)) return;
      var role = chip.getAttribute('data-role');
      var isNow = nowMs >= target;
      var txt = isNow
        ? (role === 'same' ? '같은 약 지금 가능' : '다른 계열 지금 가능')
        : (role === 'same' ? '같은 약 ' : '교차 가능 ') + C.fmtCountdown(target, nowMs);
      if (chip.textContent !== txt) chip.textContent = txt;
      chip.classList.toggle('is-now', isNow);
    });
  }

  /* ---------------- 7. 기록 저장·삭제·불러오기 ---------------- */
  function currentDoseText(id) {
    var status = C.drugStatus(id, state.months);
    if (status === 'blocked_emergency') return { text: '즉시 진료', mg: '' };
    if (status === 'blocked_age') return { text: '사용 금지', mg: '' };
    var dose = C.doseFor(id, state.weight, currentConc(id));
    if (!dose.ok) return { text: '용량 미계산', mg: '' };
    return { text: C.fmtMlRange(dose), mg: C.fmtMgRange(dose) };
  }

  function saveRecord() {
    var now = new Date();
    var takenAt = C.resolveTakenAt(state.takenTime, now);
    if (!takenAt) {
      toast('먹인 시각을 먼저 넣어 주시기 바랍니다.');
      return false;
    }
    var id = state.pickedDrug;
    var d = DRUGS[id];
    var p = d.products.filter(function (x) { return x.id === state.prod[id]; })[0];
    var ds = currentDoseText(id);
    var rec = {
      id: String(now.getTime()) + '-' + id + '-' + Math.floor(Math.random() * 1000),
      drug: id,
      at: takenAt.getTime(),
      weight: Number(state.weight) || null,
      months: state.months === '' ? null : Number(state.months),
      conc: currentConc(id),
      productName: p ? p.name : '',
      doseText: ds.text + ' (' + (p && p.conc != null ? p.conc : currentConc(id)) + 'mg/mL' + (ds.mg ? ', ' + ds.mg : '') + ')',
      mgText: ds.mg
    };
    state.records.unshift(rec);
    if (state.records.length > MAX_RECORDS) state.records.length = MAX_RECORDS;
    saveState();
    renderRecords();
    renderCounts();
    toast('복용 기록을 저장했습니다. 다음 복용 시각을 기록에서도 볼 수 있습니다.');
    return true;
  }

  function deleteRecord(id) {
    state.records = state.records.filter(function (r) { return r.id !== id; });
    saveState();
    renderRecords();
    renderCounts();
    toast('기록을 삭제했습니다.');
  }

  function clearRecordsNow() {
    state.records = [];
    state.clearArmed = false;
    updateClearButton();
    saveState();
    renderRecords();
    renderCounts();
    toast('복용 기록을 모두 삭제했습니다.');
  }

  function updateClearButton() {
    var btn = $('clear-records');
    if (!btn) return;
    btn.textContent = state.clearArmed ? '한 번 더 누르면 전체 삭제' : '전체 삭제';
  }

  function useRecord(id) {
    var r = state.records.filter(function (x) { return x.id === id; })[0];
    if (!r) return;
    var at = new Date(r.at);
    pickDrug(r.drug);
    setTakenTime(pad2(at.getHours()) + ':' + pad2(at.getMinutes()), false);
    var card = $('time-card');
    if (card && card.scrollIntoView) card.scrollIntoView({ behavior: 'smooth', block: 'start' });
    toast('기록의 약과 시각을 불러왔습니다.');
  }

  /* ---------------- 초기값·이벤트 ---------------- */
  function initDefaults() {
    if (state.takenTime == null || !/^\d{1,2}:\d{2}$/.test(state.takenTime)) state.takenTime = nowHM();
    $('weight').value = state.weight;
    $('months').value = state.months;
    $('taken-time').value = state.takenTime;
  }

  function bind() {
    var weightEl = $('weight');
    weightEl.addEventListener('input', function () {
      var v = parseDec(weightEl.value);
      if (v.length > 6) v = v.slice(0, 6);
      weightEl.value = v;
      setWeight(v, true);
    });
    weightEl.addEventListener('focus', function () { try { weightEl.select(); } catch (e) {} });

    var monthsEl = $('months');
    monthsEl.addEventListener('input', function () {
      var v = String(monthsEl.value).replace(/[^\d]/g, '').slice(0, 3);
      monthsEl.value = v;
      setMonths(v, true);
    });
    monthsEl.addEventListener('focus', function () { try { monthsEl.select(); } catch (e) {} });

    $$('.chip[data-weight]').forEach(function (b) {
      b.addEventListener('click', function () { setWeight(b.getAttribute('data-weight'), false); });
    });
    $$('.chip[data-months]').forEach(function (b) {
      b.addEventListener('click', function () { setMonths(b.getAttribute('data-months'), false); });
    });

    IDS.forEach(function (id) {
      var sel = $('prod-' + id);
      if (sel) sel.addEventListener('change', function () {
        state.prod[id] = sel.value;
        syncProductUI();
        renderDoses();
        saveState();
      });
      var inp = $('conc-' + id);
      if (inp) inp.addEventListener('input', function () {
        var v = parseDec(inp.value);
        if (v.length > 5) v = v.slice(0, 5);
        inp.value = v;
        var n = Number(v);
        state.conc[id] = (isFinite(n) && n > 0) ? n : 0;
        renderDoses();
        saveState();
      });
    });

    $$('.pick-drug').forEach(function (b) {
      b.addEventListener('click', function () { pickDrug(b.getAttribute('data-drug')); });
    });

    var timeEl = $('taken-time');
    timeEl.addEventListener('input', function () { setTakenTime(timeEl.value, true); });
    timeEl.addEventListener('change', function () { setTakenTime(timeEl.value, true); });

    $('btn-now').addEventListener('click', function () { setTakenTime(nowHM(), false); });

    $('save-record').addEventListener('click', function () { saveRecord(); });

    $('clear-records').addEventListener('click', function () {
      if (!state.records.length) { toast('삭제할 기록이 없습니다.'); return; }
      if (!state.clearArmed) {
        state.clearArmed = true;
        updateClearButton();
        toast('한 번 더 누르면 복용 기록을 모두 삭제합니다.');
        setTimeout(function () {
          if (state.clearArmed) { state.clearArmed = false; updateClearButton(); }
        }, 4000);
        return;
      }
      clearRecordsNow();
    });

    $('records-list').addEventListener('click', function (e) {
      var del = e.target.closest ? e.target.closest('.rec-del') : null;
      if (del) { deleteRecord(del.getAttribute('data-id')); return; }
      var use = e.target.closest ? e.target.closest('.rec-use') : null;
      if (use) { useRecord(use.getAttribute('data-id')); }
    });
  }

  function renderAll() {
    renderAge();
    renderDoses();
    renderTime();
    renderCounts();
    renderRecords();
  }

  function init() {
    fillProducts();
    loadState();
    initDefaults();
    syncProductUI();
    syncChips();
    bind();
    pickDrug(state.pickedDrug);
    renderAll();
    updateClearButton();
    setInterval(function () {
      updateCountdowns();
    }, 1000);
    setInterval(function () { renderCounts(); }, 30000);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  // 테스트용 노출
  window.BabyFeverApp = {
    state: state,
    renderAll: renderAll,
    renderTime: renderTime,
    renderDoses: renderDoses,
    renderRecords: renderRecords,
    renderCounts: renderCounts,
    setWeight: setWeight,
    setMonths: setMonths,
    pickDrug: pickDrug,
    setTakenTime: setTakenTime,
    saveRecord: saveRecord,
    deleteRecord: deleteRecord,
    clearRecordsNow: clearRecordsNow,
    useRecord: useRecord
  };
})();
